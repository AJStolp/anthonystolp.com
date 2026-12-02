"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { ZipNumbers, ZipSectionRow } from "@/lib/newsletter-zip-sections";

export type ZipFields = Record<Exclude<keyof ZipNumbers, "zip">, string>;

const text = (n: number | null | undefined) => (n === null || n === undefined ? "" : String(n));

/** What the form shows for a saved row, or for nothing saved yet. */
export function zipFields(row: ZipSectionRow | null): ZipFields {
  return {
    month: row?.first_day.slice(0, 7) ?? "",
    homes_sold: text(row?.homes_sold),
    median_price: text(row?.median_price),
    supply: text(row?.supply),
    supply_kind: row?.supply_kind ?? "months_of_supply",
    days_on_market: text(row?.days_on_market),
    days_on_market_kind: row?.days_on_market_kind ?? "average",
    last_year_homes_sold: text(row?.last_year_homes_sold),
    last_year_median_price: text(row?.last_year_median_price),
    last_year_supply: text(row?.last_year_supply),
    last_year_days_on_market: text(row?.last_year_days_on_market),
  };
}

// An empty box is no number. Number("") is 0, which would be a made up one.
const typed = (s: string) => (s.trim() === "" ? null : Number(s));

/** The numbers the server is sent. It checks them. */
export function zipNumbers(zip: string, f: ZipFields) {
  return {
    zip,
    month: f.month,
    homes_sold: typed(f.homes_sold),
    median_price: typed(f.median_price),
    supply: typed(f.supply),
    supply_kind: f.supply_kind,
    days_on_market: typed(f.days_on_market),
    days_on_market_kind: f.days_on_market_kind,
    last_year_homes_sold: typed(f.last_year_homes_sold),
    last_year_median_price: typed(f.last_year_median_price),
    last_year_supply: typed(f.last_year_supply),
    last_year_days_on_market: typed(f.last_year_days_on_market),
  };
}

const label = "block text-[13px] text-ink";
const input =
  "mt-1 w-full border border-ink/40 bg-white px-3 py-2 text-[14px] text-ink outline-none focus-visible:border-ink focus-visible:ring-2 focus-visible:ring-ink";
const button =
  "border px-5 py-2.5 text-[11px] uppercase tracking-[0.28em] disabled:opacity-50 disabled:pointer-events-none";

export function ZipSectionForm({
  slug,
  zip,
  name,
  row,
  preview,
}: {
  slug: string;
  zip: string;
  name: string;
  row: ZipSectionRow | null;
  preview: { html: string; text: string } | null;
}) {
  const router = useRouter();
  const [fields, setFields] = useState(() => zipFields(row));
  const [shown, setShown] = useState(row?.revision);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  // Different numbers came from the server, so the boxes show those.
  if (row?.revision !== shown) {
    setShown(row?.revision);
    setFields(zipFields(row));
  }

  const unsaved =
    JSON.stringify(zipNumbers(zip, fields)) !== JSON.stringify(zipNumbers(zip, zipFields(row)));

  async function post(body: unknown, done: string) {
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch(`/api/admin/newsletter/${slug}/zip-section`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const reply = (await res.json().catch(() => null)) as { error?: string } | null;
      setMessage(
        res.ok
          ? { ok: true, text: done }
          : { ok: false, text: reply?.error ?? `The server answered ${res.status}. Reload to see what is stored.` },
      );
      // After a save or an approve, and after a refused approve, show what is stored.
      if (res.ok || res.status === 409) router.refresh();
    } catch {
      setMessage({ ok: false, text: "No answer from the server. Reload to see what is stored." });
    } finally {
      setBusy(false);
    }
  }

  const field = (key: keyof ZipFields) => ({
    id: `${zip}-${key}`,
    value: fields[key],
    disabled: busy,
    className: input,
    onChange: (e: { target: { value: string } }) =>
      setFields((f) => ({ ...f, [key]: e.target.value })),
  });
  const box = (key: keyof ZipFields, words: string, step = "1", required = false) => (
    <div>
      <label htmlFor={`${zip}-${key}`} className={label}>
        {words}
      </label>
      <input type="number" min="0" step={step} required={required} {...field(key)} />
    </div>
  );
  const choice = (key: keyof ZipFields, words: string, options: [string, string][]) => (
    <div>
      <label htmlFor={`${zip}-${key}`} className={label}>
        {words}
      </label>
      <select {...field(key)}>
        {options.map(([value, option]) => (
          <option key={value} value={value}>
            {option}
          </option>
        ))}
      </select>
    </div>
  );

  return (
    <section aria-labelledby={`${zip}-heading`} className="border-t border-ink/15 pt-6">
      <h3 id={`${zip}-heading`} className="font-display text-lg font-semibold text-ink">
        {name}
      </h3>
      <div className="mt-4 grid gap-8 md:grid-cols-2">
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            void post({ action: "save", numbers: zipNumbers(zip, fields) }, "Saved. Not approved yet.");
          }}
        >
          <div>
            <label htmlFor={`${zip}-month`} className={label}>
              Month covered (YYYY-MM)
            </label>
            <input type="month" required placeholder="2026-11" {...field("month")} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {box("homes_sold", "Homes sold", "1", true)}
            {box("last_year_homes_sold", "Homes sold, last year")}
            {box("median_price", "Median sale price ($)")}
            {box("last_year_median_price", "Median sale price ($), last year")}
            {box("supply", "Supply", "0.01", true)}
            {box("last_year_supply", "Supply, last year", "0.01")}
            {choice("supply_kind", "Supply is", [
              ["months_of_supply", "Months of supply"],
              ["active_listings", "Active listings"],
            ])}
            <div className="hidden sm:block" />
            {box("days_on_market", "Days on market", "0.01", true)}
            {box("last_year_days_on_market", "Days on market, last year", "0.01")}
            {choice("days_on_market_kind", "Days on market is", [
              ["average", "Average"],
              ["median", "Median"],
            ])}
          </div>
          <p className="text-[13px] text-ink-soft">
            Last year means the same month last year. Leave a box empty if you do not have the number.
            With fewer than 10 sales, the median sale price is not shown.
          </p>
          <button
            type="submit"
            disabled={busy}
            className={`${button} border-ink/40 text-ink hover:bg-ink hover:text-white`}
          >
            Save {name}
          </button>
        </form>

        <div className="space-y-4">
          {row && preview ? (
            <>
              <p className="text-[14px] text-ink">
                {row.approved_at
                  ? `Approved. This goes out in the ${slug} issue.`
                  : "Not approved. This will not be sent."}
              </p>
              <iframe
                title={`Section preview, ${name}`}
                sandbox=""
                srcDoc={preview.html}
                className="h-80 w-full border border-ink/15 bg-white"
              />
              <details className="text-[13px] text-ink">
                <summary>Plain text version</summary>
                <pre className="mt-2 whitespace-pre-wrap">{preview.text}</pre>
              </details>
              {row.approved_at ? null : (
                <button
                  type="button"
                  disabled={busy || unsaved}
                  onClick={() => post({ action: "approve", zip, revision: row.revision }, "Approved.")}
                  className={`${button} border-ink bg-ink text-white hover:bg-transparent hover:text-ink`}
                >
                  Approve {name}
                </button>
              )}
              {unsaved ? (
                <p className="text-[13px] text-ink">
                  The boxes have changes that are not saved. The preview shows what is saved.
                </p>
              ) : null}
            </>
          ) : (
            <p className="text-[14px] text-ink">Nothing saved for {slug} yet.</p>
          )}
          <div role="status" className="text-[14px]">
            {message ? <p className={message.ok ? "text-ink" : "text-accent"}>{message.text}</p> : null}
          </div>
        </div>
      </div>
    </section>
  );
}
