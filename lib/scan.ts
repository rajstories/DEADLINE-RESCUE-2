import "server-only";
import { randomUUID } from "crypto";
import { listRecentMessages, listUpcomingEvents } from "@/lib/google";
import { analyzeMessage, computeRisk } from "@/lib/agents/sentinel";
import { deadlineExistsBySource, upsertDeadline } from "@/lib/firestore";
import type { CalEvent, Deadline, RecentMessage } from "@/lib/types";

// Confidence thresholds for the embedded scanner.
//   >= AUTO_CONFIRM_MIN  -> auto-create an at-risk deadline ("detected")
//   >= BORDERLINE_MIN    -> surface in the Commitment Inbox ("pending")
//   below                -> dropped as noise
export const AUTO_CONFIRM_MIN = 0.6;
export const BORDERLINE_MIN = 0.35;

/** Extract a bare email address from a "Name <addr>" header. */
export function parseEmail(from: string): string {
  const m = from.match(/<([^>]+)>/);
  if (m) return m[1];
  return from.includes("@") ? from.trim() : "";
}

/**
 * Scan a user's recent mail with Sentinel, persist newly-detected deadlines,
 * and return them. Dedupes by source message id.
 */
export async function scanUser(
  email: string,
  accessToken: string,
  max = 12,
): Promise<Deadline[]> {
  const nowISO = new Date().toISOString();

  let events: CalEvent[] = [];
  try {
    events = await listUpcomingEvents(accessToken);
  } catch {
    events = [];
  }
  const sameDayEvents = (iso: string | null) =>
    iso ? events.filter((e) => (e.start || "").slice(0, 10) === iso.slice(0, 10)) : [];
  const congestion = (iso: string | null) => sameDayEvents(iso).length;

  const messages: RecentMessage[] = await listRecentMessages(accessToken, max);
  const created: Deadline[] = [];

  for (const m of messages) {
    const existing = await deadlineExistsBySource(email, m.id).catch(() => null);
    if (existing) continue;

    let s;
    try {
      s = await analyzeMessage(m, nowISO);
    } catch {
      continue;
    }
    // Confidence tiering: high-confidence auto-creates an at-risk deadline;
    // borderline lands in the Commitment Inbox for one-tap confirmation;
    // anything weaker is noise and dropped.
    if (!s.isCommitment || s.confidence < BORDERLINE_MIN) continue;
    const status: Deadline["status"] =
      s.confidence >= AUTO_CONFIRM_MIN ? "detected" : "pending";

    // Cross-reference the calendar so the user sees if the deadline collides
    // with something already booked that day.
    const clashes = sameDayEvents(s.dueAt);
    const calendarConflict =
      clashes.length > 0
        ? `Heads up: ${clashes.length} event${clashes.length > 1 ? "s" : ""} already on your calendar that day (e.g. "${clashes[0].summary}").`
        : undefined;

    const d: Deadline = {
      id: randomUUID(),
      userEmail: email,
      source: "email",
      sourceId: m.id,
      title: s.title,
      text: m.body,
      dueAt: s.dueAt,
      counterparty: s.counterparty,
      replyTo: parseEmail(m.from),
      threadId: m.threadId,
      deliverableType: s.deliverableType,
      commitmentType: s.commitmentType,
      urgency: s.urgency,
      confidence: s.confidence,
      calendarConflict,
      riskScore: computeRisk(s.dueAt, congestion(s.dueAt), s.urgency),
      status,
      createdAt: Date.now(),
    };
    try {
      await upsertDeadline(d);
      created.push(d);
    } catch {
      /* ignore individual persist failures */
    }
  }
  return created;
}
