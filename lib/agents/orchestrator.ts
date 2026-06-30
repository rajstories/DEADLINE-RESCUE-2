import "server-only";
import { makePlan } from "@/lib/agents/planner";
import {
  createDocDeliverable,
  createTasksDeliverable,
  draftEmailDeliverable,
  proposeSlotDeliverable,
} from "@/lib/agents/executor";
import { verify } from "@/lib/agents/verifier";
import { coach } from "@/lib/agents/coach";
import { saveDeliverable, saveIntervention, upsertDeadline } from "@/lib/firestore";
import type {
  AgentStep,
  CoachResult,
  Deadline,
  Deliverable,
  PlanResult,
  RescueResult,
  TaskHistory,
  VerifierResult,
} from "@/lib/types";

/**
 * Sentinel(done upstream) -> Planner -> parallel Executors -> Verifier -> Coach.
 * Resilient: an individual agent failure is recorded in the trace but never aborts
 * the whole pipeline. Returns a structured trace for the UI (Agentic Depth proof).
 */
export async function runRescuePipeline(
  accessToken: string,
  deadline: Deadline,
  taskHistory: TaskHistory[],
): Promise<RescueResult> {
  const trace: AgentStep[] = [];

  // 1) Planner
  let plan: PlanResult | undefined;
  const tPlan = Date.now();
  try {
    plan = await makePlan(deadline, taskHistory);
    trace.push({
      agent: "Planner",
      summary: `${plan.subTasks.length} spaced sub-tasks · ${plan.implementationIntentions.length} if-then plans · needs [${plan.neededDeliverables.join(", ")}]`,
      ms: Date.now() - tPlan,
    });
  } catch (e) {
    trace.push({ agent: "Planner", summary: `failed: ${(e as Error).message}`, ms: Date.now() - tPlan });
  }

  // 2) Executors (in parallel) — chosen by the Planner's decision.
  const want = new Set<string>(plan?.neededDeliverables ?? []);
  if (want.size === 0 || want.has("mixed")) {
    ["email", "doc", "event", "task"].forEach((t) => want.add(t));
  }
  const jobs: Promise<Deliverable>[] = [];
  const labels: string[] = [];
  if (want.has("email")) {
    jobs.push(draftEmailDeliverable(accessToken, deadline));
    labels.push("email");
  }
  if (want.has("doc")) {
    jobs.push(createDocDeliverable(accessToken, deadline));
    labels.push("doc");
  }
  if (want.has("event")) {
    jobs.push(proposeSlotDeliverable(accessToken, deadline));
    labels.push("event");
  }
  if (want.has("task")) {
    jobs.push(createTasksDeliverable(accessToken, deadline, plan));
    labels.push("task");
  }

  const tExec = Date.now();
  const settled = await Promise.allSettled(jobs);
  const deliverables: Deliverable[] = [];
  settled.forEach((s, i) => {
    if (s.status === "fulfilled") deliverables.push(s.value);
    else
      trace.push({
        agent: `Executor:${labels[i]}`,
        summary: `failed: ${(s.reason as Error)?.message ?? "error"}`,
        ms: 0,
      });
  });
  trace.push({
    agent: "Executors",
    summary: `${deliverables.length} deliverable(s) prepared: ${deliverables.map((d) => d.type).join(", ") || "none"}`,
    ms: Date.now() - tExec,
  });

  // 3) Verifier
  let verifier: VerifierResult | undefined;
  if (deliverables.length) {
    const tVer = Date.now();
    try {
      verifier = await verify(deadline, deliverables);
      for (const d of deliverables) d.verifierNotes = verifier.issues;
      trace.push({
        agent: "Verifier",
        summary: verifier.pass ? "passed" : `flagged ${verifier.issues.length} issue(s)`,
        ms: Date.now() - tVer,
      });
    } catch {
      trace.push({ agent: "Verifier", summary: "skipped (error)", ms: Date.now() - tVer });
    }
  }

  // 4) Coach
  let coachResult: CoachResult | undefined;
  const tCoach = Date.now();
  try {
    coachResult = await coach(deadline);
    trace.push({
      agent: "Coach",
      summary: `${coachResult.type} timed to ${coachResult.landmark}`,
      ms: Date.now() - tCoach,
    });
  } catch {
    trace.push({ agent: "Coach", summary: "skipped (error)", ms: Date.now() - tCoach });
  }

  // 5) Persist (best-effort)
  for (const d of deliverables) {
    try {
      await saveDeliverable(d);
    } catch {
      /* ignore */
    }
  }
  const updated: Deadline = {
    ...deadline,
    status: "prepared",
    subTasks: plan?.subTasks,
    implementationIntentions: plan?.implementationIntentions,
  };
  try {
    await upsertDeadline(updated);
  } catch {
    /* ignore */
  }
  if (coachResult) {
    try {
      await saveIntervention({
        deadlineId: deadline.id,
        userEmail: deadline.userEmail,
        type: coachResult.type,
        message: coachResult.message,
        landmark: coachResult.landmark,
        sentAt: Date.now(),
      });
    } catch {
      /* ignore */
    }
  }

  return { deadline: updated, plan, deliverables, coach: coachResult, verifier, trace };
}
