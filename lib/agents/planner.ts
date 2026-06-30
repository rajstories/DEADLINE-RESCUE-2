import "server-only";
import { genJSON, Type } from "@/lib/gemini";
import type { Deadline, PlanResult, TaskHistory } from "@/lib/types";

const SYSTEM = `You are Planner, an agent that turns a looming deadline into an
actionable, behaviorally-optimized plan. Apply established behavioral science:
1) Decompose the work into 3-6 small, concrete sub-tasks.
2) Give each sub-task an EVENLY-SPACED sub-deadline between now and the final due
   date (evenly-spaced deadlines outperform a single end-deadline).
3) Write if-then implementation intentions: "If <specific cue/time>, then <action>"
   (these reliably boost follow-through, especially for getting started).
4) Take the OUTSIDE VIEW: if the user's task history shows similar work took longer
   than naive estimates, inflate durations and explain it in outsideViewNote.
5) Decide which deliverables are needed: any of email, doc, event, task (or mixed).
Output strict JSON matching the schema. All timestamps must be ISO 8601.`;

const schema = {
  type: Type.OBJECT,
  properties: {
    subTasks: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          estimatedMins: { type: Type.NUMBER },
          dueAt: { type: Type.STRING },
        },
        required: ["title", "estimatedMins", "dueAt"],
      },
    },
    implementationIntentions: { type: Type.ARRAY, items: { type: Type.STRING } },
    spacedSchedule: { type: Type.ARRAY, items: { type: Type.STRING } },
    neededDeliverables: {
      type: Type.ARRAY,
      items: {
        type: Type.STRING,
        enum: ["email", "doc", "event", "task", "mixed"],
      },
    },
    outsideViewNote: { type: Type.STRING },
  },
  required: [
    "subTasks",
    "implementationIntentions",
    "spacedSchedule",
    "neededDeliverables",
    "outsideViewNote",
  ],
};

export async function makePlan(
  deadline: Deadline,
  taskHistory: TaskHistory[],
): Promise<PlanResult> {
  const hist = taskHistory.length
    ? taskHistory
        .map((h) => `${h.category}: est ${h.estimatedMins}m, actual ${h.actualMins}m`)
        .join("; ")
    : "no history yet";
  const user = `Now: ${new Date().toISOString()}
Deadline title: ${deadline.title}
Due at: ${deadline.dueAt ?? "unspecified (treat as ~3 days out)"}
Deliverable type: ${deadline.deliverableType}
Context: ${deadline.text.slice(0, 1500)}
User task history (for outside-view correction): ${hist}`;
  return genJSON<PlanResult>({ system: SYSTEM, user, schema });
}
