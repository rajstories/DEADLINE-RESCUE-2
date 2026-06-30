import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { listTaskHistory } from "@/lib/firestore";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Surface the learning loop: how many tasks the user has completed and the
// average ratio of actual time to estimated time (the outside-view multiplier
// the Planner uses to inflate future estimates).
export async function GET() {
  const session = await auth();
  if (!session?.user?.email) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const history = await listTaskHistory(session.user.email).catch(() => []);
  const usable = history.filter((h) => h.estimatedMins > 0 && h.actualMins > 0);
  const multiplier =
    usable.length > 0
      ? usable.reduce((s, h) => s + h.actualMins / h.estimatedMins, 0) / usable.length
      : null;
  return NextResponse.json({
    count: history.length,
    multiplier: multiplier ? Number(multiplier.toFixed(2)) : null,
  });
}
