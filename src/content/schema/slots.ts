import { z } from "zod";
import { TOKENS } from "../tokens";

/**
 * Copy with a slot the page fills from its own data, such as a town's name or a listing's address
 * (T-213), beside the profile tokens every copy may use. `SlotText("town")` accepts "Homes in
 * {town}" and refuses any `{word}` that is neither a token nor one of the slots named, so a
 * misspelled slot fails `content:check` instead of reaching the page. The page fills its slots with
 * `fillSlots` in `src/content/slots.ts`.
 *
 * Not a schema of its own: it exports neither `files` nor `schema`, so `content:check` skips it.
 */
export function SlotText(...slots: string[]) {
  return z
    .string()
    .min(1)
    .superRefine((text, ctx) => {
      for (const [, name] of text.matchAll(/\{([^}]*)\}/g)) {
        if (!Object.hasOwn(TOKENS, name) && !slots.includes(name)) {
          const known = [...Object.keys(TOKENS), ...slots].map((t) => `{${t}}`).join(", ");
          ctx.addIssue({ code: "custom", message: `unknown token {${name}}: here they are ${known}` });
        }
      }
    });
}
