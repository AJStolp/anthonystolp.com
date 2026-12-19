import type { Metadata } from "next";
import Link from "next/link";
import { AdminNavLinks } from "@/components/admin/AdminNavLinks";
import { listAll } from "@/lib/niche-pages";
import { nichePath } from "@/lib/niche-paths";

export const metadata: Metadata = {
  title: "Niche pages",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default async function AdminPagesIndex() {
  const pages = await listAll();

  return (
    <main className="min-h-dvh bg-white pb-32">
      <header className="border-b border-ink/10 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-6 pt-4 pb-3">
          <AdminNavLinks current="pages" />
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
            <p className="text-[11px] uppercase tracking-[0.32em] text-ink-soft/70">
              Admin
            </p>
            <h1 className="mt-1 font-display text-2xl font-semibold tracking-[-0.02em] text-ink md:text-3xl">
              Niche pages
            </h1>
          </div>
          <Link
            href="/admin/pages/new"
            className="border border-ink px-4 py-2 text-[11px] uppercase tracking-[0.28em] text-ink hover:bg-ink hover:text-white"
          >
            New page
          </Link>
        </div>
      </header>

      <div className="mx-auto max-w-5xl px-6 py-10">
        {pages.length === 0 ? (
          <p className="text-ink-soft/70">
            No niche pages yet.{" "}
            <Link
              href="/admin/pages/new"
              className="underline underline-offset-4"
            >
              Create the first one.
            </Link>
          </p>
        ) : (
          <table className="w-full border-collapse text-[13px]">
            <thead>
              <tr className="border-b border-ink/15 text-left text-[11px] uppercase tracking-[0.24em] text-ink-soft/70">
                <th className="py-3 pr-4">Slug</th>
                <th className="py-3 pr-4">Intent</th>
                <th className="py-3 pr-4">Title</th>
                <th className="py-3 pr-4">Active</th>
                <th className="py-3 pr-4">Updated</th>
                <th className="py-3"></th>
              </tr>
            </thead>
            <tbody>
              {pages.map((p) => (
                <tr key={p.slug} className="border-b border-ink/10">
                  <td className="py-3 pr-4 font-mono text-ink">{p.slug}</td>
                  <td className="py-3 pr-4 text-ink-soft/80">{p.intent}</td>
                  <td className="py-3 pr-4 text-ink-soft/80">{p.title}</td>
                  <td className="py-3 pr-4">
                    {p.active ? (
                      <span className="text-ink">●</span>
                    ) : (
                      <span className="text-ink-soft/40">○</span>
                    )}
                  </td>
                  <td className="py-3 pr-4 text-ink-soft/70">
                    {new Date(p.updated_at).toLocaleDateString()}
                  </td>
                  <td className="py-3 text-right">
                    <Link
                      href={`/admin/pages/${p.slug}`}
                      className="text-[11px] uppercase tracking-[0.24em] text-ink underline-offset-4 hover:underline"
                    >
                      Edit
                    </Link>
                    <span className="mx-2 text-ink-soft/30">·</span>
                    <Link
                      href={nichePath(p.slug)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[11px] uppercase tracking-[0.24em] text-ink-soft/70 underline-offset-4 hover:underline"
                    >
                      View
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </main>
  );
}
