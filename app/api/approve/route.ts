import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import {
  getDeadline,
  getDeliverable,
  saveDeliverable,
  upsertDeadline,
} from "@/lib/firestore";
import { createCalendarEvent, sendGmailDraft } from "@/lib/google";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user?.email || !session.accessToken) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const { deliverableId } = (await req.json()) as { deliverableId?: string };
  if (!deliverableId) {
    return NextResponse.json({ error: "deliverableId required" }, { status: 400 });
  }
  const dv = await getDeliverable(deliverableId);
  if (!dv) return NextResponse.json({ error: "not_found" }, { status: 404 });
  if (dv.userEmail !== session.user.email) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  const token = session.accessToken;
  try {
    if (dv.type === "email") {
      if (!dv.draftId) {
        return NextResponse.json(
          { error: "no_recipient", detail: "No reply address was detected for this draft." },
          { status: 400 },
        );
      }
      await sendGmailDraft(token, dv.draftId);
      dv.status = "sent";
    } else if (dv.type === "event") {
      if (!dv.eventDraft) {
        return NextResponse.json({ error: "no_slot" }, { status: 400 });
      }
      const deadline = await getDeadline(dv.deadlineId);
      const ev = await createCalendarEvent(token, {
        summary: `Focus: ${deadline?.title ?? "Deadline Rescue task"}`,
        description: dv.eventDraft.rationale,
        start: dv.eventDraft.start,
        end: dv.eventDraft.end,
      });
      dv.eventId = ev.id;
      dv.status = "approved";
    } else {
      // doc / task: already created during preparation; just mark approved.
      dv.status = "approved";
    }
    await saveDeliverable(dv);

    const deadline = await getDeadline(dv.deadlineId);
    if (deadline) {
      await upsertDeadline({ ...deadline, status: "approved" });
    }
    return NextResponse.json({ ok: true, deliverable: dv });
  } catch (e) {
    return NextResponse.json(
      { error: "approve_failed", detail: (e as Error).message },
      { status: 500 },
    );
  }
}
