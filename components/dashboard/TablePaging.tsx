"use client";

import { LinearProgress } from "@mui/material";

/**
 * Admin-panel paging for every table: skeletons only before the first rows arrive; later loads
 * (next page, filter, search, background refresh) keep the current rows dimmed under a thin bar.
 * Put the bar inside a `position: relative` wrapper and spread `pagingBodySx` on the TableBody.
 */
export function TableProgress({ show, label = "Loading page" }: { show: boolean; label?: string }) {
  return show ? (
    <LinearProgress
      aria-label={label}
      sx={{ position: "absolute", top: 0, left: 0, right: 0, height: 2, zIndex: 2, bgcolor: "transparent" }}
    />
  ) : null;
}

export const pagingBodySx = (refreshing: boolean) => ({
  opacity: refreshing ? 0.55 : 1,
  pointerEvents: refreshing ? ("none" as const) : undefined,
  transition: "opacity 120ms",
});
