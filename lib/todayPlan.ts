import type { Deadline, OverflowItem, PlanBlock } from "@/lib/types";

export interface TodayPlanOpts {
  blockMins: number; // length of each focus block
  bufferMins: number; // gap between blocks
  dayStartHour: number;
  dayEndHour: number;
}

const DEFAULTS: TodayPlanOpts = {
  blockMins: 45,
  bufferMins: 15,
  dayStartHour: 9,
  dayEndHour: 18,
};

const ACTIVE = new Set(["detected", "prepared", "approved"]);

/** First free start time (ms) that fits a block before day end, skipping busy ranges. */
function nextFree(
  fromMs: number,
  blockMs: number,
  busy: [number, number][],
  dayEndMs: number,
): number | null {
  let start = fromMs;
  while (start + blockMs <= dayEndMs) {
    const conflict = busy.find(([bs, be]) => start < be && start + blockMs > bs);
    if (!conflict) return start;
    start = conflict[1]; // jump to the end of the conflicting event
  }
  return null;
}

/**
 * Greedy, risk-ranked day planner: drops the highest-risk deadlines into the
 * first conflict-free focus blocks remaining today. Pure — no side effects.
 */
export function buildTodayPlan(
  deadlines: Deadline[],
  busy: { start: string; end: string }[],
  now: Date = new Date(),
  opts: TodayPlanOpts = DEFAULTS,
): { blocks: PlanBlock[]; overflow: OverflowItem[] } {
  const candidates = deadlines
    .filter((d) => ACTIVE.has(d.status))
    .sort(
      (a, b) =>
        b.riskScore - a.riskScore ||
        (a.dueAt ?? "9999").localeCompare(b.dueAt ?? "9999"),
    );

  const dayEnd = new Date(now);
  dayEnd.setHours(opts.dayEndHour, 0, 0, 0);
  const dayStart = new Date(now);
  dayStart.setHours(opts.dayStartHour, 0, 0, 0);

  const busyRanges: [number, number][] = busy
    .map((b) => [Date.parse(b.start), Date.parse(b.end)] as [number, number])
    .filter(([s, e]) => !isNaN(s) && !isNaN(e));

  const blockMs = opts.blockMins * 60_000;
  const stepMs = (opts.blockMins + opts.bufferMins) * 60_000;
  // Start from now (rounded up to the next 5 min) or the workday start, whichever is later.
  let cursor = Math.max(now.getTime(), dayStart.getTime());
  cursor = Math.ceil(cursor / 300_000) * 300_000;

  const blocks: PlanBlock[] = [];
  const overflow: OverflowItem[] = [];

  for (const d of candidates) {
    const start = nextFree(cursor, blockMs, busyRanges, dayEnd.getTime());
    if (start === null) {
      overflow.push({ deadlineId: d.id, title: d.title, riskScore: d.riskScore });
      continue;
    }
    const end = start + blockMs;
    blocks.push({
      deadlineId: d.id,
      title: d.title,
      start: new Date(start).toISOString(),
      end: new Date(end).toISOString(),
      riskScore: d.riskScore,
    });
    cursor = start + stepMs;
  }

  return { blocks, overflow };
}
