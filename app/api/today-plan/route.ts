import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { listDeadlines } from "@/lib/firestore";
import { createCalendarEvent, getBusyIntervals } from "@/lib/google";
import { buildTodayPlan } from "@/lib/todayPlan";
import type { PlanBlock } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function endOfToday(): string {
  const d = new Date();
  d.setHours(23, 59, 59, 0);
  return d.toISOString();
}

// GET: propose a time-blocked plan for today around real calendar busy times.
export async function GET() {
  const session = await auth();
  if (!session?.user?.email || !session.accessToken) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  try {
    const deadlines = await listDeadlines(session.user.email).catch(() => []);
    let busy: { start: string; end: string }[] = [];
    try {
      busy = await getBusyIntervals(
        session.accessToken,
        new Date().toISOString(),
        endOfToday(),
      );
    } catch {
      busy = [];
    }
    const plan = buildTodayPlan(deadlines, busy);
    return NextResponse.json(plan);
  } catch (e) {
    return NextResponse.json(
      { error: "plan_failed", detail: (e as Error).message },
      { status: 500 },
    );
  }
}

// POST: book the proposed focus blocks onto the user's calendar.
export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user?.email || !session.accessToken) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const { blocks } = (await req.json()) as { blocks?: PlanBlock[] };
  if (!blocks?.length) {
    return NextResponse.json({ error: "blocks required" }, { status: 400 });
  }
  let booked = 0;
  for (const b of blocks) {
    try {
      await createCalendarEvent(session.accessToken, {
        summary: `Focus: ${b.title}`,
        description: "Scheduled by Deadline Rescue — Today's Plan.",
        start: b.start,
        end: b.end,
      });
      booked++;
    } catch {
      /* skip individual failures */
    }
  }
  return NextResponse.json({ ok: true, booked });
}
