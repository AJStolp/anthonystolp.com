import raw from "@content/site/seasonal";
import { load } from "@/content/load";
import { schema } from "@/content/schema/site-seasonal";

// The homepage hero's seasonal line, under the two hero buttons. Its words and
// the moment it ends are in content/site/seasonal.ts (T-212); after that moment
// the hero shows none until a new line is written there.
const seasonal = load(schema, raw, "site/seasonal.ts");

export const SEASONAL_UNTIL = new Date(seasonal.until);

export const SEASONAL_LINE = seasonal.line;

export function seasonalLine(now: Date = new Date()): string | null {
  return now < SEASONAL_UNTIL ? SEASONAL_LINE : null;
}
