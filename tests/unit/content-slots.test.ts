import { describe, expect, test } from "bun:test";
import { fillSlots, SlotText } from "@/content/slots";
import { load } from "@/content/load";

// T-212, T-213: copy with a slot the page fills, such as {town}. The schema
// names the slots a field may hold; any other {word}, there or in plain copy,
// fails content:check, the way an unknown profile token does.
describe("SlotText", () => {
  const Heading = SlotText("town");
  const Town = SlotText("town", "article");

  test("takes its own slots and the agent profile's tokens", () => {
    expect(Heading.safeParse("Get new {town} listings first").success).toBe(true);
    expect(Heading.safeParse("Call {name} about {town}").success).toBe(true);
    expect(Town.safeParse("Selling {article} {town} home? Call {cell}.").success).toBe(true);
    expect(Town.safeParse("No slots at all.").success).toBe(true);
  });

  test("refuses a slot it does not name", () => {
    const parsed = Heading.safeParse("Get new {city} listings first");
    expect(parsed.success).toBe(false);
    expect(parsed.error?.issues[0]?.message).toContain("{city}");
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

  test("load fills the tokens and leaves the slot for the page", () => {
    expect(load(Heading, "{name} in {town}", "test.ts")).toBe("Anthony Stolp in {town}");
  });
});

describe("fillSlots", () => {
  test("fills each slot it is given and leaves the rest", () => {
    expect(fillSlots("{town} homes, {year}", { town: "Cedarburg" })).toBe("Cedarburg homes, {year}");
    expect(fillSlots("© {year}", { year: 2026 })).toBe("© 2026");
  });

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
