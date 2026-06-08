import { Phone } from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import { CallReceptionSheet } from "./CallReceptionSheet";
import { LanguageSwitcher } from "./LanguageSwitcher";

export function TopBar({ subtle = false }: { subtle?: boolean }) {
  const { t } = useTranslation();
  const [now, setNow] = useState(() => new Date());
  // Lift the call sheet up here so it sits in the persistent top-bar —
  // guests can call from any page without first navigating to Services.
  const [callOpen, setCallOpen] = useState(false);

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  return (
    <>
      <header
        className={
          "flex items-center justify-between px-6 py-4 " +
          (subtle ? "bg-transparent" : "bar-glass border-b")
        }
      >
        <div className="text-base font-medium text-white/60 tabular-nums tracking-wide">
          {now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
        </div>
        <div className="flex items-center gap-3">
          <LanguageSwitcher />
          <button
            onClick={() => setCallOpen(true)}
            className="inline-flex items-center gap-2 bg-red-500/90 hover:bg-red-500 text-white font-semibold px-4 py-2 rounded-full shadow-glass transition active:scale-95"
            aria-label={t("services.callReception")}
          >
            <Phone className="h-4 w-4" />
            <span className="text-sm hidden sm:inline">
              {t("services.callReception")}
            </span>
          </button>
        </div>
      </header>
      {callOpen && <CallReceptionSheet onClose={() => setCallOpen(false)} />}
    </>
  );
}
