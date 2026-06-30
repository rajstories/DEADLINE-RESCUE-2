import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { listDeadlines, listStyleProfiles } from "@/lib/firestore";
import { getOrBuildStyleProfile } from "@/lib/style";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Returns the per-contact writing-style profiles the agent has learned. Also
// (best-effort) indexes the contacts the user currently owes work to, so the
// profiles are ready before any draft is generated.
export async function GET() {
  const session = await auth();
  if (!session?.user?.email || !session.accessToken) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const email = session.user.email;
  const token = session.accessToken;

  try {
    const deadlines = await listDeadlines(email).catch(() => []);
    const contacts = [
      ...new Set(
        deadlines
          .map((d) => d.replyTo)
          .filter((c): c is string => !!c),
      ),
    ].slice(0, 8); // bound the work per request

    await Promise.allSettled(
      contacts.map((c) => getOrBuildStyleProfile(email, c, token)),
    );
  } catch {
    /* non-fatal: still return whatever is already learned */
  }

  const profiles = await listStyleProfiles(email).catch(() => []);
  return NextResponse.json({ profiles });
}
