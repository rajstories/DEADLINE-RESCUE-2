import "server-only";
import { listSentMessagesToContact } from "@/lib/google";
import { getStyleProfile, saveStyleProfile } from "@/lib/firestore";
import type { RecentMessage, StyleProfile, ToneProfile } from "@/lib/types";

// Rebuild a profile if it's older than this; otherwise reuse the cached one.
const STALE_MS = 7 * 86_400_000;
const MAX_SAMPLES = 30; // last ~30 sent emails to the contact

const FORMAL = [
  "regards", "sincerely", "dear", "kindly", "please", "would you", "could you",
  "thank you", "appreciate", "look forward", "best regards", "respectfully",
];
const CASUAL = [
  "hey", "yeah", "yep", "nope", "lol", "haha", "gonna", "wanna", "cheers",
  "thanks!", "np", "ttyl", "btw", "ok cool", "sounds good",
];
const GREETING_RE = /^(hi|hey|hello|dear|good morning|good afternoon)\b.*/i;
const CLOSING_RE =
  /^(best|thanks|thank you|cheers|regards|best regards|sincerely|talk soon|warmly|yours)[,!.]?$/i;
// Rough emoji detector (covers the common pictographic ranges).
const EMOJI_RE =
  /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2190}-\u{21FF}\u{2B00}-\u{2BFF}]/gu;

/** Strip quoted replies / forwarded chains so we only measure what the user wrote. */
function stripQuoted(body: string): string {
  const out: string[] = [];
  for (const line of body.split(/\r?\n/)) {
    if (/^\s*>/.test(line)) continue;
    if (/^On .+wrote:/.test(line.trim())) break;
    if (/^-{3,}\s*Original Message/i.test(line.trim())) break;
    if (/^From:\s.+@/.test(line.trim())) break;
    out.push(line);
  }
  return out.join("\n").trim();
}

function mostCommon(items: string[]): string {
  if (items.length === 0) return "";
  const counts = new Map<string, number>();
  for (const it of items) counts.set(it, (counts.get(it) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0][0];
}

function classifyTone(p: {
  formalityRatio: number;
  emojiRate: number;
  avgWordsPerMsg: number;
  avgParagraphs: number;
}): ToneProfile {
  if (p.formalityRatio >= 0.6) return "formal";
  if (p.emojiRate > 0.2 || p.formalityRatio < 0.3) return "casual";
  if (p.avgWordsPerMsg < 25) return "terse";
  if (p.avgWordsPerMsg > 120 || p.avgParagraphs >= 3) return "elaborate";
  return "peer";
}

const toneGuidance: Record<ToneProfile, string> = {
  formal: "Polished and professional. Full sentences, courteous, no slang or emoji.",
  casual: "Warm and relaxed. Contractions, light phrasing, occasional emoji if they use them.",
  terse: "Short and to the point. Few words, minimal pleasantries.",
  elaborate: "Detailed and thorough. Fuller paragraphs and context.",
  peer: "Friendly-professional, the way colleagues at the same level write.",
};

/** Build a style profile from a corpus of the user's sent emails to one contact. */
export function buildStyleProfile(
  userEmail: string,
  contact: string,
  messages: RecentMessage[],
): StyleProfile | null {
  const bodies = messages
    .map((m) => stripQuoted(m.body))
    .filter((b) => b.length > 0);
  if (bodies.length === 0) return null;

  let totalWords = 0;
  let totalSentences = 0;
  let formalHits = 0;
  let casualHits = 0;
  let emojis = 0;
  let exclamations = 0;
  let paragraphs = 0;
  const greetings: string[] = [];
  const closings: string[] = [];

  for (const body of bodies) {
    const lower = body.toLowerCase();
    const words = body.split(/\s+/).filter(Boolean);
    totalWords += words.length;
    const sentences = body.split(/[.!?]+(?:\s|$)/).filter((s) => s.trim().length > 0);
    totalSentences += Math.max(1, sentences.length);
    for (const f of FORMAL) if (lower.includes(f)) formalHits++;
    for (const c of CASUAL) if (lower.includes(c)) casualHits++;
    // Contractions read as casual.
    casualHits += (lower.match(/\b\w+'(s|re|ll|ve|d|t|m)\b/g) ?? []).length > 0 ? 1 : 0;
    emojis += (body.match(EMOJI_RE) ?? []).length;
    exclamations += (body.match(/!/g) ?? []).length;
    paragraphs += body.split(/\n\s*\n/).filter((p) => p.trim()).length || 1;

    const lines = body.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    if (lines[0] && GREETING_RE.test(lines[0])) greetings.push(lines[0]);
    for (const l of lines.slice(-3)) if (CLOSING_RE.test(l)) closings.push(l);
  }

  const n = bodies.length;
  const avgWordsPerMsg = totalWords / n;
  const avgSentenceLen = totalWords / totalSentences;
  const avgParagraphs = paragraphs / n;
  const emojiRate = emojis / n;
  const exclamationRate = exclamations / n;
  const formalityRatio =
    formalHits + casualHits === 0 ? 0.5 : formalHits / (formalHits + casualHits);
  const tone = classifyTone({ formalityRatio, emojiRate, avgWordsPerMsg, avgParagraphs });
  const greeting = mostCommon(greetings);
  const closing = mostCommon(closings);

  const constraint = [
    `STYLE CONSTRAINT — write so this is indistinguishable from how the user emails ${contact}.`,
    `Tone profile: ${tone}. ${toneGuidance[tone]}`,
    `Average ~${Math.round(avgSentenceLen)} words/sentence; ~${avgParagraphs.toFixed(1)} paragraph(s) per email.`,
    formalityRatio >= 0.6
      ? "Vocabulary skews formal."
      : formalityRatio <= 0.35
        ? "Vocabulary skews casual; contractions are fine."
        : "Vocabulary is balanced/neutral.",
    emojiRate > 0.2 ? "They use emoji occasionally — a light touch is on-brand." : "They do not use emoji — avoid them.",
    exclamationRate > 1 ? "Exclamation points are common." : "Use exclamation points sparingly.",
    greeting ? `Typical greeting: "${greeting}".` : "",
    closing ? `Typical sign-off: "${closing}".` : "",
    "Do not be more formal, more verbose, or more enthusiastic than these samples.",
  ]
    .filter(Boolean)
    .join("\n");

  return {
    id: `${userEmail}::${contact}`,
    userEmail,
    contact,
    sampleCount: n,
    avgSentenceLen: Number(avgSentenceLen.toFixed(1)),
    avgWordsPerMsg: Number(avgWordsPerMsg.toFixed(1)),
    formalityRatio: Number(formalityRatio.toFixed(2)),
    emojiRate: Number(emojiRate.toFixed(2)),
    exclamationRate: Number(exclamationRate.toFixed(2)),
    avgParagraphs: Number(avgParagraphs.toFixed(1)),
    greeting,
    closing,
    tone,
    constraint,
    updatedAt: Date.now(),
  };
}

/**
 * Return the contact's style profile, building (and persisting) it from the last
 * ~6 months of sent mail when it's missing or stale. Best-effort: returns null
 * if there's nothing to learn from.
 */
export async function getOrBuildStyleProfile(
  userEmail: string,
  contact: string,
  accessToken: string,
): Promise<StyleProfile | null> {
  if (!contact) return null;
  const id = `${userEmail}::${contact}`;
  const existing = await getStyleProfile(id).catch(() => null);
  if (existing && Date.now() - existing.updatedAt < STALE_MS) return existing;

  try {
    const messages = await listSentMessagesToContact(
      accessToken,
      contact,
      MAX_SAMPLES,
      "6m",
    );
    const profile = buildStyleProfile(userEmail, contact, messages);
    if (profile) {
      await saveStyleProfile(profile);
      return profile;
    }
  } catch {
    /* fall through to whatever we had */
  }
  return existing ?? null;
}

/** Convenience: the injectable constraint string for a contact (or "" if none). */
export async function getStyleConstraint(
  userEmail: string,
  contact: string,
  accessToken: string,
): Promise<string> {
  const profile = await getOrBuildStyleProfile(userEmail, contact, accessToken).catch(
    () => null,
  );
  return profile?.constraint ?? "";
}
