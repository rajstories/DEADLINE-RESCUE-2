import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getDeadline, listTaskHistory } from "@/lib/firestore";
import { runRescuePipeline } from "@/lib/agents/orchestrator";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user?.email || !session.accessToken) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const { deadlineId } = (await req.json()) as { deadlineId?: string };
  if (!deadlineId) {
    return NextResponse.json({ error: "deadlineId required" }, { status: 400 });
  }
  const deadline = await getDeadline(deadlineId);
  if (!deadline) return NextResponse.json({ error: "not_found" }, { status: 404 });
  if (deadline.userEmail !== session.user.email) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  try {
    const history = await listTaskHistory(session.user.email).catch(() => []);
    const result = await runRescuePipeline(session.accessToken, deadline, history);
    return NextResponse.json(result);
  } catch (e) {
    return NextResponse.json(
      { error: "rescue_failed", detail: (e as Error).message },
      { status: 500 },
    );
  }
}
