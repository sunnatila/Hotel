import { useCallback } from "react";
import { Outlet, useNavigate } from "react-router-dom";
import { toast } from "sonner";

import { Header } from "@/components/layout/Header";
import { IncomingCallPopover } from "@/components/layout/IncomingCallPopover";
import { Sidebar } from "@/components/layout/Sidebar";
import { useEventSubscription } from "@/hooks/use-event-subscription";
import { useNotifications } from "@/hooks/use-notifications";
import { useWebSocket } from "@/hooks/use-websocket";
import type { WsMessage } from "@/lib/ws-client";
import { useUiStore } from "@/stores/ui-store";

function str(value: unknown): string | undefined {
  return typeof value === "string" ? value : undefined;
}
function num(value: unknown): number | undefined {
  return typeof value === "number" ? value : undefined;
}

/** App shell: sidebar, header and a scrollable content outlet. */
export function Layout() {
  const mobileNavOpen = useUiStore((state) => state.mobileNavOpen);
  const setMobileNavOpen = useUiStore((state) => state.setMobileNavOpen);
  const navigate = useNavigate();

  // Top-level WebSocket lifecycle (status mirror + events-store fill).
  useWebSocket();

  // Desktop notifications + kitchen chime — driven by the
  // notifications.* keys in system_settings. Mount once at the shell
  // so it runs on every page.
  useNotifications();

  // ---- Global toasts for cross-cutting events ----

  useEventSubscription(
    "guest.checked_in",
    useCallback((msg: WsMessage) => {
      const name = str(msg.payload?.full_name) ?? "Guest";
      const room = num(msg.payload?.room_number);
      toast.success(`Welcome ${name} to Room ${room ?? "?"}`);
    }, []),
  );

  useEventSubscription(
    "guest.checked_out",
    useCallback((msg: WsMessage) => {
      const name = str(msg.payload?.full_name) ?? "Guest";
      toast(`${name} checked out`);
    }, []),
  );

  // Toast for critical maintenance — the desktop push for the same
  // event lives in ``useNotifications`` so it's gated by settings.
  useEventSubscription(
    "maintenance.requested",
    useCallback(
      (msg: WsMessage) => {
        if (str(msg.payload?.urgency) !== "critical") return;
        const room = num(msg.payload?.room_number);
        const issue = str(msg.payload?.issue) ?? "issue";
        toast.error(`Critical: ${issue} in Room ${room ?? "?"}`, {
          duration: 8_000,
          action: {
            label: "Open",
            onClick: () => navigate("/maintenance"),
          },
        });
      },
      [navigate],
    ),
  );

  useEventSubscription(
    "order.delivered",
    useCallback((msg: WsMessage) => {
      const orderId = str(msg.payload?.order_id);
      toast(
        orderId ? `Order #${orderId.slice(0, 8)} delivered` : "Order delivered",
        { duration: 2_500 },
      );
    }, []),
  );

  return (
    <div className="flex h-screen overflow-hidden">
      <Sidebar />

      {/* Mobile drawer backdrop. */}
      {mobileNavOpen && (
        <button
          type="button"
          aria-label="Close navigation"
          className="fixed inset-0 z-40 bg-black/50 lg:hidden"
          onClick={() => setMobileNavOpen(false)}
        />
      )}

      <div className="flex flex-1 flex-col overflow-hidden">
        <Header />
        <main className="flex-1 overflow-y-auto bg-muted/30 p-6">
          <Outlet />
        </main>
      </div>

      {/* Incoming-call panel — appears anywhere in the staff app the
       *  moment a tablet rings, mounted once so it survives navigation. */}
      <IncomingCallPopover />
    </div>
  );
}
