import raw from "@content/site/sections";
import { load } from "@/content/load";
import { schema } from "@/content/schema/site-sections";
import { fillSlots } from "@/content/slots";
import { ctaProps, type CtaPlacement } from "@/lib/cta";

// Its words are in content/site/sections.ts (T-212).
const copy = load(schema, raw, "site/sections.ts").alertsLine;

// The one small line under a listings link, offering the alert sign up the
// email gate used to ask for (T-088). `href` is the page's own alerts card,
// "#alerts", unless the card lives on another page.
export function GetAlertsLine({
  town,
  href = "#alerts",
  placement,
  className = "mt-3 text-[14px] leading-[1.6] text-ink-soft",
}: {
  town?: string;
  href?: string;
  // Where the line sits, for its cta_click (T-239).
  placement: CtaPlacement<"alerts_line.link">;
  className?: string;
}) {
  return (
    <p className={className}>
      {town ? fillSlots(copy.askTown, { town }) : copy.ask}{" "}
      <a href={href} {...ctaProps("alerts_line.link", placement)} className="underline underline-offset-4">
        {copy.link}
      </a>
    </p>
  );
}
