import { InfoOutlined, PersonAddAltOutlined, PersonRemoveOutlined } from "@mui/icons-material";
import { Box, Button, Chip, Divider, Stack, Typography } from "@mui/material";
import type { ReactNode } from "react";
import SidePanel from "./SidePanel";
import type { LifecycleSegment } from "@/types/project";
import { hasExitEvent } from "@/lib/lifecycle-purposes";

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

const SOURCE_LABEL: Record<string, string> = { web: "Web SDK", mobile: "App SDK", webhook: "Webhook" };

/**
 * Groups saved rule events by where they come from, like the webhook mapping row: "mapped:<source>:<event>"
 * belongs to that source (shown without the prefix); any other name belongs to the rule's own source.
 */
export function eventsBySource(items: string[] | undefined, plainSource: string): { source: string; items: string[] }[] {
  const groups = new Map<string, string[]>();
  for (const item of items ?? []) {
    const m = /^mapped:(web|mobile|webhook):(.+)$/.exec(item);
    // Server rules read plain names from the webhook only; SDK events count only through their mapped:<source>: key.
    const source = m ? SOURCE_LABEL[m[1]] : plainSource;
    const name = m ? m[2] : item;
    const list = groups.get(source) ?? [];
    if (!list.includes(name)) list.push(name);
    groups.set(source, list);
  }
  return groups.size ? [...groups].map(([source, list]) => ({ source, items: list })) : [{ source: plainSource, items: [] }];
}

function EventRule({ side, title, detail, groups, recommended, empty, labels }: {
  side: "entry" | "exit";
  title: string;
  detail: string;
  groups: { source: string; items: string[] }[];
  recommended?: string;
  empty: string;
  labels: { source: string; event: string };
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
      {groups.map(({ source, items }) => (
        <Box key={source} sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "minmax(190px, 0.7fr) minmax(0, 1.3fr)" }, gap: 1.25 }}>
          <Box sx={{ minWidth: 0 }}>
            {caption(labels.source)}
            <ValueBox items={[]} empty="">
              <Typography fontSize="var(--fs-13)">{source}</Typography>
              {recommended && source === "Webhook" ? <RecommendedTag label={recommended} /> : null}
            </ValueBox>
          </Box>
          <Box sx={{ minWidth: 0 }}>
            {caption(labels.event)}
            <ValueBox items={items} empty={empty} />
          </Box>
        </Box>
      ))}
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
  // Exit event: Purchase, plus Paywall drop-off / Paused account (also when a webhook row is linked by name).
  const showExit = hasExitEvent(segment?.preset ?? segment?.name, purchase);
  // "Recommended" only where the webhook is the recommended source: Purchase rules.
  const recommended = purchase ? t("Recommended", "Empfohlen") : undefined;
  const labels = { source: t("Data source", "Datenquelle"), event: t("Event", "Ereignis") };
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
          <Chip size="small" label={segment?.enabled === false ? t("Disabled", "Deaktiviert") : t("Enabled", "Aktiviert")} />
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
            <EventRule side="entry" title={t("Entry event", "Eintrittsereignis")} detail={entryDetail} groups={eventsBySource(enter, source)} recommended={recommended} labels={labels} empty={none} />
            {showExit && (
              <EventRule
                side="exit"
                title={t("Exit event", "Austrittsereignis")}
                detail={exitDetail}
                groups={eventsBySource(rules.exit, source)}
                recommended={recommended}
                labels={labels}
                empty={purchase ? t("Any other subscription state", "Jeder andere Abo-Zustand") : none}
              />
            )}
          </Stack>
          <Stack direction="row" gap={1} alignItems="center" sx={{ mt: 2, px: 1.5, py: 1, borderRadius: 1.5, bgcolor: "#f6f1ff" }}>
            <InfoOutlined sx={{ fontSize: 18, color: "primary.main" }} />
            <Typography fontSize="var(--fs-12)">
              {showExit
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
