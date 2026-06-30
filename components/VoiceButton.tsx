"use client";

import { useRef, useState } from "react";

type Status = "idle" | "connecting" | "live" | "error" | "unavailable";

/**
 * Gemini Live voice coach. Uses the client-to-server pattern: the backend mints a
 * short-lived ephemeral token (/api/live-token), the browser connects directly.
 * Best in Chrome. Degrades gracefully if Live is unavailable.
 */
export default function VoiceButton() {
  const [status, setStatus] = useState<Status>("idle");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const sessionRef = useRef<any>(null);
  const inCtxRef = useRef<AudioContext | null>(null);
  const outCtxRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const nextTimeRef = useRef(0);

  function floatTo16BitPCM(input: Float32Array): ArrayBuffer {
    const buf = new ArrayBuffer(input.length * 2);
    const view = new DataView(buf);
    for (let i = 0; i < input.length; i++) {
      const s = Math.max(-1, Math.min(1, input[i]));
      view.setInt16(i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    }
    return buf;
  }

  function b64encode(buf: ArrayBuffer): string {
    let binary = "";
    const bytes = new Uint8Array(buf);
    for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
    return btoa(binary);
  }

  function playPCM(b64: string) {
    const ctx = outCtxRef.current;
    if (!ctx) return;
    const binary = atob(b64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    if (!bytes.length) return;
    const pcm = new Int16Array(bytes.buffer);
    const f32 = new Float32Array(pcm.length);
    for (let i = 0; i < pcm.length; i++) f32[i] = pcm[i] / 0x8000;
    const buffer = ctx.createBuffer(1, f32.length, 24000);
    buffer.getChannelData(0).set(f32);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.connect(ctx.destination);
    const start = Math.max(ctx.currentTime, nextTimeRef.current);
    src.start(start);
    nextTimeRef.current = start + buffer.duration;
  }

  async function start() {
    setStatus("connecting");
    try {
      const res = await fetch("/api/live-token");
      const data = await res.json();
      if (!data.token) {
        setStatus("unavailable");
        return;
      }
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const mod: any = await import("@google/genai");
      const ai = new mod.GoogleGenAI({ apiKey: data.token, apiVersion: "v1alpha" });

      const outCtx = new AudioContext({ sampleRate: 24000 });
      outCtxRef.current = outCtx;
      nextTimeRef.current = 0;

      const session = await ai.live.connect({
        model: data.model,
        config: {
          responseModalities: [mod.Modality.AUDIO],
          systemInstruction:
            "You are Deadline Rescue's voice coach. Be brief and proactive. Help the user tackle their most at-risk deadline right now.",
        },
        callbacks: {
          onopen: () => setStatus("live"),
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          onmessage: (msg: any) => {
            const parts = msg?.serverContent?.modelTurn?.parts;
            if (parts) {
              for (const p of parts) {
                if (p.inlineData?.data) playPCM(p.inlineData.data);
              }
            }
          },
          onerror: () => setStatus("error"),
          onclose: () => setStatus("idle"),
        },
      });
      sessionRef.current = session;

      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const inCtx = new AudioContext({ sampleRate: 16000 });
      inCtxRef.current = inCtx;
      const sourceNode = inCtx.createMediaStreamSource(stream);
      const proc = inCtx.createScriptProcessor(4096, 1, 1);
      sourceNode.connect(proc);
      proc.connect(inCtx.destination);
      proc.onaudioprocess = (e: AudioProcessingEvent) => {
        const input = e.inputBuffer.getChannelData(0);
        try {
          session.sendRealtimeInput({
            audio: { data: b64encode(floatTo16BitPCM(input)), mimeType: "audio/pcm;rate=16000" },
          });
        } catch {
          /* ignore transient send errors */
        }
      };
    } catch {
      setStatus("error");
    }
  }

  function stop() {
    try {
      sessionRef.current?.close?.();
    } catch {
      /* ignore */
    }
    streamRef.current?.getTracks().forEach((t) => t.stop());
    inCtxRef.current?.close().catch(() => {});
    outCtxRef.current?.close().catch(() => {});
    setStatus("idle");
  }

  const live = status === "live" || status === "connecting";
  return (
    <div className="flex items-center gap-2">
      <button
        onClick={live ? stop : start}
        title="Voice coach (Chrome recommended)"
        className={`rounded-full px-4 py-2 text-sm font-medium transition-colors ${
          live
            ? "bg-red-600 text-white hover:bg-red-500"
            : "border border-zinc-300 hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-900"
        }`}
      >
        {status === "connecting" ? "Connecting…" : live ? "Stop voice" : "🎤 Voice"}
      </button>
      {status === "unavailable" && (
        <span className="text-xs text-zinc-400">voice unavailable</span>
      )}
      {status === "error" && <span className="text-xs text-red-500">voice error</span>}
    </div>
  );
}
