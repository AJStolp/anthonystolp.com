import Link from "next/link";
import { contactKind, contactPropsFor, linkCtaProps } from "@/lib/cta";
import { issueLinkHref, type Inline, type IssueBlock } from "@/lib/newsletter-content";

// A River Report issue's words on its archive page. The email draws the same
// blocks in src/lib/newsletter-email.ts.

const h2 =
  "mt-14 font-display text-2xl font-semibold tracking-[-0.01em] text-ink";
const link = "text-ink underline underline-offset-4";
const th = "py-3 pr-4 text-left text-[11px] font-normal uppercase tracking-[0.2em] text-ink/65";
const td = "py-3 pr-4 align-top";

export function NewsletterIssueBody({ blocks }: { blocks: IssueBlock[] }) {
  return blocks.map((block, i) => <Block key={i} block={block} />);
}

function Block({ block }: { block: IssueBlock }) {
  switch (block.kind) {
    case "figure":
      return (
        <p className="font-display text-[clamp(2rem,4.5vw,3rem)] font-semibold leading-[1.05] tracking-[-0.02em] text-ink">
          {block.text}
        </p>
      );
    case "p":
      return (
        <p>
          {block.content.map((c, i) => (
            <Words key={i} inline={c} />
          ))}
        </p>
      );
    case "h2":
      return <h2 className={h2}>{block.text}</h2>;
    case "table":
      return <Table block={block} />;
    case "zip":
      return null;
    case "about":
      return (
        <p className="border-t border-ink/10 pt-6 text-[14px] italic">{block.text}</p>
      );
    case "sources":
      return (
        <ul className="list-disc space-y-2 pl-5 text-[14px]">
          {block.items.map((s) => (
            <li key={s.href}>
              <a href={s.href} {...linkCtaProps("river_report", s.href)} className={link}>
                {s.label}
              </a>
            </li>
          ))}
        </ul>
      );
  }
}

function Words({ inline }: { inline: Inline }) {
  if (typeof inline === "string") return inline;
  if ("strong" in inline) return <strong className="text-ink">{inline.strong}</strong>;
  if ("br" in inline) return <br />;
  const href = issueLinkHref(inline, "web");
  // A phone, text or mail link says where its tap came from (T-244); every
  // other link's cta_id is read from where it goes (T-239).
  const cta = contactKind(href)
    ? contactPropsFor(href, inline.placement ?? "river_report")
    : linkCtaProps("river_report", href);
  return href.startsWith("/") ? (
    <Link href={href} {...cta} className={link}>
      {inline.text}
    </Link>
  ) : (
    <a href={href} {...cta} className={link}>
      {inline.text}
    </a>
  );
}

function Table({ block }: { block: Extract<IssueBlock, { kind: "table" }> }) {
  const [measure, now, before, change, source] = block.columns;
  const captionId = `${block.id}-caption`;
  return (
    // Wider than a phone, so it scrolls sideways there. A region that scrolls
    // has to take keyboard focus to be scrolled without a pointer, and it is
    // named by the table's caption.
    <div
      role="region"
      aria-labelledby={captionId}
      tabIndex={0}
      className="-mx-6 overflow-x-auto px-6"
    >
      <table className="w-full min-w-[34rem] border-collapse text-[14px] leading-[1.5]">
        <caption id={captionId} className="pb-3 text-left font-semibold text-ink">
          {block.caption}
        </caption>
        <thead>
          <tr className="border-b border-ink/15">
            <th scope="col" className={th}>
              <span className="sr-only">{measure}</span>
            </th>
            <th scope="col" className={`${th} text-right`}>{now}</th>
            <th scope="col" className={`${th} text-right`}>{before}</th>
            <th scope="col" className={`${th} text-right`}>{change}</th>
            <th scope="col" className={th}>{source}</th>
          </tr>
        </thead>
        <tbody>
          {block.rows.map(([label, rowNow, rowBefore, rowChange, rowSource]) => (
            <tr key={label} className="border-b border-ink/10">
              <th scope="row" className={`${td} text-left font-normal text-ink`}>
                {label}
              </th>
              <td className={`${td} text-right tabular-nums`}>{rowNow}</td>
              <td className={`${td} text-right tabular-nums`}>{rowBefore}</td>
              <td className={`${td} whitespace-nowrap text-right`}>{rowChange}</td>
              <td className={td}>{rowSource}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
