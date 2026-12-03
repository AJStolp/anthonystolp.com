"use client";

import { useState, type FormEvent } from "react";
import type { HistoryItem } from "@/lib/lead-admin";
import { historyTitle, whenText } from "./people-format";
import { BUTTON, INPUT, problem, send } from "./people-ui";

// What can be logged, and how each is sent. A note has no activity.
const KINDS = {
  note: { label: "Note" },
  talked: { label: "Call: talked", activity: { type: "call", outcome: "talked" } },
  noAnswer: { label: "Call: no answer", activity: { type: "call", outcome: "no answer" } },
  badNumber: { label: "Call: bad number", activity: { type: "call", outcome: "bad number" } },
  dnc: { label: "Call: asked not to be called", activity: { type: "call", outcome: "dnc" } },
  voicemail: { label: "Voicemail", activity: { type: "voicemail" } },
  text: { label: "Text", activity: { type: "text" } },
  email: { label: "Email", activity: { type: "email" } },
  meeting: { label: "Meeting", activity: { type: "meeting" } },
} as const;
type Kind = keyof typeof KINDS;

export function LogForm({ id, onSaved }: { id: string; onSaved: (said: string) => Promise<void> }) {
  const [kind, setKind] = useState<Kind>("note");
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const choice = KINDS[kind];
    try {
      if ("activity" in choice) {
        await send(`/api/admin/people/${id}/activities`, "POST", { ...choice.activity, body });
      } else {
        await send(`/api/admin/people/${id}/notes`, "POST", { body });
      }
      setBody("");
      setKind("note");
      await onSaved(kind === "note" ? "Note saved." : kind === "dnc" ? "Saved. Do not call is on." : "Saved.");
    } catch (err) {
      setError(problem(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit}>
      <h3 className="font-display text-[16px] font-semibold text-ink">Add a note or call</h3>
      <label htmlFor="log-kind" className="sr-only">
        Kind
      </label>
      <select id="log-kind" value={kind} onChange={(e) => setKind(e.target.value as Kind)} className={`mt-2 ${INPUT}`}>
        {Object.entries(KINDS).map(([value, { label }]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </select>
      <label htmlFor="log-body" className="sr-only">
        Details
      </label>
      <textarea
        id="log-body"
        value={body}
        onChange={(e) => setBody(e.target.value)}
        rows={3}
        placeholder="Details"
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? "log-error" : undefined}
        className={`mt-2 ${INPUT}`}
      />
      {error ? (
        <p id="log-error" role="alert" className="mt-1 text-[13px] text-accent">
          {error}
        </p>
      ) : null}
      <button type="submit" disabled={busy} className={`mt-2 ${BUTTON}`}>
        {busy ? "Saving..." : "Save"}
      </button>
    </form>
  );
}

export function PersonHistory({ history }: { history: HistoryItem[] }) {
  const [showAutomatic, setShowAutomatic] = useState(false);
  const automatic = history.filter((item) => item.automatic).length;
  const shown = showAutomatic ? history : history.filter((item) => !item.automatic);

  return (
    <section aria-labelledby="history-title" className="mt-8">
      <h3 id="history-title" className="font-display text-[16px] font-semibold text-ink">
        History
      </h3>
      {automatic > 0 ? (
        <label className="mt-2 flex items-center gap-2 text-[13px] text-ink-soft">
          <input type="checkbox" checked={showAutomatic} onChange={(e) => setShowAutomatic(e.target.checked)} />
          Show automatic messages ({automatic})
        </label>
      ) : null}
      {shown.length === 0 ? <p className="mt-3 text-[14px] text-ink-soft">Nothing here yet.</p> : null}
      <ol className="mt-3 space-y-4">
        {shown.map((item) => (
          <li
            key={`${item.kind}-${item.id}`}
            className={`border-l-2 pl-4 ${item.kind === "note" ? "border-accent" : "border-ink/20"}`}
          >
            <p className="text-[14px] text-ink">
              <strong>{historyTitle(item)}</strong>{" "}
              <span className="text-[13px] text-ink-soft">
                {whenText(item.at)}, {item.author}
              </span>
            </p>
            {item.body ? (
              <p className="mt-1 whitespace-pre-wrap break-words text-[14px] text-ink-soft">{item.body}</p>
            ) : null}
          </li>
        ))}
      </ol>
    </section>
  );
}
