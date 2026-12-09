import raw from "@content/newsletter/signup";
import { load } from "@/content/load";
import { schema } from "@/content/schema/newsletter-signup";
import { NewsletterSignupForm, type NewsletterSignupProps } from "./NewsletterSignupForm";

// The River Report signup (T-113): its words are in content/newsletter/signup.ts
// (T-210), read here on the server with {cell} filled in, and handed to the
// form, which runs in the browser. The agent profile behind the tokens stays
// out of the browser's bundle.
const copy = load(schema, raw, "newsletter/signup.ts");

// Only the drawn variant's words go to the browser (T-220).
export function NewsletterSignup({ variant, ...props }: NewsletterSignupProps) {
  const shared = { errors: copy.errors, sending: copy.sending };
  const words =
    variant === "card"
      ? { ...shared, variant, card: copy.card }
      : { ...shared, variant, compact: copy.compact };
  return <NewsletterSignupForm {...props} copy={words} />;
}
