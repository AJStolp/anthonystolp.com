// Which of the agent's numbers a call or text tap went to (T-244), as
// call_click's and text_click's number_label. The label is sent and the number
// never is. The map is built from the agent profile and compared by digits, so
// "(262) 483-7932" and "tel:+12624837932" are the same number; a number the
// profile does not hold, such as a lender's or a teammate's, is "other".

import type { AgentProfile } from "./agent-profile";
import { phoneDigits } from "./phone";

export const NUMBER_LABELS = ["cell", "office", "ai_line", "other"] as const;
export type NumberLabel = (typeof NUMBER_LABELS)[number];

// Digits to label, for the agent's own numbers. ContactClickTracking gets it
// from the root layout.
export type NumberLabels = Record<string, Exclude<NumberLabel, "other">>;

export function numberLabels(
  profile: Pick<AgentProfile, "mobilePhone" | "phone" | "assistantPhone">,
): NumberLabels {
  const labels: NumberLabels = {};
  const add = (phone: string | undefined, label: Exclude<NumberLabel, "other">) => {
    const digits = phoneDigits(phone);
    if (digits) labels[digits] = label;
  };
  add(profile.phone, "office");
  add(profile.mobilePhone, "cell");
  add(profile.assistantPhone, "ai_line");
  return labels;
}

// The label for a tel: or sms: link's number. An sms: link's text body is not
// part of the number.
export function numberLabelFor(href: string, labels: NumberLabels): NumberLabel {
  const number = /^(?:tel|sms):([^?]*)/i.exec(href)?.[1];
  const digits = phoneDigits(number ? decodeNumber(number) : null);
  return (digits && labels[digits]) || "other";
}

function decodeNumber(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}
