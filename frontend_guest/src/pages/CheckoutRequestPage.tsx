import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { CheckCircle2, LogOut } from "lucide-react";
import { TopBar } from "@/components/TopBar";

export function CheckoutRequestPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [submitted, setSubmitted] = useState(false);

  if (submitted) {
    window.setTimeout(() => navigate("/"), 30_000);
    return (
      <div className="min-h-full flex flex-col">
        <TopBar />
        <div className="flex-1 flex flex-col items-center justify-center px-8 pb-32 text-center">
          <CheckCircle2 className="h-20 w-20 text-success mb-6" />
          <h1 className="h-display text-3xl font-semibold mb-3 text-white">
            {t("checkoutRequest.submitted")}
          </h1>
        </div>
      </div>
    );
  }

  // Stub: backend /api/services/checkout-request endpoint not yet wired.
  // For now we display the UI and mark "submitted" locally; reception is not
  // actually notified.
  return (
    <div className="min-h-full pb-32">
      <TopBar />
      <main className="px-6 pt-4 max-w-2xl mx-auto">
        <h1 className="h-display text-3xl font-semibold mb-2 text-white">
          {t("checkoutRequest.title")}
        </h1>
        <p className="text-secondary-500 mb-6">
          {t("checkoutRequest.explain")}
        </p>

        <button
          onClick={() => setSubmitted(true)}
          className="w-full bg-primary hover:bg-primary-600 text-white text-lg font-semibold py-5 rounded-2xl shadow-warm flex items-center justify-center gap-2"
        >
          <LogOut className="h-5 w-5" />
          {t("checkoutRequest.request")}
        </button>
      </main>
    </div>
  );
}
