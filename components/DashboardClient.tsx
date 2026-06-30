"use client";

import { useCallback, useEffect, useState } from "react";
import type {
  Deadline,
  Deliverable,
  OverflowItem,
  PlanBlock,
  RescueResult,
  StatusUpdate,
  StyleProfile,
} from "@/lib/types";
import DeadlineCard from "@/components/DeadlineCard";
import CommitmentInbox from "@/components/CommitmentInbox";
import StakeholderUpdates from "@/components/StakeholderUpdates";
import StyleProfiles from "@/components/StyleProfiles";
import TodayPlan from "@/components/TodayPlan";
import AgentTrace from "@/components/AgentTrace";
import ExtensionDialog from "@/components/ExtensionDialog";
import VoiceButton from "@/components/VoiceButton";

export default function DashboardClient() {
  const [deadlines, setDeadlines] = useState<Deadline[]>([]);
  const [results, setResults] = useState<Record<string, RescueResult>>({});
  const [rescuing, setRescuing] = useState<Record<string, boolean>>({});
  const [scanning, setScanning] = useState(false);
  const [traceFor, setTraceFor] = useState<RescueResult | null>(null);
  const [extensionFor, setExtensionFor] = useState<Deadline | null>(null);
  const [updates, setUpdates] = useState<StatusUpdate[]>([]);
  const [profiles, setProfiles] = useState<StyleProfile[]>([]);
  const [planBlocks, setPlanBlocks] = useState<PlanBlock[]>([]);
  const [planOverflow, setPlanOverflow] = useState<OverflowItem[]>([]);
  const [history, setHistory] = useState<{ count: number; multiplier: number | null }>({
    count: 0,
    multiplier: null,
  });
  const [briefing, setBriefing] = useState("");
  const [error, setError] = useState("");

  const loadUpdates = useCallback(async () => {
    try {
      const r = await fetch("/api/status-updates");
      const j = await r.json();
      if (r.ok) setUpdates(j.updates ?? []);
    } catch {
      /* non-fatal */
    }
  }, []);

  const loadProfiles = useCallback(async () => {
    try {
      const r = await fetch("/api/style");
      const j = await r.json();
      if (r.ok) setProfiles(j.profiles ?? []);
    } catch {
      /* non-fatal */
    }
  }, []);

  const loadPlan = useCallback(async () => {
    try {
      const r = await fetch("/api/today-plan");
      const j = await r.json();
      if (r.ok) {
        setPlanBlocks(j.blocks ?? []);
        setPlanOverflow(j.overflow ?? []);
      }
    } catch {
      /* non-fatal */
    }
  }, []);

  const loadHistory = useCallback(async () => {
    try {
      const r = await fetch("/api/history");
      const j = await r.json();
      if (r.ok) setHistory({ count: j.count ?? 0, multiplier: j.multiplier ?? null });
    } catch {
      /* non-fatal */
    }
  }, []);

  const scan = useCallback(async () => {
    setScanning(true);
    setError("");
    try {
      const r = await fetch("/api/scan");
      const j = await r.json();
      if (!r.ok) throw new Error(j.detail || j.error || "Scan failed");
      setDeadlines(j.deadlines ?? []);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setScanning(false);
    }
  }, []);

  useEffect(() => {
    // Scan first so deadlines are persisted, then derive style/plan from them.
    scan().then(() => {
      loadProfiles();
      loadPlan();
    });
    loadUpdates();
    loadHistory();
    fetch("/api/briefing")
      .then((r) => r.json())
      .then((j) => setBriefing(j.text || ""))
      .catch(() => {});
  }, [scan, loadUpdates, loadProfiles, loadPlan, loadHistory]);

  const rescue = async (id: string) => {
    setRescuing((p) => ({ ...p, [id]: true }));
    setError("");
    try {
      const r = await fetch("/api/rescue", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ deadlineId: id }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.detail || j.error || "Rescue failed");
      setResults((p) => ({ ...p, [id]: j as RescueResult }));
      setDeadlines((p) =>
        p.map((d) => (d.id === id ? { ...d, status: "prepared" } : d)),
      );
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setRescuing((p) => ({ ...p, [id]: false }));
    }
  };

  // Commitment Inbox: confirm promotes a borderline item to an at-risk
  // deadline; dismiss removes it for good.
  const decide = async (id: string, action: "confirm" | "dismiss") => {
    setError("");
    try {
      const r = await fetch("/api/commitment", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ deadlineId: id, action }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.detail || j.error || "Update failed");
      setDeadlines((p) =>
        action === "confirm"
          ? p.map((d) => (d.id === id ? { ...d, status: "detected" } : d))
          : p.filter((d) => d.id !== id),
      );
    } catch (e) {
      setError((e as Error).message);
    }
  };

  // Proactive stakeholder updates: approve sends the (optionally edited)
  // primary note now; dismiss cancels it (and the 30-min auto fallback).
  const resolveUpdate = async (
    id: string,
    action: "approve" | "dismiss",
    subject?: string,
    body?: string,
  ) => {
    setError("");
    try {
      const r = await fetch("/api/status-update", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id, action, subject, body }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.detail || j.error || "Update failed");
      setUpdates((p) =>
        action === "dismiss"
          ? p.filter((s) => s.id !== id)
          : p.map((s) =>
              s.id === id ? { ...s, state: "approved", sentAt: Date.now() } : s,
            ),
      );
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const approve = async (deliverableId: string, deadlineId: string) => {
    setError("");
    try {
      const r = await fetch("/api/approve", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ deliverableId }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.detail || j.error || "Approve failed");
      setResults((p) => {
        const res = p[deadlineId];
        if (!res) return p;
        return {
          ...p,
          [deadlineId]: {
            ...res,
            deliverables: res.deliverables.map((d: Deliverable) =>
              d.id === deliverableId ? (j.deliverable as Deliverable) : d,
            ),
          },
        };
      });
    } catch (e) {
      setError((e as Error).message);
    }
  };

  // Learning loop: mark done, log actual vs. estimated time, refresh the
  // outside-view multiplier and today's plan.
  const complete = async (id: string, actualMins: number | null) => {
    setError("");
    setDeadlines((p) => p.filter((d) => d.id !== id));
    setPlanBlocks((p) => p.filter((b) => b.deadlineId !== id));
    try {
      const r = await fetch("/api/complete", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ deadlineId: id, actualMins }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.detail || j.error || "Could not mark done");
      loadHistory();
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const bookPlan = async (blocks: PlanBlock[]) => {
    setError("");
    try {
      const r = await fetch("/api/today-plan", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ blocks }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.detail || j.error || "Could not book plan");
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const pending = deadlines.filter((d) => d.status === "pending");
  const active = deadlines.filter(
    (d) => d.status !== "pending" && d.status !== "done",
  );

  return (
    <main className="mx-auto max-w-5xl px-6 py-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">At-risk deadlines</h1>
          <p className="text-sm text-zinc-500">
            Detected from your inbox. Click Rescue and the agents prepare everything.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <VoiceButton />
          <button
            onClick={scan}
            disabled={scanning}
            className="rounded-full bg-indigo-600 px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-indigo-500 disabled:opacity-60"
          >
            {scanning ? "Scanning…" : "Scan now"}
          </button>
        </div>
      </div>

      {briefing && (
        <div className="mb-6 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-200">
          <span className="font-semibold">While you slept: </span>
          {briefing}
        </div>
      )}

      {history.count > 0 && (
        <div className="mb-6 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-200">
          <span className="font-semibold">📈 Learning from {history.count} completed task
          {history.count === 1 ? "" : "s"}. </span>
          {history.multiplier
            ? `Your work tends to take ~${history.multiplier}× your first estimate — plans now budget for that.`
            : "Mark tasks done with the time they took to sharpen future estimates."}
        </div>
      )}

      <TodayPlan blocks={planBlocks} overflow={planOverflow} onBook={bookPlan} />

      {error && (
        <div className="mb-6 rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
          {error}
        </div>
      )}

      <StyleProfiles profiles={profiles} />

      <StakeholderUpdates
        items={updates}
        onApprove={(id, subject, body) =>
          resolveUpdate(id, "approve", subject, body)
        }
        onDismiss={(id) => resolveUpdate(id, "dismiss")}
      />

      <CommitmentInbox
        items={pending}
        onConfirm={(id) => decide(id, "confirm")}
        onDismiss={(id) => decide(id, "dismiss")}
      />

      {!scanning && active.length === 0 && pending.length === 0 && (
        <div className="rounded-xl border border-dashed border-zinc-300 p-10 text-center text-zinc-500 dark:border-zinc-700">
          No at-risk deadlines detected yet. Send yourself a test email like
          &quot;Can you send the Q3 summary by Friday?&quot; then hit Scan now.
        </div>
      )}

      <div className="grid gap-4">
        {active.map((d) => (
          <DeadlineCard
            key={d.id}
            deadline={d}
            result={results[d.id]}
            rescuing={!!rescuing[d.id]}
            onRescue={() => rescue(d.id)}
            onApprove={(deliverableId) => approve(deliverableId, d.id)}
            onShowTrace={() => results[d.id] && setTraceFor(results[d.id])}
            onExtension={() => setExtensionFor(d)}
            onComplete={(actualMins) => complete(d.id, actualMins)}
          />
        ))}
      </div>

      {traceFor && <AgentTrace result={traceFor} onClose={() => setTraceFor(null)} />}
      {extensionFor && (
        <ExtensionDialog
          deadline={extensionFor}
          onClose={() => setExtensionFor(null)}
        />
      )}
    </main>
  );
}
