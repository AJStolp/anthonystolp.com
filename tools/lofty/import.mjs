/** Saves converted Lofty leads to our tables. Safe to run twice. */

const OPT_OUTS = ["do_not_contact", "do_not_call", "do_not_text", "do_not_email"];

async function done(query, what) {
  const { data, error } = await query;
  if (error) throw new Error(`${what}: ${error.message}`);
  return data;
}

/** Every row of a table that belongs to these leads, past the 1,000 row limit. */
async function allRows(db, table, column, ids) {
  const rows = [];
  for (;;) {
    const page = await done(
      db.from(table).select("*").in(column, ids).order(column).order("id").range(rows.length, rows.length + 999),
      `reading ${table}`,
    );
    rows.push(...page);
    if (page.length < 1000) return rows;
  }
}

/** Our leads that share a phone or an email with this one. */
async function samePerson(db, { phones, emails }) {
  const ids = new Set();
  if (phones.length) {
    const found = await done(db.from("lead_phones").select("lead_id").in("phone", phones.map((p) => p.phone)), "matching phones");
    for (const row of found) ids.add(row.lead_id);
  }
  if (emails.length) {
    const found = await done(db.from("lead_emails").select("lead_id").in("email", emails.map((e) => e.email)), "matching emails");
    for (const row of found) ids.add(row.lead_id);
  }
  return [...ids];
}

// An opt out is only ever turned on here. Everything else AJ may have edited.
async function turnOnOptOuts(db, id, lead) {
  const on = Object.fromEntries(OPT_OUTS.filter((name) => lead[name]).map((name) => [name, true]));
  if (Object.keys(on).length) await done(db.from("leads").update(on).eq("id", id), "saving opt outs");
}

async function leadIdFor(db, rows, report) {
  const { lead } = rows;
  const before = await done(db.from("leads").select("id").eq("lofty_id", lead.lofty_id).maybeSingle(), "finding the lead");
  if (before) {
    await turnOnOptOuts(db, before.id, lead);
    return before.id;
  }

  const matches = await samePerson(db, rows);
  if (matches.length === 1) {
    const known = await done(db.from("leads").select("id,lofty_id").eq("id", matches[0]).single(), "reading the match");
    if (known.lofty_id == null) {
      await done(db.from("leads").update({ lofty_id: lead.lofty_id }).eq("id", known.id), "joining the match");
      await turnOnOptOuts(db, known.id, lead);
      report.merged.push({ loftyId: lead.lofty_id, leadId: known.id });
      return known.id;
    }
  }
  const row = matches.length ? { ...lead, tags: [...lead.tags, "Possible duplicate"] } : lead;
  if (matches.length) report.possibleDuplicates.push(lead.lofty_id);
  const added = await done(db.from("leads").insert(row).select("id").single(), "adding the lead");
  report.added++;
  return added.id;
}

async function add(db, table, leadId, rows, onConflict) {
  if (!rows.length) return;
  await done(
    db.from(table).upsert(rows.map((row) => ({ ...row, lead_id: leadId })), { onConflict, ignoreDuplicates: true }),
    `adding to ${table}`,
  );
}

export async function importAll(db, allRowsToSave, say = () => {}) {
  /** @type {{ added: number, merged: { loftyId: number, leadId: string }[], possibleDuplicates: number[] }} */
  const report = { added: 0, merged: [], possibleDuplicates: [] };
  for (const [index, rows] of allRowsToSave.entries()) {
    const id = await leadIdFor(db, rows, report);
    await add(db, "lead_phones", id, rows.phones, "lead_id,phone");
    for (const { phone, status } of rows.phones) {
      if (status !== "dnc") continue;
      await done(db.from("lead_phones").update({ status }).eq("lead_id", id).eq("phone", phone), "saving a DNC mark");
    }
    await add(db, "lead_emails", id, rows.emails, "lead_id,email");
    await add(db, "lead_notes", id, rows.notes, "lofty_key");
    await add(db, "lead_activities", id, rows.activities, "lofty_key");
    await done(
      db.from("lead_lofty_raw").upsert({ lead_id: id, raw: rows.raw }, { onConflict: "lead_id" }),
      "saving Lofty's own data",
    );
    say(`Imported lead ${index + 1} of ${allRowsToSave.length}`);
  }
  return report;
}

/** What the backup holds, beside what our tables hold for the same leads. */
export async function countCheck(db, allRowsToSave) {
  const loftyIds = allRowsToSave.map((r) => r.lead.lofty_id);
  const leads = await allRows(db, "leads", "lofty_id", loftyIds);
  const ids = leads.map((l) => l.id);
  const held = async (table, keep) => (await allRows(db, table, "lead_id", ids)).filter(keep).length;
  const sum = (f) => allRowsToSave.reduce((n, rows) => n + f(rows), 0);
  const keys = (kind) => new Set(allRowsToSave.flatMap((r) => r[kind].map((row) => row.lofty_key)));
  const noteKeys = keys("notes");
  const activityKeys = keys("activities");

  const table = {
    leads: [allRowsToSave.length, leads.length],
    notes: [sum((r) => r.notes.length), await held("lead_notes", (n) => noteKeys.has(n.lofty_key))],
    activities: [sum((r) => r.activities.length), await held("lead_activities", (a) => activityKeys.has(a.lofty_key))],
    phones: [sum((r) => r.phones.length), await held("lead_phones", () => true)],
    emails: [sum((r) => r.emails.length), await held("lead_emails", () => true)],
    tags: [
      sum((r) => r.tagsInLofty),
      leads.reduce((n, l) => n + l.tags.filter((tag) => tag !== "Possible duplicate").length, 0),
    ],
  };
  for (const name of OPT_OUTS) {
    table[name] = [sum((r) => (r.lead[name] ? 1 : 0)), leads.filter((l) => l[name]).length];
  }
  return Object.entries(table).map(([what, [backup, ours]]) => ({ what, backup, ours, same: backup === ours }));
}
