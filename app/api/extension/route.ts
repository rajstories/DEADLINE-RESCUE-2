import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getDeadline, listDeadlines } from "@/lib/firestore";
import { listSentMessagesToContact } from "@/lib/google";
import { draftExtension } from "@/lib/agents/extension";
import { getOrBuildStyleProfile } from "@/lib/style";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Generate an extension-request draft set (feasibility + 3 tone variants) for a
// deadline. Does not send anything — the user reviews/edits, then calls /send.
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
    // Current load = open deadlines still demanding work.
    const all = await listDeadlines(session.user.email).catch(() => []);
    const activeLoad = all.filter((d) =>
      ["detected", "prepared", "approved"].includes(d.status),
    ).length;

    const past = await listSentMessagesToContact(
      session.accessToken,
      deadline.replyTo ?? "",
      5,
    ).catch(() => []);

    const profile = await getOrBuildStyleProfile(
      session.user.email,
      deadline.replyTo ?? "",
      session.accessToken,
    ).catch(() => null);

    const drafts = await draftExtension(
      deadline,
      past,
      activeLoad,
      profile?.constraint ?? "",
    );
    return NextResponse.json({
      deadlineId,
      replyTo: deadline.replyTo ?? "",
      drafts,
      styleTone: profile?.tone ?? null,
      styleSamples: profile?.sampleCount ?? 0,
    });
  } catch (e) {
    return NextResponse.json(
      { error: "extension_failed", detail: (e as Error).message },
      { status: 500 },
    );
  }
}
