import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Wifi, Clock, Phone, Map, LogOut, Copy } from "lucide-react";
import { fetchSettings } from "@/lib/api";
import { HotelMap3D } from "@/components/HotelMap3D";
import { TopBar } from "@/components/TopBar";

function asString(value: unknown, fallback: string): string {
  if (typeof value === "string") return value.replace(/^"|"$/g, "");
  return fallback;
}

export function InfoPage() {
  const { t } = useTranslation();

  const { data: settings = {} } = useQuery({
    queryKey: ["info-settings"],
    queryFn: fetchSettings,
    staleTime: 5 * 60_000,
  });

  const wifiSsid = asString(settings["wifi.ssid"], "GrandStay-Guest");
  const wifiPassword = asString(settings["wifi.password"], "welcome2024");
  const hotelName = asString(settings["hotel.name"], "GrandStay Hotel");

  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(t("info.copied"));
    } catch {
      toast.error("Copy failed");
    }
  }

  return (
    <div className="min-h-full pb-32">
      <TopBar />
      <main className="px-6 pt-4 max-w-2xl mx-auto space-y-5">
        <h1 className="h-display text-3xl font-semibold text-white">
          {t("info.title")}
        </h1>

        {/* Wi-Fi card */}
        <div className="bg-gradient-to-br from-secondary-500 to-secondary-700 text-white rounded-3xl shadow-warm p-6">
          <div className="flex items-center gap-3 mb-4">
            <Wifi className="h-7 w-7" />
            <h2 className="h-display text-xl font-semibold">
              {t("info.wifi")}
            </h2>
          </div>
          <div className="space-y-3">
            <div>
              <p className="text-primary-100/80 text-sm">
                {t("info.wifiSsid")}
              </p>
              <div className="flex items-center justify-between mt-1">
                <p className="font-mono text-lg">{wifiSsid}</p>
                <button
                  onClick={() => copy(wifiSsid)}
                  className="bg-white/15 hover:bg-white/25 rounded-full p-2 transition"
                  aria-label={t("info.copy")}
                >
                  <Copy className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div>
              <p className="text-primary-100/80 text-sm">
                {t("info.wifiPassword")}
              </p>
              <div className="flex items-center justify-between mt-1">
                <p className="font-mono text-lg">{wifiPassword}</p>
                <button
                  onClick={() => copy(wifiPassword)}
                  className="bg-white/15 hover:bg-white/25 rounded-full p-2 transition"
                  aria-label={t("info.copy")}
                >
                  <Copy className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Hours */}
        <div className="bg-white rounded-2xl shadow-soft p-5">
          <div className="flex items-center gap-3 mb-3">
            <Clock className="h-6 w-6 text-primary-700" />
            <h2 className="h-display text-xl font-semibold">
              {t("info.hours")}
            </h2>
          </div>
          <ul className="text-sm text-secondary-700 space-y-1">
            <li className="flex justify-between">
              <span>Breakfast</span>
              <span className="font-mono">07:00 — 10:30</span>
            </li>
            <li className="flex justify-between">
              <span>Restaurant</span>
              <span className="font-mono">12:00 — 23:00</span>
            </li>
            <li className="flex justify-between">
              <span>Gym</span>
              <span className="font-mono">06:00 — 22:00</span>
            </li>
            <li className="flex justify-between">
              <span>Pool</span>
              <span className="font-mono">08:00 — 21:00</span>
            </li>
          </ul>
        </div>

        {/* Phone Directory */}
        <div className="bg-white rounded-2xl shadow-soft p-5">
          <div className="flex items-center gap-3 mb-3">
            <Phone className="h-6 w-6 text-primary-700" />
            <h2 className="h-display text-xl font-semibold">
              {t("info.phone")}
            </h2>
          </div>
          <ul className="text-sm text-secondary-700 space-y-1">
            <li className="flex justify-between">
              <span>Reception</span>
              <span className="font-mono">0</span>
            </li>
            <li className="flex justify-between">
              <span>Housekeeping</span>
              <span className="font-mono">1</span>
            </li>
            <li className="flex justify-between">
              <span>Room Service</span>
              <span className="font-mono">2</span>
            </li>
            <li className="flex justify-between">
              <span>Manager</span>
              <span className="font-mono">3</span>
            </li>
          </ul>
        </div>

        {/* Check-out */}
        <div className="bg-accent-400/60 rounded-2xl shadow-soft p-5">
          <div className="flex items-center gap-3 mb-2">
            <LogOut className="h-6 w-6 text-secondary-700" />
            <h2 className="h-display text-xl font-semibold">
              {t("info.checkoutInfo")}
            </h2>
          </div>
          <p className="text-sm text-secondary-700">{t("info.checkoutTime")}</p>
        </div>

        {/* Isometric 3D hotel map — guest's room glows gold so they
         *  find it at a glance. SVG-only, no 3D library needed. */}
        <div className="bg-white rounded-2xl shadow-soft p-5">
          <div className="flex items-center gap-3 mb-3">
            <Map className="h-6 w-6 text-primary-700" />
            <h2 className="h-display text-xl font-semibold">{t("info.map")}</h2>
          </div>
          <p className="mb-3 text-xs text-secondary-500">{hotelName}</p>
          <HotelMap3D />
        </div>
      </main>
    </div>
  );
}
