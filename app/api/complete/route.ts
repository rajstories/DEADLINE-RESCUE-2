import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getDeadline, saveTaskHistory, upsertDeadline } from "@/lib/firestore";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Close the learning loop: mark a deadline done and log how long it actually took
// vs. what the Planner estimated. That history feeds the Planner's outside-view
// correction on future deadlines.
export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user?.email) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const { deadlineId, actualMins } = (await req.json()) as {
    deadlineId?: string;
    actualMins?: number;
  };
  if (!deadlineId) {
    return NextResponse.json({ error: "deadlineId required" }, { status: 400 });
  }

  const deadline = await getDeadline(deadlineId);
  if (!deadline) return NextResponse.json({ error: "not_found" }, { status: 404 });
  if (deadline.userEmail !== session.user.email) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  await upsertDeadline({ ...deadline, status: "done" });

  // Only record a history sample when we have a real prior estimate to compare to.
  const estimatedMins = (deadline.subTasks ?? []).reduce(
    (sum, s) => sum + (s.estimatedMins || 0),
    0,
  );
  let logged = false;
  if (estimatedMins > 0 && typeof actualMins === "number" && actualMins > 0) {
    try {
      await saveTaskHistory({
        userEmail: session.user.email,
        category: deadline.deliverableType,
        estimatedMins,
        actualMins,
      });
      logged = true;
    } catch {
      /* non-fatal */
    }
  }

  return NextResponse.json({ ok: true, logged, estimatedMins });
}
