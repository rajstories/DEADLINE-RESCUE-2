"use client";

import type { RescueResult } from "@/lib/types";

export default function AgentTrace({
  result,
  onClose,
}: {
  result: RescueResult;
  onClose: () => void;
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      onClick={onClose}
    >
      <div
        className="max-h-[80vh] w-full max-w-lg overflow-auto rounded-2xl bg-white p-5 shadow-xl dark:bg-zinc-950"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-1 flex items-center justify-between">
          <h3 className="text-lg font-semibold">Agent trace</h3>
          <button
            onClick={onClose}
            className="rounded p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800"
          >
            ✕
          </button>
        </div>
        <p className="mb-4 text-xs text-zinc-500">
          Sentinel → Planner → parallel Executors → Verifier → Coach
        </p>
        <ol className="space-y-2">
          {result.trace.map((s, i) => (
            <li
              key={i}
              className="flex items-start gap-3 rounded-lg border border-zinc-200 p-3 dark:border-zinc-800"
            >
              <span className="mt-0.5 shrink-0 rounded bg-zinc-900 px-2 py-0.5 text-xs font-semibold text-white dark:bg-zinc-100 dark:text-zinc-900">
                {s.agent}
              </span>
              <div className="min-w-0">
                <div className="text-sm">{s.summary}</div>
                <div className="text-xs text-zinc-400">{s.ms} ms</div>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
