import { useMutation } from "@tanstack/react-query";
import { Loader2, Mic, Phone, PhoneOff, X } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

import { useCall } from "@/hooks/use-call";
import { requestCallReception } from "@/lib/api";
import { useSetupStore } from "@/stores/setup-store";

interface CallReceptionSheetProps {
  onClose: () => void;
  onSuccess?: () => void;
}

function formatDuration(sec: number): string {
  const mm = Math.floor(sec / 60)
    .toString()
    .padStart(2, "0");
  const ss = (sec % 60).toString().padStart(2, "0");
  return `${mm}:${ss}`;
}

/** Two ways to reach reception:
 *
 *   1. **Voice call** (WebRTC) — guest taps "Call now", microphone
 *      permission is requested, every receptionist's browser rings,
 *      first to answer is connected. Talk straight through the tablet.
 *   2. **Callback request** — leave a short message; a receptionist
 *      sees it in their queue and rings the room when free.
 */
export function CallReceptionSheet({
  onClose,
  onSuccess,
}: CallReceptionSheetProps) {
  const { t } = useTranslation();
  const roomId = useSetupStore((s) => s.roomId);
  const roomNumber = useSetupStore((s) => s.roomNumber);
  const [notes, setNotes] = useState("");

  const callback = useMutation({
    mutationFn: () => requestCallReception(roomId!, notes || undefined),
    onSuccess: () => {
      toast.success(t("services.submitted"));
      onSuccess?.();
      onClose();
    },
    onError: () => toast.error("Request failed"),
  });

  const call = useCall();
  const callActive =
    call.state === "ringing" ||
    call.state === "connecting" ||
    call.state === "in_call";

  // If a call is live we close the sheet only after the user hangs up —
  // closing the sheet otherwise would surprise-end the call.
  function handleClose() {
    if (callActive) {
      call.hangup();
    }
    onClose();
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 backdrop-blur-sm p-3"
      // Only close when the click actually lands on the backdrop itself,
      // not on anything inside the card. The previous version relied on
      // stopPropagation from the inner div, but on some mobile browsers
      // the synthetic event still reached this handler when the user
      // tapped form controls (textarea, buttons), instantly closing the
      // sheet — making it look like the textarea wasn't accepting input.
      onClick={(e) => {
        if (e.target === e.currentTarget) handleClose();
      }}
    >
      <div className="bg-white rounded-3xl shadow-warm w-full max-w-md max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between px-6 pt-5 pb-3 border-b border-accent">
          <h2 className="h-display text-xl font-semibold">
            {t("services.callReception")}
          </h2>
          <button
            onClick={handleClose}
            className="p-2 rounded-full hover:bg-accent active:scale-95"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          {/* --- 1) LIVE WEBRTC CALL ---------------------------------- */}
          {!callActive && call.state !== "ended" && (
            <button
              onClick={() => void call.start(roomNumber)}
              className="flex w-full items-center justify-center gap-3 rounded-2xl bg-red-500 hover:bg-red-600 px-4 py-5 text-white text-lg font-semibold shadow-warm active:scale-95"
            >
              <Phone className="h-6 w-6" />
              <span>{t("services.callNow", "Call now (voice)")}</span>
            </button>
          )}

          {callActive && (
            <div className="rounded-2xl border-2 border-red-300 bg-red-50 p-5 text-center">
              <div className="mx-auto mb-3 flex h-16 w-16 items-center justify-center rounded-full bg-red-500 text-white animate-pulse">
                <Phone className="h-8 w-8" />
              </div>
              <p className="font-semibold text-lg text-red-700">
                {call.state === "ringing" &&
                  t("services.callRinging", "Ringing reception…")}
                {call.state === "connecting" &&
                  t("services.callConnecting", "Connecting…")}
                {call.state === "in_call" &&
                  t("services.callInProgress", "Connected — speak freely")}
              </p>
              {call.state === "in_call" && (
                <p className="mt-1 flex items-center justify-center gap-1 text-sm text-red-600">
                  <Mic className="h-4 w-4" />
                  {formatDuration(call.durationSec)}
                </p>
              )}
              <button
                onClick={call.hangup}
                className="mt-4 inline-flex items-center gap-2 rounded-full bg-red-600 hover:bg-red-700 px-6 py-3 text-white font-semibold shadow-warm active:scale-95"
              >
                <PhoneOff className="h-5 w-5" />
                {t("services.callHangup", "Hang up")}
              </button>
            </div>
          )}

          {call.state === "ended" && (
            <div className="rounded-2xl bg-accent/30 px-4 py-3 text-center text-sm text-secondary-700">
              {t("services.callEnded", "Call ended.")}
            </div>
          )}

          {call.error && !callActive && (
            <div className="rounded-2xl bg-red-50 px-4 py-3 text-center text-sm text-red-700">
              {call.error}
            </div>
          )}

          {/* --- 2) CALLBACK QUEUE (note + request) -------------------- */}
          {!callActive && (
            <>
              <div className="flex items-center gap-2 text-xs text-secondary-500">
                <span className="h-px flex-1 bg-accent" />
                <span>
                  {t("services.callOrLater", "Or ask for a callback")}
                </span>
                <span className="h-px flex-1 bg-accent" />
              </div>
              <textarea
                rows={2}
                placeholder={t("services.callReceptionPlaceholder")}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                // ``text-secondary-900`` + ``bg-white`` are explicit so
                // the browser's OS-default input color (often near-white
                // on dark-mode systems) doesn't render the typed text
                // invisibly against the white card.
                className="w-full px-4 py-3 rounded-xl border-2 border-accent-400 focus:border-primary outline-none resize-none bg-white text-secondary-900 placeholder:text-secondary-400"
              />
              <button
                onClick={() => callback.mutate()}
                disabled={callback.isPending || !roomId}
                className="w-full bg-secondary hover:bg-secondary-700 disabled:opacity-50 text-white text-base font-semibold py-3 rounded-2xl shadow-warm transition flex items-center justify-center gap-2"
              >
                {callback.isPending && (
                  <Loader2 className="h-5 w-5 animate-spin" />
                )}
                {t("services.callReceptionRequest")}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
