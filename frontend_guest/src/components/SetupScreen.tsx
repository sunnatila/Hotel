import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Loader2, KeyRound } from "lucide-react";
import { api } from "@/lib/api";
import { useSetupStore } from "@/stores/setup-store";
import { LanguageSwitcher } from "./LanguageSwitcher";

/**
 * Shown on first launch (or after a reset). Receptionist enters the room
 * number plus a device token (hos_… from staff Settings → Integrations).
 * On success we resolve room UUID via /reception/rooms?number=… and persist
 * (roomId, roomNumber, token) to localStorage.
 */
export function SetupScreen() {
  const { t } = useTranslation();
  const setRoom = useSetupStore((s) => s.setRoom);
  const [roomNumber, setRoomNumber] = useState("");
  const [token, setToken] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!roomNumber.trim() || !token.trim()) {
      toast.error(t("setup.errorMissing"));
      return;
    }
    setSubmitting(true);
    try {
      const auth = { headers: { Authorization: `Bearer ${token.trim()}` } };
      // Validate token first — /me requires auth, so an invalid token 401s here.
      await api.get("/api/auth/me", auth);
      // Then resolve room number → id (rooms list is currently open, but we
      // keep this call so a malformed room number fails fast).
      const { data: rooms } = await api.get<
        Array<{ id: string; number: number | string }>
      >("/api/reception/rooms", auth);
      // Backend returns `number` as int; the user typed a string — compare as strings.
      const wanted = roomNumber.trim();
      const match = rooms.find((r) => String(r.number) === wanted);
      if (!match) {
        toast.error(t("setup.errorInvalidRoom"));
        return;
      }
      setRoom(match.id, String(match.number), token.trim());
      toast.success("Linked");
    } catch (err: unknown) {
      const status = (err as { response?: { status?: number } })?.response
        ?.status;
      if (status === 401 || status === 403)
        toast.error(t("setup.errorInvalidToken"));
      else toast.error(t("setup.errorInvalidRoom"));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-full bg-gradient-to-br from-secondary-900 via-secondary-700 to-secondary-500 text-white flex flex-col">
      <header className="flex justify-end p-6">
        <LanguageSwitcher />
      </header>
      <main className="flex-1 flex items-center justify-center px-6 pb-12">
        <form
          onSubmit={handleSubmit}
          className="w-full max-w-md bg-white/95 text-secondary-900 rounded-3xl shadow-warm p-8 space-y-6"
        >
          <div className="text-center">
            <div className="inline-flex h-16 w-16 items-center justify-center rounded-2xl bg-primary text-white mb-4">
              <KeyRound className="h-8 w-8" />
            </div>
            <h1 className="h-display text-3xl font-semibold">
              {t("setup.title")}
            </h1>
            <p className="text-sm text-secondary-500 mt-2">
              {t("setup.subtitle")}
            </p>
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium">
              {t("setup.roomNumber")}
            </label>
            <input
              value={roomNumber}
              onChange={(e) => setRoomNumber(e.target.value)}
              className="w-full text-lg px-4 py-3 rounded-xl border-2 border-accent-400 focus:border-primary outline-none"
              placeholder="101"
              inputMode="numeric"
            />
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium">
              {t("setup.deviceToken")}
            </label>
            <input
              value={token}
              onChange={(e) => setToken(e.target.value)}
              className="w-full font-mono px-4 py-3 rounded-xl border-2 border-accent-400 focus:border-primary outline-none"
              placeholder="hos_…"
            />
            <p className="text-xs text-secondary-500">{t("setup.tokenHint")}</p>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full bg-primary hover:bg-primary-600 disabled:opacity-60 text-white text-lg font-semibold py-4 rounded-xl shadow-warm transition flex items-center justify-center gap-2"
          >
            {submitting && <Loader2 className="h-5 w-5 animate-spin" />}
            {t("setup.bind")}
          </button>
        </form>
      </main>
    </div>
  );
}
