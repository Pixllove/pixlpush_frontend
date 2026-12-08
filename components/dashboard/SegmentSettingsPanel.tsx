import { Box, Button, Chip, Stack, Typography } from "@mui/material";
import SidePanel from "./SidePanel";
import type { LifecycleSegment } from "@/types/project";

type Rules = {
  source?: string;
  enter?: string[];
  exit?: string[];
  products?: string[];
  signals?: string[];
  userTypes?: string[];
  externalSegment?: string;
  operator?: string;
  conditions?: { event: string }[];
};

function Row({ label, items, empty }: { label: string; items?: string[]; empty: string }) {
  return (
    <Box>
      <Typography fontSize="var(--fs-12)" color="text.secondary" fontWeight={500} mb={0.6}>{label}</Typography>
      {items?.length ? (
        <Stack direction="row" flexWrap="wrap" gap={0.6}>
          {items.map((item) => <Chip key={item} size="small" label={item} sx={{ fontFamily: "monospace" }} />)}
        </Stack>
      ) : (
        <Typography fontSize="var(--fs-12)">{empty}</Typography>
      )}
    </Box>
  );
}

/** Read-only right-hand panel of what defines a lifecycle segment. */
export default function SegmentSettingsPanel({ segment, german, onClose }: { segment: LifecycleSegment | null; german: boolean; onClose: () => void }) {
  const rules = (segment?.rules ?? {}) as Rules;
  const t = (en: string, de: string) => (german ? de : en);
  const none = t("None", "Keine");
  const type = segment?.preset
    ? t("Predefined", "Vordefiniert")
    : rules.source === "server"
      ? t("From webhook", "Vom Webhook")
      : rules.source === "product"
        ? t("Subscription rules", "Abo-Regeln")
        : t("Custom (events)", "Eigene (Ereignisse)");

  return (
    <SidePanel
      open={!!segment}
      onClose={onClose}
      eyebrow={t("Segment settings", "Segment-Einstellungen")}
      title={segment?.name ?? ""}
      closeLabel={t("Close panel", "Panel schließen")}
      footer={<Button onClick={onClose}>{t("Close", "Schließen")}</Button>}
    >
        <Stack gap={2}>
          <Stack direction="row" gap={1} alignItems="center">
            <Chip size="small" label={type} />
            {segment?.status ? (
              <Chip size="small" color={segment.status === "active" ? "success" : "default"} label={segment.status === "active" ? t("Active", "Aktiv") : t("Inactive", "Inaktiv")} />
            ) : null}
          </Stack>
          {segment?.description ? <Typography fontSize="var(--fs-12)" color="text.secondary">{segment.description}</Typography> : null}

          {rules.source === "product" ? (
            <>
              {rules.externalSegment ? <Row label={t("Webhook segment", "Webhook-Segment")} items={[rules.externalSegment]} empty={none} /> : null}
              <Row label={t("Products", "Produkte")} items={rules.products} empty={none} />
              <Row label={t("Events or states that add users", "Ereignisse oder Zustände, die Nutzer aufnehmen")} items={rules.signals} empty={none} />
              <Row label={t("User types", "Nutzertypen")} items={rules.userTypes} empty={t("Any user type", "Jeder Nutzertyp")} />
              <Typography fontSize="var(--fs-12)" color="text.secondary">
                {t("Users leave as soon as their subscription state for these products is anything else, or their user type stops matching.", "Nutzer verlassen das Segment, sobald ihr Abo-Zustand für diese Produkte ein anderer ist oder der Nutzertyp nicht mehr passt.")}
              </Typography>
            </>
          ) : rules.enter ? (
            <>
              <Row label={t("Events that add users", "Ereignisse, die Nutzer aufnehmen")} items={rules.enter} empty={none} />
              <Row label={t("Events that remove users", "Ereignisse, die Nutzer entfernen")} items={rules.exit} empty={none} />
              <Typography fontSize="var(--fs-12)" color="text.secondary">
                {t("The most recent of these events decides.", "Das jeweils neueste dieser Ereignisse entscheidet.")}
              </Typography>
            </>
          ) : (
            <Row
              label={rules.operator === "AND" ? t("User performed all of", "Nutzer hat alle ausgeführt") : t("User performed any of", "Nutzer hat eines ausgeführt")}
              items={rules.conditions?.map((c) => c.event)}
              empty={none}
            />
          )}
        </Stack>
    </SidePanel>
  );
}
