import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getStatusUpdate, saveStatusUpdate } from "@/lib/firestore";
import { createGmailDraft, sendGmailDraft } from "@/lib/google";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// One-tap handling of a queued stakeholder update.
//   approve -> send the primary update now (cancels the 30-min auto fallback)
//   dismiss -> never send anything for this task
// Optional edited subject/body override the drafted text on approval.
export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user?.email || !session.accessToken) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const { id, action, subject, body } = (await req.json()) as {
    id?: string;
    action?: "approve" | "dismiss";
    subject?: string;
    body?: string;
  };
  if (!id || (action !== "approve" && action !== "dismiss")) {
    return NextResponse.json(
      { error: "id and action ('approve'|'dismiss') required" },
      { status: 400 },
    );
  }

  const su = await getStatusUpdate(id);
  if (!su) return NextResponse.json({ error: "not_found" }, { status: 404 });
  if (su.userEmail !== session.user.email) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  if (su.state !== "queued") {
    return NextResponse.json({ error: "already_resolved", state: su.state }, { status: 409 });
  }

  if (action === "dismiss") {
    await saveStatusUpdate({ ...su, state: "dismissed" });
    return NextResponse.json({ ok: true, state: "dismissed" });
  }

  try {
    const { draftId } = await createGmailDraft(session.accessToken, {
      to: su.to,
      subject: subject || su.subject,
      body: body || su.body,
      threadId: su.threadId,
    });
    const messageId = await sendGmailDraft(session.accessToken, draftId);
    const saved = {
      ...su,
      state: "approved" as const,
      sentAt: Date.now(),
      ...(subject ? { subject } : {}),
      ...(body ? { body } : {}),
    };
    await saveStatusUpdate(saved);
    return NextResponse.json({ ok: true, state: "approved", messageId });
  } catch (e) {
    return NextResponse.json(
      { error: "send_failed", detail: (e as Error).message },
      { status: 500 },
    );
  }
}
