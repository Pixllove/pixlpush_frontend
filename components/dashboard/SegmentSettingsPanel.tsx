import { InfoOutlined, PersonAddAltOutlined, PersonRemoveOutlined } from "@mui/icons-material";
import { Box, Button, Chip, Divider, Stack, Typography } from "@mui/material";
import type { ReactNode } from "react";
import SidePanel from "./SidePanel";
import type { LifecycleSegment } from "@/types/project";

type Rules = {
  source?: string;
  platform?: string;
  enter?: string[];
  exit?: string[];
  products?: string[];
  signals?: string[];
  userTypes?: string[];
  externalSegment?: string;
  operator?: string;
  conditions?: { event: string }[];
};

const chipSx = { fontFamily: "var(--pp-mono)", bgcolor: "var(--pp-primary-soft, rgba(91, 33, 182, 0.08))" } as const;

/** Read-only stand-in for a form field: chips (or a muted line) in a bordered box. */
function ValueBox({ items, empty, children }: { items?: string[]; empty: string; children?: ReactNode }) {
  return (
    <Box sx={{ minHeight: 38, px: 1, py: 0.75, border: "1px solid", borderColor: "divider", borderRadius: 1.5, display: "flex", alignItems: "center", flexWrap: "wrap", gap: 0.6, minWidth: 0 }}>
      {children ?? (items?.length
        ? items.map((item) => <Chip key={item} size="small" label={item} sx={{ ...chipSx, maxWidth: "100%", height: "auto", minHeight: 24, "& .MuiChip-label": { whiteSpace: "normal", overflowWrap: "anywhere", py: 0.25 } }} />)
        : <Typography fontSize="var(--fs-12)" color="text.secondary">{empty}</Typography>)}
    </Box>
  );
}

const caption = (text: string) => <Typography fontSize="var(--fs-12)" fontWeight={600} mb={0.5}>{text}</Typography>;

function RecommendedTag({ label }: { label: string }) {
  return <Chip size="small" label={label} sx={{ height: 18, fontSize: 10, fontWeight: 500, bgcolor: "rgba(124, 58, 237, 0.12)", color: "primary.main", "& .MuiChip-label": { px: 0.75 } }} />;
}

function EventRule({ side, title, detail, source, recommended, items, empty }: {
  side: "entry" | "exit";
  title: string;
  detail: string;
  source: string;
  recommended?: string;
  items?: string[];
  empty: string;
}) {
  const Icon = side === "entry" ? PersonAddAltOutlined : PersonRemoveOutlined;
  return (
    <Stack gap={1.25}>
      <Stack direction="row" gap={1.25} alignItems="center">
        <Box sx={{ width: 40, height: 40, flexShrink: 0, borderRadius: 1.5, display: "grid", placeItems: "center", bgcolor: "#ece3fb", color: "primary.main" }}><Icon fontSize="small" /></Box>
        <Box sx={{ minWidth: 0 }}>
          <Typography fontWeight={600} fontSize="var(--fs-13)">{title}</Typography>
          <Typography fontSize="var(--fs-12)" color="text.secondary">{detail}</Typography>
        </Box>
      </Stack>
      <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "minmax(190px, 0.7fr) minmax(0, 1.3fr)" }, gap: 1.25 }}>
        <Box sx={{ minWidth: 0 }}>
          {caption("Data source")}
          <ValueBox items={[]} empty="">
            <Typography fontSize="var(--fs-13)">{source}</Typography>
            {recommended ? <RecommendedTag label={recommended} /> : null}
          </ValueBox>
        </Box>
        <Box sx={{ minWidth: 0 }}>
          {caption("Event")}
          <ValueBox items={items} empty={empty} />
        </Box>
      </Box>
    </Stack>
  );
}

/** Read-only right-hand panel of what defines a lifecycle segment. */
export default function SegmentSettingsPanel({ segment, german, onClose }: { segment: LifecycleSegment | null; german: boolean; onClose: () => void }) {
  const rules = (segment?.rules ?? {}) as Rules;
  const t = (en: string, de: string) => (german ? de : en);
  const none = t("None", "Keine");
  const origin = segment?.preset
    ? t("Default", "Standard")
    : rules.source === "server"
      ? t("From webhook", "Vom Webhook")
      : rules.source === "product"
        ? t("Subscription rules", "Abo-Regeln")
        : t("Custom (events)", "Eigene (Ereignisse)");
  // Purchase: rules on subscription data (products); everything else is an entry/exit event rule.
  const purchase = segment?.segmentType ? segment.segmentType === "purchase" : rules.source === "product" || Boolean(rules.products?.length);
  const source =
    rules.source === "server" || rules.source === "product"
      ? "Webhook"
      : rules.source === "sdk"
        ? rules.platform === "web" ? "Web SDK" : "App SDK"
        : rules.source === "preset"
          ? t("Webhook or SDK", "Webhook oder SDK")
          : "SDK";
  const recommended = source === "Webhook" ? t("Recommended", "Empfohlen") : undefined;
  const enter = purchase ? rules.signals ?? rules.enter : rules.enter ?? rules.conditions?.map((c) => c.event);
  const entryDetail = t("Events that add users to the segment.", "Ereignisse, die Nutzer zum Segment hinzufügen.");
  const exitDetail = t("Events that remove users from the segment.", "Ereignisse, die Nutzer aus dem Segment entfernen.");

  return (
    <SidePanel
      open={!!segment}
      onClose={onClose}
      eyebrow={t("Segment settings", "Segment-Einstellungen")}
      title={segment?.name ?? ""}
      closeLabel={t("Close panel", "Panel schließen")}
      width={{ xs: "100%", sm: 600, md: 720 }}
      footer={<Button onClick={onClose}>{t("Close", "Schließen")}</Button>}
    >
      <Stack gap={2.25}>
        <Stack direction="row" gap={1} alignItems="center" flexWrap="wrap">
          <Chip size="small" label={origin} />
          {segment?.status ? (
            <Chip size="small" color={segment.status === "active" ? "success" : "default"} label={segment.status === "active" ? t("Active", "Aktiv") : t("Inactive", "Inaktiv")} />
          ) : null}
        </Stack>
        {segment?.description ? <Typography fontSize="var(--fs-12)" color="text.secondary">{segment.description}</Typography> : null}

        <Box>
          {caption(t("Segment type", "Segmenttyp"))}
          <ValueBox items={[]} empty="">
            <Typography fontSize="var(--fs-13)">{purchase ? t("Purchase", "Kauf") : t("Other", "Sonstige")}</Typography>
          </ValueBox>
        </Box>

        <Box sx={{ p: 2, border: "1px solid", borderColor: "divider", borderRadius: 3 }}>
          <Typography fontWeight={600} mb={1.75}>{t("Membership rules", "Mitgliedschaftsregeln")}</Typography>
          <Stack gap={2} divider={<Divider flexItem />}>
            {purchase && (
              <Box>
                {caption(t("Product", "Produkt"))}
                <ValueBox items={rules.products} empty={none} />
              </Box>
            )}
            <EventRule side="entry" title={t("Entry event", "Eintrittsereignis")} detail={entryDetail} source={source} recommended={recommended} items={enter} empty={none} />
            {/* Exit event shown for Purchase segments only, like the webhook mapping. */}
            {purchase && (
              <EventRule
                side="exit"
                title={t("Exit event", "Austrittsereignis")}
                detail={exitDetail}
                source={source}
                recommended={recommended}
                items={rules.exit}
                empty={purchase ? t("Any other subscription state", "Jeder andere Abo-Zustand") : none}
              />
            )}
            {purchase && (
              <Box>
                {caption(`${t("User type", "Nutzertyp")} ${t("(optional)", "(optional)")}`)}
                <ValueBox items={rules.userTypes} empty={t("Any user type", "Jeder Nutzertyp")} />
              </Box>
            )}
          </Stack>
          <Stack direction="row" gap={1} alignItems="center" sx={{ mt: 2, px: 1.5, py: 1, borderRadius: 1.5, bgcolor: "#f6f1ff" }}>
            <InfoOutlined sx={{ fontSize: 18, color: "primary.main" }} />
            <Typography fontSize="var(--fs-12)">
              {purchase
                ? t("Entry events add users to the segment, and exit events remove users from it. The most recent of these events decides.", "Eintrittsereignisse fügen Nutzer hinzu, Austrittsereignisse entfernen sie. Das jeweils neueste Ereignis entscheidet.")
                : t("Entry events add users to the segment.", "Eintrittsereignisse fügen Nutzer zum Segment hinzu.")}
            </Typography>
          </Stack>
        </Box>
        {rules.externalSegment ? (
          <Typography fontSize="var(--fs-12)" color="text.secondary">
            {t("Webhook segment", "Webhook-Segment")}: <Box component="span" sx={{ fontFamily: "var(--pp-mono)" }}>{rules.externalSegment}</Box>
          </Typography>
        ) : null}
      </Stack>
    </SidePanel>
  );
}
