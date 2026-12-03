import { OPT_OUT_LABEL, type OptOut } from "@/lib/lead-fields";

export const INPUT =
  "w-full border border-ink/30 bg-white px-3 py-2 text-[14px] text-ink focus-visible:border-ink";
export const BUTTON =
  "border border-ink px-4 py-2 text-[13px] text-ink hover:bg-ink hover:text-white disabled:opacity-50";

export function OptOutMarks({ on }: { on: OptOut[] }) {
  if (on.length === 0) return null;
  return (
    <span className="mt-1 flex flex-wrap gap-1">
      {on.map((name) => (
        <span key={name} className="border border-accent px-2 text-[12px] font-semibold text-accent">
          {OPT_OUT_LABEL[name]}
        </span>
      ))}
    </span>
  );
}

/** Sends JSON to the admin. Throws with the server's own words on a failure. */
export async function send(path: string, method: "POST" | "PATCH", body: unknown): Promise<unknown> {
  const res = await fetch(path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok) {
    throw new Error(res.status === 401 ? "You are signed out. Sign in and try again." : (data.error ?? "That did not save."));
  }
  return data;
}

export const problem = (err: unknown): string =>
  err instanceof Error ? err.message : "That did not save.";
