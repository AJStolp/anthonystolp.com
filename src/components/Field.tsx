import { useId } from "react";

// The one labeled text input the lead forms share (T-152). "dark" sits on the
// ink panels (LeadForm, PropertySignInForm), "light" on white (HomeValueFunnel).
// Every text color here is held to WCAG AA, 4.5:1 against its tone's
// background, by Field.test.tsx. Instructions belong in `hint`, which stays on
// screen and is read with the input; a placeholder vanishes once someone types.
export const FIELD_TONES = {
  dark: {
    label: "text-white/60",
    input:
      "border-white/20 text-white focus-visible:border-accent-soft focus-visible:ring-2 focus-visible:ring-accent-soft/40",
    placeholder: "placeholder:text-white/60",
    hint: "text-white/60",
    error: "text-accent-soft",
    chevron: "text-white/60",
  },
  light: {
    label: "text-ink-soft/70",
    input: "border-ink/20 text-ink focus-visible:border-ink",
    placeholder: "placeholder:text-ink/70",
    hint: "text-ink/70",
    error: "text-accent",
    chevron: "text-ink/70",
  },
} as const;

export type FieldTone = keyof typeof FIELD_TONES;

type FieldProps = React.InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  tone: FieldTone;
  hint?: string;
  error?: string;
};

export function Field({ label, tone, hint, error, id, ...props }: FieldProps) {
  const autoId = useId();
  const fieldId = id ?? autoId;
  const hintId = `${fieldId}-hint`;
  const errorId = `${fieldId}-error`;
  const describedBy =
    [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(" ") ||
    undefined;
  const colors = FIELD_TONES[tone];
  return (
    <div>
      <label
        htmlFor={fieldId}
        className={`block text-[11px] uppercase tracking-[0.32em] ${colors.label}`}
      >
        {label}
      </label>
      <input
        {...props}
        id={fieldId}
        aria-invalid={error ? "true" : undefined}
        aria-describedby={describedBy}
        className={`mt-3 w-full border-0 border-b bg-transparent py-3 text-lg outline-none ${colors.input} ${colors.placeholder}`}
      />
      {hint && (
        <p id={hintId} className={`mt-2 text-[13px] leading-[1.5] ${colors.hint}`}>
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className={`mt-2 text-[11px] tracking-[0.12em] ${colors.error}`}>
          {error}
        </p>
      )}
    </div>
  );
}

type SelectProps = React.SelectHTMLAttributes<HTMLSelectElement> & {
  tone: FieldTone;
};

// A dropdown that looks like one (T-158). The forms draw their fields as a
// single bottom border, which with `appearance-none` leaves a select looking
// like a line of text, so this puts a chevron at its right edge and keeps the
// text clear of it with right padding. The label stays with the form, and
// `className` styles the select itself. Put the space above it on the label:
// a top margin on the select would push it below the chevron's center.
export function Select({ tone, className = "", children, ...props }: SelectProps) {
  return (
    <div className="relative">
      <select
        {...props}
        className={`block w-full appearance-none pr-8 ${className}`}
      >
        {children}
      </select>
      <svg
        aria-hidden
        viewBox="0 0 20 20"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        className={`pointer-events-none absolute right-1 top-1/2 h-4 w-4 -translate-y-1/2 ${FIELD_TONES[tone].chevron}`}
      >
        <path d="M6 8l4 4 4-4" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </div>
  );
}
