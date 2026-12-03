import type { HistoryItem, ListedPerson } from "@/lib/lead-admin";
import { OPT_OUTS, type OptOut } from "@/lib/lead-fields";

export const cap = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

export function personName(p: Pick<ListedPerson, "first_name" | "last_name" | "emails" | "phones">): string {
  const name = [p.first_name, p.last_name].filter(Boolean).join(" ");
  return name || p.emails[0]?.email || (p.phones[0] ? phoneText(p.phones[0].phone) : "No name yet");
}

export function phoneText(digits: string): string {
  return digits.length === 10
    ? `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`
    : digits;
}

export function addressText(p: Pick<ListedPerson, "address" | "city" | "state" | "postal_code">): string {
  const region = [p.state, p.postal_code].filter(Boolean).join(" ");
  return [p.address, p.city, region].filter(Boolean).join(", ");
}

export function optOutsOf(p: Pick<ListedPerson, OptOut>): OptOut[] {
  return OPT_OUTS.filter((name) => p[name]);
}

export function matches(p: ListedPerson, search: string, stage: string): boolean {
  if (stage && p.stage !== stage) return false;
  const q = search.trim().toLowerCase();
  if (!q) return true;
  const words = [personName(p), addressText(p), p.county, p.mls_number, ...p.emails.map((e) => e.email), ...p.tags]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  if (words.includes(q)) return true;
  const digits = q.replace(/\D/g, "");
  return digits.length >= 3 && p.phones.some((x) => x.phone.includes(digits));
}

const OUTCOME_TEXT: Record<string, string> = {
  talked: "Talked",
  "no answer": "No answer",
  "bad number": "Bad number",
  dnc: "Asked not to be called",
};

export function historyTitle(item: HistoryItem): string {
  const parts = [item.automatic ? `Automatic ${item.kind}` : cap(item.kind)];
  if (item.outcome) parts.push(OUTCOME_TEXT[item.outcome] ?? item.outcome);
  if (item.direction === "in") parts.push("from them");
  return parts.join(", ");
}

export function whenText(iso: string): string {
  return new Date(iso).toLocaleString("en-US", {
    timeZone: "America/Chicago",
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}
