import "server-only";
import { GoogleGenAI, Type } from "@google/genai";

// Single shared client. API key is server-side only.
export const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY ?? "" });

export const MODEL = process.env.GEMINI_MODEL || "gemini-2.5-flash";
export const LIVE_MODEL =
  process.env.GEMINI_LIVE_MODEL || "gemini-2.5-flash-native-audio-preview-12-2025";

// Re-export Type so agents can build response schemas without importing the SDK directly.
export { Type };

/**
 * Calls Gemini with a JSON response schema and parses the result.
 * Throws if the model returns unparseable JSON.
 */
export async function genJSON<T>(opts: {
  system: string;
  user: string;
  schema: object;
  model?: string;
}): Promise<T> {
  const res = await ai.models.generateContent({
    model: opts.model || MODEL,
    contents: opts.user,
    config: {
      systemInstruction: opts.system,
      responseMimeType: "application/json",
      // The SDK's Schema type is stricter than a plain object; we build valid
      // schemas with `Type` in each agent, so cast through `never` here.
      responseSchema: opts.schema as never,
      temperature: 0.4,
    },
  });
  const text = (res.text ?? "").trim();
  if (!text) throw new Error("Gemini returned an empty response");
  try {
    return JSON.parse(text) as T;
  } catch {
    // Best-effort: strip markdown fences if the model wrapped the JSON.
    const cleaned = text.replace(/^```(?:json)?/i, "").replace(/```$/i, "").trim();
    return JSON.parse(cleaned) as T;
  }
}

/** Plain text generation (used for short summaries like the morning briefing). */
export async function genText(opts: {
  system?: string;
  user: string;
  model?: string;
}): Promise<string> {
  const res = await ai.models.generateContent({
    model: opts.model || MODEL,
    contents: opts.user,
    config: opts.system ? { systemInstruction: opts.system } : undefined,
  });
  return (res.text ?? "").trim();
}
