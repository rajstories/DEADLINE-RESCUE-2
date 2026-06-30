"use client";

import { useState } from "react";
import type { Deadline, Deliverable, RescueResult } from "@/lib/types";

function fmt(iso?: string | null): string {
  if (!iso) return "no date";
  const d = new Date(iso);
  return isNaN(d.getTime()) ? iso : d.toLocaleString([], { dateStyle: "medium", timeStyle: "short" });
}

function riskColor(score: number): string {
  if (score >= 70) return "bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300";
  if (score >= 40) return "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300";
  return "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300";
}

export default function DeadlineCard({
  deadline,
  result,
  rescuing,
  onRescue,
  onApprove,
  onShowTrace,
  onExtension,
  onComplete,
}: {
  deadline: Deadline;
  result?: RescueResult;
  rescuing: boolean;
  onRescue: () => void;
  onApprove: (deliverableId: string) => void;
  onShowTrace: () => void;
  onExtension: () => void;
  onComplete: (actualMins: number | null) => void;
}) {
  const [busy, setBusy] = useState<Record<string, boolean>>({});
  const [marking, setMarking] = useState(false);
  const [mins, setMins] = useState("");
  const estimated = (deadline.subTasks ?? []).reduce(
    (s, t) => s + (t.estimatedMins || 0),
    0,
  );
  const act = async (id: string) => {
    setBusy((p) => ({ ...p, [id]: true }));
    await onApprove(id);
    setBusy((p) => ({ ...p, [id]: false }));
  };

  return (
    <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-950">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h3 className="truncate text-base font-semibold">{deadline.title}</h3>
          <p className="mt-0.5 text-xs text-zinc-500">
            Due {fmt(deadline.dueAt)}
            {deadline.counterparty ? ` · ${deadline.counterparty}` : ""}
          </p>
          {deadline.calendarConflict && (
            <p className="mt-1 text-xs text-amber-600 dark:text-amber-400">
              ⚠ {deadline.calendarConflict}
            </p>
          )}
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1">
          <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${riskColor(deadline.riskScore)}`}>
            risk {deadline.riskScore}
          </span>
          <button
            onClick={() => setMarking((v) => !v)}
            className="text-xs font-medium text-zinc-400 hover:text-emerald-600"
          >
            ✓ Mark done
          </button>
        </div>
      </div>

      {marking && (
        <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl bg-zinc-50 p-3 dark:bg-zinc-900">
          <span className="text-sm text-zinc-600 dark:text-zinc-300">
            Nice. How long did it actually take?
          </span>
          <input
            type="number"
            min={1}
            value={mins}
            onChange={(e) => setMins(e.target.value)}
            placeholder="mins"
            className="w-20 rounded-md border border-zinc-300 bg-transparent px-2 py-1 text-sm outline-none focus:border-indigo-500 dark:border-zinc-700"
          />
          {estimated > 0 && (
            <span className="text-xs text-zinc-400">(planned ~{estimated}m)</span>
          )}
          <button
            onClick={() => onComplete(mins ? Number(mins) : null)}
            className="rounded-md bg-emerald-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-emerald-500"
          >
            Done
          </button>
          {estimated > 0 && (
            <span className="w-full text-xs text-zinc-400">
              Logging this teaches the planner how long your work really takes.
            </span>
          )}
        </div>
      )}

      {!result && (
        <div className="mt-4 flex flex-wrap gap-2">
          <button
            onClick={onRescue}
            disabled={rescuing}
            className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-indigo-500 disabled:opacity-60"
          >
            {rescuing ? "Agents working…" : "Rescue this deadline"}
          </button>
          <button
            onClick={onExtension}
            className="rounded-lg border border-zinc-300 px-4 py-2 text-sm font-medium transition-colors hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-900"
          >
            Ask for an extension
          </button>
        </div>
      )}

      {result && (
        <div className="mt-4 space-y-4">
          {/* Plan */}
          {result.plan && (
            <div className="rounded-xl bg-zinc-50 p-3 dark:bg-zinc-900">
              <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-zinc-500">
                Plan
              </div>
              <ul className="ml-4 list-disc text-sm">
                {result.plan.subTasks.map((s, i) => (
                  <li key={i}>
                    {s.title} <span className="text-zinc-400">· {s.estimatedMins}m · {fmt(s.dueAt)}</span>
                  </li>
                ))}
              </ul>
              {result.plan.implementationIntentions.length > 0 && (
                <div className="mt-2 space-y-0.5 text-sm text-zinc-600 dark:text-zinc-300">
                  {result.plan.implementationIntentions.map((ii, i) => (
                    <div key={i}>💡 {ii}</div>
                  ))}
                </div>
              )}
              {result.plan.outsideViewNote && (
                <p className="mt-2 text-xs italic text-zinc-500">{result.plan.outsideViewNote}</p>
              )}
            </div>
          )}

          {/* Deliverables */}
          <div className="grid gap-3">
            {result.deliverables.map((d) => (
              <DeliverableRow key={d.id} d={d} busy={!!busy[d.id]} onApprove={() => act(d.id)} />
            ))}
          </div>

          {/* Coach */}
          {result.coach && (
            <div className="rounded-xl border border-indigo-200 bg-indigo-50 p-3 text-sm dark:border-indigo-900 dark:bg-indigo-950/40">
              <span className="mr-2 rounded bg-indigo-600 px-1.5 py-0.5 text-xs font-semibold text-white">
                {result.coach.type}
              </span>
              {result.coach.message}
              <span className="ml-1 text-zinc-500">({result.coach.landmark})</span>
            </div>
          )}

          <div className="flex items-center gap-3 text-xs">
            <button onClick={onShowTrace} className="font-medium text-indigo-600 hover:underline">
              View agent trace →
            </button>
            <button onClick={onExtension} className="font-medium text-indigo-600 hover:underline">
              Ask for an extension →
            </button>
            {result.verifier && (
              <span className="text-zinc-500">
                Verifier: {result.verifier.pass ? "✓ passed" : `⚠ ${result.verifier.issues.length} issue(s)`}
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function DeliverableRow({
  d,
  busy,
  onApprove,
}: {
  d: Deliverable;
  busy: boolean;
  onApprove: () => void;
}) {
  const sent = d.status === "sent" || d.status === "approved";
  return (
    <div className="rounded-xl border border-zinc-200 p-3 dark:border-zinc-800">
      {d.type === "email" && (
        <div>
          <div className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
            Drafted email
          </div>
          <div className="mt-1 text-sm font-medium">{d.emailDraft?.subject}</div>
          <p className="mt-1 whitespace-pre-wrap text-sm text-zinc-600 line-clamp-4 dark:text-zinc-300">
            {d.emailDraft?.body}
          </p>
          <div className="mt-2">
            {sent ? (
              <span className="text-sm font-medium text-emerald-600">✓ Sent</span>
            ) : d.draftId ? (
              <button
                onClick={onApprove}
                disabled={busy}
                className="rounded-md bg-emerald-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-emerald-500 disabled:opacity-60"
              >
                {busy ? "Sending…" : "Approve & send"}
              </button>
            ) : (
              <span className="text-xs text-zinc-500">
                Draft saved to Gmail (no reply address detected to auto-send).
              </span>
            )}
          </div>
        </div>
      )}

      {d.type === "doc" && (
        <div className="flex items-center justify-between">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
              Google Doc
            </div>
            <div className="mt-1 text-sm font-medium">{d.docTitle}</div>
          </div>
          {d.docUrl && (
            <a
              href={d.docUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-md border border-zinc-300 px-3 py-1.5 text-sm font-medium hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-900"
            >
              Open doc →
            </a>
          )}
        </div>
      )}

      {d.type === "event" && (
        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
              Proposed focus block
            </div>
            <div className="mt-1 text-sm font-medium">{fmt(d.eventDraft?.start)}</div>
            <p className="text-xs text-zinc-500">{d.eventDraft?.rationale}</p>
          </div>
          {sent ? (
            <span className="text-sm font-medium text-emerald-600">✓ On calendar</span>
          ) : (
            <button
              onClick={onApprove}
              disabled={busy}
              className="shrink-0 rounded-md bg-emerald-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-emerald-500 disabled:opacity-60"
            >
              {busy ? "Adding…" : "Add to Calendar"}
            </button>
          )}
        </div>
      )}

      {d.type === "task" && (
        <div>
          <div className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
            Tasks
          </div>
          <div className="mt-1 text-sm">{d.taskSummary}</div>
        </div>
      )}
    </div>
  );
}
