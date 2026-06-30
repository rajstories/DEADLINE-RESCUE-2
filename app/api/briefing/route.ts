import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { listDeliverablesForUser } from "@/lib/firestore";
import { genText } from "@/lib/gemini";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const session = await auth();
  if (!session?.user?.email) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const all = await listDeliverablesForUser(session.user.email).catch(() => []);
  const prepared = all.filter((d) => d.status === "prepared");
  const counts = {
    email: prepared.filter((d) => d.type === "email").length,
    doc: prepared.filter((d) => d.type === "doc").length,
    event: prepared.filter((d) => d.type === "event").length,
    task: prepared.filter((d) => d.type === "task").length,
  };

  let text = "";
  if (prepared.length) {
    text = await genText({
      system:
        "You write a short, warm 'while you slept' morning briefing for a productivity app.",
      user: `I prepared ${prepared.length} items overnight: ${counts.email} email draft(s), ${counts.doc} doc(s), ${counts.event} focus block(s), ${counts.task} task batch(es). Write 2 encouraging sentences telling the user what's ready for one-tap approval.`,
    }).catch(() => "");
  }

  return NextResponse.json({ counts, total: prepared.length, text });
}
