import { z } from "zod";
import { TOKENS } from "./tokens";

/**
 * Copy with a slot the code fills at render time, such as `{town}` in "Get new {town} listings
 * first" (T-212). A slot is a value only the page knows: the town a card is for, the year, a team
 * member's first name. The agent profile's tokens ({cell}, {name}, ...) may sit beside it as in
 * any copy. `load()` leaves a slot as it is, so the component fills it with `fillSlots`.
 */
export function Slotted<const S extends string>(...slots: S[]) {
  return z
    .string()
    .min(1)
    .superRefine((text, ctx) => {
      for (const [, name] of text.matchAll(/\{([^}]*)\}/g)) {
        if (Object.hasOwn(TOKENS, name) || (slots as string[]).includes(name)) continue;
        const allowed = [...Object.keys(TOKENS), ...slots].map((t) => `{${t}}`).join(", ");
        ctx.addIssue({ code: "custom", message: `unknown token {${name}}: this copy may use ${allowed}` });
      }
    });
}

/** `text` with each `{slot}` replaced by its value. */
export function fillSlots(text: string, values: Record<string, string | number>): string {
  return text.replace(/\{([^}]*)\}/g, (whole, name: string) =>
    Object.hasOwn(values, name) ? String(values[name]) : whole,
  );
}
