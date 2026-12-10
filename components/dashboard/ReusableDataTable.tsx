'use client';

import { MoreHorizRounded } from '@mui/icons-material';
import { Box, Button, MenuItem, Select, Skeleton, Stack, Table, TableBody, TableCell, TableHead, TableRow, Typography } from '@mui/material';
import { ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react';
import EmptyState, { type EmptyStateProps } from './EmptyState';
import { TableProgress, pagingBodySx } from './TablePaging';
import { useTranslation } from '@/components/i18n/LanguageProvider';

// Runs before the browser paints, so a remembered height is in place on the very first frame.
const useBeforePaint = typeof window === 'undefined' ? useEffect : useLayoutEffect;
const ROW = 45;

export type DataTableColumn<T> = { key: keyof T | string; label: ReactNode; render?: (row: T) => ReactNode; align?: 'left' | 'right' | 'center' };

type ReusableDataTableProps<T extends { id: string }> = {
  columns: DataTableColumn<T>[];
  rows: T[];
  totalCount: number | string;
  noun?: string;
  emptyMessage?: string;
  /** Icon, sentence and action for the empty state; `emptyMessage` is its title when this has none. */
  empty?: EmptyStateProps;
  showMenu?: boolean;
  loading?: boolean;
  hasNextPage?: boolean;
  hasPreviousPage?: boolean;
  onNextPage?: () => void;
  onPreviousPage?: () => void;
  page?: number;
  serverPageSize?: number;
  highlightedRowId?: string | null;
  /** Opens the row (e.g. its detail page) when anywhere on it is clicked. */
  onRowClick?: (row: T) => void;
};

export default function ReusableDataTable<T extends { id: string }>({ columns, rows, totalCount, noun = 'items', emptyMessage = 'Nothing to show yet', empty, showMenu = true, loading = false, hasNextPage = false, hasPreviousPage = false, onNextPage, onPreviousPage, page = 1, serverPageSize, highlightedRowId = null, onRowClick }: ReusableDataTableProps<T>) {
  const { language } = useTranslation();
  const german = language === 'de';
  // Admin-panel paging: skeletons only before the first rows arrive. Later loads (next page, filter, a
  // background refresh) keep the current rows visible and dimmed under a thin progress bar.
  const refreshing = loading && rows.length > 0;
  loading = loading && rows.length === 0;
  const localizedNoun = german ? ({ users: 'Nutzer', segments: 'Segmente', groups: 'Zielgruppen', items: 'Einträge' }[noun] ?? noun) : noun;
  const [rowsPerPage, setRowsPerPage] = useState(25);
  // Pages through the rows already loaded first; only asks the server once those run out.
  const [localPage, setLocalPage] = useState(0);
  const firstRowId = rows[0]?.id;
  useEffect(() => setLocalPage(0), [rows.length, firstRowId, rowsPerPage]);
  const visibleRows = rows.slice(localPage * rowsPerPage, (localPage + 1) * rowsPerPage);
  const hasMoreLoaded = (localPage + 1) * rowsPerPage < rows.length;
  const rangeStart = visibleRows.length ? (serverPageSize ? (page - 1) * serverPageSize : 0) + localPage * rowsPerPage + 1 : 0;
  const rangeEnd = visibleRows.length ? rangeStart + visibleRows.length - 1 : 0;
  // While loading, the body is exactly as tall as it was the last time this list was shown (three rows, the
  // height of the empty state, the first time ever). The height is remembered across reloads, so the page
  // never grows a scrollbar for loading rows and loses it again when fewer real rows arrive.
  const body = useRef<HTMLTableSectionElement>(null);
  const memory = useRef('');
  const [bodyHeight, setBodyHeight] = useState(ROW * 3);
  const highlightedRow = useRef<HTMLTableRowElement>(null);
  useBeforePaint(() => {
    memory.current = `pixlpush:table-height:${window.location.pathname}:${noun}`;
    try { const saved = Number(window.localStorage.getItem(memory.current)); if (saved > 0) setBodyHeight(saved); } catch { /* storage blocked: the default stands */ }
  }, [noun]);
  useEffect(() => {
    if (loading || !body.current || !memory.current) return;
    const height = Math.min(body.current.offsetHeight, ROW * 25);
    if (height <= 0) return;
    setBodyHeight(height);
    try { window.localStorage.setItem(memory.current, String(height)); } catch { /* storage blocked */ }
  }, [loading, visibleRows.length, rowsPerPage]);
  const hasHighlightedRow = Boolean(highlightedRowId && visibleRows.some((row) => row.id === highlightedRowId));
  useEffect(() => {
    if (!highlightedRowId || !hasHighlightedRow) return;
    const frame = window.requestAnimationFrame(() => highlightedRow.current?.scrollIntoView({ block: 'center', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }));
    return () => window.cancelAnimationFrame(frame);
  }, [highlightedRowId, hasHighlightedRow]);
  const placeholderRows = Math.max(1, Math.round(bodyHeight / ROW));
  return <Box className="reusable-table-wrap" sx={{ position: 'relative' }} aria-busy={refreshing || loading}><TableProgress show={refreshing} label={german ? 'Seite wird geladen' : 'Loading page'} /><Table size="small" className="users-table"><TableHead><TableRow>{columns.map(column => <TableCell key={String(column.key)} align={column.align}>{column.label}</TableCell>)}{showMenu && <TableCell />}</TableRow></TableHead><TableBody ref={body} sx={pagingBodySx(refreshing)}>{loading ? Array.from({ length: placeholderRows }, (_, index) => <TableRow key={`skeleton-${index}`} className="table-skeleton-row" style={{ height: bodyHeight / placeholderRows }}>{columns.map(column => <TableCell key={String(column.key)} align={column.align}><Skeleton variant="text" width={index % 2 ? '78%' : '92%'} /></TableCell>)}{showMenu && <TableCell><Skeleton variant="circular" width={20} height={20} /></TableCell>}</TableRow>) : visibleRows.length ? visibleRows.map(row => <TableRow hover key={row.id} ref={row.id === highlightedRowId ? highlightedRow : undefined} className={row.id === highlightedRowId ? 'is-highlighted' : undefined} onClick={onRowClick ? () => onRowClick(row) : undefined} sx={onRowClick ? { cursor: 'pointer' } : undefined}>{columns.map(column => <TableCell key={String(column.key)} align={column.align}>{column.render ? column.render(row) : <Typography fontSize="var(--fs-12)">{String(row[column.key as keyof T] ?? '')}</Typography>}</TableCell>)}{showMenu && <TableCell align="right"><MoreHorizRounded fontSize="small" /></TableCell>}</TableRow>) : <TableRow><TableCell colSpan={columns.length + (showMenu ? 1 : 0)}><EmptyState size="compact" title={emptyMessage} {...empty} /></TableCell></TableRow>}</TableBody></Table><Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" alignItems={{ sm: 'center' }} gap={1.5} className="table-footer"><Typography color="text.secondary" fontSize="var(--fs-12)">{loading ? <Skeleton width={180} /> : <>{german ? 'Anzeige' : 'Showing'} {rangeStart}–{rangeEnd} {german ? 'von' : 'of'} {totalCount} {localizedNoun}</>}</Typography><Stack direction="row" alignItems="center" gap={1}><Typography color="text.secondary" fontSize="var(--fs-12)">{german ? 'Zeilen' : 'Rows'}</Typography><Select size="small" value={rowsPerPage} onChange={event => setRowsPerPage(Number(event.target.value))} className="rows-select compact"><MenuItem value={10}>10</MenuItem><MenuItem value={25}>25</MenuItem><MenuItem value={50}>50</MenuItem></Select><Button size="small" variant="outlined" disabled={refreshing || (!localPage && !hasPreviousPage)} onClick={() => localPage ? setLocalPage(localPage - 1) : onPreviousPage?.()}>{german ? 'Zurück' : 'Previous'}</Button><Button size="small" variant="contained" disabled={refreshing || (!hasMoreLoaded && !hasNextPage)} onClick={() => hasMoreLoaded ? setLocalPage(localPage + 1) : onNextPage?.()}>{german ? 'Weiter' : 'Next'}</Button></Stack></Stack></Box>;
}
