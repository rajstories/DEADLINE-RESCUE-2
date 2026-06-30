// Shared domain types for Deadline Rescue.

export type DeliverableType = "email" | "doc" | "event" | "task" | "mixed";

export interface RecentMessage {
  id: string;
  threadId: string;
  from: string;
  to: string;
  subject: string;
  snippet: string;
  body: string;
  date: string;
}

export interface CalEvent {
  id: string;
  summary: string;
  start: string; // ISO
  end: string; // ISO
}

// ---- Agent outputs ----

// What kind of temporal commitment the email implies.
//   deliverable — something to produce/send ("get back to me with the deck")
//   meeting     — a time-bound event ("before the call on Friday")
//   reply       — a response owed ("can you confirm by EOD?")
export type CommitmentType = "deliverable" | "meeting" | "reply";

export type Urgency = "low" | "medium" | "high";

export interface SentinelResult {
  isCommitment: boolean;
  title: string;
  dueAt: string | null; // ISO or null
  deliverableType: DeliverableType;
  commitmentType: CommitmentType;
  urgency: Urgency;
  counterparty: string;
  summary: string;
  confidence: number; // 0..1
}

export interface SubTask {
  title: string;
  estimatedMins: number;
  dueAt: string; // ISO
}

export interface PlanResult {
  subTasks: SubTask[];
  implementationIntentions: string[]; // "if <cue>, then <action>"
  spacedSchedule: string[]; // ISO timestamps, evenly spaced
  neededDeliverables: DeliverableType[]; // which executors to run
  outsideViewNote: string;
}

export interface EmailDraft {
  subject: string;
  body: string;
}

// ---- Extension request ----

export type ExtensionTone = "formal" | "semi-casual" | "brief";

export interface ExtensionVariant {
  tone: ExtensionTone;
  subject: string;
  body: string;
}

export interface ExtensionDraftSet {
  feasible: boolean;
  feasibilityReason: string;
  relationshipScore: number; // 0..1, how warm/close the contact is
  timesAskedBefore: number; // prior extension/delay asks detected in the thread
  severity: "low" | "medium" | "high"; // how much apology the situation warrants
  proposedNewDeadline: string | null; // ISO, calculated from current load
  variants: ExtensionVariant[]; // formal, semi-casual, brief
}

export interface DocDraft {
  docTitle: string;
  sections: { heading: string; body: string }[];
}

export interface ProposedSlot {
  start: string; // ISO
  end: string; // ISO
  rationale: string;
}

export interface VerifierResult {
  pass: boolean;
  issues: string[];
}

export interface CoachResult {
  type: "nudge" | "stake" | "accountability";
  message: string;
  landmark: string; // e.g. "tomorrow 9am", "Monday"
}

// ---- Per-contact writing style ----

export type ToneProfile = "formal" | "casual" | "terse" | "elaborate" | "peer";

export interface StyleProfile {
  id: string; // `${userEmail}::${contact}`
  userEmail: string;
  contact: string; // bare email address
  sampleCount: number; // sent emails analyzed
  avgSentenceLen: number; // words per sentence
  avgWordsPerMsg: number;
  formalityRatio: number; // 0..1 (1 = very formal)
  emojiRate: number; // emoji per message
  exclamationRate: number; // "!" per message
  avgParagraphs: number;
  greeting: string; // most common opener, e.g. "Hi Sam,"
  closing: string; // most common sign-off, e.g. "Best,"
  tone: ToneProfile;
  constraint: string; // ready-to-inject system-prompt constraint
  updatedAt: number;
}

// ---- Persisted entities ----

// pending   — borderline extraction awaiting one-tap user confirmation (Commitment Inbox)
// dismissed — user rejected the borderline extraction; hidden, never re-surfaced
// detected  — confirmed/high-confidence, eligible for rescue
export type DeadlineStatus =
  | "pending"
  | "detected"
  | "prepared"
  | "approved"
  | "done"
  | "dismissed";

export interface Deadline {
  id: string;
  userEmail: string;
  source: "email" | "calendar" | "manual";
  sourceId?: string;
  title: string;
  text: string;
  dueAt: string | null;
  counterparty?: string;
  replyTo?: string; // email address to reply to (from the source message)
  threadId?: string; // gmail thread id, for threaded drafts
  deliverableType: DeliverableType;
  commitmentType?: CommitmentType;
  urgency?: Urgency;
  confidence?: number; // 0..1, Sentinel's extraction confidence
  calendarConflict?: string; // human-readable note if the due date collides with an event
  riskScore: number; // 0..100
  status: DeadlineStatus;
  subTasks?: SubTask[];
  implementationIntentions?: string[];
  createdAt: number;
}

export type DeliverableStatus = "prepared" | "approved" | "sent";

export interface Deliverable {
  id: string;
  deadlineId: string;
  userEmail: string;
  type: DeliverableType;
  emailDraft?: EmailDraft;
  draftId?: string; // gmail draft id
  threadId?: string;
  to?: string;
  docTitle?: string;
  docUrl?: string;
  eventDraft?: ProposedSlot;
  eventId?: string;
  taskSummary?: string;
  verifierNotes?: string[];
  status: DeliverableStatus;
  createdAt: number;
}

// ---- Proactive stakeholder status updates ----
//   queued    — drafted, waiting for the user's approval
//   approved  — user approved; the primary update was sent
//   auto_sent — 30-min approval window lapsed; gentler version auto-sent
//   dismissed — user declined to send any update
export type StatusUpdateState =
  | "queued"
  | "approved"
  | "auto_sent"
  | "dismissed";

export interface StatusUpdate {
  id: string;
  deadlineId: string;
  userEmail: string;
  to: string; // stakeholder email
  counterparty?: string;
  subject: string;
  body: string; // primary version sent on approval
  autoBody: string; // gentler "still working on it" version sent automatically
  revisedEta: string | null; // ISO
  reason: string;
  elapsedPct: number; // time-budget consumed at trigger (0..1)
  state: StatusUpdateState;
  threadId?: string;
  queuedAt: number;
  autoSendAt: number; // queuedAt + 30 min
  sentAt?: number;
}

export interface Intervention {
  id?: string;
  deadlineId: string;
  userEmail: string;
  type: CoachResult["type"];
  message: string;
  landmark: string;
  sentAt: number;
  outcome?: string;
}

export interface TaskHistory {
  id?: string;
  userEmail: string;
  category: string;
  estimatedMins: number;
  actualMins: number;
}

// ---- Today's plan ----

export interface PlanBlock {
  deadlineId: string;
  title: string;
  start: string; // ISO
  end: string; // ISO
  riskScore: number;
}

export interface OverflowItem {
  deadlineId: string;
  title: string;
  riskScore: number;
}

// ---- Pipeline result ----

export interface AgentStep {
  agent: string;
  summary: string;
  ms: number;
}

export interface RescueResult {
  deadline: Deadline;
  plan?: PlanResult;
  deliverables: Deliverable[];
  coach?: CoachResult;
  verifier?: VerifierResult;
  trace: AgentStep[];
}
