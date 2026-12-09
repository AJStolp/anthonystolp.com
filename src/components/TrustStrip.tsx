import { BadgeCheck, Building2, MapPin, Clock } from "lucide-react";
import type { HomeCopy } from "@/content/schema/home";

// The four items' words are in content/pages/home.ts (T-212); the icons are
// the code's.
export function TrustStrip({ copy }: { copy: HomeCopy["trust"] }) {
  return (
    <section
      aria-label={copy.label}
      className="border-y border-ink/10 bg-white"
    >
      <div className="mx-auto grid max-w-6xl grid-cols-1 gap-x-8 gap-y-7 px-6 py-10 sm:grid-cols-2 md:px-12 lg:grid-cols-4">
        <Item icon={BadgeCheck} label={copy.license.label}>
          {copy.license.text}
        </Item>
        <Item icon={Building2} label={copy.brokerage.label}>
          {copy.brokerage.text}
        </Item>
        <Item icon={MapPin} label={copy.area.label}>
          {copy.area.text}
        </Item>
        <Item icon={Clock} label={copy.response.label}>
          {copy.response.text}
        </Item>
      </div>
    </section>
  );
}

function Item({
  icon: Icon,
  label,
  children,
}: {
  icon: typeof BadgeCheck;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-start gap-4">
      <span
        aria-hidden
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-ink/15 text-ink-soft"
      >
        <Icon className="h-5 w-5" strokeWidth={1.5} />
      </span>
      <div className="min-w-0">
        <span className="block text-[10px] font-medium uppercase tracking-[0.32em] text-ink-soft/70">
          {label}
        </span>
        <span className="mt-1 block text-[12px] leading-[1.4] text-ink md:text-[13px]">
          {children}
        </span>
      </div>
    </div>
  );
}
