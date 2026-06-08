import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
  ConciergeBell,
  UtensilsCrossed,
  Info,
  LogOut,
  Settings as SettingsIcon,
  Lock,
} from "lucide-react";
import { useSetupStore } from "@/stores/setup-store";
import { useActiveStay } from "@/hooks/use-active-stay";
import { TopBar } from "@/components/TopBar";
import { cn } from "@/lib/utils";

export function WelcomePage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { roomId, roomNumber, reset } = useSetupStore();
  const { isBooked, guestName } = useActiveStay();

  // Tiles that require a checked-in stay (e.g. ordering food, requesting
  // check-out). Services + Info stay accessible because a guest may want
  // to ask reception something before they've finished checking in.
  const tiles = [
    {
      to: "/menu",
      icon: UtensilsCrossed,
      key: "orderFood" as const,
      accent: "border-primary/40 hover:border-primary/70",
      iconColor: "text-primary-400",
      requiresStay: true,
    },
    {
      to: "/services",
      icon: ConciergeBell,
      key: "hotelServices" as const,
      accent: "border-sky-400/30 hover:border-sky-400/60",
      iconColor: "text-sky-400",
      requiresStay: false,
    },
    {
      to: "/info",
      icon: Info,
      key: "information" as const,
      accent: "border-emerald-400/30 hover:border-emerald-400/60",
      iconColor: "text-emerald-400",
      requiresStay: false,
    },
    {
      to: "/checkout-request",
      icon: LogOut,
      key: "checkout" as const,
      accent: "border-red-400/30 hover:border-red-400/60",
      iconColor: "text-red-400",
      requiresStay: true,
    },
  ];

  function handleTile(to: string, requiresStay: boolean) {
    if (requiresStay && !isBooked) {
      toast.error(t("welcome.noStay"));
      return;
    }
    navigate(to);
  }

  return (
    // The body in index.css already paints the sunset resort backdrop
    // for every screen; the welcome page just lets it show through.
    <div className="min-h-full flex flex-col text-white relative">
      <TopBar subtle />

      <main className="flex-1 flex flex-col items-center justify-center px-8 pb-32">
        <div className="text-center mb-12">
          <p className="uppercase tracking-[0.3em] text-primary-400/70 text-sm">
            GrandStay Hotel
          </p>
          <h1 className="h-display text-5xl md:text-6xl font-semibold mt-4">
            {guestName
              ? t("welcome.greeting", { name: guestName })
              : roomNumber
                ? `Room ${roomNumber}`
                : "Welcome"}
          </h1>
          {!isBooked && roomId && (
            <p className="text-primary-100 mt-3 text-lg">
              {t("welcome.noStay")}
            </p>
          )}
        </div>

        <div className="grid grid-cols-2 gap-5 w-full max-w-2xl">
          {tiles.map(({ to, icon: Icon, key, accent, iconColor, requiresStay }) => {
            const locked = requiresStay && !isBooked;
            return (
              <button
                key={to}
                onClick={() => handleTile(to, requiresStay)}
                aria-disabled={locked}
                className={cn(
                  "card-glass rounded-2xl p-6 text-left shadow-glass transition border",
                  accent,
                  locked
                    ? "opacity-40 cursor-not-allowed"
                    : "hover:bg-white/10 active:scale-95",
                )}
              >
                <div className="flex items-center gap-2 mb-4">
                  <Icon className={cn("h-9 w-9", iconColor)} strokeWidth={1.8} />
                  {locked && <Lock className="h-4 w-4 opacity-60 text-white/50" />}
                </div>
                <p className="h-display text-xl font-semibold text-white">
                  {t(`welcome.${key}`)}
                </p>
              </button>
            );
          })}
        </div>
      </main>

      <button
        onClick={() => {
          if (window.confirm("Reset tablet setup?")) reset();
        }}
        className="fixed bottom-6 left-6 z-30 inline-flex items-center gap-2 text-white/70 hover:text-white text-sm bg-black/30 backdrop-blur rounded-full px-3 py-2"
        aria-label={t("welcome.settings")}
      >
        <SettingsIcon className="h-4 w-4" />
      </button>
    </div>
  );
}
