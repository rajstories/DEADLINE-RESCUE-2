import { NextResponse } from "next/server";
import { GoogleGenAI, Modality } from "@google/genai";
import { auth } from "@/lib/auth";
import { LIVE_MODEL } from "@/lib/gemini";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Mints a short-lived ephemeral token so the browser can connect directly to the
// Gemini Live API (client-to-server) without exposing the real API key.
export async function GET() {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  try {
    const client = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY ?? "",
      httpOptions: { apiVersion: "v1alpha" },
    });
    const token = await client.authTokens.create({
      config: {
        uses: 1,
        expireTime: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
        liveConnectConstraints: {
          model: LIVE_MODEL,
          config: { responseModalities: [Modality.AUDIO] },
        },
        httpOptions: { apiVersion: "v1alpha" },
      },
    });
    return NextResponse.json({ token: token.name, model: LIVE_MODEL });
  } catch (e) {
    // Return 200 with an error flag so the client can degrade gracefully to text.
    return NextResponse.json(
      { error: "live_unavailable", detail: (e as Error).message },
      { status: 200 },
    );
  }
}
