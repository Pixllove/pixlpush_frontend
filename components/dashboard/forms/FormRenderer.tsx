'use client';
/* eslint-disable @next/next/no-img-element -- this markup is exported to customer sites, where next/image does not exist */

import DateField from './DateField';
import { createContext, useContext, useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type ElementType, type ReactNode } from 'react';
import { SOCIAL_ICON_PATHS } from '@/lib/social-icons';
import type { Block, FormDraft, FormField } from './model';
import { useFormText } from './i18n';

/*
 * The one renderer for a form, as a website visitor sees it. The editor canvas, Preview, list
 * thumbnails and the HTML export all use it, so what you edit is what ships. It uses plain HTML and
 * inline styles (not MUI) because the same markup is exported to customer websites.
 */

export type RenderMode = 'editor' | 'preview' | 'export';
export type RenderProps = {
  draft: FormDraft;
  view?: 'form' | 'success';
  mode?: RenderMode;
  /** Phone-width layout: sidebars move on top and horizontal fields stack. */
  narrow?: boolean;
  /** Editor hook to add selection chrome around each block. */
  wrap?: (block: Block, node: ReactNode) => ReactNode;
  onSubmit?: () => void;
  onClose?: () => void;
  /** Editor only: change text by typing on the canvas (headings, text, button labels, field labels and placeholders). */
  edit?: InlineEdit;
};

export type InlineEdit = {
  block: (id: string, patch: Partial<Block>, key: string) => void;
  field: (id: string, patch: Partial<FormField>, key: string) => void;
  success: (patch: Partial<FormDraft['success']>, key: string) => void;
};
const EditContext = createContext<InlineEdit | null>(null);

/**
 * Text you change by clicking it and typing. Uncontrolled while focused (React never rewrites it
 * under the caret); undo/redo and other edits sync in when it isn't focused.
 */
function Editable({ value, onChange, as: Tag = 'span', multiline = false, placeholder = 'Type here', style }: { value: string; onChange: (value: string) => void; as?: ElementType; multiline?: boolean; placeholder?: string; style?: CSSProperties }) {
  const ref = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (el && document.activeElement !== el && el.innerText !== value) el.innerText = value;
  }, [value]);
  return (
    <Tag
      ref={ref}
      className="pp-inline-edit"
      // Use the broadly supported boolean form here. `plaintext-only` is not
      // consistently handled by all browsers and can make the editor appear
      // editable while preventing the caret/input events from working.
      contentEditable
      suppressContentEditableWarning
      role="textbox"
      aria-multiline={multiline}
      aria-label={placeholder}
      data-placeholder={placeholder}
      spellCheck
      style={style}
      onMouseDown={(event: React.MouseEvent<HTMLElement>) => {
        // The canvas block is draggable/selectable. Do not let that wrapper
        // steal the mouse gesture before the text editor receives focus.
        event.stopPropagation();
      }}
      onInput={(event: React.FormEvent<HTMLElement>) => onChange(event.currentTarget.innerText.replace(/\n$/, ''))}
      onKeyDown={(event: React.KeyboardEvent<HTMLElement>) => {
        if ((event.key === 'Enter' && !multiline) || event.key === 'Escape') { event.preventDefault(); event.currentTarget.blur(); }
      }}
      onDragStart={(event: React.DragEvent) => event.preventDefault()}
    />
  );
}

/**
 * Button labels use a real controlled input instead of contentEditable. A
 * contentEditable span inside an auto-sized flex button can create a sibling
 * text node when React re-renders after each keystroke, which makes the text
 * appear outside the coloured button.
 */
function ButtonLabelEditor({ value, onChange, placeholder, style }: { value: string; onChange: (value: string) => void; placeholder: string; style?: CSSProperties }) {
  const size = Math.max(8, Math.min(36, Math.max(value.length, placeholder.length) + 2));
  return (
    <input
      type="text"
      value={value}
      size={size}
      placeholder={placeholder}
      aria-label={placeholder}
      autoComplete="off"
      onMouseDown={(event) => event.stopPropagation()}
      onChange={(event) => onChange(event.target.value)}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === 'Escape') {
          event.preventDefault();
          event.currentTarget.blur();
        }
      }}
      style={{
        ...style,
        display: 'block',
        boxSizing: 'border-box',
        width: 'auto',
        minWidth: 0,
        maxWidth: '100%',
        margin: 0,
        padding: 0,
        border: 0,
        outline: 'none',
        background: 'transparent',
        color: 'inherit',
        font: 'inherit',
        fontWeight: 'inherit',
        textAlign: 'center',
        cursor: 'text',
      }}
    />
  );
}

const fontStack: Record<FormDraft['design']['font'], string> = {
  Inter: 'Inter, system-ui, sans-serif',
  Manrope: 'Manrope, system-ui, sans-serif',
  Arial: 'Arial, Helvetica, sans-serif',
  Georgia: 'Georgia, "Times New Roman", serif',
  'Courier New': '"Courier New", monospace',
};

export const rgba = (hex: string, opacity: number) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return `rgba(${r}, ${g}, ${b}, ${opacity / 100})`;
};

const isFullBleed = (draft: FormDraft) => draft.design.popupType === 'bar' || draft.design.popupType === 'fullscreen';

/** The page area around the form: backdrop and position (centre, corner, top/bottom bar, full screen). */
/** CSS position from 0–100 sliders; serves object-position, background-position and the zoom origin. */
export const focusPosition = (x: number, y: number) => `${x}% ${y}%`;

/** background-size for the card background from its fit mode and zoom (100 = no zoom). */
function bgSize(fit: string, zoom: number): string {
  if (fit === 'tile') return `${Math.max(100, zoom)}%`;
  if (fit === 'contain') return zoom > 100 ? `${zoom}% auto` : 'contain';
  return zoom > 100 ? `${zoom}% auto` : 'cover'; // cover
}

export function FormStage(props: RenderProps) {
  const { draft } = props;
  const d = draft.design;
  let justify = 'center';
  let align = 'center';
  let backdrop = true;
  let padding: number | string = props.narrow ? 12 : 24; // phones: popups sit close to the screen edge
  if (d.popupType === 'slidein') {
    backdrop = false; align = 'flex-end'; justify = d.slidePosition === 'left' ? 'flex-start' : 'flex-end';
  } else if (d.popupType === 'bar') {
    backdrop = false; padding = 0; align = d.barPosition === 'top' ? 'flex-start' : 'flex-end';
  } else if (d.popupType === 'fullscreen') {
    padding = 0; align = 'stretch';
  }
  return (
    <div style={{ position: 'relative', display: 'flex', justifyContent: justify, alignItems: align, padding, minHeight: '100%', boxSizing: 'border-box', background: backdrop ? rgba(d.backdropColor, d.backdropOpacity) : 'transparent' }}>
      <FormCard {...props} />
    </div>
  );
}

export function FormCard(props: RenderProps) {
  const { ft } = useFormText();
  const { draft, view = 'form', mode = 'editor', narrow = false, wrap, onSubmit, onClose } = props;
  const d = draft.design;
  const fullBleed = isFullBleed(draft);
  const fullscreen = d.popupType === 'fullscreen';
  const successWidth = view === 'success' ? draft.success.width ?? d.width : d.width;
  const successBackground = view === 'success' ? draft.success.background ?? d.background : d.background;
  const sideLayout = d.layout === 'leftSidebar' || d.layout === 'rightSidebar';
  const showSuccessImage = view === 'success' && draft.success.mode === 'message' && draft.success.showImage && Boolean(d.sidebarImage);
  // Phones hide the side panel unless the form turns it on.
  const configuredSide = narrow && !d.sidebarMobile && (sideLayout || d.layout === 'topSidebar') ? null : d.layout === 'topSidebar' || (sideLayout && narrow) ? 'top' : d.layout === 'leftSidebar' ? 'left' : d.layout === 'rightSidebar' ? 'right' : null;
  const side = view === 'success' ? (showSuccessImage ? configuredSide ?? 'left' : null) : configuredSide;
  const boxed = d.layout === 'boxed';
  const cardBackground = view === 'success' ? successBackground : boxed ? d.sidebarColor : d.transparent ? 'transparent' : d.background;
  const editor = mode === 'editor';

  const card: CSSProperties = {
    position: 'relative', boxSizing: 'border-box', width: fullBleed ? '100%' : successWidth, maxWidth: '100%',
    minHeight: fullscreen ? '100%' : undefined, display: 'flex',
    flexDirection: side === 'left' ? 'row' : side === 'right' ? 'row-reverse' : 'column',
    // The editor lets block toolbars stick out of the card; corners are rounded on the side image instead.
    overflow: editor ? 'visible' : 'hidden', borderRadius: fullBleed ? 0 : d.radius,
    background: cardBackground,
    backgroundImage: view !== 'success' && d.backgroundImage && !boxed ? `url("${d.backgroundImage}")` : undefined,
    backgroundSize: bgSize(d.backgroundFit, d.backgroundZoom), backgroundRepeat: d.backgroundFit === 'tile' ? 'repeat' : 'no-repeat', backgroundPosition: focusPosition(d.backgroundX, d.backgroundY),
    border: d.layout === 'border' ? `8px solid ${d.sidebarColor}` : undefined,
    boxShadow: d.shadow ? '0 24px 60px rgba(27, 16, 37, 0.18)' : 'none',
    fontFamily: fontStack[d.font], color: d.textColor, fontSize: 15, lineHeight: 1.5, textAlign: d.align,
  };
  const body: CSSProperties = {
    flex: 1, minWidth: 0, boxSizing: 'border-box', display: 'flex', flexDirection: 'column', justifyContent: fullscreen ? 'center' : undefined,
    gap: 14, padding: fullBleed && !fullscreen ? '16px 24px' : narrow ? 24 : 32,
    ...(boxed ? { margin: 16, background: view === 'success' ? successBackground : d.transparent ? 'transparent' : d.background, borderRadius: Math.max(d.radius - 4, 4) } : {}),
  };
  const inner: CSSProperties = fullBleed ? { width: '100%', maxWidth: successWidth, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 14 } : { display: 'contents' };
  const showClose = view === 'success' ? draft.success.showClose ?? d.showClose : d.showClose;

  return (
    <EditContext.Provider value={editor ? props.edit ?? null : null}>
    <div style={card} data-pixlpush-card="">
      {side && (
        <div aria-hidden style={{ position: 'relative', overflow: 'hidden', borderRadius: fullBleed ? 0 : side === 'top' ? `${d.radius}px ${d.radius}px 0 0` : side === 'left' ? `${d.radius}px 0 0 ${d.radius}px` : `0 ${d.radius}px ${d.radius}px 0`, flex: side === 'top' ? `0 0 ${Math.round((d.sidebarWidth / 100) * 320)}px` : `0 0 ${d.sidebarWidth}%`, minHeight: 140, background: d.sidebarColor }}>
          {d.sidebarImage && <img src={d.sidebarImage} alt="" aria-hidden style={{
            position: 'absolute', inset: 0, width: '100%', height: '100%',
            objectFit: d.sidebarFit === 'fit' ? 'contain' : 'cover',
            objectPosition: focusPosition(d.sidebarX, d.sidebarY),
            transform: d.sidebarZoom > 100 ? `scale(${d.sidebarZoom / 100})` : undefined,
            transformOrigin: focusPosition(d.sidebarX, d.sidebarY),
          }} />}
        </div>
      )}
      <form
        style={body}
        noValidate={editor}
        onClickCapture={(event) => {
          // Links in the editor are preview content, not navigation controls.
          // Keep them inert so a canvas click never takes the user out of the
          // form builder.
          if (editor && event.target instanceof Element && event.target.closest('a')) {
            event.preventDefault();
          }
        }}
        onKeyDown={(event) => {
          // Browsers submit a single-input form on Enter, but do not do so
          // consistently once forms contain selects, checkboxes, or multiple
          // fields. Keep Enter behavior consistent across every live field.
          if (mode === 'editor' || event.key !== 'Enter' || event.nativeEvent.isComposing) return;
          const target = event.target;
          if (!(target instanceof HTMLInputElement || target instanceof HTMLSelectElement)) return;
          event.preventDefault();
          event.currentTarget.requestSubmit();
        }}
        onSubmit={(event) => {
          event.preventDefault();
          if (mode === 'preview') onSubmit?.();
        }}
      >
        <div style={inner}>
          {view === 'success'
            ? <SuccessView draft={draft} mode={mode} />
            : draft.blocks.map((block) => {
                const node = <BlockView key={block.id} block={block} draft={draft} mode={mode} narrow={narrow} />;
                return wrap ? <div key={block.id}>{wrap(block, node)}</div> : node;
              })}
        </div>
      </form>
      {showClose && (
        <button type="button" aria-label={ft('Close')} tabIndex={editor ? -1 : undefined} onClick={onClose} data-pixlpush-close=""
          style={{ position: 'absolute', top: 8, right: 8, width: 32, height: 32, border: 0, borderRadius: 16, background: 'transparent', color: d.closeColor, fontSize: 22, lineHeight: '32px', cursor: 'pointer' }}>
          ×
        </button>
      )}
    </div>
    </EditContext.Provider>
  );
}

/* ---------- blocks ---------- */

const placeholder = (text: string): ReactNode => (
  <div style={{ padding: 18, border: '1px dashed #d9d3e1', borderRadius: 6, background: '#faf9fb', color: '#8a8195', fontSize: 13, textAlign: 'center' }}>{text}</div>
);

/** Outline buttons: no fill, a border and text in the button colour. */
export const outline = (color: string): CSSProperties => ({ background: 'transparent', color, boxShadow: `inset 0 0 0 2px ${color}` });

export const buttonStyle = (d: FormDraft['design'], fullWidth = true): CSSProperties => ({
  display: 'inline-flex', alignItems: 'center', justifyContent: 'center', boxSizing: 'border-box', minWidth: 0, minHeight: 44, padding: '0 20px',
  width: fullWidth ? '100%' : 'auto', border: 0, borderRadius: d.buttonRadius, background: d.buttonBg, color: d.buttonText,
  font: 'inherit', fontSize: 15, fontWeight: 600, textDecoration: 'none', cursor: 'pointer', whiteSpace: 'normal', overflowWrap: 'anywhere', wordBreak: 'break-word', textAlign: 'center',
});

const justify = (align?: string) => (align === 'center' ? 'center' : align === 'right' ? 'flex-end' : 'flex-start');

function BlockView({ block, draft, mode, narrow }: { block: Block; draft: FormDraft; mode: RenderMode; narrow: boolean }) {
  const { ft } = useFormText();
  const d = draft.design;
  const editor = mode === 'editor';
  const edit = useContext(EditContext);
  const text = (value: string | undefined, key: 'text' | 'label', placeholder: string, multiline = false, display = 'block') => edit
    ? <Editable value={value ?? ''} multiline={multiline} placeholder={placeholder} style={{ display }} onChange={(next) => edit.block(block.id, { [key]: next }, `${block.id}.${key}`)} />
    : value;
  const linkProps = editor ? { tabIndex: -1, onClick: (event: { preventDefault: () => void }) => event.preventDefault() } : { target: '_blank', rel: 'noopener noreferrer' };

  switch (block.type) {
    case 'heading':
      return <h2 style={{ margin: 0, fontSize: block.size ?? 24, fontWeight: block.weight ?? 700, lineHeight: 1.25, color: block.color ?? d.headingColor, textAlign: block.align }}>{text(block.text, 'text', ft('Add a heading'))}</h2>;
    case 'text':
      return <p style={{ margin: 0, fontSize: block.size ?? 15, fontWeight: block.weight ?? 400, color: block.color ?? d.textColor, textAlign: block.align, whiteSpace: 'pre-line' }}>{text(block.text, 'text', ft('Add some text'), true)}</p>;
    case 'image': {
      if (!block.src) return editor ? placeholder(ft('Image: upload one in the settings panel')) : null;
      const img = <img src={block.src} alt={block.alt ?? ''} style={{ display: 'block', width: `${block.width ?? 100}%`, maxWidth: '100%', height: 'auto', borderRadius: 6 }} />;
      return <div style={{ display: 'flex', justifyContent: justify(block.align) }}>{block.href ? <a href={block.href} {...linkProps} style={{ display: 'contents' }}>{img}</a> : img}</div>;
    }
    case 'imageText':
      return (
        <div style={{ display: 'flex', flexDirection: narrow ? 'column' : block.side === 'right' ? 'row-reverse' : 'row', gap: 16, alignItems: narrow ? 'stretch' : 'center' }}>
          <div style={{ flex: '0 0 40%' }}>{block.src ? <img src={block.src} alt={block.alt ?? ''} style={{ display: 'block', width: '100%', height: 'auto', borderRadius: 6 }} /> : editor ? placeholder(ft('Add an image')) : null}</div>
          <p style={{ margin: 0, flex: 1, color: block.color ?? d.textColor, whiteSpace: 'pre-line' }}>{text(block.text, 'text', ft('Add some text'), true)}</p>
        </div>
      );
    case 'button': {
      const style = { ...buttonStyle(d, block.fullWidth ?? true), ...(block.bg ? { background: block.bg } : {}), ...(block.textColor ? { color: block.textColor } : {}), ...(block.radius !== undefined ? { borderRadius: block.radius } : {}), ...(block.size ? { fontSize: block.size } : {}), ...(block.variant === 'outline' ? outline(block.bg ?? d.buttonBg) : {}) };
      return (
        <div style={{ display: 'flex', justifyContent: justify(block.align) }}>
          {edit
            ? <div style={{ ...style, minWidth: 0, maxWidth: '100%', overflow: 'hidden' }}><ButtonLabelEditor value={block.label ?? ''} placeholder={ft('Button text')} onChange={(label) => edit.block(block.id, { label }, `${block.id}.label`)} /></div>
            : block.action === 'submit'
            ? <button type={editor ? 'button' : 'submit'} tabIndex={editor ? -1 : undefined} style={style}>{block.label}</button>
            : <a href={block.href} {...linkProps} style={style}>{block.label}</a>}
        </div>
      );
    }
    case 'divider':
      return <hr style={{ border: 0, borderTop: `${block.thickness ?? 1}px solid ${block.color ?? '#eae6ef'}`, margin: `${block.spacing ?? 8}px 0`, width: '100%' }} />;
    case 'countdown':
      return <Countdown block={block} draft={draft} mode={mode} />;
    case 'social':
      return (
        <div style={{ display: 'flex', gap: 10, justifyContent: justify(block.align), flexWrap: 'wrap' }}>
          {(block.links ?? []).map((link, index) => (
            <a key={`${link.platform}-${index}`} href={link.url} aria-label={link.platform} {...linkProps}
              style={{ display: 'grid', placeItems: 'center', width: block.size ?? 32, height: block.size ?? 32, borderRadius: '50%', background: block.color ?? d.headingColor, color: '#ffffff' }}>
              <svg aria-hidden width={(block.size ?? 32) * 0.5} height={(block.size ?? 32) * 0.5} viewBox="0 0 24 24" fill="currentColor"><path d={SOCIAL_ICON_PATHS[link.platform]} /></svg>
            </a>
          ))}
        </div>
      );
    case 'list':
      return <ul style={{ margin: 0, paddingLeft: 20, display: 'grid', gap: 6, fontSize: block.size ?? 15, color: block.color ?? d.textColor }}>{(block.items ?? []).filter(Boolean).map((item, index) => <li key={index}>{item}</li>)}</ul>;
    case 'video': {
      const youtube = /(?:youtu\.be\/|[?&]v=|embed\/)([\w-]{11})/.exec(block.href ?? '')?.[1];
      if (youtube) return <iframe title="Video" src={`https://www.youtube-nocookie.com/embed/${youtube}`} allow="encrypted-media; picture-in-picture" allowFullScreen style={{ width: '100%', aspectRatio: '16 / 9', border: 0, borderRadius: 6, pointerEvents: editor ? 'none' : undefined }} />;
      if (/\.(mp4|webm|ogg)(\?|$)/i.test(block.href ?? '')) return <video src={block.href} controls style={{ width: '100%', borderRadius: 6 }} />;
      return editor ? placeholder(ft('Video: paste a YouTube or .mp4 link in the settings panel')) : null;
    }
    case 'code':
      return mode === 'export' ? <div dangerouslySetInnerHTML={{ __html: block.html ?? '' }} /> : <CodeFrame html={block.html ?? ''} editor={editor} />;
    case 'fields':
      return <FieldsBlock block={block} draft={draft} mode={mode} narrow={narrow} />;
  }
}

/* ---------- signup fields ---------- */

function FieldsBlock({ block, draft, mode, narrow }: { block: Block; draft: FormDraft; mode: RenderMode; narrow: boolean }) {
  const { ft } = useFormText();
  const d = draft.design;
  const o = draft.options;
  const editor = mode === 'editor';
  const horizontal = d.display === 'horizontal' && !narrow;
  const lock = editor ? { readOnly: true, tabIndex: -1 } : {};
  const input: CSSProperties = { boxSizing: 'border-box', width: '100%', height: 44, padding: '0 12px', font: 'inherit', fontSize: 15, color: '#1e1429', background: d.inputBg, border: `1px solid ${d.inputBorder}`, borderRadius: d.inputRadius };
  const labelStyle: CSSProperties = { display: 'block', marginBottom: 6, fontSize: 13, fontWeight: 600, color: d.labelColor, textAlign: d.labelAlign };
  const check: CSSProperties = { display: 'flex', gap: 8, alignItems: 'flex-start', fontSize: 13, color: d.textColor, textAlign: 'left' };
  const inputId = (field: FormField) => `ppf-${draft.id}-${field.id}`;
  const edit = useContext(EditContext);
  const labelText = (field: FormField) => edit
    ? <Editable value={field.label} placeholder={ft('Field label')} onChange={(label) => edit.field(field.id, { label }, `${field.id}.label`)} />
    : field.label;

  const control = (field: FormField) => {
    const common = { id: inputId(field), name: field.label, required: field.required, 'aria-label': o.labelsAbove ? undefined : field.label, ...lock };
    if (field.type === 'select') {
      return (
        <select {...common} disabled={editor} defaultValue="" style={{ ...input, appearance: 'auto' }}>
          <option value="" disabled>{field.placeholder || `Choose ${field.label.toLowerCase()}`}</option>
          {field.options.filter(Boolean).map((option) => <option key={option}>{option}</option>)}
        </select>
      );
    }
    if (field.type === 'textarea') {
      return edit
        ? <textarea id={common.id} aria-label={`${field.label} ${ft('Hint text')}`} title={ft('Click and type to change the hint text')} placeholder={ft('Hint text (optional)')} rows={3} value={field.placeholder}
            onChange={(event) => edit.field(field.id, { placeholder: event.target.value }, `${field.id}.placeholder`)} style={{ ...input, height: 'auto', padding: '10px 12px', resize: 'vertical', color: '#8a8195' }} />
        : <textarea {...common} rows={3} maxLength={2000} placeholder={field.placeholder} style={{ ...input, height: 'auto', padding: '10px 12px', resize: 'vertical' }} />;
    }
    // Date: Material calendar in the live preview; the editor shows the same box, export falls back to the browser's picker.
    if (field.type === 'date' && mode !== 'export') return <DateField id={common.id} name={field.label} required={field.required} disabled={editor} placeholder={field.placeholder} style={input} accent={d.buttonBg} />;
    const type = field.type === 'phone' ? 'tel' : field.type === 'email' || field.type === 'number' || field.type === 'date' ? field.type : 'text';
    // Editor: type straight into the box to change its hint text.
    if (edit && field.type !== 'date') {
      return <input id={common.id} type="text" aria-label={`${field.label} ${ft('Hint text')}`} title={ft('Click and type to change the hint text')} placeholder={ft('Hint text (optional)')} value={field.placeholder}
        onChange={(event) => edit.field(field.id, { placeholder: event.target.value }, `${field.id}.placeholder`)} style={{ ...input, color: '#8a8195', cursor: 'text' }} />;
    }
    return <input {...common} type={type} placeholder={field.placeholder} autoComplete={field.type === 'email' ? 'email' : undefined} style={input} />;
  };

  const visible = draft.fields.filter((field) => field.type !== 'hidden');
  // Submit button: filled or outline, full width or aligned (a one-row layout always sits at the end of the row).
  const full = !horizontal && d.buttonAlign === 'full';
  const submitStyle: CSSProperties = { ...buttonStyle(d, full), minWidth: 0, maxWidth: '100%', overflow: 'hidden', fontSize: d.buttonSize, ...(d.buttonStyle === 'outline' ? outline(d.buttonBg) : null) };
  const submitButton = edit
    ? <div data-pp-part="submit" style={{ ...submitStyle, cursor: 'text' }} onMouseDown={(event) => event.stopPropagation()}><ButtonLabelEditor value={block.label ?? ''} placeholder={ft('Subscribe')} onChange={(label) => edit.block(block.id, { label }, `${block.id}.label`)} /></div>
    : <button type={editor ? 'button' : 'submit'} tabIndex={editor ? -1 : undefined} style={submitStyle}>{block.label || ft('Subscribe')}</button>;
  const submit = horizontal || full ? submitButton : <div style={{ display: 'flex', justifyContent: justify(d.buttonAlign) }}>{submitButton}</div>;

  return (
    <div style={{ display: 'grid', gap: 12 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'flex-end' }}>
        {visible.map((field) => (
          <div key={field.id} style={{ flex: horizontal ? '1 1 160px' : '1 1 100%', minWidth: 0 }}>
            {field.type === 'checkbox'
              ? <label style={check}><input type="checkbox" name={field.label} required={field.required} disabled={editor} style={{ marginTop: 3 }} /><span>{labelText(field)}{field.required ? ' *' : ''}</span></label>
              : <>
                  {o.labelsAbove && <label htmlFor={inputId(field)} style={labelStyle}>{labelText(field)}{field.required ? ' *' : ''}</label>}
                  {control(field)}
                </>}
          </div>
        ))}
        {horizontal && submit}
      </div>
      {draft.fields.filter((field) => field.type === 'hidden').map((field) => <input key={field.id} type="hidden" name={field.label} value={field.value} />)}
      {o.hidden.on && o.hidden.name.trim() && <input type="hidden" name={o.hidden.name} value={o.hidden.value} />}
      {o.interests.on && (
        <fieldset style={{ margin: 0, padding: 0, border: 0, display: 'grid', gap: 6 }}>
          <legend style={{ ...labelStyle, padding: 0 }}>{o.interests.label}</legend>
          {o.interests.items.filter(Boolean).map((item) => <label key={item} style={check}><input type="checkbox" name="interests" value={item} disabled={editor} style={{ marginTop: 3 }} />{item}</label>)}
        </fieldset>
      )}
      {o.permissions.on && (
        <fieldset style={{ margin: 0, padding: 0, border: 0, display: 'grid', gap: 6 }}>
          <legend style={{ ...check, padding: 0, marginBottom: 6 }}>{o.permissions.text}</legend>
          {o.permissions.items.filter(Boolean).map((item) => <label key={item} style={check}><input type="checkbox" name="permissions" value={item} disabled={editor} style={{ marginTop: 3 }} />{item}</label>)}
        </fieldset>
      )}
      {o.consent.on && <label style={check}><input type="checkbox" name="consent" required disabled={editor} style={{ marginTop: 3 }} /><span>{o.consent.text}</span></label>}
      {!horizontal && submit}
      {o.privacy.on && <p style={{ margin: 0, fontSize: 12, color: d.textColor }}>{o.privacy.text} {o.privacy.url && <a href={o.privacy.url} {...(editor ? { tabIndex: -1 } : { target: '_blank', rel: 'noopener noreferrer' })} style={{ color: 'inherit' }}>{ft('privacy policy')}</a>}.</p>}
      {o.recaptcha && <p style={{ margin: 0, fontSize: 11, color: d.textColor, opacity: 0.8 }}>{ft('Protected by reCAPTCHA.')}</p>}
    </div>
  );
}

/* ---------- countdown ---------- */

function useNow(active: boolean) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [active]);
  return now;
}

export function countdownParts(endsAt: string, now: number) {
  const left = Math.max(0, new Date(endsAt).getTime() - now);
  const seconds = Math.floor(left / 1000);
  return { done: left === 0, days: Math.floor(seconds / 86400), hours: Math.floor(seconds / 3600) % 24, minutes: Math.floor(seconds / 60) % 60, seconds: seconds % 60 };
}

function Countdown({ block, draft, mode }: { block: Block; draft: FormDraft; mode: RenderMode }) {
  const { ft } = useFormText();
  const d = draft.design;
  const now = useNow(mode !== 'export' && Boolean(block.endsAt));
  if (!block.endsAt) return mode === 'editor' ? placeholder(ft('Countdown: choose an end date in the settings panel')) : null;
  const parts = countdownParts(block.endsAt, now);
  if (parts.done && mode !== 'editor') return block.onExpire === 'text' ? <p style={{ margin: 0, textAlign: block.align, color: d.textColor }}>{block.expiredText}</p> : null;
  const units: Array<[keyof typeof parts, string]> = [['days', ft('Days')], ['hours', ft('Hours')], ['minutes', ft('Minutes')], ['seconds', ft('Seconds')]];
  return (
    <div data-pixlpush-countdown={new Date(block.endsAt).toISOString()} style={{ display: 'grid', gap: 8, textAlign: block.align }}>
      {block.text && <span style={{ fontSize: 13, color: d.textColor }}>{block.text}</span>}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 8 }}>
        {units.map(([key, label]) => (
          <div key={key} style={{ padding: '8px 4px', borderRadius: 6, background: rgba(d.buttonBg, 8), textAlign: 'center' }}>
            <div data-unit={key} style={{ fontSize: 22, fontWeight: 700, color: d.headingColor, fontVariantNumeric: 'tabular-nums' }}>{String(parts[key]).padStart(2, '0')}</div>
            <div style={{ fontSize: 11, color: d.textColor }}>{label}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ---------- custom code ---------- */

/**
 * Custom HTML runs in a sandboxed iframe (scripts allowed, no same-origin access), so it can never
 * reach the dashboard's cookies, storage or styles. The frame reports its height to size itself.
 */
export function CodeFrame({ html, editor }: { html: string; editor: boolean }) {
  const { ft } = useFormText();
  const key = useId();
  const [height, setHeight] = useState(48);
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.data?.ppfFrame === key && typeof event.data.height === 'number') setHeight(Math.min(2000, Math.max(24, Math.ceil(event.data.height))));
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [key]);
  const doc = `<!doctype html><html><head><meta charset="utf-8"><base target="_blank"><style>html,body{margin:0;overflow:hidden}body{display:flow-root;font:14px/1.5 system-ui,sans-serif}</style></head><body>${html}<script>(function(){function s(){parent.postMessage({ppfFrame:${JSON.stringify(key)},height:document.body.scrollHeight},'*')}new ResizeObserver(s).observe(document.body);addEventListener('load',s);s()})()</script></body></html>`;
  return <iframe title={ft('Custom code')} scrolling="no" sandbox="allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox allow-modals allow-downloads" srcDoc={doc} style={{ display: 'block', width: '100%', height, border: 0, pointerEvents: editor ? 'none' : undefined }} />;
}

/* ---------- success ---------- */

function SuccessView({ draft, mode }: { draft: FormDraft; mode: RenderMode }) {
  const { ft } = useFormText();
  const d = draft.design;
  const s = draft.success;
  const headingColor = s.headingColor ?? d.headingColor;
  const textColor = s.textColor ?? d.textColor;
  const buttonColor = s.buttonColor ?? d.buttonBg;
  const edit = useContext(EditContext);
  if (s.mode === 'redirect') {
    return mode === 'export' ? null : (
      <div style={{ display: 'grid', gap: 8, textAlign: 'center', color: textColor }}>
        <strong style={{ color: headingColor, fontSize: 18 }}>{ft('After someone subscribes')}</strong>
        {s.redirectUrl && s.redirectUrl !== 'https://'
          ? <><span>{ft('People will go to this page:')}</span><strong style={{ wordBreak: 'break-all', color: buttonColor }}>{s.redirectUrl}</strong></>
          : <span>{ft('Add a page address in Settings. Until then, people will see your success page.')}</span>}
      </div>
    );
  }
  return (
    <div style={{ display: 'grid', gap: 12, textAlign: 'center' }}>
      <h2 style={{ margin: 0, fontSize: 24, color: headingColor }}>
        {edit ? <Editable value={s.heading} placeholder={ft('Heading')} onChange={(heading) => edit.success({ heading }, 'success.heading')} /> : s.heading}
      </h2>
      {edit
        ? <p style={{ margin: 0, color: textColor, whiteSpace: 'pre-line' }}><Editable value={s.text} multiline placeholder={ft('Add a message')} onChange={(text) => edit.success({ text }, 'success.text')} /></p>
        : s.text && <p style={{ margin: 0, color: textColor, whiteSpace: 'pre-line' }}>{s.text}</p>}
      {s.coupon && <div style={{ padding: '10px 16px', border: `2px dashed ${buttonColor}`, borderRadius: 6, fontSize: 20, fontWeight: 700, letterSpacing: '.08em', color: headingColor, fontFamily: 'monospace' }}>{s.coupon}</div>}
      {edit && s.buttonLabel.trim()
        ? <span style={{ ...buttonStyle(d), background: buttonColor, color: s.buttonText ?? d.buttonText }}><Editable value={s.buttonLabel} placeholder={ft('Button text')} onChange={(buttonLabel) => edit.success({ buttonLabel }, 'success.buttonLabel')} /></span>
        : s.buttonLabel.trim() && <a href={s.buttonUrl} {...(mode === 'editor' ? { tabIndex: -1 } : { target: '_blank', rel: 'noopener noreferrer' })} style={{ ...buttonStyle(d), background: buttonColor, color: s.buttonText ?? d.buttonText }}>{s.buttonLabel}</a>}
    </div>
  );
}
