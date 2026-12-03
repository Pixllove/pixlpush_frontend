"use client";

import { useState } from "react";
import Link from "next/link";
import {
  AddRounded,
  ArrowForwardRounded,
  SearchRounded,
  WebhookRounded,
} from "@mui/icons-material";
import {
  Box,
  Button,
  Card,
  Chip,
  Grid,
  InputAdornment,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import SettingsStatus from "@/components/dashboard/SettingsStatus";
import { useTranslation } from "@/components/i18n/LanguageProvider";
import { useActiveProject } from "@/hooks/projects/use-active-project";
import { useIntegrations } from "@/hooks/projects/use-project-settings";
import {
  INTEGRATIONS,
  integrationStatus,
  type Integration,
  type IntegrationStatus,
} from "./registry";

/** The whole card is one link (like OneSignal or MailerLite): hover, focus and click anywhere. */
function HubCard({
  href,
  name,
  category,
  summary,
  logo,
  status,
  manageLabel,
  connectLabel,
  notConnectedLabel,
}: {
  href: string;
  name: string;
  category: string;
  summary: string;
  logo: React.ReactNode;
  status: IntegrationStatus;
  manageLabel: string;
  connectLabel: string;
  notConnectedLabel: string;
}) {
  return (
    <Card
      component={Link}
      href={href}
      aria-label={`${status ? manageLabel : connectLabel} ${name}`}
      className="integration-card"
      sx={{
        display: "flex",
        flexDirection: "column",
        gap: 1.5,
        height: "100%",
        color: "inherit",
        textDecoration: "none",
        cursor: "pointer",
        transition:
          "border-color .15s ease, box-shadow .15s ease, transform .15s ease",
        "&:hover": {
          borderColor: "primary.main",
          boxShadow: "0 6px 20px rgba(85, 23, 184, 0.10)",
          transform: "translateY(-2px)",
        },
        "&:hover .hub-card-cta": { gap: 1 },
        "&:focus-visible": {
          outline: "2px solid",
          outlineColor: "primary.main",
          outlineOffset: 2,
        },
        "@media (prefers-reduced-motion: reduce)": {
          transition: "none",
          "&:hover": { transform: "none" },
        },
      }}
    >
      <Stack
        direction="row"
        alignItems="flex-start"
        justifyContent="space-between"
        gap={1}
      >
        {logo}
        {status ? (
          <SettingsStatus tone={status.tone}>{status.label}</SettingsStatus>
        ) : (
          <Chip size="small" variant="outlined" label={notConnectedLabel} />
        )}
      </Stack>
      <Box sx={{ flex: 1 }}>
        <Stack direction="row" alignItems="center" gap={1}>
          <Typography fontWeight={700} fontSize="var(--fs-14)">
            {name}
          </Typography>
          <Chip size="small" label={category} className="neutral-chip" />
        </Stack>
        <Typography
          color="text.secondary"
          fontSize="var(--fs-12)"
          sx={{ mt: 0.75 }}
        >
          {summary}
        </Typography>
      </Box>
      {/* Visual call to action only: the card itself is the link. */}
      <Button
        component="span"
        tabIndex={-1}
        className="hub-card-cta"
        variant={status ? "outlined" : "contained"}
        endIcon={<ArrowForwardRounded />}
        sx={{ alignSelf: "flex-start", pointerEvents: "none" }}
      >
        {status ? manageLabel : connectLabel}
      </Button>
    </Card>
  );
}

function IntegrationCard({
  integration,
  status,
  name,
  category,
  summary,
  manageLabel,
  connectLabel,
  notConnectedLabel,
}: {
  integration: Integration;
  status: IntegrationStatus;
  name: string;
  category: string;
  summary: string;
  manageLabel: string;
  connectLabel: string;
  notConnectedLabel: string;
}) {
  const { href, Logo } = integration;
  return (
    <HubCard
      href={href}
      name={name}
      category={category}
      summary={summary}
      logo={<Logo />}
      status={status}
      manageLabel={manageLabel}
      connectLabel={connectLabel}
      notConnectedLabel={notConnectedLabel}
    />
  );
}

function WebhookCard({
  status,
  summary,
  category,
  manageLabel,
  connectLabel,
  notConnectedLabel,
}: {
  status: IntegrationStatus;
  summary: string;
  category: string;
  manageLabel: string;
  connectLabel: string;
  notConnectedLabel: string;
}) {
  return (
    <HubCard
      href="/dashboard/integrations/webhook"
      name="Webhook"
      category={category}
      summary={summary}
      logo={
        <Box className="integration-icon">
          <WebhookRounded />
        </Box>
      }
      status={status}
      manageLabel={manageLabel}
      connectLabel={connectLabel}
      notConnectedLabel={notConnectedLabel}
    />
  );
}

/** Integration directory, grouped by category like OneSignal's and MailerLite's. */
export default function IntegrationsHub() {
  const { t } = useTranslation();
  const [search, setSearch] = useState("");
  // Every integration's status in one request.
  const { active } = useActiveProject();
  const settings = useIntegrations(active?.id).data;
  const manageLabel = t('dashboard.integrations.manage');
  const connectLabel = t('dashboard.integrations.connect');
  const notConnectedLabel = t('dashboard.integrations.notConnected');
  const statusOf = (id: string) => {
    const status = integrationStatus(settings?.find((s) => s.provider === id));
    if (!status) return null;
    const statusKey = status.label === 'Needs attention'
      ? 'needsAttention'
      : status.label.toLowerCase();
    return { ...status, label: t(`dashboard.integrations.${statusKey}`) };
  };
  const localized = INTEGRATIONS.map((integration) => ({
    integration,
    name: t(`dashboard.integrations.items.${integration.id}.name`),
    category: t(`dashboard.integrations.items.${integration.id}.category`),
    summary: t(`dashboard.integrations.items.${integration.id}.summary`),
  }));
  const webhookSummary = t('dashboard.integrations.items.webhook.summary');
  const q = search.trim().toLowerCase();
  const shown = localized.filter(({ integration, name, category, summary }) =>
    !q || `${name} ${category} ${summary} ${integration.name} ${integration.category} ${integration.summary}`.toLowerCase().includes(q),
  );
  const categories = [...new Set(shown.map((item) => item.category))];
  const showWebhook =
    !q ||
    `webhook server sync api ${webhookSummary} ${t('dashboard.integrations.items.webhook.name')} ${t('dashboard.integrations.items.webhook.category')}`.toLowerCase().includes(q);

  return (
    <Stack gap={3}>
      <TextField
        size="small"
        placeholder={t('dashboard.integrations.searchPlaceholder')}
        aria-label={t('dashboard.integrations.searchPlaceholder')}
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        sx={{ maxWidth: 360 }}
        InputProps={{
          startAdornment: (
            <InputAdornment position="start">
              <SearchRounded fontSize="small" />
            </InputAdornment>
          ),
        }}
      />
      {categories.map((category) => (
        <Box key={category}>
          <Typography
            fontWeight={700}
            fontSize="var(--fs-13)"
            color="text.secondary"
            sx={{
              mb: 1.5,
              textTransform: "uppercase",
              letterSpacing: "0.04em",
            }}
          >
            {category}
          </Typography>
          <Grid container spacing={2}>
            {shown
              .filter((item) => item.category === category)
              .map(({ integration, name, category: localizedCategory, summary }) => (
                <Grid item xs={12} sm={6} lg={4} key={integration.id}>
                  <IntegrationCard
                    integration={integration}
                    name={name}
                    category={localizedCategory}
                    summary={summary}
                    status={statusOf(integration.id)}
                    manageLabel={manageLabel}
                    connectLabel={connectLabel}
                    notConnectedLabel={notConnectedLabel}
                  />
                </Grid>
              ))}
          </Grid>
        </Box>
      ))}
      {showWebhook && (
        <Box>
          <Typography
            fontWeight={700}
            fontSize="var(--fs-13)"
            color="text.secondary"
            sx={{
              mb: 1.5,
              textTransform: "uppercase",
              letterSpacing: "0.04em",
            }}
          >
            {t('dashboard.integrations.server')}
          </Typography>
          <Grid container spacing={2}>
            <Grid item xs={12} sm={6} lg={4}>
              <WebhookCard
                status={statusOf("webhook")}
                summary={webhookSummary}
                category={t('dashboard.integrations.items.webhook.category')}
                manageLabel={manageLabel}
                connectLabel={connectLabel}
                notConnectedLabel={notConnectedLabel}
              />
            </Grid>
          </Grid>
        </Box>
      )}
      {!shown.length && !showWebhook && (
        <Typography color="text.secondary" fontSize="var(--fs-13)">
          {t('dashboard.integrations.noMatches', { search })}
        </Typography>
      )}
      <Card className="saas-card" sx={{ borderStyle: "dashed" }}>
        <Stack
          direction={{ xs: "column", sm: "row" }}
          alignItems={{ sm: "center" }}
          gap={2}
        >
          <Box className="integration-icon">
            <AddRounded />
          </Box>
          <Box sx={{ flex: 1 }}>
            <Typography fontWeight={700} fontSize="var(--fs-14)">
              {t('dashboard.integrations.requestTitle')}
            </Typography>
            <Typography color="text.secondary" fontSize="var(--fs-12)">
              {t('dashboard.integrations.requestDescription')}
            </Typography>
          </Box>
          <Button component={Link} href="/dashboard/roadmap" variant="outlined">
            {t('dashboard.integrations.requestButton')}
          </Button>
        </Stack>
      </Card>
    </Stack>
  );
}
