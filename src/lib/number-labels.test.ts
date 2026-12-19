import { describe, expect, test } from "bun:test";
import { getAgentProfile } from "./agent-profile";
import { numberLabelFor, numberLabels } from "./number-labels";
import { smsHref, telHref } from "./phone";

// T-244: a call or text tap says which of the agent's numbers it went to, and
// never the number.
describe("number_label", () => {
  const profile = getAgentProfile();
  const labels = numberLabels(profile);

  test("the cell and the office are told apart", () => {
    expect(numberLabelFor(telHref(profile.mobilePhone), labels)).toBe("cell");
    expect(numberLabelFor(telHref(profile.phone), labels)).toBe("office");
  });

  test("a text link's number is read without its message", () => {
    expect(numberLabelFor(smsHref(profile.mobilePhone, "Hi Anthony, 262 555 0100"), labels)).toBe("cell");
    expect(numberLabelFor("sms:+12624837932?&body=Hi", labels)).toBe("cell");
  });

  test("a number the profile does not hold is other", () => {
    expect(numberLabelFor("tel:+14148072478", labels)).toBe("other");
    expect(numberLabelFor(telHref(profile.preferredLender.phone), labels)).toBe("other");
    expect(numberLabelFor("tel:", labels)).toBe("other");
  });

  test("the call assistant's line reports ai_line once the profile has one (T-238)", () => {
    const withAssistant = numberLabels({ ...profile, assistantPhone: "(262) 555-0199" });
    expect(numberLabelFor("tel:+12625550199", withAssistant)).toBe("ai_line");
    expect(numberLabelFor(telHref(profile.mobilePhone), withAssistant)).toBe("cell");
    expect(Object.values(labels)).not.toContain("ai_line");
  });
});
