# Deadline Rescue — Project Description

> Paste this into a Google Doc, set sharing to "Anyone with the link can view," and
> submit the link. Fill the three placeholders below before submitting.

- Deployed application (Google Cloud Run): `<PASTE run.app URL>`
- GitHub repository: `<PASTE repo URL>`
- Demo video: `<PASTE video URL>`
- Problem statement: The Last-Minute Life Saver
- Tagline: *Your other tools tell you what's due. Ours already started it.*

---

## Problem Statement Selected
**The Last-Minute Life Saver.** Students, professionals, and entrepreneurs constantly
miss deadlines, assignments, replies, and commitments. Existing productivity tools rely
on **passive reminders** that are easy to ignore and do nothing to help the user actually
*complete* the work. We set out to build an AI companion that proactively plans,
prioritizes, and **does the work** before deadlines slip.

## Solution Overview
Deadline Rescue is a **proactive, multi-agent productivity companion** that closes the
*intention–action gap* — the well-documented distance between meaning to do something and
actually starting it.

It does three things no existing tool combines:
1. **Proactively watches** your Gmail and Google Calendar and detects commitments and
   at-risk deadlines the moment they appear (e.g. an email saying "send the Q3 summary by
   Friday").
2. **Autonomously prepares the deliverable** — it drafts the reply in your voice, generates
   a Google Doc first draft, proposes a calendar focus block, and creates the sub-tasks —
   so the work arrives **~80% done**.
3. **Intervenes behaviorally** to get you across the line — spaced sub-deadlines, if-then
   implementation-intention plans, and fresh-start-timed nudges — then asks for a single
   **one-tap approval** before any real action is taken.

The market (Motion, Reclaim, Akiflow, Notion AI, Todoist) only *schedules time*; none
ingest the inbox where tasks are born, none produce the deliverable, and none address the
behavioral cause of missed deadlines. Deadline Rescue does all three.

## Key Features
- **Inbox + calendar scanning** with AI deadline extraction and a transparent miss-risk score.
- **Autonomous multi-deliverable preparation**: real Gmail draft, real Google Doc, proposed
  Calendar focus block, and Google Tasks — created in parallel.
- **One-tap approval** that performs the real action (sends the email, books the event).
  Human-in-the-loop: nothing is sent without consent.
- **Behavioral-science engine**: evenly-spaced sub-deadlines, auto-generated if-then plans,
  fresh-start-timed coaching nudges, and outside-view duration estimates.
- **Visible agent trace** showing the Sentinel → Planner → Executors → Verifier → Coach
  reasoning with per-step timings.
- **"While you slept" morning briefing** of everything prepared overnight.
- **Proactive sweep** via Cloud Scheduler (auto-rescues high-risk items in the background).
- **Voice coach** (Gemini Live) — ask "what's about to slip?" and act by voice.

## How It Works (multi-agent architecture)
A root orchestrator runs a genuine agent team, each a Gemini call with a distinct role:
- **Sentinel** — reads each message, extracts {commitment, due date, deliverable type,
  counterparty} as structured JSON, and computes a deterministic miss-risk score
  (deadline proximity × no-progress × calendar congestion).
- **Planner** — decomposes the deadline into 3–6 evenly-spaced sub-tasks, writes if-then
  implementation intentions, applies an outside-view duration correction, and decides which
  deliverables are needed.
- **Executors** (in parallel) — draft the email (real Gmail draft), create the Google Doc,
  propose a conflict-free focus block (Calendar free/busy), and create Google Tasks.
- **Verifier** — a critic that gates each deliverable for quality and safety (no fabricated
  commitments, no leaked data).
- **Coach** — selects one behavioral intervention and times it to the next fresh-start landmark.
The user reviews everything and approves with one tap; outcomes are logged to improve future runs.

## The Behavioral Science (why it works)
Missing deadlines is a procrastination problem (temporal discounting + the planning fallacy),
so the interventions target behavior, not just memory:
- **Implementation intentions** ("if <cue>, then <action>") have a medium-to-large effect on
  goal attainment — d ≈ .65 across 94 tests (Gollwitzer & Sheeran, 2006), strongest on
  *getting started*, the procrastinator's core failure.
- **Evenly-spaced deadlines** outperform a single end-deadline (Ariely & Wertenbroch, 2002).
  *Caveat:* a 2024 study did not replicate the main effect, so we present this as a classic
  finding and lean more on implementation intentions.
- **The fresh-start effect** — temporal landmarks boost aspirational action (Dai, Milkman &
  Riis, 2014); the Coach times nudges to them.
- **Outside view** — using past task durations corrects systematic underestimation.
- **Commitment devices / stakes** raise follow-through (a peer-reviewed analysis of 17,654
  StickK contracts found monetary penalties made users ~60 percentage points more likely to
  succeed; StickK's "300%" figure is company marketing, cited as such). Stakes are an
  optional, stubbed nudge in the product.
- **Reduced activation energy** — by doing the first 80%, "starting" becomes "reviewing."

## Technologies Used
- **Next.js 16** (App Router; route handlers serve as the backend) + **React 19** + **TypeScript**
- **Auth.js v5** (Google OAuth with Workspace scopes, offline access, refresh-token rotation)
- **@google/genai** SDK (Gemini), **googleapis** (Workspace), **@google-cloud/firestore**
- **Tailwind CSS**; **Docker** (Next.js standalone) → **Google Cloud Run**

## Google Technologies Utilized
- **Gemini 2.5 / 3 Flash** — the reasoning core of every agent (structured output + function-style tool selection).
- **Gemini Live API** — real-time voice coach (client-to-server with ephemeral tokens).
- **Google Cloud Run** — serverless host for the deployed app (the public link).
- **Cloud Firestore** — user profiles, deadlines, deliverables, interventions, task history.
- **Google OAuth / Sign-In** — authentication + Workspace authorization.
- **Gmail API** — read messages, create drafts, send.
- **Google Calendar API** — free/busy, create focus-block events.
- **Google Docs API** — generate the deliverable draft.
- **Google Drive + Google Tasks APIs** — file access + sub-task creation.
- **Cloud Scheduler** — the proactive background sweep (Pub/Sub-ready for true push).

## Alignment with the Evaluation Criteria
- **Problem Solving & Impact (20%)** — attacks the behavioral cause of missed deadlines with
  cited interventions; solves the inbox-origin gap competitors ignore.
- **Agentic Depth (20%)** — real planner→executor→verifier→coach loop, parallel tool use
  against live Google APIs, three-tier memory, human-in-the-loop, visible trace.
- **Innovation & Creativity (20%)** — proactive monitoring + autonomous deliverable prep +
  behavioral nudging is a combination nobody ships.
- **Usage of Google Technologies (15%)** — a deep, real Google stack (above).
- **Product Experience & Design (10%)** — clean dashboard of "rescued" deadlines, one-tap
  approval, agent trace, optional voice.
- **Technical Implementation (10%)** — real OAuth and real autonomous side effects (sends
  email, books events) — hard to fake.
- **Completeness & Usability (5%)** — deployed public URL working on a judge's own account.

## Future Work
Production OAuth verification (CASA audit) to leave Testing mode; Gmail push via Pub/Sub for
true real-time; retries/observability at scale; multi-account and team support.
