import "server-only";
import { Firestore } from "@google-cloud/firestore";
import type {
  Deadline,
  DeadlineStatus,
  Deliverable,
  Intervention,
  StatusUpdate,
  StyleProfile,
  TaskHistory,
} from "@/lib/types";

let _db: Firestore | null = null;

/** Lazily create the Firestore client (uses Application Default Credentials). */
export function db(): Firestore {
  if (!_db) {
    _db = new Firestore({
      projectId: process.env.GOOGLE_CLOUD_PROJECT,
      ignoreUndefinedProperties: true,
    });
  }
  return _db;
}

export const col = {
  users: () => db().collection("users"),
  deadlines: () => db().collection("deadlines"),
  deliverables: () => db().collection("deliverables"),
  interventions: () => db().collection("interventions"),
  taskHistory: () => db().collection("taskHistory"),
  statusUpdates: () => db().collection("statusUpdates"),
  styleProfiles: () => db().collection("styleProfiles"),
};

// ---- Users ----

export async function upsertUser(email: string, data: Record<string, unknown>) {
  await col.users().doc(email).set({ email, ...data }, { merge: true });
}

export async function getUserRefreshToken(email: string): Promise<string | null> {
  const snap = await col.users().doc(email).get();
  return (snap.data()?.refreshToken as string) ?? null;
}

export async function listUsersWithRefreshTokens(): Promise<
  { email: string; refreshToken: string }[]
> {
  const snap = await col.users().where("refreshToken", "!=", "").get();
  return snap.docs
    .map((d) => ({ email: d.id, refreshToken: d.data().refreshToken as string }))
    .filter((u) => !!u.refreshToken);
}

// ---- Deadlines ----

export async function upsertDeadline(d: Deadline): Promise<void> {
  await col.deadlines().doc(d.id).set(d, { merge: true });
}

export async function getDeadline(id: string): Promise<Deadline | null> {
  const snap = await col.deadlines().doc(id).get();
  return snap.exists ? (snap.data() as Deadline) : null;
}

export async function setDeadlineStatus(
  id: string,
  status: DeadlineStatus,
): Promise<void> {
  await col.deadlines().doc(id).set({ status }, { merge: true });
}

export async function listDeadlines(userEmail: string): Promise<Deadline[]> {
  const snap = await col
    .deadlines()
    .where("userEmail", "==", userEmail)
    .get();
  return snap.docs
    .map((d) => d.data() as Deadline)
    .filter((d) => d.status !== "dismissed") // dismissed items never re-surface
    .sort((a, b) => b.riskScore - a.riskScore || b.createdAt - a.createdAt);
}

export async function deadlineExistsBySource(
  userEmail: string,
  sourceId: string,
): Promise<Deadline | null> {
  const snap = await col
    .deadlines()
    .where("userEmail", "==", userEmail)
    .where("sourceId", "==", sourceId)
    .limit(1)
    .get();
  return snap.empty ? null : (snap.docs[0].data() as Deadline);
}

// ---- Deliverables ----

export async function saveDeliverable(dv: Deliverable): Promise<void> {
  await col.deliverables().doc(dv.id).set(dv, { merge: true });
}

export async function getDeliverable(id: string): Promise<Deliverable | null> {
  const snap = await col.deliverables().doc(id).get();
  return snap.exists ? (snap.data() as Deliverable) : null;
}

export async function listDeliverables(deadlineId: string): Promise<Deliverable[]> {
  const snap = await col
    .deliverables()
    .where("deadlineId", "==", deadlineId)
    .get();
  return snap.docs.map((d) => d.data() as Deliverable);
}

export async function listDeliverablesForUser(
  userEmail: string,
): Promise<Deliverable[]> {
  const snap = await col
    .deliverables()
    .where("userEmail", "==", userEmail)
    .get();
  return snap.docs.map((d) => d.data() as Deliverable);
}

// ---- Status updates ----

export async function saveStatusUpdate(s: StatusUpdate): Promise<void> {
  await col.statusUpdates().doc(s.id).set(s, { merge: true });
}

export async function getStatusUpdate(id: string): Promise<StatusUpdate | null> {
  const snap = await col.statusUpdates().doc(id).get();
  return snap.exists ? (snap.data() as StatusUpdate) : null;
}

/** All non-dismissed updates for a user, newest first. */
export async function listStatusUpdates(userEmail: string): Promise<StatusUpdate[]> {
  const snap = await col
    .statusUpdates()
    .where("userEmail", "==", userEmail)
    .get();
  return snap.docs
    .map((d) => d.data() as StatusUpdate)
    .filter((s) => s.state !== "dismissed")
    .sort((a, b) => b.queuedAt - a.queuedAt);
}

/** True if a non-dismissed update already exists for this deadline (dedupe). */
export async function statusUpdateExistsForDeadline(
  deadlineId: string,
): Promise<boolean> {
  const snap = await col
    .statusUpdates()
    .where("deadlineId", "==", deadlineId)
    .get();
  return snap.docs.some((d) => (d.data() as StatusUpdate).state !== "dismissed");
}

// ---- Style profiles ----

export async function saveStyleProfile(p: StyleProfile): Promise<void> {
  await col.styleProfiles().doc(p.id).set(p, { merge: true });
}

export async function getStyleProfile(id: string): Promise<StyleProfile | null> {
  const snap = await col.styleProfiles().doc(id).get();
  return snap.exists ? (snap.data() as StyleProfile) : null;
}

export async function listStyleProfiles(userEmail: string): Promise<StyleProfile[]> {
  const snap = await col
    .styleProfiles()
    .where("userEmail", "==", userEmail)
    .get();
  return snap.docs
    .map((d) => d.data() as StyleProfile)
    .sort((a, b) => b.updatedAt - a.updatedAt);
}

// ---- Interventions & task history ----

export async function saveIntervention(i: Intervention): Promise<void> {
  await col.interventions().add(i);
}

export async function saveTaskHistory(h: TaskHistory): Promise<void> {
  await col.taskHistory().add(h);
}

export async function listTaskHistory(userEmail: string): Promise<TaskHistory[]> {
  const snap = await col
    .taskHistory()
    .where("userEmail", "==", userEmail)
    .limit(50)
    .get();
  return snap.docs.map((d) => d.data() as TaskHistory);
}
