import "server-only";
import { randomUUID } from "crypto";
import { genJSON, Type } from "@/lib/gemini";
import {
  createGmailDraft,
  createGoogleDoc,
  createTask,
  getBusyIntervals,
  pickFocusSlot,
} from "@/lib/google";
import { getStyleConstraint } from "@/lib/style";
import type {
  Deadline,
  Deliverable,
  DocDraft,
  EmailDraft,
  PlanResult,
} from "@/lib/types";

function base(deadline: Deadline): Pick<
  Deliverable,
  "id" | "deadlineId" | "userEmail" | "status" | "createdAt"
> {
  return {
    id: randomUUID(),
    deadlineId: deadline.id,
    userEmail: deadline.userEmail,
    status: "prepared",
    createdAt: Date.now(),
  };
}

// ---- Email ----
const EMAIL_SYSTEM = `You are the Email Executor. Draft a concise, professional reply
the user can send to handle this commitment, in the user's voice (warm, clear, direct).
Do not invent facts or make promises beyond acknowledging the request and indicating
when it will be handled. Output JSON {subject, body}. End with a generic sign-off
like "Best,".`;

const emailSchema = {
  type: Type.OBJECT,
  properties: { subject: { type: Type.STRING }, body: { type: Type.STRING } },
  required: ["subject", "body"],
};

export async function draftEmailDeliverable(
  accessToken: string,
  deadline: Deadline,
): Promise<Deliverable> {
  // Calibrate the draft to how the user actually writes to this contact.
  const style = await getStyleConstraint(
    deadline.userEmail,
    deadline.replyTo ?? "",
    accessToken,
  ).catch(() => "");
  const draft = await genJSON<EmailDraft>({
    system: style ? `${EMAIL_SYSTEM}\n\n${style}` : EMAIL_SYSTEM,
    user: `Original message context:\n${deadline.text.slice(0, 2000)}\n\nCounterparty: ${deadline.counterparty ?? "the sender"}\nCommitment: ${deadline.title}`,
    schema: emailSchema,
  });
  const to = deadline.replyTo ?? "";
  let draftId = "";
  if (to) {
    const r = await createGmailDraft(accessToken, {
      to,
      subject: draft.subject,
      body: draft.body,
      threadId: deadline.threadId,
    });
    draftId = r.draftId;
  }
  return {
    ...base(deadline),
    type: "email",
    emailDraft: draft,
    draftId,
    threadId: deadline.threadId,
    to,
  };
}

// ---- Doc ----
const DOC_SYSTEM = `You are the Document Executor. Produce a useful first draft /
structured outline that gives the user an 80%-done starting point for this deliverable.
Use 3-6 sections with concrete content (not placeholders). Output JSON
{docTitle, sections:[{heading, body}]}.`;

const docSchema = {
  type: Type.OBJECT,
  properties: {
    docTitle: { type: Type.STRING },
    sections: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: { heading: { type: Type.STRING }, body: { type: Type.STRING } },
        required: ["heading", "body"],
      },
    },
  },
  required: ["docTitle", "sections"],
};

export async function createDocDeliverable(
  accessToken: string,
  deadline: Deadline,
): Promise<Deliverable> {
  const draft = await genJSON<DocDraft>({
    system: DOC_SYSTEM,
    user: `Deliverable: ${deadline.title}\nContext:\n${deadline.text.slice(0, 2000)}`,
    schema: docSchema,
  });
  const { url } = await createGoogleDoc(accessToken, draft.docTitle, draft.sections);
  return {
    ...base(deadline),
    type: "doc",
    docTitle: draft.docTitle,
    docUrl: url,
  };
}

// ---- Calendar slot (proposed, not yet created) ----
export async function proposeSlotDeliverable(
  accessToken: string,
  deadline: Deadline,
): Promise<Deliverable> {
  const timeMin = new Date().toISOString();
  const timeMax =
    deadline.dueAt ?? new Date(Date.now() + 5 * 86_400_000).toISOString();
  let busy: { start: string; end: string }[] = [];
  try {
    busy = await getBusyIntervals(accessToken, timeMin, timeMax);
  } catch {
    busy = [];
  }
  const slot = pickFocusSlot(busy, 60, 5);
  return { ...base(deadline), type: "event", eventDraft: slot };
}

// ---- Tasks ----
export async function createTasksDeliverable(
  accessToken: string,
  deadline: Deadline,
  plan: PlanResult | undefined,
): Promise<Deliverable> {
  const subs = plan?.subTasks?.length
    ? plan.subTasks
    : [{ title: deadline.title, estimatedMins: 60, dueAt: deadline.dueAt ?? "" }];
  let created = 0;
  for (const s of subs) {
    try {
      await createTask(accessToken, s.title, s.dueAt || undefined);
      created++;
    } catch {
      /* skip individual failures */
    }
  }
  return {
    ...base(deadline),
    type: "task",
    taskSummary: `${created} sub-task${created === 1 ? "" : "s"} created in Google Tasks`,
  };
}
