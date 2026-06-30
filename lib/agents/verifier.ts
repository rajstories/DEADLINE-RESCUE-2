import "server-only";
import { genJSON, Type } from "@/lib/gemini";
import type { Deadline, Deliverable, VerifierResult } from "@/lib/types";

const SYSTEM = `You are Verifier, a strict critic in a deadline-rescue system.
Review the prepared deliverables for correctness, professional tone, completeness,
and safety (no fabricated commitments, no leaked sensitive data, no hallucinated
facts). Return JSON {pass:boolean, issues:string[]}. Pass unless there is a real
problem; list concrete, specific issues when you do not pass.`;

const schema = {
  type: Type.OBJECT,
  properties: {
    pass: { type: Type.BOOLEAN },
    issues: { type: Type.ARRAY, items: { type: Type.STRING } },
  },
  required: ["pass", "issues"],
};

export async function verify(
  deadline: Deadline,
  deliverables: Deliverable[],
): Promise<VerifierResult> {
  const desc = deliverables
    .map((d) => {
      if (d.type === "email")
        return `EMAIL — subject: ${d.emailDraft?.subject}\n${d.emailDraft?.body}`;
      if (d.type === "doc") return `DOC — ${d.docTitle} (${d.docUrl})`;
      if (d.type === "event")
        return `EVENT — proposed ${d.eventDraft?.start} (${d.eventDraft?.rationale})`;
      return `TASKS — ${d.taskSummary}`;
    })
    .join("\n\n");
  return genJSON<VerifierResult>({
    system: SYSTEM,
    user: `Commitment: ${deadline.title}\nDue: ${deadline.dueAt ?? "unspecified"}\n\nPrepared deliverables:\n${desc}`,
    schema,
  });
}
