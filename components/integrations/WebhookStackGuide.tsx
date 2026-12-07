"use client";

import { useEffect, useState } from "react";
import { Box, Button, MenuItem, Stack, Tab, Tabs, TextField, Typography } from "@mui/material";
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

const STORAGE_KEY = "pixlpush:webhook-stack";
const DEFAULT: Choice = { backend: "node", db: "postgres", app: "flutter" };

const mono = { fontFamily: "var(--pp-mono)", fontSize: "var(--fs-12)" } as const;

/** Dark code card. With several variants it shows a tab per stack; a tab switches every snippet of that kind on the page. */
export function CodeBlock({ code, lang, variants, group, choice, onChoose }: {
  code?: string;
  lang?: string;
  variants?: Snippet[];
  group?: Group;
  choice?: Choice;
  onChoose?: (group: Group, key: string) => void;
}) {
  const [copied, setCopied] = useState(false);
  const current = variants && group && choice ? variants.find((v) => v.key === choice[group]) ?? variants[0] : undefined;
  const text = current?.code ?? code ?? "";
  const copy = () => void navigator.clipboard.writeText(text).then(() => {
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  });
  return (
    <Box sx={{ borderRadius: 1.5, bgcolor: "#1e1b2e", color: "#ece8ff", overflow: "hidden", minWidth: 0 }}>
      <Stack direction="row" alignItems="center" sx={{ bgcolor: "rgba(255,255,255,0.06)", minHeight: 38, pl: variants ? 0 : 1.5 }}>
        {variants && group && onChoose ? (
          <Tabs
            value={current?.key}
            onChange={(_, key) => onChoose(group, key)}
            variant="scrollable"
            scrollButtons="auto"
            sx={{
              flex: 1, minWidth: 0, minHeight: 38,
              "& .MuiTab-root": { minHeight: 38, py: 0, px: 1.5, textTransform: "none", fontSize: "var(--fs-12)", color: "#a59fc7" },
              "& .MuiTab-root.Mui-selected": { color: "#fff" },
              "& .MuiTabs-indicator": { bgcolor: "#b794ff" },
              "& .MuiTabScrollButton-root": { color: "#d8ccff" },
            }}
          >
            {variants.map((v) => <Tab key={v.key} value={v.key} label={v.label} />)}
          </Tabs>
        ) : (
          <Typography sx={{ ...mono, color: "#a59fc7", flex: 1 }}>{lang ?? ""}</Typography>
        )}
        <Button size="small" onClick={copy} sx={{ color: "#d8ccff", minWidth: 64, flexShrink: 0 }}>
          {copied ? "Copied" : "Copy"}
        </Button>
      </Stack>
      <Box component="pre" sx={{ m: 0, p: 1.5, overflowX: "auto", ...mono, lineHeight: 1.6 }}>{text}</Box>
    </Box>
  );
}

type Step = { title: string; text: string; code?: string; lang?: string; variants?: Snippet[]; group?: Group };

const STEPS: Step[] = [
  { title: "Know your data", text: "Open your real schema and write down the tables or collections for users, push tokens (devices) and purchases or subscriptions. Every snippet below uses these example names; use yours.", variants: DB_SCHEMA, group: "db" },
  { title: "Create a secret token", text: "PixlPush sends it on every request. Keep it in your server's secrets, never in app code, git or logs.", lang: "bash", code: "openssl rand -hex 32\n\n# .env\nPIXLPUSH_FEED_TOKEN=<the value above>" },
  { title: "Add the endpoint", text: "One public GET route. It checks the token in constant time, reads limit, since and cursor (bad values get a 400 that names the parameter), and returns one page as { data, next }. Errors are always JSON, never stack traces, SQL or tokens.", variants: BACKEND_ROUTE, group: "backend" },
  { title: "Add indexes", text: "So every page answers in about a second, even with millions of rows.", variants: DB_INDEXES, group: "db" },
  { title: "Query one page (fetchPage)", text: "Each row becomes one event: a stable id, event_name, user_id and the real time. One user_updated per user (so users without purchases come too), plus one event per purchase change. Ordered by (time, id) and read with the cursor, never OFFSET; limit + 1 tells you if there is a next page.", variants: DB_QUERY, group: "db" },
  { title: "Add the profile and devices (withProfiles)", text: "Load the page's users and push tokens in one query each, never one per event. Put the profile in user (email, name, language, country, timezone, user_type, account_status; push_consent only if the user really chose) and the tokens in devices next to user: [{ push_token, push_provider: \"fcm\" or \"apns\", platform, app_version }], at most 20. Never put a token inside user.", variants: DB_PROFILES, group: "db" },
  { title: "Test it", text: "A page, a wrong token (401), since, and the returned cursor. Pages must have no gaps or repeats, and ids must never change.", lang: "bash", code: "URL=https://api.yourapp.com/pixlpush/events\ncurl -H \"Authorization: Bearer $PIXLPUSH_FEED_TOKEN\" \"$URL?limit=1\"\ncurl -H \"Authorization: Bearer wrong\" \"$URL?limit=1\"            # 401\ncurl -H \"Authorization: Bearer $PIXLPUSH_FEED_TOKEN\" \"$URL?limit=50&since=2026-01-01T00:00:00Z\"\ncurl -H \"Authorization: Bearer $PIXLPUSH_FEED_TOKEN\" \"$URL?limit=50&cursor=<next from the last call>\"" },
  { title: "Connect it (step 3 on the Webhook page)", text: "Deploy on public HTTPS, then paste the URL and the token into Connect your data and click Connect. PixlPush imports your history once and continues where it stopped after a reconnect. For the \"x of N users\" progress bar, also support protocol=2 (see the full documentation or the AI prompt)." },
  { title: "Real-time webhook (step 2 on the Webhook page)", text: "For everything new: POST each purchase or subscription change from your server to the Push URL, with a Push key created on the Webhook page. Same event format and id as the feed, so PixlPush ignores repeats. Retry network errors, 429 and 5xx with the same id.", variants: BACKEND_REALTIME, group: "backend" },
  { title: "Use the same user id in the app (SDK)", text: "The feed's user_id, the real-time user_id and the id your app passes to the PixlPush SDK must be the same value. Then PixlPush keeps one user, never a duplicate.", variants: APP_IDENTIFY, group: "app" },
];

/** The reference shape for the AI prompt and the email: one backend and one database. */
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
    try {
      const saved = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "null");
      if (saved) setChoice((c) => ({ ...c, ...saved }));
    } catch { /* first visit */ }
  }, []);
  const choose = (group: Group, key: string) => setChoice((c) => {
    const next = { ...c, [group]: key };
    try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); } catch { /* private mode */ }
    return next;
  });

  return (
    <Stack gap={2.5}>
      <Stack direction={{ xs: "column", sm: "row" }} gap={1.5} sx={{ p: 1.5, borderRadius: 2, bgcolor: "action.hover" }}>
        <TextField select size="small" label="Your backend" value={choice.backend} onChange={(e) => choose("backend", e.target.value)} sx={{ minWidth: 220 }}>
          {BACKEND_ROUTE.map((b) => <MenuItem key={b.key} value={b.key}>{b.label}</MenuItem>)}
        </TextField>
        <TextField select size="small" label="Your database" value={choice.db} onChange={(e) => choose("db", e.target.value)} sx={{ minWidth: 220 }}
          helperText={DB_ALSO[choice.db] ? `Also: ${DB_ALSO[choice.db]}` : undefined}>
          {DB_QUERY.map((d) => <MenuItem key={d.key} value={d.key}>{d.label}</MenuItem>)}
        </TextField>
        <TextField select size="small" label="Your app" value={choice.app} onChange={(e) => choose("app", e.target.value)} sx={{ minWidth: 180 }}>
          {APP_IDENTIFY.map((a) => <MenuItem key={a.key} value={a.key}>{a.label}</MenuItem>)}
        </TextField>
      </Stack>
      <Typography variant="body2" color="text.secondary" sx={{ mt: -1 }}>
        Pick your stack once, or use the tabs on any snippet: every snippet of that kind switches with it. Another language or ORM? The shape is the same: copy the closest one.
      </Typography>

      {STEPS.map((step, i) => (
        <Stack key={step.title} direction="row" gap={1.5} sx={{ minWidth: 0 }}>
          <Box sx={{ flexShrink: 0, width: 28, height: 28, borderRadius: "50%", bgcolor: "primary.main", color: "#fff", display: "grid", placeItems: "center", fontWeight: 700, fontSize: "var(--fs-13)" }}>{i + 1}</Box>
          <Box sx={{ minWidth: 0, flex: 1 }}>
            <Typography fontWeight={700}>{step.title}</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: step.code || step.variants ? 1 : 0 }}>{step.text}</Typography>
            {(step.code || step.variants) && (
              <CodeBlock code={step.code} lang={step.lang} variants={step.variants} group={step.group} choice={choice} onChoose={choose} />
            )}
          </Box>
        </Stack>
      ))}
    </Stack>
  );
}
