import {
  Component,
  Fragment,
  StrictMode,
  Suspense,
  type ChangeEvent,
  type FormEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
  type PointerEvent as ReactPointerEvent,
  type SyntheticEvent,
  lazy,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from "react";
import { FolderWorkspace, folderScopeLabel, folderScopeQuery } from "./ui/FolderWorkspace";
import { ItemContextMenu, ItemContextSubmenu } from "./ui/ItemContextMenu";
import { SharedClipboardConnect } from "./ui/SharedClipboardConnect";
import { SharedClipboardLibrary } from "./ui/SharedClipboardLibrary";
import { SharedConnectionStatus } from "./ui/SharedConnectionStatus";
import { FolderSidebarLayout } from "./ui/FolderSidebarLayout";
import { ClipFileExportDialog, useClipFileExport } from "./ui/ClipFileExport";
import { SharedClipboardFeed } from "./ui/SharedClipboardFeed";
import { createPortal } from "react-dom";
import { createRoot, type Root } from "react-dom/client";
import {
  MantineProvider,
  Menu,
} from "@mantine/core";
import { invoke } from "@tauri-apps/api/core";
import { createPickerHistoryClient, isPickerReadSuperseded } from "./shared/pickerHistoryReader";
import { emitTo, listen, type Event } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { useVirtualizer } from "@tanstack/react-virtual";
import ArrowLeft from "lucide-react/dist/esm/icons/arrow-left.mjs";
import Bookmark from "lucide-react/dist/esm/icons/bookmark.mjs";
import Check from "lucide-react/dist/esm/icons/check.mjs";
import CheckCheck from "lucide-react/dist/esm/icons/check-check.mjs";
import CircleHelp from "lucide-react/dist/esm/icons/circle-help.mjs";
import CircleSlash from "lucide-react/dist/esm/icons/circle-slash.mjs";
import ClipboardCheck from "lucide-react/dist/esm/icons/clipboard-check.mjs";
import ClipboardPaste from "lucide-react/dist/esm/icons/clipboard-paste.mjs";
import Command from "lucide-react/dist/esm/icons/command.mjs";
import Copy from "lucide-react/dist/esm/icons/copy.mjs";
import CornerDownLeft from "lucide-react/dist/esm/icons/corner-down-left.mjs";
import FileCode2 from "lucide-react/dist/esm/icons/file-code-2.mjs";
import Download from "lucide-react/dist/esm/icons/download.mjs";
import Folder from "lucide-react/dist/esm/icons/folder.mjs";
import Flag from "lucide-react/dist/esm/icons/flag.mjs";
import ListChecks from "lucide-react/dist/esm/icons/list-checks.mjs";
import ListRestart from "lucide-react/dist/esm/icons/list-restart.mjs";
import LockKeyhole from "lucide-react/dist/esm/icons/lock-keyhole.mjs";
import LockKeyholeOpen from "lucide-react/dist/esm/icons/lock-keyhole-open.mjs";
import MoreVertical from "lucide-react/dist/esm/icons/more-vertical.mjs";
import Pencil from "lucide-react/dist/esm/icons/pencil.mjs";
import PanelLeftOpen from "lucide-react/dist/esm/icons/panel-left-open.mjs";
import Plus from "lucide-react/dist/esm/icons/plus.mjs";
import Radio from "lucide-react/dist/esm/icons/radio.mjs";
import Search from "lucide-react/dist/esm/icons/search.mjs";
import Settings2 from "lucide-react/dist/esm/icons/settings-2.mjs";
import Sparkles from "lucide-react/dist/esm/icons/sparkles.mjs";
import Square from "lucide-react/dist/esm/icons/square.mjs";
import Tags from "lucide-react/dist/esm/icons/tags.mjs";
import Trash2 from "lucide-react/dist/esm/icons/trash-2.mjs";
import X from "lucide-react/dist/esm/icons/x.mjs";
import ZoomIn from "lucide-react/dist/esm/icons/zoom-in.mjs";
import { copicuMantineTheme } from "./mantineTheme";
import { applyCopicuAppearance, getActionSize, getDensityMetrics, getImagePreviewHeight } from "./themeCatalog";
import type {
  ActionContext,
  ActionDefinition,
  ActionEffect,
  ActionRunResult,
  ActionTrigger,
  ActivateItemRequest,
  ActivationOptions,
  ActiveScenarioSession,
  ClipKind,
  CompoundHotkeyPendingEvent,
  CreateHistoryItemRequest,
  CreateHistoryItemResult,
  CreateSavedHistoryViewRequest,
  CreateScenarioFromQueryRequest,
  CreateTagRequest,
  FolderScope,
  FolderSummary,
  EnterAction,
  FindCloseRequest,
  FindCloseResponse,
  FindCancelOwnerResponse,
  FindFieldMatches,
  FindItemMatches,
  FindMatchesForItemsRequest,
  FindMatchesForItemsResponse,
  FindNavigateRequest,
  FindNavigateResponse,
  FindOccurrence,
  FindResolveAnchorRequest,
  FindResolveAnchorResponse,
  FindStartRequest,
  FindStartResponse,
  FindTargetRequest,
  FindTargetResponse,
  MetadataFocusTarget,
  MetadataSelectionIntent,
  MetadataSelectionPayload,
  MarkdownOutputPayload,
  RunActionRequest,
  SavedHistoryView,
  Scenario,
  SetHistoryItemsMarkedRequest,
  SetHistoryQueryMarkedRequest,
  TagSummary,
  ToastItem,
  ToastOptions,
  UiHostRequest,
  UpdateTagConfigRequest,
  WhichKeyEntry,
  WhichKeyState,
} from "./shared/contracts";
import type { AssistantContext } from "./shared/assistant";
import { setupAutomaticUpdates, type AutoUpdateStatus } from "./autoUpdate";
import { localPreviewImageSource } from "./shared/previewMedia";
import {
  classifyStructuredSearchDraft,
  scenarioCommandSearch,
  tagKey,
  shouldHoldStructuredSearchDraft,
} from "./shared/search";
import {
  appliedQueryMutationFields,
  appliedSearchRequestFields,
  createPickerSearchState,
  isAppliedSearchDescriptor,
  pickerSearchReducer,
  type AppliedSearchDescriptor,
  type AppliedSearchPage,
} from "./shared/searchSnapshot";
import {
  DEFAULT_SETTINGS,
  normalizeSettings,
  type AppSettings,
  type SearchTriggerMode,
} from "./shared/settings";
import { queryHasExplicitSearchScope, queryHasValidSearchScope, replaceQueryScopes, resolveSearchScopeQuery, scopeQuery, scopeSelectionFromQuery, scopeSummary, type SearchScopeSelection } from "./shared/searchScopes";
import { SearchScopePicker } from "./ui/SearchScopeEditor";
import { useImageHoverPreview } from "./ui/ImageHoverPreview";
import {
  UiBadge,
  UiButton,
  UiCheckbox,
  UiIconButton,
  UiKbd,
  UiLoader,
  UiAlert,
  UiPaper,
  UiTextarea,
  UiTextInput,
  UiTooltip,
  UiUnstyledButton,
} from "./ui/controls";
import { ShortcutBadge } from "./ui/ShortcutBadge";
import { ToastStack } from "./ui/ToastStack";
import { ScenarioCreator } from "./ui/ScenarioSwitcher";
import { SavedViewCreator } from "./ui/SavedViewCreator";
import { MetadataInspector, createEmptyMetadataSnapshot } from "./ui/MetadataInspector";
import { QueryEditor, type QueryEditorHandle, type QueryEditorReadyPhase } from "./ui/QueryEditor";
import {
  PickerContextStrip,
  PickerFeed,
  PickerHeader,
  PickerStatusAnnouncer,
} from "./ui/PickerShell";
import { FindBar, type FindBarStatus } from "./ui/FindBar";
import { FindHighlightedText, findFieldMatches } from "./ui/FindHighlight";
import { CustomWindowFrame } from "./ui/window/CustomWindowFrame";
import { recordWindowChromeEvent } from "./ui/window/windowChrome";
import "@mantine/core/styles.css";
import "./styles.css";

type RenderCrashBoundaryProps = {
  children: ReactNode;
};

type RenderCrashBoundaryState = {
  error: Error | null;
};

class RenderCrashBoundary extends Component<
  RenderCrashBoundaryProps,
  RenderCrashBoundaryState
> {
  state: RenderCrashBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): RenderCrashBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error("Copicu renderer crashed", error, info.componentStack);
    recordRendererDiagnostic("react-crash", `${error.message}\n${info.componentStack}`);
  }

  render() {
    if (this.state.error) {
      return (
        <div className="renderer-crash">
          <strong>Copicu renderer failed to start.</strong>
          <span>{this.state.error.message}</span>
        </div>
      );
    }

    return this.props.children;
  }
}

type CaptureStats = {
  captured_count: number;
  captured_image_count: number;
  ignored_duplicate_count: number;
  ignored_empty_count: number;
  ignored_image_with_text_count: number;
  self_write_suppressed_count: number;
  read_error_count: number;
  event_count: number;
};

type ClipboardProbe = {
  platform: string;
  sequence_number: number | null;
  format_count: number;
  has_text: boolean;
  has_html: boolean;
  has_rtf: boolean;
  has_image: boolean;
  has_files: boolean;
  file_count: number | null;
  formats: Array<{
    id: number;
    name: string;
    kind: string;
    handle_size_bytes: number | null;
  }>;
};

type CaptureEvent = {
  index: number;
  at_unix_ms: number;
  outcome:
    | "captured_text"
    | "captured_image"
    | "ignored_duplicate_or_coalesced"
    | "ignored_empty"
    | "self_write_suppressed"
    | "read_error";
  has_probe: boolean;
  probe_error: string | null;
  probe: ClipboardProbe | null;
  text_preview: string | null;
  text_char_count: number | null;
};

type CaptureSnapshot = {
  stats: CaptureStats;
  events: CaptureEvent[];
};

type HistorySearchMatch = {
  field: "content" | "title" | "notes" | "tags" | "context" | "mime" | "kind";
  before: string;
  matched: string;
  after: string;
};

type HistoryItem = {
  id: number;
  folderId: number | null;
  content_kind: "text" | string;
  text: string;
  preview_text: string;
  text_char_count: number;
  includes_content: boolean;
  normalized_hash: string;
  created_at_unix_ms: number;
  last_used_at_unix_ms: number;
  last_copied_at_unix_ms: number;
  last_received_at_unix_ms?: number | null;
  copy_count: number;
  mime_primary: string | null;
  blob_path: string | null;
  thumbnail_path: string | null;
  byte_size: number | null;
  width: number | null;
  height: number | null;
  thumbnail_data_url: string | null;
  title: string | null;
  notes: string | null;
  tags: string | null;
  search_matches?: HistorySearchMatch[];
  is_marked: boolean;
  marked_at_unix_ms: number | null;
  is_inbox: boolean;
  inbox_at_unix_ms: number | null;
};

type HistoryPageCursor = {
  afterIsInbox: boolean;
  afterInboxAtUnixMs: number | null;
  afterSortUnixMs: number;
  afterId: number;
};
type HistoryPaginationBlock = {
  descriptorFingerprint: string;
  cursor: HistoryPageCursor;
  error: string;
};

const sameHistoryPageCursor = (left: HistoryPageCursor | null, right: HistoryPageCursor | null) =>
  left !== null
  && right !== null
  && left.afterIsInbox === right.afterIsInbox
  && left.afterInboxAtUnixMs === right.afterInboxAtUnixMs
  && left.afterSortUnixMs === right.afterSortUnixMs
  && left.afterId === right.afterId;

type HistoryPageRequest = {
  query: string;
  cursor: HistoryPageCursor | null;
  limit: number;
};

type HistorySearchRequest = HistoryPageRequest & {
  displayQuery?: string | null;
  mode?: "plain" | "structured" | "ai";
  includeContent?: boolean;
  includeCounts?: boolean;
  explain?: boolean;
  plan?: unknown | null;
  aiContext?: AiScriptContext | null;
  appliedDescriptor?: AppliedSearchDescriptor | null;
};

type SearchQueryChip = {
  label: string;
  queryWithoutClause: string;
};

type SearchQueryDiagnostic = {
  severity: "warning" | "error";
  code: string;
  message: string;
};

type SearchQueryExplanation = {
  version: number;
  chips: SearchQueryChip[];
  diagnostics: SearchQueryDiagnostic[];
};

type HistoryPage = {
  items: HistoryItem[];
  nextCursor: HistoryPageCursor | null;
  totalCount?: number;
  filteredCount?: number;
  interpretedQuery?: string | null;
  explanation?: string | null;
  queryExplanation?: SearchQueryExplanation | null;
  warnings?: string[];
  appliedDescriptor?: AppliedSearchDescriptor | null;
};

type SearchInterpretation = {
  mode: "ai" | "structured";
  query: string;
  explanation: string | null;
  chips: SearchQueryChip[];
  diagnostics: SearchQueryDiagnostic[];
  warnings: string[];
} | null;

type SearchReplayToken = {
  query: string;
  intentGeneration: number;
  appliedGeneration: number;
  reason: "foreground" | "draft";
};

type SearchFailureReplay = {
  source: "foreground" | "background";
  query: string;
  intentGeneration: number;
  descriptor: AppliedSearchDescriptor | null;
};

type PendingFilterLock = {
  query: string;
  intentGeneration: number;
};

type AiScriptContext = {
  currentQuery: string;
  visibleItemIds: number[];
  activeItemId: number | null;
  currentItemId: number | null;
  selectedItemIds: number[];
};

type PickerSessionSnapshot = {
  reset: boolean;
  generation: number;
  pendingActivationItemId: number | null;
};


type EditDraft = {
  id: number;
  text: string;
  mimePrimary: string;
  originalText: string;
  normalizedHash: string;
  metadataPayload: MetadataSelectionPayload;
};

type InlineEditDraft = Pick<EditDraft, "id" | "text" | "mimePrimary">;

type CreateItemDraft = {
  text: string;
  title: string | null;
  notes: string | null;
  tags: string[];
  folder?: MetadataSelectionIntent["folder"];
  metadataPayload: MetadataSelectionPayload;
};

const CREATE_METADATA_PAYLOAD = {
  snapshot: createEmptyMetadataSnapshot(),
  focusTarget: "overview" as const,
};


type OpenedSavedView = {
  id: number;
  title: string;
  query: string;
};

type PickerFilterEvent = {
  query: string;
  requestId?: string;
  view?: Omit<OpenedSavedView, "query">;
};

type MarkdownImage = {
  alt: string;
  src: string;
  raw: string;
};

type MarkdownSegment =
  | { kind: "text"; text: string; canonicalSegment?: number }
  | { kind: "image"; image: MarkdownImage; canonicalSegment?: number };

type ItemMenuAnchor = {
  itemId: number;
  x: number;
  y: number;
};


type CommandPaletteState = {
  query: string;
  activeIndex: number;
};

type ActionPickerState = {
  query: string;
  activeIndex: number;
};

type ActionPickerEntry = {
  action: ActionDefinition;
  trigger: ActionTrigger;
  contextLabel: string;
};

type CommandPaletteEntry =
  | {
      id: string;
      kind: "navigation";
      group: "History" | "Saved searches" | "Tags" | "Assistant";
      title: string;
      description: string;
      query: string;
      savedView: SavedHistoryView | null;
    }
  | {
      id: string;
      kind: "action";
      group: "Actions";
      action: ActionDefinition;
    };

type FindUiState = {
  active: boolean;
  needle: string;
  sessionId: string | null;
  filterFingerprint: string | null;
  generation: number;
  status: FindBarStatus;
  total: number;
  currentOrdinal: number | null;
  currentTarget: FindOccurrence | null;
  error: string | null;
  recoveryAttempted: boolean;
};

type FindStartRunner = (
  needle: string,
  generation: number,
  recoveryAttempted?: boolean,
  preferredOrdinal?: number | null,
  preferredTarget?: FindOccurrence | null,
) => Promise<void>;

const outcomeLabel: Record<CaptureEvent["outcome"], string> = {
  captured_text: "Captured",
  captured_image: "Image",
  ignored_duplicate_or_coalesced: "Duplicate",
  ignored_empty: "Empty",
  self_write_suppressed: "Self-write",
  read_error: "No text",
};

const PAGE_STEP = 6;
const HISTORY_PAGE_LIMIT = 60;
const MARKED_ACTION_PAGE_LIMIT = 100;
const HISTORY_PREFETCH_THRESHOLD = 24;
const ITEM_MENU_WIDTH = 260;
const ITEM_MENU_HEIGHT = 302;
const ITEM_MENU_OFFSET = 6;
const DEFAULT_TOAST_DURATION_MS = 3600;
const STICKY_TOAST_DURATION_MS = 0;
const WHICHKEY_REVEAL_DELAY_MS = 300;
const NOTIFICATIONS_WINDOW_LABEL = "notifications";
const UI_HOST_WINDOW_LABEL = "ui-host";
const SETTINGS_WINDOW_LABEL = "settings";
const AI_OUTPUT_WINDOW_LABEL = "ai-output";
const METADATA_WINDOW_LABEL = "metadata";
const ITEM_PREVIEW_WINDOW_LABEL = "item-preview";
const ASSISTANT_WINDOW_LABEL = "assistant";
const WHICHKEY_WINDOW_LABEL = "whichkey";
const NOTIFICATION_TOAST_EVENT = "copicu://toast";
const UI_HOST_REQUEST_EVENT = "copicu://ui-host/request";
const AI_OUTPUT_OPEN_EVENT = "copicu://ai-output/open";
const COMPOUND_HOTKEY_PENDING_EVENT = "copicu://hotkeys/compound-pending";
const COMMAND_PALETTE_OPEN_EVENT = "copicu://command-palette/open";
const SETTINGS_UPDATED_EVENT = "copicu://settings/updated";
const PICKER_FILTER_EVENT = "copicu://picker/filter";
const PICKER_HIDDEN_EVENT = "copicu://picker/hidden";
const PICKER_SHOWN_EVENT = "copicu://picker/shown";
const PICKER_ACTIVE_ITEM_EVENT = "copicu://picker/active-item";
const PICKER_FOCUS_EVENT = "copicu://picker/focus";
const METADATA_EDIT_ACTIVE_EVENT = "copicu://metadata/edit-active";
const EXTERNAL_EDITOR_EDIT_ACTIVE_EVENT = "copicu://external-editor/edit-active";
const METADATA_SELECTION_SAVED_EVENT = "copicu://metadata/selection-saved";
const METADATA_SELECTION_CANCELLED_EVENT = "copicu://metadata/selection-cancelled";
const HISTORY_CHANGED_EVENT = "copicu://history/changed";
const SCENARIO_SESSION_CHANGED_EVENT = "copicu://scenario/session-changed";
const NOTIFICATIONS_WINDOW_WIDTH = 340;
const NOTIFICATION_ROW_HEIGHT = 78;
const NOTIFICATIONS_WINDOW_CHROME = 10;
const NOTIFICATIONS_WINDOW_MAX_HEIGHT = 430;
const FEED_ITEM_BORDER_CHROME = 2;
const FEED_ITEM_TITLE_ESTIMATE = 21;
const FEED_ITEM_METADATA_VERTICAL_CHROME = 13;
const FEED_ITEM_METADATA_LINE_HEIGHT = 15;
const FEED_ITEM_PREVIEW_LINE_HEIGHT = 17;
const TEXT_PREVIEW_ESTIMATED_CHARS_PER_LINE = 72;
const METADATA_ESTIMATED_CHARS_PER_LINE = 52;
const NARROW_IMAGE_PREVIEW_MAX_HEIGHT = 164;
const FEED_ITEM_ACTION_TOP_OFFSET = 8;
const SUPPORTED_SCRIPT_CAPABILITIES = new Set([
  "history:read-content",
  "history:search",
  "history:create",
  "history:write-metadata",
  "history:promote",
  "metadata:read-tags",
  "metadata:edit-active",
  "history:delete",
  "clipboard:read",
  "clipboard:write",
  "ui:toast",
  "ui:notify",
  "ui:alert",
  "ui:confirm",
  "ui:input",
  "ui:markdown-output",
  "ai:summarize",
  "log:write",
  "enrichment:run",
  "enrichment:read",
  "commands:run",
  "picker:open",
  "picker:filter",
  "picker:activate",
  "picker:show",
  "picker:hide",
  "window:remember-previous",
  "window:focus-previous",
  "input:paste",
]);

const BUILTIN_ACTIONS = {
  newItem: "builtin.newItem",
  pastePlain: "builtin.pastePlain",
  joinSelected: "builtin.joinSelected",
  queueSelectedBottomToTop: "builtin.queueSelectedBottomToTop",
  openUrl: "builtin.openUrl",
  extractImageText: "builtin.extractImageText",
  copyImageText: "builtin.copyImageText",
} as const;

const NEW_ITEM_ACTION: ActionDefinition = {
  id: BUILTIN_ACTIONS.newItem,
  title: "New item",
  description: "Create a clipboard history item without touching the clipboard.",
  shortcut: "Ctrl+N",
  triggers: ["commandPalette"],
  input: {
    source: "none",
    selection: "optional",
    kinds: null,
    mime: null,
    query: null,
  },
  capabilities: ["history:write"],
  builtin: true,
  source: "builtin",
  script: null,
  diagnostics: [],
  logging: null,
};

const NULL_ACTION: ActionDefinition = {
  ...NEW_ITEM_ACTION,
  id: "builtin.none",
  title: "",
  triggers: [],
  capabilities: [],
};

const COPY_AND_HIDE_ACTIVATION: ActivationOptions = {
  copy: true,
  markUsed: true,
  hidePicker: true,
  focusPrevious: false,
  paste: false,
  pasteShortcut: "default",
};

const PASTE_AND_HIDE_ACTIVATION: ActivationOptions = {
  copy: true,
  markUsed: true,
  hidePicker: true,
  focusPrevious: true,
  paste: true,
  pasteShortcut: "default",
};

function normalizeRetentionCount(value: number | string): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return 0;
  }
  if (value === 0) {
    return 0;
  }
  return Math.min(100000, Math.max(100, Math.round(value)));
}

function activateHostItem(request: ActivateItemRequest) {
  return invoke("activate_item", { request });
}

function applyAppearance(appearance: AppSettings["appearance"]) {
  applyCopicuAppearance(document.documentElement, appearance);
}

function appearanceLayoutKey(appearance: AppSettings["appearance"]) {
  return [
    appearance.density,
    appearance.imagePreview,
    appearance.itemActions,
    appearance.actionSize,
    appearance.textPreviewLines,
    appearance.itemDetails,
  ].join(":");
}

function historySearch(request: HistorySearchRequest) {
  return invoke<HistoryPage>("history_search", { request });
}

const pickerHistoryReader = createPickerHistoryClient<HistorySearchRequest, HistoryPage>(invoke);

function getHistoryItem(id: number) {
  return invoke<HistoryItem>("get_history_item", { id });
}

function findStart(request: FindStartRequest) {
  return invoke<FindStartResponse>("find_start", { request });
}

function findNavigate(request: FindNavigateRequest) {
  return invoke<FindNavigateResponse>("find_navigate", { request });
}

function findMatchesForItems(request: FindMatchesForItemsRequest) {
  return invoke<FindMatchesForItemsResponse>("find_matches_for_items", { request });
}

function findTarget(request: FindTargetRequest) {
  return invoke<FindTargetResponse>("find_target", { request });
}

function findResolveAnchor(request: FindResolveAnchorRequest) {
  return invoke<FindResolveAnchorResponse>("find_resolve_anchor", { request });
}

function findClose(request: FindCloseRequest) {
  return invoke<FindCloseResponse>("find_close", { request });
}

function findCancelOwner() {
  return invoke<FindCancelOwnerResponse>("find_cancel_owner");
}

function historySearchInput(
  rawQuery: string,
  forceAi = false,
): Pick<HistorySearchRequest, "query" | "mode"> {
  const trimmed = rawQuery.trim();
  if (trimmed.toLocaleLowerCase().startsWith("ai:")) {
    const aiQuery = trimmed.slice(3).trim();
    if (!aiQuery) {
      return {
        query: "",
        mode: "structured",
      };
    }
    return {
      query: aiQuery,
      mode: "ai",
    };
  }
  return {
    query: trimmed,
    mode: forceAi && trimmed ? "ai" : "structured",
  };
}

function nextSearchTriggerMode(mode: SearchTriggerMode): SearchTriggerMode {
  return mode === "realtime" ? "enter" : "realtime";
}

function searchTriggerModeName(mode: SearchTriggerMode) {
  return mode === "realtime" ? "Realtime" : "Enter";
}

function defaultSearchScopePrefix(picker: AppSettings["picker"]) {
  return scopeQuery({
    included: picker.defaultSearchScopes,
    excluded: picker.defaultExcludedSearchScopes,
  });
}

const HISTORY_SEARCH_MATCH_LABELS: Record<HistorySearchMatch["field"], string> = {
  content: "Content",
  title: "Title",
  notes: "Notes",
  tags: "Tags",
  context: "Context",
  mime: "MIME",
  kind: "Kind",
};

function HistorySearchMatches({ matches }: { matches?: HistorySearchMatch[] }) {
  const visibleMatches = (matches ?? []).filter((match) => match.matched).slice(0, 3);
  if (visibleMatches.length === 0) return null;
  return (
    <span className="search-match-list" aria-label="Search matches">
      {visibleMatches.map((match) => (
        <span className="search-match" key={`${match.field}:${match.before}:${match.matched}:${match.after}`}>
          <strong>{HISTORY_SEARCH_MATCH_LABELS[match.field]}</strong>
          <span className="search-match-snippet">
            {match.before}<mark>{match.matched}</mark>{match.after}
          </span>
        </span>
      ))}
    </span>
  );
}

function setPickerSearchTriggerMode(mode: SearchTriggerMode) {
  return invoke<AppSettings>("set_picker_search_trigger_mode", { mode });
}

function setHistoryItemsMarked(request: SetHistoryItemsMarkedRequest) {
  return invoke("set_history_items_marked", { request });
}

function setHistoryItemInbox(itemId: number, inbox: boolean) {
  return invoke("set_history_item_inbox", { itemId, inbox });
}

function setHistoryQueryMarked(request: SetHistoryQueryMarkedRequest) {
  return invoke("set_history_query_marked", { request });
}

function createHistoryItem(request: CreateHistoryItemRequest) {
  return invoke<CreateHistoryItemResult>("create_history_item", { request });
}

function autoUpdateStatusToast(status: AutoUpdateStatus): ToastOptions | null {
  if (status.phase === "available") {
    return {
      title: "Copicu update found",
      message: `Version ${status.version} is available. Downloading automatically…`,
      tone: "info",
    };
  }
  if (status.phase === "installing") {
    return {
      title: "Installing Copicu update",
      message: `Version ${status.version} downloaded. Copicu will restart when ready.`,
      tone: "success",
    };
  }
  if (status.phase === "relaunching") {
    return {
      title: "Restarting Copicu",
      message: `Launching version ${status.version}.`,
      tone: "success",
    };
  }
  return null;
}

function listActions() {
  return invoke<ActionDefinition[]>("list_actions");
}

function listTags() {
  return invoke<TagSummary[]>("list_tags");
}

// Tag/folder summaries are flat records. Preserve identity on unchanged refresh
// so the feed and CodeMirror completions do not rebuild for the same catalog.
function sameCatalogRows<T extends object>(current: T[], next: T[]) {
  return current.length === next.length && current.every((row, index) => {
    const other = next[index];
    const keys = Object.keys(row) as Array<keyof T>;
    return keys.length === Object.keys(other).length && keys.every((key) => row[key] === other[key]);
  });
}

function listSavedHistoryViews() {
  return invoke<SavedHistoryView[]>("list_saved_history_views");
}

function createSavedHistoryView(request: CreateSavedHistoryViewRequest) {
  return invoke<SavedHistoryView>("create_saved_history_view", { request });
}

function createTag(request: CreateTagRequest) {
  return invoke<TagSummary>("create_tag", { request });
}

function updateTagConfig(request: UpdateTagConfigRequest) {
  return invoke<TagSummary>("update_tag_config", { request });
}


function stopCaptureTagContext() {
  return invoke<void>("stop_capture_tag_context");
}

function listScenarios() {
  return invoke<Scenario[]>("list_scenarios");
}

function createScenarioFromQuery(request: CreateScenarioFromQueryRequest) {
  return invoke<Scenario>("create_scenario_from_query", { request });
}

function getActiveScenarioSession() {
  return invoke<ActiveScenarioSession | null>("get_active_scenario_session");
}

function activateScenario(id: number) {
  return invoke<ActiveScenarioSession>("activate_scenario", { id });
}

function stopActiveScenario() {
  return invoke<void>("stop_active_scenario");
}

function countMarkedHistoryItems() {
  return invoke<number>("count_marked_history_items");
}

function isImageOcrAction(id: string) {
  return id === BUILTIN_ACTIONS.extractImageText || id === BUILTIN_ACTIONS.copyImageText;
}

function runHostAction(request: RunActionRequest) {
  const command = isImageOcrAction(request.actionId) ? "run_image_ocr_action" : "run_action";
  return invoke<ActionRunResult>(command, { request });
}

function handleCompoundHotkeyStep(shortcut: string) {
  return invoke<{
    handled: boolean;
    pending: boolean;
    executed: boolean;
    diagnostic: string | null;
  }>("handle_compound_hotkey_step", { request: { shortcut } });
}

function clearCompoundHotkeyPending() {
  return invoke("clear_compound_hotkey_pending");
}

function hideWhichKeyWindow() {
  return invoke("hide_whichkey_window");
}

function consumePickerSessionSnapshot() {
  return invoke<PickerSessionSnapshot>("consume_picker_session_snapshot");
}

function getCompoundHotkeyPending() {
  return invoke<CompoundHotkeyPendingEvent | null>("get_compound_hotkey_pending");
}

function openSettingsWindow() {
  return invoke("open_settings_window");
}

function openScenarioSettings() {
  window.localStorage.setItem("copicu:settings-focus-section", "scenarios");
  return invoke<void>("open_scenario_settings");
}

function openSavedViewsSettings() {
  window.localStorage.setItem("copicu:settings-focus-section", "history");
  return invoke<void>("open_saved_views_settings");
}

function openTagsSettings() {
  window.localStorage.setItem("copicu:settings-focus-section", "tags");
  return openSettingsWindow();
}

function openMetadataWindow(itemIds: number[], focusTarget: MetadataFocusTarget) {
  const frozenItemIds = [...new Set(itemIds)].sort((left, right) => left - right);
  return invoke<boolean>("open_metadata_window", {
    request: { itemIds: frozenItemIds, focusTarget },
  });
}
function openAssistantWindow(context?: AssistantContext) {
  return invoke<boolean>("open_assistant_window", context ? { context } : undefined);
}


function updateAssistantContext(context: AssistantContext) {
  return invoke<void>("assistant_update_context", { context });
}

function getMetadataSelectionSnapshot(itemIds: number[]) {
  return invoke<MetadataSelectionPayload["snapshot"]>("get_metadata_selection_snapshot", {
    request: { itemIds },
  });
}

function openItemPreview(itemId: number, showOcr = false) {
  return invoke<boolean>("open_item_preview", { request: { itemId, ...(showOcr ? { showOcr } : {}) } });
}

function toggleItemPreview(itemId: number) {
  return invoke<boolean>("toggle_item_preview", { request: { itemId } });
}

function showPicker() {
  return invoke("show_picker");
}

function openPickerForTag(slug: string) {
  return invoke("open_picker_for_tag", { slug });
}

function closeSettingsWindow() {
  return invoke("close_settings_window");
}

function positionNotificationsWindow() {
  return invoke("position_notifications_window");
}

type RendererDiagnosticMode = "off" | "errors" | "debug";
type RendererDiagnosticLevel = "error" | "debug";
const RENDERER_HEARTBEAT_INTERVAL_MS = 30_000;

function rendererDiagnosticMode(): RendererDiagnosticMode {
  const rawOverride =
    new URLSearchParams(window.location.search).get("copicuDiagnostics") ??
    window.localStorage?.getItem("copicuDiagnostics") ??
    import.meta.env.VITE_COPICU_RENDERER_DIAGNOSTICS;
  const override = rawOverride?.trim().toLocaleLowerCase();
  if (override === "debug" || override === "true" || override === "1") {
    return "debug";
  }
  if (override === "errors" || override === "error") {
    return "errors";
  }
  if (override === "off" || override === "false" || override === "0") {
    return "off";
  }
  return import.meta.env.DEV ? "debug" : "errors";
}

function rendererDebugDiagnosticsEnabled() {
  return rendererDiagnosticMode() === "debug";
}

function recordRendererDiagnostic(
  event: string,
  detail?: string,
  level: RendererDiagnosticLevel = "debug",
) {
  if (!isTauriRuntime()) {
    return Promise.resolve();
  }
  const mode = rendererDiagnosticMode();
  if (mode === "off" || (mode === "errors" && level !== "error")) {
    return Promise.resolve();
  }
  return recordPersistentRendererDiagnostic(event, detail);
}

function recordPersistentRendererDiagnostic(event: string, detail?: string) {
  if (!isTauriRuntime()) {
    return Promise.resolve();
  }
  return invoke("record_renderer_diagnostic", {
    event,
    detail: detail ?? null,
  }).catch((error) => {
    console.warn("renderer diagnostic failed", error);
  });
}

function setupRendererHeartbeat() {
  if (!isTauriRuntime() || rendererDiagnosticMode() === "off") {
    return;
  }
  const state = window as Window & { __copicuRendererHeartbeatStarted?: boolean };
  if (state.__copicuRendererHeartbeatStarted) {
    return;
  }
  state.__copicuRendererHeartbeatStarted = true;
  const startedAt = Date.now();
  const emitHeartbeat = () => {
    const activeElement = document.activeElement;
    const activeTag = activeElement instanceof HTMLElement ? activeElement.tagName : "none";
    void recordPersistentRendererDiagnostic(
      "renderer.heartbeat",
      `label=${currentWindowLabel()} visibility=${document.visibilityState} focused=${document.hasFocus()} active=${activeTag} uptime_ms=${Date.now() - startedAt}`,
    );
  };
  window.setTimeout(emitHeartbeat, 5_000);
  window.setInterval(emitHeartbeat, RENDERER_HEARTBEAT_INTERVAL_MS);
}

setupRendererHeartbeat();

function resolveUiHostRequest(id: string, value: unknown) {
  return invoke("resolve_ui_host_request", {
    request: {
      id,
      value,
    },
  });
}

function openMarkdownOutput(payload: MarkdownOutputPayload) {
  return invoke("open_markdown_output", { payload });
}

function copyMarkdownOutput(markdown: string) {
  return invoke("copy_markdown_output", { markdown });
}

function addMarkdownOutputToHistory(markdown: string) {
  return invoke<number>("add_markdown_output_to_history", { markdown });
}

function exportMarkdownOutput(payload: MarkdownOutputPayload) {
  return invoke<string>("export_markdown_output", { payload });
}

function isTauriRuntime() {
  return Boolean((window as Window & { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__);
}

function currentWindowLabel() {
  const devWindowLabel = new URLSearchParams(window.location.search).get("window");
  if (
    (import.meta.env.DEV || import.meta.env.VITE_COPICU_VISUAL_TEST === "1") &&
    devWindowLabel
  ) {
    return devWindowLabel;
  }

  if (!isTauriRuntime()) {
    return "main";
  }

  try {
    return getCurrentWindow().label;
  } catch {
    return "main";
  }
}

const IS_NOTIFICATIONS_WINDOW = currentWindowLabel() === NOTIFICATIONS_WINDOW_LABEL;
const IS_UI_HOST_WINDOW = currentWindowLabel() === UI_HOST_WINDOW_LABEL;
const IS_SETTINGS_WINDOW = currentWindowLabel() === SETTINGS_WINDOW_LABEL;
const IS_AI_OUTPUT_WINDOW = currentWindowLabel() === AI_OUTPUT_WINDOW_LABEL;
const IS_METADATA_WINDOW = currentWindowLabel() === METADATA_WINDOW_LABEL;
const IS_ITEM_PREVIEW_WINDOW = currentWindowLabel() === ITEM_PREVIEW_WINDOW_LABEL;
const IS_WHICHKEY_WINDOW = currentWindowLabel() === WHICHKEY_WINDOW_LABEL;

const IS_ASSISTANT_WINDOW = currentWindowLabel() === ASSISTANT_WINDOW_LABEL;
const LazyUiHostApp = lazy(() =>
  import("./windows/secondaryWindows").then((module) => ({ default: module.UiHostApp })),
);
const LazyNotificationsApp = lazy(() =>
  import("./windows/NotificationsApp").then((module) => ({ default: module.NotificationsApp })),
);
const LazySettingsWindowApp = lazy(() =>
  import("./windows/secondaryWindows").then((module) => ({ default: module.SettingsWindowApp })),
);
const LazyWhichKeyWindowApp = lazy(() =>
  import("./windows/WhichKeyWindowApp").then((module) => ({ default: module.WhichKeyWindowApp })),
);
const LazyAiOutputWindowApp = lazy(() =>
  import("./windows/AiOutputWindowApp").then((module) => ({ default: module.AiOutputWindowApp })),
);
const LazyAssistantWindowApp = lazy(() =>
  import("./windows/AssistantWindowApp").then((module) => ({ default: module.AssistantWindowApp })),
);
const LazyMetadataWindowApp = lazy(() =>
  import("./windows/MetadataWindowApp").then((module) => ({ default: module.MetadataWindowApp })),
);
const LazyItemPreviewWindowApp = lazy(() =>
  import("./windows/ItemPreviewWindowApp").then((module) => ({ default: module.ItemPreviewWindowApp })),
);
const LazyItemContentEditor = lazy(() =>
  import("./ui/ItemContentEditor").then((module) => ({ default: module.ItemContentEditor })),
);

if (isTauriRuntime()) {
  recordRendererDiagnostic("module-load", `label=${currentWindowLabel()}`);
  window.addEventListener("error", (event) => {
    recordRendererDiagnostic(
      "window-error",
      `${event.message} ${event.filename}:${event.lineno}:${event.colno}`,
      "error",
    );
  });
  window.addEventListener("unhandledrejection", (event) => {
    recordRendererDiagnostic("unhandled-rejection", String(event.reason), "error");
  });
  if (rendererDebugDiagnosticsEnabled()) {
    window.addEventListener("focus", () => {
      recordRendererDiagnostic("window-focus", `label=${currentWindowLabel()}`);
    });
    window.addEventListener("blur", () => {
      recordRendererDiagnostic("window-blur", `label=${currentWindowLabel()}`);
    });
    document.addEventListener("visibilitychange", () => {
      recordRendererDiagnostic(
        "visibility",
        `label=${currentWindowLabel()} state=${document.visibilityState}`,
      );
    });
    window.setInterval(() => {
      const active = document.activeElement;
      recordRendererDiagnostic(
        "heartbeat",
        `label=${currentWindowLabel()} visibility=${document.visibilityState} active=${active?.tagName ?? "none"}:${active?.getAttribute("aria-label") ?? active?.getAttribute("placeholder") ?? ""}`,
      );
    }, 2000);
  }
}

function itemMenuAnchorFromEvent(itemId: number, event: React.MouseEvent): ItemMenuAnchor {
  const maxX = Math.max(8, window.innerWidth - ITEM_MENU_WIDTH - 8);
  const maxY = Math.max(8, window.innerHeight - ITEM_MENU_HEIGHT - 8);

  return {
    itemId,
    x: clamp(event.clientX + ITEM_MENU_OFFSET, 8, maxX),
    y: clamp(event.clientY + ITEM_MENU_OFFSET, 8, maxY),
  };
}

if (import.meta.env.DEV) {
  Object.assign(window, {
    __copicuDev: {
      invoke,
    },
  });
}

const FILTER_LOCK_STORAGE_KEY = "copicu.filter-lock.v1";
const FILTER_LOCK_SHORTCUT = "Ctrl+Shift+L";

function readLockedFilterQuery(): string | null {
  try {
    const value = window.localStorage?.getItem(FILTER_LOCK_STORAGE_KEY)?.trim() ?? "";
    if (!value) {
      return null;
    }
    const classification = classifyStructuredSearchDraft(value);
    return classification.kind === "plain" || classification.kind === "complete" ? value : null;
  } catch {
    return null;
  }
}

function isScenarioCommand(query: string) {
  return /^>\s*(?:escenario|scenario|capture\s+mode)(?:\s+.*)?$/i.test(query.trim());
}


function writeLockedFilterQuery(query: string | null) {
  try {
    if (query) {
      window.localStorage?.setItem(FILTER_LOCK_STORAGE_KEY, query);
    } else {
      window.localStorage?.removeItem(FILTER_LOCK_STORAGE_KEY);
    }
  } catch {
    // A locked filter still survives picker hides when storage is unavailable.
  }
}

function App() {
  const initialLockedFilterQueryRef = useRef(readLockedFilterQuery());
  const initialFilterQuery = initialLockedFilterQueryRef.current ?? "";
  const [filterLocked, setFilterLocked] = useState(initialLockedFilterQueryRef.current !== null);
  const [appearanceViewport, setAppearanceViewport] = useState(() => ({
    narrow: window.innerWidth <= 560,
    coarsePointer: window.matchMedia?.("(pointer: coarse)").matches ?? false,
  }));
  useEffect(() => {
    const coarsePointerQuery = window.matchMedia?.("(pointer: coarse)");
    const syncAppearanceViewport = () => {
      setAppearanceViewport({
        narrow: window.innerWidth <= 560,
        coarsePointer: coarsePointerQuery?.matches ?? false,
      });
    };
    window.addEventListener("resize", syncAppearanceViewport);
    coarsePointerQuery?.addEventListener("change", syncAppearanceViewport);
    return () => {
      window.removeEventListener("resize", syncAppearanceViewport);
      coarsePointerQuery?.removeEventListener("change", syncAppearanceViewport);
    };
  }, []);
  const [stats, setStats] = useState<CaptureStats | null>(null);
  const [probe, setProbe] = useState<ClipboardProbe | null>(null);
  const [events, setEvents] = useState<CaptureEvent[]>([]);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [historyInputQuery, setHistoryInputQuery] = useState(initialFilterQuery);
  const [historyQuery, setHistoryQuery] = useState(initialFilterQuery);
  const [searchInterpretation, setSearchInterpretation] = useState<SearchInterpretation>(null);
  const [aiComposerMode, setAiComposerMode] = useState(false);
  const [historyPending, setHistoryPending] = useState(false);
  const [clearSearchPending, setClearSearchPending] = useState(false);
  const [foregroundSearchInFlight, setForegroundSearchInFlight] = useState(false);
  const [aiPlanning, setAiPlanning] = useState(false);
  const [historyLoadingMore, setHistoryLoadingMore] = useState(false);
  const [historyLoadingDelayed, setHistoryLoadingDelayed] = useState(false);
  const [historyNextCursor, setHistoryNextCursor] = useState<HistoryPageCursor | null>(null);
  const [historyPaginationBlocked, setHistoryPaginationBlocked] = useState<HistoryPaginationBlock | null>(null);
  const [historyTotalCount, setHistoryTotalCount] = useState<number | null>(null);
  const [historyFilteredCount, setHistoryFilteredCount] = useState<number | null>(null);
  // Search snapshot/generation transitions live here; legacy item state remains
  // a rendering bridge until the picker shell extraction moves it over.
  const [searchState, dispatchSearch] = useReducer(
    pickerSearchReducer<HistoryItem, HistoryPageCursor>,
    createPickerSearchState<HistoryItem, HistoryPageCursor>(initialFilterQuery),
  );
  const [markedTotalCount, setMarkedTotalCount] = useState<number | null>(null);
  const [newClipsAvailable, setNewClipsAvailable] = useState(false);
  const [query, setQuery] = useState(initialFilterQuery);
  const [queryComposing, setQueryComposing] = useState(false);
  const [queryEditorReadyPhase, setQueryEditorReadyPhase] = useState<QueryEditorReadyPhase>("module");
  const [knownTagSlugs, setKnownTagSlugs] = useState<string[]>([]);
  const [folders, setFolders] = useState<FolderSummary[]>([]);
  const [rootItemCount, setRootItemCount] = useState<number | null>(null);
  const [folderScope, setFolderScope] = useState<FolderScope>({ kind: "all" });
  const [sharedConnectScope, setSharedConnectScope] = useState<FolderScope | null>(null);
  const [sharedLibraryOpen, setSharedLibraryOpen] = useState(false);
  const [sharedUiRevision,setSharedUiRevision] = useState(0);
  const folderScopeRef = useRef<FolderScope>(folderScope);
  const [captureDestination, setCaptureDestination] = useState<number | null>(null);
  const [captureDestinationArmed, setCaptureDestinationArmed] = useState(false);
  const folderPaths = useMemo(() => folders.map((folder) => folder.path), [folders]);
  const [folderTreeOpen, setFolderTreeOpen] = useState(() => !appearanceViewport.narrow);
  useEffect(() => {
    if (appearanceViewport.narrow) setFolderTreeOpen(false);
  }, [appearanceViewport.narrow]);
  const [folderSwitcherOpen, setFolderSwitcherOpen] = useState(false);
  const [folderMoveRequest, setFolderMoveRequest] = useState<{ itemIds: number[]; trigger: HTMLElement | null; copy?: boolean } | null>(null);
  const folderTreeRef = useRef<HTMLDivElement>(null);
  const draggedItemIdsRef = useRef<number[] | null>(null);
  const [draggingItemId, setDraggingItemId] = useState<number | null>(null);
  const suppressClickAfterDragRef = useRef<number | null>(null);
  const [paletteTags, setPaletteTags] = useState<TagSummary[]>([]);
  const [savedHistoryViews, setSavedHistoryViews] = useState<SavedHistoryView[]>([]);
  const [openedSavedView, setOpenedSavedView] = useState<OpenedSavedView | null>(null);
  const [savedViewCreatorOpen, setSavedViewCreatorOpen] = useState(false);
  const [savedViewCreatorBusy, setSavedViewCreatorBusy] = useState(false);
  const [activeScenarioSession, setActiveScenarioSession] = useState<ActiveScenarioSession | null>(null);
  const [activeScenarioBusy, setActiveScenarioBusy] = useState(false);
  const [scenarios, setScenarios] = useState<Scenario[]>([]);
  const [pickerMenuOpen, setPickerMenuOpen] = useState(false);
  const [selectionMenuOpen, setSelectionMenuOpen] = useState(false);
  const [pickerMenuView, setPickerMenuView] = useState<"actions" | "organize">("actions");
  const [markMenuOpen, setMarkMenuOpen] = useState(false);
  const [scenarioSwitcherOpen, setScenarioSwitcherOpen] = useState(false);
  const [scenarioSwitcherLoading, setScenarioSwitcherLoading] = useState(false);
  const [scenariosLoaded, setScenariosLoaded] = useState(false);
  const [pickerPinned, setPickerPinned] = useState(false);
  const [selectedItemId, setSelectedItemId] = useState<number | null>(null);
  const [sharedFeedOpen, setSharedFeedOpen] = useState(false);
  const sharedFeedDialogRef = useRef<HTMLDialogElement>(null);
  const sharedFeedTriggerRef = useRef<HTMLButtonElement>(null);
  const sharedFeedWasOpenRef = useRef(false);
  useEffect(() => {
    if (sharedFeedOpen && sharedFeedDialogRef.current && !sharedFeedDialogRef.current.open) {
      sharedFeedDialogRef.current.showModal();
    }
    if (!sharedFeedOpen && sharedFeedWasOpenRef.current) sharedFeedTriggerRef.current?.focus();
    sharedFeedWasOpenRef.current = sharedFeedOpen;
  }, [sharedFeedOpen]);
  const [probeError, setProbeError] = useState<string | null>(null);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<EditDraft | null>(null);
  const [editSaving, setEditSaving] = useState(false);
  const [inlineEditDraft, setInlineEditDraft] = useState<InlineEditDraft | null>(null);
  const [inlineEditSaving, setInlineEditSaving] = useState(false);
  const [expandedItemIds, setExpandedItemIds] = useState<Set<number>>(() => new Set());
  const [createItemDraft, setCreateItemDraft] = useState<CreateItemDraft | null>(null);
  const [editError, setEditError] = useState<string | null>(null);
  const [markedActionItems, setMarkedActionItems] = useState<HistoryItem[] | null>(null);
  const [markedActionItemsLoading, setMarkedActionItemsLoading] = useState(false);
  const [openItemMenu, setOpenItemMenu] = useState<ItemMenuAnchor | null>(null);
  const [commandPalette, setCommandPalette] = useState<CommandPaletteState | null>(null);
  const [actionPicker, setActionPicker] = useState<ActionPickerState | null>(null);
  const [searchHelpOpen, setSearchHelpOpen] = useState(false);
  const [findState, setFindState] = useState<FindUiState | null>(null);
  const [findMatches, setFindMatches] = useState<Map<number, FindItemMatches>>(() => new Map());
  const [findRevealItemId, setFindRevealItemId] = useState<number | null>(null);
  const [findTargetItem, setFindTargetItem] = useState<HistoryItem | null>(null);
  const [searchTriggerUpdating, setSearchTriggerUpdating] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<number>>(() => new Set());
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const clipFileExport = useClipFileExport(settings.export);
  const [settingsError, setSettingsError] = useState<string | null>(null);
  const sidebarSaveQueue = useRef<Promise<void>>(Promise.resolve());
  const saveFolderSidebarWidth = useCallback((width: number): Promise<void> => {
    const save = sidebarSaveQueue.current.then(async () => {
      try {
        const next = await invoke<AppSettings>("set_picker_folder_sidebar_width", { width });
        setSettings((current) => ({ ...current, picker: {
          ...current.picker, folderSidebarWidth: normalizeSettings(next).picker.folderSidebarWidth,
        } }));
      } catch (error) {
        setActionError(`Could not save folder width: ${String(error)}`);
      }
    });
    sidebarSaveQueue.current = save;
    return save;
  }, []);
  const imageHoverPreview = useImageHoverPreview(settings.appearance.imageHoverPreview);
  const [scopeSaveState, setScopeSaveState] = useState<"idle" | "saving" | "error">("idle");
  const [scopeSaveError, setScopeSaveError] = useState<string | null>(null);
  const [actionDefinitions, setActionDefinitions] = useState<ActionDefinition[]>([]);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [whichKeyState, setWhichKeyState] = useState<WhichKeyState | null>(null);
  const queryEditorRef = useRef<QueryEditorHandle>(null);
  const aiSearchRef = useRef<HTMLTextAreaElement>(null);
  const aiComposerModeRef = useRef(aiComposerMode);
  aiComposerModeRef.current = aiComposerMode;
  const scopePickerOpenRef = useRef(false);
  const onScopePickerOpenChange = useCallback((opened: boolean) => { scopePickerOpenRef.current = opened; }, []);
  const findInputRef = useRef<HTMLInputElement>(null);
  const catalogItemIdRef = useRef<number | null>(null);
  const editTextRef = useRef<HTMLTextAreaElement>(null);
  const inlineEditTextRef = useRef<HTMLTextAreaElement>(null);
  const itemMenuReturnFocusRef = useRef<HTMLElement | null>(null);
  const historyScrollRef = useRef<HTMLDivElement>(null);
  const historyRef = useRef<HistoryItem[]>([]);
  const historyRequestSeqRef = useRef(0);
  const settingsHydratedRef = useRef(false);
  const historyLoadMoreSeqRef = useRef(0);
  const lastHydratedDefaultScopeRef = useRef<string | null>(null);
  const historyPaginationBlockedRef = useRef<HistoryPaginationBlock | null>(null);
  const searchIntentGenerationRef = useRef(0);
  const appliedSnapshotGenerationRef = useRef(0);
  const appliedDescriptorRef = useRef<AppliedSearchDescriptor | null>(null);
  const queryRef = useRef(query);
  const queryInteractionSeqRef = useRef(0);
  const historyInputQueryRef = useRef(historyInputQuery);
  const pickerSearchSettingsRef = useRef(settings.picker);
  const searchDebounceTimerRef = useRef<number | null>(null);
  const skipNextRealtimeSearchRef = useRef<SearchReplayToken | null>(null);
  const foregroundSearchInFlightRef = useRef(false);
  const foregroundSearchOwnerSeqRef = useRef<number | null>(null);
  const [deferredAppliedRefresh, setDeferredAppliedRefresh] = useState<SearchReplayToken | null>(null);
  const deferredAppliedRefreshRef = useRef<SearchReplayToken | null>(null);
  const lastSearchFailureRef = useRef<SearchFailureReplay | null>(null);
  const suppressedAssistantContextFingerprintRef = useRef<string | null>(null);
  const assistantContextFingerprintRef = useRef("");
  const pendingFilterLockRef = useRef<PendingFilterLock | null>(null);
  const clearSearchPendingRef = useRef(false);
  const selectedIdsRef = useRef<Set<number>>(new Set());
  const selectedItemIdRef = useRef<number | null>(selectedItemId);
  const lastActivatedItemIdRef = useRef<number | null>(null);
  const pendingHistoryActivationItemIdRef = useRef<number | null>(null);
  const metadataShortcutHandledAtRef = useRef(0);
  const selectionAnchorItemIdRef = useRef<number | null>(null);
  const selectionInteractionSeqRef = useRef(0);
  const nextToastIdRef = useRef(1);
  const compoundHotkeyPendingRef = useRef(false);
  const compoundHotkeyArmedAtRef = useRef(0);
  const whichKeyRevealTimerRef = useRef<number | null>(null);
  const pickerWasHiddenRef = useRef(false);
  const reopenGenerationRef = useRef(0);
  const [reopenReadyGeneration, setReopenReadyGeneration] = useState(0);
  const markPickerHidden = useCallback(() => {
    if (pickerWasHiddenRef.current && document.documentElement.dataset.pickerHistoryStale === "true") return;
    pickerWasHiddenRef.current = true;
    reopenGenerationRef.current += 1;
    document.documentElement.dataset.pickerHistoryStale = "true";
  }, []);
  useLayoutEffect(() => {
    if (reopenReadyGeneration === reopenGenerationRef.current) {
      delete document.documentElement.dataset.pickerHistoryStale;
    }
  }, [reopenReadyGeneration, history]);
  const filterLockedRef = useRef(filterLocked);
  const activeScenarioSessionRef = useRef<ActiveScenarioSession | null>(activeScenarioSession);
  const fullContentFetchIdsRef = useRef<Set<number>>(new Set());
  const retainedScrollAnchorRef = useRef<{
    id: number;
    offset: number;
    scrollTop: number;
    requestSeq: number;
    selectionSeq: number;
  } | null>(null);
  const findStateRef = useRef<FindUiState | null>(findState);
  const findGenerationRef = useRef(0);
  const findRequestSeqRef = useRef(0);
  const findNavigationSeqRef = useRef(0);
  const findDebounceTimerRef = useRef<number | null>(null);
  const findMatchesRequestSeqRef = useRef(0);
  const findTargetItemRef = useRef<HistoryItem | null>(null);
  const findStartPendingRef = useRef(0);
  const findStartRef = useRef<FindStartRunner | null>(null);

  const updateClearSearchPending = useCallback((pending: boolean) => {
    clearSearchPendingRef.current = pending;
    setClearSearchPending(pending);
  }, []);

  const updateDeferredAppliedRefresh = useCallback((token: SearchReplayToken | null) => {
    deferredAppliedRefreshRef.current = token;
    setDeferredAppliedRefresh(token);
  }, []);

  const supersedeSearchIntent = useCallback(
    (draftQuery: string, status: "idle" | "held" | "applying") => {
      const intentGeneration = ++searchIntentGenerationRef.current;
      foregroundSearchOwnerSeqRef.current = null;
      foregroundSearchInFlightRef.current = false;
      setForegroundSearchInFlight(false);
      setAiPlanning(false);
      setHistoryError(null);
      lastSearchFailureRef.current = null;
      pendingFilterLockRef.current = null;
      dispatchSearch({
        type: "draftChanged",
        query: draftQuery,
        status,
        generation: intentGeneration,
      });
    },
    [],
  );
  const assistantContext = useMemo<AssistantContext>(() => ({
    activeItemId: selectedItemId === null ? null : String(selectedItemId),
    selectedItemIds: Array.from(selectedIds, (id) => String(id)),
    query: searchState.applied?.descriptor.effectiveQuery ?? historyQuery,
    visibleItemIds: history.map((item) => String(item.id)),
  }), [history, historyQuery, searchState.applied, selectedIds, selectedItemId]);
  const assistantContextRef = useRef(assistantContext);
  assistantContextRef.current = assistantContext;

  useEffect(() => {
    if (!isTauriRuntime()) {
      return;
    }
    const fingerprint = JSON.stringify(assistantContext);
    if (fingerprint === suppressedAssistantContextFingerprintRef.current) {
      return;
    }
    suppressedAssistantContextFingerprintRef.current = null;
    if (fingerprint === assistantContextFingerprintRef.current) {
      return;
    }
    assistantContextFingerprintRef.current = fingerprint;
    void updateAssistantContext(assistantContext).catch((error) => {
      console.warn("assistant context update failed", error);
    });
  }, [assistantContext]);

  const selectedIndex = useMemo(
    () => history.findIndex((item) => item.id === selectedItemId),
    [history, selectedItemId],
  );
  const selectedItem = selectedIndex >= 0 ? history[selectedIndex] : null;
  const selectedItems = useMemo(
    () => history.filter((item) => selectedIds.has(item.id)),
    [history, selectedIds],
  );
  const effectiveSelection = selectedItems.length > 0 ? selectedItems : selectedItem ? [selectedItem] : [];
  const hasMultiSelection = effectiveSelection.length > 1;
  const hasExplicitSelection = selectedItems.length > 0;
  const visibleMarkedItems = useMemo(
    () => history.filter((item) => item.is_marked),
    [history],
  );
  const historyPaginationBlockMatchesCurrent = historyPaginationBlocked !== null
    && historyNextCursor !== null
    && historyPaginationBlocked.descriptorFingerprint === appliedDescriptorRef.current?.fingerprint
    && sameHistoryPageCursor(historyPaginationBlocked.cursor, historyNextCursor);
  const hasNextHistoryPage = historyNextCursor !== null && !historyPaginationBlockMatchesCurrent;
  const searchTriggerMode = settings.picker.searchTriggerMode;
  const queryHasSearchTerms = query.trim().length > 0;
  const scenarioCommandQuery = aiComposerMode ? null : scenarioCommandSearch(query);
  const scenarioCommandOptions = useMemo(() => {
    if (scenarioCommandQuery === null) {
      return [];
    }
    const normalized = scenarioCommandQuery.toLocaleLowerCase();
    return [...scenarios]
      .sort((left, right) => right.updatedAtUnixMs - left.updatedAtUnixMs)
      .filter((scenario) => !normalized || scenario.name.toLocaleLowerCase().includes(normalized))
      .map((scenario) => ({ id: scenario.id, label: scenario.name }));
  }, [scenarioCommandQuery, scenarios]);
  const editorScopeSelection = useMemo<SearchScopeSelection>(() => queryHasValidSearchScope(query)
    ? scopeSelectionFromQuery(query)
    : {
      included: settings.picker.defaultSearchScopes,
      excluded: settings.picker.defaultExcludedSearchScopes,
    }, [query, settings.picker.defaultSearchScopes, settings.picker.defaultExcludedSearchScopes]);
  const structuredSearchDraft = useMemo(
    () => classifyStructuredSearchDraft(query),
    [query],
  );
  const hasSearchDraft = query.trim() !== historyInputQuery;
  const structuredSearchHold = shouldHoldStructuredSearchDraft(structuredSearchDraft, {
    draftChanged: hasSearchDraft,
    searchTriggerMode,
    deferStructuredSearchUntilEnter: settings.picker.deferStructuredSearchUntilEnter,
  });
  const effectiveSearchTriggerMode: SearchTriggerMode = queryComposing || structuredSearchHold ? "enter" : searchTriggerMode;
  const nextTriggerMode = nextSearchTriggerMode(searchTriggerMode);
  const searchTriggerAriaLabel = `Search trigger: ${searchTriggerModeName(searchTriggerMode)}, switch to ${searchTriggerModeName(nextTriggerMode)}`;
  const displayedHistory = useMemo(() => {
    if (!findTargetItem || history.some((item) => item.id === findTargetItem.id)) {
      return history;
    }
    return [...history, findTargetItem];
  }, [findTargetItem, history]);
  const remoteFindItemId = displayedHistory !== history ? findTargetItem?.id ?? null : null;
  const virtualRowCount = hasNextHistoryPage ? displayedHistory.length + 1 : displayedHistory.length;
  const rowVirtualizer = useVirtualizer({
    count: virtualRowCount,
    getScrollElement: () => historyScrollRef.current,
    measureElement: (element) => element.getBoundingClientRect().height,
    estimateSize: (index) => {
      const item = displayedHistory[index];
      return item
        ? estimateHistoryRowSize(item, settings.appearance, item.id === selectedItemId, appearanceViewport)
        : 38;
    },
    getItemKey: (index) => displayedHistory[index]?.id ?? `loader-${index}`,
    ...({ shouldAdjustScrollPositionOnItemSizeChange: () => false } as Record<string, unknown>),
    overscan: 6,
  });
  const virtualRows = rowVirtualizer.getVirtualItems();
  const currentAppearanceLayoutKey = `${appearanceLayoutKey(settings.appearance)}:${appearanceViewport.narrow}:${appearanceViewport.coarsePointer}`;
  const previousAppearanceLayoutKeyRef = useRef(currentAppearanceLayoutKey);
  const pendingAppearanceAnchorRef = useRef<{
    id: number;
    index: number;
    offset: number;
  } | null>(null);
  const pendingDetailsAnchorRef = useRef<{
    id: number;
    index: number;
    offset: number;
  } | null>(null);
  const pendingSelectionRevealItemIdRef = useRef<number | null>(null);
  const previousDetailsSelectedIdRef = useRef(selectedItemId);
  const captureAppearanceAnchor = useCallback(() => {
    const scrollElement = historyScrollRef.current;
    if (!scrollElement) return null;

    const viewportRect = scrollElement.getBoundingClientRect();
    const visibleRows = Array.from(
      scrollElement.querySelectorAll<HTMLElement>('li[id^="history-item-"]'),
    ).filter((row) => {
      const rect = row.getBoundingClientRect();
      return rect.bottom > viewportRect.top && rect.top < viewportRect.bottom;
    });
    const selectedRow = selectedItemIdRef.current === null
      ? null
      : document.getElementById(`history-item-${selectedItemIdRef.current}`);
    const anchorRow = selectedRow instanceof HTMLElement && visibleRows.includes(selectedRow)
      ? selectedRow
      : visibleRows[0];
    if (!anchorRow) return null;

    return {
      id: Number(anchorRow.id.slice("history-item-".length)),
      index: Number(anchorRow.dataset.index),
      offset: anchorRow.getBoundingClientRect().top - viewportRect.top,
    };
  }, []);
  const captureRowAnchor = useCallback((itemId: number, index: number) => {
    const scrollElement = historyScrollRef.current;
    const row = document.getElementById(`history-item-${itemId}`);
    if (!scrollElement || !(row instanceof HTMLElement)) return null;
    const viewportRect = scrollElement.getBoundingClientRect();
    const rowRect = row.getBoundingClientRect();
    if (rowRect.top < viewportRect.top || rowRect.bottom > viewportRect.bottom) return null;
    return {
      id: itemId,
      index,
      offset: rowRect.top - viewportRect.top,
    };
  }, []);
  const historyRowIsFullyVisible = useCallback((itemId: number) => {
    const scrollElement = historyScrollRef.current;
    const row = document.getElementById(`history-item-${itemId}`);
    if (!scrollElement || !(row instanceof HTMLElement)) return false;
    const viewportRect = scrollElement.getBoundingClientRect();
    const rowRect = row.getBoundingClientRect();
    return rowRect.top >= viewportRect.top + 4 && rowRect.bottom <= viewportRect.bottom - 4;
  }, []);


  useLayoutEffect(() => {
    const previousLayoutKey = previousAppearanceLayoutKeyRef.current;
    if (previousLayoutKey === currentAppearanceLayoutKey) {
      return undefined;
    }
    previousAppearanceLayoutKeyRef.current = currentAppearanceLayoutKey;

    const scrollElement = historyScrollRef.current;
    if (!scrollElement) {
      return undefined;
    }

    const anchor = pendingAppearanceAnchorRef.current ?? captureAppearanceAnchor();

    applyAppearance(settings.appearance);
    rowVirtualizer.measure();
    for (const row of scrollElement.querySelectorAll<HTMLElement>("li[data-index]")) {
      rowVirtualizer.measureElement(row);
    }

    if (!anchor) {
      return undefined;
    }
    pendingAppearanceAnchorRef.current = anchor;
    rowVirtualizer.scrollToIndex(anchor.index, { align: "start" });

    let remainingSettleFrames = 2;
    let remainingAttempts = 12;
    let remainingExactCorrections = 32;
    const settleAppearanceAnchor = () => {
      const pendingAnchor = pendingAppearanceAnchorRef.current;
      const currentScrollElement = historyScrollRef.current;
      if (!pendingAnchor || !currentScrollElement) {
        pendingAppearanceAnchorRef.current = null;
        return;
      }
      for (const visibleRow of currentScrollElement.querySelectorAll<HTMLElement>("li[data-index]")) {
        rowVirtualizer.measureElement(visibleRow);
      }
      if (remainingSettleFrames > 0) {
        remainingSettleFrames -= 1;
        window.requestAnimationFrame(settleAppearanceAnchor);
        return;
      }
      const row = document.getElementById(`history-item-${pendingAnchor.id}`);
      if (!(row instanceof HTMLElement)) {
        if (remainingAttempts <= 0) {
          pendingAppearanceAnchorRef.current = null;
          return;
        }
        remainingAttempts -= 1;
        rowVirtualizer.scrollToIndex(pendingAnchor.index, { align: "start" });
        remainingSettleFrames = 1;
        window.requestAnimationFrame(settleAppearanceAnchor);
        return;
      }
      rowVirtualizer.measureElement(row);
      const exactScrollTop = currentScrollElement.scrollTop
        + row.getBoundingClientRect().top
        - currentScrollElement.getBoundingClientRect().top
        - pendingAnchor.offset;
      currentScrollElement.scrollTo({ top: Math.max(0, exactScrollTop) });
      if (remainingExactCorrections > 0) {
        remainingExactCorrections -= 1;
        window.requestAnimationFrame(settleAppearanceAnchor);
        return;
      }
      pendingAppearanceAnchorRef.current = null;
    };
    window.requestAnimationFrame(settleAppearanceAnchor);
    return undefined;
  }, [captureAppearanceAnchor, currentAppearanceLayoutKey, displayedHistory, rowVirtualizer, settings.appearance]);

  useLayoutEffect(() => {
    const previousSelectedId = previousDetailsSelectedIdRef.current;
    previousDetailsSelectedIdRef.current = selectedItemId;
    if (
      settings.appearance.itemDetails !== "selectedOnly"
      || previousSelectedId === selectedItemId
    ) {
      return undefined;
    }
    const anchor = pendingDetailsAnchorRef.current;
    pendingDetailsAnchorRef.current = null;
    for (const itemId of [previousSelectedId, selectedItemId]) {
      if (itemId === null) continue;
      const row = document.getElementById(`history-item-${itemId}`);
      if (row instanceof HTMLElement) rowVirtualizer.measureElement(row);
    }
    const selectedIndex = displayedHistory.findIndex((item) => item.id === selectedItemId);
    if (selectedIndex < 0) return undefined;
    let remainingCorrections = 6;
    let frame = 0;
    const settleDetailsAnchor = () => {
      const scrollElement = historyScrollRef.current;
      const selectedRow = document.getElementById(`history-item-${selectedItemId}`);
      if (selectedRow instanceof HTMLElement) rowVirtualizer.measureElement(selectedRow);
      if (anchor && scrollElement) {
        const anchorRow = document.getElementById(`history-item-${anchor.id}`);
        if (anchorRow instanceof HTMLElement) {
          rowVirtualizer.measureElement(anchorRow);
          scrollElement.scrollTo({
            top: Math.max(
              0,
              scrollElement.scrollTop
                + anchorRow.getBoundingClientRect().top
                - scrollElement.getBoundingClientRect().top
                - anchor.offset,
            ),
          });
        } else {
          rowVirtualizer.scrollToIndex(anchor.index, { align: "start" });
        }
      } else {
        rowVirtualizer.scrollToIndex(selectedIndex, { align: "auto" });
      }
      if (remainingCorrections > 0) {
        remainingCorrections -= 1;
        frame = window.requestAnimationFrame(settleDetailsAnchor);
      }
    };
    frame = window.requestAnimationFrame(settleDetailsAnchor);
    return () => window.cancelAnimationFrame(frame);
  }, [displayedHistory, rowVirtualizer, selectedItemId, settings.appearance.itemDetails]);

  useLayoutEffect(() => {
    if (
      selectedItemId === null
      || pendingSelectionRevealItemIdRef.current !== selectedItemId
    ) return undefined;
    const selectedIndex = displayedHistory.findIndex((item) => item.id === selectedItemId);
    if (selectedIndex < 0) return undefined;
    pendingSelectionRevealItemIdRef.current = null;

    let frame = 0;
    let remainingCorrections = 6;
    const revealSelectedRow = () => {
      const scrollElement = historyScrollRef.current;
      if (!scrollElement) return;
      const selectedRow = document.getElementById(`history-item-${selectedItemId}`);
      if (!(selectedRow instanceof HTMLElement)) {
        rowVirtualizer.scrollToIndex(selectedIndex, { align: "auto" });
      } else {
        rowVirtualizer.measureElement(selectedRow);
        const viewportRect = scrollElement.getBoundingClientRect();
        const rowRect = selectedRow.getBoundingClientRect();
        const viewportTop = viewportRect.top + 4;
        const viewportBottom = viewportRect.bottom - 4;
        if (rowRect.height > viewportBottom - viewportTop || rowRect.top < viewportTop) {
          scrollElement.scrollTop -= viewportTop - rowRect.top;
        } else if (rowRect.bottom > viewportBottom) {
          scrollElement.scrollTop += rowRect.bottom - viewportBottom;
        }
      }
      if (remainingCorrections > 0) {
        remainingCorrections -= 1;
        frame = window.requestAnimationFrame(revealSelectedRow);
      }
    };
    frame = window.requestAnimationFrame(revealSelectedRow);
    return () => window.cancelAnimationFrame(frame);
  }, [displayedHistory, rowVirtualizer, selectedItemId]);

  useLayoutEffect(() => {
    const anchor = retainedScrollAnchorRef.current;
    retainedScrollAnchorRef.current = null;
    const scrollElement = historyScrollRef.current;
    if (!anchor || !scrollElement) return;
    for (const row of scrollElement.querySelectorAll<HTMLElement>("li[data-index]")) {
      rowVirtualizer.measureElement(row);
    }
    const frame = window.requestAnimationFrame(() => {
      if (anchor.requestSeq !== historyRequestSeqRef.current
        || anchor.selectionSeq !== selectionInteractionSeqRef.current
        || scrollElement.scrollTop !== anchor.scrollTop) return;
      const row = document.getElementById(`history-item-${anchor.id}`);
      if (row) {
        scrollElement.scrollTop += row.getBoundingClientRect().top
          - scrollElement.getBoundingClientRect().top - anchor.offset;
      }
    });
    return () => window.cancelAnimationFrame(frame);
  }, [history, rowVirtualizer]);

  const measureImageRow = useCallback(
    (event: SyntheticEvent<HTMLImageElement>) => {
      const row = event.currentTarget.closest("[data-index]");
      if (row instanceof HTMLElement) {
        rowVirtualizer.measureElement(row);
      }
    },
    [rowVirtualizer],
  );

  useEffect(() => {
    historyRef.current = history;
  }, [history]);

  useEffect(() => {
    if (searchState.applied) {
      appliedDescriptorRef.current = searchState.applied.descriptor;
      appliedSnapshotGenerationRef.current = searchState.applied.generation;
    }
  }, [searchState.applied]);

  useEffect(() => {
    queryRef.current = query;
    queryInteractionSeqRef.current += 1;
  }, [query]);


  useEffect(() => {
    historyInputQueryRef.current = historyInputQuery;
  }, [historyInputQuery]);

  useEffect(() => {
    activeScenarioSessionRef.current = activeScenarioSession;
  }, [activeScenarioSession]);

  useEffect(() => {
    filterLockedRef.current = filterLocked;
    if (filterLocked) {
      writeLockedFilterQuery(historyInputQuery.trim() || null);
    } else {
      writeLockedFilterQuery(null);
    }
  }, [filterLocked, historyInputQuery]);

  useEffect(() => {
    pickerSearchSettingsRef.current = settings.picker;
  }, [settings.picker]);

  useEffect(() => {
    selectedIdsRef.current = selectedIds;
  }, [selectedIds]);

  useEffect(() => {
    selectedItemIdRef.current = selectedItemId;
    if (isTauriRuntime()) {
      void invoke("shared_clipboard_set_active_item", { itemId: selectedItemId }).catch(() => {});
    }
  }, [selectedItemId]);

  const focusSearch = useCallback(() => {
    window.setTimeout(() => {
      if (scopePickerOpenRef.current) return;
      if (aiComposerModeRef.current) {
        aiSearchRef.current?.focus();
      } else {
        queryEditorRef.current?.focus();
      }
    }, 0);
  }, []);

  useEffect(() => {
    findStateRef.current = findState;
  }, [findState]);

  const clearFindDebounce = useCallback(() => {
    if (findDebounceTimerRef.current !== null) {
      window.clearTimeout(findDebounceTimerRef.current);
      findDebounceTimerRef.current = null;
    }
  }, []);

  const clearFindPresentation = useCallback(() => {
    setFindMatches(new Map());
    setFindRevealItemId(null);
    findTargetItemRef.current = null;
    setFindTargetItem(null);
  }, []);

  const closeFind = useCallback(
    async ({ restoreFocus = true }: { restoreFocus?: boolean } = {}) => {
      clearFindDebounce();
      findGenerationRef.current += 1;
      findRequestSeqRef.current += 1;
      findNavigationSeqRef.current += 1;
      findMatchesRequestSeqRef.current += 1;
      const previous = findStateRef.current;
      findStateRef.current = null;
      setFindState(null);
      clearFindPresentation();
      const closeRequest = previous?.sessionId
        ? findClose({ sessionId: previous.sessionId }).catch(() => undefined)
        : Promise.resolve();
      const cancelPendingRequest = findStartPendingRef.current > 0
        ? findCancelOwner().catch(() => undefined)
        : Promise.resolve();
      if (restoreFocus) {
        focusSearch();
      }
      await Promise.all([closeRequest, cancelPendingRequest]);
    },
    [clearFindDebounce, clearFindPresentation, focusSearch],
  );

  useEffect(() => () => {
    void closeFind({ restoreFocus: false });
  }, [closeFind]);

  const materializedFindItem = useCallback(
    (materialized: NonNullable<FindTargetResponse["materialized"]>) => {
      const item = materialized.item;
      const text = item.text ?? "";
      return {
        id: item.id,
        folderId: null,
        content_kind: item.contentKind,
        text,
        preview_text: text.slice(0, 2400),
        text_char_count: Array.from(text).length,
        includes_content: true,
        normalized_hash: "",
        created_at_unix_ms: 0,
        last_used_at_unix_ms: 0,
        last_copied_at_unix_ms: 0,
        copy_count: 0,
        mime_primary: null,
        blob_path: null,
        thumbnail_path: null,
        byte_size: null,
        width: null,
        height: null,
        thumbnail_data_url: null,
        title: item.title,
        notes: item.notes,
        tags: item.tags,
        is_marked: false,
        marked_at_unix_ms: null,
        is_inbox: false,
        inbox_at_unix_ms: null,
      } satisfies HistoryItem;
    },
    [],
  );

  const recoverFindSession = useCallback((error: unknown, sessionId: string, generation: number) => {
    const message = String(error);
    if (!/session not found|sessionInvalidated|find session/i.test(message)) {
      return false;
    }
    const current = findStateRef.current;
    if (
      !current
      || !current.active
      || current.sessionId !== sessionId
      || current.generation !== generation
    ) {
      return true;
    }
    void findClose({ sessionId }).catch(() => undefined);
    if (current.recoveryAttempted || !current.needle.trim()) {
      const nextState: FindUiState = {
        ...current,
        status: "error",
        error: "Find session expired. Retry Find to rescan these results.",
      };
      findStateRef.current = nextState;
      setFindState(nextState);
      return true;
    }
    const nextState: FindUiState = {
      ...current,
      sessionId: null,
      status: "starting",
      error: null,
      recoveryAttempted: true,
    };
    findStateRef.current = nextState;
    setFindState(nextState);
    clearFindPresentation();
    const startRunner = findStartRef.current;
    if (startRunner) {
      void startRunner(current.needle, generation, true, current.currentOrdinal, current.currentTarget);
    }
    return true;
  }, [clearFindPresentation]);

  const revealFindTarget = useCallback(
    async (
      target: FindOccurrence | null,
      sessionId: string,
      generation: number,
      recoveryAttempted = false,
      navigationSeq?: number,
    ) => {
      if (!target) {
        setFindRevealItemId(null);
        findTargetItemRef.current = null;
        setFindTargetItem(null);
        return;
      }
      if (
        findStateRef.current?.sessionId !== sessionId
        || findStateRef.current.generation !== generation
        || (navigationSeq !== undefined && navigationSeq !== findNavigationSeqRef.current)
      ) {
        return;
      }

      if (findTargetItemRef.current && findTargetItemRef.current.id !== target.itemId) {
        findTargetItemRef.current = null;
        setFindTargetItem(null);
      }

      setFindState((current) => current && current.sessionId === sessionId && current.generation === generation
        ? {
            ...current,
            currentOrdinal: target.ordinal,
            currentTarget: target,
            error: null,
          }
        : current);
      setFindRevealItemId(target.itemId);

      try {
        const response = await findTarget({ sessionId, ordinal: target.ordinal });
        if (
          findStateRef.current?.sessionId !== sessionId
          || findStateRef.current.generation !== generation
          || (navigationSeq !== undefined && navigationSeq !== findNavigationSeqRef.current)
        ) {
          return;
        }
        if (typeof response.total === "number") {
          setFindState((current) => current && current.sessionId === sessionId
            ? { ...current, total: response.total }
            : current);
        }
        if (!response.target) {
          setFindState((current) => current && current.sessionId === sessionId
            ? {
                ...current,
                status: "empty",
                total: 0,
                currentOrdinal: null,
                currentTarget: null,
                error: null,
              }
            : current);
          clearFindPresentation();
          return;
        }
        setFindState((current) => current && current.sessionId === sessionId
          ? {
              ...current,
              currentOrdinal: response.target?.ordinal ?? target.ordinal,
              currentTarget: response.target,
              status: response.total > 0 ? "ready" : "empty",
              error: null,
            }
          : current);

        if (response.materialized) {
          const materialized = materializedFindItem(response.materialized);
          const existing = historyRef.current.find((item) => item.id === materialized.id);
          if (!existing || !existing.includes_content) {
            if (existing) {
              const nextItem = {
                ...existing,
                ...materialized,
                folderId: existing.folderId,
                normalized_hash: existing.normalized_hash,
                created_at_unix_ms: existing.created_at_unix_ms,
                last_used_at_unix_ms: existing.last_used_at_unix_ms,
                last_copied_at_unix_ms: existing.last_copied_at_unix_ms,
                copy_count: existing.copy_count,
                is_marked: existing.is_marked,
                marked_at_unix_ms: existing.marked_at_unix_ms,
                is_inbox: existing.is_inbox,
                inbox_at_unix_ms: existing.inbox_at_unix_ms,
              } satisfies HistoryItem;
              historyRef.current = historyRef.current.map((item) => item.id === materialized.id ? nextItem : item);
              setHistory(historyRef.current);
            } else {
              findTargetItemRef.current = materialized;
              setFindTargetItem(materialized);
            }
          } else {
            findTargetItemRef.current = null;
            setFindTargetItem(null);
          }
        } else {
          const existing = historyRef.current.find((item) => item.id === target.itemId);
          if (existing && !existing.includes_content) {
            const fullItem = await getHistoryItem(existing.id);
            historyRef.current = historyRef.current.map((item) => item.id === fullItem.id ? fullItem : item);
            setHistory(historyRef.current);
          }
        }

        window.requestAnimationFrame(() => {
          if (
            findStateRef.current?.sessionId !== sessionId
            || findStateRef.current.generation !== generation
            || (navigationSeq !== undefined && navigationSeq !== findNavigationSeqRef.current)
          ) {
            return;
          }
          const targetIndex = historyRef.current.findIndex((item) => item.id === target.itemId);
          const remoteTargetIndex = findTargetItemRef.current?.id === target.itemId
            ? historyRef.current.length
            : -1;
          const revealIndex = targetIndex >= 0 ? targetIndex : remoteTargetIndex;
          if (revealIndex >= 0) {
            rowVirtualizer.scrollToIndex(revealIndex, { align: "center" });
            window.requestAnimationFrame(() => {
              if (navigationSeq !== undefined && navigationSeq !== findNavigationSeqRef.current) {
                return;
              }
              const row = document.getElementById(`history-item-${target.itemId}`);
              row?.scrollIntoView({ block: "center", behavior: "auto" });
            });
          }
        });
      } catch (error) {
        if (
          findStateRef.current?.sessionId !== sessionId
          || findStateRef.current.generation !== generation
          || (navigationSeq !== undefined && navigationSeq !== findNavigationSeqRef.current)
        ) {
          return;
        }
        if (recoverFindSession(error, sessionId, generation)) {
          return;
        }
        const message = String(error);
        setFindState((current) => current && current.sessionId === sessionId
          ? {
              ...current,
              status: "error",
              recoveryAttempted: recoveryAttempted || /session not found|sessionInvalidated|find session/i.test(message),
              error: "Could not load this match. Try again.",
            }
          : current);
      }
    },
    [clearFindPresentation, materializedFindItem, recoverFindSession, rowVirtualizer],
  );

  const startFind = useCallback(
    async (
      needle: string,
      generation = findGenerationRef.current,
      recoveryAttempted = false,
      preferredOrdinal: number | null = null,
      preferredTarget: FindOccurrence | null = null,
    ) => {
      const trimmedNeedle = needle.trim();
      const descriptor = appliedDescriptorRef.current;
      if (!isAppliedSearchDescriptor(descriptor)) {
        setFindState((current) => current
          ? { ...current, status: "error", error: "Apply a filter before using Find." }
          : current);
        clearFindPresentation();
        return;
      }
      const requestSeq = ++findRequestSeqRef.current;
      const previous = findStateRef.current;
      if (previous?.sessionId) {
        void findClose({ sessionId: previous.sessionId }).catch(() => undefined);
      }
      if (!trimmedNeedle) {
        setFindState((current) => current
          ? {
              ...current,
              sessionId: null,
              generation,
              status: "idle",
              total: 0,
              currentOrdinal: null,
              currentTarget: null,
              error: null,
              recoveryAttempted: false,
            }
          : current);
        clearFindPresentation();
        return;
      }

      setFindState((current) => current
        ? {
            ...current,
            sessionId: null,
            filterFingerprint: descriptor.fingerprint,
            generation,
            status: "starting",
            total: 0,
            currentOrdinal: null,
            currentTarget: null,
            error: null,
            recoveryAttempted,
          }
        : current);
      clearFindPresentation();

      let startedSessionId: string | null = null;
      findStartPendingRef.current += 1;
      try {
        const response = await findStart({
          appliedDescriptor: descriptor,
          needle: trimmedNeedle,
          generation,
        });
        startedSessionId = response.sessionId;
        if (
          requestSeq !== findRequestSeqRef.current
          || findStateRef.current?.generation !== generation
          || !findStateRef.current?.active
        ) {
          void findClose({ sessionId: response.sessionId }).catch(() => undefined);
          return;
        }
        let target = response.firstTarget;
        const startedState = findStateRef.current
          ? {
              ...findStateRef.current,
              sessionId: response.sessionId,
              filterFingerprint: descriptor.fingerprint,
              generation,
              status: (response.total > 0 ? "ready" : "empty") as FindBarStatus,
              total: response.total,
              currentOrdinal: target?.ordinal ?? null,
              currentTarget: target,
              error: null,
              recoveryAttempted,
            }
          : null;
        if (startedState) {
          findStateRef.current = startedState;
          setFindState(startedState);
        }
        if (target && response.total > 0 && (preferredOrdinal !== null || preferredTarget)) {
          const resolved = await findResolveAnchor({
            sessionId: response.sessionId,
            preferredOrdinal,
            preferredTarget,
          });
          target = resolved.target ?? target;
          if (
            requestSeq !== findRequestSeqRef.current
            || findStateRef.current?.generation !== generation
            || !findStateRef.current?.active
          ) {
            void findClose({ sessionId: response.sessionId }).catch(() => undefined);
            return;
          }
        }
        const nextState = findStateRef.current
          ? {
              ...findStateRef.current,
              sessionId: response.sessionId,
              filterFingerprint: descriptor.fingerprint,
              generation,
              status: (response.total > 0 ? "ready" : "empty") as FindBarStatus,
              total: response.total,
              currentOrdinal: target?.ordinal ?? null,
              currentTarget: target,
              error: null,
              recoveryAttempted,
            }
          : null;
        if (nextState) {
          findStateRef.current = nextState;
          setFindState(nextState);
        }
        if (target) {
          await revealFindTarget(target, response.sessionId, generation, recoveryAttempted);
        }
      } catch (error) {
        if (
          requestSeq !== findRequestSeqRef.current
          || findStateRef.current?.generation !== generation
        ) {
          if (startedSessionId) {
            void findClose({ sessionId: startedSessionId }).catch(() => undefined);
          }
          return;
        }
        if (startedSessionId && recoverFindSession(error, startedSessionId, generation)) {
          return;
        }
        if (startedSessionId) {
          void findClose({ sessionId: startedSessionId }).catch(() => undefined);
        }
        setFindState((current) => current
          ? {
              ...current,
              sessionId: null,
              status: "error",
              error: "Find could not scan these results. Try again.",
              recoveryAttempted,
            }
          : current);
      } finally {
        findStartPendingRef.current = Math.max(0, findStartPendingRef.current - 1);
      }
    },
    [clearFindPresentation, recoverFindSession, revealFindTarget],
  );
  findStartRef.current = startFind;

  const scheduleFind = useCallback(
    (
      needle: string,
      generation: number,
      preferredOrdinal: number | null = null,
      preferredTarget: FindOccurrence | null = null,
    ) => {
      clearFindDebounce();
      findDebounceTimerRef.current = window.setTimeout(() => {
        findDebounceTimerRef.current = null;
        void startFind(needle, generation, false, preferredOrdinal, preferredTarget);
      }, 120);
    },
    [clearFindDebounce, startFind],
  );

  const rebaseFind = useCallback(() => {
    const current = findStateRef.current;
    if (!current?.active || !current.needle.trim()) {
      return;
    }
    if (current.sessionId) {
      void findClose({ sessionId: current.sessionId }).catch(() => undefined);
    }
    findGenerationRef.current += 1;
    const generation = findGenerationRef.current;
    const nextState: FindUiState = {
      ...current,
      generation,
      sessionId: null,
      status: "starting",
      total: 0,
      currentOrdinal: null,
      currentTarget: null,
      error: null,
      recoveryAttempted: false,
    };
    findStateRef.current = nextState;
    setFindState(nextState);
    clearFindPresentation();
    scheduleFind(current.needle, generation, current.currentOrdinal, current.currentTarget);
  }, [clearFindPresentation, scheduleFind]);

  const retryFind = useCallback(() => {
    const current = findStateRef.current;
    if (!current?.active || !current.needle.trim()) {
      return;
    }
    findGenerationRef.current += 1;
    findNavigationSeqRef.current += 1;
    const generation = findGenerationRef.current;
    const nextState: FindUiState = {
      ...current,
      generation,
      sessionId: null,
      status: "starting",
      total: 0,
      currentOrdinal: null,
      currentTarget: null,
      error: null,
      recoveryAttempted: false,
    };
    findStateRef.current = nextState;
    setFindState(nextState);
    clearFindPresentation();
    scheduleFind(current.needle, generation);
  }, [clearFindPresentation, scheduleFind]);

  const openFind = useCallback(() => {
    const descriptor = appliedDescriptorRef.current;
    if (!isAppliedSearchDescriptor(descriptor)) {
      return;
    }
    const existing = findStateRef.current;
    if (existing?.active) {
      window.setTimeout(() => findInputRef.current?.focus(), 0);
      return;
    }
    findGenerationRef.current += 1;
    const nextState: FindUiState = {
      active: true,
      needle: "",
      sessionId: null,
      filterFingerprint: descriptor.fingerprint,
      generation: findGenerationRef.current,
      status: "idle",
      total: 0,
      currentOrdinal: null,
      currentTarget: null,
      error: null,
      recoveryAttempted: false,
    };
    findStateRef.current = nextState;
    setFindState(nextState);
    clearFindPresentation();
    window.setTimeout(() => findInputRef.current?.focus(), 0);
  }, [clearFindPresentation]);

  useEffect(() => {
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape" && findStateRef.current?.active) {
        event.preventDefault();
        event.stopPropagation();
        void closeFind();
        return;
      }
      if (
        !(event.ctrlKey || event.metaKey)
        || event.altKey
        || event.shiftKey
        || event.key.toLocaleLowerCase() !== "f"
        || editDraft
        || inlineEditDraft
        || createItemDraft
        || commandPalette
        || actionPicker
        || searchHelpOpen
      ) {
        return;
      }
      const descriptor = appliedDescriptorRef.current;
      if (!isAppliedSearchDescriptor(descriptor)) {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      openFind();
    };
    document.addEventListener("keydown", onKeyDown, { capture: true });
    return () => document.removeEventListener("keydown", onKeyDown, { capture: true });
  }, [
    actionPicker,
    closeFind,
    commandPalette,
    createItemDraft,
    editDraft,
    inlineEditDraft,
    openFind,
    searchHelpOpen,
  ]);

  const navigateFind = useCallback(
    async (direction: "next" | "previous") => {
      const current = findStateRef.current;
      if (!current?.active || !current.sessionId || current.total <= 0) {
        return;
      }
      const sessionId = current.sessionId;
      const generation = current.generation;
      const navigationSeq = ++findNavigationSeqRef.current;
      try {
        const response = await findNavigate({
          sessionId,
          currentOrdinal: current.currentOrdinal,
          ordinal: current.currentOrdinal,
          direction,
        });
        if (
          findStateRef.current?.sessionId !== sessionId
          || findStateRef.current.generation !== generation
          || navigationSeq !== findNavigationSeqRef.current
        ) {
          return;
        }
        if (response.target) {
          setFindState((state) => state && state.sessionId === sessionId
            ? {
                ...state,
                total: response.total,
                currentOrdinal: response.target?.ordinal ?? null,
                currentTarget: response.target,
                status: response.total > 0 ? "ready" : "empty",
                error: null,
              }
            : state);
          await revealFindTarget(response.target, sessionId, generation, current.recoveryAttempted, navigationSeq);
        } else {
          setFindState((state) => state && state.sessionId === sessionId
            ? { ...state, total: response.total, currentOrdinal: null, currentTarget: null, status: "empty" }
            : state);
          clearFindPresentation();
        }
      } catch (error) {
        if (
          findStateRef.current?.sessionId !== sessionId
          || findStateRef.current.generation !== generation
          || navigationSeq !== findNavigationSeqRef.current
        ) {
          return;
        }
        if (recoverFindSession(error, sessionId, generation)) {
          return;
        }
        setFindState((state) => state && state.sessionId === sessionId
          ? { ...state, status: "error", error: "Find navigation failed. Try again." }
          : state);
      }
    },
    [clearFindPresentation, recoverFindSession, revealFindTarget],
  );

  const handleFindInputChange = useCallback((event: ChangeEvent<HTMLInputElement>) => {
    const needle = event.currentTarget.value;
    findGenerationRef.current += 1;
    findNavigationSeqRef.current += 1;
    const generation = findGenerationRef.current;
    const current = findStateRef.current;
    if (!current) {
      return;
    }
    const nextState: FindUiState = {
      ...current,
      needle,
      generation,
      status: needle.trim() ? "starting" : "idle",
      total: 0,
      currentOrdinal: null,
      currentTarget: null,
      error: null,
      recoveryAttempted: false,
    };
    findStateRef.current = nextState;
    setFindState(nextState);
    if (!needle.trim()) {
      clearFindDebounce();
      void startFind("", generation);
      return;
    }
    scheduleFind(needle, generation);
  }, [clearFindDebounce, scheduleFind, startFind]);

  const handleFindInputKeyDown = useCallback((event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") {
      event.preventDefault();
      void navigateFind(event.shiftKey ? "previous" : "next");
      return;
    }
    if (event.key === "Escape") {
      event.preventDefault();
      void closeFind();
    }
  }, [closeFind, navigateFind]);

  useEffect(() => {
    const sessionId = findState?.sessionId;
    if (!findState?.active || !sessionId || history.length === 0) {
      setFindMatches(new Map());
      return undefined;
    }
    const requestSeq = ++findMatchesRequestSeqRef.current;
    let active = true;
    const itemIds = Array.from(new Set([
      ...history.map((item) => item.id),
      ...(findTargetItem ? [findTargetItem.id] : []),
    ]));
    void findMatchesForItems({ sessionId, itemIds })
      .then((response) => {
        if (
          !active
          || requestSeq !== findMatchesRequestSeqRef.current
          || findStateRef.current?.sessionId !== sessionId
        ) {
          return;
        }
        const next = new Map<number, FindItemMatches>();
        for (const item of response.items) {
          next.set(item.itemId, item);
        }
        setFindMatches(next);
      })
      .catch((error) => {
        if (!active || findStateRef.current?.sessionId !== sessionId) {
          return;
        }
        if (recoverFindSession(error, sessionId, findStateRef.current?.generation ?? 0)) {
          return;
        }
        setFindState((currentState) => currentState && currentState.sessionId === sessionId
          ? { ...currentState, status: "error", error: "Find highlights are unavailable. Retry Find." }
          : currentState);
      });
    return () => {
      active = false;
    };
  }, [findState?.sessionId, findState?.active, findTargetItem?.id, history, recoverFindSession]);

  useEffect(() => {
    const appliedFingerprint = searchState.applied?.descriptor.fingerprint ?? null;
    if (
      findStateRef.current?.active
      && findStateRef.current.filterFingerprint
      && findStateRef.current.filterFingerprint !== appliedFingerprint
    ) {
      void closeFind({ restoreFocus: false });
    }
  }, [closeFind, searchState.applied?.descriptor.fingerprint]);

  const dismissToast = useCallback((id: number) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const pushLocalToast = useCallback(
    (toast: ToastItem) => {
      setToasts((current) => [...current, toast]);

      if (toast.durationMs > 0) {
        window.setTimeout(() => dismissToast(toast.id), toast.durationMs);
      }
    },
    [dismissToast],
  );

  const pushToast = useCallback(
    ({
      title,
      message,
      tone = "info",
      durationMs = DEFAULT_TOAST_DURATION_MS,
    }: ToastOptions) => {
      const id = nextToastIdRef.current++;
      const toast = {
        id,
        title,
        message,
        tone,
        durationMs,
      };

      if (!IS_NOTIFICATIONS_WINDOW && isTauriRuntime() && currentWindowLabel() === "main") {
        void positionNotificationsWindow()
          .then(() => emitTo(NOTIFICATIONS_WINDOW_LABEL, NOTIFICATION_TOAST_EVENT, toast))
          .catch(() => pushLocalToast(toast));
      } else {
        pushLocalToast(toast);
      }

      return id;
    },
    [pushLocalToast],
  );

  const stopCurrentScenario = useCallback(async () => {
    const previous = activeScenarioSessionRef.current;
    if (!previous || activeScenarioBusy) {
      return;
    }
    activeScenarioSessionRef.current = null;
    setActiveScenarioSession(null);
    setActiveScenarioBusy(true);
    try {
      await stopActiveScenario();
    } catch (error) {
      activeScenarioSessionRef.current = previous;
      setActiveScenarioSession(previous);
      pushToast({
        title: "Capture mode still active",
        message: String(error),
        tone: "danger",
      });
    } finally {
      setActiveScenarioBusy(false);
    }
  }, [activeScenarioBusy, pushToast]);

  const leaveOpenedSavedView = useCallback(() => {
    setOpenedSavedView(null);
  }, []);

  const closeTransientEditors = useCallback(() => {
    setEditDraft(null);
    catalogItemIdRef.current = null;
    setInlineEditDraft(null);
    setInlineEditSaving(false);
    setExpandedItemIds(new Set());
    setCreateItemDraft(null);
    setOpenItemMenu(null);
    setActionPicker(null);
    setPickerMenuOpen(false);
    setMarkMenuOpen(false);
    setSelectionMenuOpen(false);
    setPickerMenuView("actions");
    setSavedViewCreatorOpen(false);
    setEditError(null);
  }, []);

  const resetPickerSession = useCallback(() => {
    suppressedAssistantContextFingerprintRef.current = JSON.stringify({
      ...assistantContextRef.current,
      activeItemId: null,
      selectedItemIds: [],
    });
    void closeFind({ restoreFocus: false });
    closeTransientEditors();
    setCommandPalette(null);
    setActionPicker(null);
    setScenarioSwitcherOpen(false);
    setSearchHelpOpen(false);
    setActionError(null);
    setAiComposerMode(false);
    setSearchInterpretation(null);
    setNewClipsAvailable(false);
    if (!filterLockedRef.current && !activeScenarioSessionRef.current) {
      queryRef.current = "";
      setQuery("");
    }
    selectionInteractionSeqRef.current += 1;
    const emptySelection = new Set<number>();
    selectedItemIdRef.current = null;
    selectedIdsRef.current = emptySelection;
    setSelectedItemId(null);
    setSelectedIds(emptySelection);
    selectionAnchorItemIdRef.current = null;
    historyScrollRef.current?.scrollTo({ top: 0 });
  }, [closeFind, closeTransientEditors]);

  const openSettingsPanel = useCallback(() => {
    setSettingsError(null);
    setCommandPalette(null);
    setActionPicker(null);
    void openSettingsWindow().catch((error) => setSettingsError(String(error)));
  }, []);

  const createSavedViewFromPicker = useCallback(async (title: string) => {
    if (savedViewCreatorBusy) return;
    setSavedViewCreatorBusy(true);
    try {
      const created = await createSavedHistoryView({
        title,
        query: scenarioCommandQuery !== null ? historyInputQuery : query.trim(),
        hotkey: null,
        captureTags: [],
      });
      setSavedHistoryViews((current) => [
        created,
        ...current.filter((view) => view.id !== created.id),
      ]);
      setSavedViewCreatorOpen(false);
      pushToast({ title: "Saved search created", message: created.title, tone: "success" });
    } catch (error) {
      pushToast({ title: "Could not save current search", message: String(error), tone: "danger" });
      throw error;
    } finally {
      setSavedViewCreatorBusy(false);
    }
  }, [historyInputQuery, pushToast, query, savedViewCreatorBusy, scenarioCommandQuery]);

  const reloadScenarios = useCallback(async () => {
    setScenarioSwitcherLoading(true);
    try {
      const [nextScenarios, tags] = await Promise.all([listScenarios(), listTags()]);
      setScenarios(nextScenarios);
      setPaletteTags(tags);
      setKnownTagSlugs(tags.map((tag) => tag.slug));
      setScenariosLoaded(true);
    } catch (error) {
      pushToast({ title: "Could not load capture modes", message: String(error), tone: "danger" });
    } finally {
      setScenarioSwitcherLoading(false);
    }
  }, [pushToast]);

  const openScenarioMenu = useCallback(() => {
    closeTransientEditors();
    setCommandPalette(null);
    setActionPicker(null);
    setPickerMenuOpen(true);
    void reloadScenarios();
  }, [closeTransientEditors, reloadScenarios]);

  const activateScenarioFromPicker = useCallback(async (id: number) => {
    if (activeScenarioBusy) return;
    setActiveScenarioBusy(true);
    try {
      const session = await activateScenario(id);
      activeScenarioSessionRef.current = session;
      setActiveScenarioSession(session);
      setPickerMenuOpen(false);
      setScenarioSwitcherOpen(false);
    } catch (error) {
      pushToast({ title: "Could not activate capture mode", message: String(error), tone: "danger" });
    } finally {
      setActiveScenarioBusy(false);
    }
  }, [activeScenarioBusy, pushToast]);

  const createScenarioFromPicker = useCallback(async (
    request: CreateScenarioFromQueryRequest,
    activate: boolean,
  ) => {
    if (activeScenarioBusy) return;
    setActiveScenarioBusy(true);
    try {
      const created = await createScenarioFromQuery(request);
      setScenarios((current) => [created, ...current.filter((scenario) => scenario.id !== created.id)]);
      if (activate) {
        const session = await activateScenario(created.id);
        activeScenarioSessionRef.current = session;
        setActiveScenarioSession(session);
        setPickerMenuOpen(false);
        setScenarioSwitcherOpen(false);
      } else {
        pushToast({ title: "Capture mode saved", message: created.name, tone: "success" });
      }
    } catch (error) {
      pushToast({ title: "Could not create capture mode", message: String(error), tone: "danger" });
      throw error;
    } finally {
      setActiveScenarioBusy(false);
    }
  }, [activeScenarioBusy, pushToast]);
  const openAssistantForItems = useCallback(async (items?: HistoryItem[]) => {
    const intendedContext: AssistantContext = {
      ...assistantContext,
      activeItemId: items?.[0] ? String(items[0].id) : assistantContext.activeItemId,
      selectedItemIds: items ? items.map((item) => String(item.id)) : assistantContext.selectedItemIds,
      visibleItemIds: history.map((item) => String(item.id)),
    };
    try {
      await updateAssistantContext(intendedContext);
      assistantContextFingerprintRef.current = JSON.stringify(intendedContext);
      await openAssistantWindow(intendedContext);
    } catch (error) {
      pushToast({
        title: "Could not open assistant",
        message: String(error),
        tone: "danger",
        durationMs: STICKY_TOAST_DURATION_MS,
      });
    }
  }, [assistantContext, history, pushToast]);

  useEffect(() => {
    if (scenarioCommandQuery !== null && !scenariosLoaded && !scenarioSwitcherLoading) {
      void reloadScenarios();
    }
  }, [reloadScenarios, scenarioCommandQuery, scenarioSwitcherLoading, scenariosLoaded]);
  const openCommandPalette = useCallback(() => {
    closeTransientEditors();
    setCommandPalette({ query: "", activeIndex: 0 });
    setActionPicker(null);
    void Promise.all([listTags(), listSavedHistoryViews()])
      .then(([tags, views]) => {
        setPaletteTags(tags);
        setKnownTagSlugs(tags.map((tag) => tag.slug));
        setSavedHistoryViews(views);
      })
      .catch(() => undefined);
  }, [closeTransientEditors]);

  const openActionPicker = useCallback(() => {
    closeTransientEditors();
    setCommandPalette(null);
    setActionPicker({ query: "", activeIndex: 0 });
  }, [closeTransientEditors]);

  const hidePickerWindow = useCallback(() => {
    markPickerHidden();
    resetPickerSession();
    void recordWindowChromeEvent("hide-picker-command-start");
    void invoke("hide_picker")
      .then(() => recordWindowChromeEvent("hide-picker-command-ok"))
      .catch((error) => {
        void recordWindowChromeEvent("hide-picker-command-error", String(error));
        console.warn("hide picker failed", error);
      });
  }, [markPickerHidden, resetPickerSession]);

  const setPickerKeepOpenMode = useCallback((keepOpen: boolean) => {
    const previousSettings = settings;
    const optimisticSettings: AppSettings = {
      ...settings,
      picker: {
        ...settings.picker,
        hideOnFocusLost: !keepOpen,
      },
    };
    setSettings(optimisticSettings);
    void invoke<AppSettings>("set_picker_keep_open", { keepOpen })
      .then((nextSettings) => setSettings(normalizeSettings(nextSettings)))
      .catch((error) => {
        setSettings(previousSettings);
        console.warn("picker keep-open setting update failed", error);
      });
  }, [settings]);

  const cycleSearchTriggerMode = useCallback(() => {
    if (searchTriggerUpdating) {
      return;
    }
    const previousMode = settings.picker.searchTriggerMode;
    const mode = nextSearchTriggerMode(previousMode);
    setSearchTriggerUpdating(true);
    setSettings((current) => ({
      ...current,
      picker: {
        ...current.picker,
        searchTriggerMode: mode,
      },
    }));
    void setPickerSearchTriggerMode(mode)
      .then((nextSettings) => {
        const persistedMode = normalizeSettings(nextSettings).picker.searchTriggerMode;
        setSettings((current) => ({
          ...current,
          picker: {
            ...current.picker,
            searchTriggerMode: persistedMode,
          },
        }));
      })
      .catch((error) => {
        setSettings((current) => ({
          ...current,
          picker: {
            ...current.picker,
            searchTriggerMode: previousMode,
          },
        }));
        setSettingsError(String(error));
      })
      .finally(() => setSearchTriggerUpdating(false));
  }, [searchTriggerUpdating, settings]);

  const clearWhichKeyRevealTimer = useCallback(() => {
    if (whichKeyRevealTimerRef.current !== null) {
      window.clearTimeout(whichKeyRevealTimerRef.current);
      whichKeyRevealTimerRef.current = null;
    }
  }, []);

  const dismissWhichKey = useCallback(() => {
    clearWhichKeyRevealTimer();
    setWhichKeyState(null);
  }, [clearWhichKeyRevealTimer]);

  const syncWhichKeyPending = useCallback(
    (pending: CompoundHotkeyPendingEvent | null) => {
      compoundHotkeyPendingRef.current = Boolean(pending);
      if (pending && compoundHotkeyArmedAtRef.current === 0) {
        compoundHotkeyArmedAtRef.current = Date.now() + 250;
      }
      if (!pending) {
        compoundHotkeyArmedAtRef.current = 0;
      }
      if (!pending) {
        dismissWhichKey();
        return;
      }

      const expiresAtUnixMs = pending.expiresAtUnixMs ?? Date.now() + 3000;
      const entries =
        pending.entries && pending.entries.length > 0
          ? pending.entries
          : pending.nextSteps.map((step) => ({
              key: step,
              label: `Press ${step}`,
              group: "Shortcuts",
              routeId: step,
              disabled: false,
              diagnostic: null,
            }));

      setWhichKeyState((current) => {
        const samePending = current?.prefix === pending.prefixLabel;
        if (samePending && (current.visible || whichKeyRevealTimerRef.current !== null)) {
          return {
            prefix: pending.prefixLabel,
            entries,
            expiresAtUnixMs,
            visible: current.visible,
          };
        }

        clearWhichKeyRevealTimer();
        whichKeyRevealTimerRef.current = window.setTimeout(() => {
          whichKeyRevealTimerRef.current = null;
          setWhichKeyState((nextCurrent) =>
            nextCurrent && nextCurrent.prefix === pending.prefixLabel
              ? { ...nextCurrent, visible: true }
              : nextCurrent,
          );
        }, WHICHKEY_REVEAL_DELAY_MS);

        return {
          prefix: pending.prefixLabel,
          entries,
          expiresAtUnixMs,
          visible: false,
        };
      });
    },
    [clearWhichKeyRevealTimer, dismissWhichKey],
  );

  useEffect(() => () => clearWhichKeyRevealTimer(), [clearWhichKeyRevealTimer]);

  useEffect(() => {
    if (!isTauriRuntime()) {
      return undefined;
    }

    let active = true;
    let unlisten: (() => void) | null = null;
    const syncPending = () => {
      void getCompoundHotkeyPending()
        .then((pending) => {
          if (active) {
            syncWhichKeyPending(pending);
          }
        })
        .catch((error) => {
          if (active) {
            recordRendererDiagnostic("compound-pending-sync-error", String(error));
          }
        });
    };

    syncPending();
    const interval = rendererDebugDiagnosticsEnabled()
      ? window.setInterval(syncPending, 250)
      : null;
    void listen<CompoundHotkeyPendingEvent>(COMPOUND_HOTKEY_PENDING_EVENT, (event) => {
      if (active) {
        syncWhichKeyPending(event.payload);
      }
    }).then((nextUnlisten) => {
      if (active) unlisten = nextUnlisten;
      else nextUnlisten();
    });
    window.addEventListener("focus", syncPending);
    document.addEventListener("visibilitychange", syncPending);

    return () => {
      active = false;
      if (interval !== null) {
        window.clearInterval(interval);
      }
      unlisten?.();
      window.removeEventListener("focus", syncPending);
      document.removeEventListener("visibilitychange", syncPending);
    };
  }, [syncWhichKeyPending]);

  useEffect(() => {
    if (!isTauriRuntime()) {
      return undefined;
    }

    let active = true;
    let unlisten: (() => void) | null = null;
    void listen(COMMAND_PALETTE_OPEN_EVENT, () => {
      if (active) {
        openCommandPalette();
      }
    }).then((nextUnlisten) => {
      if (active) unlisten = nextUnlisten;
      else nextUnlisten();
    });

    return () => {
      active = false;
      unlisten?.();
    };
  }, [openCommandPalette]);

  useEffect(() => {
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (
        event.altKey &&
        !event.ctrlKey &&
        !event.metaKey &&
        !event.shiftKey &&
        event.key.toLocaleLowerCase() === "s" &&
        !scenarioSwitcherOpen &&
        !commandPalette &&
        !actionPicker &&
        !editDraft &&
        !createItemDraft &&
        !searchHelpOpen
      ) {
        event.preventDefault();
        event.stopPropagation();
        if (pickerMenuOpen) setPickerMenuOpen(false);
        else openScenarioMenu();
        return;
      }
      if (
        isQuickActionsShortcut(event) &&
        !commandPalette &&
        !actionPicker &&
        !editDraft &&
        !createItemDraft &&
        !searchHelpOpen
      ) {
        event.preventDefault();
        event.stopPropagation();
        openActionPicker();
      }
    };

    document.addEventListener("keydown", onKeyDown, { capture: true });
    return () => {
      document.removeEventListener("keydown", onKeyDown, { capture: true });
    };
  }, [
    actionPicker,
    commandPalette,
    createItemDraft,
    editDraft,
    openActionPicker,
    openScenarioMenu,
    pickerMenuOpen,
    scenarioSwitcherOpen,
    searchHelpOpen,
  ]);

  useEffect(() => {
    if (!isTauriRuntime()) {
      return undefined;
    }

    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (!compoundHotkeyPendingRef.current) {
        return;
      }
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        compoundHotkeyPendingRef.current = false;
        compoundHotkeyArmedAtRef.current = 0;
        dismissWhichKey();
        void clearCompoundHotkeyPending();
        return;
      }
      if (["ArrowDown", "ArrowUp", "PageDown", "PageUp", "Home", "End"].includes(event.key)) {
        compoundHotkeyPendingRef.current = false;
        compoundHotkeyArmedAtRef.current = 0;
        dismissWhichKey();
        void clearCompoundHotkeyPending();
        return;
      }
      if (event.ctrlKey || event.altKey || event.metaKey || Date.now() < compoundHotkeyArmedAtRef.current) {
        return;
      }

      const shortcut = compoundShortcutFromKeyboardEvent(event);
      if (!shortcut) {
        return;
      }

      event.preventDefault();
      event.stopPropagation();
      void handleCompoundHotkeyStep(shortcut)
        .then((response) => {
          if (response.pending) {
            return getCompoundHotkeyPending().then(syncWhichKeyPending);
          }
          syncWhichKeyPending(null);
          if (response.diagnostic) {
            pushToast({
              title: "Hotkey",
              message: response.diagnostic,
              tone: "warning",
            });
          }
          return undefined;
        })
        .catch((error) => {
          syncWhichKeyPending(null);
          pushToast({
            title: "Hotkey failed",
            message: String(error),
            tone: "danger",
            durationMs: STICKY_TOAST_DURATION_MS,
          });
        });
    };

    document.addEventListener("keydown", onKeyDown, { capture: true });
    return () => {
      document.removeEventListener("keydown", onKeyDown, { capture: true });
    };
  }, [dismissWhichKey, pushToast, syncWhichKeyPending]);

  const actionById = useMemo(
    () => new Map(actionDefinitions.map((action) => [action.id, action])),
    [actionDefinitions],
  );
  const commandPaletteEntries = useMemo((): CommandPaletteEntry[] => {
    const navigation: CommandPaletteEntry[] = [
      { id: "assistant.open", kind: "navigation", group: "Assistant", title: "Open assistant", description: "Open the conversational assistant with current picker context.", query: "", savedView: null },
      { id: "history.all", kind: "navigation", group: "History", title: "All history", description: "Browse every clipboard item.", query: "", savedView: null },
      { id: "history.text", kind: "navigation", group: "History", title: "Text", description: "Browse text clips.", query: "kind:text", savedView: null },
      { id: "history.images", kind: "navigation", group: "History", title: "Images", description: "Browse image clips.", query: "kind:image", savedView: null },
      { id: "history.marked", kind: "navigation", group: "History", title: "Marked", description: "Browse marked clips.", query: "is:marked", savedView: null },
      ...savedHistoryViews.map((view): CommandPaletteEntry => ({
        id: `saved-view.${view.id}`,
        kind: "navigation",
        group: "Saved searches",
        title: view.title,
        description: view.query || "All history",
        query: view.query,
        savedView: view,
      })),
      ...paletteTags
        .filter((tag) => tag.pinned)
        .map((tag): CommandPaletteEntry => ({
          id: `tag.${tag.id}`,
          kind: "navigation",
          group: "Tags",
          title: tag.label,
          description: `Filter history by #${tag.slug}.`,
          query: `tag:${tag.slug}`,
          savedView: null,
        })),
    ];
    const actions = [
      NEW_ITEM_ACTION,
      ...actionDefinitions.filter((action) =>
        actionRunnableForTrigger(action, "commandPalette", itemsForActionContext(action, effectiveSelection, selectedItem)),
      ),
    ].map((action): CommandPaletteEntry => ({
      id: `action.${action.id}`,
      kind: "action",
      group: "Actions",
      action,
    }));
    return [...navigation, ...actions];
  }, [actionDefinitions, effectiveSelection, paletteTags, savedHistoryViews, selectedItem]);
  const actionPickerEntries = useMemo(
    () => actionDefinitions.flatMap((action): ActionPickerEntry[] => {
      if (isSupersededMetadataEditAction(action)) {
        return [];
      }
      const trigger = actionPickerTriggerForAction(action, effectiveSelection, selectedItem);
      return trigger ? [{ action, trigger, contextLabel: actionPickerContextLabel(trigger) }] : [];
    }),
    [actionDefinitions, effectiveSelection, selectedItem],
  );

  const actionContext = useCallback(
    (
      items: HistoryItem[],
      trigger: ActionTrigger = "itemMenu",
      shortcut: string | null = null,
      selectedContextItems: HistoryItem[] = items,
    ): ActionContext => ({
      trigger,
      shortcut,
      activeItemId: items[0]?.id ?? selectedItem?.id ?? null,
      currentItemId: items[0]?.id ?? selectedItem?.id ?? null,
      selectedItemIds: selectedContextItems.map((item) => item.id),
      view: {
        query: appliedDescriptorRef.current?.effectiveQuery ?? historyQuery,
        visibleItemIds: history.map((item) => item.id),
        currentIndex: selectedIndex >= 0 ? selectedIndex : null,
      },
    }),
    [history, historyQuery, selectedIndex, selectedItem],
  );

  const applyActionEffects = useCallback(
    async (effects: ActionEffect[] | undefined) => {
      let nextFilterQuery: string | null = null;

      for (const effect of effects ?? []) {
        if (effect.type === "picker.filter") {
          leaveOpenedSavedView();
          queryRef.current = effect.query;
          setQuery(effect.query);
          selectedIdsRef.current = new Set();
          selectionInteractionSeqRef.current += 1;
          selectedItemIdRef.current = null;
          setSelectionMenuOpen(false);
          setSelectedIds(new Set());
          setSelectedItemId(null);
          selectionAnchorItemIdRef.current = null;
          setHistoryPending(true);
          nextFilterQuery = effect.query;
        }
      }

      return nextFilterQuery;
    },
    [leaveOpenedSavedView],
  );

  const refreshMarkedCount = useCallback(async () => {
    const count = await countMarkedHistoryItems();
    setMarkedTotalCount(countOrNull(count));
  }, []);

  const loadMarkedItems = useCallback(async () => {
    const items: HistoryItem[] = [];
    let cursor: HistoryPageCursor | null = null;

    do {
      const page = await historySearch({
        query: "is:marked",
        cursor,
        limit: MARKED_ACTION_PAGE_LIMIT,
        includeContent: false,
      });
      items.push(...page.items);
      cursor = page.nextCursor;
    } while (cursor !== null);

    return items;
  }, []);

  useEffect(() => {
    if (!markMenuOpen || (markedTotalCount === 0 && visibleMarkedItems.length === 0)) {
      setMarkedActionItems(null);
      setMarkedActionItemsLoading(false);
      return;
    }

    let active = true;
    setMarkedActionItemsLoading(true);
    void loadMarkedItems()
      .then((items) => {
        if (active) {
          setMarkedActionItems(items);
          setMarkedActionItemsLoading(false);
        }
      })
      .catch((error) => {
        if (active) {
          setActionError(String(error));
          setMarkedActionItems(null);
          setMarkedActionItemsLoading(false);
          setMarkMenuOpen(false);
        }
      });

    return () => {
      active = false;
    };
  }, [loadMarkedItems, markedTotalCount, markMenuOpen, visibleMarkedItems.length]);

  const refreshHistory = useCallback(
    async ({
      resetScroll = false,
      respectManualScroll = false,
      showPending = true,
      queryOverride = null,
      allowAi = true,
      applyDefaultScope = true,
      forceStructured = false,
      source = "foreground",
      descriptorOverride = null,
    }: {
      resetScroll?: boolean;
      respectManualScroll?: boolean;
      showPending?: boolean;
      queryOverride?: string | null;
      allowAi?: boolean;
      applyDefaultScope?: boolean;
      forceStructured?: boolean;
      source?: "foreground" | "background";
      descriptorOverride?: AppliedSearchDescriptor | null;
    } = {}) => {
      const trimmed = (queryOverride ?? query).trim();
      if (
        source === "foreground"
        && (!aiComposerMode || forceStructured)
        && (() => {
          const classification = classifyStructuredSearchDraft(trimmed);
          return classification.kind === "incomplete" || classification.kind === "invalid";
        })()
      ) {
        return;
      }
      const originalSearchInput = historySearchInput(trimmed, aiComposerMode && !forceStructured);
      let searchInput = originalSearchInput;
      const appliedDescriptorForRequest = descriptorOverride
        ?? (source === "background" ? appliedDescriptorRef.current : null);
      const appliedGenerationForRequest = appliedSnapshotGenerationRef.current;
      const foreground = source === "foreground";
      const intentGeneration = searchIntentGenerationRef.current;
      const rememberFailure = () => {
        lastSearchFailureRef.current = {
          source,
          query: source === "background"
            ? appliedDescriptorForRequest?.displayQuery?.trim() ?? trimmed
            : trimmed,
          intentGeneration,
          descriptor: isAppliedSearchDescriptor(appliedDescriptorForRequest)
            ? appliedDescriptorForRequest
            : null,
        };
      };
      const settleForegroundFailure = () => {
        if (!foreground) {
          return;
        }
        updateDeferredAppliedRefresh(null);
        if (clearSearchPendingRef.current) {
          updateClearSearchPending(false);
        }
      };
      if (source === "background" && foregroundSearchInFlightRef.current) {
        updateDeferredAppliedRefresh({
          query: queryRef.current.trim(),
          intentGeneration,
          appliedGeneration: appliedSnapshotGenerationRef.current,
          reason: "foreground",
        });
        return;
      }
      if (source === "background" && !isAppliedSearchDescriptor(appliedDescriptorForRequest)) {
        return;
      }
      if (
        source === "background"
        && lastSearchFailureRef.current?.source === "foreground"
        && lastSearchFailureRef.current.intentGeneration === intentGeneration
      ) {
        return;
      }
      if (!allowAi && searchInput.mode === "ai") {
        if (historyInputQuery === trimmed && historyQuery.trim()) {
          searchInput = { query: historyQuery, mode: "structured" };
        } else {
          return;
        }
      }
      const ownsExplicitContextQuery = openedSavedView?.query.trim() === trimmed
        || activeScenarioSessionRef.current?.query.trim() === trimmed;
      if (applyDefaultScope && !ownsExplicitContextQuery && !isAppliedSearchDescriptor(appliedDescriptorForRequest) && searchInput.mode === "structured") {
        searchInput = {
          ...searchInput,
          query: resolveSearchScopeQuery(searchInput.query, {
            included: pickerSearchSettingsRef.current.defaultSearchScopes,
            excluded: pickerSearchSettingsRef.current.defaultExcludedSearchScopes,
          }),
        };
      }
      if (!isAppliedSearchDescriptor(appliedDescriptorForRequest)) {
        const scopeQuery = folderScopeQuery(folderScopeRef.current);
        if (scopeQuery) searchInput = { ...searchInput, query: `${searchInput.query} ${scopeQuery}`.trim() };
      }
      lastSearchFailureRef.current = null;
      const requestSeq = ++historyRequestSeqRef.current;
      const reopenGeneration = reopenGenerationRef.current;
      if (foreground) {
        foregroundSearchOwnerSeqRef.current = requestSeq;
        foregroundSearchInFlightRef.current = true;
        setForegroundSearchInFlight(true);
      }
      historyLoadMoreSeqRef.current += 1;
      setHistoryLoadingMore(false);
      const selectionInteractionSeq = selectionInteractionSeqRef.current;
      const planningAi = allowAi && searchInput.mode === "ai";
      const descriptorRequest = appliedDescriptorForRequest
        ? appliedSearchRequestFields(appliedDescriptorForRequest)
        : null;
      if (showPending && foreground) {
        setHistoryPending(true);
      }
      if (planningAi) {
        setAiPlanning(true);
      }
      dispatchSearch({
        type: "applyStarted",
        generation: foreground ? intentGeneration : appliedSnapshotGenerationRef.current,
        query: appliedDescriptorForRequest?.displayQuery ?? trimmed,
        source,
        intentGeneration,
        descriptor: appliedDescriptorForRequest,
      });

      let page: HistoryPage;
      try {
        page = await pickerHistoryReader.search({
          query: descriptorRequest?.query ?? searchInput.query,
          displayQuery: descriptorRequest?.displayQuery ?? trimmed,
          cursor: null,
          limit: HISTORY_PAGE_LIMIT,
          mode: descriptorRequest?.mode ?? searchInput.mode,
          includeContent: false,
          includeCounts: true,
          explain: true,
          plan: descriptorRequest?.plan ?? null,
          appliedDescriptor: descriptorRequest?.appliedDescriptor ?? null,
          aiContext: searchInput.mode === "ai"
            ? {
                currentQuery: historyQuery,
                visibleItemIds: historyRef.current.map((item) => item.id),
                activeItemId: selectedItemIdRef.current,
                currentItemId: selectedItemIdRef.current,
                selectedItemIds: Array.from(selectedIdsRef.current),
              }
            : null,
        });
      } catch (error) {
        const requestIsCurrent = requestSeq === historyRequestSeqRef.current
          && (!foreground || intentGeneration === searchIntentGenerationRef.current);
        if (requestIsCurrent) {
          const superseded = isPickerReadSuperseded(error);
          if (!superseded) {
            rememberFailure();
            settleForegroundFailure();
          }
          if (foreground) {
            setHistoryPending(false);
            setAiPlanning(false);
          }
          if (foreground) {
            if (foregroundSearchOwnerSeqRef.current === requestSeq) {
              foregroundSearchOwnerSeqRef.current = null;
              foregroundSearchInFlightRef.current = false;
              setForegroundSearchInFlight(false);
            }
          }
          if (superseded) return;
          setHistoryError(String(error));
          dispatchSearch({
            type: "applyFailed",
            generation: foreground ? intentGeneration : appliedSnapshotGenerationRef.current,
            intentGeneration,
            source,
            error: String(error),
          });
          if (foreground) {
            setSearchInterpretation(
              trimmed
                ? {
                    mode: searchInput.mode === "ai" ? "ai" : "structured",
                    query: searchInput.query,
                    explanation: searchInput.mode === "ai"
                      ? "AI search failed before Copicu could run local structured search."
                      : null,
                    chips: [],
                    diagnostics: [],
                    warnings: [String(error)],
                  }
                : null,
            );
          }
        }
        return;
      }

      const allowStaleInitial = foreground
        && appliedDescriptorRef.current === null
        && appliedSnapshotGenerationRef.current === 0
        && intentGeneration !== searchIntentGenerationRef.current
        && trimmed === ""
        && page.appliedDescriptor?.displayQuery?.trim() === "";
      if (
        requestSeq !== historyRequestSeqRef.current
        || (foreground && intentGeneration !== searchIntentGenerationRef.current && !allowStaleInitial)
      ) {
        return;
      }
      if (foreground) {
        if (foregroundSearchOwnerSeqRef.current === requestSeq) {
          foregroundSearchOwnerSeqRef.current = null;
          foregroundSearchInFlightRef.current = false;
          setForegroundSearchInFlight(false);
        }
      }

      const appliedDescriptor = isAppliedSearchDescriptor(page.appliedDescriptor)
        ? page.appliedDescriptor
        : null;
      if (
        !appliedDescriptor
        || (
          descriptorRequest
          && appliedDescriptor.fingerprint !== descriptorRequest.appliedDescriptor.fingerprint
        )
      ) {
        const descriptorError = !appliedDescriptor
          ? "Search response did not include a valid applied descriptor."
          : "Search response changed the applied descriptor.";
        if (foreground) {
          setHistoryPending(false);
          setAiPlanning(false);
        }
        settleForegroundFailure();
        rememberFailure();
        setHistoryError(descriptorError);
        dispatchSearch({
          type: "applyFailed",
          generation: foreground ? intentGeneration : appliedSnapshotGenerationRef.current,
          intentGeneration,
          source,
          error: descriptorError,
        });
        return;
      }
      const snapshotGeneration = foreground
        ? appliedSnapshotGenerationRef.current + 1
        : appliedSnapshotGenerationRef.current;
      // A foreground commit updates these refs before React renders new callbacks.
      const currentAppliedDescriptor = appliedDescriptorRef.current;
      if (
        !foreground
        && (
          !currentAppliedDescriptor
          || appliedGenerationForRequest !== snapshotGeneration
          || currentAppliedDescriptor.fingerprint !== appliedDescriptorForRequest?.fingerprint
        )
      ) {
        const snapshotError = "Background refresh lost the visible applied snapshot.";
        rememberFailure();
        setHistoryError(snapshotError);
        dispatchSearch({
          type: "applyFailed",
          generation: snapshotGeneration,
          intentGeneration,
          source,
          error: snapshotError,
        });
        return;
      }
      const committedDescriptor = foreground
        ? appliedDescriptor
        : currentAppliedDescriptor ?? appliedDescriptor;

      const scrollTop = historyScrollRef.current?.scrollTop ?? 0;
      const incomingFirstId = page.items[0]?.id ?? null;
      const currentFirstId = historyRef.current[0]?.id ?? null;
      const canRetainAppliedSnapshot =
        appliedDescriptorRef.current?.fingerprint === committedDescriptor.fingerprint;
      const selectionBeyondFirstPage = [...selectedIdsRef.current]
        .some((id) => !page.items.some((item) => item.id === id));
      if (respectManualScroll && (scrollTop > 24 || selectionBeyondFirstPage) && canRetainAppliedSnapshot) {
        const retainedIds = historyRef.current.map((item) => item.id);
        const refreshedById = new Map<number, HistoryItem>();
        try {
          for (let offset = 0; offset < retainedIds.length; offset += 100) {
            const refreshed = await invoke<HistoryItem[]>("get_history_items_preview", {
              ids: retainedIds.slice(offset, offset + 100),
              appliedDescriptor: committedDescriptor,
            });
            if (requestSeq !== historyRequestSeqRef.current
              || (foreground && intentGeneration !== searchIntentGenerationRef.current)
              || appliedDescriptorRef.current?.fingerprint !== committedDescriptor.fingerprint) return;
            for (const item of refreshed) refreshedById.set(item.id, item);
          }
        } catch (error) {
          if (requestSeq !== historyRequestSeqRef.current) return;
          if (foreground) {
            setHistoryPending(false);
            setAiPlanning(false);
          }
          setHistoryError(String(error));
          dispatchSearch({ type: "applyFailed", generation: snapshotGeneration, intentGeneration, source, error: String(error) });
          return;
        }
        const retainedItems = historyRef.current.flatMap((item) => {
          const refreshed = refreshedById.get(item.id);
          if (!refreshed) return [];
          return [item.includes_content && item.normalized_hash === refreshed.normalized_hash
            ? { ...refreshed, text: item.text, includes_content: true }
            : refreshed];
        });
        const scrollElement = historyScrollRef.current;
        if (scrollElement) {
          const viewportTop = scrollElement.getBoundingClientRect().top;
          const anchorRow = Array.from(scrollElement.querySelectorAll<HTMLElement>("li[data-index]"))
            .find((row) => row.getBoundingClientRect().bottom > viewportTop
              && refreshedById.has(Number(row.id.replace("history-item-", ""))));
          if (anchorRow) retainedScrollAnchorRef.current = {
            id: Number(anchorRow.id.replace("history-item-", "")),
            offset: anchorRow.getBoundingClientRect().top - viewportTop,
            scrollTop: scrollElement.scrollTop,
            requestSeq,
            selectionSeq: selectionInteractionSeqRef.current,
          };
        }
        historyRef.current = retainedItems;
        setHistory(retainedItems);
        if (reopenGeneration === reopenGenerationRef.current && !pickerWasHiddenRef.current
          && document.documentElement.dataset.pickerHistoryStale === "true") {
          setReopenReadyGeneration(reopenGeneration);
        }
        const retainedSelection = new Set([...selectedIdsRef.current].filter((id) => refreshedById.has(id)));
        selectedIdsRef.current = retainedSelection;
        setSelectedIds(retainedSelection);
        if (selectedItemIdRef.current !== null && !refreshedById.has(selectedItemIdRef.current)) {
          const nextId = retainedScrollAnchorRef.current?.id ?? retainedItems[0]?.id ?? null;
          selectedItemIdRef.current = nextId;
          selectionAnchorItemIdRef.current = nextId;
          setSelectedItemId(nextId);
        }
        const retainedPaginationBlock = historyPaginationBlockedRef.current;
        const retainedPaginationBlockMatches = retainedPaginationBlock !== null
          && page.nextCursor !== null
          && retainedPaginationBlock.descriptorFingerprint === committedDescriptor.fingerprint
          && sameHistoryPageCursor(retainedPaginationBlock.cursor, page.nextCursor);
        if (
          currentFirstId !== null &&
          incomingFirstId !== null &&
          incomingFirstId !== currentFirstId
        ) {
          setNewClipsAvailable(true);
        }
        if (typeof page.totalCount === "number") {
          setHistoryTotalCount(page.totalCount);
        }
        if (typeof page.filteredCount === "number") {
          setHistoryFilteredCount(page.filteredCount);
        }
        void refreshMarkedCount().catch(() => undefined);
        // A retained refresh describes fresh metadata for the same visible rows.
        // Keep the legacy cursor bridged to those rows; the fresh cursor is only
        // used above to decide whether an existing pagination block still matches.
        if (foreground) {
          setHistoryPending(false);
          setAiPlanning(false);
        }
        if (retainedPaginationBlock && !retainedPaginationBlockMatches) {
          historyPaginationBlockedRef.current = null;
          setHistoryPaginationBlocked(null);
        }
        setHistoryError(retainedPaginationBlockMatches ? retainedPaginationBlock.error : null);
        dispatchSearch({
          type: "applyRetained",
          generation: snapshotGeneration,
          descriptor: committedDescriptor,
          page,
          items: retainedItems,
          intentGeneration,
          source,
        });
        return;
      }

      historyRef.current = page.items;
      setHistory(page.items);
      if (reopenGeneration === reopenGenerationRef.current && !pickerWasHiddenRef.current
        && document.documentElement.dataset.pickerHistoryStale === "true") {
        setReopenReadyGeneration(reopenGeneration);
      }
      setHistoryNextCursor(page.nextCursor);
      historyPaginationBlockedRef.current = null;
      setHistoryPaginationBlocked(null);
      if (typeof page.totalCount === "number") {
        setHistoryTotalCount(page.totalCount);
      }
      if (typeof page.filteredCount === "number") {
        setHistoryFilteredCount(page.filteredCount);
      }
      if (foreground) {
        const reusingAppliedDescriptor = appliedDescriptorForRequest !== null;
        const preservingAppliedAi = reusingAppliedDescriptor && appliedDescriptor.mode === "ai";
        const previousInterpretation = searchInterpretation;
        const visibleDisplayQuery = appliedDescriptor.displayQuery.trim() || trimmed;
        const visibleMode = appliedDescriptor.mode === "ai" || originalSearchInput.mode === "ai"
          ? "ai"
          : "structured";
        const visibleInterpretationQuery = preservingAppliedAi
          ? previousInterpretation?.query
            ?? searchState.applied?.descriptor.effectiveQuery
            ?? page.interpretedQuery
            ?? appliedDescriptor.effectiveQuery
          : originalSearchInput.mode === "ai"
            ? page.interpretedQuery ?? searchInput.query
            : searchInput.query;
        const visibleExplanation = preservingAppliedAi
          ? previousInterpretation?.explanation
            ?? searchState.applied?.explanation
            ?? page.explanation
            ?? null
          : page.explanation ?? null;
        const visibleQueryExplanation = preservingAppliedAi && previousInterpretation
          ? {
              version: 1,
              chips: previousInterpretation.chips,
              diagnostics: previousInterpretation.diagnostics,
            }
          : page.queryExplanation;
        const visibleWarnings = preservingAppliedAi
          ? previousInterpretation?.warnings
            ?? searchState.applied?.warnings
            ?? page.warnings
            ?? []
          : page.warnings ?? [];
        historyInputQueryRef.current = visibleDisplayQuery;
        setHistoryInputQuery(visibleDisplayQuery);
        setHistoryQuery(visibleInterpretationQuery);
        const showInterpretation = Boolean(visibleDisplayQuery) && (
          visibleMode === "ai" ||
          (visibleQueryExplanation?.chips.length ?? 0) > 0 ||
          (visibleQueryExplanation?.diagnostics.length ?? 0) > 0 ||
          visibleWarnings.length > 0
        );
        setSearchInterpretation(
          showInterpretation
            ? {
                mode: visibleMode,
                query: visibleInterpretationQuery,
                explanation: visibleExplanation,
                chips: visibleQueryExplanation?.chips ?? [],
                diagnostics: visibleQueryExplanation?.diagnostics ?? [],
                warnings: visibleWarnings,
              }
            : null,
        );
        setHistoryPending(false);
        setAiPlanning(false);
        setNewClipsAvailable(false);
      }
      setHistoryError(null);
      lastSearchFailureRef.current = null;
      appliedDescriptorRef.current = committedDescriptor;
      if (foreground) {
        appliedSnapshotGenerationRef.current = snapshotGeneration;
        if (clearSearchPendingRef.current && trimmed === "") {
          updateClearSearchPending(false);
        }
        const pendingFilterLock = pendingFilterLockRef.current;
        if (
          pendingFilterLock
          && pendingFilterLock.query === trimmed
          && pendingFilterLock.intentGeneration === intentGeneration
          && committedDescriptor.displayQuery.trim() === trimmed
        ) {
          pendingFilterLockRef.current = null;
          filterLockedRef.current = true;
          setFilterLocked(true);
          writeLockedFilterQuery(committedDescriptor.displayQuery.trim());
        }
      }
      dispatchSearch({
        type: "applySucceeded",
        generation: snapshotGeneration,
        descriptor: committedDescriptor,
        page: page as AppliedSearchPage<HistoryItem, HistoryPageCursor>,
        source,
        intentGeneration,
        allowStaleInitial,
      });
      const canResetSelection = resetScroll && selectionInteractionSeq === selectionInteractionSeqRef.current;
      setSelectedIds((current) => {
        if (canResetSelection) {
          return current.size === 0 ? current : new Set();
        }
        const availableIds = new Set(page.items.map((item) => item.id));
        const nextSelectedIds = new Set(
          Array.from(current).filter((itemId) => availableIds.has(itemId)),
        );
        return nextSelectedIds.size === current.size ? current : nextSelectedIds;
      });
      setSelectedItemId((currentItemId) => {
        if (page.items.length === 0) {
          selectionAnchorItemIdRef.current = null;
          return null;
        }
        if (!canResetSelection && currentItemId !== null && page.items.some((item) => item.id === currentItemId)) {
          return currentItemId;
        }
        const nextItemId = page.items[0].id;
        selectionAnchorItemIdRef.current = nextItemId;
        return nextItemId;
      });

      if (canResetSelection) {
        historyScrollRef.current?.scrollTo({ top: 0 });
      }
      void refreshMarkedCount().catch(() => undefined);
      return true;
    },
    [
      aiComposerMode,
      historyInputQuery,
      historyQuery,
      query,
      openedSavedView,
      refreshMarkedCount,
      searchInterpretation,
      searchState.applied,
      rowVirtualizer,
      updateDeferredAppliedRefresh,
      updateClearSearchPending,
    ],
  );
  const reloadFolders = useCallback(async () => {
    const [nextFolders, nextRootCount] = await Promise.all([
      invoke<FolderSummary[]>("list_folders"),
      invoke<number>("root_item_count"),
    ]);
    setFolders((current) => sameCatalogRows(current, nextFolders) ? current : nextFolders);
    setRootItemCount(nextRootCount);
  }, []);
  useEffect(() => {
    if (!isTauriRuntime()) return;
    void reloadFolders().catch((error) => setActionError(String(error)));
    void invoke<{ folderId: number | null; armed: boolean }>("get_capture_folder_destination_state")
      .then((state) => {
        setCaptureDestination(state.folderId);
        setCaptureDestinationArmed(state.armed);
      })
      .catch((error) => setActionError(String(error)));
  }, [reloadFolders]);
  const changeFolderScope = useCallback((next: FolderScope) => {
    if (folderScopeQuery(next) === folderScopeQuery(folderScopeRef.current)) return;
    folderScopeRef.current = next;
    setFolderScope(next);
    setFolderSwitcherOpen(false);
    void invoke<number | null>("set_capture_folder_destination", { folderId: null, armed: false })
      .then(() => {
        setCaptureDestination(null);
        setCaptureDestinationArmed(false);
      })
      .catch((error) => setActionError(String(error)));
    const draft = aiComposerMode ? "" : queryRef.current;
    // Navigation changes scope, not the filter or its Enter/Realtime policy.
    const appliedQuery = aiComposerMode ? "" : historyInputQueryRef.current;
    queryRef.current = draft;
    setQuery(draft);
    setAiComposerMode(false);
    setSearchInterpretation(null);
    supersedeSearchIntent(draft, "applying");
    historyLoadMoreSeqRef.current += 1;
    setHistoryNextCursor(null);
    historyPaginationBlockedRef.current = null;
    setHistoryPaginationBlocked(null);
    historyRef.current = [];
    setHistory([]);
    setHistoryPending(true);
    setSelectedIds(new Set());
    selectedIdsRef.current = new Set();
    selectedItemIdRef.current = null;
    setSelectedItemId(null);
    selectionInteractionSeqRef.current += 1;
    void closeFind({ restoreFocus: false });
    void refreshHistory({ resetScroll: true, queryOverride: appliedQuery, allowAi: false });
  }, [aiComposerMode, closeFind, refreshHistory, supersedeSearchIntent]);
  const setFolderDestination = useCallback(async (folderId: number | null, armed = true) => {
    setCaptureDestination(await invoke<number | null>("set_capture_folder_destination", { folderId, armed }));
    setCaptureDestinationArmed(armed);
  }, []);
  const openPaletteNavigation = useCallback((entry: Extract<CommandPaletteEntry, { kind: "navigation" }>) => {
    if (entry.id === "assistant.open") {
      setCommandPalette(null);
      void openAssistantForItems();
      return;
    }
    const nextQuery = entry.query;
    setCommandPalette(null);
    setAiComposerMode(false);
    setOpenedSavedView(entry.savedView ? {
      id: entry.savedView.id,
      title: entry.savedView.title,
      query: entry.savedView.query,
    } : null);
    queryRef.current = nextQuery;
    setQuery(nextQuery);
    setSearchInterpretation(null);
    setSelectedIds(new Set());
    selectedIdsRef.current = new Set();
    selectedItemIdRef.current = null;
    selectionInteractionSeqRef.current += 1;
    setSelectionMenuOpen(false);
    setSelectedItemId(null);
    selectionAnchorItemIdRef.current = null;
    void refreshHistory({
      resetScroll: true,
      queryOverride: nextQuery,
      allowAi: false,
      applyDefaultScope: !entry.savedView,
    }).then(focusSearch);
  }, [focusSearch, openAssistantForItems, refreshHistory]);

  useEffect(() => {
    if (
      !settingsHydratedRef.current
      || filterLockedRef.current
      || activeScenarioSessionRef.current
    ) {
      return;
    }
    const defaultScope = defaultSearchScopePrefix(settings.picker);
    const previousScope = lastHydratedDefaultScopeRef.current
      ?? defaultSearchScopePrefix(DEFAULT_SETTINGS.picker);
    lastHydratedDefaultScopeRef.current = defaultScope;
    if (previousScope === defaultScope) {
      return;
    }
    if (queryRef.current.trim() !== (searchState.applied?.descriptor.displayQuery ?? "").trim()) {
      return;
    }
    void refreshHistory({
      resetScroll: false,
      showPending: false,
      queryOverride: queryRef.current,
      allowAi: false,
      applyDefaultScope: !openedSavedView,
    });
  }, [
    openedSavedView,
    refreshHistory,
    settings.picker.defaultExcludedSearchScopes,
    settings.picker.defaultSearchScopes,
  ]);

  const refreshAppliedHistory = useCallback(
    async (options: {
      resetScroll?: boolean;
      respectManualScroll?: boolean;
      showPending?: boolean;
    } = {}) => {
      const draft = queryRef.current.trim();
      const applied = historyInputQueryRef.current;
      const pickerSearch = pickerSearchSettingsRef.current;
      const appliedDescriptor = appliedDescriptorRef.current;
      const structuredHold = shouldHoldStructuredSearchDraft(
        classifyStructuredSearchDraft(draft),
        {
          draftChanged: draft !== applied,
          searchTriggerMode: pickerSearch.searchTriggerMode,
          deferStructuredSearchUntilEnter: pickerSearch.deferStructuredSearchUntilEnter,
        },
      );
      if (foregroundSearchInFlightRef.current) {
        await refreshHistory({
          ...options,
          queryOverride: appliedDescriptor?.effectiveQuery ?? applied,
          allowAi: false,
          source: "background",
          descriptorOverride: appliedDescriptor,
        });
        return;
      }
      if (
        !isAppliedSearchDescriptor(appliedDescriptor)
        && appliedSnapshotGenerationRef.current === 0
        && !lastSearchFailureRef.current
      ) {
        updateDeferredAppliedRefresh({
          query: draft,
          intentGeneration: searchIntentGenerationRef.current,
          appliedGeneration: appliedSnapshotGenerationRef.current,
          reason: "foreground",
        });
        return;
      }
      if (
        pickerSearch.searchTriggerMode === "realtime" &&
        draft !== applied &&
        !structuredHold
      ) {
        updateDeferredAppliedRefresh({
          query: draft,
          intentGeneration: searchIntentGenerationRef.current,
          appliedGeneration: appliedSnapshotGenerationRef.current,
          reason: "draft",
        });
        return;
      }
      updateDeferredAppliedRefresh(null);
      await refreshHistory({
        ...options,
        queryOverride: appliedDescriptor?.effectiveQuery ?? applied,
        allowAi: false,
        source: "background",
        descriptorOverride: appliedDescriptor,
      });
    },
    [refreshHistory, updateDeferredAppliedRefresh],
  );
  const pickerEventHandlersRef = useRef({
    focusSearch,
    refreshHistory,
    refreshAppliedHistory,
    resetPickerSession,
    markPickerHidden,
  });

  useEffect(() => {
    pickerEventHandlersRef.current = {
      focusSearch,
      refreshHistory,
      refreshAppliedHistory,
      resetPickerSession,
      markPickerHidden,
    };
  }, [focusSearch, markPickerHidden, refreshAppliedHistory, refreshHistory, resetPickerSession]);


  useEffect(() => {
    const deferredRefresh = deferredAppliedRefresh;
    if (!deferredRefresh || deferredAppliedRefreshRef.current !== deferredRefresh) {
      return;
    }
    if (foregroundSearchInFlight || historyPending) {
      return;
    }
    if (
      deferredRefresh.intentGeneration !== searchIntentGenerationRef.current
      || deferredRefresh.query !== queryRef.current.trim()
      || (
        deferredRefresh.appliedGeneration !== appliedSnapshotGenerationRef.current
        && deferredRefresh.reason !== "foreground"
      )
    ) {
      updateDeferredAppliedRefresh(null);
      return;
    }
    const appliedDescriptor = appliedDescriptorRef.current;
    if (!isAppliedSearchDescriptor(appliedDescriptor)) {
      return;
    }
    if (deferredRefresh.reason === "draft") {
      updateDeferredAppliedRefresh(null);
      return;
    }
    updateDeferredAppliedRefresh(null);
    void refreshHistory({
      showPending: false,
      allowAi: false,
      source: "background",
      queryOverride: appliedDescriptor?.effectiveQuery ?? historyInputQueryRef.current,
      descriptorOverride: appliedDescriptor,
    });
  }, [deferredAppliedRefresh, foregroundSearchInFlight, historyPending, refreshHistory, updateDeferredAppliedRefresh]);

  useEffect(() => {
    if (!isTauriRuntime()) {
      return undefined;
    }

    let active = true;
    let unlisten: (() => void) | null = null;
    let unlistenScenario: (() => void) | null = null;

    void stopCaptureTagContext().catch(() => undefined);
    void getActiveScenarioSession()
      .then((scenarioSession) => {
        if (!active || !scenarioSession) {
          return;
        }
        activeScenarioSessionRef.current = scenarioSession;
        setActiveScenarioSession(scenarioSession);
        const nextQuery = scenarioSession.query;
        queryRef.current = nextQuery;
        void pickerEventHandlersRef.current.refreshHistory({
          resetScroll: true,
          queryOverride: nextQuery,
          allowAi: false,
          applyDefaultScope: false,
        });
      })
      .catch(() => undefined);

    void listen<PickerFilterEvent>(PICKER_FILTER_EVENT, (event) => {
      if (!active) {
        return;
      }
      const nextQuery = event.payload.query.trim();
      const nextView = event.payload.view;
      setOpenedSavedView(nextView ? {
        id: nextView.id,
        title: nextView.title,
        query: nextQuery,
      } : null);
      setAiComposerMode(false);
      queryRef.current = nextQuery;
      setQuery(nextQuery);
      setSearchInterpretation(null);
      setSelectedIds(new Set());
      selectedIdsRef.current = new Set();
      selectedItemIdRef.current = null;
      selectionInteractionSeqRef.current += 1;
      setSelectionMenuOpen(false);
      setSelectedItemId(null);
      selectionAnchorItemIdRef.current = null;
      const acknowledge = (error: string | null) => event.payload.requestId
        ? invoke<void>("picker_filter_ack", {
            request: { requestId: event.payload.requestId, query: nextQuery, error },
          }).catch(() => undefined)
        : Promise.resolve();
      void pickerEventHandlersRef.current.refreshHistory({
        resetScroll: true,
        queryOverride: nextQuery,
        allowAi: false,
        applyDefaultScope: !nextView,
        forceStructured: true,
      }).then(async (applied) => {
        if (!active || queryRef.current !== nextQuery) {
          await acknowledge("picker filter was superseded by newer interaction");
        } else if (applied !== true) {
          await acknowledge("picker filter query was invalid or could not be applied");
        } else {
          await acknowledge(null);
          pickerEventHandlersRef.current.focusSearch();
        }
      }).catch((error) => {
        void acknowledge(String(error));
      });
    }).then((nextUnlisten) => {
      if (active) unlisten = nextUnlisten;
      else nextUnlisten();
    });

    void listen<ActiveScenarioSession | null>(SCENARIO_SESSION_CHANGED_EVENT, (event) => {
      if (!active) {
        return;
      }
      activeScenarioSessionRef.current = event.payload;
      setActiveScenarioSession(event.payload);
    }).then((nextUnlisten) => {
      if (active) unlistenScenario = nextUnlisten;
      else nextUnlisten();
    });

    return () => {
      active = false;
      unlisten?.();
      unlistenScenario?.();
    };
  }, []);

  const loadNextHistoryPage = useCallback(async () => {
    const paginationBlock = historyPaginationBlockedRef.current;
    if (
      !historyNextCursor
      || historyLoadingMore
      || (
        paginationBlock !== null
        && paginationBlock.descriptorFingerprint === appliedDescriptorRef.current?.fingerprint
        && sameHistoryPageCursor(paginationBlock.cursor, historyNextCursor)
      )
    ) {
      return;
    }

    const appliedDescriptor = appliedDescriptorRef.current;
    if (!isAppliedSearchDescriptor(appliedDescriptor)) {
      setHistoryError("Cannot paginate without a valid applied search descriptor.");
      return;
    }
    const appliedSnapshot = searchState.applied;
    if (
      !appliedSnapshot
      || appliedSnapshot.generation !== appliedSnapshotGenerationRef.current
      || searchState.generation !== appliedSnapshot.generation
      || appliedSnapshot.descriptor.fingerprint !== appliedDescriptor.fingerprint
    ) {
      setHistoryError("Cannot paginate while the applied search snapshot is settling.");
      return;
    }
    const descriptorRequest = appliedSearchRequestFields(appliedDescriptor);
    const appliedQuery = appliedDescriptor.effectiveQuery;
    const appliedFingerprint = appliedDescriptor.fingerprint;
    const cursor = historyNextCursor;
    const firstPageGeneration = appliedSnapshot.generation;
    const loadSeq = ++historyLoadMoreSeqRef.current;
    setHistoryLoadingMore(true);

    try {
      const page = await pickerHistoryReader.search({
        query: descriptorRequest.query,
        displayQuery: descriptorRequest.displayQuery,
        cursor,
        limit: HISTORY_PAGE_LIMIT,
        mode: descriptorRequest.mode,
        includeContent: false,
        includeCounts: false,
        plan: descriptorRequest.plan,
        appliedDescriptor: descriptorRequest.appliedDescriptor,
      });

      if (
        loadSeq !== historyLoadMoreSeqRef.current ||
        firstPageGeneration !== searchState.applied?.generation ||
        appliedFingerprint !== (appliedDescriptorRef.current?.fingerprint ?? null)
      ) {
        return;
      }

      const pageDescriptor = isAppliedSearchDescriptor(page.appliedDescriptor)
        ? page.appliedDescriptor
        : null;
      if (!pageDescriptor || pageDescriptor.fingerprint !== appliedFingerprint) {
        throw new Error("Pagination response did not include the current applied descriptor.");
      }

      dispatchSearch({
        type: "pageAppended",
        generation: firstPageGeneration,
        descriptor: appliedDescriptor,
        page: page as AppliedSearchPage<HistoryItem, HistoryPageCursor>,
      });

      setHistory((current) => {
        const existingIds = new Set(current.map((item) => item.id));
        return [
          ...current,
          ...page.items.filter((item) => !existingIds.has(item.id)),
        ];
      });
      setHistoryNextCursor(page.nextCursor);
      if (typeof page.totalCount === "number") {
        setHistoryTotalCount(page.totalCount);
      }
      if (typeof page.filteredCount === "number") {
        setHistoryFilteredCount(page.filteredCount);
      }
      setHistoryQuery(appliedQuery);
      setHistoryError(null);
    } catch (error) {
      if (loadSeq === historyLoadMoreSeqRef.current && !isPickerReadSuperseded(error)) {
        const paginationBlock = {
          descriptorFingerprint: appliedFingerprint,
          cursor,
          error: String(error),
        } satisfies HistoryPaginationBlock;
        historyPaginationBlockedRef.current = paginationBlock;
        setHistoryPaginationBlocked(paginationBlock);
        setHistoryError(String(error));
        dispatchSearch({
          type: "pageFailed",
          generation: firstPageGeneration,
          error: String(error),
        });
      }
    } finally {
      if (loadSeq === historyLoadMoreSeqRef.current) {
        setHistoryLoadingMore(false);
        setHistoryPending(false);
      }
    }
  }, [historyLoadingMore, historyNextCursor, historyQuery, searchState]);

  const loadNextHistoryPageRef = useRef<(() => Promise<void>) | null>(null);
  useEffect(() => {
    loadNextHistoryPageRef.current = loadNextHistoryPage;
  }, [loadNextHistoryPage]);

  const historyMatchesQuery = historyInputQuery === query.trim() && !historyPending;
  const aiDraftActive = historySearchInput(query.trim(), aiComposerMode).mode === "ai" && !historyMatchesQuery;
  const visibleSearchInterpretation = historyMatchesQuery ? searchInterpretation : null;
  const hasActivePickerContext = Boolean(activeScenarioSession || openedSavedView);

  const setCurrentItem = useCallback((index: number) => {
    selectionInteractionSeqRef.current += 1;
    const itemId = history[index]?.id ?? null;
    if (
      settings.appearance.itemDetails === "selectedOnly"
      && itemId !== null
      && itemId !== selectedItemIdRef.current
    ) {
      pendingDetailsAnchorRef.current = captureRowAnchor(itemId, index);
    }
    pendingSelectionRevealItemIdRef.current =
      itemId !== null && !historyRowIsFullyVisible(itemId) ? itemId : null;
    selectedItemIdRef.current = itemId;
    setSelectedItemId(itemId);
    selectionAnchorItemIdRef.current = itemId;
  }, [captureRowAnchor, history, historyRowIsFullyVisible, settings.appearance.itemDetails]);

  const focusLoadedPickerItem = useCallback((index: number) => {
    // Native refresh can update the ref before React commits the new row callbacks.
    const item = history[index];
    if (!item || item.id !== historyRef.current[index]?.id) return false;
    const emptySelection = new Set<number>();
    selectedIdsRef.current = emptySelection;
    setSelectedIds(emptySelection);
    pendingHistoryActivationItemIdRef.current = null;
    lastActivatedItemIdRef.current = historyRef.current[index]?.id ?? null;
    setCurrentItem(index);
    rowVirtualizer.scrollToIndex(index, { align: "auto" });
    return true;
  }, [history, rowVirtualizer, setCurrentItem]);
  const focusLoadedPickerItemRef = useRef(focusLoadedPickerItem);
  useEffect(() => {
    focusLoadedPickerItemRef.current = focusLoadedPickerItem;
  }, [focusLoadedPickerItem]);

  const setRangeSelection = useCallback((toIndex: number) => {
    selectionInteractionSeqRef.current += 1;
    if (history.length === 0) {
      const emptySelection = new Set<number>();
      selectedIdsRef.current = emptySelection;
      selectedItemIdRef.current = null;
      setSelectedIds(emptySelection);
      setSelectedItemId(null);
      selectionAnchorItemIdRef.current = null;
      return;
    }

    const nextIndex = clamp(toIndex, 0, history.length - 1);
    const anchorIndex = selectionAnchorItemIdRef.current === null
      ? selectedIndex
      : history.findIndex((item) => item.id === selectionAnchorItemIdRef.current);
    const fromIndex = anchorIndex >= 0 ? anchorIndex : nextIndex;
    const start = Math.min(fromIndex, nextIndex);
    const end = Math.max(fromIndex, nextIndex);
    const nextSelection = new Set(history.slice(start, end + 1).map((item) => item.id));
    if (
      settings.appearance.itemDetails === "selectedOnly"
      && history[nextIndex].id !== selectedItemIdRef.current
    ) {
      pendingDetailsAnchorRef.current = captureRowAnchor(history[nextIndex].id, nextIndex);
    }
    pendingSelectionRevealItemIdRef.current =
      historyRowIsFullyVisible(history[nextIndex].id) ? null : history[nextIndex].id;
    selectedItemIdRef.current = history[nextIndex].id;
    selectedIdsRef.current = nextSelection;
    setSelectedItemId(history[nextIndex].id);
    setSelectedIds(nextSelection);
  }, [captureRowAnchor, history, historyRowIsFullyVisible, selectedIndex, settings.appearance.itemDetails]);

  const setVisibleSelection = useCallback((selected: boolean) => {
    selectionInteractionSeqRef.current += 1;
    const nextSelection = selected ? new Set(history.map((item) => item.id)) : new Set<number>();
    selectedIdsRef.current = nextSelection;
    setSelectedIds(nextSelection);
    if (selected && selectedItemIdRef.current === null && history[0]) {
      selectedItemIdRef.current = history[0].id;
      setSelectedItemId(history[0].id);
      selectionAnchorItemIdRef.current = history[0].id;
    }
    focusSearch();
  }, [focusSearch, history]);

  const moveSelection = useCallback(
    (delta: number, extend: boolean) => {
      if (history.length === 0) {
        setCurrentItem(-1);
        return;
      }

      const currentIndex = selectedIndex >= 0 ? selectedIndex : delta < 0 ? history.length : -1;
      const nextIndex = clamp(currentIndex + delta, 0, history.length - 1);
      if (extend) {
        if (selectionAnchorItemIdRef.current === null && selectedItem) {
          selectionAnchorItemIdRef.current = selectedItem.id;
        }
        setRangeSelection(nextIndex);
      } else {
        setCurrentItem(nextIndex);
      }
      rowVirtualizer.scrollToIndex(nextIndex, { align: "auto" });
    },
    [history.length, rowVirtualizer, selectedIndex, selectedItem, setCurrentItem, setRangeSelection],
  );

  const clearExplicitSelection = useCallback((restoreFocus = false) => {
    selectionInteractionSeqRef.current += 1;
    const emptySelection = new Set<number>();
    selectedIdsRef.current = emptySelection;
    setSelectedIds(emptySelection);
    setSelectionMenuOpen(false);
    selectionAnchorItemIdRef.current = selectedItemIdRef.current;
    if (restoreFocus) {
      focusSearch();
    }
  }, [focusSearch]);

  const activateItem = useCallback(
    async (
      item: HistoryItem | null,
      activation: ActivationOptions = COPY_AND_HIDE_ACTIVATION,
    ) => {
      if (!item) {
        return;
      }

      try {
        setActionError(null);
        setOpenItemMenu(null);
        const effectiveActivation = pickerPinned || !settings.picker.hideOnFocusLost
          ? {
              ...activation,
              hidePicker: false,
            }
          : activation;
        await activateHostItem({
          itemId: item.id,
          ...effectiveActivation,
        });
        lastActivatedItemIdRef.current = item.id;
        if (effectiveActivation.hidePicker) {
          markPickerHidden();
          resetPickerSession();
        }
      } catch (error) {
        setActionError(String(error));
        focusSearch();
      }
    },
    [focusSearch, markPickerHidden, pickerPinned, resetPickerSession, settings.picker.hideOnFocusLost],
  );

  const runActionDefinition = useCallback(
    async (
      action: ActionDefinition,
      items: HistoryItem[],
      trigger: ActionTrigger,
      shortcut: string | null = null,
    ) => {
      const contextItems = itemsForActionContext(action, items, items.length === 1 ? items[0] : selectedItem);
      const selectedContextItems =
        action.input.selection === "active" && action.input.source !== "none" ? items : contextItems;
      if (!actionRunnableForTrigger(action, trigger, contextItems)) {
        return;
      }

      const extractedItemId = action.id === BUILTIN_ACTIONS.extractImageText ? contextItems[0]?.id : undefined;
      const stillOnExtractedItem = () => extractedItemId === undefined || (
        selectedItemIdRef.current === extractedItemId && document.hasFocus()
      );
      try {
        setActionError(null);
        setOpenItemMenu(null);
        setCommandPalette(null);
        setActionPicker(null);
        const result = await runHostAction({
          actionId: action.id,
          context: actionContext(contextItems, trigger, shortcut, selectedContextItems),
        });

        const resultToasts = result.toasts ?? [];
        if (resultToasts.length > 0) {
          resultToasts.forEach((toast) => pushToast(toast));
        }
        const effectQuery = await applyActionEffects(result.effects);
        if (result.status === "failed") {
          throw new Error(result.message);
        } else {
          if (
            resultToasts.length === 0
            && action.id !== BUILTIN_ACTIONS.queueSelectedBottomToTop
          ) {
            pushToast({
              title: action.title,
              message: result.message,
              tone: "success",
              durationMs: DEFAULT_TOAST_DURATION_MS,
            });
          }
        }
        if (effectQuery !== null) {
          await refreshHistory({ showPending: false, queryOverride: effectQuery });
        } else {
          await refreshAppliedHistory({ showPending: false });
        }
        if (stillOnExtractedItem()) {
          focusSearch();
          if (extractedItemId !== undefined) {
            void openItemPreview(extractedItemId, true).catch(() => undefined);
          }
        }
      } catch (error) {
        const message = String(error);
        setActionError(message);
        pushToast({
          title: `${action.title} failed`,
          message,
          tone: "danger",
          durationMs: STICKY_TOAST_DURATION_MS,
        });
        if (stillOnExtractedItem()) focusSearch();
      }
    },
    [
      actionContext,
      applyActionEffects,
      focusSearch,
      pushToast,
      refreshAppliedHistory,
      refreshHistory,
    ],
  );

  const runLocalShortcutAction = useCallback(
    (keyboardEvent: KeyboardEvent) => {
      const shortcut = shortcutFromKeyboardEvent(keyboardEvent);
      if (!shortcut) {
        return false;
      }

      if (shortcut === normalizeShortcutString(settings.picker.imageOcrShortcut) && selectedItem?.content_kind === "image") {
        const ocr = actionDefinitions.find((candidate) => candidate.id === BUILTIN_ACTIONS.extractImageText);
        if (ocr && actionRunnableForTrigger(ocr, "localShortcut", [selectedItem])) {
          keyboardEvent.preventDefault();
          if (!keyboardEvent.repeat) void runActionDefinition(ocr, [selectedItem], "localShortcut", shortcut);
          return true;
        }
      }

      const action = actionDefinitions.find((candidate) => {
        if (candidate.source !== "script") {
          return false;
        }
        const candidateShortcut = normalizeShortcutString(candidate.shortcut ?? "");
        if (candidateShortcut !== shortcut) {
          return false;
        }
        return actionRunnableForTrigger(
          candidate,
          "localShortcut",
          itemsForActionContext(candidate, effectiveSelection, selectedItem),
        );
      });
      if (!action) {
        return false;
      }

      keyboardEvent.preventDefault();
      void runActionDefinition(action, effectiveSelection, "localShortcut", shortcut);
      return true;
    },
    [actionDefinitions, effectiveSelection, runActionDefinition, selectedItem, settings.picker.imageOcrShortcut],
  );

  const runBuiltinAction = useCallback(
    async (actionId: string, items: HistoryItem[]) => {
      const definition = actionById.get(actionId);
      if (!definition) {
        return;
      }
      await runActionDefinition(definition, items, "itemMenu");
    },
    [actionById, runActionDefinition],
  );

  const ensureFullHistoryItem = useCallback(async (item: HistoryItem) => {
    if (item.includes_content) {
      return item;
    }
    const evidenceFingerprint = appliedDescriptorRef.current?.fingerprint ?? null;
    const evidenceGeneration = appliedSnapshotGenerationRef.current;
    const fullItem = await getHistoryItem(item.id);
    const unchangedAppliedSearch = evidenceFingerprint === (appliedDescriptorRef.current?.fingerprint ?? null)
      && evidenceGeneration === appliedSnapshotGenerationRef.current;
    const hasNoFreshEvidence = !fullItem.search_matches || fullItem.search_matches.length === 0;
    const mergedItem = hasNoFreshEvidence
      && unchangedAppliedSearch
      && fullItem.normalized_hash === item.normalized_hash
      ? { ...fullItem, search_matches: item.search_matches }
      : fullItem;
    setHistory((current) =>
      current.map((currentItem) => (currentItem.id === mergedItem.id ? mergedItem : currentItem)),
    );
    return mergedItem;
  }, []);
  const mutateRowLayout = useCallback((itemId: number, mutate: () => void) => {
    const scrollElement = historyScrollRef.current;
    const scrollTop = scrollElement?.scrollTop ?? 0;
    mutate();
    window.requestAnimationFrame(() => {
      const row = document.getElementById(`history-item-${itemId}`);
      if (row instanceof HTMLElement) {
        rowVirtualizer.measureElement(row);
      }
      if (scrollElement) {
        scrollElement.scrollTop = scrollTop;
      }
    });
  }, [rowVirtualizer]);

  const toggleTextPreview = useCallback(async (item: HistoryItem) => {
    const itemId = item.id;
    const expanding = !expandedItemIds.has(itemId);
    if (expanding && !item.includes_content) {
      if (fullContentFetchIdsRef.current.has(itemId)) {
        return;
      }
      fullContentFetchIdsRef.current.add(itemId);
      try {
        await ensureFullHistoryItem(item);
      } catch (error) {
        setActionError(String(error));
        return;
      } finally {
        fullContentFetchIdsRef.current.delete(itemId);
      }
    }

    mutateRowLayout(itemId, () => {
      setExpandedItemIds((current) => {
        const next = new Set(current);
        if (next.has(itemId)) {
          next.delete(itemId);
        } else {
          next.add(itemId);
        }
        return next;
      });
    });
  }, [ensureFullHistoryItem, expandedItemIds, mutateRowLayout]);

  const cancelInlineEdit = useCallback(() => {
    if (!inlineEditDraft) {
      return;
    }
    const itemId = inlineEditDraft.id;
    mutateRowLayout(itemId, () => {
      setInlineEditDraft(null);
      setEditError(null);
    });
    focusSearch();
  }, [focusSearch, inlineEditDraft, mutateRowLayout]);

  const beginInlineEdit = useCallback(async (item: HistoryItem) => {
    try {
      setEditError(null);
      setOpenItemMenu(null);
      const fullItem = await ensureFullHistoryItem(item);
      selectionInteractionSeqRef.current += 1;
      selectedItemIdRef.current = item.id;
      setSelectedItemId(item.id);
      selectedIdsRef.current = new Set();
      setSelectedIds(new Set());
      selectionAnchorItemIdRef.current = item.id;
      mutateRowLayout(item.id, () => {
        setExpandedItemIds((current) => {
          const next = new Set(current);
          next.delete(item.id);
          return next;
        });
        setInlineEditDraft({
          id: fullItem.id,
          text: fullItem.text,
          mimePrimary: fullItem.mime_primary ?? "",
        });
      });
      window.setTimeout(() => inlineEditTextRef.current?.focus(), 0);
    } catch (error) {
      setEditError(String(error));
      focusSearch();
    }
  }, [ensureFullHistoryItem, focusSearch, mutateRowLayout]);

  const saveInlineEdit = useCallback(async () => {
    if (!inlineEditDraft || inlineEditSaving) {
      return;
    }
    const draft = inlineEditDraft;

    try {
      setInlineEditSaving(true);
      setEditError(null);
      await invoke("update_history_item_text", { id: draft.id, text: draft.text });
      mutateRowLayout(draft.id, () => setInlineEditDraft(null));
      await refreshAppliedHistory();
      rebaseFind();
      selectedItemIdRef.current = draft.id;
      setSelectedItemId(draft.id);
      focusSearch();
    } catch (error) {
      setEditError(String(error));
      window.setTimeout(() => inlineEditTextRef.current?.focus(), 0);
    } finally {
      setInlineEditSaving(false);
    }
  }, [focusSearch, inlineEditDraft, inlineEditSaving, mutateRowLayout, rebaseFind, refreshAppliedHistory]);

  const beginEdit = useCallback(
    async (item: HistoryItem) => {
      try {
        setEditError(null);
        setInlineEditDraft(null);
        setOpenItemMenu(null);
        const [fullItem, metadataSnapshot] = await Promise.all([
          ensureFullHistoryItem(item),
          getMetadataSelectionSnapshot([item.id]),
        ]);
        setEditDraft({
          id: fullItem.id,
          text: fullItem.text,
          originalText: fullItem.text,
          normalizedHash: fullItem.normalized_hash,
          mimePrimary: fullItem.mime_primary ?? "",
          metadataPayload: {
            snapshot: metadataSnapshot,
            focusTarget: "overview",
          },
        });
      } catch (error) {
        setEditError(String(error));
        focusSearch();
      }
    },
    [ensureFullHistoryItem, focusSearch],
  );

  const openMetadataForItems = useCallback(async (
    items: Pick<HistoryItem, "id">[],
    focusTarget: MetadataFocusTarget,
    catalogItemId: number | null = null,
  ) => {
    catalogItemIdRef.current = catalogItemId;
    if (items.length === 0) {
      pushToast({
        title: "No clip selected",
        message: "Select a clip before editing metadata.",
        tone: "warning",
      });
      return;
    }
    setOpenItemMenu(null);
    setEditError(null);
    try {
      await openMetadataWindow(items.map((item) => item.id), focusTarget);
      focusSearch();
    } catch (error) {
      if (catalogItemIdRef.current === catalogItemId) catalogItemIdRef.current = null;
      setEditError(String(error));
      pushToast({ title: "Metadata unavailable", message: String(error), tone: "danger" });
      focusSearch();
    }
  }, [focusSearch, pushToast]);

  const openActiveMetadata = useCallback(() => {
    const now = Date.now();
    if (now - metadataShortcutHandledAtRef.current < 250) return;
    metadataShortcutHandledAtRef.current = now;
    const pendingItemId = pendingHistoryActivationItemIdRef.current;
    const activeItemId = pendingItemId
      ?? selectedItemIdRef.current
      ?? lastActivatedItemIdRef.current
      ?? historyRef.current[0]?.id
      ?? null;
    if (activeItemId === null) return;
    if (pendingItemId !== null) {
      pendingHistoryActivationItemIdRef.current = null;
      lastActivatedItemIdRef.current = pendingItemId;
    }
    void openMetadataForItems([{ id: activeItemId }], "overview");
  }, [openMetadataForItems]);

  const openExternalEditor = useCallback(async (itemId: number | null) => {
    if (itemId === null) {
      pushToast({
        title: "External editor",
        message: "Clipboard history is empty.",
        tone: "warning",
      });
      return;
    }
    try {
      setActionError(null);
      const launch = await invoke<{ editorName: string }>("edit_history_item_external", { itemId });
      pushToast({
        title: "External editor",
        message: `Opened in ${launch.editorName}. Save and close the file to import changes.`,
        tone: "info",
      });
    } catch (error) {
      setActionError(String(error));
      pushToast({
        title: "External editor",
        message: String(error),
        tone: "warning",
      });
    }
  }, [pushToast]);

  const openActiveExternalEditor = useCallback(() => {
    const itemId = pendingHistoryActivationItemIdRef.current
      ?? selectedItemIdRef.current
      ?? lastActivatedItemIdRef.current
      ?? historyRef.current[0]?.id
      ?? null;
    void openExternalEditor(itemId);
  }, [openExternalEditor]);

  useEffect(() => {
    if (!isTauriRuntime()) {
      return undefined;
    }
    let active = true;
    let unlisten: (() => void) | null = null;
    void listen(METADATA_EDIT_ACTIVE_EVENT, () => {
      if (active) openActiveMetadata();
    }).then((nextUnlisten) => {
      if (active) unlisten = nextUnlisten;
      else nextUnlisten();
    });
    return () => {
      active = false;
      unlisten?.();
    };
  }, [openActiveMetadata]);

  useEffect(() => {
    if (!isTauriRuntime()) return undefined;
    let active = true;
    const saved = listen<{ itemIds: number[] }>(METADATA_SELECTION_SAVED_EVENT, (event) => {
      const catalogItemId = catalogItemIdRef.current;
      if (!active || catalogItemId === null || !event.payload.itemIds.includes(catalogItemId)) return;
      catalogItemIdRef.current = null;
      void setHistoryItemInbox(catalogItemId, false)
        .then(() => refreshAppliedHistory())
        .catch((error) => setActionError(String(error)));
    });
    const cancelled = listen<{ itemIds: number[] }>(METADATA_SELECTION_CANCELLED_EVENT, (event) => {
      const catalogItemId = catalogItemIdRef.current;
      if (active && catalogItemId !== null && event.payload.itemIds.includes(catalogItemId)) {
        catalogItemIdRef.current = null;
      }
    });
    return () => {
      active = false;
      void saved.then((unlisten) => unlisten());
      void cancelled.then((unlisten) => unlisten());
    };
  }, [refreshAppliedHistory]);

  useEffect(() => {
    if (!isTauriRuntime()) {
      return undefined;
    }
    let active = true;
    let unlisten: (() => void) | null = null;
    void listen(EXTERNAL_EDITOR_EDIT_ACTIVE_EVENT, () => {
      if (active) void openActiveExternalEditor();
    }).then((nextUnlisten) => {
      if (active) unlisten = nextUnlisten;
      else nextUnlisten();
    });
    return () => {
      active = false;
      unlisten?.();
    };
  }, [openActiveExternalEditor]);

  const deleteItems = useCallback(
    async (items: HistoryItem[]) => {
      if (items.length === 0) {
        return;
      }

      try {
        setActionError(null);
        setOpenItemMenu(null);
        setMarkMenuOpen(false);
        setSelectionMenuOpen(false);
        for (const item of items) {
          await invoke("delete_history_item", { id: item.id });
        }
        clearExplicitSelection();
        await refreshAppliedHistory();
        await refreshMarkedCount();
        rebaseFind();
        focusSearch();
      } catch (error) {
        setActionError(String(error));
        focusSearch();
      }
    },
    [clearExplicitSelection, focusSearch, rebaseFind, refreshAppliedHistory, refreshMarkedCount],
  );

  const refreshAfterMarkedChange = useCallback(async () => {
    await refreshAppliedHistory({ respectManualScroll: true, showPending: false });
    await refreshMarkedCount();
    focusSearch();
  }, [focusSearch, refreshAppliedHistory, refreshMarkedCount]);

  const setItemsMarked = useCallback(
    async (items: HistoryItem[], marked: boolean) => {
      if (items.length === 0) {
        return;
      }

      try {
        setActionError(null);
        setPickerMenuOpen(false);
        setMarkMenuOpen(false);
        setSelectionMenuOpen(false);
        setPickerMenuView("actions");
        const ids = items.map((item) => item.id);
        const idSet = new Set(ids);
        await setHistoryItemsMarked({ ids, marked });
        setHistory((current) =>
          current.map((item) =>
            idSet.has(item.id)
              ? {
                  ...item,
                  is_marked: marked,
                  marked_at_unix_ms: marked ? Date.now() : null,
                }
              : item,
          ),
        );
        await refreshAfterMarkedChange();
      } catch (error) {
        setActionError(String(error));
        focusSearch();
      }
    },
    [focusSearch, refreshAfterMarkedChange],
  );

  const setCurrentQueryMarked = useCallback(
    async (marked: boolean) => {
      try {
        setActionError(null);
        setPickerMenuOpen(false);
        setMarkMenuOpen(false);
        setSelectionMenuOpen(false);
        setPickerMenuView("actions");
        if (!historyMatchesQuery) {
          setActionError("Apply the current search before changing marks for all matching clips.");
          focusSearch();
          return;
        }
        const markQuery = (appliedDescriptorRef.current?.effectiveQuery ?? historyQuery).trim();
        if (aiComposerMode && !markQuery) {
          setActionError("Changing marks for all matching clips needs an applied structured filter outside AI mode.");
          focusSearch();
          return;
        }
        const appliedDescriptor = appliedDescriptorRef.current;
        if (!isAppliedSearchDescriptor(appliedDescriptor)) {
          setActionError("Changing marks for all matching clips needs a valid applied search.");
          focusSearch();
          return;
        }
        await setHistoryQueryMarked(appliedQueryMutationFields(appliedDescriptor, marked));
        await refreshAfterMarkedChange();
      } catch (error) {
        setActionError(String(error));
        focusSearch();
      }
    },
    [aiComposerMode, focusSearch, historyMatchesQuery, historyQuery, refreshAfterMarkedChange],
  );


  const showMarkedFilter = useCallback((mode: "all" | "marked" | "unmarked") => {
    leaveOpenedSavedView();
    setPickerMenuOpen(false);
    setMarkMenuOpen(false);
    setSelectionMenuOpen(false);
    setPickerMenuView("actions");
    setSelectedItemId(null);
    selectedItemIdRef.current = null;
    setSelectedIds(new Set());
    selectedIdsRef.current = new Set();
    const baseQuery = aiComposerMode ? "" : removeMarkedQueryTerms(query);
    const nextQuery =
      mode === "all"
        ? baseQuery
        : appendMarkedQueryTerm(baseQuery, mode === "marked" ? "is:marked" : "-is:marked");
    queryRef.current = nextQuery;
    setQuery(nextQuery);
    void refreshHistory({ resetScroll: true, queryOverride: nextQuery, allowAi: false }).catch((error) => {
      setHistoryPending(false);
      setHistoryError(String(error));
    });
    focusSearch();
  }, [aiComposerMode, focusSearch, leaveOpenedSavedView, query, refreshHistory]);

  const selectForContextMenu = useCallback((item: HistoryItem, index: number) => {
    setSelectionMenuOpen(false);
    setPickerMenuOpen(false);
    setMarkMenuOpen(false);
    if (selectedIdsRef.current.has(item.id)) {
      selectionInteractionSeqRef.current += 1;
      selectedItemIdRef.current = item.id;
      setSelectedItemId(item.id);
      return;
    }

    // A context menu on an unchecked row explicitly switches to single-item context.
    const emptySelection = new Set<number>();
    selectionInteractionSeqRef.current += 1;
    selectedIdsRef.current = emptySelection;
    setSelectedIds(emptySelection);
    setCurrentItem(index);
  }, [setCurrentItem]);

  const showItemMenu = useCallback((item: HistoryItem, index: number, event: React.MouseEvent) => {
    selectForContextMenu(item, index);
    itemMenuReturnFocusRef.current = event.currentTarget as HTMLElement;
    setActionError(null);
    setOpenItemMenu(itemMenuAnchorFromEvent(item.id, event));
  }, [selectForContextMenu]);

  const toggleItemMenu = useCallback((item: HistoryItem, index: number, event: React.MouseEvent) => {
    selectForContextMenu(item, index);
    itemMenuReturnFocusRef.current = event.currentTarget as HTMLElement;
    setActionError(null);
    const nextAnchor = itemMenuAnchorFromEvent(item.id, event);
    setOpenItemMenu((current) => (current?.itemId === item.id ? null : nextAnchor));
  }, [selectForContextMenu]);

  const beginCreateItem = useCallback(() => {
    setEditError(null);
    setActionError(null);
    setOpenItemMenu(null);
    setCommandPalette(null);
    setEditDraft(null);
    catalogItemIdRef.current = null;
    setCreateItemDraft({
      text: "",
      title: null,
      notes: null,
      tags: [],
      metadataPayload: {
        ...CREATE_METADATA_PAYLOAD,
        snapshot: {
          ...CREATE_METADATA_PAYLOAD.snapshot,
          folder: {
            state: "same",
            folderId: captureDestinationArmed ? captureDestination : null,
            path: captureDestinationArmed && captureDestination !== null
              ? folders.find((folder) => folder.id === captureDestination)?.path ?? "/"
              : "/",
          },
        },
      },
    });
    window.setTimeout(() => editTextRef.current?.focus(), 0);
  }, [captureDestination, captureDestinationArmed, folders]);

  const renderBatchItemActions = useCallback(
    ({
      items,
      noun,
      surface,
      onClear,
    }: {
      items: HistoryItem[];
      noun: "selected" | "marked";
      surface: "header" | "context";
      onClear?: () => void;
    }) => {
      const hasItems = items.length > 0;
      const contextualActions = hasItems
        ? itemMenuRegistryActions(actionDefinitions, items, items.length === 1 ? items[0] : selectedItem)
        : [];
      const ActionButton = surface === "header" ? Menu.Item : UiUnstyledButton;

      return (
        <>
          {actionById.has(BUILTIN_ACTIONS.joinSelected) ? (
            <ActionButton
              type="button"
              role="menuitem"
              tabIndex={-1}
              className="item-menu-action batch-item-menu-action"
              disabled={!hasItems}
              onClick={() => {
                if (hasItems) {
                  void runBuiltinAction(BUILTIN_ACTIONS.joinSelected, items);
                }
              }}
            >
              <span className="batch-item-menu-content">
                <Command size={14} strokeWidth={2.2} aria-hidden="true" />
                <span>Join {noun}</span>
              </span>
            </ActionButton>
          ) : null}
          <ActionButton
            type="button"
            role="menuitem"
            tabIndex={-1}
            className="item-menu-action batch-item-menu-action"
            disabled={!hasItems}
            onClick={() => {
              if (hasItems) {
                void openMetadataForItems(items, "tags");
              }
            }}
          >
            <span className="batch-item-menu-content">
              <Tags size={14} strokeWidth={2.2} aria-hidden="true" />
              <span>Edit tags for {noun}</span>
              <ShortcutBadge shortcut={TAG_EDIT_SHORTCUT} />
            </span>
          </ActionButton>
          <ActionButton
            type="button"
            role="menuitem"
            tabIndex={-1}
            className="item-menu-action batch-item-menu-action"
            disabled={!hasItems}
            onClick={() => {
              if (hasItems) {
                void openAssistantForItems(items);
              }
            }}
          >
            <span className="batch-item-menu-content">
              <Sparkles size={14} strokeWidth={2.2} aria-hidden="true" />
              <span>Open assistant</span>
            </span>
          </ActionButton>
          {contextualActions.map((action) => (
            <ActionButton
              key={action.id}
              type="button"
              role="menuitem"
              tabIndex={-1}
              className="item-menu-action batch-item-menu-action"
              onClick={() => void runActionDefinition(action, items, "itemMenu")}
            >
              <span className="batch-item-menu-content">
                {action.source === "script"
                  ? <FileCode2 size={14} strokeWidth={2.2} aria-hidden="true" />
                  : <Command size={14} strokeWidth={2.2} aria-hidden="true" />}
                <span>{action.title}</span>
                <ShortcutBadge shortcut={normalizeShortcutString(action.shortcut)} />
              </span>
            </ActionButton>
          ))}
          {onClear ? (
            <ActionButton
              type="button"
              role="menuitem"
              tabIndex={-1}
              className="item-menu-action batch-item-menu-action"
              onClick={onClear}
            >
              <span className="batch-item-menu-content">
                <X size={14} strokeWidth={2.2} aria-hidden="true" />
                <span>Clear selection</span>
              </span>
            </ActionButton>
          ) : null}
        </>
      );
    },
    [
      actionById,
      actionDefinitions,
      openMetadataForItems,
      openAssistantForItems,
      runActionDefinition,
      runBuiltinAction,
      selectedItem,
    ],
  );

  const beginSelectedItemEdit = useCallback(
    (mode: "content" | "metadata") => {
      if (mode === "metadata") {
        void openMetadataForItems(effectiveSelection, "overview");
        return;
      }
      if (!selectedItem || hasMultiSelection) return;
      void beginEdit(selectedItem);
    },
    [beginEdit, effectiveSelection, hasMultiSelection, openMetadataForItems, selectedItem],
  );

  const saveEdit = useCallback(async (
    text: string,
    metadataIntent: MetadataSelectionIntent,
  ) => {
    if (!editDraft || editSaving) {
      return;
    }

    try {
      setEditSaving(true);
      setEditError(null);
      await invoke("apply_metadata_selection_intent", {
        intent: {
          ...metadataIntent,
          content: text === editDraft.originalText
            ? undefined
            : {
                value: text,
                expectedHash: editDraft.normalizedHash,
              },
        },
      });
      setEditDraft(null);
      await refreshAppliedHistory();
      rebaseFind();
      focusSearch();
    } catch (error) {
      setEditError(String(error));
    } finally {
      setEditSaving(false);
    }
  }, [editDraft, editSaving, focusSearch, rebaseFind, refreshAppliedHistory]);

  const catalogItem = useCallback((item: HistoryItem) => {
    void openMetadataForItems([item], "overview", item.id);
  }, [openMetadataForItems]);

  const addToInbox = useCallback(async (item: HistoryItem) => {
    try {
      setOpenItemMenu(null);
      await setHistoryItemInbox(item.id, true);
      await refreshAppliedHistory();
      focusSearch();
    } catch (error) {
      setActionError(String(error));
    }
  }, [focusSearch, refreshAppliedHistory]);

  const removeFromInbox = useCallback(async (item: HistoryItem) => {
    try {
      setOpenItemMenu(null);
      await setHistoryItemInbox(item.id, false);
      await refreshAppliedHistory();
      focusSearch();
    } catch (error) {
      setActionError(String(error));
    }
  }, [focusSearch, refreshAppliedHistory]);

  const updateCreateMetadata = useCallback((intent: MetadataSelectionIntent) => {
    setCreateItemDraft((draft) => {
      if (!draft) return draft;
      return {
        ...draft,
        title: intent.title.op === "set" ? intent.title.value : null,
        notes: intent.notes.op === "replaceAll" || intent.notes.op === "appendToEach"
          ? nullableTrim(intent.notes.value)
          : null,
        tags: intent.tags.filter((entry) => entry.op === "add").map((entry) => entry.key),
        folder: intent.folder,
      };
    });
  }, []);

  const saveCreateItem = useCallback(async () => {
    if (!createItemDraft || !createItemDraft.text.trim()) return;
    const request: CreateHistoryItemRequest = {
      text: createItemDraft.text,
      title: createItemDraft.title,
      notes: createItemDraft.notes,
      tags: createItemDraft.tags,
      folder: createItemDraft.folder,
      mimePrimary: "text/plain",
    };
    try {
      setEditError(null);
      const result = await createHistoryItem(request);
      setCreateItemDraft(null);
      setAiComposerMode(false);
      setSearchInterpretation(null);
      leaveOpenedSavedView();
      queryRef.current = "";
      setQuery("");
      selectedItemIdRef.current = null;
      setSelectionMenuOpen(false);
      setSelectedIds(new Set());
      selectedIdsRef.current = new Set();
      selectionInteractionSeqRef.current += 1;
      await refreshHistory({ resetScroll: true, queryOverride: "", allowAi: false });
      await reloadFolders();
      const existingLocation = (await getHistoryItem(result.id)).folderId;
      const destinationLabel = existingLocation === null
        ? "/"
        : folders.find((folder) => folder.id === existingLocation)?.path
          ?? (createItemDraft.folder?.op === "create" ? createItemDraft.folder.path : "the selected folder");
      setSelectedItemId(result.id);
      selectionAnchorItemIdRef.current = result.id;
      pushToast({
        title: result.created ? "Item created" : "Item already existed",
        message: result.created
          ? `Added to ${destinationLabel}.`
          : createItemDraft.folder && createItemDraft.folder.op !== "untouched"
            ? `Existing clip is in ${destinationLabel}; metadata merged.`
            : `Existing clip stays in ${destinationLabel}; metadata merged. Capture destination did not move it.`,
        tone: result.created ? "success" : "info",
      });
      focusSearch();
    } catch (error) {
      setEditError(String(error));
      window.setTimeout(() => editTextRef.current?.focus(), 0);
    }
  }, [captureDestination, captureDestinationArmed, createItemDraft, focusSearch, folders, leaveOpenedSavedView, pushToast, refreshHistory, reloadFolders]);
  useEffect(() => {
    let active = true;

    listActions()
      .then((actions) => {
        if (active) {
          setActionDefinitions(actions);
        }
      })
      .catch((error) => {
        if (active) {
          pushToast({
            title: "Actions unavailable",
            message: String(error),
            tone: "danger",
            durationMs: STICKY_TOAST_DURATION_MS,
          });
        }
      });

    return () => {
      active = false;
    };
  }, [pushToast]);

  useEffect(() => {
    let active = true;

    listTags()
      .then((tags) => {
        if (active) {
          setKnownTagSlugs(tags.map((tag) => tag.slug));
          setPaletteTags(tags);
        }
      })
      .catch(() => undefined);

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;

    listSavedHistoryViews()
      .then((views) => {
        if (active) {
          setSavedHistoryViews(views);
        }
      })
      .catch(() => undefined);

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    let unlisten: (() => void) | null = null;
    let settingsRevision = 0;

    const unlistenPromise = listen<AppSettings>(
      SETTINGS_UPDATED_EVENT,
      (event: Event<AppSettings>) => {
        if (!active) return;
        settingsRevision += 1;
        const normalized = normalizeSettings(event.payload);
        if (!previousAppearanceLayoutKeyRef.current.startsWith(`${appearanceLayoutKey(normalized.appearance)}:`)) {
          pendingAppearanceAnchorRef.current = captureAppearanceAnchor();
        }
        pickerSearchSettingsRef.current = normalized.picker;
        settingsHydratedRef.current = true;
        setSettings(normalized);
        setSettingsError(null);
      },
    );

    void unlistenPromise
      .then((nextUnlisten) => {
        if (!active) {
          nextUnlisten();
          return;
        }
        unlisten = nextUnlisten;
        const revisionAtRequest = settingsRevision;
        void invoke<AppSettings>("get_settings")
          .then((nextSettings) => {
            if (!active || settingsRevision !== revisionAtRequest) return;
            const normalized = normalizeSettings(nextSettings);
            pickerSearchSettingsRef.current = normalized.picker;
            settingsHydratedRef.current = true;
            setSettings(normalized);
          })
          .catch((error) => {
            if (active) setSettingsError(String(error));
          });
      })
      .catch((error) => {
        if (active) setSettingsError(String(error));
      });

    return () => {
      active = false;
      unlisten?.();
    };
  }, [captureAppearanceAnchor]);


  useEffect(() => {
    return setupAutomaticUpdates(settings.autoUpdate, {
      onStatus: (status) => {
        const toast = autoUpdateStatusToast(status);
        if (toast) {
          pushToast(toast);
        }
      },
      onError: (message) => {
        console.warn("automatic update check failed", message);
      },
    });
  }, [pushToast, settings.autoUpdate]);

  useEffect(() => {
    if (!createItemDraft) {
      return;
    }

    window.setTimeout(() => editTextRef.current?.focus(), 0);
  }, [createItemDraft !== null]);

  useEffect(() => {
    applyAppearance(settings.appearance);
    if (settings.appearance.theme !== "system") {
      return undefined;
    }

    const mediaQuery = window.matchMedia?.("(prefers-color-scheme: dark)");
    if (!mediaQuery) {
      return undefined;
    }

    const syncSystemTheme = () => applyAppearance(settings.appearance);
    mediaQuery.addEventListener("change", syncSystemTheme);
    return () => mediaQuery.removeEventListener("change", syncSystemTheme);
  }, [settings.appearance]);

  useEffect(() => {
    focusSearch();
    window.addEventListener("focus", focusSearch);
    return () => window.removeEventListener("focus", focusSearch);
  }, [focusSearch]);

  useEffect(() => {
    const closeEditorsWhenWindowHides = () => {
      if (document.visibilityState === "hidden") {
        closeTransientEditors();
      }
    };

    document.addEventListener("visibilitychange", closeEditorsWhenWindowHides);
    return () => document.removeEventListener("visibilitychange", closeEditorsWhenWindowHides);
  }, [closeTransientEditors]);


  useEffect(() => {
    if (!isTauriRuntime() || !rendererDebugDiagnosticsEnabled()) {
      return undefined;
    }

    let active = true;

    const refreshSnapshot = async () => {
      const nextSnapshot = await invoke<CaptureSnapshot>("get_capture_snapshot");
      const nextProbe = await invoke<ClipboardProbe>("get_clipboard_probe");
      if (active) {
        setStats(nextSnapshot.stats);
        setEvents(nextSnapshot.events);
        setProbe(nextProbe);
        setProbeError(null);
      }
    };

    refreshSnapshot().catch((error) => {
      if (active) {
        setProbeError(String(error));
      }
    });
    const intervalId = window.setInterval(refreshSnapshot, 900);

    return () => {
      active = false;
      window.clearInterval(intervalId);
    };
  }, []);

  useEffect(() => {
    let active = true;
    const skipNextRealtimeSearch = skipNextRealtimeSearchRef.current;
    const trimmedQuery = query.trim();
    if (skipNextRealtimeSearch) {
      skipNextRealtimeSearchRef.current = null;
      if (
        skipNextRealtimeSearch.query === trimmedQuery
        && skipNextRealtimeSearch.intentGeneration === searchIntentGenerationRef.current
      ) {
        return () => {
          active = false;
        };
      }
    }
    const foregroundFailure = lastSearchFailureRef.current;
    if (
      foregroundFailure?.source === "foreground"
      && foregroundFailure.query === trimmedQuery
      && foregroundFailure.intentGeneration === searchIntentGenerationRef.current
    ) {
      if (searchDebounceTimerRef.current !== null) {
        window.clearTimeout(searchDebounceTimerRef.current);
        searchDebounceTimerRef.current = null;
      }
      return () => {
        active = false;
      };
    }
    const queryChanged = trimmedQuery !== historyInputQuery;
    const searchInput = historySearchInput(trimmedQuery, aiComposerMode);
    const paginationRecoveryError = historyPaginationBlockMatchesCurrent
      ? historyPaginationBlocked?.error ?? null
      : null;
    if (isScenarioCommand(trimmedQuery) || searchInput.mode === "ai" || effectiveSearchTriggerMode !== "realtime") {
      if (searchDebounceTimerRef.current !== null) {
        window.clearTimeout(searchDebounceTimerRef.current);
        searchDebounceTimerRef.current = null;
      }
      setHistoryPending(false);
      setHistoryError(queryChanged ? null : paginationRecoveryError);
      if (historyTotalCount === null && historyInputQuery === "" && trimmedQuery === "") {
        refreshHistory({ resetScroll: false, showPending: false, allowAi: false }).catch((error) => {
          if (active) {
            setHistoryError(String(error));
          }
        });
      } else if (
        !aiComposerMode
        && searchInput.mode === "structured"
        && historyTotalCount === null
        && historyInputQuery === ""
        && trimmedQuery !== ""
        && historyRef.current.length === 0
        && appliedSnapshotGenerationRef.current === 0
      ) {
        // A held draft can be typed before the first unfiltered snapshot settles.
        // Prime that snapshot explicitly so the held draft never leaves an empty feed.
        refreshHistory({
          resetScroll: false,
          showPending: false,
          allowAi: false,
          queryOverride: "",
        }).catch((error) => {
          if (active) {
            setHistoryError(String(error));
          }
        });
      }
      return () => {
        active = false;
      };
    }
    if (!queryChanged && historyTotalCount !== null) {
      if (searchDebounceTimerRef.current !== null) {
        window.clearTimeout(searchDebounceTimerRef.current);
        searchDebounceTimerRef.current = null;
      }
      setHistoryPending(false);
      setHistoryError(paginationRecoveryError);
      return () => {
        active = false;
      };
    }
    setHistoryPending(true);
    if (searchDebounceTimerRef.current !== null) {
      window.clearTimeout(searchDebounceTimerRef.current);
    }
    const timeoutId = window.setTimeout(() => {
      searchDebounceTimerRef.current = null;
      refreshHistory({ resetScroll: queryChanged }).catch((error) => {
        if (active) {
          setHistoryPending(false);
          setHistoryError(String(error));
        }
      });
    }, 120);
    searchDebounceTimerRef.current = timeoutId;

    return () => {
      active = false;
      window.clearTimeout(timeoutId);
      if (searchDebounceTimerRef.current === timeoutId) {
        searchDebounceTimerRef.current = null;
      }
    };
  }, [
    aiComposerMode,
    effectiveSearchTriggerMode,
    historyInputQuery,
    historyPaginationBlockMatchesCurrent,
    historyPaginationBlocked,
    historyTotalCount,
    query,
    refreshHistory,
  ]);

  useEffect(() => {
    if (!isTauriRuntime()) {
      return undefined;
    }

    let active = true;
    let unlisten: (() => void) | null = null;
    let unlistenFocus: (() => void) | null = null;
    let focusGeneration = 0;
    let focusTimer: number | null = null;
    void listen<{ itemId: number }>(PICKER_ACTIVE_ITEM_EVENT, (event) => {
      if (!active) {
        return;
      }

      const itemId = event.payload.itemId;
      const emptySelection = new Set<number>();
      selectedIdsRef.current = emptySelection;
      selectedItemIdRef.current = itemId;
      selectionAnchorItemIdRef.current = itemId;
      lastActivatedItemIdRef.current = itemId;
      const activationSelectionSeq = ++selectionInteractionSeqRef.current;
      const applyActivationSelection = () => {
        const targetIndex = historyRef.current.findIndex((item) => item.id === itemId);
        if (targetIndex < 0) {
          pendingHistoryActivationItemIdRef.current = itemId;
          return false;
        }
        pendingHistoryActivationItemIdRef.current = null;
        setSelectedIds(emptySelection);
        setSelectedItemId(itemId);
        if (targetIndex === 0) {
          historyScrollRef.current?.scrollTo({ top: 0 });
        }
        return true;
      };
      applyActivationSelection();
      void pickerEventHandlersRef.current.refreshAppliedHistory({
        respectManualScroll: false,
        showPending: false,
      }).then(() => {
        if (!active || activationSelectionSeq !== selectionInteractionSeqRef.current) {
          return;
        }
        applyActivationSelection();
      }).catch((error) => {
        if (active) {
          setHistoryPending(false);
          setHistoryError(String(error));
        }
      });
    }).then((nextUnlisten) => {
      if (active) {
        unlisten = nextUnlisten;
      } else {
        void nextUnlisten();
      }
    });
    void listen<{ requestId: string; itemId: number }>(PICKER_FOCUS_EVENT, async (event) => {
      if (!active) return;
      const { requestId, itemId } = event.payload;
      const generation = ++focusGeneration;
      if (focusTimer !== null) window.clearTimeout(focusTimer);
      const deadline = performance.now() + 14_000;
      const acknowledge = (ok: boolean) => invoke("picker_focus_ack", {
        request: { requestId, itemId, ok },
      }).catch(() => undefined);
      pickerEventHandlersRef.current.resetPickerSession();
      setOpenedSavedView(null);
      queryRef.current = "";
      setQuery("");
      let interaction = selectionInteractionSeqRef.current;
      let selectionApplied = false;
      const current = () => active && generation === focusGeneration
        && interaction === selectionInteractionSeqRef.current && queryRef.current === "";
      const schedule = () => {
        focusTimer = window.setTimeout(() => {
          void poll().catch(() => acknowledge(false));
        }, 32);
      };
      const poll = async (): Promise<void> => {
        if (!current() || performance.now() >= deadline) { await acknowledge(false); return; }
        if (historyInputQueryRef.current !== "" || appliedDescriptorRef.current?.effectiveQuery !== "") {
          schedule();
          return;
        }
        const index = historyRef.current.findIndex((item) => item.id === itemId);
        if (index < 0) {
          await loadNextHistoryPageRef.current?.();
        } else if (!selectionApplied) {
          selectionApplied = focusLoadedPickerItemRef.current(index);
          if (selectionApplied) interaction = selectionInteractionSeqRef.current;
        }
        if (!current()) { await acknowledge(false); return; }
        const row = document.getElementById(`history-item-${itemId}`);
        const viewport = historyScrollRef.current;
        if (selectionApplied && selectedItemIdRef.current === itemId && row?.dataset.current === "true" && viewport) {
          const bounds = row.getBoundingClientRect();
          const view = viewport.getBoundingClientRect();
          if (bounds.bottom > view.top && bounds.top < view.bottom) {
            await acknowledge(true);
            return;
          }
        }
        schedule();
      };
      try {
        await pickerEventHandlersRef.current.refreshHistory({
          resetScroll: true, queryOverride: "", allowAi: false, applyDefaultScope: false,
        });
        await poll();
      } catch {
        await acknowledge(false);
      }
    }).then((nextUnlisten) => {
      if (active) unlistenFocus = nextUnlisten;
      else void nextUnlisten();
    });


    return () => {
      active = false;
      focusGeneration += 1;
      if (focusTimer !== null) window.clearTimeout(focusTimer);
      unlisten?.();
      unlistenFocus?.();
    };
  }, []);

  useEffect(() => {
    if (!isTauriRuntime()) {
      return undefined;
    }

    let active = true;
    let unlisten: (() => void) | null = null;
    let unlistenShow: (() => void) | null = null;
    const activatePendingHistoryItem = () => {
      const itemId = pendingHistoryActivationItemIdRef.current;
      if (itemId === null) {
        return;
      }
      const targetIndex = historyRef.current.findIndex((item) => item.id === itemId);
      if (targetIndex < 0) {
        return;
      }
      pendingHistoryActivationItemIdRef.current = null;
      const emptySelection = new Set<number>();
      selectedIdsRef.current = emptySelection;
      selectedItemIdRef.current = itemId;
      selectionAnchorItemIdRef.current = itemId;
      setSelectedIds(emptySelection);
      setSelectedItemId(itemId);
      if (targetIndex === 0) {
        historyScrollRef.current?.scrollTo({ top: 0 });
      }
    };
    void listen<{ itemId?: number; activate?: boolean } | null>(
      HISTORY_CHANGED_EVENT,
      (event) => {
        if (!active) {
          return;
        }
        void reloadFolders().catch((error) => setActionError(String(error)));
        if (event.payload?.activate && event.payload.itemId !== undefined) {
          pendingHistoryActivationItemIdRef.current = event.payload.itemId;
        }
        void getCurrentWindow().isVisible().then((visible) => {
          if (!active) {
            return;
          }
          if (!visible) {
            pickerEventHandlersRef.current.markPickerHidden();
            return;
          }
          return pickerEventHandlersRef.current.refreshAppliedHistory({
            respectManualScroll: true,
            showPending: false,
          }).then(activatePendingHistoryItem);
        }).catch((error) => {
          if (active) {
            setHistoryPending(false);
            setHistoryError(String(error));
          }
        });
      },
    ).then((nextUnlisten) => {
      if (active) unlisten = nextUnlisten;
      else nextUnlisten();
    });


    let focusRefresh: { generation: number } | null = null;
    let latestSessionGeneration = -1;
    const refreshOnFocus = (fromNativeShow = false) => {
      if (!active) return;
      if (!fromNativeShow && document.visibilityState === "hidden") {
        pickerEventHandlersRef.current.markPickerHidden();
        return;
      }
      // Show, focus and visibility can all announce the same opening. Share the
      // in-flight work, but never let an older hidden session swallow a new show.
      if (focusRefresh?.generation === reopenGenerationRef.current) return;
      const flight = { generation: reopenGenerationRef.current };
      focusRefresh = flight;
      const current = () => active && focusRefresh === flight
        && flight.generation === reopenGenerationRef.current;
      const focusSelectionSeq = selectionInteractionSeqRef.current;
      const focusQueryInteractionSeq = queryInteractionSeqRef.current;
      const focusRequestSeq = historyRequestSeqRef.current;
      void (async () => {
        let resetFromHost = false;
        try {
          const visible = await getCurrentWindow().isVisible();
          if (!current()) return;
          if (!visible) {
            pickerEventHandlersRef.current.markPickerHidden();
            return;
          }
          const session = await consumePickerSessionSnapshot();
          // Consuming the host snapshot is destructive. Keep its pending capture
          // even if hidden again while awaiting IPC, unless a newer one won.
          if (active && session.generation >= latestSessionGeneration) {
            latestSessionGeneration = session.generation;
            if (session.pendingActivationItemId !== null) {
              pendingHistoryActivationItemIdRef.current = session.pendingActivationItemId;
            }
          }
          resetFromHost = session.reset;
        } catch (error) {
          console.warn("consume picker session failed", error);
        }
        if (!current()) return;
        if (resetFromHost) {
          pickerEventHandlersRef.current.markPickerHidden();
          flight.generation = reopenGenerationRef.current;
        }
        const resetAfterHidden =
          pickerWasHiddenRef.current &&
          focusSelectionSeq === selectionInteractionSeqRef.current &&
          focusQueryInteractionSeq === queryInteractionSeqRef.current &&
          focusRequestSeq === historyRequestSeqRef.current;
        pickerWasHiddenRef.current = false;
        if (resetAfterHidden) {
          pickerEventHandlersRef.current.resetPickerSession();
        }
        await (resetAfterHidden
          ? pickerEventHandlersRef.current.refreshHistory({
              resetScroll: true,
              showPending: false,
              queryOverride: queryRef.current,
              allowAi: false,
            })
          : pickerEventHandlersRef.current.refreshAppliedHistory({
              respectManualScroll: true,
              showPending: false,
            }));
        if (!current()) return;
        activatePendingHistoryItem();
        // Let the fresh page commit/paint before catalog SQL can compete for the
        // storage mutex, or catalog state updates rerender the entire picker.
        await new Promise<void>((resolve) => {
          window.requestAnimationFrame(() => window.setTimeout(resolve, 0));
        });
        if (!current()) return;
        const [tags, , feedback] = await Promise.all([
          listTags().catch(() => null),
          reloadFolders().catch((error) => { if (current()) setActionError(String(error)); }),
          invoke<Array<{ itemId: number; targetFolderId: number | null; existingFolderId: number | null }>>("consume_capture_folder_feedback")
            .catch((error) => { console.warn("consume capture feedback failed", error); return []; }),
        ]);
        if (!active) return;
        if (current() && tags) {
          const slugs = tags.map((tag) => tag.slug);
          setKnownTagSlugs((previous) => previous.length === slugs.length
            && previous.every((slug, index) => slug === slugs[index]) ? previous : slugs);
          setPaletteTags((previous) => sameCatalogRows(previous, tags) ? previous : tags);
        }
        if (feedback.length > 0) {
          // Feedback was consumed from the host; keep the toast across a hide,
          // and never turn a supplemental folder failure into a history error.
          const knownFolders = await invoke<FolderSummary[]>("list_folders").catch((error) => {
            console.warn("capture feedback folders failed", error);
            return null;
          });
          if (!active || !knownFolders) return;
          const latest = feedback[feedback.length - 1];
          const target = latest.targetFolderId === null ? "/" : knownFolders.find((folder) => folder.id === latest.targetFolderId)?.path ?? "the selected folder";
          const existing = latest.existingFolderId === null ? "/" : knownFolders.find((folder) => folder.id === latest.existingFolderId)?.path ?? "another folder";
          pushToast({
            title: "Capture already exists",
            message: `${feedback.length > 1 ? `${feedback.length} captures deduplicated. Latest: ` : ""}Targeted ${target}; existing clip remains in ${existing}.`,
            tone: "info",
          });
        }
      })().catch((error) => {
        if (current()) {
          setHistoryPending(false);
          setHistoryError(String(error));
        }
      }).finally(() => {
        if (focusRefresh === flight) focusRefresh = null;
      });
    };
    const refreshOnFocusEvent = () => refreshOnFocus();
    window.addEventListener("focus", refreshOnFocusEvent);
    document.addEventListener("visibilitychange", refreshOnFocusEvent);
    void listen(PICKER_SHOWN_EVENT, () => refreshOnFocus(true)).then((nextUnlisten) => {
      if (active) unlistenShow = nextUnlisten;
      else void nextUnlisten();
    });

    return () => {
      active = false;
      unlisten?.();
      unlistenShow?.();
      window.removeEventListener("focus", refreshOnFocusEvent);
      document.removeEventListener("visibilitychange", refreshOnFocusEvent);
    };
  }, []);
  useEffect(() => {
    if (!isTauriRuntime()) return undefined;
    let active = true;
    let unlisten: (() => void) | null = null;
    void listen(PICKER_HIDDEN_EVENT, () => {
      if (!active) return;
      const alreadyHidden = pickerWasHiddenRef.current;
      pickerEventHandlersRef.current.markPickerHidden();
      if (!alreadyHidden) pickerEventHandlersRef.current.resetPickerSession();
    }).then((nextUnlisten) => {
      if (active) unlisten = nextUnlisten;
      else nextUnlisten();
    });
    return () => {
      active = false;
      unlisten?.();
    };
  }, []);

  useEffect(() => {
    const [lastVirtualRow] = [...virtualRows].reverse();
    if (!lastVirtualRow) {
      return;
    }
    if (remoteFindItemId !== null && lastVirtualRow.index >= history.length) {
      return;
    }
    const lastLoadedIndex = Math.min(lastVirtualRow.index, history.length - 1);
    if (
      history.length > 0
      && lastLoadedIndex >= history.length - HISTORY_PREFETCH_THRESHOLD &&
      hasNextHistoryPage &&
      !historyLoadingMore
    ) {
      void loadNextHistoryPage();
    }
  }, [
    hasNextHistoryPage,
    history.length,
    historyLoadingMore,
    loadNextHistoryPage,
    remoteFindItemId,
    virtualRows,
  ]);

  const isFilteringHistory = effectiveSearchTriggerMode === "realtime" && !historyMatchesQuery && !aiDraftActive;
  const feedLoading = searchState.applied === null || isFilteringHistory || historyPending || historyLoadingMore || aiPlanning;

  useEffect(() => {
    if (!feedLoading) {
      setHistoryLoadingDelayed(false);
      return undefined;
    }

    const timer = window.setTimeout(() => setHistoryLoadingDelayed(true), 180);
    return () => window.clearTimeout(timer);
  }, [feedLoading]);

  const selectionAnnouncement = [
    selectedItem ? `Current clip ${selectedItem.id}.` : history.length > 0 ? "No current clip." : "No clips available.",
    selectedItems.length > 0
      ? `${selectedItems.length} ${selectedItems.length === 1 ? "clip" : "clips"} selected.`
      : "No clips selected.",
  ].join(" ");
  const historyAriaSetSize = historyFilteredCount !== null
    ? historyFilteredCount
    : historyNextCursor === null
      ? history.length
      : null;
  const hasPreviousHistorySnapshot = history.length > 0 || Boolean(searchState.applied);
  const appliedDescriptor = searchState.applied?.descriptor;
  const appliedResultsQuery = (appliedDescriptor?.mode === "ai"
    ? appliedDescriptor.displayQuery
    : appliedDescriptor?.effectiveQuery) ?? historyInputQuery;
  const draftEffectiveQuery = aiComposerMode || openedSavedView
    || activeScenarioSession?.query.trim() === query.trim()
    ? query.trim()
    : resolveSearchScopeQuery(query, {
      included: settings.picker.defaultSearchScopes,
      excluded: settings.picker.defaultExcludedSearchScopes,
    });
  const appliedResultsDiffer = Boolean(appliedDescriptor)
    && appliedResultsQuery.replace(/(?:^|\s)folder(?:-id:\d+|:\/)$/, "").trim() !== draftEffectiveQuery;
  const canClearSearch = queryHasSearchTerms || Boolean(appliedResultsQuery.trim());
  const historyErrorCopy = hasPreviousHistorySnapshot
    ? "Could not update results. Previous results remain visible."
    : "Could not load clipboard history yet. Try again.";
  const structuredSearchFeedback = !historyMatchesQuery
    && structuredSearchDraft.structured
    && (structuredSearchDraft.kind === "incomplete" || structuredSearchDraft.kind === "invalid")
    ? structuredSearchDraft.message
    : null;
  const searchStatus = useMemo(() => {
    if (historyError) {
      return "Could not update results";
    }
    if (clearSearchPending) {
      return "Clearing filter";
    }
    if (aiPlanning) {
      return "Opening assistant";
    }
    if (scenarioCommandQuery !== null) {
      return scenarioCommandOptions.length > 0 ? "Choose capture mode" : "No matching capture mode";
    }
    if (aiDraftActive) {
      return "Assistant prompt";
    }
    if (!historyMatchesQuery) {
      if (structuredSearchFeedback) {
        return "Complete the structured filter";
      }
      if (structuredSearchHold) {
        return "Structured query held";
      }
      if (effectiveSearchTriggerMode === "enter") {
        return "Press Enter";
      }
      return "Filtering";
    }
    if (newClipsAvailable) {
      return "New clips";
    }
    const totalCount = historyTotalCount ?? history.length;
    const filteredCount = historyFilteredCount ?? history.length;
    if (query.trim()) {
      return filteredCount === totalCount
        ? `${formatCount(totalCount)} ${totalCount === 1 ? "clip" : "clips"}`
        : `${formatCount(filteredCount)} / ${formatCount(totalCount)} matches`;
    }
    return `${formatCount(totalCount)} total`;
  }, [
    history.length,
    aiDraftActive,
    aiPlanning,
    clearSearchPending,
    historyError,
    historyFilteredCount,
    historyMatchesQuery,
    historyTotalCount,
    newClipsAvailable,
    query,
    scenarioCommandOptions.length,
    scenarioCommandQuery,
    effectiveSearchTriggerMode,
    structuredSearchHold,
    structuredSearchFeedback,
  ]);
  const retryFailedSearch = useCallback(() => {
    const failure = lastSearchFailureRef.current;
    if (failure?.source === "background") {
      return refreshAppliedHistory({ resetScroll: true, showPending: false });
    }
    if (failure?.source === "foreground") {
      if (queryRef.current.trim() !== failure.query) {
        queryRef.current = failure.query;
        setQuery(failure.query);
        supersedeSearchIntent(failure.query, "applying");
      }
      const intentGeneration = searchIntentGenerationRef.current;
      skipNextRealtimeSearchRef.current = {
        query: failure.query,
        intentGeneration,
        appliedGeneration: appliedSnapshotGenerationRef.current,
        reason: "foreground",
      };
      return refreshHistory({
        resetScroll: true,
        allowAi: true,
        queryOverride: failure.query,
      });
    }
    if (searchState.filterStatus === "held") {
      return refreshAppliedHistory({ resetScroll: true, showPending: false });
    }
    return refreshHistory({ resetScroll: true, allowAi: true });
  }, [refreshAppliedHistory, refreshHistory, searchState.filterStatus, supersedeSearchIntent]);
  const currentDraftCanApply = aiComposerMode
    || structuredSearchDraft.kind === "plain"
    || structuredSearchDraft.kind === "complete";
  const showApplyAction = scenarioCommandQuery === null
    && currentDraftCanApply
    && (
      aiComposerMode
      || (
        hasSearchDraft
        && (
          searchTriggerMode === "enter"
          || (searchTriggerMode === "realtime" && structuredSearchHold)
        )
      )
    );
  const markMenuCountLabel = markedTotalCount === null ? "…" : formatCount(markedTotalCount);
  const markedActionCount = markedActionItems?.length ?? markedTotalCount ?? 0;
  const selectedUnmarkedItems = selectedItems.filter((item) => !item.is_marked);
  const selectedMarkedItems = selectedItems.filter((item) => item.is_marked);
  const markedOutsideLoadedCount = useMemo(() => {
    if (markedActionItems === null) return null;
    const loadedIds = new Set(history.map((item) => item.id));
    return markedActionItems.filter((item) => !loadedIds.has(item.id)).length;
  }, [markedActionItems, history]);
  const loadedResultCount = history.length;
  const allResultCount = historyFilteredCount ?? history.length;
  const submitAssistantQuickPrompt = useCallback(async () => {
    const prompt = historySearchInput(query, aiComposerMode);
    if (prompt.mode !== "ai" || !prompt.query) return;
    setAiPlanning(true);
    setActionError(null);
    try {
      await invoke<void>("assistant_quick_prompt", {
        text: prompt.query,
        context: assistantContextRef.current,
      });
      queryRef.current = "";
      setQuery("");
      supersedeSearchIntent("", "idle");
    } catch (error) {
      setActionError(String(error));
      focusSearch();
    } finally {
      setAiPlanning(false);
    }
  }, [aiComposerMode, focusSearch, query, supersedeSearchIntent]);
  const runSearchNow = useCallback(() => {
    const searchInput = historySearchInput(query, aiComposerMode);
    if (searchInput.mode === "ai") {
      void submitAssistantQuickPrompt();
      return;
    }
    if (!aiComposerMode && (structuredSearchDraft.kind === "incomplete" || structuredSearchDraft.kind === "invalid")) {
      const error = structuredSearchDraft.message ?? "Complete the structured filter before applying.";
      setHistoryPending(false);
      dispatchSearch({
        type: "applyFailed",
        generation: searchIntentGenerationRef.current,
        intentGeneration: searchIntentGenerationRef.current,
        error,
      });
      return;
    }
    if (
      searchTriggerMode === "realtime"
      && historySearchInput(query.trim(), aiComposerMode).mode === "structured"
    ) {
      skipNextRealtimeSearchRef.current = {
        query: query.trim(),
        intentGeneration: searchIntentGenerationRef.current,
        appliedGeneration: appliedSnapshotGenerationRef.current,
        reason: "foreground",
      };
    }
    void closeFind({ restoreFocus: false });
    if (searchDebounceTimerRef.current !== null) {
      window.clearTimeout(searchDebounceTimerRef.current);
      searchDebounceTimerRef.current = null;
    }
    void refreshHistory({ resetScroll: true, allowAi: true });
  }, [aiComposerMode, closeFind, query, refreshHistory, searchTriggerMode, structuredSearchDraft, submitAssistantQuickPrompt]);
  const toggleFilterLock = useCallback(() => {
    const nextLocked = !filterLockedRef.current;
    if (nextLocked) {
      const filterQuery = query.trim();
      if (!filterQuery || aiComposerMode) {
        return;
      }
      if (structuredSearchDraft.kind === "incomplete" || structuredSearchDraft.kind === "invalid") {
        return;
      }
      if (filterQuery !== historyInputQuery.trim()) {
        pendingFilterLockRef.current = {
          query: filterQuery,
          intentGeneration: searchIntentGenerationRef.current,
        };
        runSearchNow();
      } else {
        const appliedSnapshot = searchState.applied;
        if (
          !appliedSnapshot
          || !isAppliedSearchDescriptor(appliedSnapshot.descriptor)
          || appliedSnapshot.descriptor.displayQuery.trim() !== filterQuery
        ) {
          return;
        }
        filterLockedRef.current = true;
        writeLockedFilterQuery(filterQuery);
        setFilterLocked(true);
      }
    } else {
      filterLockedRef.current = false;
      writeLockedFilterQuery(null);
      setFilterLocked(false);
    }
    focusSearch();
  }, [aiComposerMode, focusSearch, historyInputQuery, query, runSearchNow, searchState.applied, structuredSearchDraft]);
  const clearSearchFilter = useCallback(() => {
    leaveOpenedSavedView();
    if (searchDebounceTimerRef.current !== null) {
      window.clearTimeout(searchDebounceTimerRef.current);
      searchDebounceTimerRef.current = null;
    }
    filterLockedRef.current = false;
    writeLockedFilterQuery(null);
    setFilterLocked(false);
    const clearedQuery = "";
    queryRef.current = clearedQuery;
    setQuery(clearedQuery);
    supersedeSearchIntent(clearedQuery, "applying");
    skipNextRealtimeSearchRef.current = {
      query: clearedQuery,
      intentGeneration: searchIntentGenerationRef.current,
      appliedGeneration: appliedSnapshotGenerationRef.current,
      reason: "foreground",
    };
    updateClearSearchPending(true);
    setSearchInterpretation(null);
    setActionError(null);
    setSelectedItemId(null);
    selectedItemIdRef.current = null;
    setSelectionMenuOpen(false);
    setSelectedIds(new Set());
    selectedIdsRef.current = new Set();
    selectionInteractionSeqRef.current += 1;
    selectionAnchorItemIdRef.current = null;
    void refreshHistory({ resetScroll: true, queryOverride: clearedQuery, allowAi: false });
    focusSearch();
  }, [focusSearch, leaveOpenedSavedView, refreshHistory, supersedeSearchIntent, updateClearSearchPending]);
  const removeSearchChip = useCallback((chip: SearchQueryChip) => {
    let nextQuery = chip.queryWithoutClause;
    const applied = searchState.applied?.descriptor;
    if (applied?.mode === "structured" && !queryHasExplicitSearchScope(applied.displayQuery)) {
      const separator = applied.effectiveQuery.indexOf(" ");
      const prefix = applied.effectiveQuery.slice(0, separator);
      if (prefix.startsWith("in:") && applied.effectiveQuery.slice(separator + 1) === applied.displayQuery.trim()) {
        nextQuery = nextQuery.startsWith(`${prefix} `)
          ? nextQuery.slice(prefix.length + 1)
          : nextQuery === prefix ? "" : nextQuery;
      }
    }
    leaveOpenedSavedView();
    queryRef.current = nextQuery;
    setQuery(nextQuery);
    supersedeSearchIntent(nextQuery, "applying");
    skipNextRealtimeSearchRef.current = {
      query: nextQuery.trim(),
      intentGeneration: searchIntentGenerationRef.current,
      appliedGeneration: appliedSnapshotGenerationRef.current,
      reason: "foreground",
    };
    setSearchInterpretation(null);
    setSelectedItemId(null);
    selectedItemIdRef.current = null;
    setSelectionMenuOpen(false);
    setSelectedIds(new Set());
    selectedIdsRef.current = new Set();
    selectionInteractionSeqRef.current += 1;
    selectionAnchorItemIdRef.current = null;
    void refreshHistory({
      resetScroll: true,
      queryOverride: nextQuery,
      allowAi: false,
    });
  }, [leaveOpenedSavedView, refreshHistory, searchState.applied, supersedeSearchIntent]);
  const discardSearchDraft = useCallback(() => {
    const appliedQuery = historyInputQueryRef.current;
    const paginationRecoveryError = historyPaginationBlockMatchesCurrent
      ? historyPaginationBlocked?.error ?? null
      : null;
    queryRef.current = appliedQuery;
    setQuery(appliedQuery);
    setHistoryPending(false);
    setHistoryError(null);
    supersedeSearchIntent(appliedQuery, "idle");
    if (paginationRecoveryError) {
      setHistoryError(paginationRecoveryError);
    }
    focusSearch();
  }, [focusSearch, historyPaginationBlockMatchesCurrent, historyPaginationBlocked, supersedeSearchIntent]);
  const handleQueryChange = useCallback((nextQuery: string, isComposing = false) => {
    if (openedSavedView && nextQuery.trim() !== openedSavedView.query.trim()) {
      leaveOpenedSavedView();
    }
    if (clearSearchPendingRef.current) {
      updateClearSearchPending(false);
    }
    const nextStructuredDraft = classifyStructuredSearchDraft(nextQuery);
    const nextStructuredHold = shouldHoldStructuredSearchDraft(nextStructuredDraft, {
      draftChanged: nextQuery.trim() !== historyInputQuery,
      searchTriggerMode,
      deferStructuredSearchUntilEnter: settings.picker.deferStructuredSearchUntilEnter,
    });
    queryRef.current = nextQuery;
    setQuery(nextQuery);
    setHistoryPending(!isComposing && !isScenarioCommand(nextQuery) && searchTriggerMode === "realtime" && !nextStructuredHold);
    supersedeSearchIntent(
      nextQuery,
      isComposing ? "held" : nextStructuredHold ? "held" : searchTriggerMode === "realtime" ? "applying" : "idle",
    );
    setAiPlanning(false);
    setActionError(null);
    setSearchInterpretation(null);
    const normalizedDraft = nextQuery.trimStart().toLocaleLowerCase();
    const preservesAssistantContext = aiComposerMode
      || "ai:".startsWith(normalizedDraft)
      || normalizedDraft.startsWith("ai:");
    if (!preservesAssistantContext) {
      setSelectedItemId(null);
      selectedItemIdRef.current = null;
      setSelectionMenuOpen(false);
      setSelectedIds(new Set());
      selectedIdsRef.current = new Set();
      selectionInteractionSeqRef.current += 1;
      selectionAnchorItemIdRef.current = null;
    }
  }, [
    aiComposerMode,
    historyInputQuery,
    leaveOpenedSavedView,
    openedSavedView,
    searchTriggerMode,
    settings.picker.deferStructuredSearchUntilEnter,
    supersedeSearchIntent,
    updateClearSearchPending,
  ]);
  const handleQueryCompositionChange = useCallback((isComposing: boolean) => {
    if (isComposing && searchDebounceTimerRef.current !== null) {
      window.clearTimeout(searchDebounceTimerRef.current);
      searchDebounceTimerRef.current = null;
    }
    setQueryComposing(isComposing);
  }, []);
  const toggleComposerMode = useCallback(() => {
    if (!aiComposerMode) {
      leaveOpenedSavedView();
    }
    setAiComposerMode((current) => !current);
    setSearchInterpretation(null);
    focusSearch();
  }, [aiComposerMode, focusSearch, leaveOpenedSavedView]);
  const handleSearchKeyDown = useCallback((event: KeyboardEvent, view?: unknown): boolean => {
    if (isQuickActionsShortcut(event)) {
      event.preventDefault();
      openActionPicker();
      return true;
    }
    if (event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey && event.key.toLocaleLowerCase() === "s") {
      event.preventDefault();
      openScenarioMenu();
      return true;
    }
    if ((event.ctrlKey || event.metaKey) && event.key.toLocaleLowerCase() === "k") {
      event.preventDefault();
      openCommandPalette();
      return true;
    }
    if (event.ctrlKey && !event.altKey && !event.metaKey && !event.shiftKey && event.key.toLocaleLowerCase() === "p") {
      event.preventDefault();
      setFolderSwitcherOpen(true);
      return true;
    }
    if (
      event.ctrlKey
      && event.shiftKey
      && !event.altKey
      && !event.metaKey
      && event.key.toLocaleLowerCase() === "l"
    ) {
      event.preventDefault();
      toggleFilterLock();
      return true;
    }
    if ((event.ctrlKey || event.metaKey) && event.key.toLocaleLowerCase() === "n") {
      event.preventDefault();
      beginCreateItem();
      return true;
    }
    if ((event.ctrlKey || event.metaKey) && event.key.toLocaleLowerCase() === "i") {
      event.preventDefault();
      toggleComposerMode();
      return true;
    }
    const shortcut = shortcutFromKeyboardEvent(event);
    const settingsShortcut = normalizeShortcutString(settings.picker.settingsShortcut);
    if (settingsShortcut && shortcut === settingsShortcut) {
      event.preventDefault();
      void openSettingsWindow();
      return true;
    }
    const previewShortcut = normalizeShortcutString(settings.picker.previewShortcut);
    if (previewShortcut && shortcut === previewShortcut) {
      event.preventDefault();
      if (selectedItem) {
        void toggleItemPreview(selectedItem.id).catch((previewError) => {
          setActionError(String(previewError));
        });
      }
      return true;
    }
    if (shortcut === TAG_EDIT_SHORTCUT) {
      event.preventDefault();
      openActiveMetadata();
      return true;
    }
    if (
      event.ctrlKey
      && !event.shiftKey
      && !event.metaKey
      && !event.altKey
      && event.key.toLocaleLowerCase() === "d"
    ) {
      event.preventDefault();
      void deleteItems(effectiveSelection);
      return true;
    }
    if (event.shiftKey && !event.ctrlKey && !event.metaKey && !event.altKey && event.key === "Delete") {
      event.preventDefault();
      void deleteItems(effectiveSelection);
      return true;
    }
    if (runLocalShortcutAction(event)) {
      return true;
    }
    if (view) {
      const plainFeedNavigation = !event.ctrlKey
        && !event.altKey
        && !event.metaKey
        && !event.shiftKey;
      if (
        plainFeedNavigation
        && ["ArrowDown", "ArrowUp", "PageDown", "PageUp"].includes(event.key)
      ) {
        event.preventDefault();
        const step = event.key === "ArrowDown"
          ? 1
          : event.key === "ArrowUp"
            ? -1
            : event.key === "PageDown"
              ? PAGE_STEP
              : -PAGE_STEP;
        moveSelection(step, false);
        return true;
      }
      if (
        event.ctrlKey
        && event.altKey
        && !event.metaKey
        && (event.key === "ArrowDown" || event.key === "ArrowUp")
      ) {
        event.preventDefault();
        moveSelection(event.key === "ArrowDown" ? 1 : -1, event.shiftKey);
        return true;
      }
      if (event.key === "F2") {
        event.preventDefault();
        if (event.ctrlKey || event.metaKey) {
          if (!hasMultiSelection) {
            void openActiveExternalEditor();
          }
        } else {
          beginSelectedItemEdit(event.shiftKey ? "metadata" : "content");
        }
        return true;
      }
      return false;
    }
    switch (event.key) {
      case "ArrowDown":
        event.preventDefault();
        moveSelection(1, event.shiftKey);
        return true;
      case "ArrowUp":
        event.preventDefault();
        moveSelection(-1, event.shiftKey);
        return true;
      case "PageDown":
        event.preventDefault();
        moveSelection(PAGE_STEP, event.shiftKey);
        return true;
      case "PageUp":
        event.preventDefault();
        moveSelection(-PAGE_STEP, event.shiftKey);
        return true;
      case "F2":
        event.preventDefault();
        if (event.ctrlKey || event.metaKey) {
          if (!hasMultiSelection) {
            void openActiveExternalEditor();
          }
        } else {
          beginSelectedItemEdit(event.shiftKey ? "metadata" : "content");
        }
        return true;
      default:
        return false;
    }
  }, [
    beginCreateItem,
    beginSelectedItemEdit,
    effectiveSelection,
    focusSearch,
    hasMultiSelection,
    moveSelection,
    openActionPicker,
    openActiveExternalEditor,
    openActiveMetadata,
    openCommandPalette,
    openScenarioMenu,
    openSettingsWindow,
    runLocalShortcutAction,
    selectedItem,
    settings.picker.previewShortcut,
    settings.picker.settingsShortcut,
    setFolderSwitcherOpen,
    toggleFilterLock,
    toggleComposerMode,
    toggleItemPreview,
  ]);
  const handleSearchSubmit = useCallback((event: KeyboardEvent): boolean => {
    event.preventDefault();
    if (scenarioCommandQuery !== null) {
      return true;
    }
    if ((event.ctrlKey || event.metaKey) || (aiDraftActive && !event.shiftKey)) {
      runSearchNow();
    } else if (!historyMatchesQuery) {
      if (effectiveSearchTriggerMode === "enter" || effectiveSearchTriggerMode === "realtime") {
        runSearchNow();
      }
    } else if (!hasMultiSelection) {
      void activateItem(
        selectedItem,
        activationForEnter(settings.picker.enterAction, event.shiftKey),
      );
    }
    return true;
  }, [
    activateItem,
    aiDraftActive,
    effectiveSearchTriggerMode,
    hasMultiSelection,
    historyMatchesQuery,
    runSearchNow,
    scenarioCommandQuery,
    selectedItem,
    settings.picker.enterAction,
  ]);
  const handleSearchEscape = useCallback((event: KeyboardEvent): boolean => {
    event.preventDefault();
    if (findState?.active) {
      void closeFind();
      return true;
    }
    setActionError(null);
    setMarkMenuOpen(false);
    setSelectionMenuOpen(false);
    if (pickerMenuOpen) {
      setPickerMenuOpen(false);
      setPickerMenuView("actions");
    }
    if (openItemMenu !== null) {
      setOpenItemMenu(null);
    }
    if (hasSearchDraft && !clearSearchPending) {
      discardSearchDraft();
      return true;
    }
    if (historyInputQuery.trim() && !clearSearchPending) {
      clearSearchFilter();
      return true;
    }
    hidePickerWindow();
    return true;
  }, [
    clearSearchFilter,
    clearSearchPending,
    closeFind,
    discardSearchDraft,
    findState?.active,
    hasSearchDraft,
    hidePickerWindow,
    historyInputQuery,
    openItemMenu,
    pickerMenuOpen,
  ]);
  const searchTextareaProps = {
    className: "search-input",
    variant: "unstyled" as const,
    role: "textbox" as const,
    "aria-label": "Ask Copicu Assistant",
    "aria-autocomplete": "none" as const,
    value: query,
    placeholder: "Search, ask, or act on your clips…",
    title: "Send one prompt to Copicu Assistant with the current picker context.",
    onChange: (event: ChangeEvent<HTMLTextAreaElement>) => handleQueryChange(event.currentTarget.value),
    onKeyDown: (event: ReactKeyboardEvent<HTMLTextAreaElement>) => {
      if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) {
        return;
      }
      if (event.key === "Enter" && !event.shiftKey) {
        handleSearchSubmit(event.nativeEvent);
        return;
      }
      if (event.key === "Escape") {
        handleSearchEscape(event.nativeEvent);
        return;
      }
      handleSearchKeyDown(event.nativeEvent);
    },
  };
  const scopeUsesDefaults = !queryHasExplicitSearchScope(query)
    && !/^re:/iu.test(query.trim()) && !openedSavedView
    && activeScenarioSession?.query.trim() !== query.trim();
  const scopeSelection: SearchScopeSelection = scopeUsesDefaults ? {
    included: settings.picker.defaultSearchScopes,
    excluded: settings.picker.defaultExcludedSearchScopes,
  } : scopeSelectionFromQuery(query);
  const scopeEditing = structuredSearchDraft.operator === "in"
    && (structuredSearchDraft.kind === "incomplete" || structuredSearchDraft.kind === "invalid");
  const scopeChangePending = hasSearchDraft || appliedResultsDiffer;
  const scopePlannedByAi = aiComposerMode && (!query.trim() || aiDraftActive);
  const displayedScopeSelection = aiComposerMode && historyMatchesQuery
    ? scopeSelectionFromQuery(historyQuery)
    : scopeSelection;
  const visibleFilterChips = visibleSearchInterpretation?.chips
    .filter((chip) => !queryHasExplicitSearchScope(chip.label)) ?? [];
  const applyScopeSelection = useCallback((nextSelection: SearchScopeSelection) => {
    if (
      aiComposerMode
      || filterLocked
      || openedSavedView
      || activeScenarioSession
      || /^re:/iu.test(query.trim())
      || scopeEditing
    ) return;
    const nextQuery = replaceQueryScopes(query, nextSelection);
    if (nextQuery === query) return;
    leaveOpenedSavedView();
    queryRef.current = nextQuery;
    setQuery(nextQuery);
    setHistoryPending(searchTriggerMode === "realtime");
    supersedeSearchIntent(nextQuery, searchTriggerMode === "realtime" ? "applying" : "idle");
    setSearchInterpretation(null);
  }, [
    activeScenarioSession,
    aiComposerMode,
    filterLocked,
    leaveOpenedSavedView,
    openedSavedView,
    query,
    scopeEditing,
    searchTriggerMode,
    supersedeSearchIntent,
  ]);
  const resetScopeToDefault = useCallback(() => {
    if (!queryHasExplicitSearchScope(query)) return;
    applyScopeSelection({ included: [], excluded: [] });
  }, [applyScopeSelection, query]);
  const saveScopeAsDefault = useCallback(async () => {
    if (scopeSaveState === "saving" || scopeEditing || filterLocked || openedSavedView || activeScenarioSession
      || /^re:/iu.test(query.trim())) return;
    const previousHydratedScope = lastHydratedDefaultScopeRef.current;
    const targetHydratedScope = scopeQuery(scopeSelection);
    lastHydratedDefaultScopeRef.current = targetHydratedScope;
    setScopeSaveState("saving");
    setScopeSaveError(null);
    try {
      const nextSettings = await invoke<AppSettings>("set_picker_default_search_scopes", {
        included: scopeSelection.included,
        excluded: scopeSelection.excluded,
      });
      const normalized = normalizeSettings(nextSettings);
      pickerSearchSettingsRef.current = normalized.picker;
      lastHydratedDefaultScopeRef.current = defaultSearchScopePrefix(normalized.picker);
      setSettings(normalized);
      setScopeSaveState("idle");
    } catch (error) {
      if (lastHydratedDefaultScopeRef.current === targetHydratedScope) {
        lastHydratedDefaultScopeRef.current = previousHydratedScope;
      }
      setScopeSaveState("error");
      setScopeSaveError(String(error));
    }
  }, [activeScenarioSession, filterLocked, openedSavedView, query, scopeEditing, scopeSaveState, scopeSelection]);

  return (
    <main className="app-shell">
      <CustomWindowFrame
        controls={settings.picker.hideOnFocusLost
          ? ["pin", "keep-open", "maximize", "hide"]
          : ["pin", "keep-open", "minimize", "maximize", "hide"]}
        hideLabel="Hide Copicu"
        keepOpen={!settings.picker.hideOnFocusLost}
        pinShortcutLabel={settings.picker.pinToggleShortcut}
        title="Copicu"
        variant="floatingPicker"
        onHide={hidePickerWindow}
        onKeepOpenChange={setPickerKeepOpenMode}
        onOpenSettings={() => void openSettingsWindow().catch((error) => setActionError(String(error)))}
        onPinChange={setPickerPinned}
      >
      <section
        className="picker-panel"
        onClick={(event) => {
          if (selectedIdsRef.current.size === 0 || !(event.target instanceof Element)) return;
          if (event.target.closest(".feed-item, .item-selection-button, button, [role='menu'], [role='dialog']")) return;
          clearExplicitSelection();
        }}
        aria-label="Copicu"
        onKeyDown={(event) => {
          if (!event.defaultPrevented && event.ctrlKey && !event.altKey && !event.shiftKey && !event.metaKey
            && event.key.toLocaleLowerCase() === "p"
            && !(event.target instanceof HTMLElement && event.target.closest('[role="dialog"]'))) {
            event.preventDefault();
            setFolderSwitcherOpen(true);
            return;
          }
          if (!event.defaultPrevented && event.ctrlKey && !event.altKey && !event.shiftKey && !event.metaKey
            && event.key.toLocaleLowerCase() === "b"
            && !(event.target instanceof HTMLElement && event.target.closest('[role="dialog"], .item-content-editor'))) {
            event.preventDefault();
            setFolderTreeOpen((open) => !open);
            return;
          }
          if (event.defaultPrevented || event.key !== "F2"
            || (event.target instanceof HTMLElement && event.target.closest('[role="dialog"]'))) {
            return;
          }
          event.preventDefault();
          if (event.ctrlKey || event.metaKey) {
            if (!hasMultiSelection) {
              void openActiveExternalEditor();
            }
          } else {
            beginSelectedItemEdit(event.shiftKey ? "metadata" : "content");
          }
        }}
      >
        {editDraft ? (
          <Suspense fallback={(
            <div className="item-content-editor-loading" role="status">
              <UiLoader size="sm" />
              <span>Loading editor</span>
            </div>
          )}>
            <LazyItemContentEditor
              itemId={editDraft.id}
              mimePrimary={editDraft.mimePrimary}
              value={editDraft.text}
              error={editError}
              settings={settings.editor}
              metadataPayload={editDraft.metadataPayload}
              availableTags={paletteTags}
              availableFolders={folders}
              saving={editSaving}
              onChange={(text) => setEditDraft((draft) => draft ? { ...draft, text } : draft)}
              onCancel={() => {
                catalogItemIdRef.current = null;
                setEditDraft(null);
                setEditError(null);
                focusSearch();
              }}
              onSave={(text, metadataIntent) => void saveEdit(text, metadataIntent)}
            />
          </Suspense>
        ) : (
        <>
        <PickerHeader>
        <div className={`search-row${aiComposerMode ? " is-ai-mode" : ""}`}>
          <Menu
            withinPortal
            position="bottom-start"
            width={320}
            opened={selectionMenuOpen}
            onChange={(opened) => {
              setSelectionMenuOpen(opened);
              if (opened) {
                setMarkMenuOpen(false);
                setPickerMenuOpen(false);
                setPickerMenuView("actions");
                setOpenItemMenu(null);
              }
            }}
          >
            <Menu.Target>
              <UiTooltip label="Selected clips, cleared between searches" disabled={selectionMenuOpen}>
              <UiButton
                type="button"
                className="selection-menu-button"
                variant="default"
                aria-label={`Open selected clips menu, ${formatCount(selectedItems.length)} selected`}
                aria-expanded={selectionMenuOpen}
                data-has-selection={selectedItems.length > 0 ? "true" : undefined}
                onMouseDown={(event) => event.preventDefault()}
              >
                <ListChecks size={16} strokeWidth={2.2} aria-hidden="true" />
                <span className="selection-menu-count">{formatCount(selectedItems.length)}</span>
              </UiButton>
              </UiTooltip>
            </Menu.Target>
            <Menu.Dropdown className="picker-menu-dropdown selection-menu-dropdown" aria-label="Selected clips">
              <Menu.Label>Selected clips · {formatCount(selectedItems.length)}</Menu.Label>
              <Menu.Item
                leftSection={<CheckCheck size={14} strokeWidth={2.2} />}
                disabled={history.length === 0}
                onClick={() => setVisibleSelection(true)}
              >
                Select {formatCount(history.length)} loaded {history.length === 1 ? "clip" : "clips"}
              </Menu.Item>
              <Menu.Item
                leftSection={<X size={14} strokeWidth={2.2} />}
                disabled={selectedItems.length === 0}
                onClick={() => clearExplicitSelection(true)}
              >
                Clear selection
              </Menu.Item>
              <Menu.Item
                leftSection={<Download size={14} strokeWidth={2.2} />}
                disabled={clipFileExport.busy || selectedIds.size === 0}
                onClick={() => void clipFileExport.save(Array.from(selectedIds))}
              >
                Save {formatCount(selectedIds.size)} selected as files…
              </Menu.Item>
              <Menu.Item leftSection={<Download size={14} strokeWidth={2.2} />} disabled={clipFileExport.busy || selectedIds.size === 0}
                onClick={() => void clipFileExport.save(Array.from(selectedIds), "selected", true)}>
                Save {formatCount(selectedIds.size)} selected as ZIP…
              </Menu.Item>
              {selectedItems.length > 0 ? (
                <>
                  <Menu.Divider />
                  <Menu.Label>Change marks for selection</Menu.Label>
                  <Menu.Item
                    leftSection={<Flag size={14} strokeWidth={2.2} />}
                    disabled={selectedUnmarkedItems.length === 0}
                    onClick={() => void setItemsMarked(selectedUnmarkedItems, true)}
                  >
                    Add {formatCount(selectedUnmarkedItems.length)} selected {selectedUnmarkedItems.length === 1 ? "clip" : "clips"} to marks
                  </Menu.Item>
                  <Menu.Item
                    leftSection={<CircleSlash size={14} strokeWidth={2.2} />}
                    disabled={selectedMarkedItems.length === 0}
                    onClick={() => void setItemsMarked(selectedMarkedItems, false)}
                  >
                    Remove {formatCount(selectedMarkedItems.length)} selected {selectedMarkedItems.length === 1 ? "clip" : "clips"} from marks
                  </Menu.Item>
                  <Menu.Divider />
                  <Menu.Label>Actions for selected clips</Menu.Label>
                  {renderBatchItemActions({
                    items: selectedItems,
                    noun: "selected",
                    surface: "header",
                  })}
                  <Menu.Item
                    leftSection={<Pencil size={14} strokeWidth={2.2} />}
                    onClick={() => void openMetadataForItems(selectedItems, "overview")}
                  >
                    Edit metadata for selected
                  </Menu.Item>
                  <Menu.Divider />
                  <Menu.Item
                    color="red"
                    leftSection={<Trash2 size={14} strokeWidth={2.2} />}
                    onClick={() => void deleteItems(selectedItems)}
                  >
                    Delete {formatCount(selectedItems.length)} selected
                  </Menu.Item>
                </>
              ) : null}
            </Menu.Dropdown>
          </Menu>
          <div
            className={`search-field${!aiComposerMode && canClearSearch ? " has-clear-button" : ""}`}
            data-query-editor-phase={queryEditorReadyPhase}
          >
            <QueryEditor
              ref={queryEditorRef}
              value={query}
              knownTagSlugs={knownTagSlugs}
              folderPaths={folderPaths}
              scopeSelection={editorScopeSelection}
              scenarioOptions={scenarioCommandOptions}
              placeholder="Search clipboard history"
              hidden={aiComposerMode}
              onChange={(nextQuery, _update, isComposing) => handleQueryChange(nextQuery, isComposing)}
              onCompositionChange={handleQueryCompositionChange}
              onReady={setQueryEditorReadyPhase}
              onKeyDown={handleSearchKeyDown}
              onSubmit={handleSearchSubmit}
              onEscape={handleSearchEscape}
              onScenarioActivate={(id) => {
                void activateScenarioFromPicker(id);
              }}
            />
            <div className={`ai-query-editor${aiComposerMode ? "" : " is-hidden"}`}>
              <UiTextarea
                {...searchTextareaProps}
                ref={aiSearchRef}
                tabIndex={aiComposerMode ? 0 : -1}
                minRows={3}
                maxRows={6}
                autosize
              />
            </div>
            {!aiComposerMode ? (
              <UiTooltip
                label={(
                  <span className="tooltip-shortcut-label">
                    <span>{filterLocked ? "Unlock persistent filter" : "Keep filter after closing"}</span>
                    <ShortcutBadge shortcut={FILTER_LOCK_SHORTCUT} />
                  </span>
                )}
              >
                <UiIconButton
                  type="button"
                  className="filter-lock-button"
                  variant="subtle"
                  aria-label={filterLocked ? "Unlock persistent filter" : "Lock filter across picker closes"}
                  aria-pressed={filterLocked}
                  disabled={!filterLocked && !queryHasSearchTerms}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={toggleFilterLock}
                >
                  {filterLocked ? (
                    <LockKeyhole size={14} strokeWidth={2.2} aria-hidden="true" />
                  ) : (
                    <LockKeyholeOpen size={14} strokeWidth={2.2} aria-hidden="true" />
                  )}
                </UiIconButton>
              </UiTooltip>
            ) : null}
            {!aiComposerMode && canClearSearch ? (
              <UiTooltip label="Clear filter">
                <UiIconButton
                  type="button"
                  className="filter-clear-button"
                  variant="subtle"
                  aria-label="Clear filter"
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={clearSearchFilter}
                >
                  <X size={14} strokeWidth={2.3} aria-hidden="true" />
                </UiIconButton>
              </UiTooltip>
            ) : null}
          </div>
          <UiTooltip
            label={(
              <span className="tooltip-shortcut-label">
                <span>New item</span>
                <ShortcutBadge shortcut="Ctrl+N" />
              </span>
            )}
          >
            <UiIconButton
              type="button"
              className="new-item-button"
              variant="default"
              aria-label="New item"
              onMouseDown={(event) => event.preventDefault()}
              onClick={beginCreateItem}
            >
              <Plus size={15} strokeWidth={2.3} aria-hidden="true" />
            </UiIconButton>
          </UiTooltip>
          <UiTooltip
            label={(
              <span className="tooltip-shortcut-label">
                <span>{aiComposerMode ? "AI mode, switch to search" : "Search mode, switch to AI"}</span>
                <ShortcutBadge shortcut="Ctrl+I" />
              </span>
            )}
          >
            <UiIconButton
              type="button"
              className="composer-mode-button"
              variant="default"
              aria-label={aiComposerMode ? "AI mode, switch to search mode" : "Search mode, switch to AI mode"}
              aria-pressed={aiComposerMode}
              data-mode={aiComposerMode ? "ai" : "search"}
              onMouseDown={(event) => event.preventDefault()}
              onClick={toggleComposerMode}
            >
              {aiComposerMode ? (
                <Sparkles size={15} strokeWidth={2.3} aria-hidden="true" />
              ) : (
                <Search size={15} strokeWidth={2.3} aria-hidden="true" />
              )}
            </UiIconButton>
          </UiTooltip>
          <UiTooltip
            label={structuredSearchHold
              ? "Realtime is paused for this structured query. Press Enter to search."
              : `${searchTriggerModeName(searchTriggerMode)} search. Click for ${searchTriggerModeName(nextTriggerMode)}.`}
          >
            <UiIconButton
              type="button"
              className="search-trigger-button"
              variant="default"
              aria-label={searchTriggerAriaLabel}
              data-mode={searchTriggerMode}
              disabled={searchTriggerUpdating}
              data-structured-hold={structuredSearchHold ? "true" : undefined}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => {
                cycleSearchTriggerMode();
                focusSearch();
              }}
            >
              {effectiveSearchTriggerMode === "realtime" ? (
                <Radio size={15} strokeWidth={2.3} aria-hidden="true" />
              ) : (
                <CornerDownLeft size={15} strokeWidth={2.3} aria-hidden="true" />
              )}
            </UiIconButton>
          </UiTooltip>
          <UiTooltip label="Search and AI help">
            <UiIconButton
              type="button"
              className="search-help-button"
              variant="default"
              aria-label="Open search and AI help"
              aria-expanded={searchHelpOpen}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => setSearchHelpOpen(true)}
            >
              <CircleHelp size={15} strokeWidth={2.3} aria-hidden="true" />
            </UiIconButton>
          </UiTooltip>
          {showApplyAction ? (
            <UiButton
              type="button"
              className="composer-run-button"
              variant="filled"
              aria-label={aiComposerMode ? "Send to assistant" : "Apply search"}
              disabled={scenarioCommandQuery !== null || historyPending || aiPlanning || (historyMatchesQuery && !aiDraftActive)}
              onMouseDown={(event) => event.preventDefault()}
              onClick={runSearchNow}
            >
              {aiComposerMode ? "Ask" : "Apply"}
            </UiButton>
          ) : null}
          <UiBadge
            className={`search-status${isFilteringHistory || aiPlanning ? " is-loading" : ""}`}
            variant="default"
            title="Result count"
            aria-live="polite"
            data-filter-status={historyError ? "error" : historyMatchesQuery ? "applied" : searchState.filterStatus}
            leftSection={isFilteringHistory || aiPlanning ? <LoadingSpinner /> : null}
          >
            <span className="status-text">{searchStatus}</span>
          </UiBadge>
          <Menu
            withinPortal
            position="bottom-end"
            width={320}
            opened={markMenuOpen}
            onChange={(opened) => {
              setMarkMenuOpen(opened);
              if (opened) {
                setSelectionMenuOpen(false);
                setPickerMenuOpen(false);
                setPickerMenuView("actions");
                setOpenItemMenu(null);
              }
            }}
          >
            <Menu.Target>
              <UiTooltip label={`Marked clips: ${markMenuCountLabel} total, ${formatCount(visibleMarkedItems.length)} in loaded results. Kept across searches, hide and restart.`} disabled={markMenuOpen}>
                <UiButton
                  type="button"
                  className="mark-menu-button"
                  variant="default"
                  aria-label={`Open marked clips menu, ${markedTotalCount === null ? "count loading" : `${markMenuCountLabel} marked`}`}
                  aria-expanded={markMenuOpen}
                  data-has-marks={markedTotalCount !== null && markedTotalCount > 0 ? "true" : undefined}
                  onMouseDown={(event) => event.preventDefault()}
                >
                  <Flag size={16} strokeWidth={2.2} aria-hidden="true" />
                  <span className="mark-menu-count">{markMenuCountLabel}</span>
                </UiButton>
              </UiTooltip>
            </Menu.Target>
            <Menu.Dropdown className="picker-menu-dropdown mark-menu-dropdown" aria-label="Marked clips">
              <div className="mark-menu-scope-note">
                <strong>{markMenuCountLabel} marked total · {formatCount(visibleMarkedItems.length)} in loaded results</strong>
                <span>Marks persist across searches, hide and restart. Removing marks never deletes clips.</span>
              </div>
              <Menu.Label>Filter history</Menu.Label>
              <Menu.Item leftSection={<Flag size={14} strokeWidth={2.2} />} onClick={() => showMarkedFilter("marked")}>
                Show marked clips
              </Menu.Item>
              <Menu.Item leftSection={<Square size={14} strokeWidth={2.2} />} onClick={() => showMarkedFilter("unmarked")}>
                Show unmarked clips
              </Menu.Item>
              <Menu.Item leftSection={<ListRestart size={14} strokeWidth={2.2} />} onClick={() => showMarkedFilter("all")}>
                Show all history
              </Menu.Item>
              {markedActionCount > 0 ? (
                <>
                  <Menu.Divider />
                  <div className="mark-menu-section-label">
                    Actions for marked clips
                    <span>{markedActionItemsLoading || markedActionItems === null ? "Loading…" : formatCount(markedActionCount)}</span>
                  </div>
                  <div className="mark-menu-scope-note" role="note">
                    {markedActionItemsLoading || markedOutsideLoadedCount === null
                      ? "Loading all marked clips before enabling actions…"
                      : `All ${formatCount(markedActionCount)} marked clips, including ${formatCount(markedOutsideLoadedCount)} outside loaded results. Applies to metadata, actions and delete.`}
                  </div>
                  {markedActionItems !== null && !markedActionItemsLoading ? (
                    <>
                      <Menu.Item
                        leftSection={<Download size={14} strokeWidth={2.2} />}
                        disabled={clipFileExport.busy || markedActionItems.length === 0}
                        onClick={() => void clipFileExport.save(markedActionItems.map((item) => item.id), "marked")}
                      >
                        Save all {formatCount(markedActionItems.length)} marked as files…
                      </Menu.Item>
                      <Menu.Item leftSection={<Download size={14} strokeWidth={2.2} />} disabled={clipFileExport.busy || markedActionItems.length === 0}
                        onClick={() => void clipFileExport.save(markedActionItems.map((item) => item.id), "marked", true)}>
                        Save all {formatCount(markedActionItems.length)} marked as ZIP…
                      </Menu.Item>
                      {renderBatchItemActions({ items: markedActionItems, noun: "marked", surface: "header" })}
                      <Menu.Item
                        leftSection={<Pencil size={14} strokeWidth={2.2} />}
                        onClick={() => void openMetadataForItems(markedActionItems, "overview")}
                      >
                        Edit metadata for marked
                      </Menu.Item>
                      <Menu.Divider />
                      <Menu.Item
                        color="red"
                        leftSection={<Trash2 size={14} strokeWidth={2.2} />}
                        onClick={() => void deleteItems(markedActionItems)}
                      >
                        Delete {formatCount(markedActionItems.length)} marked {markedActionItems.length === 1 ? "clip" : "clips"}
                      </Menu.Item>
                    </>
                  ) : null}
                </>
              ) : null}
              <Menu.Divider />
              <Menu.Label>Change marks in current results</Menu.Label>
              <Menu.Item leftSection={<CheckCheck size={14} strokeWidth={2.2} />} onClick={() => void setItemsMarked(history, true)}>
                Mark {formatCount(loadedResultCount)} loaded {loadedResultCount === 1 ? "clip" : "clips"}
              </Menu.Item>
              <Menu.Item leftSection={<Square size={14} strokeWidth={2.2} />} onClick={() => void setItemsMarked(history, false)}>
                Unmark {formatCount(loadedResultCount)} loaded {loadedResultCount === 1 ? "clip" : "clips"}
              </Menu.Item>
              <Menu.Item leftSection={<ListChecks size={14} strokeWidth={2.2} />} onClick={() => void setCurrentQueryMarked(true)}>
                Mark all {formatCount(allResultCount)} matching {allResultCount === 1 ? "clip" : "clips"}
              </Menu.Item>
              <Menu.Item leftSection={<CircleSlash size={14} strokeWidth={2.2} />} onClick={() => void setCurrentQueryMarked(false)}>
                Unmark all {formatCount(allResultCount)} matching {allResultCount === 1 ? "clip" : "clips"}
              </Menu.Item>
            </Menu.Dropdown>
          </Menu>
          <Menu
            withinPortal
            position="bottom-end"
            width={280}
            opened={pickerMenuOpen}
            onChange={(opened) => {
              setPickerMenuOpen(opened);
              if (opened) {
                setSelectionMenuOpen(false);
                setMarkMenuOpen(false);
              }
              if (!opened) {
                setPickerMenuView("actions");
              }
              if (opened && !scenariosLoaded && !scenarioSwitcherLoading) {
                void reloadScenarios();
              }
            }}
          >
            <Menu.Target>
              <UiIconButton
                type="button"
                className="picker-menu-button"
                variant="default"
                aria-label="Open picker menu"
                aria-expanded={pickerMenuOpen}
                onMouseDown={(event) => event.preventDefault()}
              >
                <MoreVertical size={16} strokeWidth={2.4} aria-hidden="true" />
              </UiIconButton>
            </Menu.Target>
            <Menu.Dropdown className="picker-menu-dropdown" aria-label="Picker menu">
              {pickerMenuView === "actions" ? (
                <>
              <Menu.Label>Picker actions</Menu.Label>
              <Menu.Item
                leftSection={<Plus size={14} strokeWidth={2.2} />}
                rightSection={<ShortcutBadge shortcut="Ctrl+N" className="menu-shortcut-badge" />}
                onClick={() => {
                  setPickerMenuOpen(false);
                  beginCreateItem();
                }}
              >
                New item
              </Menu.Item>
              <Menu.Item
                leftSection={<Sparkles size={14} strokeWidth={2.2} />}
                onClick={() => {
                  setPickerMenuOpen(false);
                  void openAssistantForItems();
                }}
              >
                Open assistant
              </Menu.Item>
              <Menu.Item
                leftSection={<Command size={14} strokeWidth={2.2} />}
                rightSection={<ShortcutBadge shortcut="F6" className="menu-shortcut-badge" />}
                onClick={() => {
                  setPickerMenuOpen(false);
                  openActionPicker();
                }}
              >
                Quick Actions
              </Menu.Item>
              <Menu.Item
                leftSection={<Command size={14} strokeWidth={2.2} />}
                rightSection={<ShortcutBadge shortcut="Ctrl+K" className="menu-shortcut-badge" />}
                onClick={() => {
                  setPickerMenuOpen(false);
                  openCommandPalette();
                }}
              >
                Commands
              </Menu.Item>
              <Menu.Item
                leftSection={<Sparkles size={14} strokeWidth={2.2} />}
                rightSection={<ShortcutBadge shortcut="Ctrl+I" className="menu-shortcut-badge" />}
                onClick={() => {
                  setPickerMenuOpen(false);
                  toggleComposerMode();
                }}
              >
                {aiComposerMode ? "Switch to Search mode" : "Switch to AI mode"}
              </Menu.Item>
              <Menu.Item
                leftSection={searchTriggerMode === "realtime" ? <Radio size={14} strokeWidth={2.2} /> : <CornerDownLeft size={14} strokeWidth={2.2} />}
                disabled={searchTriggerUpdating}
                onClick={() => {
                  setPickerMenuOpen(false);
                  cycleSearchTriggerMode();
                  focusSearch();
                }}
              >
                {searchTriggerAriaLabel}
              </Menu.Item>
                  <Menu.Item
                    closeMenuOnClick={false}
                    leftSection={<Bookmark size={14} strokeWidth={2.2} />}
                    onClick={() => setPickerMenuView("organize")}
                  >
                    Organize
                  </Menu.Item>
                  <Menu.Divider />
                  <Menu.Item
                    leftSection={<CircleHelp size={14} strokeWidth={2.2} />}
                    onClick={() => {
                      setPickerMenuOpen(false);
                      setSearchHelpOpen(true);
                    }}
                  >
                    Search help
                  </Menu.Item>
                  <Menu.Item
                    leftSection={<Settings2 size={14} strokeWidth={2.2} />}
                    rightSection={<ShortcutBadge shortcut={settings.picker.settingsShortcut} className="menu-shortcut-badge" />}
                    onClick={() => {
                      setPickerMenuOpen(false);
                      openSettingsPanel();
                    }}
                  >
                    Settings
                  </Menu.Item>
                </>
              ) : (
                <>
                  <Menu.Label>Organize</Menu.Label>
                  <Menu.Item
                    closeMenuOnClick={false}
                    leftSection={<ArrowLeft size={14} strokeWidth={2.2} />}
                    onClick={() => setPickerMenuView("actions")}
                  >
                    Back to picker actions
                  </Menu.Item>
                  <Menu.Divider />
                  <Menu.Item
                    leftSection={<Bookmark size={14} strokeWidth={2.2} />}
                    onClick={() => {
                      setPickerMenuOpen(false);
                      openPaletteNavigation({
                        id: "history.inbox",
                        kind: "navigation",
                        group: "History",
                        title: "Inbox",
                        description: "Browse clips waiting to be cataloged.",
                        query: "is:inbox",
                        savedView: null,
                      });
                    }}
                  >
                    Inbox
                  </Menu.Item>
                  <Menu.Item
                    leftSection={<Search size={14} strokeWidth={2.2} />}
                    onClick={() => {
                      setPickerMenuOpen(false);
                      openCommandPalette();
                      setCommandPalette({ query: "saved searches", activeIndex: 0 });
                    }}
                  >
                    Saved searches…
                  </Menu.Item>
                  <Menu.Item
                    leftSection={<Plus size={14} strokeWidth={2.2} />}
                    onClick={() => {
                      setPickerMenuOpen(false);
                      setSavedViewCreatorOpen(true);
                    }}
                  >
                    Save current search
                  </Menu.Item>
                  <Menu.Divider />
                  <Menu.Label>
                    {activeScenarioSession
                      ? `Capture mode: ${activeScenarioSession.scenarioName}`
                      : "Capture modes"}
                  </Menu.Label>
                  {scenarioSwitcherLoading ? <Menu.Item disabled>Loading capture modes…</Menu.Item> : null}
                  {!scenarioSwitcherLoading && scenarios.length === 0 ? <Menu.Item disabled>No capture modes yet</Menu.Item> : null}
                  {!scenarioSwitcherLoading ? scenarios.map((scenario) => {
                    const active = activeScenarioSession?.scenarioId === scenario.id;
                    return (
                      <Menu.Item
                        key={scenario.id}
                        leftSection={active ? <Check size={14} strokeWidth={2.4} /> : <Radio size={14} strokeWidth={2.1} />}
                        className={active ? "is-active" : undefined}
                        disabled={active || activeScenarioBusy}
                        onClick={() => void activateScenarioFromPicker(scenario.id)}
                      >
                        <span className="scenario-menu-item">
                          <strong>{scenario.name}</strong>
                          <small>{scenario.query || "All history"}</small>
                        </span>
                      </Menu.Item>
                    );
                  }) : null}
                  {activeScenarioSession ? (
                    <Menu.Item
                      leftSection={<Square size={14} strokeWidth={2.2} />}
                      disabled={activeScenarioBusy}
                      onClick={() => {
                        setPickerMenuOpen(false);
                        void stopCurrentScenario();
                      }}
                    >
                      Stop capture mode
                    </Menu.Item>
                  ) : null}
                  <Menu.Item
                    leftSection={<Plus size={14} strokeWidth={2.2} />}
                    onClick={() => {
                      setPickerMenuOpen(false);
                      setScenarioSwitcherOpen(true);
                    }}
                  >
                    Create capture mode
                  </Menu.Item>
                  <Menu.Item
                    leftSection={<Settings2 size={14} strokeWidth={2.2} />}
                    onClick={() => {
                      setPickerMenuOpen(false);
                      void openScenarioSettings().catch((error) => {
                        pushToast({ title: "Could not open capture mode settings", message: String(error), tone: "danger" });
                      });
                    }}
                  >
                    Manage capture modes
                  </Menu.Item>
                  <Menu.Divider />
                  <Menu.Item
                    leftSection={<Tags size={14} strokeWidth={2.2} />}
                    onClick={() => {
                      setPickerMenuOpen(false);
                      void openTagsSettings().catch((error) => {
                        pushToast({ title: "Could not open tag settings", message: String(error), tone: "danger" });
                      });
                    }}
                  >
                    Tags
                  </Menu.Item>
                </>
              )}
            </Menu.Dropdown>
          </Menu>
        </div>

        <div className="search-filter-strip" aria-label="Search fields and filters">
          {!folderTreeOpen ? (
            <UiTooltip label={<span className="tooltip-shortcut-label"><span>Show folders</span><ShortcutBadge shortcut="Ctrl+B" /></span>}>
              <button type="button" className="folder-tree-reopen" aria-label="Show folders" aria-expanded={false} aria-controls="folder-tree" onClick={() => setFolderTreeOpen(true)}><PanelLeftOpen size={16} aria-hidden="true" /></button>
            </UiTooltip>
          ) : null}
          <div className="search-scope-control">
            <span className="search-filter-label">{scopeChangePending ? "Next search in:" : "Search in:"}</span>
            {scopePlannedByAi ? <span className="search-scope-empty">Determined by AI</span>
              : scopeEditing ? <span className="search-scope-empty">Editing fields…</span> : <SearchScopePicker
                selection={displayedScopeSelection}
                onOpenChange={onScopePickerOpenChange}
                defaultSelection={{
                  included: settings.picker.defaultSearchScopes,
                  excluded: settings.picker.defaultExcludedSearchScopes,
                }}
                onChange={applyScopeSelection}
                onSaveDefault={() => void saveScopeAsDefault()}
                onResetDefault={resetScopeToDefault}
                hasExplicitOverride={queryHasExplicitSearchScope(query)}
                saveState={scopeSaveState}
                saveError={scopeSaveError}
                disabled={scopeEditing || aiComposerMode || filterLocked || Boolean(openedSavedView) || Boolean(activeScenarioSession)
                  || /^re:/iu.test(query.trim())}
              />}
          </div>
          <UiTooltip label={<span className="tooltip-shortcut-label"><span>Switch folder</span><ShortcutBadge shortcut="Ctrl+P" /></span>}>
            <button type="button" className="folder-scope-chip" aria-label={`Switch folder, browsing ${folderScopeLabel(folderScope, folders)}`} aria-live="polite" onMouseDown={(event) => event.preventDefault()} onClick={() => setFolderSwitcherOpen(true)}>
              <Folder size={14} aria-hidden="true" />
              {folderScope.kind !== "all" && <span>{folderScopeLabel(folderScope, folders)}</span>}
            </button>
          </UiTooltip>
          {captureDestinationArmed ? <span className="folder-capture-status" role="status" title={`Capture destination: ${captureDestination === null ? "/" : folders.find((folder) => folder.id === captureDestination)?.path ?? "/"}`}>
            <Radio size={13} aria-hidden="true" />
            <span>Capturing → {captureDestination === null ? "/" : folders.find((folder) => folder.id === captureDestination)?.path ?? "/"}</span>
          </span> : null}
          <SharedConnectionStatus scope={folderScope} revision={sharedUiRevision} onConnect={() => setSharedConnectScope(folderScope)} onManage={() => setSharedLibraryOpen(true)} />
          {scopeChangePending ? (
            <span className="search-scope-pending" role="status"
              title={historyQuery.trim()
                ? `Current results search in: ${scopeSummary(scopeSelectionFromQuery(historyQuery))}`
                : "Current results show all history, without a search."}>
              {historyPending || aiPlanning ? "Applying…" : "Not applied"}
            </span>
          ) : null}
          {visibleFilterChips.length > 0 ? (
            <span className="search-filter-chips" aria-label="Applied filters">
              <span className="search-filter-label">Filters:</span>
              {visibleFilterChips.map((chip) => (
                <button key={`${chip.label}:${chip.queryWithoutClause}`}
                  type="button" className="search-interpretation-chip"
                  aria-label={`Remove filter ${chip.label}`}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => removeSearchChip(chip)}>
                  <span>{chip.label}</span>
                  <X size={12} strokeWidth={2.5} aria-hidden="true" />
                </button>
              ))}
            </span>
          ) : null}
        </div>

        {findState?.active ? (
          <FindBar
            needle={findState.needle}
            total={findState.total}
            currentOrdinal={findState.currentOrdinal}
            status={findState.status}
            error={findState.error}
            inputRef={findInputRef}
            onChange={handleFindInputChange}
            onKeyDown={handleFindInputKeyDown}
            onPrevious={() => void navigateFind("previous")}
            onNext={() => void navigateFind("next")}
            onRetry={retryFind}
            onClose={() => void closeFind()}
          />
        ) : null}

        {hasActivePickerContext ? (
          <PickerContextStrip>
        {activeScenarioSession ? (
          <div
            className="scenario-session-bar"
            aria-live="polite"
            data-testid="scenario-session-bar"
          >
            <Radio size={14} strokeWidth={2.3} aria-hidden="true" />
            <div className="scenario-session-copy">
              <strong>Capture mode active</strong>
              <span>{activeScenarioSession.scenarioName}</span>
              {activeScenarioSession.tags.length > 0 ? (
                <span className="scenario-session-metadata">
                  {activeScenarioSession.tags.map((tag) => `#${tag}`).join(" · ")}
                </span>
              ) : null}
            </div>
            <UiButton
              type="button"
              variant="default"
              loading={activeScenarioBusy}
              onClick={() => void stopCurrentScenario()}
            >
              Stop
            </UiButton>
          </div>
        ) : null}

        {openedSavedView ? (
          <div
            className="saved-view-bar"
            aria-live="polite"
            data-testid="saved-view-bar"
          >
            <Bookmark size={14} strokeWidth={2.3} aria-hidden="true" />
            <div className="saved-view-copy">
              <strong>Saved search</strong>
              <span>{openedSavedView.title}</span>
              <span className="saved-view-query">{openedSavedView.query || "All history"}</span>
            </div>
            <UiButton
              type="button"
              variant="default"
              aria-label={`Exit saved search ${openedSavedView.title}`}
              onClick={() => {
                leaveOpenedSavedView();
                focusSearch();
              }}
            >
              Exit view
            </UiButton>
          </div>
        ) : null}
          </PickerContextStrip>
        ) : null}

        {structuredSearchFeedback && !historyError ? (
          <div
            className="search-draft-feedback"
            role="status"
            aria-live="polite"
            data-testid="structured-search-feedback"
          >
            <strong>{structuredSearchFeedback}</strong>
            <span>Showing results for <code>{appliedResultsQuery || "All history"}</code> until the filter is valid.</span>
          </div>
        ) : null}

        {visibleSearchInterpretation && (visibleSearchInterpretation.mode === "ai"
          || visibleSearchInterpretation.diagnostics.length > 0
          || visibleSearchInterpretation.warnings.length > 0) ? (
          <div className="search-interpretation" aria-live="polite">
            {visibleSearchInterpretation.mode === "ai" ? (
              <>
                <span className="search-interpretation-label">AI interpreted</span>
                <span className="search-interpretation-query">{visibleSearchInterpretation.query}</span>
              </>
            ) : null}
            {visibleSearchInterpretation.mode === "ai" ? visibleSearchInterpretation.chips.map((chip) => (
              <button
                key={`${chip.label}:${chip.queryWithoutClause}`}
                type="button"
                className="search-interpretation-chip"
                aria-label={`Remove filter ${chip.label}`}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => removeSearchChip(chip)}
              >
                <span>{chip.label}</span>
                <X size={12} strokeWidth={2.5} aria-hidden="true" />
              </button>
            )) : null}
            {visibleSearchInterpretation.mode === "ai" && visibleSearchInterpretation.explanation ? (
              <span className="search-interpretation-detail">{visibleSearchInterpretation.explanation}</span>
            ) : null}
            {visibleSearchInterpretation.diagnostics.map((diagnostic) => (
              <span
                key={`${diagnostic.code}:${diagnostic.message}`}
                className={`search-interpretation-diagnostic is-${diagnostic.severity}`}
              >
                {diagnostic.message}
              </span>
            ))}
            {visibleSearchInterpretation.warnings.map((warning) => (
              <span key={warning} className="search-interpretation-warning">
                {warning}
              </span>
            ))}
          </div>
        ) : null}
        {appliedResultsDiffer && (!structuredSearchFeedback || historyError) ? (
          <div className="search-applied-feedback" role="status" aria-live="polite">
            <span>Showing results for</span>
            <code>{appliedResultsQuery || "All history"}</code>
            <small>The input is a draft. Apply it to update results, or clear the filter.</small>
          </div>
        ) : null}

        {savedViewCreatorOpen ? (
          <SavedViewCreator
            currentQuery={scenarioCommandQuery !== null ? historyInputQuery : query.trim()}
            busy={savedViewCreatorBusy}
            onClose={() => {
              setSavedViewCreatorOpen(false);
              focusSearch();
            }}
            onCreate={createSavedViewFromPicker}
          />
        ) : null}

        {scenarioSwitcherOpen ? (
          <ScenarioCreator
            availableTags={paletteTags}
            currentQuery={scenarioCommandQuery !== null ? historyInputQuery : query.trim()}
            busy={activeScenarioBusy}
            onClose={() => {
              setScenarioSwitcherOpen(false);
              focusSearch();
            }}
            onCreate={createScenarioFromPicker}
          />
        ) : null}

        {searchHelpOpen ? (
          <SearchHelpDialog onClose={() => {
            setSearchHelpOpen(false);
            focusSearch();
          }} />
        ) : null}


        {historyError ? (
          <UiAlert className="error-text" color="red" variant="light" role="alert" aria-live="assertive">
            <span>{historyErrorCopy} {historyError}</span>
            <UiButton
              type="button"
              size="compact-xs"
              variant="subtle"
              onClick={() => void retryFailedSearch()}
            >
              Retry
            </UiButton>
          </UiAlert>
        ) : null}
        {actionError ? <UiAlert className="error-text" color="red" variant="light" role="alert" aria-live="assertive">{actionError}</UiAlert> : null}

        <PickerStatusAnnouncer>
          {selectionAnnouncement}
          {findState?.active && findState.total > 0 && findState.currentOrdinal !== null
            ? ` Find ${findState.currentOrdinal} of ${findState.total}${findState.currentTarget ? ` in ${findState.currentTarget.field}.` : "."}`
            : findState?.active && findState.status === "empty"
              ? " Find has no matches in these results."
              : ""}
        </PickerStatusAnnouncer>
        <ClipFileExportDialog operation={clipFileExport} onClosed={focusSearch} />
        <UiButton ref={sharedFeedTriggerRef} type="button" variant="subtle" size="compact-xs" onClick={() => setSharedFeedOpen(true)}>Shared clipboard</UiButton>
        {sharedFeedOpen ? createPortal(
          <dialog ref={sharedFeedDialogRef} className="shared-feed-dialog" aria-label="Shared receptions"
            onCancel={(event) => { event.preventDefault(); setSharedFeedOpen(false); }}
            onClick={(event) => { if (event.target === event.currentTarget) setSharedFeedOpen(false); }}
            onKeyDown={(event) => event.stopPropagation()}>
            <SharedClipboardFeed onClose={() => setSharedFeedOpen(false)} onOpenSettings={() => { setSharedFeedOpen(false); void openSettingsWindow().then(() => emitTo("settings", "copicu://settings/focus-section", "sharing")).catch((error) => setSettingsError(String(error))); }} />
          </dialog>, document.body) : null}
        </PickerHeader>
        <FolderSidebarLayout preferredWidth={settings.picker.folderSidebarWidth} open={folderTreeOpen} onCommit={saveFolderSidebarWidth}>
        <FolderWorkspace
          folders={folders}
          reload={reloadFolders}
          scope={folderScope}
          onScopeChange={changeFolderScope}
          destination={captureDestination}
          destinationArmed={captureDestinationArmed}
          onDestinationChange={setFolderDestination}
          selectedItemIds={selectedIds.size > 0 ? Array.from(selectedIds) : selectedItemId !== null ? [selectedItemId] : []}
          draggedItemIdsRef={draggedItemIdsRef}
          moveRequest={folderMoveRequest}
          onMoveRequestDone={() => setFolderMoveRequest(null)}
          onMoved={async () => {
            setSelectedIds(new Set());
            selectedIdsRef.current = new Set();
            await refreshAppliedHistory();
            await reloadFolders();
          }}
          onError={(error) => setActionError(error)}
          onNotice={(message) => pushToast({ title: "Copied to folder", message, tone: "info" })}
          deleteDefaults={{
            clips: settings.history.deleteFolderClipsDefault,
            descendants: settings.history.deleteFolderDescendantsDefault,
          }}
          narrow={appearanceViewport.narrow}
          treeOpen={folderTreeOpen}
          onTreeOpenChange={setFolderTreeOpen}
          treeRef={folderTreeRef}
          switcher={folderSwitcherOpen}
          onSwitcherChange={setFolderSwitcherOpen}
          rootItemCount={rootItemCount}
          onConnectShared={setSharedConnectScope}
        />
        {sharedConnectScope && <SharedClipboardConnect scope={sharedConnectScope} folders={folders} onClose={() => setSharedConnectScope(null)} onConnected={() => setSharedUiRevision(value=>value+1)} />}
        {sharedLibraryOpen && <SharedClipboardLibrary onClose={() => {setSharedLibraryOpen(false);setSharedUiRevision(value=>value+1);}} onConnect={() => { setSharedLibraryOpen(false); setSharedConnectScope({ kind: "all" }); }} />}

        <PickerFeed>
          <div className="history-reopen-loading" role="status"
            aria-label={historyError ? "Could not update clipboard history." : "Updating clipboard history"}>
            {historyError ? "Could not update clipboard history." : "Updating clipboard history"}
          </div>
          <div ref={historyScrollRef} className="history-feed-scroll" tabIndex={0} onKeyDown={(event) => {
            if (event.defaultPrevented || (event.target !== event.currentTarget && !(event.target instanceof HTMLElement && event.target.matches(".feed-item")))) return;
            if (event.key === "ArrowLeft" && !event.ctrlKey && !event.altKey && !event.metaKey) {
              event.preventDefault();
              setFolderTreeOpen(true);
              requestAnimationFrame(() => folderTreeRef.current?.querySelector<HTMLElement>('[aria-selected="true"]')?.focus());
            } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
              handleSearchKeyDown(event.nativeEvent);
            } else if (event.key.length === 1 && !event.ctrlKey && !event.altKey && !event.metaKey) {
              const view = queryEditorRef.current?.getView();
              if (view) {
                event.preventDefault();
                view.focus();
                view.dispatch({
                  changes: { from: view.state.selection.main.from, to: view.state.selection.main.to, insert: event.key },
                  selection: { anchor: view.state.selection.main.from + 1 },
                  userEvent: "input.type",
                });
              }
            }
          }}>
            <ol
              id="clipboard-feed"
              className={`history-feed${displayedHistory.length > 0 ? " has-items" : ""}`}
              aria-label="Clipboard history results"
              style={displayedHistory.length > 0 ? { height: `${rowVirtualizer.getTotalSize()}px` } : undefined}
            >
            {displayedHistory.length === 0 ? (
              <li className="empty-history">
                {historyError ? (
                  <span className="empty-loading" role="status" aria-live="polite">
                    <span>{historyErrorCopy} {historyError}</span>
                  </span>
                ) : feedLoading ? (
                  historyLoadingDelayed ? (
                    <span className="empty-loading history-skeleton-state" role="status" aria-live="polite">
                      <span className="history-skeleton" aria-hidden="true">
                        {Array.from({ length: 4 }, (_, skeletonIndex) => (
                          <span className="history-skeleton-row" key={skeletonIndex}>
                            <span className="history-skeleton-selection" />
                            <span className="history-skeleton-mark" />
                            <span className="history-skeleton-copy">
                              <span className="history-skeleton-line is-meta" />
                              <span className="history-skeleton-line" />
                              <span className="history-skeleton-line is-short" />
                            </span>
                            <span className="history-skeleton-menu" />
                          </span>
                        ))}
                      </span>
                      <span>{searchStatus}</span>
                    </span>
                  ) : (
                    <span className="empty-loading" role="status" aria-live="polite">
                      <span>{searchStatus}</span>
                    </span>
                  )
                ) : !historyMatchesQuery
                  ? "Finish the current filter to update results."
                  : query.trim()
                    ? "No clips match this search. Edit Search or clear the filter."
                    : "No clips yet. Copy something to populate Copicu."}
              </li>
            ) : (
              virtualRows.map((virtualRow) => {
                const item = displayedHistory[virtualRow.index];
                const index = virtualRow.index;
                if (!item) {
                  return (
                    <li
                      key={`history-loader-${virtualRow.index}`}
                      className="history-loader-row"
                      style={{
                        transform: `translateY(${Math.ceil(virtualRow.start) + 1}px)`,
                      }}
                    >
                      {historyLoadingMore ? (
                        <span className="history-loader-content">
                          <LoadingSpinner />
                          <span>Loading more</span>
                        </span>
                      ) : null}
                    </li>
                  );
                }

                const itemIsSelected = item.id === selectedItemId;
                const itemIsMultiSelected = selectedIds.has(item.id);
                const itemFindMatches = findState?.active ? findMatches.get(item.id) : undefined;
                const itemIsFindTarget = findState?.active && findRevealItemId === item.id;
                const itemIsRemoteFindTarget = remoteFindItemId === item.id;
                const itemDeleteTargets = itemIsMultiSelected && selectedIds.size > 0
                  ? effectiveSelection
                  : [item];
                const imageWidth = typeof item.width === "number"
                  && Number.isInteger(item.width)
                  && item.width > 0
                  && typeof item.height === "number"
                  && Number.isInteger(item.height)
                  && item.height > 0
                  ? item.width
                  : undefined;
                const imageHeight = typeof item.height === "number"
                  && Number.isInteger(item.height)
                  && item.height > 0
                  && typeof item.width === "number"
                  && Number.isInteger(item.width)
                  && item.width > 0
                  ? item.height
                  : undefined;

                return (
                  <li
                  key={item.id}
                  id={`history-item-${item.id}`}
                  data-index={virtualRow.index}
                  data-current={itemIsSelected ? "true" : undefined}
                  data-menu-open={openItemMenu?.itemId === item.id ? "true" : undefined}
                  aria-posinset={itemIsRemoteFindTarget ? undefined : index + 1}
                  aria-setsize={itemIsRemoteFindTarget ? undefined : (historyAriaSetSize ?? undefined)}
                  ref={rowVirtualizer.measureElement}
                  style={{
                    transform: `translateY(${Math.ceil(virtualRow.start) + (virtualRow.index > 0 ? 1 : 0)}px)`,
                  }}
                >
                  <UiCheckbox
                    className="item-selection-button"
                    checked={itemIsMultiSelected}
                    aria-label={itemIsMultiSelected ? "Deselect item" : "Select item"}
                    onMouseDown={(event) => event.stopPropagation()}
                    onClick={(event) => event.stopPropagation()}
                    onChange={(event) => {
                      event.stopPropagation();
                      selectionInteractionSeqRef.current += 1;
                      const nextSelection = new Set(selectedIdsRef.current);
                      if (event.currentTarget.checked) {
                        nextSelection.add(item.id);
                      } else {
                        nextSelection.delete(item.id);
                      }
                      selectedIdsRef.current = nextSelection;
                      setSelectedIds(nextSelection);
                      selectedItemIdRef.current = item.id;
                      setSelectedItemId(item.id);
                      selectionAnchorItemIdRef.current = item.id;
                      focusSearch();
                    }}
                  />
                  {item.is_inbox ? (
                    <UiUnstyledButton
                      type="button"
                      className="item-inbox-indicator"
                      aria-label="Remove from Inbox"
                      onMouseDown={(event) => {
                        event.preventDefault();
                        event.stopPropagation();
                      }}
                      onClick={(event) => {
                        event.preventDefault();
                        event.stopPropagation();
                        void removeFromInbox(item);
                      }}
                    >
                      <span>Inbox</span>
                      <X size={11} strokeWidth={2.5} aria-hidden="true" />
                    </UiUnstyledButton>
                  ) : null}
                  <div
                    className={`feed-item${itemIsSelected ? " is-selected" : ""}${
                      itemIsMultiSelected ? " is-multi-selected" : ""
                    }${item.is_marked ? " is-marked" : ""}${
                      item.content_kind === "image" ? " is-image" : ""
                    }${item.is_inbox ? " is-inbox" : ""}${itemIsFindTarget ? " has-find-target" : ""}${draggingItemId === item.id ? " is-dragging" : ""}`}
                    role="group"
                    tabIndex={itemIsSelected ? 0 : -1}
                    aria-current={itemIsSelected ? "true" : undefined}
                    aria-label={[item.title, item.text.slice(0, 160)].filter(Boolean).join(" ") || "Clipboard image"}
                    onPointerDown={(event) => {
                      if (event.pointerType !== "mouse" || event.button !== 0
                        || inlineEditDraft?.id === item.id
                        || (event.target instanceof Element && event.target.closest("button, input, textarea, select, .inline-item-editor"))) return;
                      const { clientX, clientY, pointerId } = event;
                      let started = false;
                      const finish = () => {
                        if (started) {
                          suppressClickAfterDragRef.current = item.id;
                          window.setTimeout(() => { suppressClickAfterDragRef.current = null; }, 0);
                        }
                        draggedItemIdsRef.current = null;
                        setDraggingItemId(null);
                        document.documentElement.classList.remove("clip-pointer-dragging");
                        window.removeEventListener("pointermove", move);
                        window.removeEventListener("pointerup", finish);
                        window.removeEventListener("pointercancel", finish);
                        window.removeEventListener("blur", finish);
                      };
                      const move = (pointer: PointerEvent) => {
                        if (pointer.pointerId !== pointerId) return;
                        if (!started && Math.hypot(pointer.clientX - clientX, pointer.clientY - clientY) >= 5) {
                          started = true;
                          const itemIds = selectedIdsRef.current.has(item.id) ? Array.from(selectedIdsRef.current) : [item.id];
                          if (!selectedIdsRef.current.has(item.id)) {
                            if (selectedIdsRef.current.size > 0) clearExplicitSelection();
                            setCurrentItem(index);
                          }
                          draggedItemIdsRef.current = itemIds;
                          setDraggingItemId(item.id);
                          document.documentElement.classList.add("clip-pointer-dragging");
                        }
                        if (started) pointer.preventDefault();
                      };
                      window.addEventListener("pointermove", move);
                      window.addEventListener("pointerup", finish);
                      window.addEventListener("pointercancel", finish);
                      window.addEventListener("blur", finish);
                    }}
                    onKeyDown={(event) => {
                      if (event.target !== event.currentTarget) return;
                      if (event.key === "Enter") {
                        event.preventDefault();
                        void activateItem(item);
                      } else if (event.key === " ") {
                        event.preventDefault();
                        setCurrentItem(index);
                      } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                        event.preventDefault();
                        const nextIndex = Math.max(0, Math.min(history.length - 1, index + (event.key === "ArrowDown" ? 1 : -1)));
                        setCurrentItem(nextIndex);
                        rowVirtualizer.scrollToIndex(nextIndex, { align: "auto" });
                        window.requestAnimationFrame(() => document.querySelector<HTMLElement>(`#history-item-${history[nextIndex]?.id} .feed-item`)?.focus());
                      }
                    }}
                    onMouseDown={(event) => { if (event.button !== 0) event.preventDefault(); }}
                    onClick={(event) => {
                      if (suppressClickAfterDragRef.current === item.id) {
                        event.preventDefault();
                        suppressClickAfterDragRef.current = null;
                        return;
                      }
                      if (event.shiftKey) {
                        setRangeSelection(index);
                      } else if (event.ctrlKey || event.metaKey) {
                        selectionInteractionSeqRef.current += 1;
                        const previousActiveItemId = selectedItemIdRef.current;
                        const nextSelectedIds = new Set(selectedIdsRef.current);
                        if (
                          nextSelectedIds.size === 0
                          && previousActiveItemId !== null
                        ) {
                          nextSelectedIds.add(previousActiveItemId);
                        }
                        if (nextSelectedIds.has(item.id)) {
                          nextSelectedIds.delete(item.id);
                        } else {
                          nextSelectedIds.add(item.id);
                        }
                        selectedItemIdRef.current = item.id;
                        setSelectedItemId(item.id);
                        selectedIdsRef.current = nextSelectedIds;
                        setSelectedIds(nextSelectedIds);
                        selectionAnchorItemIdRef.current = item.id;
                      } else {
                        if (selectedIdsRef.current.size > 0) clearExplicitSelection();
                        setCurrentItem(index);
                      }
                      setActionError(null);
                      setOpenItemMenu(null);
                      focusSearch();
                    }}
                    onDoubleClick={() => {
                      void activateItem(item);
                    }}
                    onContextMenu={(event) => {
                      event.preventDefault();
                      event.stopPropagation();
                      showItemMenu(item, index, event);
                    }}
                  >
                    <span className="item-main">
                      {item.last_received_at_unix_ms != null && <span key={item.last_received_at_unix_ms} className={`item-received-status${Date.now() - item.last_received_at_unix_ms < 10_000 ? " is-new" : ""}`} title={`Last received ${new Date(item.last_received_at_unix_ms).toLocaleString()}`}>Received</span>}
                      <HistorySearchMatches matches={item.search_matches} />
                      {item.title ? (
                        <FindHighlightedText
                          matches={findFieldMatches(itemFindMatches?.fields, "title")}
                          currentOrdinal={findState?.currentOrdinal ?? null}
                          className="item-title"
                          fallback={<span className="item-title">{item.title}</span>}
                        />
                      ) : null}
                      {(settings.appearance.itemDetails === "always" || itemIsSelected)
                        && (item.tags || metadataNotesPreview(item.notes, item.tags)) ? (
                        <span className="item-metadata">
                          {item.tags ? (
                            <FindHighlightedText
                              matches={findFieldMatches(itemFindMatches?.fields, "tag")}
                              currentOrdinal={findState?.currentOrdinal ?? null}
                              fallback={<span>{item.tags}</span>}
                            />
                          ) : null}
                          {metadataNotesPreview(item.notes, item.tags) ? (
                            <FindHighlightedText
                              matches={findFieldMatches(itemFindMatches?.fields, "notes")}
                              currentOrdinal={findState?.currentOrdinal ?? null}
                              fallback={<span>{metadataNotesPreview(item.notes, item.tags)}</span>}
                            />
                          ) : null}
                        </span>
                      ) : null}
                    </span>
                    {inlineEditDraft?.id === item.id ? (
                      <div
                        className="inline-item-editor"
                        onMouseDown={(event) => event.stopPropagation()}
                        onClick={(event) => event.stopPropagation()}
                      >
                        <textarea
                          ref={inlineEditTextRef}
                          aria-label={`Quick edit item ${item.id}`}
                          value={inlineEditDraft.text}
                          disabled={inlineEditSaving}
                          onChange={(event) => {
                            const text = event.currentTarget.value;
                            setInlineEditDraft((draft) => draft ? { ...draft, text } : draft);
                          }}
                          onKeyDown={(event) => {
                            event.stopPropagation();
                            if (event.key === "F2") {
                              event.preventDefault();
                              if (event.ctrlKey || event.metaKey) {
                                void openExternalEditor(item.id);
                              } else if (event.shiftKey) {
                                void openMetadataForItems([item], "overview");
                              } else {
                                void beginEdit(item);
                              }
                            } else if (event.key === "Escape") {
                              event.preventDefault();
                              cancelInlineEdit();
                            } else if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
                              event.preventDefault();
                              void saveInlineEdit();
                            }
                          }}
                        />
                        {editError ? <span className="inline-item-editor-error">{editError}</span> : null}
                        <div className="inline-item-editor-footer">
                          <span><UiKbd>Ctrl Enter</UiKbd> save · <UiKbd>Esc</UiKbd> cancel</span>
                          <div>
                            <UiButton type="button" size="compact-xs" variant="subtle" disabled={inlineEditSaving} onClick={cancelInlineEdit}>
                              Cancel
                            </UiButton>
                            <UiButton type="button" size="compact-xs" variant="filled" loading={inlineEditSaving} onClick={() => void saveInlineEdit()}>
                              Save
                            </UiButton>
                          </div>
                        </div>
                      </div>
                    ) : item.content_kind === "image" && item.thumbnail_data_url ? (
                      <span
                        className="image-preview"
                        onPointerEnter={(event) => imageHoverPreview.onImagePointerEnter(event, {
                          source: localPreviewImageSource(item.thumbnail_data_url) ?? item.thumbnail_data_url!,
                          alt: item.title || "Clipboard image",
                          itemId: item.id,
                        })}
                        onPointerLeave={imageHoverPreview.onImagePointerLeave}
                      >
                        <img
                          draggable={false}
                          src={localPreviewImageSource(item.thumbnail_data_url) ?? item.thumbnail_data_url}
                          alt={item.title || "Clipboard image"}
                          width={imageWidth}
                          height={imageHeight}
                          onLoad={measureImageRow}
                        />
                        <UiTooltip label="Zoom image">
                          <UiIconButton
                            type="button"
                            className="image-zoom-button"
                            aria-label="Zoom image"
                            onMouseDown={(event) => {
                              event.preventDefault();
                              event.stopPropagation();
                            }}
                            onClick={(event) => {
                              event.preventDefault();
                              event.stopPropagation();
                              void openItemPreview(item.id).catch((previewError) => {
                                setActionError(String(previewError));
                              });
                            }}
                            onDoubleClick={(event) => {
                              event.preventDefault();
                              event.stopPropagation();
                            }}
                          >
                            <ZoomIn size={16} strokeWidth={2.2} aria-hidden="true" />
                          </UiIconButton>
                        </UiTooltip>
                      </span>
                    ) : markdownImages(item.text).length > 0 ? (
                      <MarkdownPreview
                        text={item.text}
                        contentMatches={findFieldMatches(itemFindMatches?.fields, "content")}
                        imageAltMatches={findFieldMatches(itemFindMatches?.fields, "imageAlt")}
                        currentOrdinal={findState?.currentOrdinal ?? null}
                        onImageLoad={measureImageRow}
                        onImagePointerEnter={(event, source, alt) =>
                          imageHoverPreview.onImagePointerEnter(event, { source, alt })}
                        onImagePointerLeave={imageHoverPreview.onImagePointerLeave}
                        onZoom={() => {
                          void openItemPreview(item.id).catch((previewError) => {
                            setActionError(String(previewError));
                          });
                        }}
                      />
                    ) : (
                      <TextPreview
                        item={item}
                        expanded={expandedItemIds.has(item.id) || Boolean(itemIsFindTarget)}
                        lines={settings.appearance.textPreviewLines}
                        findMatches={findFieldMatches(itemFindMatches?.fields, "content")}
                        currentOrdinal={findState?.currentOrdinal ?? null}
                        onToggle={() => void toggleTextPreview(item)}
                        onLayoutChange={() => mutateRowLayout(item.id, () => undefined)}
                      />
                    )}
                  </div>
                  <div className="item-actions">
                    <UiTooltip
                      events={{ hover: true, focus: true, touch: false }}
                      label={item.is_marked
                        ? "Remove this clip from marked items."
                        : "Mark for batch actions. Kept after closing the picker."}
                    >
                      <UiIconButton
                        type="button"
                        className={`item-mark-button${item.is_marked ? " is-marked" : ""}`}
                        aria-label={item.is_marked ? "Unmark item" : "Mark item"}
                        variant="subtle"
                        onMouseDown={(event) => {
                          event.preventDefault();
                          event.stopPropagation();
                        }}
                        onClick={(event) => {
                          event.preventDefault();
                          event.stopPropagation();
                          void setItemsMarked([item], !item.is_marked).then(focusSearch);
                        }}
                      >
                        <Flag
                          size={16}
                          strokeWidth={2.1}
                          fill={item.is_marked ? "currentColor" : "none"}
                          aria-hidden="true"
                        />
                      </UiIconButton>
                    </UiTooltip>
                  <UiIconButton
                    type="button"
                    className="item-delete-button"
                    aria-label={itemDeleteTargets.length > 1 ? `Delete ${itemDeleteTargets.length} selected items` : "Delete item"}
                    onMouseDown={(event) => {
                      event.preventDefault();
                      event.stopPropagation();
                    }}
                    onClick={(event) => {
                      event.preventDefault();
                      event.stopPropagation();
                      void deleteItems(itemDeleteTargets);
                    }}
                  >
                    <Trash2 size={16} strokeWidth={2.2} aria-hidden="true" />
                  </UiIconButton>
                  <UiIconButton
                    type="button"
                    className="item-menu-button"
                    aria-label="Open item actions"
                    aria-expanded={openItemMenu?.itemId === item.id}
                    onMouseDown={(event) => {
                      event.preventDefault();
                      event.stopPropagation();
                    }}
                    onClick={(event) => {
                      event.preventDefault();
                      event.stopPropagation();
                      toggleItemMenu(item, index, event);
                    }}
                    onContextMenu={(event) => {
                      event.preventDefault();
                      event.stopPropagation();
                      showItemMenu(item, index, event);
                    }}
                  >
                    <MoreVertical size={16} strokeWidth={2.3} aria-hidden="true" />
                  </UiIconButton>
                  {openItemMenu?.itemId === item.id ? (
                    <ItemContextMenu x={openItemMenu.x} y={openItemMenu.y}
                      onClose={() => setOpenItemMenu(null)} returnFocus={itemMenuReturnFocusRef.current}
                      fallbackFocus={focusSearch}>
                      {!hasMultiSelection && item.content_kind === "text" ? (
                        <Menu.Item leftSection={<Pencil size={14} aria-hidden="true" />}
                          onClick={() => void beginInlineEdit(item)}>Quick edit</Menu.Item>
                      ) : null}
                      {!hasMultiSelection && item.content_kind === "image" ? (
                        <Menu.Item leftSection={<Search size={14} aria-hidden="true" />}
                          rightSection={<ShortcutBadge shortcut={settings.picker.previewShortcut} />}
                          onClick={() => void openItemPreview(item.id).catch((error) => setActionError(String(error)))}>
                          Preview
                        </Menu.Item>
                      ) : null}
                      <Menu.Item leftSection={<Pencil size={14} aria-hidden="true" />}
                        rightSection={<ShortcutBadge shortcut="Shift+F2" />}
                        onClick={() => void openMetadataForItems(itemDeleteTargets, "overview")}>
                        {hasMultiSelection ? "Edit metadata · " + itemDeleteTargets.length + " clips" : "Edit metadata"}
                      </Menu.Item>
                      <Menu.Item leftSection={<Download size={14} aria-hidden="true" />}
                        disabled={clipFileExport.busy}
                        onClick={() => void clipFileExport.save(itemIsMultiSelected ? Array.from(selectedIds) : [item.id])}>
                        {itemIsMultiSelected ? `Save ${formatCount(selectedIds.size)} selected as files…` : "Save as file…"}
                      </Menu.Item>
                      <Menu.Item leftSection={<Download size={14} aria-hidden="true" />} disabled={clipFileExport.busy}
                        onClick={() => void clipFileExport.save(itemIsMultiSelected ? Array.from(selectedIds) : [item.id], "selected", true)}>
                        {itemIsMultiSelected ? `Save ${formatCount(selectedIds.size)} selected as ZIP…` : "Save as ZIP…"}
                      </Menu.Item>
                      {!hasMultiSelection ? (
                        <>
                          <Menu.Divider />
                          <Menu.Item leftSection={<ClipboardCheck size={14} aria-hidden="true" />}
                            onClick={() => void activateItem(item, COPY_AND_HIDE_ACTIVATION)}>Copy</Menu.Item>
                          <Menu.Item leftSection={<ClipboardPaste size={14} aria-hidden="true" />}
                            onClick={() => void activateItem(item, PASTE_AND_HIDE_ACTIVATION)}>Paste</Menu.Item>
                          {item.content_kind !== "image" ? (
                            <Menu.Item leftSection={<Search size={14} aria-hidden="true" />}
                              rightSection={<ShortcutBadge shortcut={settings.picker.previewShortcut} />}
                              onClick={() => void openItemPreview(item.id).catch((error) => setActionError(String(error)))}>
                              Preview
                            </Menu.Item>
                          ) : null}
                        </>
                      ) : null}
                      <Menu.Divider />
                      <ItemContextSubmenu label="Organize" icon={<Folder size={14} aria-hidden="true" />}>
                        <Menu.Item leftSection={<Folder size={14} aria-hidden="true" />}
                          onClick={() => setFolderMoveRequest({ itemIds: itemDeleteTargets.map((target) => target.id), trigger: itemMenuReturnFocusRef.current })}>
                          Move {hasMultiSelection ? itemDeleteTargets.length + " selected clips" : "clip"} to folder…
                        </Menu.Item>
                        <Menu.Item leftSection={<Copy size={14} aria-hidden="true" />}
                          onClick={() => setFolderMoveRequest({ itemIds: itemDeleteTargets.map((target) => target.id), trigger: itemMenuReturnFocusRef.current, copy: true })}>
                          Copy {hasMultiSelection ? itemDeleteTargets.length + " selected clips" : "clip"} to folder…
                        </Menu.Item>
                        <Menu.Item leftSection={<Tags size={14} aria-hidden="true" />}
                          rightSection={<ShortcutBadge shortcut={TAG_EDIT_SHORTCUT} />}
                          onClick={() => void openMetadataForItems(itemDeleteTargets, "tags")}>
                          {hasMultiSelection ? "Edit tags for selected" : "Edit tags"}
                        </Menu.Item>
                        <Menu.Item leftSection={<Flag size={14} aria-hidden="true" />}
                          onClick={() => void setItemsMarked(itemDeleteTargets, !itemDeleteTargets.every((target) => target.is_marked))}>
                          {itemDeleteTargets.every((target) => target.is_marked) ? "Unmark" : "Mark"}{hasMultiSelection ? " selected" : ""}
                        </Menu.Item>
                        {!hasMultiSelection ? (
                          <>
                            <Menu.Divider />
                            {item.is_inbox ? (
                              <>
                                <Menu.Item leftSection={<Bookmark size={14} aria-hidden="true" />}
                                  onClick={() => catalogItem(item)}>Catalog Inbox item</Menu.Item>
                                <Menu.Item leftSection={<X size={14} aria-hidden="true" />}
                                  onClick={() => void removeFromInbox(item)}>Remove from Inbox</Menu.Item>
                              </>
                            ) : (
                              <Menu.Item leftSection={<Bookmark size={14} aria-hidden="true" />}
                                onClick={() => void addToInbox(item)}>Add to Inbox</Menu.Item>
                            )}
                          </>
                        ) : null}
                        {hasExplicitSelection ? (
                          <>
                            <Menu.Divider />
                            <Menu.Item leftSection={<X size={14} aria-hidden="true" />}
                              onClick={() => clearExplicitSelection(true)}>Clear selection</Menu.Item>
                          </>
                        ) : null}
                      </ItemContextSubmenu>
                      <ItemContextSubmenu label="More actions" icon={<Command size={14} aria-hidden="true" />}>
                        {!hasMultiSelection && item.content_kind === "text" ? (
                          <>
                            <Menu.Item leftSection={<FileCode2 size={14} aria-hidden="true" />}
                              rightSection={<ShortcutBadge shortcut="F2" />}
                              onClick={() => void beginEdit(item)}>Open full editor</Menu.Item>
                            <Menu.Item leftSection={<FileCode2 size={14} aria-hidden="true" />}
                              rightSection={<ShortcutBadge shortcut="Ctrl+F2" />}
                              onClick={() => void openExternalEditor(item.id)}>Edit externally</Menu.Item>
                          </>
                        ) : null}
                        <Menu.Item leftSection={<Sparkles size={14} aria-hidden="true" />}
                          onClick={() => void openAssistantForItems(itemDeleteTargets)}>Open assistant</Menu.Item>
                        {hasMultiSelection && actionById.has(BUILTIN_ACTIONS.joinSelected) ? (
                          <Menu.Item leftSection={<Command size={14} aria-hidden="true" />}
                            onClick={() => void runBuiltinAction(BUILTIN_ACTIONS.joinSelected, itemDeleteTargets)}>
                            Join selected
                          </Menu.Item>
                        ) : null}
                        {!hasMultiSelection && actionRunnableForTrigger(actionById.get(BUILTIN_ACTIONS.pastePlain) ?? NULL_ACTION, "itemMenu", [item]) ? (
                          <Menu.Item leftSection={<ClipboardPaste size={14} aria-hidden="true" />}
                            onClick={() => void runBuiltinAction(BUILTIN_ACTIONS.pastePlain, [item])}>Paste plain</Menu.Item>
                        ) : null}
                        {!hasMultiSelection && actionRunnableForTrigger(actionById.get(BUILTIN_ACTIONS.openUrl) ?? NULL_ACTION, "itemMenu", [item]) ? (
                          <Menu.Item leftSection={<Command size={14} aria-hidden="true" />}
                            onClick={() => void runBuiltinAction(BUILTIN_ACTIONS.openUrl, [item])}>Open URL</Menu.Item>
                        ) : null}
                        {itemMenuRegistryActions(actionDefinitions, itemDeleteTargets, item).map((action) => (
                          <Menu.Item key={action.id}
                            leftSection={action.source === "script" ? <FileCode2 size={14} aria-hidden="true" /> : <Command size={14} aria-hidden="true" />}
                            rightSection={<ShortcutBadge shortcut={normalizeShortcutString(action.shortcut)} />}
                            onClick={() => void runActionDefinition(action, itemDeleteTargets, "itemMenu")}>
                            {action.title}
                          </Menu.Item>
                        ))}
                      </ItemContextSubmenu>
                      <Menu.Divider />
                      <Menu.Item className="is-danger" leftSection={<Trash2 size={14} aria-hidden="true" />}
                        onClick={() => void deleteItems(itemDeleteTargets)}>
                        {itemDeleteTargets.length > 1 ? "Delete " + itemDeleteTargets.length + " selected items" : "Delete item"}
                      </Menu.Item>
                    </ItemContextMenu>
                  ) : null}
                  </div>
                  </li>
                );
              })
            )}
            </ol>
          </div>
        </PickerFeed>
        </FolderSidebarLayout>
        {commandPalette ? (
          <CommandPalette
            query={commandPalette.query}
            activeIndex={commandPalette.activeIndex}
            entries={commandPaletteEntries}
            onQueryChange={(nextQuery) =>
              setCommandPalette((current) =>
                current ? { query: nextQuery, activeIndex: 0 } : current,
              )
            }
            onActiveIndexChange={(activeIndex) =>
              setCommandPalette((current) =>
                current ? { ...current, activeIndex } : current,
              )
            }
            onCancel={() => {
              setCommandPalette(null);
              focusSearch();
            }}
            onRun={(entry) => {
              if (entry.kind === "navigation") {
                openPaletteNavigation(entry);
                return;
              }
              if (entry.action.id === BUILTIN_ACTIONS.newItem) {
                beginCreateItem();
                return;
              }
              void runActionDefinition(entry.action, effectiveSelection, "commandPalette");
            }}
          />
        ) : null}
        {actionPicker ? (
          <ActionPicker
            query={actionPicker.query}
            activeIndex={actionPicker.activeIndex}
            entries={actionPickerEntries}
            onQueryChange={(nextQuery) =>
              setActionPicker((current) =>
                current ? { query: nextQuery, activeIndex: 0 } : current,
              )
            }
            onActiveIndexChange={(activeIndex) =>
              setActionPicker((current) =>
                current ? { ...current, activeIndex } : current,
              )
            }
            onCancel={() => {
              setActionPicker(null);
              focusSearch();
            }}
            onRun={(entry) => {
              const shortcut = entry.trigger === "localShortcut"
                ? normalizeShortcutString(entry.action.shortcut ?? "")
                : null;
              void runActionDefinition(entry.action, effectiveSelection, entry.trigger, shortcut);
            }}
          />
        ) : null}
        {createItemDraft ? (
          <div
            className="edit-backdrop"
            role="dialog"
            aria-modal="true"
            aria-label="Create new item"
          >
            <UiPaper
              component="form"
              className="edit-panel"
              onSubmit={(event) => {
                event.preventDefault();
                void saveCreateItem();
              }}
              onKeyDown={(event) => {
                if (event.defaultPrevented) {
                  return;
                }
                if (isSubmitShortcut(event)) {
                  event.preventDefault();
                  void saveCreateItem();
                }
              }}
            >
              <label>
                <span>Content</span>
                <UiTextarea
                  ref={editTextRef}
                  value={createItemDraft.text}
                  placeholder="Text, snippet, prompt, URL, command…"
                  onChange={(event) => {
                    const nextText = event.currentTarget.value;
                    setCreateItemDraft((draft) => draft ? { ...draft, text: nextText } : draft);
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "Escape") {
                      event.preventDefault();
                      setCreateItemDraft(null);
                      focusSearch();
                    }
                    if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
                      event.preventDefault();
                      void saveCreateItem();
                    }
                  }}
                  autosize={false}
                />
              </label>
              <MetadataInspector
                payload={createItemDraft.metadataPayload}
                variant="create"
                availableTags={paletteTags}
                availableFolders={folders}
                showFooter={false}
                onIntentChange={updateCreateMetadata}
                onCancel={() => {
                  setCreateItemDraft(null);
                  focusSearch();
                }}
              />
              {editError ? <UiAlert className="error-text" color="red" variant="light">{editError}</UiAlert> : null}
              <div className="edit-buttons">
                <UiButton type="button" variant="default" onClick={() => {
                  setCreateItemDraft(null);
                  focusSearch();
                }}>
                  Cancel
                </UiButton>
                <UiButton
                  type="button"
                  variant="filled"
                  disabled={!createItemDraft.text.trim()}
                  onClick={() => void saveCreateItem()}
                >
                  Create
                </UiButton>
              </div>
            </UiPaper>
          </div>
        ) : null}
        </>
        )}
      </section>
      </CustomWindowFrame>
      <ToastStack toasts={toasts} onDismiss={dismissToast} />
      {imageHoverPreview.preview}
    </main>
  );
}

function SearchHelpDialog({ onClose }: { onClose: () => void }) {
  return (
    <div
      className="search-help-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Search and AI help"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <UiPaper
        className="search-help-panel"
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.preventDefault();
            onClose();
          }
        }}
      >
        <header className="search-help-header">
          <div>
            <span>Search help</span>
            <strong>Find clips, metadata, context and AI results</strong>
          </div>
          <UiIconButton type="button" variant="subtle" aria-label="Close search help" onClick={onClose}>
            <X size={16} strokeWidth={2.4} aria-hidden="true" />
          </UiIconButton>
        </header>

        <div className="search-help-grid">
          <section>
            <h3>Text search</h3>
            <dl>
              <div><dt><code>sqlite migration</code></dt><dd>All terms must match.</dd></div>
              <div><dt><code>"exact phrase"</code></dt><dd>Keep words together.</dd></div>
              <div><dt><code>-draft</code></dt><dd>Exclude matching clips.</dd></div>
              <div><dt><code>in:metadata,-notes invoice</code></dt><dd>Search title and tags, ignoring notes. Autocomplete shows included, inherited and excluded scopes with their next action.</dd></div>
              <div><dt><code>in:-context invoice</code></dt><dd>Search all fields except capture context. Defaults live in Settings, Picker, Search &amp; filters.</dd></div>
              <div><dt><code>re:^invoice-\d+$</code></dt><dd>Match a case-insensitive regular expression across searchable fields.</dd></div>
            </dl>
          </section>

          <section>
            <h3>Metadata</h3>
            <dl>
              <div><dt><code>meta:client</code></dt><dd>Visible metadata: title, notes and tags.</dd></div>
              <div><dt><code>title:invoice</code></dt><dd>Only editable title.</dd></div>
              <div><dt><code>notes:"paid"</code></dt><dd>Only editable notes.</dd></div>
              <div><dt><code>tag:work</code> / <code>#work</code></dt><dd>Tags.</dd></div>
            </dl>
          </section>

          <section>
            <h3>Clipboard facts</h3>
            <dl>
              <div><dt><code>kind:image</code></dt><dd>Text/image/html/file kind.</dd></div>
              <div><dt><code>mime:image/*</code></dt><dd>Primary MIME type.</dd></div>
              <div><dt><code>has:notes</code></dt><dd>Also: title, tags, metadata, mime, blob, image.</dd></div>
              <div><dt><code>is:marked</code></dt><dd>Also: unmarked, inbox, not-inbox.</dd></div>
            </dl>
          </section>

          <section>
            <h3>Capture context</h3>
            <dl>
              <div><dt><code>ctx:vivaldi</code></dt><dd>Any hidden capture context.</dd></div>
              <div><dt><code>app:code</code></dt><dd>Source app or executable path.</dd></div>
              <div><dt><code>window:github</code></dt><dd>Captured window title.</dd></div>
              <div><dt><code>domain:openai.com</code></dt><dd>Detected URL domain.</dd></div>
              <div><dt><code>format:html</code></dt><dd>Clipboard format.</dd></div>
            </dl>
          </section>

          <section>
            <h3>Dates</h3>
            <dl>
              <div><dt><code>after:today</code></dt><dd>Since start of today.</dd></div>
              <div><dt><code>after:7d</code></dt><dd>Recent relative range.</dd></div>
              <div><dt><code>before:2026-06-29</code></dt><dd>Before a day.</dd></div>
              <div><dt><code>on:2026-06-29</code></dt><dd>Only that day.</dd></div>
            </dl>
          </section>

          <section>
            <h3>Assistant quick prompt</h3>
            <dl>
              <div><dt><code>ai:find invoices from last week</code></dt><dd>Send one contextual turn to the assistant. It can filter the picker, answer, or use product tools.</dd></div>
              <div><dt><code>Ctrl+I</code></dt><dd>Open the multiline assistant prompt. Enter sends; Shift+Enter adds a line.</dd></div>
            </dl>
          </section>

          <section>
            <h3>Keyboard</h3>
            <dl>
              <div><dt><code>Search</code> / <code>Ctrl+Enter</code></dt><dd>Run the current query.</dd></div>
              <div><dt><code>Enter</code></dt><dd>Accept the active completion; without one, run the current query.</dd></div>
              <div><dt><code>Tab</code></dt><dd>Move focus out of the editor without accepting completion.</dd></div>
              <div><dt><code>↑/↓</code> / <code>PageUp/PageDown</code></dt><dd>Move through feed items when completion is hidden. Home, End and Shift+arrows edit the query; Ctrl+Alt+↑/↓ remains available.</dd></div>
              <div><dt><code>Ctrl+Shift+C</code></dt><dd>Edit tags for the active clip or add tags to a selection.</dd></div>
              <div><dt><code>F2</code> / <code>Ctrl+F2</code> / <code>Shift+F2</code></dt><dd>Edit content, use the external editor, or edit metadata.</dd></div>
            </dl>
          </section>
        </div>
      </UiPaper>
    </div>
  );
}

function WhichKeyOverlay({ state }: { state: WhichKeyState | null }) {
  if (!state?.visible || state.entries.length === 0) {
    return null;
  }

  return (
    <div className="whichkey-overlay" role="dialog" aria-label="WhichKey shortcuts">
      <WhichKeyPanel state={state} />
    </div>
  );
}

function WhichKeyPanel({ state }: { state: WhichKeyState }) {
  const groups = new Map<string, WhichKeyEntry[]>();
  for (const entry of state.entries) {
    const group = entry.group || "Shortcuts";
    groups.set(group, [...(groups.get(group) ?? []), entry]);
  }

  return (
    <>
      <div className="whichkey-header">
        <span>{state.prefix}</span>
        <strong>Next key</strong>
      </div>
      <div className="whichkey-groups">
        {Array.from(groups, ([group, entries]) => (
          <section key={group} className="whichkey-group">
            <h2>{group}</h2>
            <div className="whichkey-entry-list">
              {entries.map((entry) => (
                <div
                  key={`${entry.routeId}-${entry.key}`}
                  className={`whichkey-entry${entry.disabled ? " is-disabled" : ""}`}
                >
                  <UiKbd>{entry.key}</UiKbd>
                  <span>{entry.label}</span>
                  {entry.diagnostic ? <em>{entry.diagnostic}</em> : null}
                </div>
              ))}
            </div>
          </section>
        ))}
      </div>
    </>
  );
}

function LoadingSpinner() {
  return <UiLoader aria-hidden="true" />;
}

function CommandPalette({
  query,
  activeIndex,
  entries,
  onQueryChange,
  onActiveIndexChange,
  onCancel,
  onRun,
}: {
  query: string;
  activeIndex: number;
  entries: CommandPaletteEntry[];
  onQueryChange: (query: string) => void;
  onActiveIndexChange: (index: number) => void;
  onCancel: () => void;
  onRun: (entry: CommandPaletteEntry) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const normalizedQuery = query.trim().toLocaleLowerCase();
  const filteredEntries = entries.filter((entry) => {
    const searchText = entry.kind === "action"
      ? actionSearchText(entry.action)
      : [entry.title, entry.description, entry.group, entry.query].join(" ").toLocaleLowerCase();
    return searchText.includes(normalizedQuery);
  });
  const safeActiveIndex = filteredEntries.length === 0
    ? -1
    : clamp(activeIndex, 0, filteredEntries.length - 1);

  useEffect(() => {
    window.setTimeout(() => inputRef.current?.focus(), 0);
  }, []);

  useEffect(() => {
    if (safeActiveIndex !== activeIndex) {
      onActiveIndexChange(Math.max(0, safeActiveIndex));
    }
  }, [activeIndex, onActiveIndexChange, safeActiveIndex]);

  const runActiveEntry = () => {
    const entry = filteredEntries[safeActiveIndex];
    if (entry) {
      onRun(entry);
    }
  };

  return (
    <div
      className="command-palette-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Command palette"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onCancel();
        }
      }}
    >
      <UiPaper className="command-palette-panel">
        <UiTextInput
          ref={inputRef}
          className="command-palette-input"
          aria-label="Search commands"
          role="combobox"
          aria-controls="command-palette-results"
          aria-expanded="true"
          aria-activedescendant={
            safeActiveIndex >= 0 ? `command-palette-entry-${filteredEntries[safeActiveIndex].id}` : undefined
          }
          value={query}
          placeholder="Search history, views, tags, and actions"
          onChange={(event) => onQueryChange(event.currentTarget.value)}
          onKeyDown={(event) => {
            switch (event.key) {
              case "Escape":
                event.preventDefault();
                onCancel();
                break;
              case "ArrowDown":
                event.preventDefault();
                if (filteredEntries.length > 0) {
                  onActiveIndexChange((safeActiveIndex + 1) % filteredEntries.length);
                }
                break;
              case "ArrowUp":
                event.preventDefault();
                if (filteredEntries.length > 0) {
                  onActiveIndexChange(
                    (safeActiveIndex - 1 + filteredEntries.length) % filteredEntries.length,
                  );
                }
                break;
              case "Enter":
                event.preventDefault();
                runActiveEntry();
                break;
            }
          }}
        />
        <ol id="command-palette-results" className="command-palette-results" role="listbox">
          {filteredEntries.length === 0 ? (
            <li>
              <UiAlert className="command-empty" variant="light">
                No history, view, tag, or action matches.
              </UiAlert>
            </li>
          ) : (
            filteredEntries.map((entry, index) => (
              <Fragment key={entry.id}>
                {(index === 0 || filteredEntries[index - 1].group !== entry.group) ? (
                  <li className="command-palette-group" role="presentation">{entry.group}</li>
                ) : null}
                <li
                  id={`command-palette-entry-${entry.id}`}
                  role="option"
                  aria-selected={index === safeActiveIndex}
                >
                  <UiUnstyledButton
                    component="button"
                    type="button"
                    className={index === safeActiveIndex ? "is-active" : ""}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => onRun(entry)}
                  >
                    <span>
                      <strong>{entry.kind === "action" ? entry.action.title : entry.title}</strong>
                      <small>{entry.kind === "action" ? entry.action.description : entry.description}</small>
                    </span>
                    {entry.kind === "action" ? (
                      <span className="action-badges">
                        <ShortcutBadge shortcut={normalizeShortcutString(entry.action.shortcut)} />
                        <UiBadge className="action-source-badge" variant="default">
                          {entry.action.source === "script" ? "Script" : "Built-in"}
                        </UiBadge>
                      </span>
                    ) : (
                      <UiBadge className="action-source-badge" variant="default">Browse</UiBadge>
                    )}
                  </UiUnstyledButton>
                </li>
              </Fragment>
            ))
          )}
        </ol>
      </UiPaper>
    </div>
  );
}

function ActionPicker({
  query,
  activeIndex,
  entries,
  onQueryChange,
  onActiveIndexChange,
  onCancel,
  onRun,
}: {
  query: string;
  activeIndex: number;
  entries: ActionPickerEntry[];
  onQueryChange: (query: string) => void;
  onActiveIndexChange: (index: number) => void;
  onCancel: () => void;
  onRun: (entry: ActionPickerEntry) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const normalizedQuery = query.trim().toLocaleLowerCase();
  const filteredEntries = entries.filter((entry) =>
    `${actionSearchText(entry.action)} ${entry.contextLabel}`.includes(normalizedQuery),
  );
  const safeActiveIndex = filteredEntries.length === 0
    ? -1
    : clamp(activeIndex, 0, filteredEntries.length - 1);

  useEffect(() => {
    window.setTimeout(() => inputRef.current?.focus(), 0);
  }, []);

  useEffect(() => {
    if (safeActiveIndex !== activeIndex) {
      onActiveIndexChange(Math.max(0, safeActiveIndex));
    }
  }, [activeIndex, onActiveIndexChange, safeActiveIndex]);

  const runEntry = (entry: ActionPickerEntry | undefined) => {
    if (entry) {
      onRun(entry);
    }
  };

  return (
    <div
      className="command-palette-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Quick Actions"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onCancel();
        }
      }}
    >
      <UiPaper className="command-palette-panel action-picker-panel">
        <div className="action-picker-header">
          <strong>Quick Actions</strong>
          <span>Context-aware scripts and actions · F6</span>
        </div>
        <UiTextInput
          ref={inputRef}
          className="command-palette-input"
          aria-label="Search quick actions"
          role="combobox"
          aria-controls="action-picker-results"
          aria-expanded="true"
          aria-activedescendant={
            safeActiveIndex >= 0 ? `action-picker-action-${filteredEntries[safeActiveIndex].action.id}` : undefined
          }
          value={query}
          placeholder="Press 1-9 to run, or search actions"
          onChange={(event) => onQueryChange(event.currentTarget.value)}
          onKeyDown={(event) => {
            if (!event.ctrlKey && !event.altKey && !event.metaKey && !event.shiftKey && /^[1-9]$/.test(event.key)) {
              const quickIndex = Number(event.key) - 1;
              if (quickIndex < filteredEntries.length) {
                event.preventDefault();
                runEntry(filteredEntries[quickIndex]);
                return;
              }
            }

            switch (event.key) {
              case "Escape":
                event.preventDefault();
                onCancel();
                break;
              case "ArrowDown":
                event.preventDefault();
                if (filteredEntries.length > 0) {
                  onActiveIndexChange((safeActiveIndex + 1) % filteredEntries.length);
                }
                break;
              case "ArrowUp":
                event.preventDefault();
                if (filteredEntries.length > 0) {
                  onActiveIndexChange(
                    (safeActiveIndex - 1 + filteredEntries.length) % filteredEntries.length,
                  );
                }
                break;
              case "Enter":
                event.preventDefault();
                runEntry(filteredEntries[safeActiveIndex]);
                break;
            }
          }}
        />
        <ol id="action-picker-results" className="command-palette-results" role="listbox">
          {filteredEntries.length === 0 ? (
            <li>
              <UiAlert className="command-empty" variant="light">
                No ready actions match this context.
              </UiAlert>
            </li>
          ) : (
            filteredEntries.map((entry, index) => (
              <li
                key={`${entry.action.id}-${entry.trigger}`}
                id={`action-picker-action-${entry.action.id}`}
                role="option"
                aria-selected={index === safeActiveIndex}
              >
                <UiUnstyledButton
                  component="button"
                  type="button"
                  className={index === safeActiveIndex ? "is-active" : ""}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => onRun(entry)}
                >
                  <span>
                    <strong>{entry.action.title}</strong>
                    {entry.action.description ? <small>{entry.action.description}</small> : null}
                  </span>
                  <span className="action-badges">
                    {index < 9 ? <UiKbd>{index + 1}</UiKbd> : null}
                    <ShortcutBadge shortcut={normalizeShortcutString(entry.action.shortcut)} />
                    <UiBadge className="action-source-badge" variant="default">
                      {entry.contextLabel}
                    </UiBadge>
                    <UiBadge className="action-source-badge" variant="default">
                      {entry.action.source === "script" ? "Script" : "Built-in"}
                    </UiBadge>
                  </span>
                </UiUnstyledButton>
              </li>
            ))
          )}
        </ol>
      </UiPaper>
    </div>
  );
}

function isSubmitShortcut(event: ReactKeyboardEvent<HTMLElement>) {
  return (event.ctrlKey || event.metaKey) && event.key === "Enter";
}

function activationForEnter(enterAction: EnterAction, shiftKey: boolean): ActivationOptions {
  if (enterAction === "paste") {
    return shiftKey ? COPY_AND_HIDE_ACTIVATION : PASTE_AND_HIDE_ACTIVATION;
  }

  return shiftKey ? PASTE_AND_HIDE_ACTIVATION : COPY_AND_HIDE_ACTIVATION;
}

function actionRunnableForTrigger(
  action: ActionDefinition,
  trigger: ActionTrigger,
  items: HistoryItem[],
) {
  return (
    action.triggers.includes(trigger) &&
    !actionHasErrorDiagnostics(action) &&
    unsupportedCapabilities(action).length === 0 &&
    actionMatchesSelection(action, items) &&
    actionMatchesKinds(action, items) &&
    actionMatchesMime(action, items) &&
    actionMatchesContent(action, items)
  );
}

function actionPickerTriggerForAction(
  action: ActionDefinition,
  items: HistoryItem[],
  activeItem: HistoryItem | null,
): ActionTrigger | null {
  const triggers: ActionTrigger[] = ["localShortcut", "itemMenu", "commandPalette"];

  for (const trigger of triggers) {
    const contextItems = itemsForActionContext(action, items, activeItem);
    if (actionRunnableForTrigger(action, trigger, contextItems)) {
      return trigger;
    }
  }

  return null;
}

function actionPickerContextLabel(trigger: ActionTrigger) {
  switch (trigger) {
    case "localShortcut":
      return "Local";
    case "itemMenu":
      return "Selection";
    case "commandPalette":
      return "Command";
    default:
      return trigger;
  }
}

function itemMenuRegistryActions(
  actions: ActionDefinition[],
  items: HistoryItem[],
  activeItem: HistoryItem | null,
) {
  return actions.filter((action) => {
    if (isSupersededMetadataEditAction(action)) {
      return false;
    }
    if (action.source === "builtin") {
      if ((items.length <= 1 && !isImageOcrAction(action.id)) || action.id === BUILTIN_ACTIONS.joinSelected) {
        return false;
      }
    } else if (action.source !== "script") {
      return false;
    }
    if (items.length > 1 && action.input.selection === "active") {
      return false;
    }
    return actionRunnableForTrigger(action, "itemMenu", itemsForActionContext(action, items, activeItem));
  });
}

function itemsForActionContext(
  action: ActionDefinition,
  items: HistoryItem[],
  activeItem: HistoryItem | null,
) {
  if (action.input.selection === "none" || action.input.source === "none") {
    return [];
  }
  if (action.input.selection === "active") {
    return activeItem ? [activeItem] : items.slice(0, 1);
  }
  return items;
}

function isSupersededMetadataEditAction(action: ActionDefinition) {
  return action.id === "examples.assignMetadataToActive";
}

function actionHasErrorDiagnostics(action: ActionDefinition) {
  return action.diagnostics.some((diagnostic) => diagnostic.severity === "error");
}

function unsupportedCapabilities(action: ActionDefinition) {
  if (action.source !== "script") {
    return [];
  }
  return action.capabilities.filter((capability) => !SUPPORTED_SCRIPT_CAPABILITIES.has(capability)
    && !["shared:read", "shared:publish"].includes(capability)
    && !/^shared:(?:publish|receive|forward):[A-Za-z0-9_.:-]+$/.test(capability));
}

function actionMatchesSelection(action: ActionDefinition, items: HistoryItem[]) {
  switch (action.input.selection) {
    case "none":
      return items.length === 0;
    case "optional":
      return true;
    case "active":
      return items.length === 1;
    case "one":
      return items.length === 1;
    case "oneOrMore":
      return items.length >= 1;
    case "many":
      return items.length >= 2;
  }
}

function actionMatchesKinds(action: ActionDefinition, items: HistoryItem[]) {
  if (!action.input.kinds || items.length === 0) {
    return true;
  }
  return items.every((item) => action.input.kinds?.includes(clipKindForItem(item)));
}

function actionMatchesMime(action: ActionDefinition, items: HistoryItem[]) {
  if (!action.input.mime || items.length === 0) {
    return true;
  }
  return items.every((item) =>
    action.input.mime?.some((pattern) => mimePatternMatches(pattern, effectiveMimeForItem(item))),
  );
}

function actionMatchesContent(action: ActionDefinition, items: HistoryItem[]) {
  if (action.id === "builtin.openUrl") {
    return items.length === 1 && itemContainsHttpUrl(items[0]);
  }
  return true;
}

function effectiveMimeForItem(item: HistoryItem) {
  if (item.mime_primary) {
    return item.mime_primary;
  }
  if (item.content_kind === "text") {
    return "text/plain";
  }
  return "";
}

function itemContainsHttpUrl(item: HistoryItem | undefined) {
  return typeof item?.text === "string" && /\bhttps?:\/\/\S+/i.test(item.text);
}

function clipKindForItem(item: HistoryItem): ClipKind {
  switch (item.content_kind) {
    case "text":
      return "text";
    case "html":
      return "html";
    case "image":
      return "image";
    case "fileList":
      return "fileList";
    default:
      return "unknown";
  }
}

function mimePatternMatches(pattern: string, mime: string) {
  if (pattern === "*" || pattern === mime) {
    return true;
  }
  if (pattern.endsWith("/*")) {
    return mime.startsWith(`${pattern.slice(0, -2)}/`);
  }
  return false;
}

const TAG_EDIT_SHORTCUT = "Ctrl+Shift+C";

function actionSearchText(action: ActionDefinition) {
  return [
    action.title,
    action.description,
    action.id,
    action.shortcut ?? "",
    action.source,
    action.capabilities.join(" "),
    action.script?.fileName ?? "",
  ]
    .join(" ")
    .toLocaleLowerCase();
}

type ShortcutKeyboardEvent = Pick<
  globalThis.KeyboardEvent | ReactKeyboardEvent,
  "code" | "key" | "ctrlKey" | "altKey" | "shiftKey" | "metaKey" | "repeat"
>;

type QuickActionsKeyboardEvent = Pick<
  globalThis.KeyboardEvent | ReactKeyboardEvent,
  "code" | "key" | "ctrlKey" | "altKey" | "shiftKey" | "metaKey"
>;

function isQuickActionsShortcut(event: QuickActionsKeyboardEvent) {
  const f6Key = event.code === "F6" || event.key === "F6";
  return f6Key && !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey;
}

function shortcutFromKeyboardEvent(event: ShortcutKeyboardEvent) {
  const key = shortcutKeyFromKeyboardEvent(event);
  if (!key) {
    return null;
  }
  const hasModifier = event.ctrlKey || event.altKey || event.shiftKey || event.metaKey;
  if (!hasModifier && isPrintableShortcutKey(key)) {
    return null;
  }
  const parts = [];
  if (event.ctrlKey) {
    parts.push("Ctrl");
  }
  if (event.altKey) {
    parts.push("Alt");
  }
  if (event.shiftKey) {
    parts.push("Shift");
  }
  if (event.metaKey) {
    parts.push("Meta");
  }
  parts.push(key);
  return parts.join("+");
}

function compoundShortcutFromKeyboardEvent(event: ShortcutKeyboardEvent) {
  const key = shortcutKeyFromKeyboardEvent(event);
  if (!key) {
    return null;
  }
  const parts = [];
  if (event.ctrlKey) {
    parts.push("Ctrl");
  }
  if (event.altKey) {
    parts.push("Alt");
  }
  if (event.shiftKey) {
    parts.push("Shift");
  }
  if (event.metaKey) {
    parts.push("Meta");
  }
  parts.push(key);
  return parts.join("+");
}

function shortcutKeyFromKeyboardEvent(event: ShortcutKeyboardEvent) {
  const keyFromCode = normalizeShortcutCode(event.code);
  if (keyFromCode) {
    return keyFromCode;
  }
  return normalizeShortcutKey(event.key);
}

function normalizeShortcutString(shortcut: string | null | undefined) {
  if (shortcutContainsSequenceDelimiter(shortcut ?? "")) {
    const steps = (shortcut ?? "")
      .split(/,\s+/)
      .map((step) => normalizeShortcutStepString(step, true))
      .filter((step): step is string => Boolean(step));
    return steps.length > 0 ? steps.join(", ") : null;
  }

  return normalizeShortcutStepString(shortcut ?? "", false);
}

function shortcutHasModifier(shortcut: string) {
  return shortcut.split("+").slice(0, -1).some((part) =>
    ["Ctrl", "Alt", "Shift", "Meta"].includes(part.trim()),
  );
}

function normalizeShortcutStepString(shortcut: string, allowPrintableWithoutModifier: boolean) {
  const rawParts = shortcut
    .split("+")
    .map((part) => part.trim())
    .filter(Boolean);
  if (rawParts.length === 0) {
    return null;
  }

  const modifiers = new Set<string>();
  let key: string | null = null;
  for (const part of rawParts) {
    const normalizedPart = part.toLocaleLowerCase();
    if (["ctrl", "control", "cmdorctrl"].includes(normalizedPart)) {
      modifiers.add("Ctrl");
    } else if (["alt", "option"].includes(normalizedPart)) {
      modifiers.add("Alt");
    } else if (normalizedPart === "shift") {
      modifiers.add("Shift");
    } else if (["meta", "cmd", "command", "win", "super"].includes(normalizedPart)) {
      modifiers.add("Meta");
    } else {
      key = normalizeShortcutKey(part);
    }
  }

  if (!key) {
    return null;
  }
  const ordered = ["Ctrl", "Alt", "Shift", "Meta"].filter((modifier) => modifiers.has(modifier));
  if (!allowPrintableWithoutModifier && ordered.length === 0 && isPrintableShortcutKey(key)) {
    return null;
  }
  return [...ordered, key].join("+");
}

function normalizeShortcutCode(code: string | undefined) {
  if (!code) {
    return null;
  }
  if (/^Key[A-Z]$/.test(code)) {
    return code.slice(3);
  }
  if (/^Digit[0-9]$/.test(code)) {
    return code.slice(5);
  }
  if (/^Numpad[0-9]$/.test(code)) {
    return code.slice(6);
  }
  const namedCodes: Record<string, string> = {
    Backquote: "`",
    Backslash: "\\",
    BracketLeft: "[",
    BracketRight: "]",
    Comma: ",",
    Equal: "=",
    IntlBackslash: "\\",
    Minus: "-",
    Period: ".",
    Quote: "'",
    Semicolon: ";",
    Slash: "/",
    NumpadAdd: "+",
    NumpadDecimal: ".",
    NumpadDivide: "/",
    NumpadMultiply: "*",
    NumpadSubtract: "-",
  };
  return namedCodes[code] ?? null;
}

function shortcutContainsSequenceDelimiter(shortcut: string) {
  return /,\s+/.test(shortcut);
}

function normalizeShortcutKey(key: string) {
  if (key.length === 1) {
    return key === " " ? "Space" : key.toLocaleUpperCase();
  }
  const compact = key.replace(/\s+/g, "").toLocaleLowerCase();
  const namedKeys: Record<string, string> = {
    arrowdown: "ArrowDown",
    arrowleft: "ArrowLeft",
    arrowright: "ArrowRight",
    arrowup: "ArrowUp",
    backspace: "Backspace",
    delete: "Delete",
    del: "Delete",
    end: "End",
    enter: "Enter",
    escape: "Escape",
    esc: "Escape",
    home: "Home",
    insert: "Insert",
    ins: "Insert",
    pagedown: "PageDown",
    pageup: "PageUp",
    return: "Enter",
    space: "Space",
    spacebar: "Space",
    tab: "Tab",
  };
  if (/^f([1-9]|1[0-2])$/.test(compact)) {
    return compact.toLocaleUpperCase();
  }
  return namedKeys[compact] ?? null;
}

function isPrintableShortcutKey(key: string) {
  return key.length === 1 || key === "Space";
}

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

function formatCount(value: number) {
  return new Intl.NumberFormat(undefined, {
    maximumFractionDigits: 0,
  }).format(value);
}

function countOrNull(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function shortHash(value: string | null | undefined) {
  if (!value) {
    return "no hash";
  }
  return value.length <= 12 ? value : value.slice(0, 12);
}

function tagSearchText(tag: TagSummary) {
  return [
    tag.label,
    tag.slug,
    tag.itemCount,
    tag.pinned ? "pinned" : "",
  ].join(" ").toLocaleLowerCase();
}

function removeMarkedQueryTerms(query: string) {
  return query
    .split(/\s+/)
    .filter((term) => {
      const normalized = term.trim().toLocaleLowerCase();
      return ![
        "is:marked",
        "is:checked",
        "is:unmarked",
        "is:unchecked",
        "-is:marked",
        "-is:checked",
        "-is:unmarked",
        "-is:unchecked",
      ].includes(normalized);
    })
    .join(" ")
    .trim();
}

function appendMarkedQueryTerm(query: string, term: "is:marked" | "-is:marked") {
  const trimmed = query.trim();
  return trimmed.length === 0 ? term : `${trimmed} ${term}`;
}

function nullableTrim(value: string) {
  const trimmed = value.trim();
  return trimmed.length === 0 ? null : trimmed;
}


function metadataNotesPreview(notes: string | null, _tags: string | null) {
  return notes?.trim() ?? "";
}
function estimateHistoryRowSize(
  item: HistoryItem,
  appearance: AppSettings["appearance"],
  selected: boolean,
  viewport: { narrow: boolean; coarsePointer: boolean },
) {
  const configuredImagePreviewHeight = getImagePreviewHeight(appearance.imagePreview);
  const imagePreviewHeight = viewport.narrow
    ? Math.min(configuredImagePreviewHeight, NARROW_IMAGE_PREVIEW_MAX_HEIGHT)
    : configuredImagePreviewHeight;
  const markdownImageCount = markdownImages(item.text).length;
  if (markdownImageCount > 0) {
    return Math.min(900, 100 + markdownImageCount * imagePreviewHeight);
  }
  if (item.content_kind === "image") {
    return imagePreviewHeight + 10;
  }
  return estimateTextRowSize(item, appearance, selected, viewport);
}
function estimateTextRowSize(
  item: HistoryItem,
  appearance: AppSettings["appearance"],
  selected: boolean,
  viewport: { narrow: boolean; coarsePointer: boolean },
) {
  const densityMetrics = getDensityMetrics(appearance.density);

  const visiblePreview = item.text.trim();
  const previewLines = visiblePreview
    ? Math.min(
        appearance.textPreviewLines,
        Math.max(
          visiblePreview.split(/\r\n|\r|\n/).length,
          Math.ceil(visiblePreview.length / TEXT_PREVIEW_ESTIMATED_CHARS_PER_LINE),
        ),
      )
    : 0;
  const showDetails = appearance.itemDetails === "always" || selected;
  const metadataParts = showDetails
    ? [
        item.tags?.trim() ?? "",
        metadataNotesPreview(item.notes, item.tags),
      ].filter(Boolean)
    : [];
  const metadataLength = metadataParts.reduce((total, part) => total + part.length, 0);
  const metadataExplicitLines = metadataParts.reduce(
    (maximum, part) => Math.max(maximum, part.split(/\r\n|\r|\n/).length),
    0,
  );
  const metadataLines = metadataLength
    ? Math.max(
        metadataExplicitLines,
        Math.ceil(metadataLength / METADATA_ESTIMATED_CHARS_PER_LINE),
      )
    : 0;
  const estimatedHeight =
    densityMetrics.paddingY * 2 + FEED_ITEM_BORDER_CHROME
    + (item.title ? FEED_ITEM_TITLE_ESTIMATE : 0)
    + (
      metadataLines > 0
        ? FEED_ITEM_METADATA_VERTICAL_CHROME + metadataLines * FEED_ITEM_METADATA_LINE_HEIGHT
        : 0
    )
    + (
      previewLines > 0
        ? densityMetrics.gap + previewLines * FEED_ITEM_PREVIEW_LINE_HEIGHT
        : 0
    );
  const effectiveActionSize = appearance.actionSize === "auto" && viewport.coarsePointer
    ? 44
    : getActionSize(appearance.actionSize);
  const actionMinimumHeight =
    densityMetrics.paddingY + FEED_ITEM_ACTION_TOP_OFFSET + effectiveActionSize + 2;
  return Math.max(densityMetrics.minHeight, actionMinimumHeight, estimatedHeight);
}

function markdownImages(text: string): MarkdownImage[] {
  return markdownSegments(text)
    .filter((segment): segment is Extract<MarkdownSegment, { kind: "image" }> => segment.kind === "image")
    .map((segment) => segment.image)
    .filter((image) => image.src.length > 0);
}

function normalizeMarkdownImageSrc(src: string) {
  const trimmed = src.trim();
  if (/^[a-z]+:/i.test(trimmed) || trimmed.startsWith("/")) {
    return trimmed;
  }
  if (/^[a-z]:[\\/]/i.test(trimmed)) {
    return `file:///${trimmed.replaceAll("\\", "/")}`;
  }
  return trimmed;
}
function TextPreview({
  item,
  expanded,
  lines,
  findMatches,
  currentOrdinal,
  onToggle,
  onLayoutChange,
}: {
  item: HistoryItem;
  expanded: boolean;
  lines: AppSettings["appearance"]["textPreviewLines"];
  findMatches?: FindFieldMatches | null;
  currentOrdinal?: number | null;
  onToggle: () => void;
  onLayoutChange: () => void;
}) {
  const previewRef = useRef<HTMLPreElement>(null);
  const [overflowing, setOverflowing] = useState(false);

  useLayoutEffect(() => {
    const preview = previewRef.current;
    if (!preview || expanded) {
      return undefined;
    }
    const measure = () => {
      setOverflowing(preview.scrollHeight > Math.ceil(preview.clientHeight) + 1);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(preview);
    return () => observer.disconnect();
  }, [expanded, item.text, lines]);

  useLayoutEffect(() => {
    onLayoutChange();
  }, [expanded, item.text, overflowing]);

  const previewCharCount = Array.from(item.text).length;
  const previewContainsFullText = item.includes_content || previewCharCount >= item.text_char_count;
  const lineCount = item.text.split(/\r\n|\r|\n/).length;
  const overflowLabel = previewContainsFullText
    ? `${item.text_char_count} characters, ${lineCount} lines`
    : `${item.text_char_count} characters`;
  const overflowText = previewContainsFullText
    ? `${item.text_char_count.toLocaleString()} chars · ${lineCount.toLocaleString()} lines`
    : `${item.text_char_count.toLocaleString()} chars`;
  const previewFindMatches = findMatches && !item.includes_content && !expanded
    ? {
        ...findMatches,
        displayText: item.text,
        segments: [{
          segment: 0,
          startUtf16: 0,
          endUtf16: item.text.length,
          displayText: item.text,
        }],
        ranges: findMatches.ranges
          .filter((range) => range.startUtf16 < item.text.length)
          .map((range) => ({
            ...range,
            startUtf16: Math.min(range.startUtf16, item.text.length),
            endUtf16: Math.min(range.endUtf16, item.text.length),
          })),
      }
    : findMatches;

  return (
    <span className={`text-preview${expanded ? " is-expanded" : ""}`}>
      <pre ref={previewRef}>
        {previewFindMatches
          ? <FindHighlightedText matches={previewFindMatches} currentOrdinal={currentOrdinal ?? null} fallback={item.text} />
          : item.text}
      </pre>
      {overflowing ? (
        <span className="text-preview-overflow" aria-label={overflowLabel}>
          <span>{overflowText}</span>
          <button
            type="button"
            className="text-preview-toggle"
            aria-expanded={expanded}
            onMouseDown={(event) => {
              event.preventDefault();
              event.stopPropagation();
            }}
            onClick={(event) => {
              event.stopPropagation();
              onToggle();
            }}
          >
            {expanded ? "Show less" : "Show more"}
          </button>
        </span>
      ) : null}
    </span>
  );
}

function MarkdownPreview({
  text,
  contentMatches,
  imageAltMatches,
  currentOrdinal,
  onImageLoad,
  onImagePointerEnter,
  onImagePointerLeave,
  onZoom,
}: {
  text: string;
  contentMatches?: FindFieldMatches | null;
  imageAltMatches?: FindFieldMatches | null;
  currentOrdinal?: number | null;
  onImageLoad?: (event: SyntheticEvent<HTMLImageElement>) => void;
  onImagePointerEnter?: (
    event: ReactPointerEvent<HTMLElement>,
    source: string,
    alt: string,
  ) => void;
  onImagePointerLeave?: () => void;
  onZoom?: () => void;
}) {
  const segments = markdownSegments(
    text,
    contentMatches?.segments ?? [],
    imageAltMatches?.segments ?? [],
  );

  return (
    <span className="markdown-preview">
      {segments.map((segment, index) => {
        if (segment.kind === "image") {
          const imageSource = localPreviewImageSource(segment.image.src);
          const imageSegment = segment.canonicalSegment ?? null;
          const altMatches = imageAltMatches
            && imageSegment !== null
            ? {
                ...imageAltMatches,
                ranges: imageAltMatches.ranges.filter((range) => range.segment === imageSegment),
                segments: imageAltMatches.segments.filter((candidate) => candidate.segment === imageSegment),
                displayText: imageAltMatches.segments.find((candidate) => candidate.segment === imageSegment)?.displayText
                  ?? segment.image.alt,
              }
            : null;
          return (
            <span
              className={`markdown-image-frame${altMatches?.ranges.length ? " has-find-alt" : ""}`}
              key={`${segment.image.src}-${index}`}
              onPointerEnter={imageSource ? (event) =>
                onImagePointerEnter?.(event, imageSource, segment.image.alt) : undefined}
              onPointerLeave={imageSource ? onImagePointerLeave : undefined}
            >
              {imageSource ? (
                <>
                  <img
                    draggable={false}
                    src={imageSource}
                    alt={segment.image.alt}
                    onLoad={onImageLoad}
                  />
                  {onZoom ? (
                    <UiTooltip label="Zoom image">
                      <UiIconButton
                        type="button"
                        className="image-zoom-button"
                        aria-label="Zoom image"
                        onMouseDown={(event) => {
                          event.preventDefault();
                          event.stopPropagation();
                        }}
                        onClick={(event) => {
                          event.preventDefault();
                          event.stopPropagation();
                          onZoom();
                        }}
                        onDoubleClick={(event) => {
                          event.preventDefault();
                          event.stopPropagation();
                        }}
                      >
                        <ZoomIn size={16} strokeWidth={2.2} aria-hidden="true" />
                      </UiIconButton>
                    </UiTooltip>
                  ) : null}
                </>
              ) : (
                <span className="item-preview-remote-media">
                  Remote image blocked{!altMatches?.ranges.length && segment.image.alt ? `: ${segment.image.alt}` : ""}
                </span>
              )}
              {altMatches?.ranges.length ? (
                <span className="markdown-image-alt" aria-label={`Image alt: ${segment.image.alt}`}>
                  <FindHighlightedText
                    matches={altMatches}
                    currentOrdinal={currentOrdinal ?? null}
                    fallback={segment.image.alt}
                  />
                </span>
              ) : null}
            </span>
          );
        }
        const contentSegment = segment.canonicalSegment ?? null;
        const contentSegmentMatches = contentMatches
          && contentSegment !== null
          ? {
              ...contentMatches,
              ranges: contentMatches.ranges.filter((range) => range.segment === contentSegment),
              segments: contentMatches.segments.filter((candidate) => candidate.segment === contentSegment),
              displayText: contentMatches.segments.find((candidate) => candidate.segment === contentSegment)?.displayText
                ?? segment.text,
            }
          : null;
        return (
          <span className="markdown-text-preview" key={`text-${index}`}>
            {contentSegmentMatches
              ? <FindHighlightedText
                  matches={contentSegmentMatches}
                  currentOrdinal={currentOrdinal ?? null}
                  className="markdown-find-content"
                  fallback={segment.text}
                />
              : segment.text}
          </span>
        );
      })}
    </span>
  );
}

function markdownSegments(
  text: string,
  canonicalSegments: FindFieldMatches["segments"] = [],
  canonicalImageSegments: FindFieldMatches["segments"] = [],
): MarkdownSegment[] {
  const rawSegments: MarkdownSegment[] = [];
  const definitions = markdownReferenceDefinitionsForUi(text);
  let cursor = 0;
  let textStart = 0;
  while (cursor < text.length) {
    const definition = markdownReferenceDefinitionAt(text, cursor);
    if (definition) {
      if (cursor > textStart) {
        rawSegments.push({ kind: "text", text: text.slice(textStart, cursor) });
      }
      cursor = definition.end;
      textStart = cursor;
      continue;
    }

    const image = markdownImageAt(text, cursor, definitions);
    if (image) {
      if (cursor > textStart) {
        rawSegments.push({ kind: "text", text: text.slice(textStart, cursor) });
      }
      rawSegments.push({ kind: "image", image: image.image });
      cursor = image.end;
      textStart = cursor;
      continue;
    }

    const codePoint = text.codePointAt(cursor);
    if (codePoint === undefined) {
      break;
    }
    cursor += String.fromCodePoint(codePoint).length;
  }
  if (textStart < text.length) {
    rawSegments.push({ kind: "text", text: text.slice(textStart) });
  }
  if (canonicalSegments.length === 0 && canonicalImageSegments.length === 0) {
    return rawSegments;
  }

  const mappedSegments: MarkdownSegment[] = [];
  let canonicalIndex = 0;
  let canonicalImageIndex = 0;
  for (const segment of rawSegments) {
    if (segment.kind === "image") {
      mappedSegments.push({
        ...segment,
        canonicalSegment: canonicalImageSegments[canonicalImageIndex]?.segment,
      });
      canonicalImageIndex += 1;
      continue;
    }
    const assigned: MarkdownSegment[] = [];
    const projectedText = projectMarkdownDisplayText(segment.text);
    let searchCursor = 0;
    while (canonicalIndex < canonicalSegments.length) {
      const canonical = canonicalSegments[canonicalIndex];
      if (!canonical.displayText) {
        canonicalIndex += 1;
        continue;
      }
      const matchIndex = projectedText.indexOf(canonical.displayText, searchCursor);
      if (matchIndex < 0) {
        break;
      }
      assigned.push({
        kind: "text",
        text: canonical.displayText,
        canonicalSegment: canonical.segment,
      });
      canonicalIndex += 1;
      searchCursor = matchIndex + canonical.displayText.length;
    }
    if (assigned.length > 0) {
      mappedSegments.push(...assigned);
    } else {
      mappedSegments.push(segment);
    }
  }
  return mappedSegments;
}

type MarkdownReferenceDefinition = {
  label: string;
  src: string;
  end: number;
};

type MarkdownImageProjection = {
  image: MarkdownImage;
  end: number;
};

function markdownReferenceDefinitionsForUi(source: string) {
  const definitions = new Map<string, string>();
  let cursor = 0;
  while (cursor < source.length) {
    const definition = markdownReferenceDefinitionAt(source, cursor);
    if (definition) {
      definitions.set(markdownReferenceLabelKey(definition.label), definition.src);
      cursor = definition.end;
      continue;
    }
    const newline = source.indexOf("\n", cursor);
    cursor = newline < 0 ? source.length : newline + 1;
  }
  return definitions;
}

function markdownReferenceDefinitionAt(source: string, cursor: number): MarkdownReferenceDefinition | null {
  if (cursor > 0 && source[cursor - 1] !== "\n") {
    return null;
  }
  let labelStart = cursor;
  let indentation = 0;
  while (labelStart < source.length && indentation < 4 && (source[labelStart] === " " || source[labelStart] === "\t")) {
    labelStart += 1;
    indentation += 1;
  }
  if (indentation > 3 || source[labelStart] !== "[") {
    return null;
  }
  const labelEnd = markdownClosingBracket(source, labelStart + 1);
  if (labelEnd === null) {
    return null;
  }
  let colon = labelEnd + 1;
  while (colon < source.length && /\s/.test(source[colon] ?? "")) {
    colon += 1;
  }
  if (source[colon] !== ":") {
    return null;
  }
  const newline = source.indexOf("\n", colon + 1);
  const lineEnd = newline < 0 ? source.length : newline;
  const rawDestination = source.slice(colon + 1, lineEnd).trim();
  return {
    label: source.slice(labelStart + 1, labelEnd),
    src: markdownReferenceDestination(rawDestination),
    end: newline < 0 ? source.length : newline + 1,
  };
}

function markdownReferenceDestination(value: string) {
  const trimmed = value.trim();
  if (!trimmed) {
    return "";
  }
  if (trimmed.startsWith("<")) {
    const close = trimmed.indexOf(">");
    return normalizeMarkdownImageSrc(close < 0 ? trimmed : trimmed.slice(1, close));
  }
  return normalizeMarkdownImageSrc(trimmed.split(/\s+/, 1)[0] ?? "");
}

function markdownReferenceLabelKey(value: string) {
  return value.replace(/\s+/g, " ").trim().toLocaleLowerCase();
}

function markdownImageAt(
  source: string,
  cursor: number,
  definitions: Map<string, string>,
): MarkdownImageProjection | null {
  if (!source.startsWith("![", cursor)) {
    return null;
  }
  const labelStart = cursor + 2;
  const labelEnd = markdownClosingBracket(source, labelStart);
  if (labelEnd === null) {
    return null;
  }
  const alt = source.slice(labelStart, labelEnd);
  const afterLabel = labelEnd + 1;
  let end = afterLabel;
  let src = "";
  if (source[afterLabel] === "(") {
    const destinationEnd = markdownDestinationEnd(source, afterLabel + 1);
    if (destinationEnd === null) {
      return null;
    }
    src = markdownReferenceDestination(source.slice(afterLabel + 1, destinationEnd));
    end = destinationEnd + 1;
  } else if (source[afterLabel] === "[") {
    const referenceEnd = markdownClosingBracket(source, afterLabel + 1);
    if (referenceEnd === null) {
      return null;
    }
    const reference = source.slice(afterLabel + 1, referenceEnd);
    src = definitions.get(markdownReferenceLabelKey(reference || alt)) ?? "";
    end = referenceEnd + 1;
  } else {
    src = definitions.get(markdownReferenceLabelKey(alt)) ?? "";
    end = labelEnd + 1;
  }
  if (!src) {
    return null;
  }
  return {
    image: {
      alt,
      src,
      raw: source.slice(cursor, end),
    },
    end,
  };
}

function projectMarkdownDisplayText(source: string): string {
  let visible = "";
  let cursor = 0;
  let lineStart = true;

  while (cursor < source.length) {
    if (source.startsWith("<!--", cursor)) {
      const end = source.indexOf("-->", cursor + 4);
      if (end < 0) {
        break;
      }
      cursor = end + 3;
      lineStart = false;
      continue;
    }

    if (source.startsWith("```", cursor)) {
      const closeOffset = source.indexOf("```", cursor + 3);
      if (closeOffset < 0) {
        break;
      }
      const afterOpen = cursor + 3;
      const newline = source.indexOf("\n", afterOpen);
      const bodyStart = newline >= 0 && newline < closeOffset ? newline + 1 : afterOpen;
      visible += source.slice(bodyStart, closeOffset);
      cursor = closeOffset + 3;
      lineStart = false;
      continue;
    }

    if (source.startsWith("![", cursor)) {
      const imageEnd = markdownConstructEnd(source, cursor + 2);
      if (imageEnd !== null) {
        cursor = imageEnd;
        lineStart = false;
        continue;
      }
    }

    if (source[cursor] === "[") {
      const link = markdownLinkProjection(source, cursor);
      if (link) {
        visible += projectMarkdownDisplayText(source.slice(link.labelStart, link.labelEnd));
        cursor = link.end;
        lineStart = false;
        continue;
      }
    }

    const codePoint = source.codePointAt(cursor);
    if (codePoint === undefined) {
      break;
    }
    const character = String.fromCodePoint(codePoint);
    const next = cursor + character.length;

    if (character === "<" && /^[a-zA-Z/!?]/.test(source[next] ?? "")) {
      const tagEnd = source.indexOf(">", next);
      if (tagEnd < 0) {
        break;
      }
      cursor = tagEnd + 1;
      lineStart = false;
      continue;
    }
    if (character === "\\" && next < source.length) {
      const escapedCodePoint = source.codePointAt(next);
      if (escapedCodePoint !== undefined) {
        const escaped = String.fromCodePoint(escapedCodePoint);
        visible += escaped;
        cursor = next + escaped.length;
        lineStart = false;
        continue;
      }
    }
    if (character === "*" || character === "~" || character === "`") {
      cursor = next;
      lineStart = false;
      continue;
    }
    if (lineStart && (character === "#" || character === ">" || character === "-" || character === "+")) {
      cursor = next;
      while (cursor < source.length && /[ \t]/.test(source[cursor] ?? "")) {
        cursor += 1;
      }
      lineStart = false;
      continue;
    }
    if (character === "\r" && source[next] === "\n") {
      cursor = next;
      continue;
    }
    visible += character;
    cursor = next;
    lineStart = character === "\n";
  }

  return visible;
}

function markdownConstructEnd(source: string, labelStart: number): number | null {
  const labelEnd = markdownClosingBracket(source, labelStart);
  if (labelEnd === null) {
    return null;
  }
  const afterLabel = labelEnd + 1;
  if (source[afterLabel] === "(") {
    const destinationEnd = markdownDestinationEnd(source, afterLabel + 1);
    return destinationEnd === null ? null : destinationEnd + 1;
  }
  return null;
}

function markdownLinkProjection(source: string, cursor: number) {
  const labelStart = cursor + 1;
  const labelEnd = markdownClosingBracket(source, labelStart);
  if (labelEnd === null) {
    return null;
  }
  const afterLabel = labelEnd + 1;
  if (source[afterLabel] !== "(") {
    return null;
  }
  const destinationEnd = markdownDestinationEnd(source, afterLabel + 1);
  if (destinationEnd === null) {
    return null;
  }
  return { labelStart, labelEnd, end: destinationEnd + 1 };
}

function markdownClosingBracket(source: string, start: number): number | null {
  let depth = 0;
  let cursor = start;
  while (cursor < source.length) {
    const codePoint = source.codePointAt(cursor);
    if (codePoint === undefined) {
      return null;
    }
    const character = String.fromCodePoint(codePoint);
    const next = cursor + character.length;
    if (character === "\\" && next < source.length) {
      const escapedCodePoint = source.codePointAt(next);
      cursor = escapedCodePoint === undefined
        ? next
        : next + String.fromCodePoint(escapedCodePoint).length;
      continue;
    }
    if (character === "[") {
      depth += 1;
    } else if (character === "]") {
      if (depth === 0) {
        return cursor;
      }
      depth -= 1;
    }
    cursor = next;
  }
  return null;
}

function markdownDestinationEnd(source: string, start: number): number | null {
  let depth = 0;
  let cursor = start;
  while (cursor < source.length) {
    const codePoint = source.codePointAt(cursor);
    if (codePoint === undefined) {
      return null;
    }
    const character = String.fromCodePoint(codePoint);
    const next = cursor + character.length;
    if (character === "\\" && next < source.length) {
      const escapedCodePoint = source.codePointAt(next);
      cursor = escapedCodePoint === undefined
        ? next
        : next + String.fromCodePoint(escapedCodePoint).length;
      continue;
    }
    if (character === "(") {
      depth += 1;
    } else if (character === ")") {
      if (depth === 0) {
        return cursor;
      }
      depth -= 1;
    }
    cursor = next;
  }
  return null;
}

const rootElement = document.getElementById("root")!;
const root = ((window as Window & { __copicuRoot?: Root }).__copicuRoot ??=
  createRoot(rootElement));

root.render(
  <StrictMode>
    <MantineProvider
      theme={copicuMantineTheme}
      defaultColorScheme="auto"
      deduplicateInlineStyles
    >
      <RenderCrashBoundary>
        {IS_UI_HOST_WINDOW || IS_NOTIFICATIONS_WINDOW || IS_SETTINGS_WINDOW || IS_AI_OUTPUT_WINDOW || IS_ASSISTANT_WINDOW || IS_METADATA_WINDOW || IS_ITEM_PREVIEW_WINDOW || IS_WHICHKEY_WINDOW ? (
          <Suspense fallback={<LoadingSpinner />}>
            {IS_UI_HOST_WINDOW ? (
              <LazyUiHostApp />
            ) : IS_NOTIFICATIONS_WINDOW ? (
              <LazyNotificationsApp />
            ) : IS_SETTINGS_WINDOW ? (
              <LazySettingsWindowApp />
            ) : IS_AI_OUTPUT_WINDOW ? (
              <LazyAiOutputWindowApp />
            ) : IS_ASSISTANT_WINDOW ? (
              <LazyAssistantWindowApp />
            ) : IS_METADATA_WINDOW ? (
              <LazyMetadataWindowApp />
            ) : IS_ITEM_PREVIEW_WINDOW ? (
              <LazyItemPreviewWindowApp />
            ) : (
              <LazyWhichKeyWindowApp />
            )}
          </Suspense>
        ) : (
          <App />
        )}
      </RenderCrashBoundary>
    </MantineProvider>
  </StrictMode>,
);

