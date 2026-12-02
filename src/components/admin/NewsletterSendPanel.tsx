"use client";

import { useState } from "react";

type Reply = {
  ok?: boolean;
  error?: string;
  sent?: number;
  skipped?: number;
  rejected?: string[];
  unclear?: string[];
};

const button =
  "border px-5 py-2.5 text-[11px] uppercase tracking-[0.28em] disabled:opacity-50 disabled:pointer-events-none";

export function NewsletterSendPanel({
  slug,
  zip,
  testTo,
  phrase,
}: {
  slug: string;
  zip?: string;
  testTo: string;
  phrase: string;
}) {
  const [typed, setTyped] = useState("");
  const [sending, setSending] = useState<"test" | "all" | null>(null);
  const [done, setDone] = useState<"test" | "all" | null>(null);
  const [reply, setReply] = useState<Reply | null>(null);

  async function send(mode: "test" | "all") {
    setSending(mode);
    setReply(null);
    try {
      const res = await fetch(`/api/admin/newsletter/${slug}/send`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(mode === "test" ? { mode, zip } : { mode, confirm: typed }),
      });
      const body = (await res.json().catch(() => null)) as Reply | null;
      setReply(body ?? { error: `The server answered ${res.status}. Check Resend before trying again.` });
      if (mode === "all") setTyped("");
    } catch {
      setReply({ error: "No answer from the server. Check Resend before trying again." });
    } finally {
      setDone(mode);
      setSending(null);
    }
  }

  return (
    <section aria-labelledby="send-heading" className="space-y-8 border-t border-ink/15 pt-8">
      <h2 id="send-heading" className="font-display text-xl font-semibold text-ink">
        Send
      </h2>

      <div>
        <button
          type="button"
          onClick={() => send("test")}
          disabled={sending !== null}
          className={`${button} border-ink/40 text-ink hover:bg-ink hover:text-white`}
        >
          {sending === "test" ? "Sending" : "Send test to me"}
        </button>
        <p className="mt-2 text-[13px] text-ink-soft">
          One copy of this preview goes to {testTo}. Its unsubscribe link does nothing.
        </p>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void send("all");
        }}
      >
        <label htmlFor="confirm-send" className="block text-[14px] text-ink">
          To send to every confirmed subscriber who has not had this issue, type{" "}
          <strong>{phrase}</strong>
        </label>
        <input
          id="confirm-send"
          type="text"
          autoComplete="off"
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          className="mt-2 w-full max-w-xs border border-ink/40 px-3 py-2 text-[14px] text-ink outline-none focus-visible:border-ink focus-visible:ring-2 focus-visible:ring-ink"
        />
        <div className="mt-4">
          <button
            type="submit"
            disabled={sending !== null || typed !== phrase}
            className={`${button} border-ink bg-ink text-white hover:bg-transparent hover:text-ink`}
          >
            {sending === "all" ? "Sending" : "Send to all"}
          </button>
        </div>
      </form>

      <div role="status" className="space-y-2 text-[14px] text-ink">
        {reply ? <Report mode={done} reply={reply} /> : null}
      </div>
    </section>
  );
}

function Report({ mode, reply }: { mode: "test" | "all" | null; reply: Reply }) {
  return (
    <>
      {reply.error ? <p className="text-accent">{reply.error}</p> : null}
      {mode === "test" && reply.ok ? <p>Test sent.</p> : null}
      {mode === "all" && reply.sent !== undefined ? (
        <p>
          Sent: {reply.sent}. Already had it: {reply.skipped}.
        </p>
      ) : null}
      {reply.rejected?.length ? (
        <p>Resend would not take these addresses, so nothing went to them: {reply.rejected.join(", ")}</p>
      ) : null}
      {reply.unclear?.length ? (
        <p>
          It is not clear whether these people were sent the issue, so they will not be tried again:{" "}
          {reply.unclear.join(", ")}. If another send is still running, wait for it. Otherwise look them
          up in Resend, and delete their newsletter_sends row only if nothing went out.
        </p>
      ) : null}
    </>
  );
}
