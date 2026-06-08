import { useTranslation } from "react-i18next";

import { FlagGB, FlagRU, FlagUZ } from "@/components/common/flags";
import { cn } from "@/lib/utils";

const LANGS = [
  { code: "uz", label: "O'zbek", Flag: FlagUZ },
  { code: "ru", label: "Русский", Flag: FlagRU },
  { code: "en", label: "English", Flag: FlagGB },
];

/** Header language switcher — flat 3-button pill with a real inline-SVG
 *  flag next to each language name. Mirrors the tablet layout so staff
 *  and guest UIs feel like the same product. Choice persists via the
 *  i18next LanguageDetector (localStorage key ``hotelos-staff-lng``). */
export function LanguageSwitcher() {
  const { i18n } = useTranslation();
  return (
    <div className="inline-flex rounded-full border bg-card p-0.5 shadow-sm">
      {LANGS.map(({ code, label, Flag }) => {
        const active = i18n.resolvedLanguage === code;
        return (
          <button
            key={code}
            type="button"
            onClick={() => i18n.changeLanguage(code)}
            aria-label={label}
            aria-pressed={active}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1",
              "text-xs font-medium transition-colors",
              active
                ? "bg-navy-900 text-white"
                : "text-muted-foreground hover:bg-accent",
            )}
          >
            <Flag className="h-3 w-[18px] rounded-[2px] border border-black/10" />
            {label}
          </button>
        );
      })}
    </div>
  );
}
