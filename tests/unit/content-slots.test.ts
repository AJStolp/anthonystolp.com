import { describe, expect, test } from "bun:test";
import { fillSlots, Slotted } from "@/content/slots";
import { load } from "@/content/load";

// T-212: copy with a slot the page fills, such as {town}. The schema names the
// slots a field may hold; any other {word}, there or in plain copy, still fails.
describe("Slotted copy", () => {
  const Heading = Slotted("town");

  test("takes its own slots and the agent profile's tokens", () => {
    expect(Heading.safeParse("Get new {town} listings first").success).toBe(true);
    expect(Heading.safeParse("Call {name} about {town}").success).toBe(true);
  });

  test("refuses a slot it does not name", () => {
    const parsed = Heading.safeParse("Get new {city} listings first");
    expect(parsed.success).toBe(false);
    expect(parsed.error?.issues[0]?.message).toContain("{city}");
  });

  test("load fills the tokens and leaves the slot for the page", () => {
    expect(load(Heading, "{name} in {town}", "test.ts")).toBe("Anthony Stolp in {town}");
  });

  test("fillSlots fills each slot it is given and leaves the rest", () => {
    expect(fillSlots("{town} homes, {year}", { town: "Cedarburg" })).toBe("Cedarburg homes, {year}");
    expect(fillSlots("© {year}", { year: 2026 })).toBe("© 2026");
  });
});
