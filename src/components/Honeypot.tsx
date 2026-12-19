import { HONEYPOT_FIELD } from "@/lib/lead-submit";

// Visually-hidden form trap. Bots that auto-fill every text input will set
// this field; humans never see it. The server checks for any non-empty value
// and silently drops the submission.
//
// Pattern notes:
// - aria-hidden + tabIndex=-1 + autoComplete=off keeps the field out of
//   assistive tech and tab order
// - The field is named HONEYPOT_FIELD (src/lib/lead-submit.ts) in the form
//   and in the JSON body. It was "company", which browser and password
//   manager autofill filled for real people, who were then dropped (T-217)
// - Hidden via off-screen positioning rather than display:none so headless
//   browsers and form-autofill libs that ignore display:none still fill it

export function Honeypot({
  value,
  onChange,
}: {
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <div
      aria-hidden="true"
      className="absolute h-0 w-0 overflow-hidden"
      style={{
        position: "absolute",
        left: "-10000px",
        top: "auto",
        width: "1px",
        height: "1px",
        overflow: "hidden",
      }}
    >
      <label>
        Leave this field empty
        <input
          type="text"
          name={HONEYPOT_FIELD}
          tabIndex={-1}
          autoComplete="off"
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      </label>
    </div>
  );
}
