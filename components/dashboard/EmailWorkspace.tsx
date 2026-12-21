"use client";

import { TableProgress, pagingBodySx } from "./TablePaging";
import { sameProject } from "@/lib/query";
import EmailPreviewDialog from "./EmailPreviewDialog";
import CloseEmailEditor, {
  EDITOR_DIRTY_KEY,
  EDITOR_SESSION_KEY,
} from "./CloseEmailEditor";
import Image from "next/image";
import EmailTranslationPanel from "./EmailTranslationPanel";
import EmailLanguageSettings from "./EmailLanguageSettings";
import { languageName } from "./EmailLanguageSettings";
import dragDropPreview from "../../assets/email-drag-drop-editor-preview.webp";
import simpleEditorPreview from "../../assets/email-simple-editor-preview.webp";
import KeyboardArrowDownRounded from "@mui/icons-material/KeyboardArrowDownRounded";
import ZoomInRounded from "@mui/icons-material/ZoomInRounded";
import ZoomOutRounded from "@mui/icons-material/ZoomOutRounded";
import PremiumWorkspaceTabs from "./PremiumWorkspaceTabs";
import { analyticsErrorCategory, trackEditorAction } from '@/lib/analytics/events';

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AddRounded,
  FormatAlignCenterRounded,
  FormatAlignLeftRounded,
  FormatAlignRightRounded,
  ArrowBackRounded,
  ArrowDownwardRounded,
  ArrowForwardRounded,
  ArrowUpwardRounded,
  AttachFileRounded,
  AutoAwesomeRounded,
  ContentCopyRounded,
  DeleteOutlineRounded,
  EditRounded,
  EmailRounded,
  FormatBoldRounded,
  FormatItalicRounded,
  FormatUnderlinedRounded,
  GridViewRounded,
  ImageRounded,
  InsertEmoticonRounded,
  LinkRounded,
  RedoRounded,
  SendRounded,
  SettingsRounded,
  StrikethroughSRounded,
  TextFieldsRounded,
  UndoRounded,
  CloseRounded,
  DragIndicatorRounded,
  AddPhotoAlternateRounded,
  RestartAltRounded,
  MenuRounded,
  ViewAgendaRounded,
  WidgetsRounded,
  ArticleRounded,
  ShoppingBagRounded,
  CollectionsRounded,
  RssFeedRounded,
  ShareRounded,
  VerticalAlignBottomRounded,
  ScheduleRounded,
  TranslateRounded,
} from "@mui/icons-material";
import {
  Box,
  Button,
  Card,
  Chip,
  Divider,
  IconButton,
  Menu,
  MenuItem,
  Paper,
  Select,
  Skeleton,
  Stack,
  Tab,
  Tabs,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
  Typography,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
} from "@mui/material";
import MailOutlineRounded from "@mui/icons-material/MailOutlineRounded";
import EmptyState, { listEmpty } from "./EmptyState";
import { renderToStaticMarkup } from "react-dom/server";
import {
  BlockDesign,
  SocialLink,
  sectionTextFeatures,
  socialNetworks,
} from "./BlockDesign";
import { reorderByInsertionIndex } from "./dragEmailOrdering";
import { compileEmailHtml, croppedCopyOf } from "./emailExport";
import SimpleEmailEditor from "@/components/dashboard/SimpleEmailEditor";
import TemplateSaveDialog from "@/components/dashboard/TemplateSaveDialog";
import DeleteConfirmDialog from "@/components/dashboard/DeleteConfirmDialog";
import { Toast } from "@/components/auth/AuthFeedback";
import { useActiveProject } from "@/hooks/projects/use-active-project";
import { useEmailSettings } from "@/hooks/projects/use-project-settings";
import DeliverabilityCheck from "./DeliverabilityCheck";
import { analyzeEmail, blocksSending, fromBackend } from "@/lib/deliverability";
import { emailApi } from "@/lib/projects/api";
import type { EmailCampaign, EmailTemplate } from "@/lib/projects/api";
import { finalizeReusableEmailConversion } from "@/lib/projects/email-conversion";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import SearchField from "./SearchField";
import { emailLanguageName, useEmailText } from "./emailI18n";

type TabId = "send" | "drafts" | "templates";
type Editor = "simple" | "drag";
type BlockType =
  | "navigation"
  | "hero"
  | "image"
  | "heading"
  | "text"
  | "button"
  | "divider"
  | "footer";
type Block = {
  id: number;
  type: BlockType;
  title: string;
  body: string;
  variant?: string;
  designHtml?: string;
  url?: string;
  imageSrc?: string;
  logoWidth?: number;
  logoAlt?: string;
  image?: Partial<typeof imageDefaults> & { height?: number; alt?: string };
  sectionStyle?: Partial<{
    primary: string;
    background: string;
    heading: string;
    text: string;
    padding: number;
    font: string;
    headingSize: number;
    textSize: number;
    lineHeight: number;
    imageWidth: number;
  }>;
};
type EmailItem = {
  id: string;
  name: string;
  subject: string;
  description: string;
  editor: Editor;
  kind: TabId;
  updated: string;
  content?: string;
  sourceLanguage?: string | null;
  translations?: Record<string, { subject: string; html: string }>;
  fallbackLanguage?: string | null;
  blocks?: Block[];
  style?: { primary: string; background: string; width: number };
};

const blockDefaults: Record<BlockType, Omit<Block, "id">> = {
  navigation: { type: "navigation", title: "About Products Contact", body: "" },
  hero: {
    type: "hero",
    title: "A fresh update for your audience",
    body: "Share your latest news, offer, or announcement with a clear message.",
  },
  image: { type: "image", title: "Upload image", body: "" },
  heading: { type: "heading", title: "Make every message count", body: "" },
  text: {
    type: "text",
    title: "Text block",
    body: "Write a helpful message for your audience.",
  },
  button: { type: "button", title: "Explore now", body: "" },
  divider: { type: "divider", title: "Divider", body: "" },
  footer: {
    type: "footer",
    title: "Thanks for being with us",
    body: "Unsubscribe · Privacy · Contact",
  },
};
type LibraryItem = { type: BlockType; label: string; description: string };
const dragCategories = [
  "Navigation",
  "Hero",
  "Sections",
  "Elements",
  "Content",
  "Special",
  "Products",
  "Gallery",
  "Blog and RSS",
  "Social and sharing",
  "Footer",
] as const;
type DragCategory = (typeof dragCategories)[number];
/** The saved builder state of a drag & drop email, as the editor's own types. */
const designOf = (design?: Record<string, unknown> | null) => ({
  ...(Array.isArray(design?.blocks)
    ? { blocks: design.blocks as Block[] }
    : {}),
  ...(design?.style && typeof design.style === "object"
    ? { style: design.style as EmailItem["style"] }
    : {}),
});
/**
 * Pictures wider or taller than 2000px are scaled down in the browser before upload: no email shows
 * them larger, and the server only converts images up to that size to WebP.
 */
async function shrinkForUpload(file: File): Promise<File> {
  if (file.type === "image/gif") return file; // would lose its animation
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) return file;
  const scale = Math.min(1, 2000 / Math.max(bitmap.width, bitmap.height));
  if (scale === 1) {
    bitmap.close();
    return file;
  }
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const type = file.type === "image/png" ? "image/png" : "image/jpeg"; // PNG keeps its transparency
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, type, 0.92),
  );
  return blob ? new File([blob], file.name, { type }) : file;
}
/** The editor that is open and the unsaved work in it, kept for the tab so a reload does not lose either. */
type EditorSession = {
  projectId: string;
  editor: Editor;
  kind: "drafts" | "templates";
  language: string;
  fallbackLanguage?: string | null;
  item: EmailItem | null;
  draft?: Partial<EmailItem>;
};
const readEditorSession = (): EditorSession | null => {
  try {
    return JSON.parse(sessionStorage.getItem(EDITOR_SESSION_KEY) || "null");
  } catch {
    return null;
  }
};
const writeEditorSession = (session: EditorSession | null) => {
  try {
    if (session)
      sessionStorage.setItem(EDITOR_SESSION_KEY, JSON.stringify(session));
    else {
      sessionStorage.removeItem(EDITOR_SESSION_KEY);
      sessionStorage.removeItem(EDITOR_DIRTY_KEY);
    }
  } catch {
    /* storage full or unavailable: the editor still works, it just will not survive a reload */
  }
  // The page paints a plain backdrop while an editor is being restored (see the script in the email page).
  if (!session) document.documentElement.removeAttribute("data-email-editor");
};
// Layout effects do not run on the server; this keeps React from warning about it there.
const useIsomorphicLayoutEffect =
  typeof window === "undefined" ? useEffect : useLayoutEffect;
const logoSizes = { sm: 80, md: 120, lg: 160, xl: 220 };
// Editor-only controls drawn on top of a framed image (never part of the exported email).
const imageTools = [
  ["replace", "Replace image", AddPhotoAlternateRounded],
  ["zoom-out", "Zoom out", ZoomOutRounded],
  ["zoom-in", "Zoom in", ZoomInRounded],
  ["reset", "Centre and reset zoom", RestartAltRounded],
  ["remove", "Delete image", DeleteOutlineRounded],
] as const;
let imageToolsHtml = "";
const imageOverlayHtml = (size: string) => {
  imageToolsHtml ||= imageTools
    .map(
      ([action, title, Icon]) =>
        `<span role="button" data-image-action="${action}" title="${title}" aria-label="${title}">${renderToStaticMarkup(<Icon style={{ width: 16, height: 16, fill: "currentColor" }} />)}</span>`,
    )
    .join("");
  return `<span data-image-tools="" contenteditable="false">${imageToolsHtml}</span><span data-image-size="" contenteditable="false">${size}</span>${["w", "e", "s", "sw", "se"].map((side) => `<span data-image-handle="${side}" contenteditable="false"></span>`).join("")}`;
};
const imageDefaults = {
  fit: "cover" as "cover" | "contain",
  x: 50,
  y: 50,
  zoom: 1,
  radius: 8,
};
const dragCategoryIcons: Record<DragCategory, typeof GridViewRounded> = {
  Navigation: MenuRounded,
  Hero: ImageRounded,
  Sections: ViewAgendaRounded,
  Elements: WidgetsRounded,
  Content: ArticleRounded,
  Special: AutoAwesomeRounded,
  Products: ShoppingBagRounded,
  Gallery: CollectionsRounded,
  "Blog and RSS": RssFeedRounded,
  "Social and sharing": ShareRounded,
  Footer: VerticalAlignBottomRounded,
};
const dragLibrary: Record<DragCategory, LibraryItem[]> = {
  Navigation: [
    {
      type: "navigation",
      label: "Logo",
      description: "Centered image logo only",
    },
    {
      type: "navigation",
      label: "Navigation",
      description: "Simple centered menu links",
    },
    {
      type: "navigation",
      label: "Logo + Navigation",
      description: "Logo with balanced menu links",
    },
    {
      type: "navigation",
      label: "Split logo navigation",
      description: "Logo in center with links on both sides",
    },
    {
      type: "navigation",
      label: "Logo + Button",
      description: "Brand mark with a compact CTA",
    },
    {
      type: "navigation",
      label: "Logo + Social links",
      description: "Brand mark with social icons",
    },
    {
      type: "navigation",
      label: "Newsletter header",
      description: "Logo and newsletter title",
    },
  ],
  Hero: [
    {
      type: "hero",
      label: "Standard hero",
      description: "Image, title, text, and CTA",
    },
    {
      type: "hero",
      label: "Extended hero",
      description: "Large product-style feature hero",
    },
    {
      type: "hero",
      label: "Title + image",
      description: "Headline with a focused visual",
    },
    {
      type: "hero",
      label: "Side-by-side image + text",
      description: "Two-column feature layout",
    },
    {
      type: "hero",
      label: "Image below text",
      description: "Short message with image support",
    },
    {
      type: "hero",
      label: "Offer hero",
      description: "Promotion block with strong CTA",
    },
  ],
  Sections: [
    {
      type: "hero",
      label: "Two column feature",
      description: "Balanced text and visual section",
    },
    {
      type: "hero",
      label: "Three benefit cards",
      description: "Highlight benefits in a compact row",
    },
    {
      type: "text",
      label: "Story section",
      description: "Long-form campaign copy section",
    },
    {
      type: "hero",
      label: "Announcement section",
      description: "Feature update with CTA",
    },
    {
      type: "divider",
      label: "Section divider",
      description: "Separate content areas cleanly",
    },
  ],
  Elements: [
    {
      type: "divider",
      label: "Spacer",
      description: "Add breathing room between blocks",
    },
    { type: "divider", label: "Divider", description: "Horizontal separator" },
    { type: "heading", label: "Title", description: "Large editable headline" },
    {
      type: "heading",
      label: "Title with button",
      description: "Headline paired with a CTA",
    },
    { type: "text", label: "Text", description: "Paragraph content block" },
    {
      type: "text",
      label: "Quote",
      description: "Short testimonial or highlighted quote",
    },
    { type: "button", label: "Button", description: "Single call-to-action" },
    {
      type: "button",
      label: "Two buttons",
      description: "Primary and secondary CTAs",
    },
    {
      type: "button",
      label: "Three buttons",
      description: "Compact multi-action row",
    },
  ],
  Content: [
    { type: "image", label: "Image", description: "Large image placeholder" },
    {
      type: "image",
      label: "Full width image",
      description: "Edge-to-edge content image",
    },
    { type: "hero", label: "Image + text", description: "Visual story block" },
    {
      type: "text",
      label: "Text card",
      description: "Readable text inside a clean card",
    },
    {
      type: "hero",
      label: "Feature spotlight",
      description: "Image, headline, copy, and CTA",
    },
  ],
  Special: [
    {
      type: "hero",
      label: "Countdown offer",
      description: "Urgency-driven promotion section",
    },
    {
      type: "text",
      label: "Coupon code",
      description: "Promocode style content block",
    },
    {
      type: "hero",
      label: "Survey invitation",
      description: "Invite subscribers to answer",
    },
    {
      type: "button",
      label: "Download CTA",
      description: "Action button for files or links",
    },
  ],
  Products: [
    {
      type: "hero",
      label: "Single product",
      description: "Product image, price, and CTA",
    },
    {
      type: "hero",
      label: "Product spotlight",
      description: "Premium offer layout",
    },
    {
      type: "hero",
      label: "Two product row",
      description: "Compact product comparison",
    },
    {
      type: "button",
      label: "Shop now button",
      description: "Commerce call-to-action",
    },
  ],
  Gallery: [
    {
      type: "image",
      label: "Single image",
      description: "One clean visual block",
    },
    {
      type: "hero",
      label: "Image grid",
      description: "Gallery-style visual collection",
    },
    {
      type: "image",
      label: "Tall image",
      description: "Portrait image placeholder",
    },
    {
      type: "hero",
      label: "Image with caption",
      description: "Visual plus supporting text",
    },
  ],
  "Blog and RSS": [
    {
      type: "hero",
      label: "Latest post",
      description: "Feature one article with CTA",
    },
    {
      type: "text",
      label: "Post summary",
      description: "Compact article preview copy",
    },
    {
      type: "hero",
      label: "RSS digest",
      description: "Multiple update style block",
    },
  ],
  "Social and sharing": [
    { type: "footer", label: "Social links", description: "Social icon row" },
    {
      type: "text",
      label: "Share prompt",
      description: "Ask readers to share the email",
    },
    {
      type: "hero",
      label: "Community invite",
      description: "Invite people to follow your brand",
    },
  ],
  Footer: [
    {
      type: "footer",
      label: "Centered footer",
      description: "Centered legal and brand details",
    },
    {
      type: "footer",
      label: "Footer",
      description: "Address and unsubscribe area",
    },
    {
      type: "footer",
      label: "Aligned footer",
      description: "Logo, text, and social row",
    },
    {
      type: "footer",
      label: "Footer + navigation",
      description: "Footer with menu links",
    },
    {
      type: "footer",
      label: "Footer + app download",
      description: "App store buttons and socials",
    },
    {
      type: "footer",
      label: "Social footer",
      description: "Footer with social link row",
    },
    {
      type: "footer",
      label: "Compact footer",
      description: "Small required footer content",
    },
  ],
};
export default function EmailWorkspace() {
  const { et } = useEmailText();
  const { active: activeProject } = useActiveProject();
  const queryClient = useQueryClient();
  const router = useRouter();
  const searchParams = useSearchParams();
  const highlightedId = searchParams.get("highlight");
  const requestedCreate = searchParams.get("create");
  const shouldOpenChoice =
    requestedCreate === "template" || requestedCreate === "campaign";
  const requestedKind: "drafts" | "templates" =
    requestedCreate === "template" ? "templates" : "drafts";
  const requestedTab = searchParams.get("tab");
  const [items, setItems] = useState<EmailItem[]>([]);
  const [tab, setTab] = useState<TabId>(
    requestedTab === "send" ||
      requestedTab === "drafts" ||
      requestedTab === "templates"
      ? requestedTab
      : "templates",
  );
  const [query, setQuery] = useState("");
  // What the server was last asked for; the list is also filtered on `query` at once from what is loaded.
  const [appliedQuery, setAppliedQuery] = useState("");
  const [view, setView] = useState<"list" | "choice" | "editor">(
    shouldOpenChoice ? "choice" : "list",
  );
  const [kind, setKind] = useState<"drafts" | "templates">(requestedKind);
  const [editor, setEditor] = useState<Editor>("simple");
  const [creationLanguage, setCreationLanguage] = useState("en");
  const [creationFallbackLanguage, setCreationFallbackLanguage] = useState<string | null>(null);
  const [active, setActive] = useState<EmailItem | null>(null);
  // --- An open editor survives a page reload ------------------------------------------------------------
  // What is open, and the unsaved work in it, live in sessionStorage. On load the workspace reads that back
  // before the first paint, so the user lands in the editor exactly where they were, not on the list.
  const [restored, setRestored] = useState(false);
  const editorSession = useRef<EditorSession | null>(null);
  // The item a reload reopened: saved item + unsaved work. It must not be stored as the saved item, or
  // discarding the unsaved work after the reload would have nothing to go back to.
  const restoredActive = useRef<EmailItem | null | undefined>(undefined);
  useIsomorphicLayoutEffect(() => {
    const session = readEditorSession();
    if (session && !shouldOpenChoice) {
      editorSession.current = session;
      setKind(session.kind);
      setEditor(session.editor);
      setCreationLanguage(session.language);
      setCreationFallbackLanguage(session.fallbackLanguage ?? null);
      // the unsaved work is laid over the item it was opened from; a brand-new email has no item yet
      restoredActive.current =
        session.draft || session.item
          ? ({
              id: `email-${Date.now()}`,
              name: "",
              subject: "",
              description: "",
              updated: "",
              ...session.item,
              ...session.draft,
              editor: session.editor,
              kind: session.kind,
            } as EmailItem)
          : null;
      setActive(restoredActive.current);
      setView("editor");
    }
    setRestored(true);
  }, []);
  useEffect(() => {
    if (!restored || !shouldOpenChoice) return;
    setActive(null);
    setKind(requestedKind);
    setView("choice");
  }, [requestedKind, restored, shouldOpenChoice]);
  useEffect(() => {
    if (!restored) return;
    if (view !== "editor") {
      editorSession.current = null;
      writeEditorSession(null);
      return;
    }
    // Another project's editor must not open here; until the project is known, what is stored is left alone.
    if (!activeProject?.id) return;
    if (
      editorSession.current &&
      editorSession.current.projectId !== activeProject.id
    ) {
      setActive(null);
      setView("list");
      return;
    }
    editorSession.current = {
      projectId: activeProject.id,
      editor,
      kind,
      language: creationLanguage,
      fallbackLanguage: creationFallbackLanguage,
      item:
        active === restoredActive.current
          ? (editorSession.current?.item ?? null)
          : active,
      draft: editorSession.current?.draft,
    };
    writeEditorSession(editorSession.current);
  }, [
    restored,
    view,
    editor,
    kind,
    creationLanguage,
    creationFallbackLanguage,
    active,
    activeProject?.id,
  ]);
  // The editors report their unsaved state here. It goes to storage only: putting it in React state would
  // re-render (and for the drag editor remount) the editor on every keystroke.
  const rememberDraft = (draft: Partial<EmailItem>) => {
    if (!editorSession.current) return;
    editorSession.current = { ...editorSession.current, draft };
    writeEditorSession(editorSession.current);
  };
  const [notice, setNotice] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<EmailItem | null>(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [toast, setToast] = useState<{
    message: string;
    severity: "success" | "error";
  } | null>(null);
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(""), 2600);
    return () => window.clearTimeout(timer);
  }, [notice]);
  const templatesQuery = useQuery({
    queryKey: ["email", "templates", activeProject?.id, appliedQuery],
    // New search: the current rows stay (dimmed) until the results arrive.
    placeholderData: sameProject(activeProject?.id),
    queryFn: () =>
      emailApi.templates.list(activeProject!.id, {
        page: 1,
        limit: 25,
        search: appliedQuery,
        category: "template",
      }),
    enabled: Boolean(activeProject?.id),
  });
  const draftsQuery = useQuery({
    queryKey: ["email", "campaigns", activeProject?.id, "draft", appliedQuery],
    // New search: the current rows stay (dimmed) until the results arrive.
    placeholderData: sameProject(activeProject?.id),
    queryFn: () =>
      emailApi.campaigns.list(activeProject!.id, {
        tab: "draft",
        page: 1,
        limit: 25,
        search: appliedQuery,
      }),
    enabled: Boolean(activeProject?.id),
  });
  const sentQuery = useQuery({
    queryKey: ["email", "campaigns", activeProject?.id, "sent", appliedQuery],
    // New search: the current rows stay (dimmed) until the results arrive.
    placeholderData: sameProject(activeProject?.id),
    queryFn: () =>
      emailApi.campaigns.list(activeProject!.id, {
        tab: "sent",
        page: 1,
        limit: 25,
        search: appliedQuery,
      }),
    enabled: Boolean(activeProject?.id),
  });
  const formatUpdated = (value?: string) =>
    value
      ? `Updated ${new Date(value).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}`
      : "—";
  const apiItems = useMemo<EmailItem[]>(
    () => [
      ...(sentQuery.data?.items ?? []).map((item: EmailCampaign) => ({
        id: item.id,
        name: item.name,
        subject: item.template?.subject ?? "",
        description: item.template?.previewText ?? "",
        editor:
          item.template?.editor === "drag_drop"
            ? ("drag" as const)
            : ("simple" as const),
        kind: "send" as const,
        updated: formatUpdated(item.updatedAt),
      })),
      ...(draftsQuery.data?.items ?? []).map((item: EmailCampaign) => ({
        id: item.id,
        name: item.name,
        subject: item.template?.subject ?? "",
        description: item.template?.previewText ?? "",
        editor:
          item.template?.editor === "drag_drop"
            ? ("drag" as const)
            : ("simple" as const),
        kind: "drafts" as const,
        updated: formatUpdated(item.updatedAt),
      })),
      ...(templatesQuery.data?.items ?? []).map((item: EmailTemplate) => ({
        id: item.id,
        name: item.name,
        subject: item.subject,
        description: item.previewText ?? "",
        editor:
          item.editor === "drag_drop" ? ("drag" as const) : ("simple" as const),
        kind: "templates" as const,
        updated: formatUpdated(item.updatedAt),
      })),
    ],
    [draftsQuery.data, sentQuery.data, templatesQuery.data],
  );
  useEffect(() => {
    if (
      activeProject?.id &&
      !templatesQuery.isFetching &&
      !draftsQuery.isFetching &&
      !sentQuery.isFetching
    ) {
      setItems(apiItems);
    }
  }, [
    activeProject?.id,
    apiItems,
    draftsQuery.isFetching,
    sentQuery.isFetching,
    templatesQuery.isFetching,
  ]);
  const visible = useMemo(
    () =>
      items.filter(
        (item) =>
          item.kind === tab &&
          `${item.name} ${item.subject} ${item.description}`
            .toLowerCase()
            .includes(query.toLowerCase()),
      ),
    [items, tab, query],
  );
  const activeListQuery =
    tab === "templates"
      ? templatesQuery
      : tab === "drafts"
        ? draftsQuery
        : sentQuery;
  // isPending, not isLoading: before the Project is known the query has not started, and that is still loading,
  // not an empty list.
  const isListLoading =
    activeListQuery.isPending ||
    (activeListQuery.isFetching && !activeListQuery.data);
  // Rows on screen while a search or refresh loads: kept dimmed under the progress bar.
  const isListRefreshing = !isListLoading && activeListQuery.isFetching;
  useEffect(() => {
    if (!highlightedId || !visible.some((item) => item.id === highlightedId))
      return;
    const frame = window.requestAnimationFrame(() => {
      const row = Array.from(
        document.querySelectorAll<HTMLElement>("[data-email-id]"),
      ).find((element) => element.dataset.emailId === highlightedId);
      row?.scrollIntoView({
        block: "center",
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "auto"
          : "smooth",
      });
    });
    const timer = window.setTimeout(
      () => router.replace(`/dashboard/email?tab=${tab}`, { scroll: false }),
      4600,
    );
    return () => {
      window.cancelAnimationFrame(frame);
      window.clearTimeout(timer);
    };
  }, [highlightedId, router, tab, visible]);
  // Loading rows stand in for the rows that were there (two on a first load, the height of the empty state).
  const placeholders = useRef(2);
  if (!isListLoading)
    placeholders.current = Math.min(Math.max(visible.length, 2), 10);
  const tabCounts = sentQuery.data?.tabCounts;
  const start = (nextKind: "drafts" | "templates") => {
    setToast(null);
    setKind(nextKind);
    setActive(null);
    setView("choice");
  };
  const open = async (item: EmailItem) => {
    // A list-action toast belongs to the list action that created it. Do not
    // carry it into a newly opened editor or show it again when the editor is
    // later discarded.
    setToast(null);
    setKind(item.kind === "templates" ? "templates" : "drafts");
    setEditor(item.editor);
    setActive(item);
    setView("editor");
    if (!activeProject?.id) return;
    try {
      if (item.kind === "templates") {
        const detail = await emailApi.templates.get(activeProject.id, item.id);
        setActive(
          (current) =>
            current && {
              ...current,
              id: detail.id,
              name: detail.name || current.name,
              subject: detail.subject || current.subject,
              description: detail.previewText ?? current.description,
              content: detail.html ?? detail.text ?? current.content,
              sourceLanguage: detail.sourceLanguage ?? current.sourceLanguage,
              translations: detail.translations ?? current.translations,
              fallbackLanguage: detail.fallbackLanguage ?? current.fallbackLanguage,
              ...designOf(detail.design),
            },
        );
      } else {
        const detail = await emailApi.campaigns.get(activeProject.id, item.id);
        setActive(
          (current) =>
            current && {
              ...current,
              id: detail.id,
              name: detail.name || current.name,
              subject: detail.template?.subject ?? current.subject,
              description: detail.template?.previewText ?? current.description,
              content:
                detail.template?.html ??
                detail.template?.text ??
                current.content,
              sourceLanguage:
                detail.template?.sourceLanguage ?? current.sourceLanguage,
              translations:
                detail.template?.translations ?? current.translations,
              fallbackLanguage:
                detail.template?.fallbackLanguage ?? current.fallbackLanguage,
              ...designOf(detail.template?.design),
            },
        );
      }
    } catch (cause) {
      setToast({
        message:
          cause instanceof Error
            ? cause.message
            : et("Could not load the email for editing."),
        severity: "error",
      });
    }
  };
  const save = (item: EmailItem, message: string) => {
    const convertedDraftId =
      active?.kind === "drafts" &&
      item.kind === "templates" &&
      active.id !== item.id
        ? active.id
        : null;
    setItems((current) => [
      item,
      ...current.filter(
        (entry) => entry.id !== item.id && entry.id !== convertedDraftId,
      ),
    ]);
    setTab(item.kind);
    setView("list");
    setNotice(message);
    router.replace(`/dashboard/email?tab=${item.kind}`, { scroll: false });
    queryClient.invalidateQueries({ queryKey: ["email"] });
  };
  const duplicate = async (item: EmailItem) => {
    if (!activeProject?.id) {
      setToast({ message: et("The project is not ready."), severity: "error" });
      return;
    }
    setActionLoading(true);
    try {
      let copy: EmailItem;
      if (item.kind === "templates") {
        const template = await emailApi.templates.duplicate(
          activeProject.id,
          item.id,
        );
        copy = {
          ...item,
          id: template.id,
          name: template.name || `${item.name} copy`,
          subject: template.subject || item.subject,
          updated: et("Updated just now"),
        };
      } else if (item.kind === "drafts") {
        const draft = await emailApi.campaigns.get(activeProject.id, item.id);
        const campaign = await emailApi.campaigns.create(activeProject.id, {
          name: `${draft.name} copy`,
          content: {
            subject: draft.template?.subject || item.subject,
            html:
              draft.template?.html ||
              draft.template?.text ||
              item.content ||
              "",
            sourceLanguage: draft.template?.sourceLanguage ?? item.sourceLanguage,
            translations: Object.fromEntries(
              Object.entries(draft.template?.translations || {}).map(
                ([code, value]) => [
                  code,
                  {
                    subject: value.subject,
                    html: value.html,
                  },
                ],
              ),
            ),
            fallbackLanguage: draft.template?.fallbackLanguage ?? item.fallbackLanguage,
          },
        });
        copy = {
          ...item,
          id: campaign.id,
          name: campaign.name,
          subject: campaign.template?.subject || item.subject,
          updated: et("Updated just now"),
        };
      } else {
        setToast({
          message: et("Sent campaigns cannot be duplicated."),
          severity: "error",
        });
        return;
      }
      setItems((current) => [copy, ...current]);
      setToast({
        message: et("Email duplicated successfully."),
        severity: "success",
      });
      queryClient.invalidateQueries({ queryKey: ["email"] });
    } catch (cause) {
      setToast({
        message:
          cause instanceof Error
            ? cause.message
            : et("Could not duplicate the email."),
        severity: "error",
      });
    } finally {
      setActionLoading(false);
    }
  };
  const discardEditor = () => {
    // Discarding an editor is not a delete action. Clear any old list toast so
    // a previous "deleted successfully" message cannot reappear here.
    setToast(null);
    if (active?.id.startsWith("email-")) {
      setItems((current) => current.filter((entry) => entry.id !== active.id));
    }
    setActive(null);
    setView("list");
    if (shouldOpenChoice) {
      router.replace("/dashboard/email", { scroll: false });
    }
  };
  const remove = (item: EmailItem) => setDeleteTarget(item);
  const confirmRemove = async () => {
    if (!deleteTarget || !activeProject?.id) return;
    setActionLoading(true);
    try {
      if (deleteTarget.kind === "templates") {
        await emailApi.templates.delete(activeProject.id, deleteTarget.id);
      } else {
        await emailApi.campaigns.delete(activeProject.id, deleteTarget.id);
      }
      setItems((current) =>
        current.filter((entry) => entry.id !== deleteTarget.id),
      );
      if (active?.id === deleteTarget.id) {
        setActive(null);
        setView("list");
      }
      setDeleteTarget(null);
      setToast({ message: et(deleteTarget.kind === "templates" ? "Reusable email deleted successfully." : "Email deleted successfully."), severity: "success" });
      queryClient.invalidateQueries({ queryKey: ["email"] });
      queryClient.invalidateQueries({ queryKey: ["projects", activeProject.id, "journey-email-templates"] });
      queryClient.invalidateQueries({ queryKey: ["projects", activeProject.id, "journey-email-template-details"] });
    } catch (cause) {
      setToast({
        message:
          cause instanceof Error
            ? cause.message
            : et("Could not delete the email."),
        severity: "error",
      });
    } finally {
      setActionLoading(false);
    }
  };
  if (view === "choice")
    return (
      <ChoiceScreen
        kind={kind}
        items={items}
        projectId={activeProject?.id || ""}
        onBack={() => {
          setView("list");
          if (shouldOpenChoice) {
            router.replace("/dashboard/email", { scroll: false });
          }
        }}
        onChoose={(next, language, fallbackLanguage) => {
          setCreationLanguage(language);
          setCreationFallbackLanguage(fallbackLanguage);
          setEditor(next);
          setView("editor");
        }}
        onTemplate={open}
      />
    );
  if (view === "editor")
    return (
      <>
        {notice && (
          <Paper className="email-toast" elevation={4}>
            {notice}
          </Paper>
        )}
        {editor === "simple" ? (
          <SimpleEmailEditor
            item={active as (EmailItem & { editor: "simple" }) | null}
            kind={kind}
            projectId={activeProject?.id || ""}
            language={creationLanguage}
            onClose={discardEditor}
            onSave={save}
            onNotice={setNotice}
            onDraftChange={rememberDraft}
          />
        ) : (
          <DragEditor
            // remount once the saved design has loaded: the editor reads it only on mount
            key={`${active?.id ?? "new"}:${active?.blocks ? "loaded" : "blank"}`}
            item={active}
            kind={kind}
            projectId={activeProject?.id || ""}
            language={creationLanguage}
            onClose={discardEditor}
            onSave={save}
            onNotice={setNotice}
            onDraftChange={rememberDraft}
          />
        )}
      </>
    );
  return (
    <Stack gap={2.5} className="email-workspace">
      {notice && (
        <Paper className="email-toast" elevation={4}>
          {notice}
        </Paper>
      )}
      <Stack
        direction={{ xs: "column", md: "row" }}
        justifyContent="flex-end"
        alignItems={{ md: "center" }}
        gap={2}
      >
        <Stack direction="row" gap={1}>
          <Button
            variant="contained"
            startIcon={<AddRounded />}
            onClick={() => start("drafts")}
          >
            {et("Create email campaign")}
          </Button>
          <Button
            variant="outlined"
            startIcon={<GridViewRounded />}
            onClick={() => start("templates")}
          >
            {et("Create reusable email")}
          </Button>
        </Stack>
      </Stack>
      <PremiumWorkspaceTabs
        value={tab}
        ariaLabel={et("Email workspace")}
        className="premium-workspace-tabs-spaced"
        onChange={(nextTab) => {
          setTab(nextTab);
          void queryClient.invalidateQueries({
            queryKey: ["email"],
            refetchType: "active",
          });
        }}
        options={[
          {
            value: "send",
            label: et("Send"),
            icon: SendRounded,
            count: tabCounts?.send ?? sentQuery.data?.total ?? 0,
          },
          {
            value: "drafts",
            label: et("Drafts"),
            icon: EditRounded,
            count: tabCounts?.drafts ?? draftsQuery.data?.total ?? 0,
          },
          {
            value: "templates",
            label: et("Reusable Emails"),
            icon: GridViewRounded,
            count: templatesQuery.data?.total ?? 0,
          },
        ]}
      />
      <Card className="saas-card data-panel email-data-panel email-table-panel">
        <Stack
          direction={{ xs: "column", sm: "row" }}
          justifyContent="space-between"
          alignItems={{ sm: "center" }}
          gap={2}
        >
          <Box>
            <Typography variant="h3">
              {tab === "templates"
                ? et("Reusable Emails")
                : tab === "drafts"
                  ? et("Draft emails")
                  : et("Sent campaigns")}
            </Typography>
            <Typography color="text.secondary" fontSize="var(--fs-12)">
              {tab === "templates"
                ? et("Reusable email content ready for your next campaign.")
                : tab === "drafts"
                  ? et("Continue editing saved email drafts.")
                  : et("Track delivery and engagement for sent email campaigns.")}
            </Typography>
          </Box>
          <Stack direction="row" gap={1} className="data-toolbar email-toolbar">
            <SearchField
              value={query}
              onChange={setQuery}
              onSearch={setAppliedQuery}
              placeholder={et("Search by name, subject or message")}
            />
            <Select
              size="small"
              defaultValue="recent"
              className="filter-select"
            >
              <MenuItem value="recent">{et("Recently updated")}</MenuItem>
              <MenuItem value="name">{et("Name")}</MenuItem>
            </Select>
          </Stack>
        </Stack>
        <Box className="reusable-table-wrap" sx={{ position: "relative" }}>
          <TableProgress show={isListRefreshing} />
          <Table size="small" className="users-table email-shared-table">
            <TableHead>
              <TableRow>
                <TableCell>{et("Email name")}</TableCell>
                <TableCell>{et("Subject")}</TableCell>
                <TableCell>{et("Message")}</TableCell>
                <TableCell>{et("Editor")}</TableCell>
                <TableCell>{et("Updated")}</TableCell>
                <TableCell>{et("Status")}</TableCell>
                <TableCell align="right">{et("Sends")}</TableCell>
                <TableCell align="right">{et("Opens")}</TableCell>
                <TableCell align="right" />
              </TableRow>
            </TableHead>
            <TableBody sx={pagingBodySx(isListRefreshing)}>
              {isListLoading
                ? Array.from({ length: placeholders.current }, (_, index) => (
                    <TableRow
                      key={`email-skeleton-${index}`}
                      sx={{ height: 55 }}
                    >
                      {Array.from({ length: 9 }, (_, cell) => (
                        <TableCell key={cell}>
                          <Skeleton
                            variant="rounded"
                            height={cell === 0 ? 30 : 20}
                          />
                        </TableCell>
                      ))}
                    </TableRow>
                  ))
                : visible.map((item) => (
                    <EmailTableRow
                      key={item.id}
                      item={item}
                      highlighted={item.id === highlightedId}
                      onEdit={() => open(item)}
                      onDuplicate={() => duplicate(item)}
                      onDelete={() => remove(item)}
                    />
                  ))}
            </TableBody>
          </Table>
          {!isListLoading && !visible.length && (
            <EmptyState
              size="compact"
              {...listEmpty({
                icon: <MailOutlineRounded />,
                noun: "emails",
                description: et("Emails you create appear here."),
                search: appliedQuery,
                onClear: () => {
                  setQuery("");
                  setAppliedQuery("");
                },
              })}
            />
          )}
        </Box>
        <Stack
          direction="row"
          justifyContent="space-between"
          alignItems="center"
          className="table-footer"
        >
          <Typography color="text.secondary" fontSize="var(--fs-12)">
            {isListLoading
              ? et("Loading emails…")
              : `${visible.length} ${visible.length === 1 ? "Ergebnis" : "Ergebnisse"}`}
            {tab === "templates" ? ` · ${et("reusable emails")}` : ""}
          </Typography>
          <Stack direction="row" alignItems="center" gap={1}>
            <Typography color="text.secondary" fontSize="var(--fs-12)">
              {et("Rows")}
            </Typography>
            <Select
              size="small"
              defaultValue={25}
              className="rows-select compact"
            >
              <MenuItem value={25}>25</MenuItem>
            </Select>
            <Button size="small" disabled>
              {et("Previous")}
            </Button>
            <Button size="small" variant="contained">
              {et("Next")}
            </Button>
          </Stack>
        </Stack>
      </Card>
      <DeleteConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        loading={actionLoading}
        onConfirm={confirmRemove}
        title={et("Are you sure you want to delete this email?")}
        description={deleteTarget?.kind === "templates"
          ? et("This reusable email will be hidden from your workspace. Existing journeys and sends keep their content, and platform admins retain its details.")
          : et("This email and its saved content will be permanently removed.")}
      />
      <Toast
        message={toast?.message ?? null}
        severity={toast?.severity}
        onClose={() => setToast(null)}
      />
    </Stack>
  );
}
function EmailTableRow({
  item,
  highlighted,
  onEdit,
  onDuplicate,
  onDelete,
}: {
  item: EmailItem;
  highlighted?: boolean;
  onEdit: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
}) {
  const { et } = useEmailText();
  return (
    <TableRow
      hover
      data-email-id={item.id}
      className={highlighted ? "is-highlighted" : undefined}
      onClick={item.kind === "templates" ? onEdit : undefined}
      sx={item.kind === "templates" ? { cursor: "pointer" } : undefined}
    >
      <TableCell>
        <Typography
          component="button"
          type="button"
          fontSize="var(--fs-12)"
          fontWeight={500}
          onClick={(event) => {
            event.stopPropagation();
            onEdit();
          }}
          sx={{
            display: "block",
            p: 0,
            border: 0,
            background: "transparent",
            color: "inherit",
            font: "inherit",
            textAlign: "left",
            cursor: "pointer",
            "&:hover": { color: "#4775de", textDecoration: "underline" },
          }}
          aria-label={`${et("Open")} ${item.name}`}
        >
          {item.name}
        </Typography>
        <Typography color="text.secondary" fontSize="var(--fs-12)">
          {item.kind === "templates"
            ? et("Reusable email")
            : item.kind === "drafts"
              ? et("Email draft")
              : et("Email campaign")}
        </Typography>
      </TableCell>
      <TableCell>
        <Typography fontSize="var(--fs-12)" noWrap>
          {item.subject || "—"}
        </Typography>
      </TableCell>
      <TableCell sx={{ maxWidth: 260 }}>
        <Typography fontSize="var(--fs-12)" noWrap>
          {item.description}
        </Typography>
      </TableCell>
      <TableCell>
        <Typography color="text.secondary" fontSize="var(--fs-12)">
          {item.editor === "drag" ? et("Drag & drop") : et("Simple")}
        </Typography>
      </TableCell>
      <TableCell>
        <Typography color="text.secondary" fontSize="var(--fs-12)">
          {item.updated.replace("Edited ", "")}
        </Typography>
      </TableCell>
      <TableCell>
        <Chip
          label={
            item.kind === "templates"
              ? et("Reusable email")
              : item.kind === "drafts"
                ? et("Draft")
                : et("Sent")
          }
          size="small"
          className={
            item.kind === "send"
              ? "active-chip"
              : item.kind === "drafts"
                ? "warning-chip"
                : "neutral-chip"
          }
        />
      </TableCell>
      <TableCell align="right">
        <Typography color="text.secondary" fontSize="var(--fs-12)">
          {item.kind === "send" ? "125.4K" : "—"}
        </Typography>
      </TableCell>
      <TableCell align="right">
        <Typography color="text.secondary" fontSize="var(--fs-12)">
          {item.kind === "send" ? "42.8%" : "—"}
        </Typography>
      </TableCell>
      <TableCell align="right">
        <Stack
          direction="row"
          justifyContent="flex-end"
          className="table-row-actions email-table-row-actions"
          onClick={(event) => event.stopPropagation()}
        >
          <IconButton
            size="small"
            className="edit-action"
            onClick={onEdit}
            aria-label={`${et("Edit")} ${item.name}`}
          >
            <EditRounded fontSize="small" />
          </IconButton>
          <IconButton
            size="small"
            className="duplicate-action"
            onClick={onDuplicate}
            aria-label={`${et("Duplicate")} ${item.name}`}
          >
            <ContentCopyRounded fontSize="small" />
          </IconButton>
          <IconButton
            size="small"
            className="delete-action"
            onClick={onDelete}
            aria-label={`${et("Delete")} ${item.name}`}
          >
            <DeleteOutlineRounded fontSize="small" />
          </IconButton>
        </Stack>
      </TableCell>
    </TableRow>
  );
}

function ChoiceScreen({
  kind,
  items,
  projectId,
  onBack,
  onChoose,
  onTemplate,
}: {
  kind: "drafts" | "templates";
  items: EmailItem[];
  projectId: string;
  onBack: () => void;
  onChoose: (editor: Editor, language: string, fallbackLanguage: string | null) => void;
  onTemplate: (item: EmailItem) => void;
}) {
  const { german, et } = useEmailText();
  const [tab, setTab] = useState(0);
  const isReusableEmail = kind === "templates";
  const [languageOpen, setLanguageOpen] = useState(false);
  const [pendingEditor, setPendingEditor] = useState<Editor | null>(null);
  const [language, setLanguage] = useState("en");
  const [rememberLanguage, setRememberLanguage] = useState(false);
  const languagesQuery = useQuery({
    queryKey: ["email", "languages", projectId],
    queryFn: () => emailApi.languages.get(projectId),
    enabled: Boolean(projectId),
  });
  const languageOptions = languagesQuery.data?.languages?.length
    ? languagesQuery.data.languages
    : Object.entries({
        en: "English",
        ar: "Arabic",
        fr: "French",
        de: "German",
        es: "Spanish",
        id: "Indonesian",
        ru: "Russian",
        tr: "Turkish",
        pt: "Portuguese",
        ko: "Korean",
        ja: "Japanese",
        fa: "Persian",
        th: "Thai",
        vi: "Vietnamese",
        it: "Italian",
      }).map(([code, name]) => ({ code, name }));
  const chooseEditor = (next: Editor) => {
    if (languagesQuery.isLoading) {
      setPendingEditor(next);
      return;
    }
    if (
      languagesQuery.data?.defaultLanguageEnabled &&
      languagesQuery.data.defaultLanguage
    ) {
      // The project default is a delivery policy, not a per-email override.
      // Keep the override empty so a later project-default change applies to this email too.
      onChoose(next, languagesQuery.data.defaultLanguage, null);
      return;
    }
    setPendingEditor(next);
    setLanguage("en");
    setRememberLanguage(false);
    setLanguageOpen(true);
  };
  useEffect(() => {
    if (!pendingEditor || languagesQuery.isLoading || !languagesQuery.data)
      return;
    if (
      languagesQuery.data.defaultLanguageEnabled &&
      languagesQuery.data.defaultLanguage
    ) {
      const next = pendingEditor;
      setPendingEditor(null);
      onChoose(next, languagesQuery.data.defaultLanguage, null);
    }
  }, [languagesQuery.data, languagesQuery.isLoading, onChoose, pendingEditor]);
  const continueWithLanguage = async () => {
    if (!pendingEditor) return;
    if (rememberLanguage && projectId) {
      try {
        await emailApi.languages.setDefault(projectId, {
          enabled: true,
          language,
        });
      } catch {
        onChoose(pendingEditor, language, null);
        setLanguageOpen(false);
        setPendingEditor(null);
        return;
      }
    }
    const next = pendingEditor;
    setLanguageOpen(false);
    setPendingEditor(null);
    onChoose(next, language, null);
  };
  return (
    <Box className="email-flow">
      <Stack
        direction="row"
        justifyContent="space-between"
        alignItems="center"
        sx={{ mb: 2 }}
      >
        <Button
          startIcon={<ArrowBackRounded />}
          onClick={onBack}
          className="group-back-button"
        >
          {et("Back to reusable emails")}
        </Button>
        <Typography color="text.secondary" fontSize="var(--fs-12)">
          <b>{et("Design email")}</b> &nbsp;/&nbsp; {et("Details")} &nbsp;/&nbsp; {et("Schedule")}
        </Typography>
      </Stack>
      <Card className="email-choice-intro">
        <Chip
          label={et(isReusableEmail ? "New reusable email" : "New campaign setup")}
          icon={<AutoAwesomeRounded />}
        />
        <Typography variant="h2" sx={{ mt: 1.5 }}>
          {et("Choose your email editor")}
        </Typography>
        <Typography color="text.secondary">
          {et("Start with a focused writing editor, build a visual layout with blocks, or reuse a saved reusable email.")}
        </Typography>
        <Box className="campaign-progress">
          <span className="active">{et("Design")}</span>
          <i />
          <span>{et("Details")}</span>
          <i />
          <span>{et("Schedule")}</span>
        </Box>
      </Card>
      <Tabs value={tab} onChange={(_, value) => setTab(value)} sx={{ mt: 2 }}>
        <Tab label={et("Start from scratch")} />
        <Tab label={et("Templates")} />
      </Tabs>
      {tab === 0 ? (
        <Stack direction={{ xs: "column", md: "row" }} gap={2} sx={{ mt: 2 }}>
          <EditorChoice editor="drag" onChoose={chooseEditor} />
          <EditorChoice editor="simple" onChoose={chooseEditor} />
        </Stack>
      ) : (
        <Stack gap={1.5} sx={{ mt: 2 }}>
          {items
            .filter((item) => item.kind === "templates")
            .map((item) => (
              <Button
                className="saved-template"
                key={item.id}
                onClick={() => onTemplate(item)}
              >
                <Box className="email-thumb">
                  <Box />
                  <Box />
                  <Box />
                </Box>
                <Box sx={{ flex: 1, textAlign: "left" }}>
                  <Typography fontWeight={600}>{item.name}</Typography>
                  <Typography color="text.secondary" fontSize="var(--fs-12)">
                    {item.description}
                  </Typography>
                </Box>
                <ArrowForwardRounded />
              </Button>
            ))}
        </Stack>
      )}
      <Dialog
        open={languageOpen}
        onClose={() => setLanguageOpen(false)}
        maxWidth="xs"
        fullWidth
        className="email-language-dialog"
      >
        <DialogTitle>
          <Typography
            color="primary"
            fontSize="var(--fs-12)"
            fontWeight={500}
            letterSpacing=".16em"
          >
            {et("EMAIL LANGUAGE")}
          </Typography>
          <Typography variant="h2" fontSize="var(--fs-20)" sx={{ mt: 1 }}>
            {et("Choose language to start")}
          </Typography>
        </DialogTitle>
        <DialogContent>
          <Typography color="text.secondary" fontSize="var(--fs-12)">
            {et("The editor will open in this language first, and AI translation will use it as an available editor version.")}
          </Typography>
          <Typography fontSize="var(--fs-12)" fontWeight={500} sx={{ mt: 2, mb: 0.75 }}>
            {et("Create email in")}
          </Typography>
          <Select
            fullWidth
            size="small"
            value={language}
            onChange={(event) => setLanguage(String(event.target.value))}
          >
            {languageOptions.map((option) => (
              <MenuItem key={option.code} value={option.code}>
                {emailLanguageName(option.code, german)}
              </MenuItem>
            ))}
          </Select>
          <Box
            className="email-language-default"
            onClick={() => setRememberLanguage((value) => !value)}
          >
            <input
              type="checkbox"
              checked={rememberLanguage}
              onChange={(event) => setRememberLanguage(event.target.checked)}
              onClick={(event) => event.stopPropagation()}
            />
            <Box>
              <Typography fontSize="var(--fs-12)" fontWeight={500}>
                {et("Set as default for next time")}
              </Typography>
              <Typography color="text.secondary" fontSize="var(--fs-12)">
                {et("Selected language")}: {emailLanguageName(language, german)}
              </Typography>
            </Box>
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setLanguageOpen(false)}>{et("Cancel")}</Button>
          <Button variant="contained" onClick={continueWithLanguage}>
            {et("Continue")}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
function EditorChoice({
  editor,
  onChoose,
}: {
  editor: Editor;
  onChoose: (editor: Editor) => void;
}) {
  const { et } = useEmailText();
  const drag = editor === "drag";
  return (
    <Card
      tabIndex={0}
      className="editor-choice-card"
      onClick={() => onChoose(editor)}
    >
      <Box className={`editor-art ${drag ? "drag-art" : "simple-art"}`}>
        <Image
          src={drag ? dragDropPreview : simpleEditorPreview}
          alt={
            drag
              ? et("Drag and drop email editor preview")
              : et("Simple email editor preview")
          }
          fill
          sizes="(max-width: 900px) 90vw, 560px"
          className="editor-preview-image"
        />
      </Box>
      <Box sx={{ p: 2.5 }}>
        <Chip
          label={et(drag ? "Design and engage" : "Fast and focused")}
          size="small"
        />
        <Typography variant="h3" sx={{ mt: 1 }}>
          {et(drag ? "Drag & drop editor" : "Simple editor")}
        </Typography>
        <Typography color="text.secondary" fontSize="var(--fs-12)" sx={{ mt: 0.7 }}>
          {drag
            ? et("Create polished, visual emails with images, sections, buttons, dividers, and branded layouts. Ideal for newsletters, promotions, product announcements, and high-impact campaigns.")
            : et("Create clear, personal emails in seconds. Ideal for welcome messages, reminders, follow-ups, re-engagement emails, and simple Journey Automation steps.")}
        </Typography>
        <Stack
          direction="row"
          justifyContent="space-between"
          alignItems="center"
          sx={{ mt: 2 }}
        >
          <Chip
            label={
              et(drag ? "Best for visual campaigns" : "Best for announcements")
            }
            size="small"
            variant="outlined"
          />
          <IconButton className="choice-arrow">
            <ArrowForwardRounded />
          </IconButton>
        </Stack>
      </Box>
    </Card>
  );
}

function EditorToolbar({
  name,
  setName,
  language = "en",
  onClose,
  onSave,
  onSaveDraft,
  onSaveTemplate,
  isExistingTemplate = false,
  onPreview,
  onPrepare,
  onNotice,
  onUndo,
  onRedo,
  canUndo,
  canRedo,
  snapshot,
}: {
  snapshot?: string;
  onUndo?: () => void;
  onRedo?: () => void;
  canUndo?: boolean;
  canRedo?: boolean;
  name: string;
  setName: (value: string) => void;
  language?: string;
  onClose: () => void;
  onSave: () => void;
  onSaveDraft?: () => void;
  onSaveTemplate?: () => void;
  isExistingTemplate?: boolean;
  onPreview: () => void;
  onPrepare: () => void;
  onNotice: (message: string) => void;
}) {
  const { et } = useEmailText();
  const [previewAnchor, setPreviewAnchor] = useState<null | HTMLElement>(null);
  const [saveAnchor, setSaveAnchor] = useState<null | HTMLElement>(null);
  return (
    <Box className="email-editor-toolbar compact-email-header">
      <Stack direction="row" alignItems="center" gap={2}>
        <TextField
          value={name}
          onChange={(e) => setName(e.target.value)}
          size="small"
          aria-label={et("Campaign name")}
        />
        <Select
          size="small"
          value={language}
          sx={{
            color: "#fff",
            ".MuiOutlinedInput-notchedOutline": {
              borderColor: "rgba(255,255,255,.15)",
            },
          }}
        >
          <MenuItem value={language}>{languageName(language)}</MenuItem>
        </Select>
      </Stack>
      <Stack direction="row" alignItems="center" gap={1} sx={{ ml: "auto" }}>
        <IconButton
          sx={{ color: "#aaa" }}
          aria-label="Undo"
          title="Undo (Ctrl/Cmd+Z)"
          disabled={canUndo === false}
          onClick={onUndo ?? (() => onNotice("Nothing to undo yet"))}
        >
          <UndoRounded />
        </IconButton>
        <IconButton
          sx={{ color: "#aaa" }}
          aria-label="Redo"
          title="Redo (Ctrl/Cmd+Shift+Z)"
          disabled={canRedo === false}
          onClick={onRedo ?? (() => onNotice("Nothing to redo yet"))}
        >
          <RedoRounded />
        </IconButton>
        <Button
          color="inherit"
          endIcon={<KeyboardArrowDownRounded />}
          onClick={(event) => setPreviewAnchor(event.currentTarget)}
        >
          {et("Preview and test")}
        </Button>
        <Button
          variant="contained"
          sx={{
            bgcolor: "#5b18bc",
            color: "#fff",
            "&:hover": { bgcolor: "#43108e" },
          }}
          endIcon={<KeyboardArrowDownRounded />}
          onClick={(event) => setSaveAnchor(event.currentTarget)}
        >
          {et("Save")}
        </Button>
        <Menu
          anchorEl={previewAnchor}
          open={Boolean(previewAnchor)}
          onClose={() => setPreviewAnchor(null)}
        >
          <MenuItem
            onClick={() => {
              onPreview();
              setPreviewAnchor(null);
            }}
          >
            {et("Preview mode")}
          </MenuItem>
          <MenuItem
            onClick={() => {
              onPreview();
              setPreviewAnchor(null);
            }}
          >
            {et("Send a test email")}
          </MenuItem>
        </Menu>
        <Menu
          anchorEl={saveAnchor}
          open={Boolean(saveAnchor)}
          onClose={() => setSaveAnchor(null)}
        >
          <MenuItem
            onClick={() => {
              (onSaveDraft || onSave)();
              setSaveAnchor(null);
            }}
          >
            {et("Save as draft")}
          </MenuItem>
          <MenuItem
            onClick={() => {
              (onSaveTemplate ?? (() => onNotice("Reusable email saved locally")))();
              setSaveAnchor(null);
            }}
          >
            {et(isExistingTemplate ? "Update reusable email" : "Save reusable email")}
          </MenuItem>
          <MenuItem
            onClick={() => {
              onPrepare();
              setSaveAnchor(null);
            }}
          >
            {et("Prepare to send campaign")}
          </MenuItem>
        </Menu>
        <CloseEmailEditor
          onDiscard={onClose}
          onSaveDraft={onSaveDraft || onSave}
          snapshot={snapshot}
        />
      </Stack>
    </Box>
  );
}

function SimpleEditor({
  item,
  kind,
  onClose,
  onSave,
  onNotice,
}: {
  item: EmailItem | null;
  kind: "drafts" | "templates";
  onClose: () => void;
  onSave: (item: EmailItem, message: string) => void;
  onNotice: (message: string) => void;
}) {
  const { et } = useEmailText();
  const [name, setName] = useState(
    item?.name ||
      (kind === "templates" ? "New reusable email" : "New email campaign"),
  );
  const [subject, setSubject] = useState(item?.subject || "");
  const [content, setContent] = useState(item?.content || "");
  const [preview, setPreview] = useState(false);
  const [review, setReview] = useState(false);
  const [panel, setPanel] = useState<"ai" | "settings">("ai");
  const [history, setHistory] = useState<string[]>([item?.content || ""]);
  const [historyIndex, setHistoryIndex] = useState(0);
  const id = item?.id || `email-${Date.now()}`;
  const updateContent = (value: string) => {
    setContent(value);
    setHistory((current) => [...current.slice(0, historyIndex + 1), value]);
    setHistoryIndex((current) => current + 1);
  };
  const undo = () => {
    if (historyIndex <= 0) return;
    const next = historyIndex - 1;
    setHistoryIndex(next);
    setContent(history[next]);
  };
  const redo = () => {
    if (historyIndex >= history.length - 1) return;
    const next = historyIndex + 1;
    setHistoryIndex(next);
    setContent(history[next]);
  };
  const save = () =>
    onSave(
      {
        id,
        name,
        subject,
        description: subject || "Saved email content.",
        editor: "simple",
        kind,
        updated: "Updated just now",
        content,
      },
      kind === "templates" ? "Reusable email saved" : "Draft saved",
    );
  if (review)
    return (
      <CampaignReview
        name={name}
        subject={subject}
        onNameChange={setName}
        onSubjectChange={setSubject}
        html={content || "<p>Your email content will appear here.</p>"}
        editor="Simple editor"
        onBack={() => setReview(false)}
        onSaveLater={save}
        onNotice={onNotice}
      />
    );
  return (
    <Box className="email-fullscreen" data-firebase-editor="email">
      <EditorToolbar
        name={name}
        setName={setName}
        isExistingTemplate={Boolean(item?.id && !item.id.startsWith("email-") && item.kind === "templates")}
        onClose={onClose}
        onSave={save}
        onPreview={() => setPreview(true)}
        onPrepare={() => setReview(true)}
        onNotice={onNotice}
      />
      <Stack direction="row" className="simple-editor-body">
        <Box className="editor-rail">
          <IconButton
            className={panel === "ai" ? "active" : ""}
            onClick={() => setPanel("ai")}
            aria-label={et("AI translation")}
          >
            <TranslateRounded />
          </IconButton>
          <IconButton
            className={panel === "settings" ? "active" : ""}
            onClick={() => setPanel("settings")}
            aria-label={et("Settings")}
          >
            <SettingsRounded />
          </IconButton>
        </Box>
        <Box className="translation-panel">
          {panel === "ai" ? (
            <>
              <Typography variant="h3">{et("AI translation")}</Typography>
              <Typography color="text.secondary" fontSize="var(--fs-12)" sx={{ mt: 0.5 }}>
                {et("Translate this simple email into selected languages, then switch between each version and edit it in the editor.")}
              </Typography>
              <Select
                fullWidth
                size="small"
                defaultValue="English"
                sx={{ mt: 2 }}
              >
                <MenuItem value="English">{et("English")}</MenuItem>
                <MenuItem value="Spanish">{et("Spanish")}</MenuItem>
                <MenuItem value="French">{et("French")}</MenuItem>
              </Select>
              <Chip
                label={et("English")}
                size="small"
                sx={{ mt: 1, bgcolor: "#6b21c8", color: "#fff" }}
              />
              <Typography fontWeight={600} sx={{ mt: 3 }}>
                {et("Translate into")}
              </Typography>
              {[
                "Arabic",
                "French",
                "German",
                "Spanish",
                "Indonesian",
                "Russian",
                "Turkish",
                "Portuguese",
              ].map((language) => (
                <Stack
                  direction="row"
                  justifyContent="space-between"
                  key={language}
                  className="language-row"
                >
                  <Typography fontSize="var(--fs-12)">{et(language)}</Typography>
                  <input type="checkbox" aria-label={et(language)} />
                </Stack>
              ))}
              <Button
                fullWidth
                variant="contained"
                sx={{
                  mt: 2,
                  bgcolor: "#5b18bc",
                  color: "#fff",
                  "&:hover": { bgcolor: "#43108e" },
                }}
                onClick={() => onNotice("Translation copied locally")}
              >
                {et("Translate selected languages")}
              </Button>
            </>
          ) : (
            <>
              <Typography variant="h3">{et("Settings")}</Typography>
              <Typography color="text.secondary" fontSize="var(--fs-12)" sx={{ mt: 0.5 }}>
                {et("Simple email settings and footer content.")}
              </Typography>
              <TextField
                fullWidth
                label={et("Sender name")}
                defaultValue="PixlPush"
                sx={{ mt: 2 }}
              />
              <TextField
                fullWidth
                label={et("Footer text")}
                defaultValue="Unsubscribe · Privacy · Contact"
                multiline
                rows={3}
                sx={{ mt: 2 }}
              />
              <Button
                fullWidth
                variant="outlined"
                sx={{ mt: 2 }}
                onClick={() => onNotice("Settings saved locally")}
              >
                {et("Save settings")}
              </Button>
            </>
          )}
        </Box>
        <Box className="simple-canvas">
          <Paper className="simple-mail-card">
            <Stack
              direction="row"
              gap={1}
              alignItems="center"
              sx={{ p: 2, borderBottom: "1px solid #eeeaf4" }}
            >
              <EmailRounded color="primary" />
              <Typography fontWeight={600}>{et("Subject")}</Typography>
              <TextField
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder={et("Add a subject")}
                size="small"
                fullWidth
              />
            </Stack>
            <Box sx={{ p: 2 }}>
              <Typography fontWeight={600} sx={{ mb: 1 }}>
                {et("Email content")}
              </Typography>
              <Box
                contentEditable
                data-firebase-field="email_content"
                suppressContentEditableWarning
                onInput={(e) => updateContent(e.currentTarget.innerHTML)}
                dangerouslySetInnerHTML={{ __html: content }}
                className="simple-content"
                data-placeholder={et("Write your email content here...")}
              />
            </Box>
            <Stack
              direction="row"
              gap={0.5}
              flexWrap="wrap"
              className="format-toolbar"
            >
              <Tooltip title={et("Undo")}>
                <IconButton onClick={undo} aria-label={et("Undo email content")}>
                  <UndoRounded />
                </IconButton>
              </Tooltip>
              <Tooltip title={et("Redo")}>
                <IconButton onClick={redo} aria-label={et("Redo email content")}>
                  <RedoRounded />
                </IconButton>
              </Tooltip>
              <Divider orientation="vertical" flexItem />
              <Tooltip title={et("Bold")}>
                <IconButton onClick={() => document.execCommand("bold")} aria-label={et("Bold email content")}>
                  <FormatBoldRounded />
                </IconButton>
              </Tooltip>
              <Tooltip title={et("Italic")}>
                <IconButton onClick={() => document.execCommand("italic")} aria-label={et("Italic email content")}>
                  <FormatItalicRounded />
                </IconButton>
              </Tooltip>
              <Tooltip title={et("Underline")}>
                <IconButton onClick={() => document.execCommand("underline")} aria-label={et("Underline email content")}>
                  <FormatUnderlinedRounded />
                </IconButton>
              </Tooltip>
              <Tooltip title="Strikethrough">
                <IconButton
                  aria-label="Strikethrough email content"
                  onClick={() => document.execCommand("strikeThrough")}
                >
                  <StrikethroughSRounded />
                </IconButton>
              </Tooltip>
              <IconButton
                aria-label="Numbered email list"
                onClick={() => document.execCommand("insertOrderedList")}
              >
                <TextFieldsRounded />
              </IconButton>
              <IconButton
                aria-label="Bulleted email list"
                onClick={() => document.execCommand("insertUnorderedList")}
              >
                <TextFieldsRounded />
              </IconButton>
              <IconButton onClick={() => document.execCommand("justifyLeft")} aria-label="Align email content left">
                <FormatAlignLeftRounded />
              </IconButton>
              <IconButton onClick={() => document.execCommand("justifyCenter")} aria-label="Center email content">
                <FormatAlignCenterRounded />
              </IconButton>
              <IconButton onClick={() => document.execCommand("justifyRight")} aria-label="Align email content right">
                <FormatAlignRightRounded />
              </IconButton>
              <IconButton
                aria-label="Insert first name personalization"
                onClick={() => updateContent(`${content}<p>{{first_name}}</p>`)}
              >
                <InsertEmoticonRounded />
              </IconButton>
              <IconButton>
                <LinkRounded />
              </IconButton>
              <IconButton>
                <AttachFileRounded />
              </IconButton>
              <IconButton>
                <ImageRounded />
              </IconButton>
              <Button
                startIcon={<AutoAwesomeRounded />}
                variant="outlined"
                onClick={() => {
                  updateContent(
                    `${content}<p>Here is a clearer, more engaging message for your audience.</p>`,
                  );
                  onNotice("AI suggestion applied");
                }}
              >
                AI Suggestion
              </Button>
            </Stack>
            <Stack direction="row" gap={1} className="simple-format-row">
              <Select size="small" defaultValue="Inter">
                <MenuItem value="Inter">Inter</MenuItem>
                <MenuItem value="Arial">Arial</MenuItem>
                <MenuItem value="Georgia">Georgia</MenuItem>
              </Select>
              <Select size="small" defaultValue={16}>
                <MenuItem value={14}>14</MenuItem>
                <MenuItem value={16}>16</MenuItem>
                <MenuItem value={18}>18</MenuItem>
                <MenuItem value={24}>24</MenuItem>
              </Select>
              <Button
                startIcon={<InsertEmoticonRounded />}
                onClick={() =>
                  updateContent(`${content}<span>{{first_name}}</span>`)
                }
              >
                Insert personalization
              </Button>
            </Stack>
          </Paper>
        </Box>
      </Stack>
      {preview && (
        <EmailPreviewDialog
          title={subject || name}
          html={content || "<p>Your email content will appear here.</p>"}
          onClose={() => setPreview(false)}
          onNotice={onNotice}
        />
      )}
    </Box>
  );
}

function DragEditor({
  item,
  kind,
  projectId,
  language,
  onClose,
  onSave,
  onNotice,
  onDraftChange,
}: {
  item: EmailItem | null;
  kind: "drafts" | "templates";
  projectId: string;
  language: string;
  onClose: () => void;
  onSave: (item: EmailItem, message: string) => void;
  onNotice: (message: string) => void;
  onDraftChange?: (draft: Partial<EmailItem>) => void;
}) {
  const { et } = useEmailText();
  const sourceLanguage = item?.sourceLanguage || language;
  const [name, setName] = useState(
    item?.name ||
      (kind === "templates" ? et("New reusable email") : et("New email campaign")),
  );
  const [blocks, setBlocks] = useState<Block[]>(
    item?.blocks || [
      { id: 1, ...blockDefaults.navigation },
      { id: 2, ...blockDefaults.hero },
      { id: 3, ...blockDefaults.text },
      { id: 4, ...blockDefaults.footer },
    ],
  );
  const [subject, setSubject] = useState(item?.subject || "");
  const [translations, setTranslations] = useState<
    Record<string, { subject: string; html: string }>
  >(item?.translations || {});
  const [fallbackLanguage, setFallbackLanguage] = useState<string | null>(
    item?.fallbackLanguage ?? null,
  );
  const [saving, setSaving] = useState(false);
  const [templateSaveOpen, setTemplateSaveOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  // Uploaded images this session replaced or removed. Each is deleted on the server straight away;
  // one the saved email still shows is kept by the server, so it is tried again after the next save.
  const discardedAssets = useRef(new Set<string>());
  // Files the server confirmed gone: undo must not bring a block back pointing at one of these.
  const deletedAssets = useRef(new Set<string>());
  const discardAsset = (url: string | undefined, usedElsewhere: boolean) => {
    if (!url) return;
    trackEditorAction("email", "delete_asset", "started", { used_elsewhere: usedElsewhere });
    discardedAssets.current.add(url);
    if (usedElsewhere) {
      trackEditorAction("email", "delete_asset", "cancelled", { reason: "still_used" });
      return; // a duplicated block still shows it
    }
    // the cropped copy the email was sent with belongs to this image and goes with it
    const cropped = croppedCopyOf(url);
    if (cropped) {
      discardedAssets.current.add(cropped);
      void emailApi.templates
        .deleteAsset(projectId, cropped)
        .catch(() => undefined);
    }
    void emailApi.templates
      .deleteAsset(projectId, url)
      .then((result) => {
        if (result.deleted) {
          deletedAssets.current.add(url);
          discardedAssets.current.delete(url);
          trackEditorAction("email", "delete_asset", "succeeded");
        }
      })
      .catch((error) => {
        trackEditorAction("email", "delete_asset", "failed", { error_category: analyticsErrorCategory(error) });
      }); // only leaves an unused file behind
  };
  const usedByOtherBlock = (url: string | undefined, blockId: number) =>
    blocks.some((block) => block.id !== blockId && block.imageSrc === url);
  const [selected, setSelected] = useState<number | null>(null);
  const [canvasZoom, setCanvasZoom] = useState(100);
  const [panel, setPanel] = useState<"blocks" | "ai" | "settings">("blocks");
  const [preview, setPreview] = useState(false);
  const [review, setReview] = useState(false);
  const [device, setDevice] = useState<"desktop" | "mobile">("desktop");
  const [style, setStyle] = useState(
    item?.style || { primary: "#7132d3", background: "#eef2f8", width: 640 },
  );
  // Unsaved work is handed to the workspace so a reload reopens the editor as it was. Waiting a moment keeps
  // a slider drag or a burst of typing to one write.
  const draftId = useRef(item?.id || `email-${Date.now()}`);
  useEffect(() => {
    const timer = window.setTimeout(
      () =>
        onDraftChange?.({
          id: draftId.current,
          name,
          subject,
          blocks,
          style,
          sourceLanguage,
          translations,
          fallbackLanguage,
        }),
      400,
    );
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [name, subject, blocks, style, sourceLanguage, translations, fallbackLanguage]);
  // Undo/redo: every change to the blocks or the template style is a snapshot. Changes that arrive within
  // half a second of each other (a slider or mouse drag) collapse into one step.
  const history = useRef({
    past: [] as { blocks: Block[]; style: typeof style }[],
    future: [] as { blocks: Block[]; style: typeof style }[],
    last: { blocks, style },
    restoring: false,
    changedAt: 0,
  });
  const [, refreshHistory] = useState(0);
  useEffect(() => {
    const h = history.current;
    if (h.last.blocks === blocks && h.last.style === style) return;
    if (h.restoring) {
      h.restoring = false;
      h.last = { blocks, style };
      return;
    }
    const now = Date.now();
    if (now - h.changedAt > 500) {
      h.past.push(h.last);
      if (h.past.length > 100) h.past.shift();
    }
    h.changedAt = now;
    h.future = [];
    h.last = { blocks, style };
    refreshHistory((count) => count + 1);
  }, [blocks, style]);
  const travel = (from: "past" | "future") => {
    const h = history.current;
    const snapshot = h[from].pop();
    if (!snapshot) return;
    trackEditorAction("email", from === "past" ? "undo" : "redo", "succeeded", { editor_mode: "drag_drop" });
    h[from === "past" ? "future" : "past"].push(h.last);
    h.restoring = true;
    h.changedAt = 0;
    // An image deleted on the server cannot come back with undo: the block returns to its placeholder.
    snapshot.blocks = snapshot.blocks.map((block) =>
      block.imageSrc && deletedAssets.current.has(block.imageSrc)
        ? {
            ...block,
            imageSrc: undefined,
            image: undefined,
            designHtml: undefined,
          }
        : block,
    );
    setBlocks(snapshot.blocks);
    setStyle(snapshot.style);
    setSelected((current) =>
      current !== null && current < snapshot.blocks.length ? current : null,
    );
    refreshHistory((count) => count + 1);
  };
  const undo = () => travel("past");
  const redo = () => travel("future");
  const shortcuts = useRef({ undo, redo });
  shortcuts.current = { undo, redo };
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      // leave typing fields and the editable email text to the browser's own undo
      if (
        !(event.metaKey || event.ctrlKey) ||
        target?.closest("input, textarea, [contenteditable='true']")
      )
        return;
      const key = event.key.toLowerCase();
      if (key === "z" && !event.shiftKey) {
        event.preventDefault();
        shortcuts.current.undo();
      } else if (key === "y" || (key === "z" && event.shiftKey)) {
        event.preventDefault();
        shortcuts.current.redo();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);
  const [dropIndex, setDropIndex] = useState<number | null>(null);
  const [inspectorTab, setInspectorTab] = useState(1);
  const [dragging, setDragging] = useState<number | null>(null);
  const [activeCategory, setActiveCategory] =
    useState<DragCategory>("Navigation");
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [blockSearch, setBlockSearch] = useState("");
  const [draggingLibrary, setDraggingLibrary] = useState<LibraryItem | null>(
    null,
  );
  const libraryCloseTimer = useRef<number | null>(null);
  const dragActive = useRef(false);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const resizeStart = useRef<{ x: number; width: number } | null>(null);
  const logoDragged = useRef(false);
  const activeEditableLink = useRef<HTMLElement | null>(null);
  useEffect(
    () => () => {
      if (libraryCloseTimer.current)
        window.clearTimeout(libraryCloseTimer.current);
    },
    [],
  );
  const openLibrary = (category: DragCategory) => {
    if (libraryCloseTimer.current)
      window.clearTimeout(libraryCloseTimer.current);
    setActiveCategory(category);
    setLibraryOpen(true);
    trackEditorAction("email", "block_library_opened", "succeeded", { category });
  };
  const scheduleLibraryClose = () => {
    if (dragActive.current) return;
    if (libraryCloseTimer.current)
      window.clearTimeout(libraryCloseTimer.current);
    libraryCloseTimer.current = window.setTimeout(() => {
      if (!dragActive.current) setLibraryOpen(false);
    }, 140);
  };
  const id = item?.id || `email-${Date.now()}`;
  const defaultSectionStyle = {
    primary: style.primary,
    background: "#ffffff",
    heading: "#1c2434",
    text: "#64748b",
    padding: 0,
    font: "Arial, sans-serif",
    headingSize: 32,
    textSize: 16,
    lineHeight: 1.6,
    imageWidth: 100,
  };
  // `handles` adds the editor-only resize handles to a framed image; exported HTML never asks for them.
  const blockHtml = (block: Block, handles = false) => {
    const constrainEditableLinks = (html: string) => {
      if (typeof window === "undefined") return html;
      const root = new DOMParser().parseFromString(html, "text/html").body;
      root.querySelectorAll("a[data-link], a").forEach((link) => {
        link.setAttribute("contenteditable", "true");
        link.setAttribute("data-editor-editable-link", "true");
        Object.assign((link as HTMLElement).style, {
          maxWidth: "100%",
          boxSizing: "border-box",
          minWidth: "0",
          whiteSpace: "normal",
          overflowWrap: "anywhere",
          wordBreak: "break-word",
        });
      });
      return root.innerHTML;
    };
    const applyImageToSlot = (html: string) => {
      if (!block.imageSrc) return constrainEditableLinks(html);
      const safeSrc = block.imageSrc.replace(/['"<>]/g, "");
      // Logo blocks: the uploaded image takes the placeholder's place at a fixed pixel width (email clients need an explicit width).
      if (html.includes("data-logo") && typeof window !== "undefined") {
        const root = new DOMParser().parseFromString(html, "text/html").body;
        const logo = document.createElement("img");
        const width = block.logoWidth ?? logoSizes.md;
        logo.setAttribute("data-logo", "");
        logo.setAttribute("src", safeSrc);
        logo.setAttribute("alt", block.logoAlt ?? "Logo");
        logo.setAttribute("width", String(width));
        logo.setAttribute("draggable", "false");
        logo.setAttribute(
          "style",
          `--logo-width:${width}px;display:inline-block;width:${width}px;max-width:100%;height:auto;border:0;vertical-align:middle;align-self:center;`,
        );
        root.querySelector("[data-logo]")?.replaceWith(logo);
        return constrainEditableLinks(root.innerHTML);
      }
      // Image slots: the picture is framed inside the placeholder box; fit, height, zoom and position crop it without touching the file.
      // ponytail: CSS framing (object-fit/transform) — Outlook ignores it; bake the crop to a real image with a canvas when images are uploaded to the server.
      if (typeof window === "undefined") return html;
      const root = new DOMParser().parseFromString(html, "text/html").body;
      const slot = (root.querySelector("[data-image-slot]") ||
        Array.from(root.querySelectorAll('div[style*="#f7f8fb"]')).find((el) =>
          el.querySelector('[data-testid="ImageOutlinedIcon"], img'),
        )) as HTMLElement | undefined;
      const safeAlt = (block.image?.alt ?? "").replace(/["<>]/g, "");
      if (!slot)
        return constrainEditableLinks(`<img src="${safeSrc}" alt="${safeAlt}" style="display:block;width:100%;max-height:260px;object-fit:cover;margin-bottom:16px;border-radius:8px;" />${html}`);
      const base =
        slot.getAttribute("data-base-style") ??
        slot.getAttribute("style") ??
        "";
      const frame = { ...imageDefaults, ...block.image };
      const width = block.sectionStyle?.imageWidth ?? 100;
      slot.setAttribute("data-image-slot", "");
      slot.setAttribute("data-base-style", base);
      slot.setAttribute(
        "style",
        `${base};position:relative;overflow:hidden;padding:0;width:${width}%;margin-left:auto;margin-right:auto;border-radius:${frame.radius}px;${block.image?.height ? `height:${block.image.height}px;` : ""}`,
      );
      slot.innerHTML = `<img data-slot-image="" draggable="false" src="${safeSrc}" alt="${safeAlt}" style="display:block;width:100%;height:100%;object-fit:${frame.fit};object-position:${frame.x}% ${frame.y}%;transform:scale(${frame.zoom});transform-origin:${frame.x}% ${frame.y}%;" />${handles ? imageOverlayHtml(`${Math.round(width)}%${block.image?.height ? ` × ${block.image.height}px` : ""} · ${frame.fit === "cover" ? `crop ${Math.round(frame.zoom * 100)}%` : "whole image"}`) : ""}`;
      return constrainEditableLinks(root.innerHTML);
    };
    if (block.designHtml) return applyImageToSlot(block.designHtml);
    const html = renderToStaticMarkup(
      <BlockDesign
        item={{
          type: block.type,
          label:
            block.variant ||
            (
              {
                navigation: "Logo + Navigation",
                hero: "Standard hero",
                text: "Text",
                footer: "Footer",
              } as Record<string, string>
            )[block.type] ||
            block.title,
        }}
      />,
    );
    if (block.variant) return applyImageToSlot(html);
    const escape = (text: string) =>
      text.replace(
        /[&<>"']/g,
        (char) =>
          ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;",
          })[char]!,
      );
    return html
      .replace("Introduce your concept", escape(block.title))
      .replace(
        "Use this space to introduce subscribers to the topic of this newsletter.",
        escape(block.body),
      )
      .replace(
        "Share your story and help your readers discover what comes next.",
        escape(block.body || block.title),
      );
  };
  // What a section looks like until the user changes something. Only the user's own changes are stored on the
  // block, so the template's primary colour keeps flowing into every section that has not overridden it.
  const styleDefaults = (block: Block) =>
    (block.designHtml ?? blockHtml(block)).includes('data-theme="dark"')
      ? {
          ...defaultSectionStyle,
          background: "#241536",
          heading: "#ffffff",
          text: "#d9d5e3",
        }
      : defaultSectionStyle;
  const sectionVars = (block: Block) => {
    const v = { ...styleDefaults(block), ...block.sectionStyle };
    return {
      "--section-primary": v.primary,
      "--section-background": v.background,
      "--section-heading": v.heading,
      "--section-text": v.text,
      "--section-font": v.font,
      "--section-heading-size": `${v.headingSize}px`,
      "--section-heading-scale": v.headingSize / 32,
      "--section-text-scale": v.textSize / 16,
      "--section-text-size": `${v.textSize}px`,
      "--section-line-height": v.lineHeight,
      "--section-image-width": `${v.imageWidth}%`,
      padding: v.padding,
      fontFamily: v.font,
      backgroundColor: v.background,
    } as React.CSSProperties;
  };
  // Email clients (Gmail, Outlook) drop var()/calc(), so the exported HTML gets the section's real values baked in.
  const resolveSectionVars = (html: string, block: Block) => {
    const v = { ...styleDefaults(block), ...block.sectionStyle };
    const values: Record<string, string> = {
      primary: v.primary,
      background: v.background,
      heading: v.heading,
      text: v.text,
      font: v.font,
      "heading-size": `${v.headingSize}px`,
      "text-size": `${v.textSize}px`,
      "line-height": String(v.lineHeight),
      "image-width": `${v.imageWidth}%`,
    };
    const scales = { heading: v.headingSize / 32, text: v.textSize / 16 };
    return html
      .replace(
        /calc\(\s*([\d.]+)px\s*\*\s*var\(--section-(heading|text)-scale(?:,\s*1)?\)\s*\)/g,
        (_, size: string, kind: "heading" | "text") =>
          `${Math.round(Number(size) * scales[kind] * 10) / 10}px`,
      )
      .replace(
        /var\(--section-([a-z-]+)(?:,[^()]*)?\)/g,
        (match, key: string) => values[key] ?? match,
      );
  };
  const documentHtml = blocks
    .map((block) =>
      renderToStaticMarkup(
        <div
          style={sectionVars(block)}
          dangerouslySetInnerHTML={{
            __html: resolveSectionVars(blockHtml(block), block),
          }}
        />,
      ),
    )
    .join("");
  const selectedBlock = selected === null ? null : (blocks[selected] ?? null);
  const changeSelected = (patch: Partial<Block>) =>
    selected !== null &&
    setBlocks((current) =>
      current.map((block, index) =>
        index === selected ? { ...block, ...patch } : block,
      ),
    );
  const removeSelectedImage = (index: number) => {
    if (blocks[index])
      discardAsset(
        blocks[index].imageSrc,
        usedByOtherBlock(blocks[index].imageSrc, blocks[index].id),
      );
    setBlocks((current) =>
      current.map((block, blockIndex) =>
        blockIndex === index
          ? {
              ...block,
              imageSrc: undefined,
              image: undefined,
              designHtml: undefined,
              sectionStyle: { ...block.sectionStyle, imageWidth: 100 },
            }
          : block,
      ),
    );
  };
  // Links, buttons and social icons live inside the section's HTML; the inspector reads and rewrites them there.
  const selectedDom =
    selectedBlock && typeof window !== "undefined"
      ? new DOMParser().parseFromString(blockHtml(selectedBlock), "text/html")
          .body
      : null;
  const selectedLinks = selectedDom
    ? Array.from(selectedDom.querySelectorAll("[data-link]")).map((el) => ({
        label:
          (el.textContent || "")
            .replace(/([a-z])([A-Z])/g, "$1 $2")
            .replace(/\s+/g, " ")
            .trim() || "Link",
        href: el.getAttribute("href") || "",
      }))
    : [];
  const selectedSocials = selectedDom
    ? Array.from(selectedDom.querySelectorAll("[data-social]")).map((el) => ({
        network: el.getAttribute("data-social") || "facebook",
        href: el.getAttribute("href") || "",
      }))
    : [];
  const selectedHasSocials = Boolean(
    selectedDom?.querySelector("[data-socials]"),
  );
  const selectedText = selectedDom
    ? sectionTextFeatures(selectedDom)
    : { heading: false, text: false };
  const selectedHasLogo = Boolean(selectedDom?.querySelector("[data-logo]"));
  const selectedHasImage =
    !selectedHasLogo &&
    Boolean(
      selectedBlock?.imageSrc ||
      selectedDom?.querySelector('[data-testid="ImageOutlinedIcon"]'),
    );
  const safeHref = (value: string) => {
    const url = value.trim();
    return !url || /^(javascript|data|vbscript):/i.test(url) ? "#" : url;
  };
  const editSelectedHtml = (mutate: (root: HTMLElement) => void) => {
    if (!selectedBlock) return;
    const root = new DOMParser().parseFromString(
      blockHtml(selectedBlock),
      "text/html",
    ).body;
    mutate(root);
    changeSelected({ designHtml: root.innerHTML });
  };
  const socialHtml = (network: string, url?: string) =>
    renderToStaticMarkup(<SocialLink network={network} url={url} />);
  const changeSectionStyle = (
    patch: Partial<NonNullable<Block["sectionStyle"]>>,
  ) =>
    selected !== null &&
    setBlocks((current) =>
      current.map((block, index) =>
        index === selected
          ? { ...block, sectionStyle: { ...block.sectionStyle, ...patch } }
          : block,
      ),
    );
  const openImagePicker = (index: number) => {
    setSelected(index);
    window.setTimeout(() => imageInputRef.current?.click(), 0);
  };
  // Drag the logo itself to resize it; a plain click still opens the file picker.
  const startLogoResize = (event: React.PointerEvent, index: number) => {
    const image = (event.target as HTMLElement).closest("img[data-logo]");
    if (!image) return;
    const rect = image.getBoundingClientRect();
    const blockRect = event.currentTarget.getBoundingClientRect();
    const centred =
      Math.abs(
        rect.left + rect.width / 2 - (blockRect.left + blockRect.width / 2),
      ) < 6;
    const direction = event.clientX < rect.left + rect.width / 2 ? -1 : 1;
    const startX = event.clientX;
    const startWidth = blocks[index].logoWidth ?? logoSizes.md;
    resizeStart.current = { x: startX, width: startWidth };
    const onMove = (moveEvent: PointerEvent) => {
      const delta = moveEvent.clientX - startX;
      if (Math.abs(delta) < 3) return;
      logoDragged.current = true;
      const next = Math.round(
        Math.max(
          40,
          Math.min(
            400,
            startWidth +
              (direction * delta * (centred ? 2 : 1)) / (canvasZoom / 100),
          ),
        ),
      );
      setBlocks((current) =>
        current.map((block, blockIndex) =>
          blockIndex === index ? { ...block, logoWidth: next } : block,
        ),
      );
    };
    const onUp = () => {
      resizeStart.current = null;
      document.removeEventListener("pointermove", onMove);
      document.removeEventListener("pointerup", onUp);
    };
    document.addEventListener("pointermove", onMove);
    document.addEventListener("pointerup", onUp);
  };
  const changeSelectedImage = (patch: NonNullable<Block["image"]>) =>
    selected !== null &&
    setBlocks((current) =>
      current.map((block, index) =>
        index === selected
          ? { ...block, image: { ...block.image, ...patch } }
          : block,
      ),
    );
  const runImageAction = (index: number, action: string) => {
    trackEditorAction("email", "image_action", "started", { action });
    if (action === "replace") {
      openImagePicker(index);
      trackEditorAction("email", "image_action", "succeeded", { action });
      return;
    }
    if (action === "remove") {
      removeSelectedImage(index);
      trackEditorAction("email", "image_action", "succeeded", { action });
      return;
    }
    setSelected(index);
    setBlocks((current) =>
      current.map((block, blockIndex) => {
        if (blockIndex !== index) return block;
        const frame = { ...imageDefaults, ...block.image };
        const patch =
          action === "reset"
            ? { x: 50, y: 50, zoom: 1 }
            : {
                fit: "cover" as const,
                zoom:
                  Math.round(
                    Math.max(
                      1,
                      Math.min(
                        3,
                        frame.zoom + (action === "zoom-in" ? 0.1 : -0.1),
                      ),
                    ) * 100,
                  ) / 100,
              };
        return { ...block, image: { ...block.image, ...patch } };
      }),
    );
    trackEditorAction("email", "image_action", "succeeded", { action });
  };
  // Drag the picture to choose which part shows; drag the grip at its bottom edge to change the frame height.
  const startImageEdit = (event: React.PointerEvent, index: number) => {
    const target = event.target as HTMLElement;
    const slot = target.closest<HTMLElement>("[data-image-slot]");
    if (!slot || target.closest("[data-image-tools]")) return;
    const handle =
      target
        .closest("[data-image-handle]")
        ?.getAttribute("data-image-handle") || "";
    const rect = slot.getBoundingClientRect();
    const parentWidth =
      slot.parentElement?.getBoundingClientRect().width || rect.width;
    const scale = canvasZoom / 100;
    const frame = { ...imageDefaults, ...blocks[index].image };
    const start = {
      x: event.clientX,
      y: event.clientY,
      height: slot.offsetHeight,
      width: blocks[index].sectionStyle?.imageWidth ?? 100,
    };
    resizeStart.current = { x: start.x, width: 0 };
    const clamp = (value: number, min: number, max: number) =>
      Math.round(Math.max(min, Math.min(max, value)));
    const onMove = (moveEvent: PointerEvent) => {
      const dx = moveEvent.clientX - start.x,
        dy = moveEvent.clientY - start.y;
      if (Math.abs(dx) < 3 && Math.abs(dy) < 3) return;
      logoDragged.current = true;
      setBlocks((current) =>
        current.map((block, blockIndex) => {
          if (blockIndex !== index) return block;
          // no handle: pan the picture inside its frame
          if (!handle)
            return {
              ...block,
              image: {
                ...block.image,
                x: clamp(frame.x - (dx / rect.width) * 100, 0, 100),
                y: clamp(frame.y - (dy / rect.height) * 100, 0, 100),
              },
            };
          // the frame is centred, so a side handle moves both edges: twice the pointer travel
          const width =
            handle === "s"
              ? start.width
              : clamp(
                  start.width +
                    (((handle.includes("w") ? -1 : 1) * dx * 2) / parentWidth) *
                      100,
                  20,
                  100,
                );
          const height =
            handle === "e" || handle === "w"
              ? block.image?.height
              : clamp(start.height + dy / scale, 60, 600);
          return {
            ...block,
            image: { ...block.image, height },
            sectionStyle: { ...block.sectionStyle, imageWidth: width },
          };
        }),
      );
    };
    const onUp = () => {
      resizeStart.current = null;
      document.removeEventListener("pointermove", onMove);
      document.removeEventListener("pointerup", onUp);
    };
    document.addEventListener("pointermove", onMove);
    document.addEventListener("pointerup", onUp);
  };
  const addLibraryItem = (entry: LibraryItem, at = blocks.length) => {
    const block: Block = {
      id: Date.now(),
      ...blockDefaults[entry.type],
      variant: entry.label,
      designHtml: renderToStaticMarkup(<BlockDesign item={entry} />),
    };
    setBlocks((current) => {
      const next = [...current];
      next.splice(at, 0, block);
      return next;
    });
    setSelected(at);
    setInspectorTab(1);
    setDraggingLibrary(null);
    setDropIndex(null);
    setLibraryOpen(false);
    trackEditorAction("email", "block_added", "succeeded", { block_type: entry.type });
  };
  const finishDrop = (at: number) => {
    dragActive.current = false;
    if (draggingLibrary) addLibraryItem(draggingLibrary, at);
    else if (dragging !== null) {
      const target = at > dragging ? at - 1 : at;
      setBlocks((current) => reorderByInsertionIndex(current, dragging, at));
      setSelected(target);
      trackEditorAction("email", "block_reordered", "succeeded");
    }
    setDragging(null);
    setDropIndex(null);
    setLibraryOpen(false);
  };
  const move = (delta: number) => {
    if (selected === null) return;
    const next = selected + delta;
    if (next < 0 || next >= blocks.length) return;
    trackEditorAction("email", "block_reordered", "succeeded", { direction: delta > 0 ? "down" : "up" });
    setBlocks((current) => {
      const clone = [...current];
      [clone[selected], clone[next]] = [clone[next], clone[selected]];
      return clone;
    });
    setSelected(next);
  };
  const errorMessage = (error: unknown, fallback: string) =>
    error && typeof error === "object" && "message" in error
      ? String((error as { message?: unknown }).message)
      : fallback;
  // The file goes to the server first; the block only ever stores the returned public URL, so it survives a reload and works in the sent email.
  const uploadImage = async (
    picked: File | undefined,
    imageKind: "image" | "logo",
  ) => {
    if (!picked || selected === null) return;
    trackEditorAction("email", "image_upload", "started", { image_kind: imageKind });
    const blockId = blocks[selected].id;
    setUploading(true);
    try {
      const file = await shrinkForUpload(picked);
      // 4 MB, not the backend's 5: on Vercel a request body over 4.5 MB never reaches the API route.
      if (file.size > 4 * 1024 * 1024) {
        trackEditorAction("email", "image_upload", "failed", { image_kind: imageKind, error_category: "file_too_large" });
        onNotice("The image is too large. Use one under 4 MB.");
        return;
      }
      const asset = await emailApi.templates.uploadAsset(
        projectId,
        file,
        imageKind,
      );
      discardAsset(
        blocks.find((block) => block.id === blockId)?.imageSrc,
        usedByOtherBlock(
          blocks.find((block) => block.id === blockId)?.imageSrc,
          blockId,
        ),
      );
      setBlocks((current) =>
        current.map((block) =>
          block.id === blockId ? { ...block, imageSrc: asset.url } : block,
        ),
      );
      trackEditorAction("email", "image_upload", "succeeded", { image_kind: imageKind, file_type: file.type || "unknown" });
    } catch (error) {
      trackEditorAction("email", "image_upload", "failed", { image_kind: imageKind, error_category: analyticsErrorCategory(error) });
      onNotice(errorMessage(error, "The image could not be uploaded."));
    } finally {
      setUploading(false);
    }
  };
  // The sections inside a centred container. The old default body colour (a light grey) is treated as "none":
  // a coloured band around the email only appears when the user picks a body background themselves.
  const bodyBackground =
    style.background.toLowerCase() === "#eef2f8" ? "#ffffff" : style.background;
  const wrapEmail = (sections: string) =>
    bodyBackground.toLowerCase() === "#ffffff"
      ? `<div style="max-width:${style.width}px;margin:0 auto;background-color:#ffffff;">${sections}</div>`
      : `<div style="margin:0;padding:24px 0;background-color:${bodyBackground};"><div style="max-width:${style.width}px;margin:0 auto;background-color:#ffffff;">${sections}</div></div>`;
  // As the editor shows it. Good for the on-screen review; mail clients need the compiled version below.
  const emailHtml = wrapEmail(documentHtml);
  // What is saved, tested and sent: tables instead of flexbox, hosted images instead of inline SVG, crops baked in.
  const compileEmail = async () =>
    wrapEmail(
      await compileEmailHtml(
        documentHtml,
        style.width,
        (blob, fileName, key) =>
          emailApi.templates
            .uploadAsset(
              projectId,
              new File([blob], fileName, { type: blob.type }),
              "image",
              key,
            )
            .then((asset) => asset.url),
        item?.content,
      ),
    );
  const [previewHtml, setPreviewHtml] = useState("");
  const openPreview = async () => {
    trackEditorAction("email", "preview", "started", { editor_mode: "drag_drop" });
    setPreviewHtml(emailHtml); // show at once, then swap in exactly what a test would send
    setPreview(true);
    try {
      setPreviewHtml(await compileEmail());
      trackEditorAction("email", "preview", "succeeded", { editor_mode: "drag_drop" });
    } catch (error) {
      trackEditorAction("email", "preview", "failed", { editor_mode: "drag_drop", error_category: analyticsErrorCategory(error) });
      /* the on-screen version stays */
    }
  };
  const emailSubject = subject.trim() || name.trim() || "Untitled email";
  const saveAs = async (
    destination: "drafts" | "templates",
    templateMode: "update" | "new" = "update",
  ): Promise<boolean> => {
    if (saving) return false;
    trackEditorAction("email", destination === "templates" ? "save_reusable_email" : "save_draft", "started", { editor_mode: "drag_drop", save_mode: templateMode });
    setSaving(true);
    try {
      // `design` is everything needed to reopen the builder exactly as it was; `html` is what gets sent.
      const html = await compileEmail();
      const canonicalTranslations = {
        ...translations,
        [sourceLanguage]: translations[sourceLanguage] || {
          subject: emailSubject,
          html,
        },
      };
      const sourceVersion = canonicalTranslations[sourceLanguage];
      const content = {
        subject: sourceVersion.subject,
        html: sourceVersion.html,
        editor: "drag_drop" as const,
        design: { version: 1, blocks, style },
        sourceLanguage,
        translations: canonicalTranslations,
        fallbackLanguage,
      };
      const isExisting = Boolean(item?.id && !item.id.startsWith("email-"));
      const convertingDraft = Boolean(
        destination === "templates" &&
          isExisting &&
          item?.kind === "drafts" &&
          item.id,
      );
      const draftId = convertingDraft ? item?.id : undefined;
      const saved =
        destination === "templates"
          ? templateMode === "update" && isExisting && item?.kind === "templates"
            ? await emailApi.templates.update(projectId, item.id, {
                name,
                ...content,
              })
            : await emailApi.templates.create(projectId, { name, ...content })
          : isExisting && item?.kind === "drafts"
            ? await emailApi.campaigns.update(projectId, item.id, {
                name,
                content,
              })
            : await emailApi.campaigns.create(projectId, { name, content });
      if (draftId) {
        await finalizeReusableEmailConversion(projectId, draftId, saved.id);
      }
      // The save went through, so a discarded image the old version was still holding on to can go now.
      // The server keeps a file another saved email still shows; a failed delete only leaves an unused file behind.
      const stillUsed = new Set(blocks.map((block) => block.imageSrc));
      discardedAssets.current.forEach((url) => {
        if (!stillUsed.has(url))
          void emailApi.templates
            .deleteAsset(projectId, url)
            .catch(() => undefined);
      });
      deletedAssets.current.clear();
      discardedAssets.current.clear();
      onSave(
        {
          id: saved.id,
          name,
          subject: sourceVersion.subject,
          description: "Visual email layout.",
          editor: "drag",
          kind: destination,
          updated: "Updated just now",
          content: sourceVersion.html,
          sourceLanguage,
          translations: canonicalTranslations,
          fallbackLanguage,
          blocks,
          style,
        },
        destination === "templates"
          ? templateMode === "update" && isExisting && item?.kind === "templates"
            ? "Reusable email updated"
            : "Reusable email saved"
          : "Draft saved",
      );
      trackEditorAction("email", destination === "templates" ? "save_reusable_email" : "save_draft", "succeeded", { editor_mode: "drag_drop", save_mode: templateMode });
      return true;
    } catch (error) {
      trackEditorAction("email", destination === "templates" ? "save_reusable_email" : "save_draft", "failed", { editor_mode: "drag_drop", save_mode: templateMode, error_category: analyticsErrorCategory(error) });
      onNotice(errorMessage(error, "Could not save this email."));
      return false;
    } finally {
      setSaving(false);
    }
  };
  const save = () => saveAs(kind);
  const isExistingTemplate = Boolean(
    item?.id && !item.id.startsWith("email-") && item.kind === "templates",
  );
  const saveTemplate = () => {
    if (isExistingTemplate) setTemplateSaveOpen(true);
    else void saveAs("templates", "new");
  };
  if (review)
    return (
      <CampaignReview
        name={name}
        subject={subject}
        onNameChange={setName}
        onSubjectChange={setSubject}
        html={emailHtml}
        editor="Drag & drop editor"
        onBack={() => setReview(false)}
        onSaveLater={save}
        onNotice={onNotice}
      />
    );
  return (
    <Box
      className={`email-fullscreen drag-editor ${libraryOpen ? "drag-library-visible" : "drag-library-hidden"}`}
      data-firebase-editor="email"
    >
      <EditorToolbar
        name={name}
        setName={setName}
        language={language}
        isExistingTemplate={isExistingTemplate}
        onClose={onClose}
        onSave={save}
        onSaveDraft={() => saveAs("drafts")}
        onSaveTemplate={saveTemplate}
        onPreview={() => void openPreview()}
        onPrepare={() => setReview(true)}
        onNotice={onNotice}
        onUndo={undo}
        onRedo={redo}
        canUndo={history.current.past.length > 0}
        canRedo={history.current.future.length > 0}
        snapshot={JSON.stringify([name, subject, blocks, style, translations])}
      />
      <TemplateSaveDialog
        open={templateSaveOpen}
        onClose={() => setTemplateSaveOpen(false)}
        onUpdate={() => saveAs("templates", "update")}
        onSaveAsNew={() => saveAs("templates", "new")}
      />
      <Box
        className={`drag-editor-body panel-${panel} ${libraryOpen ? "library-open" : "library-closed"}`}
      >
        <Box className="editor-rail">
          <IconButton
            className={panel === "blocks" ? "active" : ""}
            onClick={() => setPanel("blocks")}
            aria-label={et("Blocks")}
          >
            <GridViewRounded />
          </IconButton>
          <IconButton
            className={panel === "ai" ? "active" : ""}
            onClick={() => setPanel("ai")}
            aria-label={et("AI translation")}
          >
            <TranslateRounded />
          </IconButton>
          <IconButton
            className={panel === "settings" ? "active" : ""}
            onClick={() => setPanel("settings")}
            aria-label={et("Settings")}
          >
            <SettingsRounded />
          </IconButton>
        </Box>
        <Box className="blocks-panel" onMouseLeave={scheduleLibraryClose}>
          {panel === "blocks" ? (
            <>
              <Typography className="drag-panel-kicker">{et("BLOCKS")}</Typography>
              <Typography variant="h3">{et("Add sections")}</Typography>
              <SearchField
                fullWidth
                placeholder={et("Search blocks")}
                value={blockSearch}
                onChange={(value) => {
                  setBlockSearch(value);
                  if (value) openLibrary(activeCategory);
                }}
                sx={{ mt: 2 }}
              />
              <Box className="drag-category-list">
                {dragCategories.map((category) => (
                  <Button
                    key={category}
                    className={`drag-category ${activeCategory === category && libraryOpen ? "active" : ""}`}
                    onMouseEnter={() => openLibrary(category)}
                    onClick={() => openLibrary(category)}
                  >
                    <span className="drag-category-icon">
                      {(() => {
                        const Icon = dragCategoryIcons[category];
                        return <Icon fontSize="small" />;
                      })()}
                    </span>
                    <span>{et(category)}</span>
                    <ArrowForwardRounded fontSize="small" />
                  </Button>
                ))}
              </Box>
            </>
          ) : panel === "ai" ? (
            <EmailTranslationPanel
              mode="drag"
              onNotice={onNotice}
              projectId={projectId}
              subject={emailSubject}
              html={emailHtml}
              getHtml={compileEmail}
              sourceLanguage={sourceLanguage}
              initialTranslations={translations}
              onTranslationsChange={setTranslations}
              fallbackLanguage={fallbackLanguage}
              onFallbackChange={setFallbackLanguage}
            />
          ) : (
            <>
              <Typography component="h3" className="admin-side-title">
                {et("Settings")}
              </Typography>
              <Typography className="admin-side-copy">
                {et("Choose how new campaigns should start in the editor.")}
              </Typography>
              <Box className="admin-side-card">
                <EmailLanguageSettings
                  projectId={projectId}
                  currentLanguage={language}
                  dark
                  onNotice={onNotice}
                />
              </Box>
            </>
          )}
        </Box>
        {panel === "blocks" &&
          libraryOpen &&
          (() => {
            // Searching looks across every category; otherwise show the hovered one.
            const entries = (
              blockSearch
                ? Object.values(dragLibrary).flat()
                : dragLibrary[activeCategory]
            ).filter((entry) =>
              `${entry.label} ${entry.description}`
                .toLowerCase()
                .includes(blockSearch.toLowerCase()),
            );
            return (
              <Box
                className={`library-panel ${draggingLibrary ? "is-dragging" : ""}`}
                onMouseEnter={() => {
                  if (libraryCloseTimer.current)
                    window.clearTimeout(libraryCloseTimer.current);
                }}
                onMouseLeave={scheduleLibraryClose}
              >
                <Typography className="drag-panel-kicker">
                  {blockSearch
                    ? et("SEARCH RESULTS")
                    : et(activeCategory)}
                </Typography>
                <Typography color="text.secondary" fontSize="var(--fs-12)" sx={{ mt: 1 }}>
                  {et("Drag a design into the email or click Add.")}
                </Typography>
                <Stack gap={1.5} sx={{ mt: 2 }}>
                  {entries.length === 0 && (
                    <Box className="library-empty">
                      {et("No blocks match")}: “{blockSearch}”.
                    </Box>
                  )}
                  {entries.map((entry, entryIndex) => (
                    <Paper
                      key={`${entry.type}-${entry.label}-${entryIndex}`}
                      className="library-card"
                      draggable
                      onDragStart={(event) => {
                        dragActive.current = true;
                        if (libraryCloseTimer.current)
                          window.clearTimeout(libraryCloseTimer.current);
                        event.dataTransfer.setData("text/plain", entry.label);
                        event.dataTransfer.effectAllowed = "copy";
                        setDraggingLibrary(entry);
                      }}
                      onDragEnd={() => {
                        dragActive.current = false;
                        setDraggingLibrary(null);
                        setDropIndex(null);
                        setLibraryOpen(false);
                      }}
                    >
                      <Box className="dashboard-design-thumbnail">
                        <BlockDesign item={entry} miniature />
                      </Box>
                      <Box className="library-card-meta">
                        <DragIndicatorRounded />
                        <div>
                          <Typography className="library-card-title">
                            {et(entry.label)}
                          </Typography>
                          <Typography className="library-card-desc">
                            {et(entry.description)}
                          </Typography>
                        </div>
                        <Button
                          size="small"
                          startIcon={<AddRounded />}
                          onClick={() => addLibraryItem(entry)}
                        >
                          {et("Add")}
                        </Button>
                      </Box>
                    </Paper>
                  ))}
                </Stack>
              </Box>
            );
          })()}
        <Box
          className="drag-canvas"
          onClick={(event) => {
            if (!(event.target as HTMLElement).closest(".email-block"))
              setSelected(null);
          }}
        >
          <Stack
            direction="row"
            justifyContent="space-between"
            alignItems="center"
            sx={{ mb: 1 }}
          >
            <Typography variant="overline" color="text.secondary">
              {et("Live email preview")}
            </Typography>
            <Stack
              direction="row"
              alignItems="center"
              gap={1}
              onClick={(event) => event.stopPropagation()}
            >
              <Box
                className="canvas-zoom-controls"
                role="group"
                aria-label={et("Email canvas zoom")}
              >
                <IconButton
                  size="small"
                  aria-label={et("Zoom out")}
                  disabled={canvasZoom <= 50}
                  onClick={() =>
                    setCanvasZoom((value) => Math.max(50, value - 10))
                  }
                >
                  <ZoomOutRounded />
                </IconButton>
                <Button
                  aria-label={et("Reset zoom to 100 percent")}
                  title={et("Reset zoom to 100%")}
                  onClick={() => setCanvasZoom(100)}
                >
                  {canvasZoom}%
                </Button>
                <IconButton
                  size="small"
                  aria-label={et("Zoom in")}
                  disabled={canvasZoom >= 150}
                  onClick={() =>
                    setCanvasZoom((value) => Math.min(150, value + 10))
                  }
                >
                  <ZoomInRounded />
                </IconButton>
              </Box>
              <ToggleButtonGroup
                size="small"
                exclusive
                value={device}
                onChange={(_, value) => value && setDevice(value)}
              >
                <ToggleButton value="desktop">{et("Desktop")}</ToggleButton>
                <ToggleButton value="mobile">{et("Mobile")}</ToggleButton>
              </ToggleButtonGroup>
            </Stack>
          </Stack>
          <Paper
            className="email-render-canvas"
            onDragOver={(event) => {
              event.preventDefault();
              if (event.target === event.currentTarget)
                setDropIndex(blocks.length);
            }}
            onDrop={(event) => {
              event.preventDefault();
              event.stopPropagation();
              finishDrop(dropIndex ?? blocks.length);
            }}
            sx={{
              width: device === "mobile" ? 390 : style.width,
              maxWidth: "none",
              zoom: canvasZoom / 100,
              background: "#fff",
            }}
          >
            {blocks.map((block, index) => (
              <Box key={block.id}>
                {dropIndex === index && (
                  <Box className="design-drop-indicator">{et("Drop section here")}</Box>
                )}
                <Box
                  key={block.id}
                  draggable
                  onDragStart={(event) => {
                    // Text and links inside a section are edited in place.
                    // Do not let the draggable block steal that interaction.
                    const target = event.target as HTMLElement;
                    if (target.closest('[contenteditable="true"], [data-link], input, textarea')) {
                      event.preventDefault();
                      return;
                    }
                    if (resizeStart.current) {
                      event.preventDefault();
                      return;
                    }
                    dragActive.current = true;
                    event.dataTransfer.setData("text/plain", String(block.id));
                    event.dataTransfer.effectAllowed = "move";
                    setDragging(index);
                  }}
                  onDragEnd={() => {
                    dragActive.current = false;
                    setDragging(null);
                    setDropIndex(null);
                  }}
                  onDragOver={(event) => {
                    event.preventDefault();
                    event.stopPropagation();
                    const rect = event.currentTarget.getBoundingClientRect();
                    setDropIndex(
                      index +
                        (event.clientY > rect.top + rect.height / 2 ? 1 : 0),
                    );
                  }}
                  onDrop={(event) => {
                    event.preventDefault();
                    event.stopPropagation();
                    finishDrop(dropIndex ?? index);
                  }}
                  className={`email-block ${selected === index ? "selected" : ""} ${dragging === index ? "dragging" : ""}`}
                  data-label={block.variant || block.type}
                  onClick={() => {
                    setSelected(index);
                    setInspectorTab(1);
                  }}
                >
                  <Stack direction="row" className="block-controls">
                    <IconButton
                      size="small"
                      aria-label={et("Move section up")}
                      title={et("Move section up")}
                      onClick={(e) => {
                        e.stopPropagation();
                        move(-1);
                      }}
                    >
                      <ArrowUpwardRounded />
                    </IconButton>
                    <IconButton
                      size="small"
                      aria-label={et("Move section down")}
                      title={et("Move section down")}
                      onClick={(e) => {
                        e.stopPropagation();
                        move(1);
                      }}
                    >
                      <ArrowDownwardRounded />
                    </IconButton>
                    <IconButton
                      size="small"
                      aria-label={et("Duplicate section")}
                      title={et("Duplicate section")}
                      onClick={(e) => {
                        e.stopPropagation();
                        setBlocks((current) => [
                          ...current,
                          { ...block, id: Date.now() },
                        ]);
                      }}
                    >
                      <ContentCopyRounded />
                    </IconButton>
                    <IconButton
                      size="small"
                      aria-label={et("Delete section")}
                      title={et("Delete section")}
                      onClick={(e) => {
                        e.stopPropagation();
                        discardAsset(
                          block.imageSrc,
                          usedByOtherBlock(block.imageSrc, block.id),
                        );
                        setBlocks((current) =>
                          current.filter(
                            (_, blockIndex) => blockIndex !== index,
                          ),
                        );
                        setSelected(null);
                      }}
                    >
                      <DeleteOutlineRounded />
                    </IconButton>
                  </Stack>
                  <div
                    className={`section-design-content ${blockHtml(block).includes("-scale") ? "scaled" : ""}`}
                    style={sectionVars(block)}
                    contentEditable
                    data-firebase-field="email_block_content"
                    suppressContentEditableWarning
                    onPointerDown={(event) => {
                      const target = event.target as HTMLElement;
                      activeEditableLink.current = target.closest(
                        "a[data-link], a",
                      ) as HTMLElement | null;
                      startLogoResize(event, index);
                      startImageEdit(event, index);
                    }}
                    onClick={(event) => {
                      const target = event.target as HTMLElement;
                      // Links work in the exported email, but must be inert in
                      // the editor so clicking a button never navigates away.
                      const editableLink = target.closest(
                        "a[data-link], a",
                      ) as HTMLElement | null;
                      if (editableLink) {
                        activeEditableLink.current = editableLink;
                        event.preventDefault();
                        // A contenteditable anchor can place the caret just
                        // after the anchor. Keep it inside the button so the
                        // next typed character remains part of its label.
                        requestAnimationFrame(() => {
                          if (!editableLink.isConnected) return;
                          const selection = window.getSelection();
                          if (
                            selection &&
                            selection.rangeCount > 0 &&
                            editableLink.contains(selection.anchorNode)
                          ) {
                            return;
                          }
                          editableLink.focus();
                          const range = document.createRange();
                          range.selectNodeContents(editableLink);
                          range.collapse(false);
                          selection?.removeAllRanges();
                          selection?.addRange(range);
                        });
                      }
                      const imageAction = target
                        .closest("[data-image-action]")
                        ?.getAttribute("data-image-action");
                      if (imageAction) {
                        event.preventDefault();
                        runImageAction(index, imageAction);
                        return;
                      }
                      if (logoDragged.current) {
                        logoDragged.current = false;
                        event.preventDefault();
                        return;
                      }
                      if (
                        target.closest(".image-placeholder") ||
                        target
                          .closest('div[style*="background-color:#f7f8fb"]')
                          ?.querySelector('[data-testid="ImageOutlinedIcon"]')
                      ) {
                        event.preventDefault();
                        event.stopPropagation();
                        openImagePicker(index);
                      }
                    }}
                    onBeforeInput={(event) => {
                      const input = event.nativeEvent as InputEvent;
                      const selection = window.getSelection();
                      const selectionElement =
                        selection?.anchorNode instanceof Element
                          ? selection.anchorNode
                          : selection?.anchorNode?.parentElement;
                      const selectedLink = selectionElement?.closest(
                        "a[data-link], a",
                      ) as HTMLElement | null;
                      const link = activeEditableLink.current?.isConnected
                        ? activeEditableLink.current
                        : selectedLink;
                      const text = input.data;
                      if (
                        !link ||
                        !link.isConnected ||
                        !text ||
                        (input.inputType !== "insertText" &&
                          input.inputType !== "insertFromPaste")
                      ) {
                        return;
                      }

                      const selectionInsideLink = Boolean(
                        selection?.rangeCount &&
                          link.contains(selection.anchorNode) &&
                          link.contains(selection.focusNode),
                      );
                      // Chrome can place the caret after an editable anchor.
                      // Always insert text ourselves so it remains part of
                      // the button label, whether the current range is inside
                      // the anchor or visually just after it.
                      event.preventDefault();
                      link.focus();
                      const range =
                        selectionInsideLink && selection?.rangeCount
                          ? selection.getRangeAt(0).cloneRange()
                          : document.createRange();
                      if (!selectionInsideLink) {
                        range.selectNodeContents(link);
                        range.collapse(false);
                      }
                      range.deleteContents();
                      const textNode = document.createTextNode(text);
                      range.insertNode(textNode);
                      range.setStartAfter(textNode);
                      range.collapse(true);
                      selection?.removeAllRanges();
                      selection?.addRange(range);
                    }}
                    onInput={(event) => {
                      const link = activeEditableLink.current;
                      if (!link || !link.isConnected) return;
                      // Normalize a character Chrome may have inserted as a
                      // direct sibling after the active button anchor.
                      let next = link.nextSibling;
                      while (next?.nodeType === Node.TEXT_NODE) {
                        const text = next.textContent || "";
                        next.remove();
                        if (text.trim()) link.appendChild(document.createTextNode(text));
                        next = link.nextSibling;
                      }
                    }}
                    onKeyDown={(event) => {
                      const target = event.target as HTMLElement;
                      if (
                        event.key === "Enter" &&
                        target.closest('a[data-link], a')
                      ) {
                        event.preventDefault();
                      }
                    }}
                    onBlur={(event) => {
                      const editorRoot = new DOMParser().parseFromString(
                        event.currentTarget.innerHTML,
                        "text/html",
                      ).body;
                      editorRoot
                        .querySelectorAll("[data-editor-editable-link]")
                        .forEach((link) => {
                          link.removeAttribute("contenteditable");
                          link.removeAttribute("data-editor-editable-link");
                        });
                      const html = editorRoot.innerHTML;
                      setBlocks((current) =>
                        current.map((value) =>
                          value.id === block.id
                            ? { ...value, designHtml: html }
                            : value,
                        ),
                      );
                    }}
                    dangerouslySetInnerHTML={{ __html: blockHtml(block, true) }}
                  />
                </Box>
              </Box>
            ))}
            {blocks.length === 0 && dropIndex === null && (
              <Box className="canvas-empty">
                <strong>{et("Your email is empty")}</strong>{et("Pick a category on the left, then drag a block here or click Add.")}
              </Box>
            )}
            {dropIndex === blocks.length && (
              <Box className="design-drop-indicator">{et("Drop section here")}</Box>
            )}
          </Paper>
        </Box>
        <Box className="inspector-panel">
          {selectedBlock === null ? (
            <>
              <Tabs value={0}>
                <Tab label={et("Reusable email")} />
                <Tab label={et("Style")} disabled />
              </Tabs>
              <Paper className="inspector-brand-card" sx={{ mt: 3 }}>
                <Typography className="drag-panel-kicker">{et("REUSABLE EMAIL")}</Typography>
                <Typography variant="h3" sx={{ mt: 2 }}>
                  {et("Brand system")}
                </Typography>
                <Typography color="text.secondary" fontSize="var(--fs-12)" sx={{ mt: 1 }}>
                  {et("Set default colors, typography, and layout for this whole email.")}
                </Typography>
              </Paper>
              <TextField
                fullWidth
                size="small"
                label={et("Subject line")}
                placeholder={et("What recipients see in their inbox")}
                value={subject}
                onChange={(event) => setSubject(event.target.value)}
                inputProps={{ maxLength: 998 }}
                InputLabelProps={{ shrink: true }}
                sx={{ mt: 3 }}
              />
              <Typography fontWeight={600} sx={{ mt: 3 }}>
                {et("Layout")}
              </Typography>
              <ToggleButtonGroup
                exclusive
                size="small"
                value={style.width}
                onChange={(_, value) =>
                  value && setStyle((current) => ({ ...current, width: value }))
                }
                sx={{ mt: 1 }}
              >
                <ToggleButton value={640}>{et("Default")}</ToggleButton>
                <ToggleButton value={760}>{et("Wide")}</ToggleButton>
              </ToggleButtonGroup>
              <TextField
                select
                fullWidth
                label={et("Font")}
                value="Arial"
                sx={{ mt: 3 }}
                onChange={() => undefined}
              >
                <MenuItem value="Arial">Arial</MenuItem>
                <MenuItem value="Inter">Inter</MenuItem>
                <MenuItem value="Georgia">Georgia</MenuItem>
                <MenuItem value="Verdana">Verdana</MenuItem>
              </TextField>
              {(
                [
                  ["primary", et("Primary color")],
                  ["background", et("Body background")],
                ] as const
              ).map(([key, label]) => (
                <TextField
                  key={key}
                  fullWidth
                  type="color"
                  label={label}
                  value={style[key]}
                  onChange={(event) =>
                    setStyle((current) => ({
                      ...current,
                      [key]: event.target.value,
                    }))
                  }
                  sx={{ mt: 2 }}
                />
              ))}
            </>
          ) : (
            <>
              <Typography className="drag-panel-kicker">{et("INSPECTOR")}</Typography>
              <Typography variant="h3" sx={{ mt: 1 }}>
                {selectedBlock.variant || selectedBlock.type}
              </Typography>
              <Typography color="text.secondary" fontSize="var(--fs-12)" sx={{ mt: 1 }}>
                {et("Click any text in the email to edit it. Links, social icons and style are set here.")}
              </Typography>
              {selectedLinks.length > 0 && (
                <Paper className="inspector-upload-card" sx={{ mt: 2 }}>
                  <Typography fontWeight={500} fontSize="var(--fs-12)">
                    {et("Links and buttons")}
                  </Typography>
                  {selectedLinks.map((link, linkIndex) => (
                    <Box className="inspector-link-row" key={linkIndex}>
                      <TextField
                        size="small"
                        fullWidth
                        label={link.label}
                        placeholder="https://"
                        value={link.href === "#" ? "" : link.href}
                        onChange={(event) =>
                          editSelectedHtml((root) =>
                            root
                              .querySelectorAll("[data-link]")
                              [linkIndex]?.setAttribute(
                                "href",
                                safeHref(event.target.value),
                              ),
                          )
                        }
                        InputLabelProps={{ shrink: true }}
                      />
                      <IconButton
                        size="small"
                        aria-label={`Remove ${link.label}`}
                        title={et("Remove")}
                        onClick={() =>
                          editSelectedHtml((root) =>
                            root
                              .querySelectorAll("[data-link]")
                              [linkIndex]?.remove(),
                          )
                        }
                      >
                        <DeleteOutlineRounded />
                      </IconButton>
                    </Box>
                  ))}
                </Paper>
              )}
              {selectedHasSocials && (
                <Paper className="inspector-upload-card" sx={{ mt: 2 }}>
                  <Typography fontWeight={500} fontSize="var(--fs-12)">
                    {et("Social links")}
                  </Typography>
                  {selectedSocials.map((social, socialIndex) => (
                    <Box
                      className="inspector-link-row inspector-social-row"
                      key={socialIndex}
                    >
                      <TextField
                        select
                        size="small"
                        aria-label={et("Network")}
                        value={
                          socialNetworks[social.network]
                            ? social.network
                            : "facebook"
                        }
                        onChange={(event) =>
                          editSelectedHtml((root) => {
                            const el =
                              root.querySelectorAll("[data-social]")[
                                socialIndex
                              ];
                            if (!el) return;
                            const wasDefault =
                              social.href ===
                              socialNetworks[social.network]?.url;
                            el.outerHTML = socialHtml(
                              event.target.value,
                              wasDefault ? undefined : social.href,
                            );
                          })
                        }
                      >
                        {Object.entries(socialNetworks).map(([key, item]) => (
                          <MenuItem key={key} value={key}>
                            {item.label}
                          </MenuItem>
                        ))}
                      </TextField>
                      <TextField
                        size="small"
                        fullWidth
                        placeholder="https://"
                        aria-label={et("Profile URL")}
                        value={social.href}
                        onChange={(event) =>
                          editSelectedHtml((root) =>
                            root
                              .querySelectorAll("[data-social]")
                              [socialIndex]?.setAttribute(
                                "href",
                                safeHref(event.target.value),
                              ),
                          )
                        }
                      />
                      <IconButton
                        size="small"
                        aria-label={`Remove ${socialNetworks[social.network]?.label || "social"} link`}
                        title={et("Remove")}
                        onClick={() =>
                          editSelectedHtml((root) =>
                            root
                              .querySelectorAll("[data-social]")
                              [socialIndex]?.remove(),
                          )
                        }
                      >
                        <DeleteOutlineRounded />
                      </IconButton>
                    </Box>
                  ))}
                  <Button
                    size="small"
                    variant="outlined"
                    startIcon={<AddRounded />}
                    sx={{ mt: 1.5 }}
                    disabled={
                      selectedSocials.length >=
                      Object.keys(socialNetworks).length
                    }
                    onClick={() =>
                      editSelectedHtml((root) => {
                        const used = selectedSocials.map(
                          (item) => item.network,
                        );
                        const next =
                          Object.keys(socialNetworks).find(
                            (key) => !used.includes(key),
                          ) || "facebook";
                        root
                          .querySelector("[data-socials]")
                          ?.insertAdjacentHTML("beforeend", socialHtml(next));
                      })
                    }
                  >
                    {et("Add social link")}
                  </Button>
                </Paper>
              )}
              {selectedHasLogo && (
                <Paper className="inspector-upload-card" sx={{ mt: 2 }}>
                  <Typography fontWeight={500} fontSize="var(--fs-12)">
                    {et("Logo")}
                  </Typography>
                  <Stack direction="row" gap={1} sx={{ mt: 1 }}>
                    <Button
                      component="label"
                      variant="contained"
                      size="small"
                      disabled={uploading}
                      sx={{
                        bgcolor: "#5b18bc",
                        color: "#fff",
                        "&:hover": { bgcolor: "#43108e" },
                      }}
                    >
                      {uploading
                        ? et("Uploading…")
                        : selectedBlock.imageSrc
                          ? et("Replace")
                          : et("Upload logo")}
                      <input
                        ref={imageInputRef}
                        hidden
                        type="file"
                        accept="image/*"
                        onChange={(event) => {
                          void uploadImage(event.target.files?.[0], "logo");
                          event.currentTarget.value = "";
                        }}
                      />
                    </Button>
                    {selectedBlock.imageSrc && selected !== null && (
                      <Button
                        variant="outlined"
                        size="small"
                        onClick={() => removeSelectedImage(selected)}
                      >
                        {et("Remove")}
                      </Button>
                    )}
                  </Stack>
                  {selectedBlock.imageSrc ? (
                    <>
                      <Stack
                        direction="row"
                        justifyContent="space-between"
                        sx={{ mt: 2 }}
                      >
                        <Typography fontSize="var(--fs-12)">{et("Size")}</Typography>
                        <Typography fontSize="var(--fs-12)" fontWeight={500}>
                          {selectedBlock.logoWidth ?? logoSizes.md}px wide
                        </Typography>
                      </Stack>
                      <ToggleButtonGroup
                        exclusive
                        fullWidth
                        size="small"
                        value={selectedBlock.logoWidth ?? logoSizes.md}
                        onChange={(_, value) =>
                          value && changeSelected({ logoWidth: value })
                        }
                        sx={{ mt: 1 }}
                      >
                        {Object.entries(logoSizes).map(([name, width]) => (
                          <ToggleButton
                            key={name}
                            value={width}
                            title={`${width}px`}
                          >
                            {name.toUpperCase()}
                          </ToggleButton>
                        ))}
                      </ToggleButtonGroup>
                      <Box
                        className="inspector-slider-row"
                        sx={{
                          pt: "6px !important",
                          borderBottom: "0 !important",
                        }}
                      >
                        <input
                          type="range"
                          aria-label={et("Logo width")}
                          min={40}
                          max={400}
                          step={2}
                          value={selectedBlock.logoWidth ?? logoSizes.md}
                          onChange={(event) =>
                            changeSelected({
                              logoWidth: Number(event.target.value),
                            })
                          }
                        />
                      </Box>
                      <TextField
                        size="small"
                        fullWidth
                        label={et("Logo name (alt text)")}
                        placeholder={et("Your brand name")}
                        value={selectedBlock.logoAlt ?? ""}
                        onChange={(event) =>
                          changeSelected({ logoAlt: event.target.value })
                        }
                        InputLabelProps={{ shrink: true }}
                        sx={{ mt: 1 }}
                      />
                      <Typography className="inspector-hint">
                        {et("Drag the logo in the email to resize it. Readers see the logo name when images are blocked. Best results: a transparent PNG at least twice the displayed width.")}
                      </Typography>
                    </>
                  ) : (
                    <Typography className="inspector-hint">
                      {et("No image yet, so the text logo is shown. Click it in the email to type your brand name, or upload a logo to replace it.")}
                    </Typography>
                  )}
                </Paper>
              )}
              {selectedHasImage && (
                <Paper className="inspector-upload-card" sx={{ mt: 2 }}>
                  <Typography fontWeight={500} fontSize="var(--fs-12)">
                    {et("Image")}
                  </Typography>
                  <Stack direction="row" gap={1} sx={{ mt: 1 }}>
                    <Button
                      component="label"
                      variant="contained"
                      size="small"
                      disabled={uploading}
                      sx={{
                        bgcolor: "#5b18bc",
                        color: "#fff",
                        "&:hover": { bgcolor: "#43108e" },
                      }}
                    >
                      {uploading
                        ? et("Uploading…")
                        : selectedBlock.imageSrc
                          ? et("Replace")
                          : et("Upload image")}
                      <input
                        ref={imageInputRef}
                        hidden
                        type="file"
                        accept="image/*"
                        onChange={(event) => {
                          void uploadImage(event.target.files?.[0], "image");
                          event.currentTarget.value = "";
                        }}
                      />
                    </Button>
                    {selectedBlock.imageSrc && selected !== null && (
                      <Button
                        variant="outlined"
                        size="small"
                        onClick={() => removeSelectedImage(selected)}
                      >
                        {et("Remove")}
                      </Button>
                    )}
                  </Stack>
                  {selectedBlock.imageSrc ? (
                    (() => {
                      const frame = {
                        ...imageDefaults,
                        ...selectedBlock.image,
                      };
                      const height =
                        selectedBlock.image?.height ??
                        (parseFloat(
                          selectedDom?.querySelector<HTMLElement>(
                            "[data-image-slot]",
                          )?.style.height || "",
                        ) ||
                          200);
                      const sliders = [
                        {
                          label: et("Height"),
                          value: height,
                          unit: "px",
                          min: 60,
                          max: 600,
                          step: 2,
                          set: (value: number) =>
                            changeSelectedImage({ height: value }),
                        },
                        {
                          label: et("Width"),
                          value: Math.round(
                            selectedBlock.sectionStyle?.imageWidth ?? 100,
                          ),
                          unit: "%",
                          min: 20,
                          max: 100,
                          step: 1,
                          set: (value: number) =>
                            changeSectionStyle({ imageWidth: value }),
                        },
                        ...(frame.fit === "cover"
                          ? [
                              {
                                label: et("Zoom"),
                                value: Math.round(frame.zoom * 100),
                                unit: "%",
                                min: 100,
                                max: 300,
                                step: 5,
                                set: (value: number) =>
                                  changeSelectedImage({ zoom: value / 100 }),
                              },
                            ]
                          : []),
                        {
                          label: et("Corner radius"),
                          value: frame.radius,
                          unit: "px",
                          min: 0,
                          max: 40,
                          step: 1,
                          set: (value: number) =>
                            changeSelectedImage({ radius: value }),
                        },
                      ];
                      return (
                        <>
                          <ToggleButtonGroup
                            exclusive
                            fullWidth
                            size="small"
                            value={frame.fit}
                            onChange={(_, value) =>
                              value &&
                              changeSelectedImage(
                                value === "contain"
                                  ? { fit: value, zoom: 1 }
                                  : { fit: value },
                              )
                            }
                            sx={{ mt: 2 }}
                          >
                            <ToggleButton
                              value="cover"
                              title={et("Fill the frame and crop the overflow")}
                            >
                              {et("Fill and crop")}
                            </ToggleButton>
                            <ToggleButton
                              value="contain"
                              title={et("Show the whole image inside the frame")}
                            >
                              {et("Fit whole image")}
                            </ToggleButton>
                          </ToggleButtonGroup>
                          {sliders.map((slider) => (
                            <Box
                              className="inspector-slider-row"
                              key={slider.label}
                            >
                              <Stack
                                direction="row"
                                justifyContent="space-between"
                              >
                                <Typography fontSize="var(--fs-12)">
                                  {slider.label}
                                </Typography>
                                <Typography fontSize="var(--fs-12)" fontWeight={500}>
                                  {slider.value}
                                  {slider.unit}
                                </Typography>
                              </Stack>
                              <input
                                type="range"
                                aria-label={`Image ${slider.label.toLowerCase()}`}
                                min={slider.min}
                                max={slider.max}
                                step={slider.step}
                                value={slider.value}
                                onChange={(event) =>
                                  slider.set(Number(event.target.value))
                                }
                              />
                            </Box>
                          ))}
                          <Button
                            variant="outlined"
                            size="small"
                            sx={{ mt: 1.5 }}
                            onClick={() =>
                              changeSelectedImage({ x: 50, y: 50, zoom: 1 })
                            }
                          >
                            {et("Centre and reset zoom")}
                          </Button>
                          <TextField
                            size="small"
                            fullWidth
                            label={et("Image description (alt text)")}
                            placeholder={et("Describe the image")}
                            value={selectedBlock.image?.alt ?? ""}
                            onChange={(event) =>
                              changeSelectedImage({ alt: event.target.value })
                            }
                            InputLabelProps={{ shrink: true }}
                            sx={{ mt: 2 }}
                          />
                          <Typography className="inspector-hint">
                            {et("Use the toolbar on the image to replace, zoom or delete it. Drag the white handles to resize: sides change the width, the bottom changes the height, corners change both. Drag the image itself to choose which part shows; if it does not move, zoom in first.")}
                          </Typography>
                        </>
                      );
                    })()
                  ) : (
                    <Typography className="inspector-hint">
                      {et("Click the grey placeholder in the email or upload an image here.")}
                    </Typography>
                  )}
                </Paper>
              )}
              <TextField
                select
                fullWidth
                label={et("Font")}
                value={selectedBlock.sectionStyle?.font || "Arial, sans-serif"}
                onChange={(event) =>
                  changeSectionStyle({ font: event.target.value })
                }
                sx={{ mt: 2 }}
              >
                <MenuItem value="Arial, sans-serif">Arial</MenuItem>
                <MenuItem value="Inter, sans-serif">Inter</MenuItem>
                <MenuItem value="Georgia, serif">Georgia</MenuItem>
                <MenuItem value="Verdana, sans-serif">Verdana</MenuItem>
              </TextField>
              {(
                [
                  ["headingSize", et("Heading size"), 18, 64, 1],
                  ["textSize", et("Text size"), 10, 28, 1],
                  ["lineHeight", et("Line height"), 1, 2.2, 0.1],
                  ["padding", et("Section spacing"), 0, 64, 1],
                ] as const
              )
                .filter(([key]) =>
                  key === "headingSize"
                    ? selectedText.heading
                    : key === "padding" || selectedText.text,
                )
                .map(([key, label, min, max, step]) => (
                  <Box className="inspector-slider-row" key={key}>
                    <Stack direction="row" justifyContent="space-between">
                      <Typography fontSize="var(--fs-12)">{label}</Typography>
                      <Typography fontSize="var(--fs-12)" fontWeight={500}>
                        {selectedBlock.sectionStyle?.[key] ??
                          styleDefaults(selectedBlock)[key]}
                        {key === "lineHeight" ? "" : "px"}
                      </Typography>
                    </Stack>
                    <input
                      type="range"
                      min={min}
                      max={max}
                      step={step}
                      value={
                        selectedBlock.sectionStyle?.[key] ??
                        styleDefaults(selectedBlock)[key]
                      }
                      onChange={(event) =>
                        changeSectionStyle({
                          [key]: Number(event.target.value),
                        })
                      }
                    />
                  </Box>
                ))}
              {(
                [
                  ["primary", et("Primary color")],
                  ["heading", et("Heading color")],
                  ["text", et("Text color")],
                  ["background", et("Section background")],
                ] as const
              ).map(([key, label]) => (
                <TextField
                  key={key}
                  fullWidth
                  type="color"
                  label={label}
                  value={
                    {
                      ...styleDefaults(selectedBlock),
                      ...selectedBlock.sectionStyle,
                    }[key]
                  }
                  onChange={(event) =>
                    changeSectionStyle({ [key]: event.target.value })
                  }
                  sx={{ mt: 1.5 }}
                />
              ))}
              <Button
                variant="outlined"
                onClick={() => changeSelected({ sectionStyle: undefined })}
                sx={{ mt: 2 }}
              >
                {et("Reset section style")}
              </Button>
            </>
          )}
        </Box>
      </Box>
      {preview && (
        <EmailPreviewDialog
          title={name}
          html={previewHtml}
          projectId={projectId}
          subject={emailSubject}
          translations={translations}
          sourceLanguage={sourceLanguage}
          fallbackLanguage={fallbackLanguage}
          onClose={() => setPreview(false)}
          onNotice={onNotice}
        />
      )}
    </Box>
  );
}
function CampaignReview({
  name,
  subject,
  onNameChange,
  onSubjectChange,
  html,
  editor,
  onBack,
  onSaveLater,
  onNotice,
}: {
  name: string;
  subject: string;
  onNameChange: (value: string) => void;
  onSubjectChange: (value: string) => void;
  html: string;
  editor: string;
  onBack: () => void;
  onSaveLater: () => void;
  onNotice: (message: string) => void;
}) {
  const { et } = useEmailText();
  const [deliveryMode, setDeliveryMode] = useState<"immediately" | "specific">(
    "immediately",
  );
  // ponytail: the preheader is not stored or sent yet; it lives here until the campaign API has a field for it
  const [preheader, setPreheader] = useState("");
  const { active } = useActiveProject();
  const settings = useEmailSettings(active?.id).query;
  const sender = {
    loading: !active || settings.isPending,
    ready: settings.data?.productionSendingEnabled === true,
    blockers: settings.data?.sending?.blockers,
  };
  // The backend adds what needs a server (link lookups, payload size). It does not read the subject for
  // those, so the query follows the content only and typing a subject sends nothing.
  const backend = useQuery({
    queryKey: ["projects", active?.id, "deliverability", html],
    queryFn: () =>
      emailApi.deliverabilityCheck(active!.id, {
        subject: subject.trim() || "Campaign",
        html,
      }),
    enabled: Boolean(active && html),
    staleTime: Infinity,
    retry: false,
  });
  const findings = useMemo(
    () => [
      ...analyzeEmail({
        subject,
        html,
        ownHosts: [
          typeof window === "undefined" ? "" : window.location.hostname,
          settings.data?.sendingDomain ?? "",
        ],
      }),
      ...fromBackend(backend.data?.warnings ?? []),
    ],
    [subject, html, settings.data?.sendingDomain, backend.data],
  );
  return (
    <Box className="campaign-review-screen">
      <Box className="campaign-review-inner">
        <Stack
          className="campaign-review-topbar"
          direction="row"
          justifyContent="space-between"
          alignItems="center"
        >
          <Button startIcon={<ArrowBackRounded />} onClick={onBack}>
            {et("Back to editor")}
          </Button>
          <Button
            variant="outlined"
            onClick={() => {
              onSaveLater();
              onNotice(et("Campaign saved for later"));
            }}
          >
            {et("Save for later")}
          </Button>
        </Stack>
        <Stack
          className="campaign-review-heading"
          direction={{ xs: "column", md: "row" }}
          justifyContent="space-between"
          gap={2}
        >
          <Box>
            <Typography className="campaign-eyebrow">{et("Campaign setup")}</Typography>
            <Typography variant="h1" component="h2">{et("Review your campaign")}</Typography>
            <Typography color="text.secondary">
              {et("Check the details, preview your email, and send when you’re ready.")}
            </Typography>
          </Box>
          <Chip
            className="campaign-ready"
            color="success"
            size="small"
            label={et("Draft ready for review")}
          />
        </Stack>
        <Box className="campaign-review-grid">
          <Stack gap={2.5}>
            <Paper className="campaign-review-card">
              <Stack
                direction="row"
                justifyContent="space-between"
                alignItems="flex-start"
                gap={2}
              >
                <Box>
                  <Typography variant="h3">{et("Campaign details")}</Typography>
                  <Typography color="text.secondary" fontSize="var(--fs-12)">
                    {et("Give your campaign a clear identity.")}
                  </Typography>
                </Box>
                <Chip label={editor} size="small" />
              </Stack>
              <TextField
                fullWidth
                label={et("Campaign name")}
                value={name}
                onChange={(event) => onNameChange(event.target.value)}
              />
              <TextField
                fullWidth
                label={et("Subject line")}
                value={subject}
                placeholder={et("Add a subject")}
                onChange={(event) => onSubjectChange(event.target.value)}
              />
              <TextField
                fullWidth
                label={et("Preheader (optional)")}
                value={preheader}
                placeholder={et("A short preview of your email content")}
                onChange={(event) => setPreheader(event.target.value)}
              />
            </Paper>
            <ReviewInfoCard
              icon={<EmailRounded />}
              title={et("Sender details")}
              copy={et("These details come from Email Marketing settings.")}
            >
              <Box className="review-info-grid">
                <span>
                  <small>{et("From name")}</small>
                  <b>PixlPush</b>
                </span>
                <span>
                  <small>{et("From email")}</small>
                  <b>hello@pixlpush.com</b>
                </span>
              </Box>
            </ReviewInfoCard>
            <ReviewInfoCard
              icon={<InsertEmoticonRounded />}
              title={et("Recipients")}
              copy={et("Who should receive this campaign?")}
            >
              <Select fullWidth size="small" value="All eligible users">
                <MenuItem value="All eligible users">
                  {et("All eligible users")}
                </MenuItem>
              </Select>
              <Typography color="text.secondary" fontSize="var(--fs-12)" sx={{ mt: 1.5 }}>
                {et("You can change your recipient selection before the campaign is sent.")}
              </Typography>
              <Typography fontWeight={500} fontSize="var(--fs-12)" sx={{ mt: 1 }}>
                87,493 {et("eligible recipients")}
              </Typography>
            </ReviewInfoCard>
            <Paper className="campaign-review-card">
              <Stack direction="row" gap={1.5} alignItems="flex-start">
                <Box className="review-icon">
                  <ScheduleRounded />
                </Box>
                <Box>
                  <Typography variant="h3">{et("Schedule delivery")}</Typography>
                  <Typography color="text.secondary" fontSize="var(--fs-12)">
                    {et("Leave it blank to start delivery now, or choose a future time.")}
                  </Typography>
                </Box>
              </Stack>
              <Tabs
                value={deliveryMode}
                onChange={(_, value) => setDeliveryMode(value)}
                aria-label={et("Delivery time")}
              >
                <Tab value="immediately" label={et("Immediately")} />
                <Tab value="specific" label={et("Specific date")} />
              </Tabs>
              {deliveryMode === "specific" ? (
                <Box className="review-schedule-panel">
                  <TextField
                    fullWidth
                    type="date"
                    label={et("Date")}
                    InputLabelProps={{ shrink: true }}
                  />
                  <Stack direction="row" gap={1} sx={{ mt: 1.5 }}>
                    <TextField size="small" label={et("Hour")} defaultValue="12" />
                    <TextField size="small" label={et("Minute")} defaultValue="00" />
                    <Select size="small" defaultValue="AM">
                      <MenuItem value="AM">AM</MenuItem>
                      <MenuItem value="PM">PM</MenuItem>
                    </Select>
                  </Stack>
                  <Typography className="review-timezone">
                    {et("Scheduled using your workspace timezone (UTC+1).")}
                  </Typography>
                </Box>
              ) : (
                <Typography className="review-note">
                  {et("Immediate campaigns start through the background delivery pipeline.")}
                </Typography>
              )}
            </Paper>
          </Stack>
          <Paper className="campaign-review-card campaign-review-preview">
            <Stack
              direction="row"
              justifyContent="space-between"
              alignItems="center"
            >
              <Box>
                <Typography variant="h3">{et("Email preview")}</Typography>
                <Typography color="text.secondary" fontSize="var(--fs-12)">
                  {et("This is how your campaign will look.")}
                </Typography>
              </Box>
              <Button variant="outlined" onClick={onBack}>
                {et("Edit content")}
              </Button>
            </Stack>
            <Paper
              className="review-email-frame"
              dangerouslySetInnerHTML={{
                __html: html || "<p>Your email content will appear here.</p>",
              }}
            />
          </Paper>
        </Box>
        <Box sx={{ mt: 3 }}>
          <DeliverabilityCheck findings={findings} sender={sender} />
        </Box>
        <Paper className="campaign-review-footer">
          <Box>
            <Typography fontWeight={600}>
              {et("Ready to send this campaign?")}
            </Typography>
            <Typography color="text.secondary" fontSize="var(--fs-12)">
              {et("The campaign is prepared locally and can be sent when you are ready.")}
            </Typography>
          </Box>
          <Button
            variant="contained"
            startIcon={<SendRounded />}
            disabled={!sender.ready || blocksSending(findings)}
            onClick={() => onNotice("Campaign ready to send locally")}
          >
            {et("Send campaign")}
          </Button>
        </Paper>
      </Box>
    </Box>
  );
}

function ReviewInfoCard({
  icon,
  title,
  copy,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  copy: string;
  children: React.ReactNode;
}) {
  return (
    <Paper className="campaign-review-card">
      <Stack direction="row" gap={1.5} alignItems="flex-start">
        <Box className="review-icon">{icon}</Box>
        <Box>
          <Typography variant="h3">{title}</Typography>
          <Typography color="text.secondary" fontSize="var(--fs-12)">
            {copy}
          </Typography>
        </Box>
      </Stack>
      <Box sx={{ mt: 2 }}>{children}</Box>
    </Paper>
  );
}
