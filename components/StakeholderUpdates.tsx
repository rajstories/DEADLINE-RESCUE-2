"use client";

import { useEffect, useState } from "react";
import type { StatusUpdate } from "@/lib/types";

function fmt(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  return isNaN(d.getTime())
    ? iso
    : d.toLocaleString([], { dateStyle: "medium", timeStyle: "short" });
}

/** Live "Xm Ys" countdown until the gentler version auto-sends. */
function useCountdown(target: number): string {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const ms = target - now;
  if (ms <= 0) return "due now";
  const m = Math.floor(ms / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  return `${m}m ${s.toString().padStart(2, "0")}s`;
}

export default function StakeholderUpdates({
  items,
  onApprove,
  onDismiss,
}: {
  items: StatusUpdate[];
  onApprove: (id: string, subject: string, body: string) => Promise<void>;
  onDismiss: (id: string) => Promise<void>;
}) {
  const queued = items.filter((s) => s.state === "queued");
  const sent = items.filter((s) => s.state !== "queued").slice(0, 3);
  if (items.length === 0) return null;

  return (
    <section className="mb-6">
      <div className="mb-2 flex items-center gap-2">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-zinc-500">
          Proactive updates
        </h2>
        {queued.length > 0 && (
          <span className="rounded-full bg-blue-100 px-2 py-0.5 text-xs font-semibold text-blue-700 dark:bg-blue-950 dark:text-blue-300">
            {queued.length} awaiting approval
          </span>
        )}
      </div>
      <p className="mb-3 text-xs text-zinc-500">
        Tasks past 70% of their time budget. We drafted a heads-up to the
        stakeholder — approve to send, or it auto-sends a gentler note in 30 min.
      </p>
      <div className="grid gap-2">
        {queued.map((s) => (
          <QueuedRow
            key={s.id}
            s={s}
            onApprove={onApprove}
            onDismiss={onDismiss}
          />
        ))}
        {sent.map((s) => (
          <div
            key={s.id}
            className="rounded-xl border border-zinc-200 bg-zinc-50/60 p-3 text-xs text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900/40"
          >
            <span className="font-medium text-emerald-600">
              {s.state === "approved" ? "✓ Sent" : "✓ Auto-sent (gentler)"}
            </span>{" "}
            to {s.counterparty || s.to} · {s.subject}
          </div>
        ))}
      </div>
    </section>
  );
}

function QueuedRow({
  s,
  onApprove,
  onDismiss,
}: {
  s: StatusUpdate;
  onApprove: (id: string, subject: string, body: string) => Promise<void>;
  onDismiss: (id: string) => Promise<void>;
}) {
  const [subject, setSubject] = useState(s.subject);
  const [body, setBody] = useState(s.body);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState<"approve" | "dismiss" | null>(null);
  const countdown = useCountdown(s.autoSendAt);

  const run = async (
    which: "approve" | "dismiss",
    fn: () => Promise<void>,
  ) => {
    setBusy(which);
    try {
      await fn();
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-4 dark:border-blue-900/60 dark:bg-blue-950/20">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="text-sm font-semibold">{subject}</div>
          <p className="mt-0.5 text-xs text-zinc-500">
            To {s.counterparty || s.to} · revised ETA {fmt(s.revisedEta)}
            {s.reason ? ` · ${s.reason}` : ""}
          </p>
        </div>
        <span className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800 dark:bg-amber-950 dark:text-amber-300">
          auto-sends in {countdown}
        </span>
      </div>

      {editing ? (
        <div className="mt-2 space-y-2">
          <input
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            className="w-full rounded-lg border border-zinc-300 bg-transparent px-3 py-1.5 text-sm outline-none focus:border-indigo-500 dark:border-zinc-700"
          />
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            rows={4}
            className="w-full resize-y rounded-lg border border-zinc-300 bg-transparent px-3 py-1.5 text-sm leading-relaxed outline-none focus:border-indigo-500 dark:border-zinc-700"
          />
        </div>
      ) : (
        <p className="mt-2 whitespace-pre-wrap text-sm text-zinc-600 dark:text-zinc-300">
          {body}
        </p>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button
          onClick={() => run("approve", () => onApprove(s.id, subject, body))}
          disabled={busy !== null}
          className="rounded-md bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-500 disabled:opacity-60"
        >
          {busy === "approve" ? "Sending…" : "Approve & send"}
        </button>
        <button
          onClick={() => setEditing((v) => !v)}
          className="rounded-md border border-zinc-300 px-3 py-1.5 text-xs font-medium hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
        >
          {editing ? "Done editing" : "Edit"}
        </button>
        <button
          onClick={() => run("dismiss", () => onDismiss(s.id))}
          disabled={busy !== null}
          className="rounded-md border border-zinc-300 px-3 py-1.5 text-xs font-medium text-zinc-600 hover:bg-zinc-100 disabled:opacity-60 dark:border-zinc-700 dark:text-zinc-400 dark:hover:bg-zinc-800"
        >
          {busy === "dismiss" ? "…" : "Dismiss"}
        </button>
      </div>
    </div>
  );
}
