import { NextResponse } from "next/server";
import { listTaskHistory, listUsersWithRefreshTokens } from "@/lib/firestore";
import { refreshAccessToken } from "@/lib/google";
import { scanUser } from "@/lib/scan";
import { runRescuePipeline } from "@/lib/agents/orchestrator";
import { sweepStatusUpdates } from "@/lib/statusUpdates";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

// Proactive sweep. Cloud Scheduler calls this every few minutes with header
//   x-cron-secret: $CRON_SECRET
// For each user with a stored refresh token: scan inbox, auto-rescue high-risk items.
export async function GET(req: Request) {
  const secret = req.headers.get("x-cron-secret");
  if (!process.env.CRON_SECRET || secret !== process.env.CRON_SECRET) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const users = await listUsersWithRefreshTokens().catch(() => []);
  let detected = 0;
  let rescued = 0;
  let queued = 0;
  let autoSent = 0;

  for (const u of users) {
    try {
      const { accessToken } = await refreshAccessToken(u.refreshToken);
      const created = await scanUser(u.email, accessToken, 8);
      detected += created.length;
      const history = await listTaskHistory(u.email).catch(() => []);
      for (const d of created) {
        // Only auto-rescue high-confidence ("detected") items. Borderline
        // ("pending") commitments wait for one-tap confirmation in the inbox.
        if (d.status === "detected" && d.riskScore >= 70) {
          await runRescuePipeline(accessToken, d, history);
          rescued++;
        }
      }
      // Proactive stakeholder updates: queue any newly at-risk tasks and
      // auto-send the gentler fallback for approvals that lapsed past 30 min.
      const sweep = await sweepStatusUpdates(u.email, accessToken, {
        autoSend: true,
      }).catch(() => ({ queued: 0, autoSent: 0 }));
      queued += sweep.queued;
      autoSent += sweep.autoSent;
    } catch {
      /* skip this user on any failure */
    }
  }

  return NextResponse.json({ users: users.length, detected, rescued, queued, autoSent });
}
