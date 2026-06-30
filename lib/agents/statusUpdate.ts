import "server-only";
import { genJSON, Type } from "@/lib/gemini";
import type { Deadline, RecentMessage } from "@/lib/types";

export interface StatusUpdateDraft {
  subject: string;
  body: string; // primary — proactive, specific
  autoBody: string; // gentler fallback auto-sent if no approval
  revisedEta: string | null;
  reason: string;
}

const SYSTEM = `You are the Status Update Agent. A task the user owes a stakeholder is
running late — it's past most of its time budget but isn't done. Write the brief,
proactive "heads up" that conscientious professionals send before being asked
("just flagging that X is taking a little longer — you'll have it by Y").

Produce TWO versions, both in the user's voice, both addressed to the stakeholder:
 - body: the primary update. 2-3 sentences MAX. State current status, give the revised
   ETA provided below, and a short, generalized, non-embarrassing reason. Confident and
   courteous, not apologetic or grovelling.
 - autoBody: an even softer, shorter fallback (1-2 sentences) — a light "still on it,
   will have it to you shortly" note with no firm new commitment beyond "soon". This is
   sent automatically if the user doesn't approve in time, so keep it low-risk.

Match the tone/greeting/sign-off of the user's past emails below when present. Do not
invent specifics or over-promise. Echo the revised ETA as revisedEta (ISO) and give the
one-line reason. Output strict JSON for the schema.`;

const schema = {
  type: Type.OBJECT,
  properties: {
    subject: { type: Type.STRING },
    body: { type: Type.STRING },
    autoBody: { type: Type.STRING },
    revisedEta: { type: Type.STRING, nullable: true },
    reason: { type: Type.STRING },
  },
  required: ["subject", "body", "autoBody", "reason"],
};

function styleCorpus(past: RecentMessage[]): string {
  if (past.length === 0) return "(no prior emails — use a neutral professional voice)";
  return past
    .slice(0, 3)
    .map((m, i) => `--- Past email ${i + 1} ---\n${m.body.slice(0, 600)}`)
    .join("\n\n");
}

export async function draftStatusUpdate(
  deadline: Deadline,
  elapsedPct: number,
  suggestedEta: string,
  past: RecentMessage[] = [],
  styleConstraint = "",
): Promise<StatusUpdateDraft> {
  const user = `Task: ${deadline.title}
Stakeholder: ${deadline.counterparty ?? "the recipient"}
Original due: ${deadline.dueAt ?? "unspecified"}
Time budget consumed: ${Math.round(elapsedPct * 100)}%
Suggested revised ETA (already calculated): ${suggestedEta}

Original message context:
${deadline.text.slice(0, 1200)}

User's past emails to this contact (mirror this voice):
${styleCorpus(past)}`;

  const system = styleConstraint ? `${SYSTEM}\n\n${styleConstraint}` : SYSTEM;
  const draft = await genJSON<StatusUpdateDraft>({ system, user, schema });
  draft.revisedEta = suggestedEta; // anchor to our deterministic estimate
  return draft;
}
