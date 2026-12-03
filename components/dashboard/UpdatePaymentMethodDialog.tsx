"use client";

import { useState } from "react";
import { Elements, PaymentElement, useElements, useStripe } from "@stripe/react-stripe-js";
import { Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, Skeleton, Typography } from "@mui/material";
import { LockRounded } from "@mui/icons-material";
import { billingApi } from "@/lib/projects/api";
import { stripeAppearance, stripeFonts, stripePromise } from "@/lib/stripe";
import { useTranslation } from "@/components/i18n/LanguageProvider";

/**
 * Saves a new card in the app: Stripe's Payment Element collects it (it never reaches PixlPush), a SetupIntent
 * attaches it to the project's customer, and the backend makes it the default and retries an unpaid invoice.
 */
export default function UpdatePaymentMethodDialog({ projectId, clientSecret, onClose, onSaved }: {
  projectId: string;
  /** From billingApi.setupPaymentMethod; the dialog is open while it is set. */
  clientSecret: string | null;
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const { t } = useTranslation();

  return (
    <Dialog open={Boolean(clientSecret)} onClose={onClose} maxWidth="sm" fullWidth PaperProps={{ sx: { borderRadius: 2.5 } }}>
      <DialogTitle>{t("dashboard.billing.addCard")}</DialogTitle>
      {clientSecret && stripePromise ? (
        <Elements stripe={stripePromise} options={{ clientSecret, appearance: stripeAppearance, fonts: stripeFonts }}>
          <CardForm projectId={projectId} onClose={onClose} onSaved={onSaved} />
        </Elements>
      ) : (
        <DialogContent><Alert severity="warning">{t("dashboard.billing.paymentsNotAvailable")}</Alert></DialogContent>
      )}
    </Dialog>
  );
}

function CardForm({ projectId, onClose, onSaved }: { projectId: string; onClose: () => void; onSaved: (message: string) => void }) {
  const { t } = useTranslation();
  const stripe = useStripe();
  const elements = useElements();
  const [ready, setReady] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    if (!stripe || !elements || saving) return;
    setSaving(true);
    setError(null);
    try {
      // Stripe confirms the card (with 3D Secure if the bank asks) and attaches it to the customer.
      const { error: setupError, setupIntent } = await stripe.confirmSetup({ elements, confirmParams: { return_url: `${window.location.origin}/dashboard/billing` }, redirect: "if_required" });
      if (setupError) {
        setError(setupError.type === "card_error" || setupError.type === "validation_error" ? setupError.message ?? t("dashboard.billing.cardSaveError") : t("dashboard.billing.cardSaveRetry"));
        return;
      }
      const methodId = typeof setupIntent?.payment_method === "string" ? setupIntent.payment_method : setupIntent?.payment_method?.id;
      if (!methodId) { setError(t("dashboard.billing.cardSaveRetry")); return; }
      const result = await billingApi.savePaymentMethod(projectId, methodId);
      onSaved(result.retriedInvoice === "failed"
        ? t("dashboard.billing.cardSavedInvoiceFailed")
        : result.retriedInvoice === "paid" ? t("dashboard.billing.cardSavedInvoicePaid") : t("dashboard.billing.paymentMethodUpdated"));
    } catch (failure) {
      const code = (failure as { code?: string } | null)?.code;
      const errorKeys: Record<string, string> = {
        AUTH_REQUIRED: "sessionExpired", BILLING_NOT_CONFIGURED: "notConfigured", INVALID_PAYMENT_METHOD: "invalidPaymentMethod",
        INVALID_CARD_DETAILS: "invalidCardDetails", NETWORK_ERROR: "network", RATE_LIMITED: "rateLimited",
      };
      setError(t(`dashboard.billing.errors.${errorKeys[code ?? ""] ?? "cardSaveRetry"}`));
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <DialogContent>
        <Typography color="text.secondary" fontSize="var(--fs-12)" sx={{ mb: 2 }}>{t("dashboard.billing.addCardDescription")}</Typography>
        {!ready && <Skeleton variant="rounded" height={150} />}
        <PaymentElement options={{ layout: "tabs" }} onReady={() => setReady(true)} />
        {error && <Alert severity="error" sx={{ mt: 2, borderRadius: 1.5 }}>{error}</Alert>}
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2.5 }}>
        <Button onClick={onClose} disabled={saving} sx={{ textTransform: "none" }}>{t("dashboard.billing.cancel")}</Button>
        <Button variant="contained" startIcon={<LockRounded />} disabled={!stripe || !ready || saving} onClick={save} sx={{ textTransform: "none" }}>
          {saving ? t("dashboard.billing.saving") : t("dashboard.billing.saveCard")}
        </Button>
      </DialogActions>
    </>
  );
}
