'use client';

import { useEffect, useMemo, useRef, useState, type ReactElement, type ReactNode } from 'react';
import { DeleteOutlineRounded, ExpandMoreRounded, ImageOutlined } from '@mui/icons-material';
import { Accordion, AccordionDetails, AccordionSummary, Box, Button, FormControlLabel, IconButton, InputAdornment, Slider, Stack, Switch, TextField, ToggleButton, ToggleButtonGroup, Tooltip, Typography } from '@mui/material';
import { uploadFormImage } from '@/lib/forms';
import { useFormText } from './i18n';

/* Inspector primitives for the form editor. Every control has a visible label that is also its accessible name. */

/** One eased scroll (ease-out, ~320 ms) of the panel that holds `node`, so its top sits right under the sticky tabs.
    A new glide cancels the previous one; reduced-motion users get an instant jump. */
let gliding = 0;
function glideTo(node: HTMLElement | null) {
  if (!node) return;
  let scroller = node.parentElement;
  while (scroller && !/(auto|scroll)/.test(getComputedStyle(scroller).overflowY)) scroller = scroller.parentElement;
  if (!scroller) { node.scrollIntoView?.({ block: 'start' }); return; }
  const tabs = scroller.querySelector<HTMLElement>('.pp-form-panel-tabs');
  const edge = tabs ? tabs.getBoundingClientRect().bottom : scroller.getBoundingClientRect().top;
  const from = scroller.scrollTop;
  const to = Math.max(0, Math.min(from + node.getBoundingClientRect().top - edge, scroller.scrollHeight - scroller.clientHeight));
  cancelAnimationFrame(gliding);
  if (Math.abs(to - from) < 2) return;
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) { scroller.scrollTop = to; return; }
  const box = scroller;
  const start = performance.now();
  const duration = Math.min(420, 220 + Math.abs(to - from) / 8);
  const step = (now: number) => {
    const t = Math.min(1, (now - start) / duration);
    box.scrollTop = from + (to - from) * (1 - Math.pow(1 - t, 3));
    if (t < 1) gliding = requestAnimationFrame(step);
  };
  gliding = requestAnimationFrame(step);
}

/** `active`: the block selected on the canvas — opened, highlighted and scrolled into view. */
export function InspectorSection({ title, defaultExpanded = true, active = false, children }: { title: string; defaultExpanded?: boolean; active?: boolean; children: ReactNode }) {
  const { ft } = useFormText();
  const [expanded, setExpanded] = useState(defaultExpanded || active);
  const ref = useRef<HTMLDivElement>(null);
  // Clicking a block on the form: its section opens instantly (no height animation, so nothing shifts while
  // scrolling), then the panel glides once so the section's top meets the bottom of the sticky tabs.
  const [instant, setInstant] = useState(false);
  useEffect(() => {
    if (!active) return;
    setInstant(true);
    setExpanded(true);
    let frame = requestAnimationFrame(() => { frame = requestAnimationFrame(() => glideTo(ref.current)); });
    return () => cancelAnimationFrame(frame);
  }, [active]);
  return (
    <Accordion ref={ref} className={`pp-form-section${active ? ' is-active' : ''}`} expanded={expanded} onChange={(_, open) => { setInstant(false); setExpanded(open); }} TransitionProps={instant ? { timeout: 0 } : undefined} disableGutters elevation={0} square>
      <AccordionSummary expandIcon={<ExpandMoreRounded />}><Typography className="pp-form-section-title">{ft(title)}</Typography></AccordionSummary>
      <AccordionDetails><Stack gap={2}>{children}</Stack></AccordionDetails>
    </Accordion>
  );
}

/** A labelled on/off row: label and optional description on the left, the themed Switch on the right. */
export function SettingSwitch({ label, description, checked, onChange, children, disabled = false }: { label: string; description?: string; checked: boolean; onChange: (value: boolean) => void; children?: ReactNode; disabled?: boolean }) {
  const { ft } = useFormText();
  return (
    <Box>
      <FormControlLabel
        className="pp-form-switch"
        disabled={disabled}
        labelPlacement="start"
        control={<Switch checked={checked} disabled={disabled} onChange={(event) => onChange(event.target.checked)} />}
        label={<Box><Typography className="pp-form-switch-label">{ft(label)}</Typography>{description && <Typography className="pp-form-switch-text">{ft(description)}</Typography>}</Box>}
      />
      {checked && children && <Stack gap={1.5} sx={{ mt: 1.5 }}>{children}</Stack>}
    </Box>
  );
}

const HEX = /^#[0-9a-f]{6}$/i;

/** A colour as an editable hex field with a swatch that opens the system picker. */
export function ColorField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  const { german, ft } = useFormText();
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  const valid = HEX.test(text);
  // A stable adornment: a new element on every render makes MUI's FormControl update after every commit.
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const adornment = useMemo(() => (
    <InputAdornment position="start">
      <Box component="label" className="pp-form-swatch" sx={{ background: value }}>
        <input type="color" aria-label={`${label} picker`} value={value} onChange={(event) => onChangeRef.current(event.target.value)} />
      </Box>
    </InputAdornment>
  ), [label, value]);
  return (
    <TextField
      label={ft(label)}
      value={text}
      error={!valid}
      helperText={valid ? undefined : (german ? 'Verwende eine Hex-Farbe wie #5517B8.' : 'Use a hex colour like #5517B8.')}
      onChange={(event) => {
        const next = event.target.value.trim();
        setText(next);
        if (HEX.test(next)) onChange(next.toLowerCase());
      }}
      onBlur={() => setText(value)}
      InputProps={{ startAdornment: adornment }}
    />
  );
}

/** A number with both a slider and a typed value; out-of-range input is clamped. */
export function NumberSlider({ label, value: raw, min, max, step = 1, unit = '', onChange }: { label: string; value: number; min: number; max: number; step?: number; unit?: string; onChange: (value: number) => void }) {
  const { ft } = useFormText();
  const value = Number.isFinite(raw) ? raw : min;
  const clamp = (next: number) => Math.min(max, Math.max(min, Math.round(next / step) * step));
  return (
    <Box>
      <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ mb: 0.5 }}>
        <Typography className="pp-form-control-label" id={`${label}-label`}>{ft(label)}</Typography>
        <TextField
          className="compact pp-form-number"
          type="number"
          value={value}
          inputProps={{ min, max, step, 'aria-label': ft(label) }}
          onChange={(event) => event.target.value !== '' && onChange(clamp(Number(event.target.value)))}
          InputProps={{ endAdornment: unit ? <InputAdornment position="end">{unit}</InputAdornment> : undefined }}
        />
      </Stack>
      <Slider aria-labelledby={`${label}-label`} min={min} max={max} step={step} value={value} onChange={(_, next) => onChange(next as number)} />
    </Box>
  );
}

export type SegmentOption<T extends string> = { value: T; label: string; icon?: ReactElement };

/** Either/or choices that set a value (DESIGN.md: themed ToggleButtonGroup, small). Icon-only options get a tooltip. */
export function Segmented<T extends string>({ label, value, options, onChange, iconOnly = false }: { label: string; value: T; options: SegmentOption<T>[]; onChange: (value: T) => void; iconOnly?: boolean }) {
  const { ft } = useFormText();
  return (
    <Box>
      <Typography className="pp-form-control-label" sx={{ mb: 0.75 }}>{ft(label)}</Typography>
      <ToggleButtonGroup exclusive fullWidth size="small" aria-label={ft(label)} value={value} onChange={(_, next) => next && onChange(next)} className="pp-form-segmented">
        {options.map((option) => {
          const button = <ToggleButton key={option.value} value={option.value} aria-label={ft(option.label)}>{option.icon}{!iconOnly && <span>{ft(option.label)}</span>}</ToggleButton>;
          return iconOnly ? <Tooltip key={option.value} title={ft(option.label)}>{button}</Tooltip> : button;
        })}
      </ToggleButtonGroup>
    </Box>
  );
}

const MAX_IMAGE_BYTES = 5_000_000;

/**
 * Uploads an image to the project's media storage and saves its hosted URL in the form draft.
 */
export function ImageField({ label, value, onChange, projectId }: { label: string; value: string; onChange: (value: string) => void; projectId: string }) {
  const { german } = useFormText();
  const [error, setError] = useState('');
  const [uploading, setUploading] = useState(false);
  return (
    <Box>
      <Typography className="pp-form-control-label" sx={{ mb: 0.75 }}>{label}</Typography>
      <Stack direction="row" gap={1} alignItems="center">
        <Box className="pp-form-image-thumb" sx={{ backgroundImage: value ? `url("${value}")` : undefined }}>{!value && <ImageOutlined fontSize="small" />}</Box>
        <Button component="label" variant="outlined" size="small" disabled={uploading}>
          {uploading ? (german ? 'Wird hochgeladen…' : 'Uploading…') : value ? (german ? 'Ersetzen' : 'Replace') : (german ? 'Bild hochladen' : 'Upload image')}
          <input
            hidden
            type="file"
            accept="image/png,image/jpeg,image/gif,image/webp"
            onChange={async (event) => {
              const file = event.target.files?.[0];
              event.target.value = '';
              if (!file) return;
              if (file.size > MAX_IMAGE_BYTES) return setError(german ? 'Wähle ein Bild unter 5 MB aus.' : 'Choose an image under 5 MB.');
              if (!['image/png', 'image/jpeg', 'image/gif', 'image/webp'].includes(file.type)) return setError(german ? 'Wähle ein PNG-, JPEG-, GIF- oder WebP-Bild aus.' : 'Choose a PNG, JPEG, GIF, or WebP image.');
              setError('');
              setUploading(true);
              try {
                const asset = await uploadFormImage(file, projectId);
                onChange(asset.url);
              } catch (cause) {
                setError((cause as { message?: string })?.message || (german ? 'Das Bild konnte nicht hochgeladen werden. Versuche es erneut.' : 'That image could not be uploaded. Try again.'));
              } finally { setUploading(false); }
            }}
          />
        </Button>
        {value && <Tooltip title={german ? 'Bild entfernen' : 'Remove image'}><IconButton aria-label={`${german ? 'Entfernen' : 'Remove'} ${label.toLowerCase()}`} onClick={() => onChange('')}><DeleteOutlineRounded fontSize="small" /></IconButton></Tooltip>}
      </Stack>
      {error && <Typography role="alert" className="pp-form-error">{error}</Typography>}
    </Box>
  );
}

/** An editable list of short strings (list items, interest groups, permissions, dropdown options). */
export function StringList({ label, items, onChange, addLabel = 'Add item' }: { label: string; items: string[]; onChange: (items: string[]) => void; addLabel?: string }) {
  const { german, ft } = useFormText();
  return (
    <Stack gap={1}>
      <Typography className="pp-form-control-label">{label}</Typography>
      {items.map((item, index) => (
        <Stack key={index} direction="row" gap={0.5} alignItems="center">
          <TextField fullWidth label={`${label} ${index + 1}`} value={item} onChange={(event) => onChange(items.map((current, at) => (at === index ? event.target.value : current)))} />
          <Tooltip title={german ? 'Entfernen' : 'Remove'}><span><IconButton aria-label={`${german ? 'Entfernen' : 'Remove'} ${label.toLowerCase()} ${index + 1}`} disabled={items.length <= 1} onClick={() => onChange(items.filter((_, at) => at !== index))}><DeleteOutlineRounded fontSize="small" /></IconButton></span></Tooltip>
        </Stack>
      ))}
      <Button size="small" variant="outlined" sx={{ alignSelf: 'flex-start' }} onClick={() => onChange([...items, ''])}>{ft(addLabel)}</Button>
    </Stack>
  );
}
