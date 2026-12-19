import type { Metadata } from "next";
import Link from "next/link";
import { getSupabase } from "@/lib/supabase-server";
import { AdminNavLinks } from "@/components/admin/AdminNavLinks";
import { InboxClient, type LeadRow } from "@/components/admin/InboxClient";
import { PeopleClient } from "@/components/admin/PeopleClient";
import { listPeople } from "@/lib/lead-admin";
import { attributionOf, cameFrom } from "@/lib/lead-attribution";

export const metadata: Metadata = {
  title: "Leads",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

type SearchParams = Promise<{ tab?: string; test?: string }>;

const TABS = {
  active: ["new", "contacted", "working"],
  closed: ["won", "lost"],
  partial: [], // funnel_step='address-only' regardless of status
} as const;

type TabKey = keyof typeof TABS;

export default async function LeadsPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const { tab: rawTab, test } = await searchParams;
  // Test submissions (T-217) are shown, marked Test, unless hidden here.
  const hideTest = test === "hide";
  if (rawTab === "people") return peoplePage(hideTest);
  const tab: TabKey =
    rawTab === "closed" || rawTab === "partial" ? rawTab : "active";

  const supabase = getSupabase();
  let query = supabase
    .from("funnel_leads")
    .select(
      "id,source,funnel_step,status,name,email,phone,address,timeframe,intent,message,notes,utm_source,utm_campaign,gclid,wbraid,gbraid,msclkid,fbclid,ai_draft,is_test,created_at,status_changed_at,raw",
    )
    .order("created_at", { ascending: false })
    .limit(100);
  if (hideTest) query = query.eq("is_test", false);

  if (tab === "partial") {
    query = query.eq("funnel_step", "address-only");
  } else {
    query = query
      .eq("funnel_step", "completed")
      .in("status", TABS[tab] as readonly string[]);
  }

  const { data, error } = await query;
  if (error) {
    return (
      <main className="min-h-dvh bg-white px-6 py-20 text-ink">
        <p className="text-accent">Error loading leads: {error.message}</p>
      </main>
    );
  }

  // Each form's "Came from" line (T-242), read from what it was saved with.
  // raw stays on the server.
  const leads = ((data ?? []) as (Omit<LeadRow, "came_from"> & { raw: unknown })[]).map(
    ({ raw, ...lead }): LeadRow => {
      const stored = raw && typeof raw === "object" ? raw : {};
      return { ...lead, came_from: cameFrom(attributionOf({ source: lead.source, ...stored }, lead.id)) };
    },
  );

  const counts = await fetchCounts(hideTest);

  return (
    <main className="min-h-dvh bg-white pb-32">
      <LeadsHeader tab={tab} counts={counts} hideTest={hideTest} />

      <div className="mx-auto max-w-5xl px-6 py-10">
        {leads.length === 0 ? (
          <p className="text-ink-soft/70">No leads in this view.</p>
        ) : (
          <InboxClient initialLeads={leads} />
        )}
      </div>
    </main>
  );
}

// Our own leads (T-194). The other tabs are the forms people sent.
async function peoplePage(hideTest: boolean) {
  let people: Awaited<ReturnType<typeof listPeople>>;
  let counts: Counts;
  try {
    [people, counts] = await Promise.all([listPeople(getSupabase()), fetchCounts(hideTest)]);
    if (hideTest) people = people.filter((person) => !person.is_test);
  } catch (err) {
    console.error("[admin/leads] people not loaded:", err);
    return (
      <main className="min-h-dvh bg-white px-6 py-20 text-ink">
        <p className="text-accent">Your leads did not load. Try again in a minute.</p>
      </main>
    );
  }
  return (
    <main className="min-h-dvh bg-white pb-32">
      <LeadsHeader tab="people" counts={counts} people={people.length} hideTest={hideTest} />
      <div className="mx-auto max-w-7xl">
        <PeopleClient people={people} />
      </div>
    </main>
  );
}

function LeadsHeader({
  tab,
  counts,
  people,
  hideTest,
}: {
  tab: TabKey | "people";
  counts: Counts;
  people?: number;
  hideTest: boolean;
}) {
  // Each tab keeps the test toggle as it is.
  const href = (to: TabKey | "people", hide = hideTest) =>
    `/admin/leads?tab=${to}${hide ? "&test=hide" : ""}`;
  return (
    <header className="border-b border-ink/10 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-5xl items-center justify-between px-6 pt-4 pb-3">
        <AdminNavLinks current="leads" />
        <form action="/api/admin/logout" method="POST">
          <button
            type="submit"
            className="text-[11px] uppercase tracking-[0.28em] text-ink-soft/70 underline-offset-4 hover:underline"
          >
            Sign out
          </button>
        </form>
      </div>
      <div className="mx-auto flex max-w-5xl items-baseline justify-between px-6 pb-6 md:pb-8">
        <div>
          <p className="text-[11px] uppercase tracking-[0.32em] text-ink-soft/70">Inbox</p>
          <h1 className="mt-1 font-display text-2xl font-semibold tracking-[-0.02em] text-ink md:text-3xl">
            Leads
          </h1>
        </div>
      </div>
      <nav className="mx-auto flex max-w-5xl flex-wrap gap-x-6 px-6 pb-3 text-[12px] uppercase tracking-[0.24em]">
        <TabLink href={href("people")} active={tab === "people"}>
          {people === undefined ? "People" : `People (${people})`}
        </TabLink>
        <TabLink href={href("active")} active={tab === "active"}>
          Active ({counts.active})
        </TabLink>
        <TabLink href={href("closed")} active={tab === "closed"}>
          Closed ({counts.closed})
        </TabLink>
        <TabLink href={href("partial")} active={tab === "partial"}>
          Partial ({counts.partial})
        </TabLink>
        <Link
          href={href(tab, !hideTest)}
          className="ml-auto pb-2 text-ink-soft/70 underline-offset-4 hover:text-ink hover:underline"
        >
          {hideTest ? "Show test leads" : "Hide test leads"}
        </Link>
      </nav>
    </header>
  );
}

function TabLink({
  href,
  active,
  children,
}: {
  href: string;
  active: boolean;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      className={
        active
          ? "border-b-2 border-ink pb-2 text-ink"
          : "pb-2 text-ink-soft/70 hover:text-ink"
      }
    >
      {children}
    </Link>
  );
}

type Counts = { active: number; closed: number; partial: number };

async function fetchCounts(hideTest: boolean): Promise<Counts> {
  const supabase = getSupabase();
  const rows = () => {
    const query = supabase.from("funnel_leads").select("id", { count: "exact", head: true });
    return hideTest ? query.eq("is_test", false) : query;
  };
  const [activeRes, closedRes, partialRes] = await Promise.all([
    rows()
      .eq("funnel_step", "completed")
      .in("status", TABS.active as readonly string[]),
    rows()
      .eq("funnel_step", "completed")
      .in("status", TABS.closed as readonly string[]),
    rows().eq("funnel_step", "address-only"),
  ]);
  return {
    active: activeRes.count ?? 0,
    closed: closedRes.count ?? 0,
    partial: partialRes.count ?? 0,
  };
}
