"use client";

import { useEffect, useState } from "react";
import { Box, MenuItem, Stack, TextField, Typography } from "@mui/material";
import CodeBlock from "@/components/docs/CodeBlock";
import CodeTabs from "@/components/docs/CodeTabs";
import {
  APP_IDENTIFY,
  BACKEND_REALTIME,
  BACKEND_ROUTE,
  DB_ALSO,
  DB_INDEXES,
  DB_PROFILES,
  DB_QUERY,
  DB_SCHEMA,
  type Snippet,
} from "@/lib/webhook-snippets";

type Group = "backend" | "db" | "app";
type Choice = Record<Group, string>;

/** The docs code card's language badge. */
const LANGUAGE: Record<string, string> = {
  js: "JavaScript", ts: "TypeScript", python: "Python", php: "PHP", ruby: "Ruby", go: "Go", java: "Java",
  kotlin: "Kotlin", csharp: "C#", rust: "Rust", elixir: "Elixir", sql: "SQL", dart: "Dart", bash: "Shell", json: "JSON",
};
export const languageLabel = (lang?: string) => LANGUAGE[lang ?? ""] ?? "Text";

// Same sync as the docs' CodeTabs (event + storage per group), so the pickers and every snippet's tabs move together.
const TAB_EVENT = "pp-docs-tab";
const tabGroup = (group: Group) => `webhook-${group}`;
const LISTS: Record<Group, Snippet[]> = { backend: BACKEND_ROUTE, db: DB_QUERY, app: APP_IDENTIFY };
const DEFAULT: Choice = { backend: BACKEND_ROUTE[0].label, db: DB_QUERY[0].label, app: APP_IDENTIFY[0].label };

type Step = { title: string; text: string; code?: string; lang?: string; variants?: Snippet[]; group?: Group };

const STEPS: Step[] = [
  { title: "Know your data", text: "Open your real schema and write down the tables or collections for users, push tokens (devices) and purchases or subscriptions. Every snippet below uses these example names; use yours.", variants: DB_SCHEMA, group: "db" },
  { title: "Create a secret token", text: "PixlPush sends it on every request. Keep it in your server's secrets, never in app code, git or logs.", lang: "bash", code: "openssl rand -hex 32\n\n# .env\nPIXLPUSH_FEED_TOKEN=<the value above>" },
  { title: "Add the endpoint", text: "One public GET route. It checks the token in constant time, reads limit, since and cursor (bad values get a 400 that names the parameter), and returns one page as { data, next }. Errors are always JSON, never stack traces, SQL or tokens.", variants: BACKEND_ROUTE, group: "backend" },
  { title: "Add indexes", text: "So every page answers in about a second, even with millions of rows.", variants: DB_INDEXES, group: "db" },
  { title: "Query one page (fetchPage)", text: "Each row becomes one event: a stable id, event_name, user_id and the real time. One user_updated per user (so users without purchases come too), plus one event per purchase change. Ordered by (time, id) and read with the cursor, never OFFSET; limit + 1 tells you if there is a next page.", variants: DB_QUERY, group: "db" },
  { title: "Include journey audiences", text: "If the customer's app or connected messaging tool stores segments and journeys, include those content definitions in the feed. For each journey_updated, send journey.segments as the source segment names or stable keys/ids that the journey targets. Read the real audience relationship from this backend's schema or the provider API; do not guess values or use PixlPush segment ids. The active Webhook mapping connects source values to Lifecycle segments, and imported drafts can resolve when a segment or mapping arrives later. This works with any customer backend or provider." },
  { title: "Add the profile and devices (withProfiles)", text: "Load the page's users and push tokens in one query each, never one per event. Put the profile in user (email, name, language, country, timezone, user_type, account_status; push_consent only if the user really chose) and the tokens in devices next to user: [{ push_token, push_provider: \"fcm\" or \"apns\", platform, app_version }], at most 20. Never put a token inside user.", variants: DB_PROFILES, group: "db" },
  { title: "Test it", text: "A page, a wrong token (401), since, and the returned cursor. Pages must have no gaps or repeats, and ids must never change.", lang: "bash", code: "URL=https://api.yourapp.com/pixlpush/events\ncurl -H \"Authorization: Bearer $PIXLPUSH_FEED_TOKEN\" \"$URL?limit=1\"\ncurl -H \"Authorization: Bearer wrong\" \"$URL?limit=1\"            # 401\ncurl -H \"Authorization: Bearer $PIXLPUSH_FEED_TOKEN\" \"$URL?limit=50&since=2026-01-01T00:00:00Z\"\ncurl -H \"Authorization: Bearer $PIXLPUSH_FEED_TOKEN\" \"$URL?limit=50&cursor=<next from the last call>\"" },
  { title: "Connect it (step 3 on the Webhook page)", text: "Deploy on public HTTPS, then paste the URL and the token into Connect your data and click Connect. PixlPush imports your history once and continues where it stopped after a reconnect. For the \"x of N users\" progress bar, also support protocol=2 (see the full documentation or the AI prompt)." },
  { title: "Real-time webhook (step 2 on the Webhook page)", text: "For everything new: POST each purchase or subscription change from your server to the Push URL, with a Push key created on the Webhook page. Same event format and id as the feed, so PixlPush ignores repeats. Retry network errors, 429 and 5xx with the same id.", variants: BACKEND_REALTIME, group: "backend" },
  { title: "Use the same user id in the app (SDK)", text: "The feed's user_id, the real-time user_id and the id your app passes to the PixlPush SDK must be the same value. Then PixlPush keeps one user, never a duplicate.", variants: APP_IDENTIFY, group: "app" },
];

/** The reference shape for the AI prompt: one backend, one database, one app. */
export function referenceSteps(backend = "node", db = "postgres", app = "flutter") {
  const pick: Choice = { backend, db, app };
  return STEPS.map((step) => {
    const v = step.variants && step.group ? step.variants.find((x) => x.key === pick[step.group!]) ?? step.variants[0] : undefined;
    return { title: step.title, text: step.text, code: v?.code ?? step.code, lang: v?.lang ?? step.lang };
  });
}

/** Step-by-step feed setup with code for every backend and database; the pickers switch all snippets at once. */
export default function WebhookStackGuide() {
  const [choice, setChoice] = useState<Choice>(DEFAULT);
  useEffect(() => {
    const saved = (group: Group) => {
      try { return localStorage.getItem(`pp-docs-tab:${tabGroup(group)}`); } catch { return null; }
    };
    setChoice((c) => ({ backend: saved("backend") ?? c.backend, db: saved("db") ?? c.db, app: saved("app") ?? c.app }));
    const sync = (event: Event) => {
      const { group, value } = (event as CustomEvent<{ group: string; value: string }>).detail;
      const key = (Object.keys(LISTS) as Group[]).find((g) => tabGroup(g) === group);
      if (key) setChoice((c) => ({ ...c, [key]: value }));
    };
    window.addEventListener(TAB_EVENT, sync);
    return () => window.removeEventListener(TAB_EVENT, sync);
  }, []);
  const choose = (group: Group, label: string) => {
    try { localStorage.setItem(`pp-docs-tab:${tabGroup(group)}`, label); } catch { /* storage blocked */ }
    window.dispatchEvent(new CustomEvent(TAB_EVENT, { detail: { group: tabGroup(group), value: label } }));
  };
  const picker = (group: Group, label: string, helper?: string) => (
    <TextField select size="small" label={label} value={choice[group]} onChange={(e) => choose(group, e.target.value)}
      helperText={helper} sx={{ minWidth: { sm: 220 }, flex: { xs: 1, sm: "0 0 auto" } }}>
      {LISTS[group].map((item) => <MenuItem key={item.key} value={item.label}>{item.label}</MenuItem>)}
    </TextField>
  );
  const dbKey = DB_QUERY.find((d) => d.label === choice.db)?.key ?? "";

  return (
    <Stack gap={3}>
      <Box sx={{ p: 2, borderRadius: 2, border: "1px solid", borderColor: "divider", bgcolor: "background.paper" }}>
        <Typography fontWeight={700} sx={{ mb: 0.5 }}>Your stack</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
          Every snippet below switches to it. The tabs on each snippet do the same. Another language or ORM? The shape is identical: copy the closest one.
        </Typography>
        <Stack direction={{ xs: "column", sm: "row" }} gap={1.5}>
          {picker("backend", "Backend")}
          {picker("db", "Database", DB_ALSO[dbKey] ? `Also ${DB_ALSO[dbKey]}` : undefined)}
          {picker("app", "App SDK")}
        </Stack>
      </Box>

      {STEPS.map((step, i) => (
        <Stack key={step.title} direction="row" gap={1.75} sx={{ minWidth: 0 }}>
          <Box sx={{ flexShrink: 0, width: 30, height: 30, borderRadius: "50%", bgcolor: "primary.main", color: "#fff", display: "grid", placeItems: "center", fontWeight: 700, fontSize: "var(--fs-13)", mt: 0.25 }}>{i + 1}</Box>
          <Box sx={{ minWidth: 0, flex: 1 }}>
            <Typography fontWeight={700} fontSize="var(--fs-16)">{step.title}</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5, mb: step.code || step.variants ? 1.5 : 0, maxWidth: "75ch" }}>{step.text}</Typography>
            {step.variants && step.group ? (
              <CodeTabs
                label={step.group === "db" ? "Database" : step.group === "app" ? "App SDK" : "Backend"}
                group={tabGroup(step.group)}
                options={Object.fromEntries(step.variants.map((v) => [v.label, { code: v.code, language: languageLabel(v.lang) }]))}
              />
            ) : step.code ? (
              <CodeBlock code={step.code} language={languageLabel(step.lang)} />
            ) : null}
          </Box>
        </Stack>
      ))}
    </Stack>
  );
}
