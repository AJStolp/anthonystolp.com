import type { Metadata } from "next";
import { AdminNavLinks } from "@/components/admin/AdminNavLinks";
import { ShortLinkForm } from "@/components/admin/ShortLinkForm";
import { listTokens, shortUrl, type LinkTokenSummary } from "@/lib/link-tokens";
import { UTM_KEYS } from "@/lib/short-links";

export const metadata: Metadata = {
  title: "Short links",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

// Short links for signs, flyers, postcards and cards (T-248): make one, see
// its scans and the leads it produced, and download its QR code.
export default async function AdminLinksPage() {
  let links: LinkTokenSummary[] = [];
  let loadError = "";
  try {
    links = await listTokens();
  } catch (err) {
    loadError = err instanceof Error ? err.message : "Could not load short links.";
  }

  return (
    <main id="main" className="min-h-dvh bg-white pb-32">
      <header className="border-b border-ink/10 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 pt-4 pb-3">
          <AdminNavLinks current="links" />
          <form action="/api/admin/logout" method="POST">
            <button
              type="submit"
              className="text-[11px] uppercase tracking-[0.28em] text-ink-soft/70 underline-offset-4 hover:underline"
            >
              Sign out
            </button>
          </form>
        </div>
        <div className="mx-auto max-w-6xl px-6 pb-6 md:pb-8">
          <p className="text-[11px] uppercase tracking-[0.32em] text-ink-soft/70">Admin</p>
          <h1 className="mt-1 font-display text-2xl font-semibold tracking-[-0.02em] text-ink md:text-3xl">
            Short links
          </h1>
        </div>
      </header>

      <div className="mx-auto max-w-6xl space-y-10 px-6 py-10">
        <ShortLinkForm />

        {loadError ? (
          <p role="alert" className="text-accent">
            Error loading short links: {loadError}
          </p>
        ) : links.length === 0 ? (
          <p className="text-ink-soft/70">No short links yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-[13px]">
              <thead>
                <tr className="border-b border-ink/15 text-left text-[11px] uppercase tracking-[0.24em] text-ink-soft/70">
                  <th className="py-3 pr-4">Short link</th>
                  <th className="py-3 pr-4">Goes to</th>
                  <th className="py-3 pr-4">Tags</th>
                  <th className="py-3 pr-4 text-right">Scans</th>
                  <th className="py-3 pr-4">Last scan</th>
                  <th className="py-3 pr-4 text-right">Leads</th>
                  <th className="py-3">QR</th>
                </tr>
              </thead>
              <tbody>
                {links.map((link) => (
                  <tr key={link.token} className="border-b border-ink/10 align-top">
                    <td className="py-3 pr-4 font-mono text-ink">{shortUrl(link.token)}</td>
                    <td className="py-3 pr-4 font-mono text-ink-soft/80">{link.target_url}</td>
                    <td className="py-3 pr-4 text-ink-soft/80">
                      {UTM_KEYS.map((key) => {
                        const value = link.context?.[key];
                        return typeof value === "string" ? (
                          <span key={key} className="block">
                            {key.replace("utm_", "")}: {value}
                          </span>
                        ) : null;
                      })}
                      {typeof link.context?.kind === "string" && link.context.kind !== "print" ? (
                        <span className="block">kind: {link.context.kind}</span>
                      ) : null}
                    </td>
                    <td className="py-3 pr-4 text-right tabular-nums">{link.hit_count}</td>
                    <td className="py-3 pr-4 text-ink-soft/70">
                      {link.last_hit_at ? new Date(link.last_hit_at).toLocaleDateString("en-US") : "Never"}
                    </td>
                    <td className="py-3 pr-4 text-right tabular-nums">
                      {link.submissions}
                      {link.people > 0 ? (
                        <span className="block text-[12px] text-ink-soft/70">
                          {link.people} {link.people === 1 ? "person" : "people"}
                        </span>
                      ) : null}
                    </td>
                    <td className="py-3 whitespace-nowrap">
                      <a
                        href={`/api/admin/links/${link.token}/qr?size=2048&download=1`}
                        className="text-[11px] uppercase tracking-[0.24em] text-ink underline-offset-4 hover:underline"
                      >
                        PNG
                      </a>
                      <span className="mx-2 text-ink-soft/30">·</span>
                      <a
                        href={`/api/admin/links/${link.token}/qr?format=svg&download=1`}
                        className="text-[11px] uppercase tracking-[0.24em] text-ink underline-offset-4 hover:underline"
                      >
                        SVG
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </main>
  );
}
