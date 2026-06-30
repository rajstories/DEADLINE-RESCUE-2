import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { listStatusUpdates } from "@/lib/firestore";
import { sweepStatusUpdates } from "@/lib/statusUpdates";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Surface proactive stakeholder updates for the dashboard. Runs the monitor to
// queue any newly at-risk tasks, then returns the user's pending/recent updates.
// Auto-send is intentionally NOT run here — that side effect belongs to the
// unattended cron sweep, never to a page load.
export async function GET() {
  const session = await auth();
  if (!session?.user?.email || !session.accessToken) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  try {
    await sweepStatusUpdates(session.user.email, session.accessToken, {
      autoSend: false,
    });
  } catch {
    /* non-fatal: still return whatever already exists */
  }
  const updates = await listStatusUpdates(session.user.email).catch(() => []);
  return NextResponse.json({ updates });
}
