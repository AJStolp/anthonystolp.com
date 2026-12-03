/** Turns one saved Lofty lead into rows for our tables. Reads and writes nothing. */
import { createHash } from "node:crypto";

// Lofty's stage, ours, and whether it means do not contact. A stage missing
// here stops the import, so AJ can say what it means.
const STAGES = {
  "New Leads": { stage: "new" },
  "Attempting Contact": { stage: "contacted" },
  "Active Lead": { stage: "warm" },
  Cold: { stage: "nurture" },
  "Do Not Contact": { stage: "dead", doNotContact: true },
};

// 1 bad, 2 valid, 3 talked, 4 DNC number, 5 DNC contact.
const PHONE_STATUS = { 1: "bad", 2: "good", 3: "good", 4: "dnc", 5: "dnc" };

// What Lofty calls a logged call's outcome, our type and outcome, and the phone
// statuses that agree with it.
const OUTCOMES = {
  Talked: { type: "call", outcome: "talked", agrees: [3] },
  NoAnswer: { type: "call", outcome: "no answer" },
  VoiceMessage: { type: "voicemail", outcome: null },
  BadNumber: { type: "call", outcome: "bad number", agrees: [1] },
  DNCNumber: { type: "call", outcome: "dnc", agrees: [4] },
  DNCContact: { type: "call", outcome: "dnc", agrees: [4, 5] },
};

const STOP = /^\W*(stop|stopall|unsubscribe|cancel|end|quit|opt ?out)\W*$/i;
const TYPES = { Call: "call", Text: "text", Email: "email" };

const digits = (s) => String(s ?? "").replace(/\D/g, "").replace(/^1(?=\d{10}$)/, "");
const text = (s) => String(s ?? "").trim() || null;
const key = (...parts) => createHash("sha256").update(JSON.stringify(parts)).digest("hex");

function when(value, what) {
  // Lofty ends a time with GMT, which JavaScript cannot read. Z means the same.
  const date = new Date(String(value).replace(/GMT$/, "Z"));
  if (!/(GMT|Z|[+-]\d\d:\d\d)$/.test(String(value)) || Number.isNaN(date.getTime())) {
    throw new Error(`${what} has a time with no time zone.`);
  }
  return date.toISOString();
}

const rowsOf = (saved, kind, name) =>
  saved.reads[kind].pages.flatMap((page) => JSON.parse(page.raw)[name] ?? []);
const leadOf = (saved) => JSON.parse(saved.reads.lead.pages[0].raw).lead;
const callsOf = (saved) => rowsOf(saved, "loggedCalls", "logType");

/**
 * Whether Lofty's phone statuses are in the same order as its phones. Logged
 * calls that name a number and an outcome are the proof either way.
 */
export function statusesLineUp(allSaved) {
  let agree = 0;
  let disagree = 0;
  for (const saved of allSaved) {
    const lead = leadOf(saved);
    const phones = (lead.phones ?? []).map(digits);
    const statuses = lead.phoneStatuses ?? [];
    const consent = lead.phoneConsentStates ?? [];
    if (phones.length !== statuses.length || phones.length !== consent.length) disagree++;
    for (const call of callsOf(saved)) {
      const expected = OUTCOMES[call.callingOutcome]?.agrees;
      const at = phones.indexOf(digits(call.leadPhoneNumber));
      if (!expected || at < 0) continue;
      if (expected.includes(statuses[at])) agree++;
      else disagree++;
    }
  }
  return { agree, disagree, lineUp: disagree === 0 };
}

function activitiesOf(saved, id) {
  const calls = new Map(callsOf(saved).map((row) => [row.id, row]));
  const emails = new Map(rowsOf(saved, "loggedEmails", "logType").map((row) => [row.id, row]));
  const texts = new Map(rowsOf(saved, "texts", "texts").map((row) => [row.id, row]));
  return rowsOf(saved, "timeline", "activities").map((row) => {
    const type = TYPES[row.channel];
    if (!type) throw new Error(`Lead ${id} has an activity of a kind we do not know: ${row.channel}`);
    const call = type === "call" ? calls.get(row.id) : undefined;
    const known = call?.callingOutcome ? OUTCOMES[call.callingOutcome] : undefined;
    if (call?.callingOutcome && !known) throw new Error(`Lead ${id} has a call outcome we do not know: ${call.callingOutcome}`);
    const body =
      type === "call" ? [call?.leadPhoneNumber, call?.content ?? row.note].map(text).filter(Boolean).join(": ")
      : type === "text" ? (texts.get(row.id)?.textContent ?? row.note)
      : [row.emailSubject, emails.get(row.id)?.content].map(text).filter(Boolean).join("\n\n");
    return {
      lofty_key: key("activity", id, row.channel, row.id),
      type: known?.type ?? type,
      outcome: known?.outcome ?? null,
      direction: row.direction === "Inbound" ? "in" : "out",
      automatic: row.communicationType === "Auto",
      body: text(body),
      author: row.direction === "Inbound" ? "lead" : row.communicationType === "Auto" ? "Lofty" : "Anthony",
      happened_at: when(row.activityTime, `Lead ${id}`),
    };
  });
}

export function toRows(saved, { lineUp }) {
  const lead = leadOf(saved);
  const id = saved.leadId;
  if (lead.leadId !== id) throw new Error(`The file for lead ${id} holds another lead.`);
  const stage = STAGES[lead.stage];
  if (!stage) throw new Error(`Lofty's stage "${lead.stage}" has no match. Add it to STAGES in to-rows.mjs.`);
  const attr = (name) => text((lead.customAttributes ?? []).find((a) => a.attributeName === name)?.value);

  const statuses = lead.phoneStatuses ?? [];
  const consent = lead.phoneConsentStates ?? [];
  const isDnc = (i) => PHONE_STATUS[statuses[i]] === "dnc" || consent[i] === "Do Not Call";
  const anyDnc = statuses.some((_, i) => isDnc(i)) || consent.includes("Do Not Call");
  const phones = (lead.phones ?? []).map((phone, position) => ({
    phone: digits(phone),
    position,
    status: !lineUp ? "unknown" : isDnc(position) ? "dnc" : (PHONE_STATUS[statuses[position]] ?? "unknown"),
  }));
  const emails = (lead.emails ?? []).map((email, position) => ({ email: email.trim().toLowerCase(), position }));

  const toldToStop = rowsOf(saved, "texts", "texts").some(
    (row) => row.direction === "Inbound" && STOP.test(row.textContent ?? ""),
  );

  return {
    lead: {
      lofty_id: id,
      first_name: text(lead.firstName),
      last_name: text(lead.lastName),
      address: text(lead.streetAddress),
      city: text(lead.city),
      state: text(lead.state),
      postal_code: text(lead.zipCode),
      county: attr("County"),
      mls_number: attr("MLS Number"),
      listing_status: attr("Status"),
      source: `Lofty: ${text(lead.source) ?? "unknown"}`,
      stage: stage.stage,
      score: Number.isInteger(lead.score) ? lead.score : null,
      tags: (lead.tags ?? []).map((tag) => text(typeof tag === "string" ? tag : tag?.tagName ?? tag?.name)).filter(Boolean),
      do_not_contact: Boolean(stage.doNotContact) || (!lineUp && anyDnc),
      do_not_call: lead.cannotCall === true,
      do_not_text: lead.cannotText === true || toldToStop,
      do_not_email: lead.cannotEmail === true || lead.unsubscription === true,
      created_at: when(lead.createTime, `Lead ${id}`),
    },
    phones,
    emails,
    notes: rowsOf(saved, "notes", "notes")
      .filter((row) => !row.deleteFlag && text(row.content))
      .map((row) => ({
        lofty_key: key("note", id, row.noteId, row.createTime, row.content),
        body: row.content,
        author: row.systemNote ? "Lofty" : (text(row.creatorName) ?? "Lofty"),
        pinned: row.isPin === true,
        created_at: when(row.createTime, `Lead ${id}`),
      })),
    activities: activitiesOf(saved, id),
    raw: { leadId: id, listed: saved.listed, reads: saved.reads },
    tagsInLofty: (lead.tags ?? []).length,
  };
}
