import { useTranslation } from "react-i18next";

import { FlagGB, FlagRU, FlagUZ } from "@/components/flags";
import { cn } from "@/lib/utils";

const LANGS = [
  { code: "uz", label: "O'zbek", Flag: FlagUZ },
  { code: "ru", label: "Русский", Flag: FlagRU },
  { code: "en", label: "English", Flag: FlagGB },
];

/** Language picker — real inline-SVG flag (renders consistently on
 *  every OS, including Windows tablets where emoji flags fall back to
 *  bare country codes) followed by the language name. */
export function LanguageSwitcher() {
  const { i18n } = useTranslation();
  return (
    <div className="inline-flex rounded-full bg-white/70 backdrop-blur p-1 shadow-soft">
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
              "inline-flex items-center gap-1.5 rounded-full px-3 py-1.5",
              "text-sm font-medium transition active:scale-95",
              active
                ? "bg-primary text-white shadow-warm"
                : "text-secondary-700 hover:bg-accent",
            )}
          >
            <Flag className="h-3.5 w-5 rounded-[2px] border border-black/10 shadow-sm" />
            {label}
          </button>
        );
      })}
    </div>
  );
}
