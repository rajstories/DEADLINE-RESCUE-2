# Deadline Rescue — Demo Video Script (2–3 min)

Goal: show the **real end-to-end loop on a real Google account** in under 90 seconds,
then prove agentic depth. A working real loop beats any slides.

## Pre-recording checklist
- [ ] Deployed on Cloud Run and signed in once on the demo account (re-auth today — 7-day token expiry).
- [ ] Pre-seed ONE email to the demo inbox: subject "Q3 summary", body
      "Hi — can you send me the Q3 summary by Friday? Thanks." (so the run is deterministic).
- [ ] Use Chrome; grant mic permission if showing voice.
- [ ] Open two tabs: (1) the app, (2) Gmail or Calendar to show the real side effects.
- [ ] Screen recorder at 1080p; mic test; close noisy notifications.

## Timeline / narration

0:00–0:12 — Hook
- On screen: landing page.
- Say: "Every productivity tool tells you what's due. Deadline Rescue has already started it.
  It watches your inbox, prepares the work, and nudges you to finish."

0:12–0:25 — Sign in (real OAuth)
- Click "Sign in with Google" → choose the account → land on the dashboard.
- Say: "Real Google sign-in with Gmail and Calendar access."

0:25–0:45 — Detect
- Click "Scan now". A card appears: the Q3 summary deadline with a risk score.
- Say: "It scanned my real inbox, found a commitment I owe, and scored how likely I am to miss it."

0:45–1:15 — Autonomous preparation
- Click "Rescue this deadline". Show the card fill in: drafted reply, a Google Doc link,
  a proposed focus block, sub-tasks, an if-then plan, and a coaching nudge.
- Say: "In seconds, five agents drafted my reply, generated a Google Doc, proposed a
  conflict-free focus block, created my tasks, and built a spaced plan with if-then steps —
  grounded in behavioral science."

1:15–1:45 — One-tap approval (real side effects)
- Click "Approve & send" on the email → switch to the Gmail tab → show the sent message.
- Click "Add to Calendar" → switch to Calendar → show the new event.
- Say: "One tap and it's real — the email actually sends, the focus block actually lands on
  my calendar. Nothing happens without my approval."

1:45–2:10 — Agentic depth
- Click "View agent trace" → show Sentinel → Planner → Executors → Verifier → Coach with timings.
- Say: "This isn't a chatbot — it's a planner–executor–verifier–coach agent team calling real
  Google APIs, with a human in the loop."

2:10–2:30 — (Optional) Voice + close
- Click the Voice button, say "What's about to slip?" and let it answer.
- Say: "It even works by voice. Deadline Rescue closes the gap between meaning to do something
  and actually doing it." End on the dashboard.

## Backup plan
- If live scan is flaky on the day, record the loop in advance and narrate over it.
- Keep the seeded email; if a step errors, re-run "Rescue" — the pipeline is resilient.
- Have the deployed URL visible in the address bar to prove it's live on Cloud Run.
