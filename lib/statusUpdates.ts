import "server-only";
import { randomUUID } from "crypto";
import {
  listDeadlines,
  listStatusUpdates,
  saveStatusUpdate,
  statusUpdateExistsForDeadline,
} from "@/lib/firestore";
import { createGmailDraft, listSentMessagesToContact, sendGmailDraft } from "@/lib/google";
import { draftStatusUpdate } from "@/lib/agents/statusUpdate";
import { getStyleConstraint } from "@/lib/style";
import type { Deadline, DeadlineStatus, StatusUpdate } from "@/lib/types";

// Trigger thresholds from the spec: fire when >=70% of the time budget is gone
// but the task is <50% complete.
export const ELAPSED_TRIGGER = 0.7;
export const COMPLETION_TRIGGER = 0.5;
// Auto-send the gentler version if the user hasn't approved within 30 minutes.
export const AUTO_SEND_AFTER_MS = 30 * 60 * 1000;

// Rough completion proxy from pipeline status (no explicit % tracking yet).
const COMPLETION: Record<DeadlineStatus, number> = {
  pending: 0,
  detected: 0,
  prepared: 0.4,
  approved: 0.85,
  done: 1,
  dismissed: 1,
};

export interface Progress {
  elapsedPct: number; // 0..1+ (can exceed 1 when overdue)
  completionPct: number;
  atRisk: boolean;
}

/** Compute time-budget consumption vs. completion for a deadline. */
export function computeProgress(d: Deadline): Progress {
  const completionPct = COMPLETION[d.status] ?? 0;
  if (!d.dueAt) return { elapsedPct: 0, completionPct, atRisk: false };
  const due = new Date(d.dueAt).getTime();
  const start = d.createdAt;
  if (isNaN(due) || due <= start) {
    // No usable window; treat a past-due item as fully elapsed.
    const overdue = !isNaN(due) && due < Date.now();
    return { elapsedPct: overdue ? 1 : 0, completionPct, atRisk: overdue && completionPct < COMPLETION_TRIGGER };
  }
  const elapsedPct = (Date.now() - start) / (due - start);
  const atRisk =
    (d.status === "detected" || d.status === "prepared") &&
    elapsedPct >= ELAPSED_TRIGGER &&
    completionPct < COMPLETION_TRIGGER;
  return { elapsedPct: Math.max(0, elapsedPct), completionPct, atRisk };
}

/** A revised ETA calculated deterministically: a short buffer past the due date. */
export function suggestRevisedEta(dueAt: string | null): string {
  const now = Date.now();
  const due = dueAt ? new Date(dueAt).getTime() : now;
  const base = isNaN(due) ? now : Math.max(due, now);
  return new Date(base + 2 * 86_400_000).toISOString(); // +2 days
}

/**
 * Monitor a user's tasks and manage proactive stakeholder updates.
 *  - Queues a fresh update for any newly at-risk task (>=70% time, <50% done).
 *  - When `autoSend` is true (unattended cron), sends the gentler fallback for any
 *    queued update whose 30-minute approval window has lapsed.
 * Returns counts for observability.
 */
export async function sweepStatusUpdates(
  email: string,
  accessToken: string,
  opts: { autoSend?: boolean } = {},
): Promise<{ queued: number; autoSent: number }> {
  let queued = 0;
  let autoSent = 0;

  // 1) Draft + queue updates for newly at-risk tasks.
  const deadlines = await listDeadlines(email).catch(() => []);
  for (const d of deadlines) {
    const { elapsedPct, atRisk } = computeProgress(d);
    if (!atRisk) continue;
    const to = d.replyTo ?? "";
    if (!to) continue; // can't notify without a stakeholder address
    if (await statusUpdateExistsForDeadline(d.id).catch(() => true)) continue;

    try {
      const past = await listSentMessagesToContact(accessToken, to, 3).catch(() => []);
      const style = await getStyleConstraint(email, to, accessToken).catch(() => "");
      const suggestedEta = suggestRevisedEta(d.dueAt);
      const draft = await draftStatusUpdate(d, elapsedPct, suggestedEta, past, style);
      const now = Date.now();
      const su: StatusUpdate = {
        id: randomUUID(),
        deadlineId: d.id,
        userEmail: email,
        to,
        counterparty: d.counterparty,
        subject: draft.subject,
        body: draft.body,
        autoBody: draft.autoBody,
        revisedEta: draft.revisedEta ?? suggestedEta,
        reason: draft.reason,
        elapsedPct,
        state: "queued",
        threadId: d.threadId,
        queuedAt: now,
        autoSendAt: now + AUTO_SEND_AFTER_MS,
      };
      await saveStatusUpdate(su);
      queued++;
    } catch {
      /* skip this deadline on any failure */
    }
  }

  // 2) Auto-send the gentler version for lapsed approvals (cron only).
  if (opts.autoSend) {
    const updates = await listStatusUpdates(email).catch(() => []);
    const now = Date.now();
    for (const su of updates) {
      if (su.state !== "queued" || now < su.autoSendAt) continue;
      try {
        const { draftId } = await createGmailDraft(accessToken, {
          to: su.to,
          subject: su.subject,
          body: su.autoBody,
          threadId: su.threadId,
        });
        await sendGmailDraft(accessToken, draftId);
        await saveStatusUpdate({ ...su, state: "auto_sent", sentAt: Date.now() });
        autoSent++;
      } catch {
        /* skip on failure; will retry next sweep */
      }
    }
  }

  return { queued, autoSent };
}
