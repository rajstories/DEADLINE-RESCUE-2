import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getDeadline, setDeadlineStatus } from "@/lib/firestore";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// One-tap confirm/dismiss for borderline commitments surfaced in the
// Commitment Inbox.
//   confirm -> promote to "detected" (becomes an at-risk deadline, rescuable)
//   dismiss -> mark "dismissed" (hidden, never re-surfaced by the scanner)
export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user?.email) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const { deadlineId, action } = (await req.json()) as {
    deadlineId?: string;
    action?: "confirm" | "dismiss";
  };
  if (!deadlineId || (action !== "confirm" && action !== "dismiss")) {
    return NextResponse.json(
      { error: "deadlineId and action ('confirm'|'dismiss') required" },
      { status: 400 },
    );
  }

  const deadline = await getDeadline(deadlineId);
  if (!deadline) return NextResponse.json({ error: "not_found" }, { status: 404 });
  if (deadline.userEmail !== session.user.email) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  const status = action === "confirm" ? "detected" : "dismissed";
  try {
    await setDeadlineStatus(deadlineId, status);
    return NextResponse.json({ ok: true, status });
  } catch (e) {
    return NextResponse.json(
      { error: "update_failed", detail: (e as Error).message },
      { status: 500 },
    );
  }
}
