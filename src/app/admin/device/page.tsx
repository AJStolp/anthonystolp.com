import type { Metadata } from "next";
import { cookies } from "next/headers";
import { AdminNavLinks } from "@/components/admin/AdminNavLinks";
import { INTERNAL_COOKIE } from "@/lib/internal-device";

export const metadata: Metadata = {
  title: "This device",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

// Whether this device's visits count as a visitor's (T-241). Signing in marks
// a device for 400 days; this page marks or clears one by hand, for a phone,
// a laptop or a teammate's device that should stay out of the reports.
export default async function AdminDevicePage() {
  const jar = await cookies();
  const marked = jar.get(INTERNAL_COOKIE)?.value === "1";

  return (
    <main id="main" className="min-h-dvh bg-white pb-32">
      <header className="border-b border-ink/10 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 pt-4 pb-3">
          <AdminNavLinks current="device" />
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
            This device
          </h1>
        </div>
      </header>

      <div className="mx-auto max-w-2xl space-y-6 px-6 py-10 text-[15px] leading-relaxed text-ink">
        <p role="status" data-testid="device-mark" className="font-medium">
          {marked
            ? "This device is marked as yours. Its visits are left out of the reports."
            : "This device is not marked. Its visits count as a visitor's."}
        </p>
        <p className="text-ink-soft/80">
          Signing in marks a device for 400 days. Mark a phone, a laptop or a teammate&apos;s
          device here so its visits stay out of the visitor counts and GA4. Clear the mark to
          count it again. Signing out leaves the mark as it is.
        </p>
        <form action="/api/admin/device" method="POST">
          <input type="hidden" name="mark" value={marked ? "off" : "on"} />
          <button
            type="submit"
            className="border border-ink bg-ink px-6 py-3 text-[11px] uppercase tracking-[0.32em] text-white hover:bg-transparent hover:text-ink"
          >
            {marked ? "Clear the mark" : "Mark this device as mine"}
          </button>
        </form>
      </div>
    </main>
  );
}
