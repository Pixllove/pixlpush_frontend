// Apps send accountStatus as free text (up to 60 chars): "ACTIVE", "Paused", "suspended", "banned"...
// One place turns it into a label and a chip tone. Without one, PixlPush's own status is shown
// (from login, logout and deletion).
export type StatusTone = "active" | "paused" | "danger" | "neutral";

const CANONICAL: [RegExp, string, string, StatusTone][] = [
  [/^(active|enabled|ok|live|verified)$/, "Active", "Aktiv", "active"],
  [/^(paused|on hold|hold|suspended|frozen|snoozed)$/, "Paused", "Pausiert", "paused"],
  [/^(blocked|banned|disabled|locked|restricted|blacklisted)$/, "Blocked", "Blockiert", "danger"],
  [/^(deleted|removed|closed|deactivated|terminated|erased)$/, "Deleted", "Gelöscht", "danger"],
  [/^(logged out|signed out|logout)$/, "Logged out", "Abgemeldet", "neutral"],
  [/^(anonymous|guest)$/, "Anonymous", "Anonym", "neutral"],
  [/^(inactive|dormant|pending|unverified|invited)$/, "", "", "neutral"],
];

const titleCase = (s: string) => s.replace(/\b\w/g, (c) => c.toUpperCase());

export function accountStatusInfo(
  accountStatus: string | null | undefined,
  derivedStatus: string | null | undefined,
  german = false,
): { label: string; tone: StatusTone } {
  const raw = (accountStatus ?? "").trim() || (derivedStatus ?? "").trim() || "active";
  const key = raw.toLowerCase().replace(/[-_\s]+/g, " ");
  for (const [pattern, en, de, tone] of CANONICAL) {
    if (pattern.test(key)) return { label: (german ? de : en) || titleCase(key), tone };
  }
  return { label: titleCase(key), tone: "neutral" };
}
