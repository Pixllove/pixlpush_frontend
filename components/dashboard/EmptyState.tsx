"use client";

import type { ReactElement } from "react";
import {
  ErrorOutlineRounded,
  InboxOutlined,
  SearchOffRounded,
} from "@mui/icons-material";
import { Box, Button, Typography } from "@mui/material";
import { useTranslation } from "@/components/i18n/LanguageProvider";

export type EmptyStateProps = {
  icon?: ReactElement;
  title: string;
  description?: string;
  action?: { label: string; onClick?: () => void; href?: string };
  /** `compact` sits inside a table, tab or card; `default` fills a page area. */
  size?: "default" | "compact";
  tone?: "neutral" | "error";
};

/** The one empty state (DESIGN.md): an icon tile, a title, one sentence and at most one action. */
export default function EmptyState({
  icon,
  title,
  description,
  action,
  size = "default",
  tone = "neutral",
}: EmptyStateProps) {
  const { language } = useTranslation();
  const german = language === "de";
  const translate = (value?: string) => {
    if (!value || !german) return value;
    const exact: Record<string, string> = {
      "Could not load users": "Nutzer konnten nicht geladen werden",
      "Could not load lifecycle segments":
        "Lifecycle-Segmente konnten nicht geladen werden",
      "Could not load audience groups":
        "Zielgruppen konnten nicht geladen werden",
      "No users yet": "Noch keine Nutzer",
      "No segments yet": "Noch keine Segmente",
      "No audience groups yet": "Noch keine Zielgruppen",
      "No groups yet": "Noch keine Zielgruppen",
      "No emails yet": "Noch keine E-Mails",
      "No journeys yet": "Noch keine Journeys",
      "Nothing to show yet": "Noch nichts anzuzeigen",
      "Check the spelling or try a different search.":
        "Prüfe die Schreibweise oder versuche eine andere Suche.",
      "Try again": "Erneut versuchen",
      "Clear search": "Suche löschen",
      "Users appear here once they enter this segment.":
        "Nutzer werden hier angezeigt, sobald sie diesem Segment beitreten.",
    };
    if (exact[value]) return exact[value];
    const match = value.match(
      /^No (users|segments|audience groups|groups|emails|journeys) match “(.+)”$/,
    );
    if (match) {
      const noun = (
        {
          users: "Nutzer",
          segments: "Segmente",
          "audience groups": "Zielgruppen",
          groups: "Zielgruppen",
          emails: "E-Mails",
          journeys: "Journeys",
        } as Record<string, string>
      )[match[1]];
      return `Keine ${noun} entsprechen „${match[2]}“`;
    }
    return value;
  };
  const translatedAction = action
    ? { ...action, label: translate(action.label) ?? action.label }
    : action;
  const compact = size === "compact";
  return (
    <Box
      role="status"
      className={`pp-empty${compact ? " is-compact" : ""}${tone === "error" ? " is-error" : ""}`}
    >
      <span className="pp-empty-tile" aria-hidden>
        {icon ??
          (tone === "error" ? <ErrorOutlineRounded /> : <InboxOutlined />)}
      </span>
      <Typography component="p" className="pp-empty-title">
        {translate(title)}
      </Typography>
      {description && (
        <Typography
          variant="body2"
          color="text.secondary"
          className="pp-empty-text"
        >
          {translate(description)}
        </Typography>
      )}
      {/* A list already has its primary action in the page header, so the compact action is secondary. */}
      {translatedAction && (
        <Button
          variant={compact ? "outlined" : "contained"}
          size={compact ? "small" : "medium"}
          href={translatedAction.href}
          onClick={translatedAction.onClick}
          sx={{ mt: 1 }}
        >
          {translatedAction.label}
        </Button>
      )}
    </Box>
  );
}

/**
 * The three reasons a list is empty, told apart in one place: it could not load, nothing matches the
 * search or filter, or nothing has been created yet. `create` is only offered in the last case.
 */
export function listEmpty({
  icon,
  noun,
  description,
  search,
  onClear,
  error,
  onRetry,
  create,
}: {
  icon?: ReactElement;
  noun: string;
  description?: string;
  search?: string;
  onClear?: () => void;
  error?: string | false | null;
  onRetry?: () => void;
  create?: EmptyStateProps["action"];
}): EmptyStateProps {
  if (error)
    return {
      tone: "error",
      title: error,
      action: onRetry && { label: "Try again", onClick: onRetry },
    };
  if (search?.trim())
    return {
      icon: <SearchOffRounded />,
      title: `No ${noun} match “${search.trim()}”`,
      description: "Check the spelling or try a different search.",
      action: onClear && { label: "Clear search", onClick: onClear },
    };
  return { icon, title: `No ${noun} yet`, description, action: create };
}
