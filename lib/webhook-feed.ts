/**
 * Webhook feed page settings shown in the docs, the AI prompt and the setup guide.
 * Change them here and every page follows. Keep equal to FEED_PAGE_SIZE / FEED_MAX_MB /
 * FEED_TIMEOUT_MS in the backend (src/modules/integrations/providers/webhook.ts).
 * Production: 2500 / 5 / 15. Every worker environment caps one source request at 2500 events;
 * Supabase Edge uses 50 because its CPU window is much tighter.
 */
/** Events PixlPush reads ahead of applying (one import cycle), in several requests. */
export const FEED_PAGE_SIZE = 2500;
/** Conservative docs/example request size. Runtime caps are 50 on Edge and 2500 on Node. */
export const FEED_FETCH_SIZE = 50;
export const FEED_MAX_MB = 5;
export const FEED_TIMEOUT_SECONDS = 15;

/** "2,500" — for prose. FEED_PAGE_SIZE is the raw value for URLs and code. */
export const FEED_PAGE = FEED_PAGE_SIZE.toLocaleString("en-US");
export const FEED_FETCH = FEED_FETCH_SIZE.toLocaleString("en-US");
