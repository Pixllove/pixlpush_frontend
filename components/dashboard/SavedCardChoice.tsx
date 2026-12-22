"use client";

import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { CreditCardRounded } from "@mui/icons-material";
import { FormControlLabel, Radio, RadioGroup, Stack, Typography } from "@mui/material";
import { billingApi } from "@/lib/projects/api";
import type { BillingContact, SavedCard } from "@/types/project";

type AddressForm = { name: string; country: string; line1: string; line2: string; city: string; state: string; postalCode: string };

/**
 * The project's card on file and billing address, so a checkout can offer "Pay with Visa •••• 4242"
 * and start with the address filled in, as larger SaaS checkouts do. Errors simply mean "no saved card".
 */
export function useSavedBilling(projectId: string | undefined, setForm: (update: (current: AddressForm) => AddressForm) => void) {
  const subscription = useQuery({ queryKey: ["projects", "billing", projectId, "subscription"], queryFn: () => billingApi.subscription(projectId!), enabled: Boolean(projectId), retry: false });
  const hasAccount = Boolean(subscription.data?.subscription?.hasBillingAccount);
  const cards = useQuery({ queryKey: ["projects", "billing", projectId, "payment-methods"], queryFn: () => billingApi.paymentMethods(projectId!), enabled: Boolean(projectId) && hasAccount, retry: false });
  const card: SavedCard | null = cards.data?.find((item) => item.isDefault) ?? cards.data?.[0] ?? null;
  const [useSaved, setUseSaved] = useState(false);
  useEffect(() => { setUseSaved(Boolean(card)); }, [card?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const contact: BillingContact | null | undefined = subscription.data?.billingContact;
  useEffect(() => {
    if (!contact?.addressLine1 || !contact.country) return;
    // Only fills an untouched form: what the user already typed wins.
    setForm((current) => current.name || current.line1 ? current : {
      name: contact.company || contact.name || "", country: contact.country ?? "", line1: contact.addressLine1 ?? "", line2: contact.addressLine2 ?? "",
      city: contact.city ?? "", state: contact.state ?? "", postalCode: contact.postalCode ?? "",
    });
  }, [contact]); // eslint-disable-line react-hooks/exhaustive-deps

  return { card: useSaved ? card : null, savedCard: card, useSaved: Boolean(card) && useSaved, setUseSaved, loading: subscription.isLoading || (hasAccount && cards.isLoading) };
}

const brandName = (brand: string | null) => brand ? brand.charAt(0).toUpperCase() + brand.slice(1) : "Card";

/** Saved card or a new one. The new-card form stays below, shown only when chosen. */
export function SavedCardChoice({ card, useSaved, onChange }: { card: SavedCard; useSaved: boolean; onChange: (useSaved: boolean) => void }) {
  return (
    <RadioGroup value={useSaved ? "saved" : "new"} onChange={(event) => onChange(event.target.value === "saved")} sx={{ gap: 1, mb: useSaved ? 0 : 2 }}>
      <FormControlLabel value="saved" control={<Radio size="small" />} sx={{ m: 0, px: 1.5, py: 1, border: "1px solid", borderColor: useSaved ? "#5517B8" : "#ebe5f0", borderRadius: 1.5 }} label={
        <Stack direction="row" gap={1.25} alignItems="center">
          <CreditCardRounded sx={{ fontSize: 20, color: "#5517B8" }} />
          <Typography fontSize="var(--fs-14)" fontWeight={600}>{brandName(card.brand)} •••• {card.last4}</Typography>
          {card.expMonth && card.expYear && <Typography fontSize="var(--fs-12)" color="text.secondary">Expires {String(card.expMonth).padStart(2, "0")}/{String(card.expYear).slice(-2)}</Typography>}
        </Stack>
      } />
      <FormControlLabel value="new" control={<Radio size="small" />} sx={{ m: 0, px: 1.5, py: 1, border: "1px solid", borderColor: useSaved ? "#ebe5f0" : "#5517B8", borderRadius: 1.5 }} label={<Typography fontSize="var(--fs-14)" fontWeight={600}>Use a different card</Typography>} />
    </RadioGroup>
  );
}
