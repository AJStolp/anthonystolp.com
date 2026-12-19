"use client";

import { useState, type FormEvent } from "react";
import type { PersonChanges, PersonDetail, PersonPhone } from "@/lib/lead-admin";
import { OPT_OUT_LABEL, OPT_OUTS, PHONE_STATUSES, STAGES, type OptOut, type PhoneStatus, type Stage } from "@/lib/lead-fields";
import { smsHref, telHref } from "@/lib/phone";
import { addressText, cap, optOutsOf, personName, phoneText, whenText } from "./people-format";
import { LogForm, PersonHistory } from "./PersonHistory";
import { BUTTON, INPUT, OptOutMarks, problem, send } from "./people-ui";

const LINK = "text-[13px] underline underline-offset-4";
const TITLE = "font-display text-[16px] font-semibold text-ink";

export function PersonPanel({
  person,
  reload,
}: {
  person: PersonDetail;
  reload: () => Promise<void>;
}) {
  const [said, setSaid] = useState("");
  const [error, setError] = useState("");

  async function change(body: PersonChanges | { phone: { id: string; status: PhoneStatus } }, done: string) {
    setError("");
    setSaid("");
    try {
      await send(`/api/admin/people/${person.id}`, "PATCH", body);
      await reload();
      setSaid(done);
    } catch (err) {
      setError(problem(err));
    }
  }

  const facts = [
    addressText(person),
    person.county && `${person.county} County`,
    person.mls_number && `MLS ${person.mls_number}`,
    person.listing_status,
  ].filter(Boolean);

  return (
    <div>
      <h2 className="font-display text-2xl font-semibold tracking-[-0.02em] text-ink">{personName(person)}</h2>
      {facts.length ? <p className="mt-1 text-[14px] text-ink-soft">{facts.join(". ")}</p> : null}
      <p className="text-[13px] text-ink-soft">
        Source: {person.source}
        {person.score !== null ? `. Score: ${person.score}` : ""}
        {person.sms_consent ? ". Agreed to texts on a form" : ""}
      </p>
      <CameFrom person={person} />
      <OptOutMarks on={optOutsOf(person)} />
      <p role="status" aria-live="polite" className="mt-2 min-h-5 text-[13px] text-ink-soft">
        {said}
      </p>
      {error ? (
        <p role="alert" className="text-[14px] text-accent">
          {error}
        </p>
      ) : null}

      <div className="mt-4 grid gap-8 md:grid-cols-2">
        <section>
          <h3 className={TITLE}>Reach them</h3>
          <ul className="mt-2 space-y-3">
            {person.phones.map((phone) => (
              <PhoneLine key={phone.id} phone={phone} person={person} onStatus={(status) => change({ phone: { id: phone.id, status } }, "Phone saved.")} />
            ))}
            {person.emails.map(({ id, email }) => (
              <li key={id} className="break-all text-[14px] text-ink">
                {person.do_not_contact || person.do_not_email ? email : <a href={`mailto:${email}`} className="underline underline-offset-4">{email}</a>}
              </li>
            ))}
          </ul>
          {person.phones.length + person.emails.length === 0 ? (
            <p className="mt-2 text-[14px] text-ink-soft">No phone or email.</p>
          ) : null}
        </section>
        <section>
          <h3 className={TITLE}>Stage and tags</h3>
          <label htmlFor="person-stage" className="sr-only">
            Stage
          </label>
          <select
            id="person-stage"
            value={person.stage}
            onChange={(e) => change({ stage: e.target.value as Stage }, "Stage saved.")}
            className={`mt-2 ${INPUT}`}
          >
            {STAGES.map((stage) => (
              <option key={stage} value={stage}>
                {cap(stage)}
              </option>
            ))}
          </select>
          <Tags tags={person.tags} onTags={(tags) => change({ tags }, "Tags saved.")} />
        </section>
        <OptOuts person={person} onChange={(name, on) => change({ [name]: on }, `${OPT_OUT_LABEL[name]} is ${on ? "on" : "off"}.`)} />
        <LogForm
          id={person.id}
          onSaved={async (message) => {
            await reload();
            setSaid(message);
          }}
        />
      </div>
      <PersonHistory history={person.history} />
    </div>
  );
}

// Where they came from, one line for each form of theirs, the newest first
// (T-242).
function CameFrom({ person }: { person: PersonDetail }) {
  if (person.attribution.length === 0) {
    return <p className="text-[13px] text-ink-soft">Came from: no form on record.</p>;
  }
  return (
    <ul className="mt-1 space-y-1 wrap-anywhere text-[13px] text-ink-soft">
      {person.attribution.map((form) => (
        <li key={form.id}>
          <span className="text-ink">Came from:</span> {form.came_from}
          {form.last_touch ? `. Last touch: ${form.last_touch}` : ""}
          {person.attribution.length > 1 ? ` (${whenText(form.at)})` : ""}
        </li>
      ))}
    </ul>
  );
}

function PhoneLine({
  phone,
  person,
  onStatus,
}: {
  phone: PersonPhone;
  person: PersonDetail;
  onStatus: (status: PhoneStatus) => void;
}) {
  const text = phoneText(phone.phone);
  // No link to call or text someone who asked not to be reached that way.
  const usable = !person.do_not_contact && phone.status !== "dnc" && phone.status !== "bad";
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[14px] text-ink">
      <span>{text}</span>
      <select
        aria-label={`Status of ${text}`}
        value={phone.status}
        onChange={(e) => onStatus(e.target.value as PhoneStatus)}
        className="border border-ink/30 bg-white px-2 py-1 text-[13px]"
      >
        {PHONE_STATUSES.map((status) => (
          <option key={status} value={status}>
            {status === "dnc" ? "DNC" : cap(status)}
          </option>
        ))}
      </select>
      {usable && !person.do_not_call ? (
        <a href={telHref(phone.phone)} aria-label={`Call ${text}`} className={LINK}>
          Call
        </a>
      ) : null}
      {usable && !person.do_not_text ? (
        <a href={smsHref(phone.phone)} aria-label={`Text ${text}`} className={LINK}>
          Text
        </a>
      ) : null}
    </li>
  );
}

function Tags({ tags, onTags }: { tags: string[]; onTags: (tags: string[]) => void }) {
  const [typed, setTyped] = useState("");
  function add(event: FormEvent) {
    event.preventDefault();
    const tag = typed.trim().slice(0, 64);
    setTyped("");
    if (tag && !tags.includes(tag)) onTags([...tags, tag]);
  }
  return (
    <>
      <ul className="mt-3 flex flex-wrap gap-2">
        {tags.map((tag) => (
          <li key={tag} className="flex items-center gap-2 border border-ink/30 px-2 text-[13px] text-ink">
            {tag}
            <button type="button" aria-label={`Remove tag ${tag}`} onClick={() => onTags(tags.filter((t) => t !== tag))}>
              ×
            </button>
          </li>
        ))}
      </ul>
      <form onSubmit={add} className="mt-2 flex gap-2">
        <label htmlFor="new-tag" className="sr-only">
          New tag
        </label>
        <input id="new-tag" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="New tag" className={INPUT} />
        <button type="submit" className={BUTTON}>
          Add
        </button>
      </form>
    </>
  );
}

function OptOuts({ person, onChange }: { person: PersonDetail; onChange: (name: OptOut, on: boolean) => void }) {
  const [asking, setAsking] = useState<OptOut | null>(null);
  return (
    <fieldset>
      <legend className={TITLE}>Opt outs</legend>
      <div className="mt-2 space-y-2">
        {OPT_OUTS.map((name) => (
          <div key={name}>
            <label className="flex items-center gap-2 text-[14px] text-ink">
              <input
                type="checkbox"
                checked={person[name]}
                onChange={(e) => (e.target.checked ? onChange(name, true) : setAsking(name))}
              />
              {OPT_OUT_LABEL[name]}
            </label>
            {asking === name ? (
              <div role="group" aria-label={`Turn off ${OPT_OUT_LABEL[name]}?`} className="mt-1 border border-accent p-3 text-[13px] text-ink">
                <p>Turn this off only if they told you it is okay.</p>
                <div className="mt-2 flex gap-2">
                  <button
                    type="button"
                    className={BUTTON}
                    onClick={() => {
                      setAsking(null);
                      onChange(name, false);
                    }}
                  >
                    Turn off
                  </button>
                  <button type="button" className={BUTTON} onClick={() => setAsking(null)}>
                    Keep on
                  </button>
                </div>
              </div>
            ) : null}
          </div>
        ))}
      </div>
    </fieldset>
  );
}
