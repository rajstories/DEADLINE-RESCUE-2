import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { scanUser } from "@/lib/scan";
import { listDeadlines } from "@/lib/firestore";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const session = await auth();
  if (!session?.user?.email || !session.accessToken) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  try {
    const created = await scanUser(session.user.email, session.accessToken, 12);
    const deadlines = await listDeadlines(session.user.email);
    return NextResponse.json({ detected: created.length, deadlines });
  } catch (e) {
    return NextResponse.json(
      { error: "scan_failed", detail: (e as Error).message },
      { status: 500 },
    );
  }
}
