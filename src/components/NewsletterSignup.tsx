import raw from "@content/newsletter/signup";
import { load } from "@/content/load";
import { schema } from "@/content/schema/newsletter-signup";
import { NewsletterSignupForm, type NewsletterSignupProps } from "./NewsletterSignupForm";

// The River Report signup (T-113): its words are in content/newsletter/signup.ts
// (T-210), read here on the server with {cell} filled in, and handed to the
// form, which runs in the browser. The agent profile behind the tokens stays
// out of the browser's bundle.
const copy = load(schema, raw, "newsletter/signup.ts");

export function NewsletterSignup(props: NewsletterSignupProps) {
  return <NewsletterSignupForm {...props} copy={copy} />;
}
