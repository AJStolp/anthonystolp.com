import { userEvent, waitFor, within, expect } from "storybook/test";
import { getAgentProfile } from "@/lib/agent-profile";
import type { PropertyRow } from "@/lib/properties";

// Shared inputs for the stories (T-154). Nothing here is read by the site.

/** Anthony's cell, as the server passes it to client components. */
export const CELL = getAgentProfile().mobilePhone;

const STAMP = "2026-01-01T00:00:00.000Z";

/**
 * A sold listing with a local photo, the shape the homepage's newest
 * pending or sold row arrives in. The address is the e2e fixture's, so it
 * cannot be mistaken for a real sale.
 */
export const SOLD_LISTING: PropertyRow = {
  slug: "storybook-fixture-sold",
  status: "sold",
  address: "100 Fixture Lane",
  city: "Cedarburg",
  state: "WI",
  postal_code: "53012",
  price: 450000,
  beds: 3,
  baths: 2,
  sqft: 1800,
  description: null,
  photo_url: "/properties/521-alta-loma.jpg",
  open_house_at: null,
  open_house_end: null,
  lender_name: null,
  lender_photo_url: null,
  lender_contact: null,
  agent_id: null,
  created_at: STAMP,
  updated_at: STAMP,
};

/** A visitor who fills every required field correctly. */
export const VISITOR = {
  name: "Pat Example",
  firstName: "Pat",
  lastName: "Example",
  email: "pat@example.com",
  address: "W62 N500 Washington Ave, Cedarburg",
};

type Fill = {
  /** Field label → value, typed in order. */
  fields?: Record<string, string>;
  /** The accessible name of the required consent checkbox. */
  consent?: RegExp;
  /** The accessible name of the submit button. */
  submit: RegExp | string;
};

/** Fill a form the way a visitor would and press its submit button. */
export async function fillAndSubmit(canvasElement: HTMLElement, { fields = {}, consent, submit }: Fill) {
  const canvas = within(canvasElement);
  for (const [label, value] of Object.entries(fields)) {
    await userEvent.type(canvas.getByLabelText(label), value);
  }
  if (consent) await userEvent.click(canvas.getByRole("checkbox", { name: consent }));
  await userEvent.click(canvas.getByRole("button", { name: submit }));
}

/** Wait until the text appears anywhere in the story. */
export async function waitForText(canvasElement: HTMLElement, text: string | RegExp) {
  await waitFor(() => expect(within(canvasElement).getByText(text)).toBeInTheDocument());
}
