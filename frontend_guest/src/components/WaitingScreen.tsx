import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { BedDouble, KeyRound, Settings as SettingsIcon } from "lucide-react";

import { useSetupStore } from "@/stores/setup-store";
import { useActiveStay } from "@/hooks/use-active-stay";
import { LanguageSwitcher } from "./LanguageSwitcher";

/**
 * Shown when the tablet IS bound to a room but no one is currently
 * checked into that room. The whole UI is locked behind this screen —
 * the guest can only change language and read the message. As soon as
 * a stay is created in this room, `useActiveStay()` re-fetches every
 * 30s and `App` swaps this screen out for the normal Shell.
 */
export function WaitingScreen() {
  const { t } = useTranslation();
  const { roomNumber, reset } = useSetupStore();
  const { roomMissing } = useActiveStay();
  const [now, setNow] = useState(() => new Date());

  // Keep the clock ticking once per second so the screen never looks frozen.
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const time = now.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
  const date = now.toLocaleDateString(undefined, {
    weekday: "long",
    day: "numeric",
    month: "long",
  });

  return (
    <div
      className="min-h-full flex flex-col text-white relative"
      style={{
        // Cosy hotel-room photo, dimmed with a navy gradient so the
        // clock + message stay readable from across the room.
        backgroundImage:
          "linear-gradient(135deg, rgba(10,21,48,0.78) 0%, rgba(22,38,72,0.72) 55%, rgba(31,56,100,0.78) 100%), " +
          "url('https://images.unsplash.com/photo-1631049307264-da0ec9d70304?auto=format&fit=crop&w=1920&q=70')",
        backgroundSize: "cover",
        backgroundPosition: "center",
      }}
    >
      <header className="flex items-center justify-between px-8 py-6">
        <span className="uppercase tracking-[0.35em] text-primary-100/70 text-xs">
          {t("waiting.hotel")}
        </span>
        <LanguageSwitcher />
      </header>

      <main className="flex-1 flex flex-col items-center justify-center px-8 pb-24 text-center">
        {/* Big clock */}
        <p className="h-display text-[7rem] sm:text-[9rem] leading-none font-semibold tracking-tight">
          {time}
        </p>
        <p className="text-primary-100/70 mt-2 text-lg capitalize">{date}</p>

        {/* Status badge — switches copy when the room id is missing */}
        <div className="mt-12 inline-flex items-center gap-3 rounded-full bg-white/10 backdrop-blur px-5 py-2.5 border border-white/15">
          {roomMissing ? (
            <KeyRound className="h-5 w-5 text-primary-200" strokeWidth={1.6} />
          ) : (
            <BedDouble className="h-5 w-5 text-primary-200" strokeWidth={1.6} />
          )}
          <span className="font-medium">
            {roomMissing
              ? t("waiting.missingTitle")
              : t("waiting.subtitle", { room: roomNumber ?? "—" })}
          </span>
        </div>

        {/* Message card */}
        <div className="mt-8 max-w-lg bg-white/5 backdrop-blur rounded-3xl p-6 border border-white/10">
          <h1 className="h-display text-3xl font-semibold mb-3">
            {roomMissing ? t("waiting.missingTitle") : t("waiting.title")}
          </h1>
          <p className="text-primary-100/90 text-lg leading-relaxed">
            {roomMissing ? t("waiting.missingHint") : t("waiting.instructions")}
          </p>
          {!roomMissing && (
            <p className="text-primary-100/60 text-sm mt-4 italic">
              {t("waiting.ready")}
            </p>
          )}
        </div>
      </main>

      {/* Subtle reset escape hatch for receptionists. */}
      <button
        onClick={() => {
          if (window.confirm("Reset tablet setup?")) reset();
        }}
        className="fixed bottom-6 left-6 z-30 inline-flex items-center gap-2 text-white/40 hover:text-white text-sm bg-black/20 backdrop-blur rounded-full px-3 py-2"
        aria-label="Reset tablet"
      >
        <SettingsIcon className="h-4 w-4" />
      </button>
    </div>
  );
}
