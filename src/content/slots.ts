/**
 * `text` with each `{slot}` its page fills replaced by that slot's value (T-213). The loader has
 * already filled the profile tokens, and the schema has refused any other `{word}`
 * (`src/content/schema/slots.ts`).
 */
export function fillSlots(text: string, values: Record<string, string>): string {
  return text.replace(/\{([^}]*)\}/g, (whole, name: string) => (Object.hasOwn(values, name) ? values[name] : whole));
}
