import { describe, expect, test } from "bun:test";
import { SlotText } from "@/content/schema/slots";
import { fillSlots } from "@/content/slots";

// T-213: a template's copy names the page's own data as a slot, "{town}", and
// the page fills it. A slot the schema does not name fails content:check, the
// way an unknown profile token does.
describe("SlotText", () => {
  const Town = SlotText("town", "article");

  test("takes the slots it names and the profile tokens", () => {
    expect(Town.safeParse("Selling {article} {town} home? Call {cell}.").success).toBe(true);
    expect(Town.safeParse("No slots at all.").success).toBe(true);
  });

  test("refuses any other {word}, and names the ones it takes", () => {
    const parsed = Town.safeParse("Homes in {towns}");
    expect(parsed.success).toBe(false);
    const message = parsed.error!.issues[0].message;
    expect(message).toContain("{towns}");
    expect(message).toContain("{town}");
    expect(message).toContain("{cell}");
  });

  test("refuses empty copy", () => {
    expect(Town.safeParse("").success).toBe(false);
  });
});

describe("fillSlots", () => {
  test("fills each slot it is given, as often as it appears", () => {
    expect(fillSlots("{a} and {a}, then {b}", { a: "x", b: "y" })).toBe("x and x, then y");
  });

  test("leaves a slot it is not given, and never reads a value as a slot", () => {
    expect(fillSlots("{a} {b}", { a: "{b}" })).toBe("{b} {b}");
  });

  test("an empty value fills a slot with nothing", () => {
    expect(fillSlots("through May{zips}.", { zips: "" })).toBe("through May.");
  });
});
