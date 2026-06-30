import "server-only";
import { genJSON, Type } from "@/lib/gemini";
import type { RecentMessage, SentinelResult, Urgency } from "@/lib/types";

const SYSTEM = `You are Sentinel, the monitoring agent in a deadline-rescue system.
Read ONE email and decide whether it carries a temporal COMMITMENT the user now
owns. Capture BOTH directions:
 1. Something someone is asking the user for — "can you send X by Friday?",
    "please review by EOD", an assignment, an RSVP, a bill to pay.
 2. Something the USER themselves promised in an email they SENT — commitment
    language like "I'll send the deck tomorrow", "I'll have it by Monday",
    "I'll review and get back to you", "let me circle back before the call".
These soft promises never make it onto a calendar, so they matter most.
Watch for: explicit dates, relative references ("next week", "COB today",
"by EOD Thursday"), urgency language, and commitment verbs ("I'll send/have/review").
Ignore newsletters, promotions, receipts, automated notifications, and pure FYI.

Extract:
- a concise actionable title (imperative, from the user's POV);
- dueAt: the deadline as ISO 8601, normalizing relative expressions against
  "Today" given below (else null);
- deliverableType: the artifact needed to satisfy it;
- commitmentType: deliverable | meeting | reply;
- urgency: low | medium | high (high = due within ~24h or explicitly urgent);
- counterparty: the other person/party;
- a one-sentence summary;
- confidence 0..1 that this is a real, actionable commitment.
Output strict JSON matching the schema.`;

const schema = {
  type: Type.OBJECT,
  properties: {
    isCommitment: { type: Type.BOOLEAN },
    title: { type: Type.STRING },
    dueAt: { type: Type.STRING, nullable: true },
    deliverableType: {
      type: Type.STRING,
      enum: ["email", "doc", "event", "task", "mixed"],
    },
    commitmentType: {
      type: Type.STRING,
      enum: ["deliverable", "meeting", "reply"],
    },
    urgency: {
      type: Type.STRING,
      enum: ["low", "medium", "high"],
    },
    counterparty: { type: Type.STRING },
    summary: { type: Type.STRING },
    confidence: { type: Type.NUMBER },
  },
  required: [
    "isCommitment",
    "title",
    "deliverableType",
    "commitmentType",
    "urgency",
    "counterparty",
    "summary",
    "confidence",
  ],
};

export async function analyzeMessage(
  msg: RecentMessage,
  nowISO: string,
): Promise<SentinelResult> {
  const user = `Today is ${nowISO}.
From: ${msg.from}
Date: ${msg.date}
Subject: ${msg.subject}
Body:
${msg.body}`;
  return genJSON<SentinelResult>({ system: SYSTEM, user, schema });
}

/** Deterministic miss-risk score (0..100): proximity x no-progress x congestion. */
export function computeRisk(
  dueAt: string | null,
  congestionCount: number,
  urgency: Urgency = "medium",
): number {
  let proximity = 0.4; // unknown due date -> moderate
  if (dueAt) {
    const hrs = (new Date(dueAt).getTime() - Date.now()) / 3.6e6;
    proximity = hrs < 0 ? 1 : Math.max(0, Math.min(1, 1 - hrs / 168)); // 1-week window
  }
  // When no date is parseable, let the model's urgency read stand in for proximity.
  if (!dueAt) proximity = urgency === "high" ? 0.85 : urgency === "low" ? 0.25 : 0.4;
  const congestion = Math.max(0, Math.min(1, congestionCount / 5));
  const noProgress = 1; // freshly detected => assume nothing done
  const score = 0.6 * proximity + 0.2 * noProgress + 0.2 * congestion;
  return Math.round(score * 100);
}
