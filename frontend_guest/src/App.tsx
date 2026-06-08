import { useEffect } from "react";
import { BrowserRouter, Route, Routes, useLocation } from "react-router-dom";
import {
  QueryClient,
  QueryClientProvider,
  useQueryClient,
} from "@tanstack/react-query";
import { Toaster } from "sonner";
import { useSetupStore } from "@/stores/setup-store";
import { useCartStore } from "@/stores/cart-store";
import { useIdleRedirect } from "@/hooks/use-idle";
import { useActiveStay } from "@/hooks/use-active-stay";
import { SetupScreen } from "@/components/SetupScreen";
import { WaitingScreen } from "@/components/WaitingScreen";
import { BottomNav } from "@/components/BottomNav";
import { WelcomePage } from "@/pages/WelcomePage";
import { MenuPage } from "@/pages/MenuPage";
import { CartPage } from "@/pages/CartPage";
import { OrderPage } from "@/pages/OrderPage";
import { MyOrdersPage } from "@/pages/MyOrdersPage";
import { ServicesPage } from "@/pages/ServicesPage";
import { InfoPage } from "@/pages/InfoPage";
import { CheckoutRequestPage } from "@/pages/CheckoutRequestPage";

const qc = new QueryClient({
  defaultOptions: { queries: { staleTime: 30_000, retry: 1 } },
});

function Shell() {
  useIdleRedirect();
  const { pathname } = useLocation();
  const hideNav = pathname === "/";

  return (
    <>
      <Routes>
        <Route path="/" element={<WelcomePage />} />
        <Route path="/menu" element={<MenuPage />} />
        <Route path="/cart" element={<CartPage />} />
        <Route path="/order/:id" element={<OrderPage />} />
        <Route path="/my-orders" element={<MyOrdersPage />} />
        <Route path="/services" element={<ServicesPage />} />
        <Route path="/info" element={<InfoPage />} />
        <Route path="/checkout-request" element={<CheckoutRequestPage />} />
        <Route path="*" element={<WelcomePage />} />
      </Routes>
      {!hideNav && <BottomNav />}
    </>
  );
}

/**
 * Once the tablet is linked to a room, gate access on whether someone
 * is currently checked into that room. No active stay → WaitingScreen
 * (clock + "please book at reception"). Active stay → full Shell.
 *
 * The query polls every 30s (see `useActiveStay`), so the moment the
 * receptionist completes check-in the screen swaps to the welcome page
 * without any tablet-side action.
 */
function GuardedShell() {
  const { stay, isBooked, isLoading } = useActiveStay();
  const syncCartOwner = useCartStore((s) => s.syncOwner);
  const qc = useQueryClient();

  // Tie the local cart + ALL cached server data to the current stay.
  // Check-out + new check-in flips stay.id; this effect drops every
  // previous guest's data so the new occupant starts with a clean slate.
  useEffect(() => {
    const newStayId = stay?.id ?? null;
    syncCartOwner(newStayId);
    // Wipe all React-Query caches except the live room poll itself —
    // orders, services, menu, etc. all re-fetch under the new stay scope.
    qc.invalidateQueries({
      predicate: (q) => Array.isArray(q.queryKey) && q.queryKey[0] !== "room",
    });
  }, [stay?.id, syncCartOwner, qc]);

  // While the first lookup is in flight we keep the WaitingScreen
  // visible — better to show a clock than flash the welcome page and
  // then yank it away.
  if (isLoading || !isBooked) {
    return <WaitingScreen />;
  }

  return (
    <BrowserRouter>
      <Shell />
    </BrowserRouter>
  );
}

export default function App() {
  const linked = useSetupStore((s) => !!s.roomId && !!s.bearerToken);

  return (
    <QueryClientProvider client={qc}>
      <Toaster position="top-center" richColors closeButton />
      {linked ? <GuardedShell /> : <SetupScreen />}
    </QueryClientProvider>
  );
}
