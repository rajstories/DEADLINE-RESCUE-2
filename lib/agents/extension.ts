import "server-only";
import { genJSON, Type } from "@/lib/gemini";
import type {
  Deadline,
  ExtensionDraftSet,
  RecentMessage,
} from "@/lib/types";

const SYSTEM = `You are the Extension Agent. The user is overloaded and a deadline is
at risk. Your job: write a polished, professional email asking the counterparty for a
deadline extension — in the USER's own voice.

First judge FEASIBILITY. Weigh the relationship warmth, how sensitive/hard the deadline
looks, and how many times the user has already asked this person for more time (infer
from the prior emails). If asking is clearly inappropriate (e.g. a hard external/legal
cutoff, or they've already pushed this person repeatedly), set feasible=false and explain
briefly — but STILL produce the variants so the user can decide.

Then write THREE variants of the request, each a complete email:
 - "formal": polished and professional, full sentences, courteous.
 - "semi-casual": warm and natural, lighter, still respectful.
 - "brief": 2-3 sentences, gets straight to the point.

Rules for every variant:
 - Match the tone, greeting style, sign-off, and vocabulary of the user's PAST emails below.
 - Give a generalized, non-embarrassing reason (e.g. "competing priorities this week"),
   never anything humiliating or oversharing.
 - Propose the new deadline provided below ("Suggested new deadline").
 - Calibrate the apology to severity: light for low, sincere for high. Never grovel.
 - Do not invent facts or commitments beyond the request itself.

Set relationshipScore 0..1 (warmth), timesAskedBefore (integer), severity, and echo the
suggested new deadline as proposedNewDeadline (ISO). Output strict JSON for the schema.`;

const variantSchema = {
  type: Type.OBJECT,
  properties: {
    tone: { type: Type.STRING, enum: ["formal", "semi-casual", "brief"] },
    subject: { type: Type.STRING },
    body: { type: Type.STRING },
  },
  required: ["tone", "subject", "body"],
};

const schema = {
  type: Type.OBJECT,
  properties: {
    feasible: { type: Type.BOOLEAN },
    feasibilityReason: { type: Type.STRING },
    relationshipScore: { type: Type.NUMBER },
    timesAskedBefore: { type: Type.NUMBER },
    severity: { type: Type.STRING, enum: ["low", "medium", "high"] },
    proposedNewDeadline: { type: Type.STRING, nullable: true },
    variants: { type: Type.ARRAY, items: variantSchema },
  },
  required: [
    "feasible",
    "feasibilityReason",
    "relationshipScore",
    "timesAskedBefore",
    "severity",
    "variants",
  ],
};

/**
 * Deterministically propose a new deadline from the user's current load: the more
 * active deadlines, the longer the buffer (2 days base + 1/active item, capped at 7).
 * Anchored to the original due date when known, else to now.
 */
export function proposeNewDeadline(
  dueAt: string | null,
  activeLoad: number,
): string {
  const bufferDays = Math.min(7, 2 + Math.max(0, activeLoad));
  const anchor = dueAt ? new Date(dueAt) : new Date();
  const base = isNaN(anchor.getTime()) ? new Date() : anchor;
  const proposed = new Date(base.getTime() + bufferDays * 86_400_000);
  return proposed.toISOString();
}

function styleCorpus(past: RecentMessage[]): string {
  if (past.length === 0) {
    return "(no prior emails to this contact — use a neutral professional voice)";
  }
  return past
    .slice(0, 5)
    .map((m, i) => `--- Past email ${i + 1} ---\n${m.body.slice(0, 800)}`)
    .join("\n\n");
}

export async function draftExtension(
  deadline: Deadline,
  past: RecentMessage[],
  activeLoad: number,
  styleConstraint = "",
): Promise<ExtensionDraftSet> {
  const suggested = proposeNewDeadline(deadline.dueAt, activeLoad);
  const user = `Commitment: ${deadline.title}
Original due: ${deadline.dueAt ?? "unspecified"}
Counterparty: ${deadline.counterparty ?? "the recipient"}
Current active deadlines on the user's plate: ${activeLoad}
Suggested new deadline (already calculated from load): ${suggested}

Original message context:
${deadline.text.slice(0, 1500)}

The user's past emails to this contact (mirror this voice):
${styleCorpus(past)}`;

  const system = styleConstraint ? `${SYSTEM}\n\n${styleConstraint}` : SYSTEM;
  const result = await genJSON<ExtensionDraftSet>({ system, user, schema });
  // Guard: always anchor to our deterministic suggestion.
  result.proposedNewDeadline = suggested;
  return result;
}
