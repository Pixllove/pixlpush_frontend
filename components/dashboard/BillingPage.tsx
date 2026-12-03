"use client";

import DashboardFrame from "./DashboardFrame";
import { BillingSection } from "./BillingSection";
import { useTranslation } from "@/components/i18n/LanguageProvider";

export default function BillingPage() {
  const { t } = useTranslation();

  return (
    <DashboardFrame
      requiresProject
      active="Billing & Usage"
      title={t("dashboard.billing.title")}
      description={t("dashboard.billing.description")}
    >
      <BillingSection />
    </DashboardFrame>
  );
}
