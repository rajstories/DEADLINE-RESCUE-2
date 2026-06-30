"use client";

import { useState } from "react";
import type { Deadline } from "@/lib/types";

function fmt(iso?: string | null): string {
  if (!iso) return "no date";
  const d = new Date(iso);
  return isNaN(d.getTime())
    ? iso
    : d.toLocaleString([], { dateStyle: "medium", timeStyle: "short" });
}

const typeLabel: Record<string, string> = {
  deliverable: "deliverable",
  meeting: "meeting",
  reply: "reply owed",
};

/**
 * Surfaces borderline ("pending") commitments the scanner wasn't confident
 * enough to auto-create. The user confirms (→ at-risk deadline) or dismisses
 * with one tap.
 */
export default function CommitmentInbox({
  items,
  onConfirm,
  onDismiss,
}: {
  items: Deadline[];
  onConfirm: (id: string) => Promise<void>;
  onDismiss: (id: string) => Promise<void>;
}) {
  if (items.length === 0) return null;

  return (
    <section className="mb-6">
      <div className="mb-2 flex items-center gap-2">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-zinc-500">
          Commitment Inbox
        </h2>
        <span className="rounded-full bg-zinc-200 px-2 py-0.5 text-xs font-semibold text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
          {items.length}
        </span>
      </div>
      <p className="mb-3 text-xs text-zinc-500">
        Possible deadlines the scanner found in your inbox but wasn&apos;t sure
        about. Confirm to track them, or dismiss.
      </p>
      <div className="grid gap-2">
        {items.map((d) => (
          <CommitmentRow
            key={d.id}
            d={d}
            onConfirm={() => onConfirm(d.id)}
            onDismiss={() => onDismiss(d.id)}
          />
        ))}
      </div>
    </section>
  );
}

function CommitmentRow({
  d,
  onConfirm,
  onDismiss,
}: {
  d: Deadline;
  onConfirm: () => Promise<void>;
  onDismiss: () => Promise<void>;
}) {
  const [busy, setBusy] = useState<"confirm" | "dismiss" | null>(null);
  const run = async (which: "confirm" | "dismiss", fn: () => Promise<void>) => {
    setBusy(which);
    try {
      await fn();
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="flex items-start justify-between gap-3 rounded-xl border border-dashed border-zinc-300 bg-zinc-50/60 p-4 dark:border-zinc-700 dark:bg-zinc-900/40">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="truncate text-sm font-semibold">{d.title}</h3>
          {d.commitmentType && (
            <span className="rounded bg-zinc-200 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400">
              {typeLabel[d.commitmentType] ?? d.commitmentType}
            </span>
          )}
          {typeof d.confidence === "number" && (
            <span className="text-[10px] text-zinc-400">
              {Math.round(d.confidence * 100)}% sure
            </span>
          )}
        </div>
        <p className="mt-0.5 text-xs text-zinc-500">
          Due {fmt(d.dueAt)}
          {d.counterparty ? ` · ${d.counterparty}` : ""}
        </p>
        {d.calendarConflict && (
          <p className="mt-1 text-xs text-amber-600 dark:text-amber-400">
            ⚠ {d.calendarConflict}
          </p>
        )}
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <button
          onClick={() => run("confirm", onConfirm)}
          disabled={busy !== null}
          className="rounded-md bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-indigo-500 disabled:opacity-60"
        >
          {busy === "confirm" ? "Adding…" : "Confirm"}
        </button>
        <button
          onClick={() => run("dismiss", onDismiss)}
          disabled={busy !== null}
          className="rounded-md border border-zinc-300 px-3 py-1.5 text-xs font-medium text-zinc-600 transition-colors hover:bg-zinc-100 disabled:opacity-60 dark:border-zinc-700 dark:text-zinc-400 dark:hover:bg-zinc-800"
        >
          {busy === "dismiss" ? "…" : "Dismiss"}
        </button>
      </div>
    </div>
  );
}
