import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getDeadline } from "@/lib/firestore";
import { createGmailDraft, sendGmailDraft } from "@/lib/google";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Send (or save as a Gmail draft for later) the user's chosen, possibly-edited
// extension-request email. Threaded onto the original conversation.
//   mode "send"  -> creates the draft and sends it immediately
//   mode "draft" -> creates the draft only; user sends/schedules it from Gmail
export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user?.email || !session.accessToken) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const { deadlineId, subject, body, mode } = (await req.json()) as {
    deadlineId?: string;
    subject?: string;
    body?: string;
    mode?: "send" | "draft";
  };
  if (!deadlineId || !subject || !body) {
    return NextResponse.json(
      { error: "deadlineId, subject and body required" },
      { status: 400 },
    );
  }

  const deadline = await getDeadline(deadlineId);
  if (!deadline) return NextResponse.json({ error: "not_found" }, { status: 404 });
  if (deadline.userEmail !== session.user.email) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  const to = deadline.replyTo ?? "";
  if (!to) {
    return NextResponse.json(
      { error: "no_recipient", detail: "No reply address was detected for this contact." },
      { status: 400 },
    );
  }

  try {
    const { draftId } = await createGmailDraft(session.accessToken, {
      to,
      subject,
      body,
      threadId: deadline.threadId,
    });
    if (mode === "draft") {
      return NextResponse.json({ ok: true, mode: "draft", draftId });
    }
    const messageId = await sendGmailDraft(session.accessToken, draftId);
    return NextResponse.json({ ok: true, mode: "send", messageId });
  } catch (e) {
    return NextResponse.json(
      { error: "send_failed", detail: (e as Error).message },
      { status: 500 },
    );
  }
}
