"use client";

import { useState } from "react";
import type { OverflowItem, PlanBlock } from "@/lib/types";

function time(iso: string): string {
  const d = new Date(iso);
  return isNaN(d.getTime()) ? "" : d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

export default function TodayPlan({
  blocks,
  overflow,
  onBook,
}: {
  blocks: PlanBlock[];
  overflow: OverflowItem[];
  onBook: (blocks: PlanBlock[]) => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const [booked, setBooked] = useState(false);
  if (blocks.length === 0 && overflow.length === 0) return null;

  const book = async () => {
    setBusy(true);
    try {
      await onBook(blocks);
      setBooked(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="mb-6 rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-950">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold">Today&apos;s Plan</h2>
          <p className="text-xs text-zinc-500">
            Your highest-risk work, slotted around your calendar.
          </p>
        </div>
        {blocks.length > 0 &&
          (booked ? (
            <span className="text-sm font-medium text-emerald-600">✓ Added to Calendar</span>
          ) : (
            <button
              onClick={book}
              disabled={busy}
              className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-60"
            >
              {busy ? "Booking…" : "Add all to Calendar"}
            </button>
          ))}
      </div>

      <ol className="relative space-y-2">
        {blocks.map((b) => (
          <li
            key={b.deadlineId}
            className="flex items-center gap-3 rounded-xl border border-zinc-200 p-3 dark:border-zinc-800"
          >
            <span className="shrink-0 rounded-lg bg-indigo-50 px-2.5 py-1.5 text-center text-xs font-semibold text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-300">
              {time(b.start)}
              <br />
              {time(b.end)}
            </span>
            <span className="min-w-0 flex-1 truncate text-sm font-medium">{b.title}</span>
            <span className="shrink-0 text-xs text-zinc-400">risk {b.riskScore}</span>
          </li>
        ))}
      </ol>

      {overflow.length > 0 && (
        <div className="mt-3 rounded-xl border border-dashed border-amber-300 bg-amber-50 p-3 text-xs text-amber-800 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
          <span className="font-semibold">Won&apos;t fit today ({overflow.length}): </span>
          {overflow.map((o) => o.title).join(" · ")}
          <div className="mt-1 opacity-80">
            Consider asking for an extension on these, or tackle them tomorrow.
          </div>
        </div>
      )}
    </section>
  );
}
