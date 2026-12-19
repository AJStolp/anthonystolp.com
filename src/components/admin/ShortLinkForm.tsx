"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { BUTTON, INPUT, problem, send } from "./people-ui";

// Creates a short link for a printed piece (T-248). The tags follow the Dec 7
// UTM standard: for a yard sign, sign / print / yard-sell / the sign's id.
const FIELDS: [name: string, label: string, placeholder: string][] = [
  ["targetPath", "Page on this site", "/sell"],
  ["utm_source", "Source", "sign"],
  ["utm_medium", "Medium", "print"],
  ["utm_campaign", "Campaign", "yard-sell"],
  ["utm_content", "Content", "sign-001"],
];

export function ShortLinkForm() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [made, setMade] = useState("");

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setBusy(true);
    setError("");
    setMade("");
    try {
      const saved = (await send("/api/admin/links", "POST", Object.fromEntries(new FormData(form)))) as {
        fullUrl: string;
      };
      setMade(saved.fullUrl);
      form.reset();
      router.refresh();
    } catch (err) {
      setError(problem(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate className="border border-ink/10 bg-cream-deep/30 px-6 py-6">
      <h2 className="font-display text-xl font-semibold text-ink">New short link</h2>
      <p className="mt-1 text-[13px] text-ink-soft">
        Lowercase words with hyphens, as in the UTM standard. The page must be a path on this site.
      </p>
      <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {FIELDS.map(([name, label, placeholder]) => (
          <div key={name}>
            <label htmlFor={`link-${name}`} className="block text-[13px] text-ink-soft">
              {label}
            </label>
            <input
              id={`link-${name}`}
              name={name}
              type="text"
              required
              aria-required="true"
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? "link-error" : undefined}
              placeholder={placeholder}
              className={`mt-1 ${INPUT}`}
              autoComplete="off"
              spellCheck={false}
            />
          </div>
        ))}
      </div>
      {error ? (
        <p id="link-error" role="alert" className="mt-3 text-[14px] text-accent">
          {error}
        </p>
      ) : null}
      {made ? (
        <p role="status" aria-live="polite" className="mt-3 text-[14px] text-ink">
          Made <span className="font-mono">{made}</span>
        </p>
      ) : null}
      <div className="mt-4">
        <button type="submit" disabled={busy} className={BUTTON}>
          {busy ? "Saving..." : "Make short link"}
        </button>
      </div>
    </form>
  );
}
