// "(262) 483-7932" → "tel:+12624837932". US numbers only, as every number on
// the site is.
export function telHref(phone: string): string {
  return `tel:+1${phone.replace(/\D/g, "")}`;
}

// "(262) 483-7932" → "sms:+12624837932?&body=...". The "?&body=" form opens
// the messages app with the text filled in on both iPhone and Android.
export function smsHref(phone: string, body?: string): string {
  const to = `sms:+1${phone.replace(/\D/g, "")}`;
  return body ? `${to}?&body=${encodeURIComponent(body)}` : to;
}

/** Digits only, without a leading US 1, or null when it cannot be a phone. */
export function phoneDigits(value: string | null | undefined): string | null {
  const digits = (value ?? "").replace(/\D/g, "").replace(/^1(?=\d{10}$)/, "");
  return digits.length >= 7 && digits.length <= 15 ? digits : null;
}
