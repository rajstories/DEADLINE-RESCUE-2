import "server-only";
import { genJSON, Type } from "@/lib/gemini";
import type { CoachResult, Deadline } from "@/lib/types";

const SYSTEM = `You are Coach, a behavioral-science nudge agent. Given a deadline and
its miss-risk, choose exactly ONE intervention:
- "nudge": a fresh-start-timed kickoff message,
- "accountability": suggest telling a specific person you'll deliver,
- "stake": suggest a small self-imposed stake for follow-through.
Time it to the next natural fresh-start landmark (tomorrow morning, Monday, the 1st
of the month). Write a short, specific, motivating message (<= 2 sentences).
Output JSON {type, message, landmark}.`;

const schema = {
  type: Type.OBJECT,
  properties: {
    type: { type: Type.STRING, enum: ["nudge", "stake", "accountability"] },
    message: { type: Type.STRING },
    landmark: { type: Type.STRING },
  },
  required: ["type", "message", "landmark"],
};

export async function coach(deadline: Deadline): Promise<CoachResult> {
  return genJSON<CoachResult>({
    system: SYSTEM,
    user: `Today: ${new Date().toISOString()}
Commitment: ${deadline.title}
Due: ${deadline.dueAt ?? "unspecified"}
Miss-risk (0-100): ${deadline.riskScore}`,
    schema,
  });
}
