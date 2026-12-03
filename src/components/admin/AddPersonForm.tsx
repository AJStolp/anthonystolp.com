"use client";

import { useState, type FormEvent } from "react";
import { BUTTON, INPUT, problem, send } from "./people-ui";

const FIELDS: [name: string, label: string, type?: string][] = [
  ["firstName", "First name"],
  ["lastName", "Last name"],
  ["phone", "Phone", "tel"],
  ["email", "Email", "email"],
  ["address", "Property address"],
  ["city", "City"],
  ["county", "County"],
  ["mlsNumber", "MLS number"],
  ["listingStatus", "Listing status"],
  ["source", "Where they came from"],
];

export function AddPersonForm({
  onAdded,
  onCancel,
}: {
  onAdded: (id: string, created: boolean) => void;
  onCancel: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const typed = Object.fromEntries(new FormData(event.currentTarget));
    try {
      const saved = (await send("/api/admin/people", "POST", typed)) as { id: string; created: boolean };
      onAdded(saved.id, saved.created);
    } catch (err) {
      setError(problem(err));
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate className="border-b border-ink/10 bg-cream-deep/30 px-6 py-6">
      <h2 className="font-display text-xl font-semibold text-ink">Add lead</h2>
      <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {FIELDS.map(([name, label, type]) => (
          <div key={name}>
            <label htmlFor={`add-${name}`} className="block text-[13px] text-ink-soft">
              {label}
            </label>
            <input id={`add-${name}`} name={name} type={type ?? "text"} className={`mt-1 ${INPUT}`} autoComplete="off" />
          </div>
        ))}
        <div className="sm:col-span-2 lg:col-span-3">
          <label htmlFor="add-note" className="block text-[13px] text-ink-soft">
            Note
          </label>
          <textarea id="add-note" name="note" rows={2} className={`mt-1 ${INPUT}`} />
        </div>
      </div>
      {error ? (
        <p role="alert" className="mt-3 text-[14px] text-accent">
          {error}
        </p>
      ) : null}
      <div className="mt-4 flex gap-3">
        <button type="submit" disabled={busy} className={BUTTON}>
          {busy ? "Saving..." : "Save lead"}
        </button>
        <button type="button" onClick={onCancel} className={BUTTON}>
          Cancel
        </button>
      </div>
    </form>
  );
}
