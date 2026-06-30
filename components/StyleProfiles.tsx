"use client";

import { useState } from "react";
import type { StyleProfile, ToneProfile } from "@/lib/types";

const toneColor: Record<ToneProfile, string> = {
  formal: "bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
  casual: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300",
  terse: "bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300",
  elaborate: "bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-300",
  peer: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300",
};

export default function StyleProfiles({ profiles }: { profiles: StyleProfile[] }) {
  const [open, setOpen] = useState(false);
  if (profiles.length === 0) return null;

  return (
    <section className="mb-6 rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-950">
      <button
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-2 text-left"
      >
        <span className="text-sm font-semibold">
          ✍️ Writing style learned for {profiles.length} contact
          {profiles.length === 1 ? "" : "s"}
        </span>
        <span className="text-xs text-zinc-400">{open ? "Hide" : "Show"}</span>
      </button>
      <p className="mt-1 text-xs text-zinc-500">
        Every AI-drafted email is calibrated to match how you write to each person.
      </p>

      {open && (
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {profiles.map((p) => (
            <div
              key={p.id}
              className="rounded-lg border border-zinc-200 p-3 text-xs dark:border-zinc-800"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="truncate font-medium">{p.contact}</span>
                <span
                  className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${toneColor[p.tone]}`}
                >
                  {p.tone}
                </span>
              </div>
              <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-zinc-500">
                <span>{p.sampleCount} emails</span>
                <span>~{p.avgSentenceLen} words/sentence</span>
                <span>{Math.round(p.formalityRatio * 100)}% formal</span>
                {p.emojiRate > 0.2 && <span>uses emoji</span>}
              </div>
              {(p.greeting || p.closing) && (
                <div className="mt-1 text-zinc-400">
                  {p.greeting && <>opens “{p.greeting}” </>}
                  {p.closing && <>· signs “{p.closing}”</>}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
