"use client";

import { useEffect, useMemo, useState } from "react";
import type {
  Deadline,
  ExtensionDraftSet,
  ExtensionTone,
  ExtensionVariant,
} from "@/lib/types";

function fmt(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  return isNaN(d.getTime()) ? iso : d.toLocaleString([], { dateStyle: "medium", timeStyle: "short" });
}

const toneLabel: Record<ExtensionTone, string> = {
  formal: "Formal",
  "semi-casual": "Semi-casual",
  brief: "Brief",
};

/** Words common to every variant — used to highlight what differs in each. */
function commonWords(variants: ExtensionVariant[]): Set<string> {
  const sets = variants.map(
    (v) =>
      new Set(
        v.body
          .toLowerCase()
          .split(/\s+/)
          .map((w) => w.replace(/[^a-z0-9']/g, ""))
          .filter(Boolean),
      ),
  );
  if (sets.length === 0) return new Set();
  return [...sets[0]].reduce(
    (acc, w) => (sets.every((s) => s.has(w)) ? acc.add(w) : acc),
    new Set<string>(),
  );
}

/** Render body text, highlighting tokens that aren't shared by all variants. */
function DiffText({ body, common }: { body: string; common: Set<string> }) {
  return (
    <p className="whitespace-pre-wrap text-xs leading-relaxed text-zinc-600 dark:text-zinc-300">
      {body.split(/(\s+)/).map((tok, i) => {
        const norm = tok.toLowerCase().replace(/[^a-z0-9']/g, "");
        if (!norm || common.has(norm)) return <span key={i}>{tok}</span>;
        return (
          <mark
            key={i}
            className="rounded bg-amber-100 px-0.5 text-amber-900 dark:bg-amber-500/25 dark:text-amber-200"
          >
            {tok}
          </mark>
        );
      })}
    </p>
  );
}

export default function ExtensionDialog({
  deadline,
  onClose,
}: {
  deadline: Deadline;
  onClose: () => void;
}) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [data, setData] = useState<ExtensionDraftSet | null>(null);
  const [replyTo, setReplyTo] = useState("");
  const [style, setStyle] = useState<{ tone: string | null; samples: number }>({
    tone: null,
    samples: 0,
  });

  const [tone, setTone] = useState<ExtensionTone>("formal");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");

  const [busy, setBusy] = useState<"send" | "draft" | null>(null);
  const [done, setDone] = useState("");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const r = await fetch("/api/extension", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ deadlineId: deadline.id }),
        });
        const j = await r.json();
        if (!r.ok) throw new Error(j.detail || j.error || "Could not draft extension");
        if (cancelled) return;
        const drafts = j.drafts as ExtensionDraftSet;
        setData(drafts);
        setReplyTo(j.replyTo || "");
        setStyle({ tone: j.styleTone ?? null, samples: j.styleSamples ?? 0 });
        const first =
          drafts.variants.find((v) => v.tone === "formal") ?? drafts.variants[0];
        if (first) {
          setTone(first.tone);
          setSubject(first.subject);
          setBody(first.body);
        }
      } catch (e) {
        if (!cancelled) setError((e as Error).message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [deadline.id]);

  const common = useMemo(
    () => (data ? commonWords(data.variants) : new Set<string>()),
    [data],
  );

  const pick = (v: ExtensionVariant) => {
    setTone(v.tone);
    setSubject(v.subject);
    setBody(v.body);
    setDone("");
  };

  const submit = async (mode: "send" | "draft") => {
    setBusy(mode);
    setError("");
    try {
      const r = await fetch("/api/extension/send", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ deadlineId: deadline.id, subject, body, mode }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.detail || j.error || "Failed");
      setDone(
        mode === "send"
          ? `Sent to ${replyTo || "the recipient"}.`
          : "Saved to your Gmail drafts — send or schedule it from there.",
      );
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      onClick={onClose}
    >
      <div
        className="max-h-[88vh] w-full max-w-4xl overflow-auto rounded-2xl bg-white p-5 shadow-xl dark:bg-zinc-950"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-1 flex items-start justify-between gap-4">
          <div>
            <h3 className="text-lg font-semibold">Ask for an extension</h3>
            <p className="text-xs text-zinc-500">
              {deadline.title}
              {replyTo ? ` · to ${replyTo}` : ""}
            </p>
          </div>
          <button
            onClick={onClose}
            className="rounded p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800"
          >
            ✕
          </button>
        </div>

        {loading && (
          <div className="py-12 text-center text-sm text-zinc-500">
            Reading your past emails to this contact and drafting three variants…
          </div>
        )}

        {error && (
          <div className="my-4 rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
            {error}
          </div>
        )}

        {data && (
          <>
            {/* Feasibility */}
            <div
              className={`mt-3 rounded-xl border p-3 text-sm ${
                data.feasible
                  ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200"
                  : "border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200"
              }`}
            >
              <span className="font-semibold">
                {data.feasible ? "✓ Extension looks reasonable. " : "⚠ Think twice. "}
              </span>
              {data.feasibilityReason}
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs opacity-80">
                <span>Relationship: {Math.round(data.relationshipScore * 100)}% warm</span>
                <span>Asked before: {data.timesAskedBefore}×</span>
                <span>Severity: {data.severity}</span>
                <span>Proposed new date: {fmt(data.proposedNewDeadline)}</span>
              </div>
            </div>

            {style.tone && style.samples > 0 && (
              <p className="mt-3 text-xs text-indigo-600 dark:text-indigo-400">
                ✍️ Calibrated to your <span className="font-semibold">{style.tone}</span> writing
                style with this contact (learned from {style.samples} past email
                {style.samples === 1 ? "" : "s"}).
              </p>
            )}

            {/* Side-by-side variants with diff highlighting */}
            <p className="mt-4 mb-2 text-xs font-semibold uppercase tracking-wide text-zinc-500">
              Compare variants <span className="font-normal normal-case text-zinc-400">— highlighted text differs between them</span>
            </p>
            <div className="grid gap-3 sm:grid-cols-3">
              {data.variants.map((v) => {
                const selected = v.tone === tone;
                return (
                  <button
                    key={v.tone}
                    onClick={() => pick(v)}
                    className={`flex flex-col rounded-xl border p-3 text-left transition-colors ${
                      selected
                        ? "border-indigo-500 ring-2 ring-indigo-500/30"
                        : "border-zinc-200 hover:border-zinc-300 dark:border-zinc-800 dark:hover:border-zinc-700"
                    }`}
                  >
                    <div className="mb-1 flex items-center justify-between">
                      <span className="text-xs font-semibold">{toneLabel[v.tone]}</span>
                      {selected && (
                        <span className="rounded bg-indigo-600 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                          selected
                        </span>
                      )}
                    </div>
                    <div className="mb-1 truncate text-xs font-medium text-zinc-700 dark:text-zinc-300">
                      {v.subject}
                    </div>
                    <DiffText body={v.body} common={common} />
                  </button>
                );
              })}
            </div>

            {/* Inline edit + send */}
            <div className="mt-5">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-zinc-500">
                Review &amp; edit
              </p>
              <input
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Subject"
                className="mb-2 w-full rounded-lg border border-zinc-300 bg-transparent px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-zinc-700"
              />
              <textarea
                value={body}
                onChange={(e) => setBody(e.target.value)}
                rows={9}
                className="w-full resize-y rounded-lg border border-zinc-300 bg-transparent px-3 py-2 text-sm leading-relaxed outline-none focus:border-indigo-500 dark:border-zinc-700"
              />
            </div>

            {done ? (
              <div className="mt-3 rounded-lg border border-emerald-300 bg-emerald-50 p-3 text-sm font-medium text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300">
                ✓ {done}
              </div>
            ) : (
              <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
                {!replyTo && (
                  <span className="mr-auto text-xs text-amber-600">
                    No reply address detected — only saving as a draft is available.
                  </span>
                )}
                <button
                  onClick={() => submit("draft")}
                  disabled={busy !== null || !subject || !body}
                  className="rounded-lg border border-zinc-300 px-4 py-2 text-sm font-medium hover:bg-zinc-100 disabled:opacity-60 dark:border-zinc-700 dark:hover:bg-zinc-900"
                >
                  {busy === "draft" ? "Saving…" : "Save as draft / schedule"}
                </button>
                <button
                  onClick={() => submit("send")}
                  disabled={busy !== null || !subject || !body || !replyTo}
                  className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-60"
                >
                  {busy === "send" ? "Sending…" : "Send now"}
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
