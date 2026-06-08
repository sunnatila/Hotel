import { Mic, Phone, PhoneOff } from "lucide-react";
import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";

import { useAnswerCall } from "@/hooks/use-answer-call";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

function formatDuration(sec: number): string {
  const mm = Math.floor(sec / 60)
    .toString()
    .padStart(2, "0");
  const ss = (sec % 60).toString().padStart(2, "0");
  return `${mm}:${ss}`;
}

/** Generates a soft, repeating "phone ring" while a call is incoming.
 *  Mounted while `ringing`, torn down on accept/reject. */
function useRingtone(active: boolean) {
  const ctxRef = useRef<AudioContext | null>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!active) return;
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!Ctor) return;
    const ctx = ctxRef.current ?? new Ctor();
    ctxRef.current = ctx;
    if (ctx.state === "suspended") {
      void ctx.resume().catch(() => {});
    }

    const tone = () => {
      const now = ctx.currentTime;
      // Two-tone "brrring" — 480 + 620 Hz like a US ringer.
      [
        { f: 480, t: 0 },
        { f: 620, t: 0.15 },
      ].forEach(({ f, t }) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.value = f;
        gain.gain.setValueAtTime(0, now + t);
        gain.gain.linearRampToValueAtTime(0.15, now + t + 0.05);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + t + 0.7);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + t);
        osc.stop(now + t + 0.75);
      });
    };

    tone();
    timerRef.current = window.setInterval(tone, 2000);

    return () => {
      if (timerRef.current !== null) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [active]);
}

/** Fixed-position card shown to the receptionist whenever a guest tablet
 *  rings. Mount once in the staff Layout. */
export function IncomingCallPopover() {
  const { t } = useTranslation();
  const { state, incoming, accept, reject, hangup, durationSec, error } =
    useAnswerCall();

  useRingtone(state === "ringing");

  const visible =
    state === "ringing" ||
    state === "connecting" ||
    state === "in_call" ||
    state === "error";
  if (!visible) return null;

  return (
    <div
      className={cn(
        "fixed bottom-6 right-6 z-50 w-80 rounded-xl border bg-card shadow-2xl",
        state === "ringing" && "animate-pulse",
      )}
      role="dialog"
      aria-label={t("call.popoverLabel", "Incoming call")}
    >
      {state === "ringing" && incoming && (
        <div className="p-4">
          <div className="mb-3 flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-red-500 text-white">
              <Phone className="h-6 w-6" />
            </div>
            <div>
              <p className="text-xs uppercase tracking-wide text-muted-foreground">
                {t("call.incoming", "Incoming call")}
              </p>
              <p className="text-lg font-semibold">
                {t("call.roomCalling", "Room {{room}}", {
                  room: incoming.room_number ?? "?",
                })}
              </p>
            </div>
          </div>
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="outline"
              className="flex-1 border-red-300 text-red-700 hover:bg-red-50"
              onClick={reject}
            >
              <PhoneOff className="h-4 w-4" />
              {t("call.decline", "Decline")}
            </Button>
            <Button
              size="sm"
              // bg-success without a shade is undefined in our Tailwind
              // config (only 50–900 exist), which made this button invisible
              // until hovered. Pin the resting + hover shades explicitly.
              className="flex-1 bg-success-600 text-white hover:bg-success-700"
              onClick={() => void accept()}
            >
              <Phone className="h-4 w-4" />
              {t("call.answer", "Answer")}
            </Button>
          </div>
        </div>
      )}

      {(state === "connecting" || state === "in_call") && (
        <div className="p-4">
          <div className="mb-3 flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-success-600 text-white">
              <Mic className="h-6 w-6" />
            </div>
            <div>
              <p className="text-xs uppercase tracking-wide text-muted-foreground">
                {state === "connecting"
                  ? t("call.connecting", "Connecting…")
                  : t("call.inCall", "On call")}
              </p>
              <p className="font-mono text-lg font-semibold">
                {state === "in_call" ? formatDuration(durationSec) : "…"}
              </p>
            </div>
          </div>
          <Button
            size="sm"
            variant="destructive"
            className="w-full"
            onClick={hangup}
          >
            <PhoneOff className="h-4 w-4" />
            {t("call.hangup", "Hang up")}
          </Button>
        </div>
      )}

      {state === "error" && error && (
        <div className="p-4 text-sm text-red-700">
          <p>{error}</p>
        </div>
      )}
    </div>
  );
}
