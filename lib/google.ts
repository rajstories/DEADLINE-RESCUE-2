import "server-only";
import { google } from "googleapis";
import type { CalEvent, ProposedSlot, RecentMessage } from "@/lib/types";

/** Build an OAuth2 client from a user access token (and optional refresh token). */
export function oauthClient(accessToken: string, refreshToken?: string) {
  const o = new google.auth.OAuth2();
  o.setCredentials({ access_token: accessToken, refresh_token: refreshToken });
  return o;
}

/** Exchange a refresh token for a fresh access token (used by auth callback + cron). */
export async function refreshAccessToken(
  refreshToken: string,
): Promise<{ accessToken: string; expiresAt: number }> {
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: process.env.AUTH_GOOGLE_ID!,
      client_secret: process.env.AUTH_GOOGLE_SECRET!,
      refresh_token: refreshToken,
      grant_type: "refresh_token",
    }),
  });
  if (!res.ok) throw new Error(`Token refresh failed: ${res.status}`);
  const json = (await res.json()) as { access_token: string; expires_in: number };
  return {
    accessToken: json.access_token,
    expiresAt: Math.floor(Date.now() / 1000) + json.expires_in,
  };
}

const gmailFor = (a: string) => google.gmail({ version: "v1", auth: oauthClient(a) });
const calFor = (a: string) => google.calendar({ version: "v3", auth: oauthClient(a) });
const docsFor = (a: string) => google.docs({ version: "v1", auth: oauthClient(a) });
const tasksFor = (a: string) => google.tasks({ version: "v1", auth: oauthClient(a) });

// ---------------- Gmail ----------------

function decodeB64Url(data?: string | null): string {
  if (!data) return "";
  try {
    return Buffer.from(data, "base64url").toString("utf8");
  } catch {
    return "";
  }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function extractBody(payload: any): string {
  if (!payload) return "";
  if (payload.mimeType === "text/plain" && payload.body?.data) {
    return decodeB64Url(payload.body.data);
  }
  if (payload.parts?.length) {
    for (const part of payload.parts) {
      const found = extractBody(part);
      if (found) return found;
    }
  }
  if (payload.mimeType === "text/html" && payload.body?.data) {
    return decodeB64Url(payload.body.data).replace(/<[^>]+>/g, " ");
  }
  return "";
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function header(headers: any[], name: string): string {
  return headers?.find((h) => h.name?.toLowerCase() === name.toLowerCase())?.value ?? "";
}

export async function listRecentMessages(
  accessToken: string,
  maxResults = 12,
): Promise<RecentMessage[]> {
  const gmail = gmailFor(accessToken);
  const list = await gmail.users.messages.list({
    userId: "me",
    maxResults,
    q: "newer_than:7d -in:chats category:primary",
  });
  const ids = list.data.messages ?? [];
  const messages = await Promise.all(
    ids.map(async (m) => {
      const full = await gmail.users.messages.get({
        userId: "me",
        id: m.id!,
        format: "full",
      });
      const p = full.data.payload;
      const headers = p?.headers ?? [];
      const body = extractBody(p) || full.data.snippet || "";
      return {
        id: full.data.id!,
        threadId: full.data.threadId!,
        from: header(headers, "From"),
        to: header(headers, "To"),
        subject: header(headers, "Subject"),
        snippet: full.data.snippet ?? "",
        body: body.slice(0, 4000),
        date: header(headers, "Date"),
      } as RecentMessage;
    }),
  );
  return messages;
}

/**
 * Fetch the user's OWN past emails to a contact, newest first, so an agent can
 * match their tone and vocabulary. Returns plain bodies (best-effort).
 */
export async function listSentMessagesToContact(
  accessToken: string,
  contact: string,
  maxResults = 5,
  newerThan?: string, // e.g. "6m" -> appends "newer_than:6m" to the query
): Promise<RecentMessage[]> {
  if (!contact) return [];
  const gmail = gmailFor(accessToken);
  const q = `in:sent to:${contact}${newerThan ? ` newer_than:${newerThan}` : ""}`;
  const list = await gmail.users.messages.list({
    userId: "me",
    maxResults,
    q,
  });
  const ids = list.data.messages ?? [];
  const messages = await Promise.all(
    ids.map(async (m) => {
      const full = await gmail.users.messages.get({
        userId: "me",
        id: m.id!,
        format: "full",
      });
      const p = full.data.payload;
      const headers = p?.headers ?? [];
      const body = extractBody(p) || full.data.snippet || "";
      return {
        id: full.data.id!,
        threadId: full.data.threadId!,
        from: header(headers, "From"),
        to: header(headers, "To"),
        subject: header(headers, "Subject"),
        snippet: full.data.snippet ?? "",
        body: body.slice(0, 2000),
        date: header(headers, "Date"),
      } as RecentMessage;
    }),
  );
  return messages;
}

export async function createGmailDraft(
  accessToken: string,
  opts: { to: string; subject: string; body: string; threadId?: string; inReplyTo?: string },
): Promise<{ draftId: string; messageId: string }> {
  const gmail = gmailFor(accessToken);
  const lines = [
    `To: ${opts.to}`,
    `Subject: ${opts.subject}`,
    opts.inReplyTo ? `In-Reply-To: ${opts.inReplyTo}` : "",
    opts.inReplyTo ? `References: ${opts.inReplyTo}` : "",
    "Content-Type: text/plain; charset=utf-8",
    "MIME-Version: 1.0",
    "",
    opts.body,
  ].filter(Boolean);
  const raw = Buffer.from(lines.join("\r\n")).toString("base64url");
  const res = await gmail.users.drafts.create({
    userId: "me",
    requestBody: { message: { raw, threadId: opts.threadId } },
  });
  return { draftId: res.data.id!, messageId: res.data.message?.id ?? "" };
}

export async function sendGmailDraft(
  accessToken: string,
  draftId: string,
): Promise<string> {
  const gmail = gmailFor(accessToken);
  const res = await gmail.users.drafts.send({
    userId: "me",
    requestBody: { id: draftId },
  });
  return res.data.id ?? "";
}

// ---------------- Calendar ----------------

export async function listUpcomingEvents(
  accessToken: string,
  maxResults = 20,
): Promise<CalEvent[]> {
  const cal = calFor(accessToken);
  const res = await cal.events.list({
    calendarId: "primary",
    timeMin: new Date().toISOString(),
    maxResults,
    singleEvents: true,
    orderBy: "startTime",
  });
  return (res.data.items ?? []).map((e) => ({
    id: e.id ?? "",
    summary: e.summary ?? "(no title)",
    start: e.start?.dateTime ?? e.start?.date ?? "",
    end: e.end?.dateTime ?? e.end?.date ?? "",
  }));
}

export async function getBusyIntervals(
  accessToken: string,
  timeMin: string,
  timeMax: string,
): Promise<{ start: string; end: string }[]> {
  const cal = calFor(accessToken);
  const res = await cal.freebusy.query({
    requestBody: { timeMin, timeMax, items: [{ id: "primary" }] },
  });
  const busy = res.data.calendars?.primary?.busy ?? [];
  return busy.map((b) => ({ start: b.start ?? "", end: b.end ?? "" }));
}

export async function createCalendarEvent(
  accessToken: string,
  opts: { summary: string; description?: string; start: string; end: string },
): Promise<{ id: string; htmlLink: string }> {
  const cal = calFor(accessToken);
  const res = await cal.events.insert({
    calendarId: "primary",
    requestBody: {
      summary: opts.summary,
      description: opts.description,
      start: { dateTime: opts.start },
      end: { dateTime: opts.end },
    },
  });
  return { id: res.data.id ?? "", htmlLink: res.data.htmlLink ?? "" };
}

/** Pure scheduling helper: find the first free focus block, preferring 9-11am. */
export function pickFocusSlot(
  busy: { start: string; end: string }[],
  durationMins = 60,
  searchDays = 5,
): ProposedSlot {
  const now = new Date();
  const busyRanges = busy.map((b) => [new Date(b.start).getTime(), new Date(b.end).getTime()]);
  for (let day = 0; day < searchDays; day++) {
    for (let hour = 9; hour <= 16; hour++) {
      const start = new Date(now);
      start.setDate(now.getDate() + day);
      start.setHours(hour, 0, 0, 0);
      if (start.getTime() < now.getTime()) continue;
      const end = new Date(start.getTime() + durationMins * 60000);
      const overlaps = busyRanges.some(([bs, be]) => start.getTime() < be && end.getTime() > bs);
      if (!overlaps) {
        const peak = hour >= 9 && hour <= 11;
        return {
          start: start.toISOString(),
          end: end.toISOString(),
          rationale: peak
            ? "Your historically most-productive morning focus window."
            : "Next conflict-free focus block before the deadline.",
        };
      }
    }
  }
  // Fallback: tomorrow 9am.
  const fallback = new Date(now);
  fallback.setDate(now.getDate() + 1);
  fallback.setHours(9, 0, 0, 0);
  return {
    start: fallback.toISOString(),
    end: new Date(fallback.getTime() + durationMins * 60000).toISOString(),
    rationale: "Default morning focus block.",
  };
}

// ---------------- Docs ----------------

export async function createGoogleDoc(
  accessToken: string,
  title: string,
  sections: { heading: string; body: string }[],
): Promise<{ documentId: string; url: string }> {
  const docs = docsFor(accessToken);
  const created = await docs.documents.create({ requestBody: { title } });
  const documentId = created.data.documentId!;
  const text =
    sections.map((s) => `${s.heading}\n\n${s.body}\n\n`).join("") ||
    "Draft generated by Deadline Rescue.\n";
  await docs.documents.batchUpdate({
    documentId,
    requestBody: {
      requests: [{ insertText: { location: { index: 1 }, text } }],
    },
  });
  return {
    documentId,
    url: `https://docs.google.com/document/d/${documentId}/edit`,
  };
}

// ---------------- Tasks ----------------

export async function createTask(
  accessToken: string,
  title: string,
  dueISO?: string,
): Promise<string> {
  const tasks = tasksFor(accessToken);
  const res = await tasks.tasks.insert({
    tasklist: "@default",
    requestBody: { title, due: dueISO },
  });
  return res.data.id ?? "";
}
