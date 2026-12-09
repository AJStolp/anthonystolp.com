import { getAgentProfile } from "@/lib/agent-profile";
import { telHref } from "@/lib/phone";

const CELL = getAgentProfile().mobilePhone;

/**
 * Copy with Anthony's cell, as {cell} filled it, made a call link where it first appears (T-211).
 * The words stay exactly as written, so a page can emit the same text as structured data and the
 * two never differ. `placement` says where the tap came from, as every call link on the site does.
 */
export function WithCellLink({ text, placement }: { text: string; placement: string }) {
  const i = text.indexOf(CELL);
  if (i === -1) return <>{text}</>;
  return (
    <>
      {text.slice(0, i)}
      <a href={telHref(CELL)} data-placement={placement} className="text-ink underline underline-offset-4">
        {CELL}
      </a>
      {text.slice(i + CELL.length)}
    </>
  );
}
