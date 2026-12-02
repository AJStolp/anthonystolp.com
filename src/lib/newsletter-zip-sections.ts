// A zip's Metro MLS numbers for one River Report issue (T-186): what an admin
// may save, saving it, approving it, and the fixed wording it is emailed in.
// Rows are in newsletter_zip_sections (migration 0018), one per issue and zip.

import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { NEWSLETTER_ZIPS } from "./newsletter";

export const ZIP_SECTIONS = "newsletter_zip_sections";

// With fewer sales than this, a median sale price is not shown.
const MEDIAN_MIN_SALES = 10;

// An issue's slug, and a month covered, as YYYY-MM.
export const YEAR_MONTH = /^20\d{2}-(0[1-9]|1[0-2])$/;

// A zip's section as the email prints it, under its "Your zip" heading.
export type ZipSection = { zip: string; bodyHtml: string; bodyText: string };

const zips = NEWSLETTER_ZIPS.map((z) => z.value);
const count = z.number().int().min(0).max(99_999);
const price = z.number().int().min(1).max(99_999_999);
const measure = z.number().min(0).max(99_999).multipleOf(0.01);

/** The numbers an admin types for one zip. `month` is the month they cover. */
export const zipNumbersSchema = z
  .strictObject({
    zip: z.enum(zips),
    month: z.string().regex(YEAR_MONTH, "must look like 2026-11"),
    homes_sold: count,
    median_price: price.nullable(),
    supply: measure,
    supply_kind: z.enum(["months_of_supply", "active_listings"]),
    days_on_market: measure,
    days_on_market_kind: z.enum(["average", "median"]),
    last_year_homes_sold: count.nullable(),
    last_year_median_price: price.nullable(),
    last_year_supply: measure.nullable(),
    last_year_days_on_market: measure.nullable(),
  })
  .superRefine((n, ctx) => {
    if (n.homes_sold >= MEDIAN_MIN_SALES && n.median_price === null) {
      ctx.addIssue({
        code: "custom",
        path: ["median_price"],
        message: `needed when ${MEDIAN_MIN_SALES} or more homes sold`,
      });
    }
    if (n.supply_kind !== "active_listings") return;
    for (const key of ["supply", "last_year_supply"] as const) {
      const value = n[key];
      if (value !== null && !Number.isInteger(value)) {
        ctx.addIssue({ code: "custom", path: [key], message: "must be a whole number of listings" });
      }
    }
  });

export type ZipNumbers = z.infer<typeof zipNumbersSchema>;

export type ZipSectionRow = Omit<ZipNumbers, "month"> & {
  issue_slug: string;
  first_day: string;
  last_day: string;
  revision: string;
  approved_at: string | null;
};

// ── Saving and approving ───────────────────────────────────────────────────

/** Every row saved for an issue, approved or not. */
export async function savedZipSections(db: SupabaseClient, slug: string): Promise<ZipSectionRow[]> {
  const { data, error } = await db.from(ZIP_SECTIONS).select("*").eq("issue_slug", slug);
  if (error) throw new Error(readError(error.message));
  return (data ?? []) as ZipSectionRow[];
}

/** The approved rows saved for an issue: the only ones that are ever emailed. */
export async function approvedZipSections(
  db: SupabaseClient,
  slug: string,
): Promise<ZipSectionRow[]> {
  const { data, error } = await db
    .from(ZIP_SECTIONS)
    .select("*")
    .eq("issue_slug", slug)
    .not("approved_at", "is", null);
  if (error) throw new Error(readError(error.message));
  return (data ?? []) as ZipSectionRow[];
}

const readError = (message: string) =>
  `could not read zip sections: ${message}. Migration 0018_newsletter_zip_sections.sql may not be applied`;

/** Saves a zip's numbers for an issue. Any save takes away its approval. */
export async function saveZipSection(
  db: SupabaseClient,
  slug: string,
  { month, ...numbers }: ZipNumbers,
): Promise<void> {
  const [year, monthNumber] = month.split("-").map(Number);
  // Day 0 of the next month is the last day of this one.
  const lastDay = new Date(Date.UTC(year, monthNumber, 0)).toISOString().slice(0, 10);
  const { error } = await db.from(ZIP_SECTIONS).upsert(
    {
      issue_slug: slug,
      ...numbers,
      first_day: `${month}-01`,
      last_day: lastDay,
      revision: crypto.randomUUID(),
      approved_at: null,
    },
    { onConflict: "issue_slug,zip" },
  );
  if (error) throw new Error(`could not save zip section: ${error.message}`);
}

/**
 * Approves the numbers that were on screen. False when they have been saved
 * again since: the revision is checked by the update itself, so a save that
 * lands at the same moment cannot slip through.
 */
export async function approveZipSection(
  db: SupabaseClient,
  slug: string,
  zip: string,
  revision: string,
): Promise<boolean> {
  const { data, error } = await db
    .from(ZIP_SECTIONS)
    .update({ approved_at: new Date().toISOString() })
    .eq("issue_slug", slug)
    .eq("zip", zip)
    .eq("revision", revision)
    .select("zip");
  if (error) throw new Error(`could not approve zip section: ${error.message}`);
  return (data ?? []).length > 0;
}

// ── The wording ────────────────────────────────────────────────────────────

const SUPPLY_LABEL = { months_of_supply: "Months of supply", active_listings: "Active listings" };
const DAYS_LABEL = { average: "Average days on market", median: "Median days on market" };

const number = (n: number) => n.toLocaleString("en-US");
const dollars = (n: number) => `$${number(n)}`;

// Dates are plain calendar days, so they are read in UTC. In Central time,
// November 1 would print as October 31.
const dated = (day: string, options: Intl.DateTimeFormatOptions) =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString("en-US", { ...options, timeZone: "UTC" });
const monthName = (day: string) => dated(day, { year: "numeric", month: "long" });
const fullDate = (day: string) => dated(day, { year: "numeric", month: "long", day: "numeric" });

/** The section as it is emailed. The preview on /admin/newsletter is this too. */
export function renderZipSection(row: ZipSectionRow): ZipSection {
  const month = monthName(row.first_day);
  const lastYear = `${Number(row.first_day.slice(0, 4)) - 1}${row.first_day.slice(4)}`;
  const line = (
    label: string,
    value: number,
    before: number | null,
    show: (n: number) => string = number,
  ) => ({
    label,
    value: before === null ? show(value) : `${show(value)} (${show(before)} in ${monthName(lastYear)})`,
  });

  const lines = [line("Homes sold", row.homes_sold, row.last_year_homes_sold)];
  if (row.homes_sold >= MEDIAN_MIN_SALES && row.median_price !== null) {
    const enoughLastYear =
      row.last_year_homes_sold !== null && row.last_year_homes_sold >= MEDIAN_MIN_SALES;
    const before = enoughLastYear ? row.last_year_median_price : null;
    lines.push(line("Median sale price", row.median_price, before, dollars));
  }
  lines.push(
    line(SUPPLY_LABEL[row.supply_kind], row.supply, row.last_year_supply),
    line(DAYS_LABEL[row.days_on_market_kind], row.days_on_market, row.last_year_days_on_market),
  );

  const source = `Based on information from Metro MLS for the period ${fullDate(row.first_day)} through ${fullDate(row.last_day)}.`;
  // Nothing to escape: every word is fixed and every value is a number or date.
  return {
    zip: row.zip,
    bodyHtml: [
      `<p style="margin:0 0 8px;font-weight:600;">${month}</p>`,
      `<ul style="margin:0 0 16px;padding-left:20px;">${lines
        .map((l) => `<li style="margin:0 0 4px;">${l.label}: <strong>${l.value}</strong></li>`)
        .join("")}</ul>`,
      `<p style="margin:0 0 16px;font-size:13px;color:#555555;">${source}</p>`,
    ].join("\n"),
    bodyText: [month, lines.map((l) => `- ${l.label}: ${l.value}`).join("\n"), source].join("\n\n"),
  };
}
