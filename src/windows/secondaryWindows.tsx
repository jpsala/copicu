import {
  type FormEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Menu, Tabs } from "@mantine/core";
import { invoke } from "@tauri-apps/api/core";
import { emit, listen, type Event } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { open as openDialog } from "@tauri-apps/plugin-dialog";
import Keyboard from "lucide-react/dist/esm/icons/keyboard.mjs";
import Pin from "lucide-react/dist/esm/icons/pin.mjs";
import PinOff from "lucide-react/dist/esm/icons/pin-off.mjs";
import Plus from "lucide-react/dist/esm/icons/plus.mjs";
import Search from "lucide-react/dist/esm/icons/search.mjs";
import Terminal from "lucide-react/dist/esm/icons/terminal.mjs";
import Trash2 from "lucide-react/dist/esm/icons/trash-2.mjs";
import X from "lucide-react/dist/esm/icons/x.mjs";
import {
  applyCopicuAppearance,
  THEME_PRESET_SEARCH_TEXT,
} from "../themeCatalog";
import type {
  ActionContext,
  ActionDefinition,
  ActionRunResult,
  ActionTrigger,
  ActivateItemRequest,
  ActiveScenarioSession,
  ClipKind,
  CreateScenarioFromQueryRequest,
  CreateTagRequest,
  EnrichmentApplyMode,
  EnterAction,
  MarkdownOutputPayload,
  RunActionRequest,
  SetHistoryItemsMarkedRequest,
  SetHistoryQueryMarkedRequest,
  SavedHistoryView,
  CreateSavedHistoryViewRequest,
  Scenario,
  UpdateSavedHistoryViewRequest,
  UpdateScenarioFromQueryRequest,
  TagSummary,
  ToastItem,
  ToastOptions,
  UiHostRequest,
  UpdateTagConfigRequest,
} from "../shared/contracts";
import {
  DEFAULT_SETTINGS,
  EDITOR_FONT_OPTIONS,
  EDITOR_LINE_HEIGHT_OPTIONS,
  editorFontStack,
  editorLineHeightValue,
  normalizeSettings,
  type AppSettings,
  type EditorFontFamily,
  type EditorLineHeight,
  type SearchTriggerMode,
} from "../shared/settings";
import {
  UiAlert,
  UiBadge,
  UiButton,
  UiIconButton,
  UiKbd,
  UiLoader,
  UiNumberInput,
  UiPaper,
  UiSelect,
  UiSwitch,
  UiTextInput,
  UiTextarea,
  UiTooltip,
} from "../ui/controls";
import { AppearanceSettingsControl } from "../ui/AppearanceSettingsControl";
import { ShortcutBadge } from "../ui/ShortcutBadge";
import { SearchScopeEditor } from "../ui/SearchScopeEditor";
import { CustomWindowFrame } from "../ui/window/CustomWindowFrame";
import { ToastStack } from "../ui/ToastStack";
import { SavedHistoryViews } from "./SavedHistoryViews";
import { Scenarios } from "./Scenarios";
import { SharedClipboardSettings } from "../ui/SharedClipboardSettings";
import { ExportNamingSettings } from "../ui/ExportNamingSettings";
import { AiModelSelect } from "../ui/AiModelSelect";
import { SharedClipboardFeed } from "../ui/SharedClipboardFeed";
import { checkDownloadInstallAndRelaunch, checkForAvailableUpdate, type AutoUpdateStatus } from "../autoUpdate";


type HistoryItem = {
  id: number;
  content_kind: "text" | string;
  text: string;
  preview_text: string;
  text_char_count: number;
  mime_primary: string | null;
  thumbnail_data_url: string | null;
  created_at_unix_ms: number;
  last_used_at_unix_ms: number | null;
  use_count: number;
  content_hash: string;
  title: string | null;
  notes: string | null;
  is_marked: boolean;
  is_inbox: boolean;
  inbox_at_unix_ms: number | null;
};


type HotkeyNormalizationResult = {
  normalized: string | null;
  valid: boolean;
  error: string | null;
};

type NativeShortcutStatus = {
  label: string;
  registered: boolean;
  supported: boolean;
  error: string | null;
};

type AppShortcutStatus = {
  picker: NativeShortcutStatus;
  inbox: NativeShortcutStatus;
  pasteNext: NativeShortcutStatus;
  pin: NativeShortcutStatus;
  externalEditor: NativeShortcutStatus;
};

type AutostartStatus = {
  supported: boolean;
  enabled: boolean;
  reason: string | null;
};

type ExternalEditorCandidate = {
  id: string;
  name: string;
  path: string;
  configured: boolean;
};


type AppAboutInfo = {
  name: string;
  version: string;
  description: string;
  target: string;
};

const DEFAULT_TOAST_DURATION_MS = 3600;
const STICKY_TOAST_DURATION_MS = 0;
const UI_HOST_WINDOW_LABEL = "ui-host";
const SETTINGS_WINDOW_LABEL = "settings";
const AI_OUTPUT_WINDOW_LABEL = "ai-output";
const UI_HOST_REQUEST_EVENT = "copicu://ui-host/request";
const AI_OUTPUT_OPEN_EVENT = "copicu://ai-output/open";
const SETTINGS_UPDATED_EVENT = "copicu://settings/updated";
const SETTINGS_FOCUS_SECTION_EVENT = "copicu://settings/focus-section";
const PICKER_FILTER_EVENT = "copicu://picker/filter";
const SCENARIO_SESSION_CHANGED_EVENT = "copicu://scenario/session-changed";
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

function isSubmitShortcut(event: ReactKeyboardEvent<HTMLElement> | globalThis.KeyboardEvent) {
  return (event.ctrlKey || event.metaKey) && event.key === "Enter";
}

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

function nullableTrim(value: string) {
  const trimmed = value.trim();
  return trimmed.length === 0 ? null : trimmed;
}


function updateStatusMessage(status: AutoUpdateStatus | null) {
  if (!status) {
    return "No update check has run in this window.";
  }
  switch (status.phase) {
    case "checking":
      return "Checking GitHub Releases for a signed update…";
    case "idle":
      return status.message;
    case "available":
      return `Version ${status.version} is available.`;
    case "downloading": {
      const total = status.contentLength ? ` / ${Math.round(status.contentLength / 1024)} KB` : "";
      return `Downloading ${status.version}: ${Math.round(status.downloadedBytes / 1024)} KB${total}.`;
    }
    case "installing":
      return `Installing version ${status.version}…`;
    case "relaunching":
      return `Relaunching into version ${status.version}…`;
  }
}


function setHistoryItemsMarked(request: SetHistoryItemsMarkedRequest) {
  return invoke("set_history_items_marked", { request });
}

function setHistoryQueryMarked(request: SetHistoryQueryMarkedRequest) {
  return invoke("set_history_query_marked", { request });
}

function listActions() {
  return invoke<ActionDefinition[]>("list_actions");
}

function getAppAboutInfo() {
  return invoke<AppAboutInfo>("get_app_about_info");
}

function getAppShortcutStatus() {
  return invoke<AppShortcutStatus>("get_app_shortcut_status");
}

function getAutostartStatus() {
  return invoke<AutostartStatus>("get_autostart_status");
}

function settingsWithEffectiveAutostart(settings: AppSettings, status: AutostartStatus | null) {
  if (!status?.supported) {
    return settings;
  }
  return {
    ...settings,
    general: {
      ...settings.general,
      launchOnStartup: status.enabled,
    },
  };
}

function editScriptsInVscode() {
  return invoke("edit_scripts_in_vscode");
}

function editScriptInVscode(path: string) {
  return invoke("edit_script_in_vscode", { path });
}

function refreshScriptActionCache() {
  return invoke<ActionDefinition[]>("refresh_script_action_cache");
}

function listTags() {
  return invoke<TagSummary[]>("list_tags");
}

function listSavedHistoryViews() {
  return invoke<SavedHistoryView[]>("list_saved_history_views");
}

function createSavedHistoryView(request: CreateSavedHistoryViewRequest) {
  return invoke<SavedHistoryView>("create_saved_history_view", { request });
}

function updateSavedHistoryView(request: UpdateSavedHistoryViewRequest) {
  return invoke<SavedHistoryView>("update_saved_history_view", { request });
}

function deleteSavedHistoryView(id: number) {
  return invoke<void>("delete_saved_history_view", { id });
}

function openSavedHistoryView(id: number) {
  return invoke<void>("open_saved_history_view", { id });
}

function listScenarios() {
  return invoke<Scenario[]>("list_scenarios");
}

function createScenarioFromQuery(request: CreateScenarioFromQueryRequest) {
  return invoke<Scenario>("create_scenario_from_query", { request });
}

function updateScenarioFromQuery(request: UpdateScenarioFromQueryRequest) {
  return invoke<Scenario>("update_scenario_from_query", { request });
}

function deleteScenario(id: number) {
  return invoke<void>("delete_scenario", { id });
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

function createTag(request: CreateTagRequest) {
  return invoke<TagSummary>("create_tag", { request });
}

function updateTagConfig(request: UpdateTagConfigRequest) {
  return invoke<TagSummary>("update_tag_config", { request });
}

function deleteTag(id: number) {
  return invoke<void>("delete_tag", { id });
}



function countMarkedHistoryItems() {
  return invoke<number>("count_marked_history_items");
}

function runHostAction(request: RunActionRequest) {
  return invoke<ActionRunResult>("run_action", { request });
}

function normalizeHotkeySequence(input: string) {
  return invoke<HotkeyNormalizationResult>("normalize_hotkey_sequence", { input });
}

function openSettingsWindow() {
  return invoke("open_settings_window");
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

type RendererDiagnosticMode = "off" | "errors" | "debug";
type RendererDiagnosticLevel = "error" | "debug";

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
  return invoke("record_renderer_diagnostic", {
    event,
    detail: detail ?? null,
  }).catch((error) => {
    console.warn("renderer diagnostic failed", error);
  });
}

function resolveUiHostRequest(id: string, value: unknown) {
  return invoke("resolve_ui_host_request", {
    request: {
      id,
      value,
    },
  });
}

function pendingUiHostRequest() {
  return invoke<UiHostRequest | null>("pending_ui_host_request");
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

const IS_UI_HOST_WINDOW = currentWindowLabel() === UI_HOST_WINDOW_LABEL;
const IS_SETTINGS_WINDOW = currentWindowLabel() === SETTINGS_WINDOW_LABEL;
const IS_AI_OUTPUT_WINDOW = currentWindowLabel() === AI_OUTPUT_WINDOW_LABEL;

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

function createDeferred<T>() {
  let resolve!: (value: T | PromiseLike<T>) => void;
  const promise = new Promise<T>((nextResolve) => {
    resolve = nextResolve;
  });
  return { promise, resolve };
}


export function SettingsWindowApp() {
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const persistedSettingsRef = useRef(DEFAULT_SETTINGS);
  const confirmedAppearanceRef = useRef(DEFAULT_SETTINGS.appearance);
  const appearanceWriteQueueRef = useRef<Promise<void>>(Promise.resolve());
  const appearanceVersionRef = useRef(0);
  const confirmedAppearanceVersionRef = useRef(0);
  const settingsRevisionRef = useRef(0);
  const settingsHydrationRef = useRef(createDeferred<void>());
  const settingsHydrationErrorRef = useRef<unknown>(null);
  const [draft, setDraft] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [query, setQuery] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [actionDefinitions, setActionDefinitions] = useState<ActionDefinition[]>([]);
  const [shortcutStatus, setShortcutStatus] = useState<AppShortcutStatus | null>(null);
  const [autostartStatus, setAutostartStatus] = useState<AutostartStatus | null>(null);
  const [appInfo, setAppInfo] = useState<AppAboutInfo | null>(null);
  const [updateStatus, setUpdateStatus] = useState<AutoUpdateStatus | null>(null);
  const [updaterAction, setUpdaterAction] = useState<"idle" | "checking" | "updating">("idle");
  const [tags, setTags] = useState<TagSummary[]>([]);
  const [tagsLoading, setTagsLoading] = useState(false);
  const [savedViews, setSavedViews] = useState<SavedHistoryView[]>([]);
  const [savedViewsLoading, setSavedViewsLoading] = useState(false);
  const [scenarios, setScenarios] = useState<Scenario[]>([]);
  const [scenariosLoading, setScenariosLoading] = useState(false);
  const [activeScenarioSession, setActiveScenarioSession] = useState<ActiveScenarioSession | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const nextToastIdRef = useRef(1);

  const actionSummary = useMemo(() => {
    const builtinCount = actionDefinitions.filter((action) => action.source === "builtin").length;
    const scriptCount = actionDefinitions.filter((action) => action.source === "script").length;
    const diagnosticCount = actionDefinitions.reduce(
      (count, action) => count + action.diagnostics.length,
      0,
    );
    return { builtinCount, scriptCount, diagnosticCount };
  }, [actionDefinitions]);
  const scriptActions = useMemo(
    () => actionDefinitions.filter((action) => action.source === "script"),
    [actionDefinitions],
  );
  const tagSummary = useMemo(() => {
    const pinnedCount = tags.filter((tag) => tag.pinned).length;
    const itemCount = tags.reduce((count, tag) => count + tag.itemCount, 0);
    return { pinnedCount, itemCount };
  }, [tags]);

  const dismissToast = useCallback((id: number) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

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

      setToasts((current) => [...current, toast]);
      if (durationMs > 0) {
        window.setTimeout(() => dismissToast(id), durationMs);
      }
    },
    [dismissToast],
  );

  const saveAppearance = useCallback((appearance: AppSettings["appearance"]) => {
    const version = ++appearanceVersionRef.current;
    setError(null);
    setSettings((current) => ({ ...current, appearance }));
    setDraft((current) => ({ ...current, appearance }));

    const writeAppearance = async () => {
      try {
        await settingsHydrationRef.current.promise;
        if (settingsHydrationErrorRef.current) {
          throw settingsHydrationErrorRef.current;
        }
        const nextSettings = normalizeSettings(await invoke<AppSettings>("update_settings", {
          settings: {
            ...persistedSettingsRef.current,
            appearance,
          },
        }));
        persistedSettingsRef.current = nextSettings;
        confirmedAppearanceRef.current = nextSettings.appearance;
        confirmedAppearanceVersionRef.current = version;
        const isLatest = version === appearanceVersionRef.current;
        setSettings((current) => ({
          ...nextSettings,
          appearance: isLatest ? nextSettings.appearance : current.appearance,
        }));
        setDraft((current) => ({
          ...current,
          appearance: isLatest ? nextSettings.appearance : current.appearance,
        }));
        if (isTauriRuntime()) {
          await emit(SETTINGS_UPDATED_EVENT, nextSettings);
        }
      } catch (saveError) {
        if (version !== appearanceVersionRef.current) return;
        confirmedAppearanceVersionRef.current = version;
        const message = `Appearance couldn't be saved. Try the change again. ${String(saveError)}`;
        const confirmedAppearance = confirmedAppearanceRef.current;
        setSettings((current) => ({ ...current, appearance: confirmedAppearance }));
        setDraft((current) => ({ ...current, appearance: confirmedAppearance }));
        setError(message);
        pushToast({
          title: "Appearance not saved",
          message,
          tone: "danger",
          durationMs: STICKY_TOAST_DURATION_MS,
        });
      }
    };

    appearanceWriteQueueRef.current = appearanceWriteQueueRef.current.then(
      writeAppearance,
      writeAppearance,
    );
  }, [pushToast]);

  const waitForAppearanceWrites = useCallback(async () => {
    let pending = appearanceWriteQueueRef.current;
    await pending;
    while (pending !== appearanceWriteQueueRef.current) {
      pending = appearanceWriteQueueRef.current;
      await pending;
    }
  }, []);

  const closeWindow = useCallback(() => {
    setDraft((current) => ({
      ...persistedSettingsRef.current,
      appearance: current.appearance,
    }));
    if (isTauriRuntime()) {
      void closeSettingsWindow();
    }
  }, []);

  const saveSettings = useCallback(async () => {
    try {
      await waitForAppearanceWrites();
      setError(null);
      const nextSettings = normalizeSettings(await invoke<AppSettings>("update_settings", {
        settings: {
          ...draft,
          appearance: persistedSettingsRef.current.appearance,
        },
      }));
      const nextAutostartStatus = await getAutostartStatus().catch(() => null);
      const effectiveSettings = settingsWithEffectiveAutostart(nextSettings, nextAutostartStatus);
      persistedSettingsRef.current = effectiveSettings;
      confirmedAppearanceRef.current = effectiveSettings.appearance;
      setAutostartStatus(nextAutostartStatus);
      setSettings(effectiveSettings);
      setDraft(effectiveSettings);
      setShortcutStatus(await getAppShortcutStatus());
      if (isTauriRuntime()) {
        await emit(SETTINGS_UPDATED_EVENT, nextSettings);
        await closeSettingsWindow();
      }
    } catch (saveError) {
      setError(String(saveError));
    }
  }, [draft, waitForAppearanceWrites]);

  const applyExternalEditorShortcut = useCallback(async (shortcut: string) => {
    setDraft((current) => ({
      ...current,
      picker: {
        ...current.picker,
        externalEditorShortcut: shortcut,
      },
    }));
    try {
      setError(null);
      const persisted = normalizeSettings(await invoke<AppSettings>(
        "set_external_editor_shortcut",
        { shortcut },
      ));
      persistedSettingsRef.current = {
        ...persistedSettingsRef.current,
        picker: {
          ...persistedSettingsRef.current.picker,
          externalEditorShortcut: persisted.picker.externalEditorShortcut,
        },
      };
      setSettings((current) => ({
        ...current,
        picker: {
          ...current.picker,
          externalEditorShortcut: persisted.picker.externalEditorShortcut,
        },
      }));
      setDraft((current) => ({
        ...current,
        picker: {
          ...current.picker,
          externalEditorShortcut: persisted.picker.externalEditorShortcut,
        },
      }));
      setShortcutStatus(await getAppShortcutStatus());
      pushToast({
        title: "External editor shortcut",
        message: persisted.picker.externalEditorShortcut
          ? `${persisted.picker.externalEditorShortcut} is registered and ready.`
          : "Global shortcut disabled.",
        tone: "success",
      });
    } catch (applyError) {
      const message = String(applyError);
      setDraft((current) => ({
        ...current,
        picker: {
          ...current.picker,
          externalEditorShortcut: settings.picker.externalEditorShortcut,
        },
      }));
      setError(message);
      setShortcutStatus(await getAppShortcutStatus().catch(() => null));
      pushToast({
        title: "External editor shortcut failed",
        message,
        tone: "danger",
        durationMs: STICKY_TOAST_DURATION_MS,
      });
    }
  }, [pushToast, settings.picker.externalEditorShortcut]);

  const runStandaloneScriptAction = useCallback(
    async (action: ActionDefinition) => {
      const trigger: ActionTrigger = action.triggers.includes("devRun")
        ? "devRun"
        : "commandPalette";
      if (!actionRunnableForTrigger(action, trigger, [])) {
        setError(`${action.title} cannot run without picker selection.`);
        return;
      }

      try {
        setError(null);
        const result = await runHostAction({
          actionId: action.id,
          context: {
            trigger,
            shortcut: null,
            activeItemId: null,
            currentItemId: null,
            selectedItemIds: [],
            view: null,
          },
        });

        const resultToasts = result.toasts ?? [];
        if (resultToasts.length > 0) {
          resultToasts.forEach((toast) => pushToast(toast));
        }
        if (result.status === "failed") {
          throw new Error(result.message);
        }
        if (resultToasts.length === 0) {
          pushToast({
            title: action.title,
            message: result.message,
            tone: "success",
          });
        }
      } catch (runError) {
        const message = String(runError);
        setError(message);
        pushToast({
          title: `${action.title} failed`,
          message,
          tone: "danger",
          durationMs: STICKY_TOAST_DURATION_MS,
        });
      }
    },
    [pushToast],
  );

  const checkForUpdatesNow = useCallback(async () => {
    if (updaterAction !== "idle") {
      return;
    }
    setUpdaterAction("checking");
    setError(null);
    try {
      const update = await checkForAvailableUpdate({
        onStatus: (status) => setUpdateStatus(status),
      });
      pushToast(
        update
          ? {
              title: "Update available",
              message: `Version ${update.version} is available. Install it now when you're ready.`,
              tone: "success",
            }
          : {
              title: "Copicu is up to date",
              message: appInfo ? `Current version: ${appInfo.version}` : "No update is available.",
              tone: "success",
            },
      );
    } catch (updateError) {
      const message = String(updateError);
      setError(message);
      setUpdateStatus({ phase: "idle", message });
      pushToast({
        title: "Update check failed",
        message,
        tone: "danger",
        durationMs: STICKY_TOAST_DURATION_MS,
      });
    } finally {
      setUpdaterAction("idle");
    }
  }, [appInfo, pushToast, updaterAction]);

  const updateNow = useCallback(async () => {
    if (updaterAction !== "idle") {
      return;
    }
    setUpdaterAction("updating");
    setError(null);
    try {
      await checkDownloadInstallAndRelaunch({
        onStatus: (status) => setUpdateStatus(status),
      });
    } catch (updateError) {
      const message = String(updateError);
      setError(message);
      setUpdateStatus({ phase: "idle", message });
      pushToast({
        title: "Update failed",
        message,
        tone: "danger",
        durationMs: STICKY_TOAST_DURATION_MS,
      });
    } finally {
      setUpdaterAction("idle");
    }
  }, [pushToast, updaterAction]);

  const refreshSavedViews = useCallback(async () => {
    setSavedViewsLoading(true);
    try {
      setSavedViews((await listSavedHistoryViews()) ?? []);
      setError(null);
    } catch (loadError) {
      setError(String(loadError));
      throw loadError;
    } finally {
      setSavedViewsLoading(false);
    }
  }, []);

  const createSettingsSavedView = useCallback(async (draft: { title: string; query: string; hotkey: string; pinned: boolean; captureTags: string[] }) => {
    try {
      await createSavedHistoryView({
        title: draft.title,
        query: draft.query,
        hotkey: nullableTrim(draft.hotkey),
        captureTags: draft.captureTags,
      });
      await refreshSavedViews();
    } catch (saveError) { setError(String(saveError)); throw saveError; }
  }, [refreshSavedViews]);

  const updateSettingsSavedView = useCallback(async (id: number, draft: { title: string; query: string; hotkey: string; pinned: boolean; captureTags: string[] }) => {
    try {
      await updateSavedHistoryView({
        id,
        title: draft.title,
        query: draft.query,
        hotkey: nullableTrim(draft.hotkey),
        pinned: draft.pinned,
        sortOrder: null,
        captureTags: draft.captureTags,
      });
      await refreshSavedViews();
    } catch (saveError) { setError(String(saveError)); throw saveError; }
  }, [refreshSavedViews]);

  const deleteSettingsSavedView = useCallback(async (id: number) => {
    try { await deleteSavedHistoryView(id); await refreshSavedViews(); }
    catch (deleteError) { setError(String(deleteError)); throw deleteError; }
  }, [refreshSavedViews]);

  const openSettingsSavedView = useCallback(async (id: number) => {
    try { await openSavedHistoryView(id); }
    catch (openError) { setError(String(openError)); throw openError; }
  }, []);

  const refreshScenarios = useCallback(async () => {
    setScenariosLoading(true);
    try {
      setScenarios((await listScenarios()) ?? []);
      setError(null);
    } catch (loadError) {
      setError(String(loadError));
      throw loadError;
    } finally {
      setScenariosLoading(false);
    }
  }, []);

  const createSettingsScenario = useCallback(async (request: CreateScenarioFromQueryRequest) => {
    try {
      await createScenarioFromQuery(request);
      await refreshScenarios();
    } catch (saveError) {
      setError(String(saveError));
      throw saveError;
    }
  }, [refreshScenarios]);

  const updateSettingsScenario = useCallback(async (request: UpdateScenarioFromQueryRequest) => {
    try {
      await updateScenarioFromQuery(request);
      await refreshScenarios();
    } catch (saveError) {
      setError(String(saveError));
      throw saveError;
    }
  }, [refreshScenarios]);

  const deleteSettingsScenario = useCallback(async (id: number) => {
    try {
      await deleteScenario(id);
      await refreshScenarios();
      setActiveScenarioSession(await getActiveScenarioSession());
    } catch (deleteError) {
      setError(String(deleteError));
      throw deleteError;
    }
  }, [refreshScenarios]);

  const activateSettingsScenario = useCallback(async (id: number) => {
    try {
      setActiveScenarioSession(await activateScenario(id));
    } catch (activateError) {
      setError(String(activateError));
      throw activateError;
    }
  }, []);

  const stopSettingsScenario = useCallback(async () => {
    try {
      await stopActiveScenario();
      setActiveScenarioSession(null);
    } catch (stopError) {
      setError(String(stopError));
      throw stopError;
    }
  }, []);

  const refreshTags = useCallback(async () => {
    setTagsLoading(true);
    try {
      const nextTags = await listTags();
      setTags(nextTags);
      setError(null);
    } catch (loadError) {
      setError(String(loadError));
    } finally {
      setTagsLoading(false);
    }
  }, []);

  const createSettingsTag = useCallback(
    async (label: string) => {
      const trimmed = label.trim();
      if (!trimmed) {
        return;
      }

      try {
        setError(null);
        const created = await createTag({ label: trimmed });
        await refreshTags();
        pushToast({
          title: "Tag created",
          message: created.label,
          tone: "success",
        });
      } catch (createError) {
        const message = String(createError);
        setError(message);
        pushToast({
          title: "Create tag failed",
          message,
          tone: "danger",
          durationMs: STICKY_TOAST_DURATION_MS,
        });
        throw createError;
      }
    },
    [pushToast, refreshTags],
  );

  const updateSettingsTag = useCallback(
    async (tagId: number, request: Omit<UpdateTagConfigRequest, "tagId">) => {
      try {
        setError(null);
        const updated = await updateTagConfig({ tagId, ...request });
        await refreshTags();
        return updated;
      } catch (updateError) {
        const message = String(updateError);
        setError(message);
        pushToast({
          title: "Update tag failed",
          message,
          tone: "danger",
          durationMs: STICKY_TOAST_DURATION_MS,
        });
        throw updateError;
      }
    },
    [pushToast, refreshTags],
  );

  const deleteSettingsTag = useCallback(async (id: number) => {
    try {
      setError(null);
      await deleteTag(id);
      await Promise.all([refreshTags(), refreshScenarios(), refreshSavedViews()]);
      setActiveScenarioSession(await getActiveScenarioSession());
      pushToast({ title: "Tag removed", message: "The tag was removed everywhere.", tone: "success" });
    } catch (deleteError) {
      const message = String(deleteError);
      setError(message);
      pushToast({
        title: "Remove tag failed",
        message,
        tone: "danger",
        durationMs: STICKY_TOAST_DURATION_MS,
      });
      throw deleteError;
    }
  }, [pushToast, refreshSavedViews, refreshScenarios, refreshTags]);

  const openTagFiltered = useCallback(
    async (tag: TagSummary) => {
      const filterQuery = `tag:${tag.slug}`;
      try {
        setError(null);
        if (isTauriRuntime()) {
          await openPickerForTag(tag.slug);
        }
        pushToast({
          title: "Picker filtered",
          message: filterQuery,
        });
      } catch (openError) {
        const message = String(openError);
        setError(message);
        pushToast({
          title: "Open filtered failed",
          message,
          tone: "danger",
          durationMs: STICKY_TOAST_DURATION_MS,
        });
      }
    },
    [pushToast],
  );

  const openScriptsInEditor = useCallback(async () => {
    try {
      setError(null);
      await editScriptsInVscode();
    } catch (openError) {
      setError(String(openError));
    }
  }, []);

  const openScriptInEditor = useCallback(async (action: ActionDefinition) => {
    if (!action.script?.path) {
      setError("Script source path is unavailable.");
      return;
    }

    try {
      setError(null);
      await editScriptInVscode(action.script.path);
    } catch (openError) {
      setError(String(openError));
    }
  }, []);

  const refreshScriptActions = useCallback(async () => {
    try {
      setError(null);
      const actions = await refreshScriptActionCache();
      setActionDefinitions(actions);
      setShortcutStatus(await getAppShortcutStatus());
      pushToast({
        title: "Scripts refreshed",
        message: "Shortcut diagnostics are up to date.",
        tone: "success",
      });
    } catch (refreshError) {
      const message = String(refreshError);
      setError(message);
      pushToast({
        title: "Refresh scripts failed",
        message,
        tone: "danger",
        durationMs: STICKY_TOAST_DURATION_MS,
      });
    }
  }, [pushToast]);

  const browseVscodePath = useCallback(async () => {
    try {
      setError(null);
      const selected = await openDialog({
        directory: false,
        multiple: false,
        title: "Choose VS Code launcher",
        filters: [
          {
            name: "Launchers",
            extensions: ["exe", "cmd", "bat", "ps1"],
          },
        ],
      });
      if (typeof selected !== "string" || selected.length === 0) {
        return;
      }
      setDraft((current) => ({
        ...current,
        scripts: {
          ...current.scripts,
          vscodePath: selected,
        },
      }));
    } catch (browseError) {
      setError(String(browseError));
    }
  }, []);

  const browseExternalEditorPath = useCallback(async () => {
    try {
      setError(null);
      const selected = await openDialog({
        directory: false,
        multiple: false,
        title: "Choose external editor",
        filters: [
          {
            name: "Launchers",
            extensions: ["exe", "cmd", "bat", "ps1"],
          },
        ],
      });
      if (typeof selected !== "string" || selected.length === 0) {
        return;
      }
      setDraft((current) => ({
        ...current,
        editor: {
          ...current.editor,
          externalEditorPath: selected,
        },
      }));
    } catch (browseError) {
      setError(String(browseError));
    }
  }, []);

  const detectExternalEditor = useCallback(async () => {
    try {
      setError(null);
      const candidates = await invoke<ExternalEditorCandidate[]>("list_external_editors");
      const detected = candidates.find((candidate) => !candidate.configured) ?? candidates[0];
      if (!detected) {
        setError("No supported editor found. Install VS Code, Cursor, VSCodium, or Windsurf, or choose an executable.");
        return;
      }
      setDraft((current) => ({
        ...current,
        editor: {
          ...current.editor,
          externalEditorPath: detected.path,
        },
      }));
      pushToast({
        title: "External editor detected",
        message: `${detected.name}: ${detected.path}`,
        tone: "success",
      });
    } catch (detectError) {
      setError(String(detectError));
    }
  }, [pushToast]);

  useEffect(() => {
    document.body.classList.add("settings-window");
    return () => {
      document.body.classList.remove("settings-window");
    };
  }, []);

  useEffect(() => {
    let active = true;


    listActions()
      .then((actions) => {
        if (active) {
          setActionDefinitions(actions);
        }
      })
      .catch((loadError) => {
        if (active) {
          setError(String(loadError));
        }
      });

    getAppAboutInfo()
      .then((info) => {
        if (active) {
          setAppInfo(info);
        }
      })
      .catch((loadError) => {
        if (active) {
          setError(String(loadError));
        }
      });

    getAppShortcutStatus()
      .then((status) => {
        if (active) {
          setShortcutStatus(status);
        }
      })
      .catch((loadError) => {
        if (active) {
          setError(String(loadError));
        }
      });

    listSavedHistoryViews().then((nextViews) => {
      if (active) setSavedViews(nextViews ?? []);
    }).catch((loadError) => { if (active) setError(String(loadError)); });

    Promise.all([listScenarios(), getActiveScenarioSession()])
      .then(([nextScenarios, nextSession]) => {
        if (active) {
          setScenarios(nextScenarios ?? []);
          setActiveScenarioSession(nextSession);
        }
      })
      .catch((loadError) => { if (active) setError(String(loadError)); });

    listTags()
      .then((nextTags) => {
        if (active) {
          setTags(nextTags);
        }
      })
      .catch((loadError) => {
        if (active) {
          setError(String(loadError));
        }
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!isTauriRuntime()) {
      return undefined;
    }
    let active = true;
    let unlisten: (() => void) | null = null;
    let unlistenScenario: (() => void) | null = null;
    let settingsHydrated = false;
    const unlistenSettings = listen<AppSettings>(
      SETTINGS_UPDATED_EVENT,
      (event: Event<AppSettings>) => {
        if (!active) return;
        settingsRevisionRef.current += 1;
        const nextSettings = normalizeSettings(event.payload);
        const currentSettings = persistedSettingsRef.current;
        const pickerChanged = {
          searchTriggerMode: currentSettings.picker.searchTriggerMode !== nextSettings.picker.searchTriggerMode,
          defaultSearchScopes: JSON.stringify(currentSettings.picker.defaultSearchScopes)
            !== JSON.stringify(nextSettings.picker.defaultSearchScopes),
          defaultExcludedSearchScopes: JSON.stringify(currentSettings.picker.defaultExcludedSearchScopes)
            !== JSON.stringify(nextSettings.picker.defaultExcludedSearchScopes),
        };
        persistedSettingsRef.current = nextSettings;
        confirmedAppearanceRef.current = nextSettings.appearance;
        settingsHydrationRef.current.resolve();
        const appearanceWritePending =
          confirmedAppearanceVersionRef.current < appearanceVersionRef.current;
        setSettings((current) => ({
          ...nextSettings,
          appearance: appearanceWritePending ? current.appearance : nextSettings.appearance,
        }));
        setDraft((currentDraft) => {
          const draftWithoutAppearance = {
            ...currentDraft,
            appearance: currentSettings.appearance,
          };
          const draftWasClean =
            JSON.stringify(draftWithoutAppearance) === JSON.stringify(currentSettings);
          const nextDraft = !settingsHydrated || draftWasClean
            ? nextSettings
            : {
                ...currentDraft,
                picker: {
                  ...currentDraft.picker,
                  ...(pickerChanged.searchTriggerMode ? { searchTriggerMode: nextSettings.picker.searchTriggerMode } : {}),
                  ...(pickerChanged.defaultSearchScopes ? { defaultSearchScopes: nextSettings.picker.defaultSearchScopes } : {}),
                  ...(pickerChanged.defaultExcludedSearchScopes
                    ? { defaultExcludedSearchScopes: nextSettings.picker.defaultExcludedSearchScopes }
                    : {}),
                },
              };
          return {
            ...nextDraft,
            appearance: appearanceWritePending
              ? currentDraft.appearance
              : nextSettings.appearance,
          };
        });
        settingsHydrated = true;
      },
    );
    void unlistenSettings
      .then((nextUnlisten) => {
        if (!active) {
          nextUnlisten();
          return;
        }
        unlisten = nextUnlisten;
        const revisionAtRequest = settingsRevisionRef.current;
        void Promise.all([
          invoke<AppSettings>("get_settings"),
          getAutostartStatus().catch(() => null),
        ])
          .then(([nextSettings, nextAutostartStatus]) => {
            if (!active || settingsRevisionRef.current !== revisionAtRequest) return;
            const normalizedSettings = normalizeSettings(nextSettings);
            const effectiveSettings = settingsWithEffectiveAutostart(
              normalizedSettings,
              nextAutostartStatus,
            );
            settingsHydrationRef.current.resolve();
            const appearanceWritePending =
              confirmedAppearanceVersionRef.current < appearanceVersionRef.current;
            setAutostartStatus(nextAutostartStatus);
            persistedSettingsRef.current = effectiveSettings;
            confirmedAppearanceRef.current = effectiveSettings.appearance;
            setSettings((current) => ({
              ...effectiveSettings,
              appearance: appearanceWritePending ? current.appearance : effectiveSettings.appearance,
            }));
            setDraft((current) => ({
              ...effectiveSettings,
              appearance: appearanceWritePending ? current.appearance : effectiveSettings.appearance,
            }));
          })
          .catch((loadError) => {
            settingsHydrationErrorRef.current = loadError;
            settingsHydrationRef.current.resolve();
            if (active) setError(String(loadError));
          });
      })
      .catch((loadError) => {
        settingsHydrationErrorRef.current = loadError;
        settingsHydrationRef.current.resolve();
        if (active) setError(String(loadError));
      });
    void listen<ActiveScenarioSession | null>(SCENARIO_SESSION_CHANGED_EVENT, (event) => {
      if (active) setActiveScenarioSession(event.payload);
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

  return (
    <CustomWindowFrame title="Copicu Settings" variant="document">
      <main className="settings-window-app">
        <SettingsPanel
          draft={draft}
          hasUnsavedPreferences={JSON.stringify({ ...draft, appearance: settings.appearance }) !== JSON.stringify(settings)}
          query={query}
          error={error}
          actionSummary={actionSummary}
          scriptActions={scriptActions}
          tags={tags}
          tagsLoading={tagsLoading}
          savedViews={savedViews}
          savedViewsLoading={savedViewsLoading}
          scenarios={scenarios}
          scenariosLoading={scenariosLoading}
          activeScenarioSession={activeScenarioSession}
          tagSummary={tagSummary}
          shortcutStatus={shortcutStatus}
          autostartStatus={autostartStatus}
          appInfo={appInfo}
          updateStatus={updateStatus}
          updaterAction={updaterAction}
          onDraftChange={setDraft}
          onAppearanceChange={saveAppearance}
          onQueryChange={setQuery}
          onRunScript={runStandaloneScriptAction}
          onCreateTag={createSettingsTag}
          onUpdateTag={updateSettingsTag}
          onDeleteTag={deleteSettingsTag}
          onOpenTagFiltered={openTagFiltered}
          onCreateSavedView={createSettingsSavedView}
          onUpdateSavedView={updateSettingsSavedView}
          onDeleteSavedView={deleteSettingsSavedView}
          onOpenSavedView={openSettingsSavedView}
          onCreateScenario={createSettingsScenario}
          onUpdateScenario={updateSettingsScenario}
          onDeleteScenario={deleteSettingsScenario}
          onActivateScenario={activateSettingsScenario}
          onStopScenario={stopSettingsScenario}
          onEditScripts={() => void openScriptsInEditor()}
          onEditScript={(action) => void openScriptInEditor(action)}
          onRefreshScripts={() => void refreshScriptActions()}
          onBrowseVscodePath={() => void browseVscodePath()}
          onBrowseExternalEditorPath={() => void browseExternalEditorPath()}
          onDetectExternalEditor={() => void detectExternalEditor()}
          onApplyExternalEditorShortcut={(shortcut) => void applyExternalEditorShortcut(shortcut)}
          onCheckUpdates={() => void checkForUpdatesNow()}
          onUpdateNow={() => void updateNow()}
          onCancel={closeWindow}
          onSave={() => void saveSettings()}
        />
        <ToastStack toasts={toasts} onDismiss={dismissToast} />
      </main>
    </CustomWindowFrame>
  );
}


export function UiHostApp() {
  const [request, setRequest] = useState<UiHostRequest | null>(null);
  const [inputValue, setInputValue] = useState("");
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const requestRef = useRef<UiHostRequest | null>(null);
  const resolvingIdRef = useRef<string | null>(null);
  const [resolvingId, setResolvingId] = useState<string | null>(null);
  const [resolveError, setResolveError] = useState<string | null>(null);
  const applyRequest = useCallback((next: UiHostRequest) => {
    if (requestRef.current?.id === next.id) return;
    requestRef.current = next;
    setRequest(next);
    setInputValue(next.defaultValue ?? "");
    setResolveError(null);
  }, []);

  useEffect(() => {
    document.body.classList.add("ui-host-window");
    return () => {
      document.body.classList.remove("ui-host-window");
    };
  }, []);

  useEffect(() => {
    if (!isTauriRuntime()) {
      const previewKind = new URLSearchParams(window.location.search).get("prompt");
      applyRequest({
        id: "preview",
        kind: previewKind === "alert" ? "alert" : "input",
        title: previewKind === "alert" ? "Clipboard text" : "Tag selected items",
        body: previewKind === "alert" ? "Current clipboard text length: 42" : "Choose a short tag for this batch.",
        placeholder: previewKind === "alert" ? null : "#tag",
        defaultValue: "",
        submitLabel: previewKind === "alert" ? null : "Apply tag",
        confirmLabel: previewKind === "alert" ? "OK" : null,
        cancelLabel: previewKind === "alert" ? null : "Cancel",
      });
      return undefined;
    }

    let active = true;
    let receivedEvent = false;
    let unlisten: (() => void) | null = null;
    void listen<UiHostRequest>(UI_HOST_REQUEST_EVENT, (event: Event<UiHostRequest>) => {
      if (!active) {
        return;
      }
      receivedEvent = true;
      applyRequest(event.payload);
    }).then((value) => {
      if (!active) {
        value();
        return;
      }
      unlisten = value;
      void pendingUiHostRequest()
        .then((pendingRequest) => {
          if (!active || receivedEvent || !pendingRequest) {
            return;
          }
          applyRequest(pendingRequest);
        })
        .catch((error) => {
          void recordRendererDiagnostic("ui-host-pending-request-failed", String(error), "error");
        });
    });

    return () => {
      active = false;
      unlisten?.();
    };
  }, [applyRequest]);

  useEffect(() => {
    if (request?.kind === "input") {
      const timer = window.setTimeout(() => inputRef.current?.focus(), 0);
      return () => window.clearTimeout(timer);
    }
  }, [request]);

  const resolve = useCallback(
    async (value: unknown) => {
      const current = requestRef.current;
      if (!current || current.id !== request?.id || resolvingIdRef.current !== null) return;
      const requestId = current.id;
      resolvingIdRef.current = requestId;
      setResolvingId(requestId);
      setResolveError(null);
      try {
        if (isTauriRuntime()) await resolveUiHostRequest(requestId, value);
        if (requestRef.current?.id === requestId) {
          requestRef.current = null;
          setRequest(null);
        }
      } catch (error) {
        if (requestRef.current?.id === requestId) setResolveError(String(error));
      } finally {
        resolvingIdRef.current = null;
        setResolvingId(null);
      }
    },
    [request],
  );

  useEffect(() => {
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        void resolve(request?.kind === "confirm" ? false : null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [request, resolve]);

  if (!request) {
    return null;
  }

  const submitLabel =
    request.kind === "confirm"
      ? request.confirmLabel || "Confirm"
      : request.kind === "alert"
        ? request.confirmLabel || "OK"
        : request.submitLabel || "Submit";
  const cancelLabel = request.cancelLabel || "Cancel";

  const submit = (event: FormEvent) => {
    event.preventDefault();
    void resolve(request.kind === "confirm" ? true : request.kind === "alert" ? null : inputValue);
  };

  return (
    <main className="ui-host-shell">
      <UiPaper
        component="form"
        className={`ui-host-panel is-${request.kind}`}
        onKeyDown={(event) => {
          if (event.defaultPrevented) {
            return;
          }
          if (isSubmitShortcut(event)) {
            event.preventDefault();
            void resolve(request.kind === "confirm" ? true : request.kind === "alert" ? null : inputValue);
          }
        }}
        onSubmit={submit}
      >
        <div className="ui-host-copy">
          <strong>{request.title}</strong>
          {request.body ? <p>{request.body}</p> : null}
        </div>
        {request.kind === "input" ? (
          <UiTextarea
            ref={inputRef}
            aria-label={request.title}
            autosize={false}
            minRows={2}
            value={inputValue}
            placeholder={request.placeholder ?? ""}
            onChange={(event) => setInputValue(event.currentTarget.value)}
          />
        ) : null}
        {resolveError ? <UiAlert color="red" role="alert">{resolveError}</UiAlert> : null}
        <div className="ui-host-buttons">
          {request.kind !== "alert" ? (
            <UiButton type="button" variant="default" disabled={resolvingId !== null} onClick={() => void resolve(request.kind === "confirm" ? false : null)}>
              {cancelLabel}
            </UiButton>
          ) : null}
          <UiButton type="submit" variant="filled" loading={resolvingId === request.id} disabled={resolvingId !== null}>{submitLabel}</UiButton>
        </div>
      </UiPaper>
    </main>
  );
}


type SettingsPanelProps = {
  draft: AppSettings;
  hasUnsavedPreferences: boolean;
  query: string;
  error: string | null;
  actionSummary: {
    builtinCount: number;
    scriptCount: number;
    diagnosticCount: number;
  };
  scriptActions: ActionDefinition[];
  tags: TagSummary[];
  tagsLoading: boolean;
  savedViews: SavedHistoryView[];
  savedViewsLoading: boolean;
  scenarios: Scenario[];
  scenariosLoading: boolean;
  activeScenarioSession: ActiveScenarioSession | null;
  tagSummary: {
    pinnedCount: number;
    itemCount: number;
  };
  shortcutStatus: AppShortcutStatus | null;
  autostartStatus: AutostartStatus | null;
  appInfo: AppAboutInfo | null;
  updateStatus: AutoUpdateStatus | null;
  updaterAction: "idle" | "checking" | "updating";
  onDraftChange: (settings: AppSettings) => void;
  onAppearanceChange: (appearance: AppSettings["appearance"]) => void;
  onQueryChange: (query: string) => void;
  onRunScript: (action: ActionDefinition) => void;
  onCreateTag: (label: string) => Promise<void>;
  onUpdateTag: (
    tagId: number,
    request: Omit<UpdateTagConfigRequest, "tagId">,
  ) => Promise<TagSummary>;
  onDeleteTag: (id: number) => Promise<void>;
  onOpenTagFiltered: (tag: TagSummary) => void;
  onCreateSavedView: (draft: { title: string; query: string; hotkey: string; pinned: boolean; captureTags: string[] }) => Promise<void>;
  onUpdateSavedView: (id: number, draft: { title: string; query: string; hotkey: string; pinned: boolean; captureTags: string[] }) => Promise<void>;
  onDeleteSavedView: (id: number) => Promise<void>;
  onOpenSavedView: (id: number) => Promise<void>;
  onCreateScenario: (request: CreateScenarioFromQueryRequest) => Promise<void>;
  onUpdateScenario: (request: UpdateScenarioFromQueryRequest) => Promise<void>;
  onDeleteScenario: (id: number) => Promise<void>;
  onActivateScenario: (id: number) => Promise<void>;
  onStopScenario: () => Promise<void>;
  onEditScripts: () => void;
  onEditScript: (action: ActionDefinition) => void;
  onRefreshScripts: () => void;
  onBrowseVscodePath: () => void;
  onBrowseExternalEditorPath: () => void;
  onDetectExternalEditor: () => void;
  onApplyExternalEditorShortcut: (shortcut: string) => void;
  onCheckUpdates: () => void;
  onUpdateNow: () => void;
  onCancel: () => void;
  onSave: () => void;
};

type SettingSection =
  | "general"
  | "sharing"
  | "hotkeys"
  | "picker"
  | "history"
  | "scenarios"
  | "appearance"
  | "editor"
  | "enrichment"
  | "tags"
  | "scripts"
  | "ai"
  | "about";

type SettingSectionDefinition = {
  id: SettingSection;
  label: string;
  description: string;
};

const SETTINGS_FOCUS_SECTION_STORAGE_KEY = "copicu:settings-focus-section";

function initialSettingsSection(): SettingSection {
  const pending = window.localStorage.getItem(SETTINGS_FOCUS_SECTION_STORAGE_KEY);
  window.localStorage.removeItem(SETTINGS_FOCUS_SECTION_STORAGE_KEY);
  const sections: SettingSection[] = [
    "general",
    "sharing",
    "hotkeys",
    "picker",
    "history",
    "scenarios",
    "appearance",
    "editor",
    "enrichment",
    "tags",
    "scripts",
    "ai",
    "about",
  ];
  return sections.includes(pending as SettingSection) ? pending as SettingSection : "general";
}

function SettingsPanel({
  draft,
  hasUnsavedPreferences,
  query,
  error,
  actionSummary,
  scriptActions,
  tags,
  tagsLoading,
  savedViews,
  savedViewsLoading,
  scenarios,
  scenariosLoading,
  activeScenarioSession,
  tagSummary,
  shortcutStatus,
  autostartStatus,
  appInfo,
  updateStatus,
  updaterAction,
  onDraftChange,
  onAppearanceChange,
  onQueryChange,
  onRunScript,
  onCreateTag,
  onUpdateTag,
  onDeleteTag,
  onOpenTagFiltered,
  onCreateSavedView,
  onUpdateSavedView,
  onDeleteSavedView,
  onOpenSavedView,
  onCreateScenario,
  onUpdateScenario,
  onDeleteScenario,
  onActivateScenario,
  onStopScenario,
  onEditScripts,
  onEditScript,
  onRefreshScripts,
  onBrowseVscodePath,
  onBrowseExternalEditorPath,
  onDetectExternalEditor,
  onApplyExternalEditorShortcut,
  onCheckUpdates,
  onUpdateNow,
  onCancel,
  onSave,
}: SettingsPanelProps) {
  const [activeSection, setActiveSection] = useState<SettingSection>(initialSettingsSection);
  const [sharingFeedOpen, setSharingFeedOpen] = useState(false);
  const [exportFolderError, setExportFolderError] = useState("");
  const [ocrUnavailable, setOcrUnavailable] = useState<string | null | undefined>(undefined);

  useEffect(() => {
    let active = true;
    void invoke<string | null>("local_ocr_availability")
      .then((reason) => { if (active) setOcrUnavailable(reason); })
      .catch(() => { if (active) setOcrUnavailable("Could not check whether local OCR is available."); });
    return () => { active = false; };
  }, [activeSection]);
  const normalizedQuery = query.trim().toLocaleLowerCase();
  const visible = (section: SettingSection, label: string, description: string) =>
    normalizedQuery.length === 0 ||
    `${section} ${label} ${description}`.toLocaleLowerCase().includes(normalizedQuery);
  const scriptSearchText = scriptActions
    .map((action) =>
      [
        action.id,
        action.title,
        action.description,
        action.script?.fileName ?? "",
        action.script?.path ?? "",
        action.diagnostics.map((diagnostic) => diagnostic.message).join(" "),
      ].join(" "),
    )
    .join(" ");
  const scriptHotkeySearchText = scriptActions
    .map((action) =>
      [
        action.title,
        action.id,
        action.shortcut ?? "",
        action.triggers.join(" "),
        action.diagnostics.map((diagnostic) => diagnostic.message).join(" "),
      ].join(" "),
    )
    .join(" ");
  const generalSearchText = [
    "clipboard capture pause monitoring new clipboard changes",
    "extract text automatically from new images local OCR",
    "export destination folder save files default destination folder",
    "open destination folder after saving",
    "AI export names generate export names with AI export naming model load export models",
    "launch on windows startup",
    "start copicu when windows starts",
    "automatic updates",
    "auto update",
    "check hourly download install signed github release",
  ].join(" ");
  const sharingSearchText = [
    "account sign in sign out login device this computer name connection status",
    "shared clipboard channel connect disconnect local folders send receive copy save history",
    "received activity recent saved again errors windows clipboard ctrl+v paste",
    "advanced settings shortcuts scripts automation pause resume sync",
  ].join(" ");
  const hotkeySearchText = [
    draft.general.globalShortcut,
    draft.general.inboxShortcut,
    draft.picker.pinToggleShortcut,
    draft.picker.settingsShortcut,
    draft.picker.externalEditorShortcut,
    draft.picker.imageOcrShortcut,
    "extract copy text image OCR shortcut",
    "F8",
    "pin",
    "stay open",
    "keep picker open",
    "hide on focus lost",
    "open settings",
    "settings shortcut",
    "Ctrl+K",
    "Ctrl+I",
    "Enter",
    "Shift+Enter",
    "F2",
    "Shift+F2",
    "Ctrl+F2",
    "external editor",
    scriptHotkeySearchText,
  ].join(" ");
  const pickerSearchText = [
    "search trigger realtime enter",
    "search & filters search and filters default search scopes all fields content metadata title notes tags capture context included excluded",
    "confirm structured filters with enter",
    "in realtime mode tags and conditions wait for enter",
    `item preview full image markdown text zoom context menu magnifier shortcut ${draft.picker.previewShortcut}`,
  ].join(" ");
  const appearanceSearchText = [
    "color mode system light dark",
    "theme preset colors",
    "density standard compact row spacing",
    `image hover zoom preview off hover ctrl alt delayed 500 ms magnifier ${draft.appearance.imageHoverPreview}`,
    "image preview small medium large markdown image height",
    "item actions auto inline menu only mark delete more responsive",
    "action size auto small medium large mouse touch",
    "text preview lines 2 4 6 show more show less",
    "item details always selected only title tags notes",
    "appearance preview synthetic",
    THEME_PRESET_SEARCH_TEXT,
  ].join(" ");
  const aboutSearchText = [
    appInfo?.name ?? "Copicu",
    appInfo?.version ?? "",
    appInfo?.description ?? "",
    appInfo?.target ?? "",
    "about version update release github latest check signed installer",
    updateStatusMessage(updateStatus),
  ].join(" ");
  const scenarioSearchText = [
    "capture modes capture mode scenarios scenario context picker saved search saved view tags",
    ...scenarios.map((scenario) => [
      scenario.name,
      scenario.query,
      ...scenario.tags,
    ].join(" ")),
  ].join(" ");
  const tagSearchText = tags
    .map((tag) =>
      [
        tag.label,
        tag.slug,
        tag.itemCount,
        tag.pinned ? "pinned" : "",
      ].join(" "),
    )
    .join(" ");
  const settingSections: SettingSectionDefinition[] = [
    {
      id: "general",
      label: "General",
      description: "Core entry points",
    },
    {
      id: "sharing",
      label: "Sharing",
      description: "Account, devices and connected folders",
    },
    {
      id: "hotkeys",
      label: "Hotkeys",
      description: "Global, local and script shortcuts",
    },
    {
      id: "picker",
      label: "Picker",
      description: "Keyboard and window behavior",
    },
    {
      id: "history",
      label: "History",
      description: "Storage, retention and saved searches",
    },
    {
      id: "scenarios",
      label: "Capture modes",
      description: "Reusable picker filters and capture tags",
    },
    {
      id: "appearance",
      label: "Appearance",
      description: "Theme and preset",
    },
    {
      id: "editor",
      label: "Editor",
      description: "Font and editing display",
    },
    {
      id: "enrichment",
      label: "Enrichment",
      description: "Clipboard detectors and apply policy",
    },
    {
      id: "tags",
      label: "Tags",
      description: "Labels, pinning and filtered script links",
    },
    {
      id: "scripts",
      label: "Actions",
      description: "Scripts and command palette",
    },
    {
      id: "ai",
      label: "AI",
      description: "Provider endpoint and model for AI-assisted search",
    },
    {
      id: "about",
      label: "About",
      description: "Version, release and updater status",
    },
  ];
  const sectionMatches = (section: SettingSectionDefinition) =>
    normalizedQuery.length === 0 ||
    `${section.id} ${section.label} ${section.description}`.toLocaleLowerCase().includes(normalizedQuery) ||
    (section.id === "general" && generalSearchText.toLocaleLowerCase().includes(normalizedQuery)) ||
    (section.id === "ai" && "enable ai ai api key credentials ai endpoint ai model id load ai models provider catalog".includes(normalizedQuery)) ||
    (section.id === "sharing" && sharingSearchText.toLocaleLowerCase().includes(normalizedQuery)) ||
    (section.id === "hotkeys" && hotkeySearchText.toLocaleLowerCase().includes(normalizedQuery)) ||
    (section.id === "picker" && pickerSearchText.toLocaleLowerCase().includes(normalizedQuery)) ||
    (section.id === "appearance" && appearanceSearchText.toLocaleLowerCase().includes(normalizedQuery)) ||
    (section.id === "scenarios" && scenarioSearchText.toLocaleLowerCase().includes(normalizedQuery)) ||
    (section.id === "scripts" && scriptSearchText.toLocaleLowerCase().includes(normalizedQuery)) ||
    (section.id === "tags" && tagSearchText.toLocaleLowerCase().includes(normalizedQuery)) ||
    (section.id === "about" && aboutSearchText.toLocaleLowerCase().includes(normalizedQuery));
  const displayedSections =
    normalizedQuery.length === 0
      ? settingSections.filter((section) => section.id === activeSection)
      : settingSections.filter(sectionMatches);
  const onlySharingVisible = displayedSections.length === 1 && displayedSections[0].id === "sharing";

  useEffect(() => {
    if (!isTauriRuntime()) {
      return undefined;
    }

    let active = true;
    let unlistenFocus: (() => void) | undefined;
    void listen<SettingSection>(SETTINGS_FOCUS_SECTION_EVENT, (event: Event<SettingSection>) => {
      if (!active) return;
      setActiveSection(event.payload);
      if (query.length > 0) {
        onQueryChange("");
      }
    }).then((cleanup) => {
      if (active) unlistenFocus = cleanup;
      else cleanup();
    });

    return () => {
      active = false;
      unlistenFocus?.();
    };
  }, [onQueryChange, query.length]);

  return (
    <form
      className="settings-panel"
      aria-label="Settings"
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          if (event.target instanceof Element && event.target.closest('[data-mantine-stop-propagation], [aria-haspopup="listbox"][aria-expanded="true"]')) return;
          event.preventDefault();
          onCancel();
          return;
        }
        if (isSubmitShortcut(event)) {
          event.preventDefault();
          if (!onlySharingVisible) onSave();
        }
      }}
      onSubmit={(event) => {
        event.preventDefault();
        if (!onlySharingVisible) onSave();
      }}
    >
        <div className="settings-header">
          <div>
            <span>Settings</span>
            <strong>Copicu preferences</strong>
          </div>
          <UiTextInput
            aria-label="Search settings"
            label="Search"
            value={query}
            placeholder="Filter settings"
            rightSection={
              query.length > 0 ? (
                <UiIconButton
                  aria-label="Clear settings search"
                  type="button"
                  variant="subtle"
                  size="xs"
                  onClick={() => onQueryChange("")}
                >
                  x
                </UiIconButton>
              ) : null
            }
            onChange={(event) => onQueryChange(event.currentTarget.value)}
            autoFocus
          />
        </div>

        <Tabs
          className="settings-layout"
          classNames={{ tabLabel: "settings-nav-tab-label" }}
          orientation="vertical"
          value={activeSection}
          onChange={(value) => {
            if (!value) {
              return;
            }
            setActiveSection(value as SettingSection);
            if (query.length > 0) {
              onQueryChange("");
            }
          }}
        >
          <Tabs.List className="settings-nav" aria-label="Settings sections">
            {settingSections.map((section) => (
              <Tabs.Tab
                key={section.id}
                value={section.id}
                disabled={normalizedQuery.length > 0 && !sectionMatches(section)}
              >
                <span>{section.label}</span>
                <small>{section.description}</small>
              </Tabs.Tab>
            ))}
          </Tabs.List>

          <div className="settings-list">
            {displayedSections.some((section) => section.id === "general") ? (
              <SettingsSection title="General" description="Core app behavior and entry points.">
                {visible("general", "Clipboard capture", "Pause monitoring new clipboard changes without changing the clipboard") ? (
                  <SettingRow
                    label="Clipboard capture"
                    description="Turn off to pause new history captures. Existing items can still be copied or pasted manually from Copicu."
                  >
                    <UiSwitch
                      label="Capture clipboard changes"
                      checked={draft.general.captureEnabled}
                      onChange={(checked) =>
                        onDraftChange({
                          ...draft,
                          general: {
                            ...draft.general,
                            captureEnabled: checked,
                          },
                        })
                      }
                    />
                  </SettingRow>
                ) : null}
                {visible("general", "Extract text automatically from new images", "Local OCR clipboard capture") ? (
                  <SettingRow
                    label="Automatic image OCR"
                    description={ocrUnavailable ?? "Recognize new images on this PC after capture. Saves searchable text without changing the clipboard."}
                  >
                    <UiSwitch
                      label="Extract text automatically from new images"
                      checked={draft.general.autoImageOcr}
                      disabled={!draft.general.autoImageOcr && ocrUnavailable !== null}
                      onChange={(checked) => onDraftChange({ ...draft, general: { ...draft.general, autoImageOcr: checked } })}
                    />
                  </SettingRow>
                ) : null}
                {visible("general", "Export destination folder", "Save files default destination folder") ? (
                  <SettingRow label="Export destination folder" description="Optional starting folder for Save selection as files. The destination is always confirmed. Choosing another folder does not change this setting.">
                    <div style={{ display: "grid", gap: 8 }}>
                      <UiTextInput aria-label="Export destination folder" value={draft.export.defaultFolder}
                        placeholder="Use last successful destination"
                        onChange={(event) => onDraftChange({ ...draft, export: { ...draft.export, defaultFolder: event.currentTarget.value } })} />
                      <UiButton type="button" variant="subtle" size="compact-xs" onClick={() => {
                        void openDialog({ directory: true, multiple: false, title: "Default export destination", defaultPath: draft.export.defaultFolder || undefined })
                          .then((path) => { if (typeof path === "string") onDraftChange({ ...draft, export: { ...draft.export, defaultFolder: path } }); })
                          .catch(() => setExportFolderError("Could not open the destination folder selector. Enter an absolute folder path instead."));
                      }}>Choose folder…</UiButton>
                      {exportFolderError ? <p role="alert">{exportFolderError}</p> : null}
                    </div>
                  </SettingRow>
                ) : null}
                {visible("general", "Open destination folder after saving", "Export files open folder after save") ? (
                  <SettingRow label="Open destination folder after saving" description="Open the destination after at least one file is saved, including when a batch is stopped. You can also open it manually from the export completion dialog.">
                    <UiSwitch label="Open destination folder after saving" checked={draft.export.openDestinationAfterSave}
                      onChange={(checked) => onDraftChange({ ...draft, export: { ...draft.export, openDestinationAfterSave: checked } })} />
                  </SettingRow>
                ) : null}
                {visible("general", "AI export names", "Generate export names with AI export naming model load export models") ? (
                  <SettingRow wide label="AI export names" description="Optional names for exported files and ZIP entries. Off by default; no background naming.">
                    <ExportNamingSettings value={draft.export} ai={draft.ai} onChange={(value) => onDraftChange({ ...draft, export: value })} />
                  </SettingRow>
                ) : null}
                {visible("general", "Launch on Windows startup", "Start Copicu when Windows starts") ? (
                  <SettingRow
                    label="Launch on Windows startup"
                    description={
                      autostartStatus?.supported === false
                        ? autostartStatus.reason ?? "Available only from the installed Windows app."
                        : autostartStatus?.reason
                          ? autostartStatus.reason
                          : "Registers Copicu with the OS autostart manager."
                    }
                  >
                    <UiSwitch
                      label="Launch on Windows startup"
                      checked={draft.general.launchOnStartup}
                      disabled={autostartStatus?.supported === false}
                      onChange={(checked) =>
                        onDraftChange({
                          ...draft,
                          general: {
                            ...draft.general,
                            launchOnStartup: checked,
                          },
                        })
                      }
                    />
                  </SettingRow>
                ) : null}
                {visible("general", "Automatic updates", "Check hourly download install signed GitHub release") ? (
                  <SettingRow label="Automatic updates" description="Checks every hour, downloads signed releases, installs them, and relaunches Copicu. Enabled by default.">
                    <UiSwitch
                      label="Automatic updates"
                      checked={draft.autoUpdate.enabled}
                      onChange={(checked) =>
                        onDraftChange({
                          ...draft,
                          autoUpdate: {
                            ...draft.autoUpdate,
                            enabled: checked,
                          },
                        })
                      }
                    />
                  </SettingRow>
                ) : null}
              </SettingsSection>
            ) : null}

            {displayedSections.some((section) => section.id === "sharing") ? <>
              <div hidden={sharingFeedOpen}><SharedClipboardSettings onViewReceptions={() => setSharingFeedOpen(true)} /></div>
              {sharingFeedOpen ? <div className="shared-settings-feed"><SharedClipboardFeed onClose={() => setSharingFeedOpen(false)} closeLabel="Back to Sharing settings" /></div> : null}
            </> : null}

            {displayedSections.some((section) => section.id === "hotkeys") ? (
              <SettingsSection title="Hotkeys" description="Inventory first, editing only where the source of truth is safe.">
                {visible("hotkeys", "Shortcut summary", "Global local script editable inventory") ? (
                  <SettingRow label="Shortcut summary" description="Current hotkey surface across the app and discovered scripts.">
                    <div className="action-summary" aria-label="Hotkey summary">
                      <UiBadge className="settings-summary-badge" variant="light">7 editable app shortcuts</UiBadge>
                      <UiBadge className="settings-summary-badge" variant="light">6 picker shortcuts</UiBadge>
                      <UiBadge className="settings-summary-badge" variant="light">
                        {scriptActions.filter((action) => Boolean(normalizeShortcutString(action.shortcut ?? ""))).length} script shortcuts
                      </UiBadge>
                    </div>
                  </SettingRow>
                ) : null}
                {visible("hotkeys", "App shortcuts", `picker paste next paste queue command palette ai toggle enter shift enter f2 image OCR shortcut extract copy image text ${draft.general.globalShortcut} ${draft.general.pasteNextShortcut} ${draft.picker.imageOcrShortcut}`) ? (
                  <SettingRow
                    label="App shortcuts"
                    description="Editable only for shortcuts persisted in Settings. Renderer-local shortcuts stay read-only here."
                    wide
                  >
                    <AppShortcutInventory
                      pickerShortcut={draft.general.globalShortcut}
                      inboxShortcut={draft.general.inboxShortcut}
                      pasteNextShortcut={draft.general.pasteNextShortcut}
                      pinShortcut={draft.picker.pinToggleShortcut}
                      settingsShortcut={draft.picker.settingsShortcut}
                      onInboxShortcutChange={(inboxShortcut) =>
                        onDraftChange({
                          ...draft,
                          general: {
                            ...draft.general,
                            inboxShortcut,
                          },
                        })
                      }
                      externalEditorShortcut={draft.picker.externalEditorShortcut}
                      imageOcrShortcut={draft.picker.imageOcrShortcut}
                      onImageOcrShortcutChange={(imageOcrShortcut) => onDraftChange({ ...draft, picker: { ...draft.picker, imageOcrShortcut } })}
                      shortcutStatus={shortcutStatus}
                      onPickerShortcutChange={(globalShortcut) =>
                        onDraftChange({
                          ...draft,
                          general: {
                            ...draft.general,
                            globalShortcut,
                          },
                        })
                      }
                      onPasteNextShortcutChange={(pasteNextShortcut) =>
                        onDraftChange({
                          ...draft,
                          general: {
                            ...draft.general,
                            pasteNextShortcut,
                          },
                        })
                      }
                      onPinShortcutChange={(pinToggleShortcut) =>
                        onDraftChange({
                          ...draft,
                          picker: {
                            ...draft.picker,
                            pinToggleShortcut,
                          },
                        })
                      }
                      onSettingsShortcutChange={(settingsShortcut) =>
                        onDraftChange({
                          ...draft,
                          picker: {
                            ...draft.picker,
                            settingsShortcut,
                          },
                        })
                      }
                      onExternalEditorShortcutChange={onApplyExternalEditorShortcut}
                    />
                  </SettingRow>
                ) : null}
                {visible("hotkeys", "Script shortcuts", `script shortcuts diagnostics local global ${scriptHotkeySearchText}`) ? (
                  <SettingRow
                    label="Script shortcuts"
                    description="Read-only in v1. Script shortcuts live in action source/metadata, so editing remains explicit through the scripts folder."
                    wide
                  >
                    <ScriptShortcutList
                      actions={scriptActions}
                      onEditScripts={onEditScripts}
                      onEditScript={onEditScript}
                      onRefreshScripts={onRefreshScripts}
                    />
                  </SettingRow>
                ) : null}
              </SettingsSection>
            ) : null}

            {displayedSections.some((section) => section.id === "picker") ? (
              <SettingsSection title="Picker" description="Selection, activation and window behavior.">
                {visible("picker", "Enter action", "Copy or paste selected item") ? (
                  <SettingRow label="Enter action" description="Shift+Enter always uses the alternate action.">
                    <UiSelect
                      aria-label="Enter action"
                      value={draft.picker.enterAction}
                      data={[
                        { value: "copy", label: "Copy" },
                        { value: "paste", label: "Paste" },
                      ]}
                      allowDeselect={false}
                      onChange={(value) =>
                        onDraftChange({
                          ...draft,
                          picker: {
                            ...draft.picker,
                            enterAction: (value ?? "copy") as EnterAction,
                          },
                        })
                      }
                    />
                  </SettingRow>
                ) : null}
                {visible("picker", "Search & filters Search and filters", pickerSearchText) ? (
                  <div className="settings-search-group">
                    <h3>Search &amp; filters</h3>
                    <p>Choose where and when to search. A saved default scope is inherited at execution when the query has no explicit in: modifier; clear still shows all history.</p>
                {visible("picker", "Search trigger Search & filters Search and filters", "Realtime Enter run filter search") ? (
                  <SettingRow label="Search trigger" description="Choose whether typing filters immediately or Enter applies the query.">
                    <UiSelect
                      aria-label="Search trigger"
                      value={draft.picker.searchTriggerMode}
                      data={[
                        { value: "realtime", label: "Realtime while typing" },
                        { value: "enter", label: "When pressing Enter" },
                      ]}
                      allowDeselect={false}
                      onChange={(value) =>
                        onDraftChange({
                          ...draft,
                          picker: {
                            ...draft.picker,
                            searchTriggerMode: (value ?? "realtime") as SearchTriggerMode,
                          },
                        })
                      }
                    />
                  </SettingRow>
                ) : null}
                {visible("picker", "Default search scopes Search & filters Search and filters", "All fields content metadata title notes tags capture context included excluded") ? (
                  <SettingRow
                    label="Default search scopes"
                    description="Inherited by typed searches without an explicit in: modifier. Add in:all or another in: scope to override it."
                    wide
                  >
                    <SearchScopeEditor
                      selection={{
                        included: draft.picker.defaultSearchScopes,
                        excluded: draft.picker.defaultExcludedSearchScopes,
                      }}
                      onChange={(selection) => onDraftChange({
                        ...draft,
                        picker: {
                          ...draft.picker,
                          defaultSearchScopes: selection.included,
                          defaultExcludedSearchScopes: selection.excluded,
                        },
                      })}
                    />
                  </SettingRow>
                ) : null}
                {visible("picker", "Structured queries Search & filters Search and filters", "Confirm structured filters with Enter Wait for Enter before running tags and conditions in realtime mode") ? (
                  <SettingRow
                    label="Confirm structured filters with Enter"
                    description="In Realtime mode, tags and conditions wait for Enter for the current query only."
                  >
                    <UiSwitch
                      label="Confirm structured filters with Enter"
                      disabled={draft.picker.searchTriggerMode !== "realtime"}
                      checked={draft.picker.deferStructuredSearchUntilEnter}
                      onChange={(checked) =>
                        onDraftChange({
                          ...draft,
                          picker: {
                            ...draft.picker,
                            deferStructuredSearchUntilEnter: checked,
                          },
                        })
                      }
                    />
                  </SettingRow>
                ) : null}
                  </div>
                ) : null}
                {visible("picker", "Preview shortcut", "Open or close the full item preview from the picker") ? (
                  <SettingRow label="Preview shortcut" description="Opens or closes the full preview for the active item. The contextual menu and magnifier use the same surface.">
                    <HotkeyField
                      label="Preview shortcut"
                      value={draft.picker.previewShortcut}
                      allowSequences={false}
                      helpText="Local to the picker. Alt+Enter by default."
                      onChange={(previewShortcut) =>
                        onDraftChange({
                          ...draft,
                          picker: {
                            ...draft.picker,
                            previewShortcut,
                          },
                        })
                      }
                    />
                  </SettingRow>
                ) : null}
                {visible("picker", "Promote active item", "Move copied or activated item to top") ? (
                  <SettingRow label="Promote active item" description="Moves a copied or activated history item to the top, matching CopyQ's default.">
                    <UiSwitch
                      label="Promote active item"
                      checked={draft.picker.promoteActiveOnCopy}
                      onChange={(checked) =>
                        onDraftChange({
                          ...draft,
                          picker: {
                            ...draft.picker,
                            promoteActiveOnCopy: checked,
                          },
                        })
                      }
                    />
                  </SettingRow>
                ) : null}
                {visible("picker", "Keep picker open", "Stay open after focus changes and item activation") ? (
                  <SettingRow label="Keep picker open" description="Keeps the picker visible, returnable as a normal window, and unchanged after activating an item.">
                    <UiSwitch
                      label="Keep picker open"
                      checked={!draft.picker.hideOnFocusLost}
                      onChange={(checked) =>
                        onDraftChange({
                          ...draft,
                          picker: {
                            ...draft.picker,
                            hideOnFocusLost: !checked,
                          },
                        })
                      }
                    />
                  </SettingRow>
                ) : null}
              </SettingsSection>
            ) : null}

            {displayedSections.some((section) => section.id === "history") ? (
              <SettingsSection title="History" description="Retention, dedupe and blob storage.">
                {visible("history", "Retention count", "Maximum number of ordinary Root history items") ? (
                  <SettingRow label="Retention count" description="Maximum ordinary Root clips kept before pruning. Marked, Inbox and foldered clips are protected; use 0 for unlimited.">
                    <UiNumberInput
                      aria-label="Retention count"
                      min={0}
                      max={100000}
                      step={100}
                      value={draft.history.retentionCount}
                      onChange={(value) =>
                        onDraftChange({
                          ...draft,
                          history: {
                            ...draft.history,
                            retentionCount: normalizeRetentionCount(value),
                          },
                        })
                      }
                    />
                  </SettingRow>
                ) : null}
                {visible("history", "Delete folder clips by default", "Retain direct clips in Root or delete them when deleting a folder") ? (
                  <SettingRow label="Delete folder clips by default" description="Off keeps direct clips in Root. If subfolders are also deleted, all subtree clips go to Root. You can change this in every confirmation.">
                    <UiSwitch
                      label="Delete clips"
                      checked={draft.history.deleteFolderClipsDefault}
                      onChange={(checked) => onDraftChange({
                        ...draft,
                        history: { ...draft.history, deleteFolderClipsDefault: checked },
                      })}
                    />
                  </SettingRow>
                ) : null}
                {visible("history", "Delete subfolders by default", "Retain child folders at the parent or delete the subtree") ? (
                  <SettingRow label="Delete subfolders by default" description="Off moves child folders to the deleted folder's parent. You can change this in every confirmation.">
                    <UiSwitch
                      label="Delete subfolders"
                      checked={draft.history.deleteFolderDescendantsDefault}
                      onChange={(checked) => onDraftChange({
                        ...draft,
                        history: { ...draft.history, deleteFolderDescendantsDefault: checked },
                      })}
                    />
                  </SettingRow>
                ) : null}
              </SettingsSection>
            ) : null}

            {displayedSections.some((section) => section.id === "appearance") ? (
              <SettingsSection
                title="Appearance"
                description="Changes here save automatically. Sharing has its own save buttons. Save and Cancel apply to other preferences."
              >
                {visible("appearance", "Color mode Theme Density Image preview Image hover zoom Item actions Action size Text preview Item details Preview", appearanceSearchText) ? (
                  <AppearanceSettingsControl
                    appearance={draft.appearance}
                    onChange={onAppearanceChange}
                  />
                ) : null}
              </SettingsSection>
            ) : null}

            {displayedSections.some((section) => section.id === "editor") ? (
              <SettingsSection title="Editor" description="Built-in F2 editing and external editor integration.">
                {visible("editor", "External editor", "VS Code Cursor VSCodium Windsurf executable path Ctrl F2") ? (
                  <SettingRow
                    label="External editor"
                    description="Ctrl+F2 opens the active text item in this editor. Leave blank to auto-detect a VS Code-compatible editor."
                  >
                    <div style={{ display: "grid", gap: 8 }}>
                      <UiTextInput
                        aria-label="External editor path"
                        value={draft.editor.externalEditorPath}
                        placeholder="Auto-detect VS Code, Cursor, VSCodium, or Windsurf"
                        onChange={(event) =>
                          onDraftChange({
                            ...draft,
                            editor: {
                              ...draft.editor,
                              externalEditorPath: event.currentTarget.value,
                            },
                          })
                        }
                      />
                      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                        <UiButton type="button" variant="default" onClick={onDetectExternalEditor}>
                          Detect
                        </UiButton>
                        <UiButton type="button" variant="default" onClick={onBrowseExternalEditorPath}>
                          Browse...
                        </UiButton>
                      </div>
                    </div>
                  </SettingRow>
                ) : null}
                {visible("editor", "Font", "Editor font family monospace Cascadia Consolas sans") ? (
                  <SettingRow label="Font" description="Uses installed system fonts and falls back safely when unavailable.">
                    <UiSelect
                      aria-label="Editor font"
                      value={draft.editor.fontFamily}
                      data={EDITOR_FONT_OPTIONS}
                      allowDeselect={false}
                      onChange={(value) =>
                        onDraftChange({
                          ...draft,
                          editor: {
                            ...draft.editor,
                            fontFamily: (value ?? "systemMono") as EditorFontFamily,
                          },
                        })
                      }
                    />
                  </SettingRow>
                ) : null}
                {visible("editor", "Font size", "Editor text size 11 to 20 pixels") ? (
                  <SettingRow label="Font size" description="Text size from 11 to 20 pixels.">
                    <UiNumberInput
                      aria-label="Editor font size"
                      value={draft.editor.fontSize}
                      min={11}
                      max={20}
                      clampBehavior="strict"
                      suffix=" px"
                      onChange={(value) => {
                        const parsed = typeof value === "number" ? value : Number.parseInt(value, 10);
                        onDraftChange({
                          ...draft,
                          editor: {
                            ...draft.editor,
                            fontSize: Number.isFinite(parsed)
                              ? Math.min(20, Math.max(11, parsed))
                              : DEFAULT_SETTINGS.editor.fontSize,
                          },
                        });
                      }}
                    />
                  </SettingRow>
                ) : null}
                {visible("editor", "Line spacing", "Compact comfortable relaxed line height") ? (
                  <SettingRow label="Line spacing" description="Controls vertical density without changing the font size.">
                    <UiSelect
                      aria-label="Editor line spacing"
                      value={draft.editor.lineHeight}
                      data={EDITOR_LINE_HEIGHT_OPTIONS}
                      allowDeselect={false}
                      onChange={(value) =>
                        onDraftChange({
                          ...draft,
                          editor: {
                            ...draft.editor,
                            lineHeight: (value ?? "comfortable") as EditorLineHeight,
                          },
                        })
                      }
                    />
                  </SettingRow>
                ) : null}
                {visible("editor", "Wrap long lines", "Word wrap long clipboard text") ? (
                  <SettingRow label="Wrap long lines" description="Keeps long text visible without horizontal scrolling by default.">
                    <UiSwitch
                      label="Wrap long lines"
                      checked={draft.editor.wrapLines}
                      onChange={(checked) =>
                        onDraftChange({
                          ...draft,
                          editor: { ...draft.editor, wrapLines: checked },
                        })
                      }
                    />
                  </SettingRow>
                ) : null}
                {visible("editor", "Tab size", "Indent width 2 4 8 columns") ? (
                  <SettingRow label="Tab size" description="Visual width of tab characters and editor indentation.">
                    <UiSelect
                      aria-label="Editor tab size"
                      value={String(draft.editor.tabSize)}
                      data={[
                        { value: "2", label: "2 spaces" },
                        { value: "4", label: "4 spaces" },
                        { value: "8", label: "8 spaces" },
                      ]}
                      allowDeselect={false}
                      onChange={(value) =>
                        onDraftChange({
                          ...draft,
                          editor: {
                            ...draft.editor,
                            tabSize: Number(value ?? 4) as 2 | 4 | 8,
                          },
                        })
                      }
                    />
                  </SettingRow>
                ) : null}
                {visible("editor", "Line numbers", "Show editor gutter line numbers") ? (
                  <SettingRow label="Line numbers" description="Shows a stable line-number gutter beside the content.">
                    <UiSwitch
                      label="Show line numbers"
                      checked={draft.editor.lineNumbers}
                      onChange={(checked) =>
                        onDraftChange({
                          ...draft,
                          editor: { ...draft.editor, lineNumbers: checked },
                        })
                      }
                    />
                  </SettingRow>
                ) : null}
                {visible("editor", "Active line", "Highlight current editor line and gutter") ? (
                  <SettingRow label="Active line" description="Highlights the line containing the cursor.">
                    <UiSwitch
                      label="Highlight active line"
                      checked={draft.editor.highlightActiveLine}
                      onChange={(checked) =>
                        onDraftChange({
                          ...draft,
                          editor: { ...draft.editor, highlightActiveLine: checked },
                        })
                      }
                    />
                  </SettingRow>
                ) : null}
                {visible("editor", "Preview", "Live editor typography preview") ? (
                  <div className="editor-settings-preview" aria-label="Editor appearance preview">
                    {[
                      "const clip = clipboard.active();",
                      "return clip.text.trim();",
                      "// F2 opens the full editor",
                    ].map((line, index) => (
                      <div
                        key={line}
                        className={draft.editor.highlightActiveLine && index === 1 ? "is-active" : undefined}
                        style={{
                          fontFamily: editorFontStack(draft.editor.fontFamily),
                          fontSize: `${draft.editor.fontSize}px`,
                          lineHeight: editorLineHeightValue(draft.editor.lineHeight),
                          whiteSpace: draft.editor.wrapLines ? "pre-wrap" : "pre",
                        }}
                      >
                        {draft.editor.lineNumbers ? <span>{index + 1}</span> : null}
                        <code>{line}</code>
                      </div>
                    ))}
                  </div>
                ) : null}
              </SettingsSection>
            ) : null}

            {displayedSections.some((section) => section.id === "enrichment") ? (
              <SettingsSection title="Enrichment" description="Local post-capture detectors and minimal apply policy.">
                {visible("enrichment", "Enable enrichment", "Run internal detectors after clipboard persistence and before clipboardChange scripts") ? (
                  <SettingRow label="Enable enrichment" description="Disables only the automatic post-capture enrichment pipeline. Manual script calls can still inspect items.">
                    <UiSwitch
                      label="Enable enrichment"
                      checked={draft.enrichment.enabled}
                      onChange={(checked) =>
                        onDraftChange({
                          ...draft,
                          enrichment: {
                            ...draft.enrichment,
                            enabled: checked,
                          },
                        })
                      }
                    />
                  </SettingRow>
                ) : null}
                {visible("enrichment", "Apply mode", "auto apply suggest only placeholder") ? (
                  <SettingRow label="Apply mode" description="`Suggest only` is a placeholder policy for manual/API inspection without automatic tag application.">
                    <UiSelect
                      aria-label="Enrichment apply mode"
                      value={draft.enrichment.applyMode}
                      data={[
                        { value: "autoApply", label: "Auto apply" },
                        { value: "suggestOnly", label: "Suggest only" },
                      ]}
                      allowDeselect={false}
                      onChange={(value) =>
                        onDraftChange({
                          ...draft,
                          enrichment: {
                            ...draft.enrichment,
                            applyMode: (value ?? "autoApply") as EnrichmentApplyMode,
                          },
                        })
                      }
                    />
                  </SettingRow>
                ) : null}
                {visible("enrichment", "Detectors", "path url json code secret risk") ? (
                  <SettingRow label="Detectors" description="Built-in universal detectors. They stay local and deterministic; no AI or payload logging.">
                    <div style={{ display: "grid", gap: 10 }}>
                      <UiSwitch
                        label="Path"
                        checked={draft.enrichment.detectors.path}
                        onChange={(checked) =>
                          onDraftChange({
                            ...draft,
                            enrichment: {
                              ...draft.enrichment,
                              detectors: {
                                ...draft.enrichment.detectors,
                                path: checked,
                              },
                            },
                          })
                        }
                      />
                      <UiSwitch
                        label="URL"
                        checked={draft.enrichment.detectors.url}
                        onChange={(checked) =>
                          onDraftChange({
                            ...draft,
                            enrichment: {
                              ...draft.enrichment,
                              detectors: {
                                ...draft.enrichment.detectors,
                                url: checked,
                              },
                            },
                          })
                        }
                      />
                      <UiSwitch
                        label="JSON"
                        checked={draft.enrichment.detectors.json}
                        onChange={(checked) =>
                          onDraftChange({
                            ...draft,
                            enrichment: {
                              ...draft.enrichment,
                              detectors: {
                                ...draft.enrichment.detectors,
                                json: checked,
                              },
                            },
                          })
                        }
                      />
                      <UiSwitch
                        label="Code"
                        checked={draft.enrichment.detectors.code}
                        onChange={(checked) =>
                          onDraftChange({
                            ...draft,
                            enrichment: {
                              ...draft.enrichment,
                              detectors: {
                                ...draft.enrichment.detectors,
                                code: checked,
                              },
                            },
                          })
                        }
                      />
                      <UiSwitch
                        label="Secret risk"
                        checked={draft.enrichment.detectors.secretRisk}
                        onChange={(checked) =>
                          onDraftChange({
                            ...draft,
                            enrichment: {
                              ...draft.enrichment,
                              detectors: {
                                ...draft.enrichment.detectors,
                                secretRisk: checked,
                              },
                            },
                          })
                        }
                      />
                    </div>
                  </SettingRow>
                ) : null}
              </SettingsSection>
            ) : null}

            {displayedSections.some((section) => section.id === "tags") ? (
              <SettingsSection title="Tags" description="Manage tag metadata. Filtered shortcuts live in Actions scripts.">
                {visible("tags", "Tag summary", "Counts pinned tags scripts actions") ? (
                  <SettingRow label="Tag summary" description="Current normalized tags derived from metadata and tag configs.">
                    <div className="action-summary" aria-label="Tag summary">
                      <UiBadge className="settings-summary-badge" variant="light">{tags.length} tags</UiBadge>
                      <UiBadge className="settings-summary-badge" variant="light">{tagSummary.itemCount} items</UiBadge>
                      <UiBadge className="settings-summary-badge" variant="light">{tagSummary.pinnedCount} pinned</UiBadge>
                    </div>
                  </SettingRow>
                ) : null}
                {visible("tags", "Tag list", `Search create pin remove open filtered actions scripts ${tagSearchText}`) ? (
                  <SettingRow label="Tag list" description="Create, pin, remove and open tags as picker filters." wide>
                    <TagSettingsList
                      tags={tags}
                      loading={tagsLoading}
                      onCreateTag={onCreateTag}
                      onUpdateTag={onUpdateTag}
                      onDeleteTag={onDeleteTag}
                      onOpenFiltered={onOpenTagFiltered}
                    />
                  </SettingRow>
                ) : null}
              </SettingsSection>
            ) : null}

            {displayedSections.some((section) => section.id === "history") ? (
              <SettingsSection title="Saved searches" description="Reusable browse scopes with optional native global hotkeys.">
                <SettingRow label="Saved searches" description="Queries are validated before saving. A blank query explicitly means all history; editing the picker query returns to a manual search.">
                  <SavedHistoryViews
                    views={savedViews}
                    loading={savedViewsLoading}
                    onCreate={onCreateSavedView}
                    onUpdate={onUpdateSavedView}
                    onDelete={onDeleteSavedView}
                    onOpen={onOpenSavedView}
                  />
                </SettingRow>
              </SettingsSection>
            ) : null}

            {displayedSections.some((section) => section.id === "scenarios") ? (
              <SettingsSection title="Capture modes" description="Keep a reusable picker filter and optionally tag new captures while it is active.">
                <Scenarios
                  scenarios={scenarios}
                  availableTags={tags}
                  activeSession={activeScenarioSession}
                  loading={scenariosLoading || savedViewsLoading}
                  onCreate={onCreateScenario}
                  onUpdate={onUpdateScenario}
                  onDelete={onDeleteScenario}
                  onActivate={onActivateScenario}
                  onStop={onStopScenario}
                />
              </SettingsSection>
            ) : null}

            {displayedSections.some((section) => section.id === "scripts") ? (
              <SettingsSection title="Actions" description="Built-ins, local scripts, shortcuts and diagnostics.">
                {visible("scripts", "Scripts folder", "Folder for local TypeScript JavaScript actions") ? (
                  <SettingRow label="Scripts folder" description="Local folder for editable TypeScript and JavaScript actions.">
                    <UiTextInput
                      aria-label="Scripts folder"
                      value={draft.scripts.folderPath}
                      onChange={(event) =>
                        onDraftChange({
                          ...draft,
                          scripts: {
                            ...draft.scripts,
                            folderPath: event.currentTarget.value,
                          },
                        })
                      }
                    />
                  </SettingRow>
                ) : null}
                {visible("scripts", "VS Code path", "Executable path used to edit scripts and other local action assets") ? (
                  <SettingRow
                    label="VS Code path"
                    description="Path to `Code.exe`, `code.cmd`, or a local launcher script used to edit scripts and other local action files."
                  >
                    <div style={{ display: "grid", gap: 8, gridTemplateColumns: "minmax(0, 1fr) auto" }}>
                      <UiTextInput
                        aria-label="VS Code path"
                        value={draft.scripts.vscodePath}
                        placeholder="C:\\Users\\<you>\\AppData\\Local\\Programs\\Microsoft VS Code\\Code.exe"
                        onChange={(event) =>
                          onDraftChange({
                            ...draft,
                            scripts: {
                              ...draft.scripts,
                              vscodePath: event.currentTarget.value,
                            },
                          })
                        }
                      />
                      <UiButton type="button" variant="default" onClick={onBrowseVscodePath}>
                        Browse...
                      </UiButton>
                    </div>
                  </SettingRow>
                ) : null}
                {visible("scripts", "Open scripts in VS Code", "Open the configured scripts folder in VS Code from settings or tray menu") ? (
                  <SettingRow
                    label="Open scripts in VS Code"
                    description="Opens the configured scripts folder in VS Code. If the editor path is wrong, Copicu returns here so you can fix it."
                  >
                    <UiButton type="button" variant="default" onClick={onEditScripts}>
                      Open scripts in VS Code
                    </UiButton>
                  </SettingRow>
                ) : null}
                {visible("scripts", "Discovered actions", "Built-in and local script registry diagnostics") ? (
                  <SettingRow label="Discovered actions" description="Current registry from built-ins and discovered local scripts.">
                    <div className="action-summary" aria-label="Discovered actions summary">
                      <UiBadge className="settings-summary-badge" variant="light">{actionSummary.builtinCount} built-in</UiBadge>
                      <UiBadge className="settings-summary-badge" variant="light">{actionSummary.scriptCount} scripts</UiBadge>
                      <UiBadge className="settings-summary-badge" variant="light">{actionSummary.diagnosticCount} diagnostics</UiBadge>
                    </div>
                  </SettingRow>
                ) : null}
                {visible(
                  "scripts",
                  "Script registry",
                  `Discovered script files diagnostics source hash triggers capabilities ${scriptSearchText}`,
                ) ? (
                  <SettingRow label="Script registry" description="Debug view for discovered local actions and parse diagnostics." wide>
                    <ScriptRegistryList actions={scriptActions} onRunScript={onRunScript} onEditScripts={onEditScripts} />
                  </SettingRow>
                ) : null}
              </SettingsSection>
            ) : null}

            {displayedSections.some((section) => section.id === "ai") ? (
              <SettingsSection title="AI" description="Provider settings for future AI-assisted history search and script tools.">
                {visible("ai", "Enable AI", "Allow Copicu to call configured AI provider") ? (
                  <SettingRow label="Enable AI" description="AI calls stay disabled until explicitly enabled.">
                    <UiSwitch
                      label="Enable AI"
                      checked={draft.ai.enabled}
                      onChange={(checked) =>
                        onDraftChange({
                          ...draft,
                          ai: {
                            ...draft.ai,
                            enabled: checked,
                          },
                        })
                      }
                    />
                  </SettingRow>
                ) : null}
                {visible("ai", "API key", "Credentials COPICU_AI_API_KEY settings .env OpenRouter OpenAI") ? (
                  <SettingRow
                    label="API key"
                    description="Stored locally in Copicu settings. COPICU_AI_API_KEY from the process environment or .env still overrides this field when present."
                  >
                    <UiTextInput
                      aria-label="AI API key"
                      type="password"
                      value={draft.ai.apiKey}
                      placeholder="sk-..."
                      autoComplete="off"
                      onChange={(event) =>
                        onDraftChange({
                          ...draft,
                          ai: {
                            ...draft.ai,
                            apiKey: event.currentTarget.value,
                          },
                        })
                      }
                    />
                  </SettingRow>
                ) : null}
                {visible("ai", "Endpoint", "OpenAI-compatible API endpoint base URL") ? (
                  <SettingRow label="Endpoint" description=".env COPICU_AI_ENDPOINT overrides this field when present.">
                    <UiTextInput
                      aria-label="AI endpoint"
                      value={draft.ai.endpoint}
                      onChange={(event) =>
                        onDraftChange({
                          ...draft,
                          ai: {
                            ...draft.ai,
                            endpoint: event.currentTarget.value,
                          },
                        })
                      }
                    />
                  </SettingRow>
                ) : null}
                {visible("ai", "Model", "AI model id load AI models provider catalog") ? (
                  <SettingRow wide label="Model" description="Load the provider catalog and choose by name. .env COPICU_AI_MODEL overrides this general model when present; export naming has its own model.">
                    <AiModelSelect label="AI model" value={draft.ai.model} ai={draft.ai} loadLabel="Load AI models"
                      onChange={(model) => onDraftChange({ ...draft, ai: { ...draft.ai, model } })} />
                  </SettingRow>
                ) : null}
              </SettingsSection>
            ) : null}

            {displayedSections.some((section) => section.id === "about") ? (
              <SettingsSection title="About" description="Version, release channel and manual update checks.">
                {visible("about", "Copicu", aboutSearchText) ? (
                  <SettingRow label="Application" description="Local build identity and product summary." wide>
                    <div className="about-card" aria-label="About Copicu">
                      <div className="about-card-main">
                        <strong>{appInfo?.name ?? "Copicu"}</strong>
                        <p>{appInfo?.description ?? "Fast local clipboard manager."}</p>
                      </div>
                      <div className="about-facts">
                        <UiBadge className="settings-summary-badge" variant="light">
                          Version {appInfo?.version ?? "unknown"}
                        </UiBadge>
                        <UiBadge className="settings-summary-badge" variant="light">
                          {appInfo?.target ?? "runtime"}
                        </UiBadge>
                        <UiBadge className="settings-summary-badge" variant="light">
                          {draft.autoUpdate.enabled ? "Auto-update on" : "Auto-update off"}
                        </UiBadge>
                      </div>
                    </div>
                  </SettingRow>
                ) : null}
                {visible("about", "Check for updates", "manual update check latest GitHub release signed updater") ? (
                  <SettingRow
                    label="Check for updates"
                    description="Checks the signed GitHub updater manifest and reports whether a newer version is available. Automatic updates can still install in the background when enabled."
                    wide
                  >
                    <div className="about-update-panel" aria-label="Update status">
                      <div>
                        <strong>{updaterAction === "checking" ? "Checking…" : updaterAction === "updating" ? "Updating…" : "Updater status"}</strong>
                        <p>{updateStatusMessage(updateStatus)}</p>
                      </div>
                      <div className="about-update-actions">
                        <UiButton type="button" variant="default" loading={updaterAction === "checking"} disabled={updaterAction !== "idle"} onClick={onCheckUpdates}>
                          Check now
                        </UiButton>
                        {updateStatus?.phase === "available" ? (
                          <UiButton type="button" variant="filled" loading={updaterAction === "updating"} disabled={updaterAction !== "idle"} onClick={onUpdateNow}>
                            Update now
                          </UiButton>
                        ) : null}
                      </div>
                    </div>
                  </SettingRow>
                ) : null}
              </SettingsSection>
            ) : null}

            {displayedSections.length === 0 ? (
              <p className="settings-empty">No settings match this filter.</p>
            ) : null}
          </div>
        </Tabs>

        {error ? <UiAlert className="error-text" color="red" variant="light">{error}</UiAlert> : null}
        <div className="settings-footer">
          <p className="settings-save-note">
            {onlySharingVisible
              ? hasUnsavedPreferences
                ? "You have unsaved changes in other categories. Sharing uses its own save buttons."
                : "Save Sharing changes with the buttons above."
              : "Appearance saves automatically. Sharing has its own save buttons. Save and Cancel apply to the remaining preferences."}
          </p>
          <div className="settings-buttons">
            <UiButton type="button" variant="default" onClick={onCancel}>
              {onlySharingVisible ? hasUnsavedPreferences ? "Discard other changes" : "Close settings" : "Cancel"}
            </UiButton>
            {onlySharingVisible ? (
              hasUnsavedPreferences ? <UiButton type="button" variant="filled" onClick={onSave}>Save other preferences</UiButton> : null
            ) : <UiButton type="submit" variant="filled">Save</UiButton>}
          </div>
        </div>
    </form>
  );
}

function SettingsSection({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <section className="settings-section">
      <header>
        <strong>{title}</strong>
        <p>{description}</p>
      </header>
      <div className="settings-section-rows">{children}</div>
    </section>
  );
}

type HotkeyFieldProps = {
  label: string;
  value: string;
  onChange: (value: string) => void;
  allowSequences?: boolean;
  helpText?: string;
  required?: boolean;
};

function HotkeyField({
  label,
  value,
  onChange,
  allowSequences = true,
  helpText,
  required = true,
}: HotkeyFieldProps) {
  const [isRecording, setIsRecording] = useState(false);
  const [draftSteps, setDraftSteps] = useState<string[]>([]);
  const [manualValue, setManualValue] = useState(value);
  const [validation, setValidation] = useState<HotkeyNormalizationResult>({
    normalized: value,
    valid: true,
    error: null,
  });

  useEffect(() => {
    setManualValue(value);
  }, [value]);

  useEffect(() => {
    let cancelled = false;
    const trimmed = value.trim();

    if (!trimmed) {
      setValidation({
        normalized: null,
        valid: !required,
        error: required ? "Shortcut is required." : null,
      });
      return;
    }

    void normalizeHotkeySequence(trimmed)
      .then((result) => {
        if (cancelled) {
          return;
        }
        if (!allowSequences && shortcutContainsSequenceDelimiter(result.normalized ?? trimmed)) {
          setValidation({
            normalized: result.normalized,
            valid: false,
            error: "Use one shortcut for the picker.",
          });
          return;
        }
        setValidation(result);
      })
      .catch((error: unknown) => {
        if (cancelled) {
          return;
        }
        setValidation({
          normalized: null,
          valid: false,
          error: error instanceof Error ? error.message : String(error),
        });
      });

    return () => {
      cancelled = true;
    };
  }, [allowSequences, required, value]);

  const normalizedSteps = useMemo(
    () =>
      (validation.normalized ?? value)
        .split(/,\s+/)
        .map((step) => step.trim())
        .filter(Boolean),
    [validation.normalized, value],
  );

  const commitShortcut = useCallback(
    (steps: string[]) => {
      const next = steps.join(", ");
      const normalized = normalizeShortcutString(next) ?? next;
      onChange(normalized);
      setDraftSteps([]);
      setIsRecording(false);
    },
    [onChange],
  );

  const normalizeAndCommitManualValue = useCallback(() => {
    const trimmed = manualValue.trim();
    if (!trimmed) {
      onChange("");
      return;
    }
    onChange(trimmed);

    void normalizeHotkeySequence(trimmed)
      .then((result) => {
        if (!result.valid || !result.normalized) {
          setValidation(result);
          return;
        }
        if (!allowSequences && shortcutContainsSequenceDelimiter(result.normalized)) {
          setValidation({
            normalized: result.normalized,
            valid: false,
            error: "Use one shortcut for the picker.",
          });
          return;
        }
        onChange(result.normalized);
        setManualValue(result.normalized);
      })
      .catch((error: unknown) => {
        setValidation({
          normalized: null,
          valid: false,
          error: error instanceof Error ? error.message : String(error),
        });
      });
  }, [allowSequences, manualValue, onChange]);

  const handleRecordKeyDown = useCallback(
    (event: ReactKeyboardEvent<HTMLButtonElement>) => {
      if (!isRecording) {
        return;
      }

      if (event.key === "Escape") {
        event.preventDefault();
        setIsRecording(false);
        setDraftSteps([]);
        return;
      }

      if (event.key === "Enter") {
        event.preventDefault();
        if (draftSteps.length > 0) {
          commitShortcut(draftSteps);
        } else {
          setIsRecording(false);
        }
        return;
      }

      if (event.key === "Backspace") {
        event.preventDefault();
        setDraftSteps((steps) => steps.slice(0, -1));
        return;
      }

      const shortcut = allowSequences
        ? compoundShortcutFromKeyboardEvent(event)
        : shortcutFromKeyboardEvent(event);
      if (!shortcut || event.repeat) {
        return;
      }

      event.preventDefault();
      const nextSteps = allowSequences ? [...draftSteps, shortcut] : [shortcut];
      setDraftSteps(nextSteps);
      if (!allowSequences) {
        commitShortcut(nextSteps);
      }
    },
    [allowSequences, commitShortcut, draftSteps, isRecording],
  );

  const displaySteps = isRecording && draftSteps.length > 0 ? draftSteps : normalizedSteps;
  const hasError = !validation.valid;

  return (
    <div className="hotkey-field">
      <div
        className={[
          "hotkey-field-display",
          isRecording ? "is-recording" : "",
          hasError ? "has-error" : "",
        ].filter(Boolean).join(" ")}
        aria-label={label}
      >
        {displaySteps.length > 0 ? (
          displaySteps.map((step, index) => (
            <span className="hotkey-step" key={`${step}-${index}`}>
              {step.split("+").map((part) => (
                <UiKbd key={part}>{displayShortcutPart(part)}</UiKbd>
              ))}
            </span>
          ))
        ) : (
          <span className="hotkey-placeholder">Press a shortcut</span>
        )}
      </div>
      <div className="hotkey-field-actions">
        <UiButton
          type="button"
          variant={isRecording ? "filled" : "default"}
          size="xs"
          leftSection={<Keyboard size={14} aria-hidden="true" />}
          onClick={() => {
            setDraftSteps([]);
            setIsRecording((recording) => !recording);
          }}
          onKeyDown={handleRecordKeyDown}
        >
          {isRecording ? (allowSequences ? "Press keys" : "Listening") : "Record"}
        </UiButton>
        {allowSequences && isRecording && draftSteps.length > 0 ? (
          <UiButton type="button" variant="default" size="xs" onClick={() => commitShortcut(draftSteps)}>
            Done
          </UiButton>
        ) : null}
      </div>
      <UiTextInput
        aria-label={`${label} manual value`}
        value={manualValue}
        size="xs"
        placeholder={allowSequences ? "Ctrl+Alt+C, J" : "Win+Alt+C"}
        onChange={(event) => setManualValue(event.currentTarget.value)}
        onBlur={normalizeAndCommitManualValue}
        onKeyDown={(event) => {
          if (event.key === "Enter" && !event.ctrlKey && !event.metaKey) {
            event.preventDefault();
            normalizeAndCommitManualValue();
          }
        }}
      />
      <div className={hasError ? "hotkey-field-status has-error" : "hotkey-field-status"}>
        {hasError
          ? validation.error
          : helpText ?? (allowSequences
            ? "Supports sequences like Ctrl+Alt+C, J."
            : "Single global shortcut. Script actions can use sequences.")}
      </div>
    </div>
  );
}

function displayShortcutPart(part: string) {
  return part === "Meta" ? "Win" : part;
}

function SettingRow({
  label,
  description,
  children,
  disabled = false,
  locked = false,
  wide = false,
}: {
  label: string;
  description: string;
  children: ReactNode;
  disabled?: boolean;
  locked?: boolean;
  wide?: boolean;
}) {
  return (
    <section className={`setting-row ${disabled ? "is-disabled" : ""} ${wide ? "is-wide" : ""}`}>
      <div>
        {locked || disabled ? <span>{disabled ? "Planned" : "Current"}</span> : null}
        <strong>{label}</strong>
        <p>{description}</p>
      </div>
      <div className="setting-control">{children}</div>
    </section>
  );
}

function ReadOnlyStatus({
  value,
  tone = "neutral",
}: {
  value: string;
  tone?: "neutral" | "success" | "warning";
}) {
  return (
    <UiBadge className={`readonly-status is-${tone}`} variant={tone === "neutral" ? "default" : "light"}>
      {value}
    </UiBadge>
  );
}

function AppShortcutInventory({
  pickerShortcut,
  inboxShortcut,
  pasteNextShortcut,
  pinShortcut,
  settingsShortcut,
  externalEditorShortcut,
  imageOcrShortcut,
  onImageOcrShortcutChange,
  shortcutStatus,
  onPickerShortcutChange,
  onInboxShortcutChange,
  onPasteNextShortcutChange,
  onPinShortcutChange,
  onSettingsShortcutChange,
  onExternalEditorShortcutChange,
}: {
  pickerShortcut: string;
  pasteNextShortcut: string;
  inboxShortcut: string;
  pinShortcut: string;
  settingsShortcut: string;
  externalEditorShortcut: string;
  imageOcrShortcut: string;
  onImageOcrShortcutChange: (value: string) => void;
  shortcutStatus: AppShortcutStatus | null;
  onPickerShortcutChange: (value: string) => void;
  onPasteNextShortcutChange: (value: string) => void;
  onInboxShortcutChange: (value: string) => void;
  onPinShortcutChange: (value: string) => void;
  onSettingsShortcutChange: (value: string) => void;
  onExternalEditorShortcutChange: (value: string) => void;
}) {
  return (
    <div className="hotkey-inventory-list" aria-label="App shortcuts">
      <section className="hotkey-inventory-item">
        <div className="hotkey-inventory-copy">
          <div className="hotkey-inventory-header">
            <strong>Open picker</strong>
            <div className="hotkey-meta">
              <ShortcutRegistrationStatusBadge status={shortcutStatus?.picker ?? null} />
              <ReadOnlyStatus value="Editable" />
            </div>
          </div>
          <p>{shortcutStatusDescription(shortcutStatus?.picker ?? null, "Global shortcut registered by the Tauri native shortcut backend.")}</p>
        </div>
        <HotkeyField
          label="Open picker shortcut"
          value={pickerShortcut}
          allowSequences={false}
          onChange={onPickerShortcutChange}
        />
      </section>
      <section className="hotkey-inventory-item">
        <div className="hotkey-inventory-copy">
          <div className="hotkey-inventory-header">
            <strong>Send to Inbox</strong>
            <div className="hotkey-meta">
              <ShortcutRegistrationStatusBadge status={shortcutStatus?.inbox ?? null} />
              <ReadOnlyStatus value="Editable" />
            </div>
          </div>
          <p>{shortcutStatusDescription(shortcutStatus?.inbox ?? null, "Global shortcut that captures the next clipboard change into Inbox without focusing Copicu.")}</p>
        </div>
        <HotkeyField
          label="Send to Inbox shortcut"
          value={inboxShortcut}
          allowSequences={false}
          helpText="Global shortcut. Ctrl+Alt+I by default."
          onChange={onInboxShortcutChange}
        />
      </section>

      <section className="hotkey-inventory-item">
        <div className="hotkey-inventory-copy">
          <div className="hotkey-inventory-header">
            <strong>Paste next</strong>
            <div className="hotkey-meta">
              <ShortcutRegistrationStatusBadge status={shortcutStatus?.pasteNext ?? null} />
              <ReadOnlyStatus value="Editable" />
            </div>
          </div>
          <p>{shortcutStatusDescription(shortcutStatus?.pasteNext ?? null, "Pastes the next item from the active Paste Queue into the previous window.")}</p>
        </div>
        <HotkeyField
          label="Paste next shortcut"
          value={pasteNextShortcut}
          allowSequences={false}
          helpText="Global shortcut. Ctrl+Alt+F11 by default."
          onChange={onPasteNextShortcutChange}
        />
      </section>

      <section className="hotkey-inventory-item">
        <div className="hotkey-inventory-copy">
          <div className="hotkey-inventory-header">
            <strong>Open settings</strong>
            <div className="hotkey-meta">
              <ReadOnlyStatus value="Picker local" tone="success" />
              <ReadOnlyStatus value="Editable" />
            </div>
          </div>
          <p>Opens Settings from inside the picker only. This shortcut is not registered globally.</p>
        </div>
        <HotkeyField
          label="Open settings shortcut"
          value={settingsShortcut}
          allowSequences={false}
          helpText="Single picker-local shortcut. Not registered globally."
          onChange={onSettingsShortcutChange}
        />
      </section>

      <section className="hotkey-inventory-item">
        <div className="hotkey-inventory-copy">
          <div className="hotkey-inventory-header">
            <strong>Toggle pin on top</strong>
            <div className="hotkey-meta">
              <ShortcutRegistrationStatusBadge status={shortcutStatus?.pin ?? null} />
              <ReadOnlyStatus value="Editable" />
            </div>
          </div>
          <p>{shortcutStatusDescription(shortcutStatus?.pin ?? null, "Toggles always-on-top for the picker. Use the picker title-bar keep-open control for a persistent picker without z-order pinning.")}</p>
        </div>
        <HotkeyField
          label="Toggle pin shortcut"
          value={pinShortcut}
          allowSequences={false}
          onChange={onPinShortcutChange}
        />
      </section>

      <section className="hotkey-inventory-item">
        <div className="hotkey-inventory-copy">
          <div className="hotkey-inventory-header">
            <strong>Edit in external editor</strong>
            <div className="hotkey-meta">
              <ShortcutRegistrationStatusBadge status={shortcutStatus?.externalEditor ?? null} />
              <ReadOnlyStatus value="Editable" />
            </div>
          </div>
          <p>{shortcutStatusDescription(shortcutStatus?.externalEditor ?? null, "Optional global shortcut for editing the active text item externally. Ctrl+F2 remains available inside the picker.")}</p>
        </div>
        <HotkeyField
          required={false}
          label="External editor global shortcut"
          value={externalEditorShortcut}
          allowSequences={false}
          helpText="Optional. Leave blank to disable the global shortcut."
          onChange={onExternalEditorShortcutChange}
        />
      </section>

      <section className="hotkey-inventory-item">
        <div className="hotkey-inventory-copy">
          <div className="hotkey-inventory-header">
            <strong>Extract &amp; copy text from the active image</strong>
            <ReadOnlyStatus value="Picker local" tone="success" />
          </div>
          <p>Saves recognized text on the image and copies it to the clipboard.</p>
        </div>
        <HotkeyField
          required={false}
          label="Image OCR shortcut"
          value={imageOcrShortcut}
          allowSequences={false}
          helpText="Optional. Works only while using the picker."
          onChange={onImageOcrShortcutChange}
        />
      </section>

      {[
        {
          id: "picker.commandPalette",
          title: "Command palette",
          description: "Opens the command palette from the picker search input.",
          shortcut: "Ctrl+K",
        },
        {
          id: "picker.toggleAiMode",
          title: "Toggle AI mode",
          description: "Switches the search box between normal search and AI mode.",
          shortcut: "Ctrl+I",
        },
        {
          id: "picker.activateSelection",
          title: "Activate selection",
          description: "Enter copies or pastes depending on picker settings. Shift+Enter uses the alternate action.",
          shortcut: "Enter, Shift+Enter",
        },
        {
          id: "metadata.editActive",
          title: "Edit active metadata",
          description: "Global shortcut. Opens tags and notes for the active clipboard item.",
          shortcut: "Ctrl+Shift+C",
        },
        {
          id: "global.navigateActive",
          title: "Previous / next active item",
          description: "Global shortcuts. Activates and copies the older or newer clipboard item, wrapping at history boundaries.",
          shortcut: "Ctrl+Shift+ArrowUp, Ctrl+Shift+ArrowDown",
        },
        {
          id: "picker.editSelection",
          title: "Edit active item",
          description: "F2 edits content, Ctrl+F2 uses the external editor, and Shift+F2 opens metadata.",
          shortcut: "F2, Ctrl+F2, Shift+F2",
        },
      ].map((entry) => (
        <section key={entry.id} className="hotkey-inventory-item">
          <div className="hotkey-inventory-copy">
            <div className="hotkey-inventory-header">
              <strong>{entry.title}</strong>
              <ShortcutBadge shortcut={entry.shortcut} />
            </div>
            <p>{entry.description}</p>
          </div>
          <div className="hotkey-meta">
            <ReadOnlyStatus
              value={entry.id === "metadata.editActive" || entry.id === "global.navigateActive" ? "Global" : "Picker local"}
              tone="success"
            />
            <ReadOnlyStatus value="Read-only" />
            <ReadOnlyStatus
              value={entry.id === "metadata.editActive" || entry.id === "global.navigateActive" ? "Native source" : "Renderer source"}
            />
          </div>
        </section>
      ))}
    </div>
  );
}

function ShortcutRegistrationStatusBadge({ status }: { status: NativeShortcutStatus | null }) {
  if (!status) {
    return <ReadOnlyStatus value="Checking" />;
  }
  if (!status.supported) {
    return <ReadOnlyStatus value="Unsupported" tone="warning" />;
  }
  if (status.registered) {
    return <ReadOnlyStatus value="Registered" tone="success" />;
  }
  if (status.error) {
    return <ReadOnlyStatus value="Conflict" tone="warning" />;
  }
  return <ReadOnlyStatus value="Disabled" />;
}

function shortcutStatusDescription(status: NativeShortcutStatus | null, fallback: string) {
  if (!status) {
    return fallback;
  }
  if (status.error) {
    return status.error;
  }
  if (!status.registered && status.supported) {
    return "Shortcut is disabled or waiting for a saved value.";
  }
  return fallback;
}

function ScriptShortcutList({
  actions,
  onEditScripts,
  onEditScript,
  onRefreshScripts,
}: {
  actions: ActionDefinition[];
  onEditScripts: () => void;
  onEditScript: (action: ActionDefinition) => void;
  onRefreshScripts: () => void;
}) {
  const [editingActionId, setEditingActionId] = useState<string | null>(null);
  const shortcutActions = actions.filter((action) => Boolean(normalizeShortcutString(action.shortcut ?? "")));

  if (shortcutActions.length === 0) {
    return (
      <div className="hotkey-script-list">
        <p className="script-empty" aria-label="Script shortcuts empty">
          No discovered scripts declare shortcuts.
        </p>
        <UiButton type="button" variant="default" onClick={onEditScripts}>
          Open scripts in VS Code
        </UiButton>
      </div>
    );
  }

  return (
    <div className="hotkey-script-list" aria-label="Script shortcuts">
      <div className="hotkey-meta">
        <ReadOnlyStatus value="Read-only in Settings" />
        <UiButton type="button" variant="default" size="xs" onClick={onEditScripts}>
          Open scripts in VS Code
        </UiButton>
        <UiButton type="button" variant="default" size="xs" onClick={onRefreshScripts}>
          Refresh scripts
        </UiButton>
      </div>
      {shortcutActions.map((action) => {
        const normalizedShortcut = normalizeShortcutString(action.shortcut ?? "");
        const hasErrors = action.diagnostics.some((diagnostic) => diagnostic.severity === "error");
        const hasWarnings = action.diagnostics.some((diagnostic) => diagnostic.severity === "warning");
        const shortcutTriggers = action.triggers.filter((trigger) =>
          trigger === "globalShortcut" || trigger === "localShortcut",
        );
        const isEditing = editingActionId === action.id;
        return (
          <section key={action.id} className="hotkey-script-item">
            <div className="hotkey-script-copy">
              <div className="hotkey-script-header">
                <strong>{action.title}</strong>
                <ShortcutBadge shortcut={normalizedShortcut} />
              </div>
              <p>{action.description || action.id}</p>
              <div className="hotkey-meta">
                <ReadOnlyStatus
                  value={
                    hasErrors ? "Conflict" : hasWarnings ? "Needs review" : "Ready"
                  }
                  tone={hasErrors ? "neutral" : "success"}
                />
                <ReadOnlyStatus
                  value={
                    shortcutTriggers.length > 0
                      ? shortcutTriggers.join(" + ")
                      : "No shortcut trigger"
                  }
                />
                <ReadOnlyStatus value={action.script?.fileName ?? action.id} />
              </div>
              {action.script?.path ? <div className="hotkey-script-path">{action.script.path}</div> : null}
              {action.diagnostics.length > 0 ? (
                <ul className="hotkey-script-diagnostics">
                  {action.diagnostics.map((diagnostic, index) => (
                    <li key={`${action.id}-${diagnostic.severity}-${index}`}>
                      <strong>{diagnostic.severity}</strong> {diagnostic.message}
                    </li>
                  ))}
                </ul>
              ) : null}
              <div className="hotkey-script-actions">
                <UiButton
                  type="button"
                  variant={isEditing ? "filled" : "default"}
                  size="xs"
                  onClick={() => setEditingActionId(isEditing ? null : action.id)}
                >
                  {isEditing ? "Hide edit flow" : "Edit shortcut"}
                </UiButton>
                <UiButton
                  type="button"
                  variant="default"
                  size="xs"
                  disabled={!action.script?.path}
                  onClick={() => onEditScript(action)}
                >
                  Open source
                </UiButton>
              </div>
              {isEditing ? (
                <div className="hotkey-script-edit-flow">
                  <strong>Manual source edit</strong>
                  <ol>
                    <li>Open the script source and change the `shortcut` value.</li>
                    <li>Save the file in your editor. Settings will not patch it silently.</li>
                    <li>Refresh scripts here and review Conflict or Ready before using it.</li>
                  </ol>
                  <div className="hotkey-script-edit-preview">
                    <span>Current shortcut</span>
                    <ShortcutBadge shortcut={normalizedShortcut} />
                  </div>
                  <div className="hotkey-script-actions">
                    <UiButton
                      type="button"
                      variant="default"
                      size="xs"
                      disabled={!action.script?.path}
                      onClick={() => onEditScript(action)}
                    >
                      Open this file
                    </UiButton>
                    <UiButton type="button" variant="default" size="xs" onClick={onRefreshScripts}>
                      Refresh diagnostics
                    </UiButton>
                  </div>
                </div>
              ) : null}
            </div>
          </section>
        );
      })}
    </div>
  );
}

function TagSettingsList({
  tags,
  loading,
  onCreateTag,
  onUpdateTag,
  onDeleteTag,
  onOpenFiltered,
}: {
  tags: TagSummary[];
  loading: boolean;
  onCreateTag: (label: string) => Promise<void>;
  onUpdateTag: (
    tagId: number,
    request: Omit<UpdateTagConfigRequest, "tagId">,
  ) => Promise<TagSummary>;
  onDeleteTag: (id: number) => Promise<void>;
  onOpenFiltered: (tag: TagSummary) => void;
}) {
  const [tagQuery, setTagQuery] = useState("");
  const [newTagLabel, setNewTagLabel] = useState("");
  const [confirmingDeleteId, setConfirmingDeleteId] = useState<number | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const normalizedQuery = tagQuery.trim().toLocaleLowerCase();

  const filteredTags = tags.filter((tag) =>
    normalizedQuery.length === 0 ||
    tagSearchText(tag).includes(normalizedQuery),
  );
  const sortedTags = [...filteredTags].sort((left, right) => {
    if (left.pinned !== right.pinned) {
      return left.pinned ? -1 : 1;
    }
    return left.label.localeCompare(right.label, undefined, { sensitivity: "base" });
  });

  const createCurrentTag = async () => {
    const label = newTagLabel.trim();
    if (!label) {
      return;
    }
    await onCreateTag(label);
    setNewTagLabel("");
    setTagQuery("");
  };

  return (
    <div className="tag-settings-panel">
      <div className="tag-settings-toolbar">
        <UiTextInput
          aria-label="Search tags"
          leftSection={<Search size={14} strokeWidth={2.2} aria-hidden="true" />}
          value={tagQuery}
          placeholder="Search tags"
          onChange={(event) => setTagQuery(event.currentTarget.value)}
        />
        <div className="tag-create-form">
          <UiTextInput
            aria-label="New tag label"
            value={newTagLabel}
            placeholder="New tag"
            onChange={(event) => setNewTagLabel(event.currentTarget.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                void createCurrentTag();
              }
            }}
          />
          <UiTooltip label="Create tag">
            <UiIconButton
              aria-label="Create tag"
              type="button"
              variant="filled"
              disabled={!newTagLabel.trim()}
              onClick={() => void createCurrentTag()}
            >
              <Plus size={15} strokeWidth={2.3} aria-hidden="true" />
            </UiIconButton>
          </UiTooltip>
        </div>
      </div>

      {!loading && tags.length > 0 ? (
        <span className="tag-settings-count">
          {normalizedQuery
            ? `Showing ${sortedTags.length} of ${tags.length} ${tags.length === 1 ? "tag" : "tags"}`
            : `${tags.length} ${tags.length === 1 ? "tag" : "tags"}`}
        </span>
      ) : null}

      {loading ? (
        <div className="tag-settings-loading">
          <UiLoader size="xs" />
          <span>Loading tags</span>
        </div>
      ) : sortedTags.length === 0 ? (
        <p className="script-empty" aria-label="Tags empty">
          {tags.length === 0 ? "No tags yet." : "No tags match this search."}
        </p>
      ) : (
        <div className="tag-settings-list" aria-label="Tags">
          {sortedTags.map((tag) => (
            <section key={tag.id} className="tag-settings-item">
              <div className="tag-identity">
                <strong title={`#${tag.slug}`}>{tag.label}</strong>
              </div>
              <UiBadge className="tag-chip" variant="light">
                {tag.itemCount} items
              </UiBadge>
              {confirmingDeleteId === tag.id ? (
                <div className="tag-delete-confirm" role="group" aria-label={`Confirm removal of ${tag.label}`}>
                  <span>Remove from {tag.itemCount} {tag.itemCount === 1 ? "item" : "items"}?</span>
                  <UiButton type="button" size="xs" variant="default" disabled={deleteBusy} onClick={() => setConfirmingDeleteId(null)}>
                    Cancel
                  </UiButton>
                  <UiButton
                    type="button"
                    size="xs"
                    color="red"
                    variant="filled"
                    loading={deleteBusy}
                    onClick={() => {
                      setDeleteBusy(true);
                      void onDeleteTag(tag.id)
                        .then(() => setConfirmingDeleteId(null))
                        .finally(() => setDeleteBusy(false));
                    }}
                  >
                    Remove tag
                  </UiButton>
                </div>
              ) : (
                <div className="tag-actions">
                  <UiTooltip label={tag.pinned ? "Unpin tag" : "Pin tag"}>
                    <UiIconButton
                      aria-label={tag.pinned ? `Unpin ${tag.label}` : `Pin ${tag.label}`}
                      type="button"
                      variant={tag.pinned ? "light" : "subtle"}
                      onClick={() => void onUpdateTag(tag.id, { pinned: !tag.pinned })}
                    >
                      {tag.pinned ? (
                        <PinOff size={14} strokeWidth={2.2} aria-hidden="true" />
                      ) : (
                        <Pin size={14} strokeWidth={2.2} aria-hidden="true" />
                      )}
                    </UiIconButton>
                  </UiTooltip>
                  <UiButton type="button" size="xs" variant="default" onClick={() => onOpenFiltered(tag)}>
                    Open filtered
                  </UiButton>
                  <UiTooltip label="Remove tag everywhere">
                    <UiIconButton
                      aria-label={`Remove ${tag.label}`}
                      type="button"
                      color="red"
                      variant="subtle"
                      onClick={() => setConfirmingDeleteId(tag.id)}
                    >
                      <Trash2 size={14} strokeWidth={2.2} aria-hidden="true" />
                    </UiIconButton>
                  </UiTooltip>
                </div>
              )}
            </section>
          ))}
        </div>
      )}
    </div>
  );
}

function ScriptRegistryList({
  actions,
  onRunScript,
  onEditScripts,
}: {
  actions: ActionDefinition[];
  onRunScript: (action: ActionDefinition) => void;
  onEditScripts: () => void;
}) {
  if (actions.length === 0) {
    return (
      <div className="script-empty script-empty-rich" aria-label="Script registry empty">
        <strong>No local scripts discovered yet.</strong>
        <span>
          Scripts are trusted local TypeScript/JavaScript actions. Put files in your Copicu
          Scripts folder, then refresh discovery. See <code>docs/user/scripts.md</code> and
          <code>scripts/examples/</code> for copyable examples.
        </span>
        <UiButton type="button" variant="default" size="xs" onClick={onEditScripts}>
          Open scripts folder
        </UiButton>
      </div>
    );
  }

  return (
    <div className="script-registry-list" aria-label="Script registry">
      {actions.map((action) => {
        const diagnosticCount = action.diagnostics.length;
        const hasErrors = action.diagnostics.some((diagnostic) => diagnostic.severity === "error");
        const statusLabel = hasErrors
          ? "error"
          : diagnosticCount > 0
            ? `${diagnosticCount} diagnostics`
            : "ready";
        const canRun =
          !hasErrors &&
          unsupportedCapabilities(action).length === 0 &&
          ((action.triggers.includes("devRun") &&
            actionRunnableForTrigger(action, "devRun", [])) ||
            (action.triggers.includes("commandPalette") &&
              actionRunnableForTrigger(action, "commandPalette", [])));

        return (
          <details
            key={`${action.script?.path ?? action.id}-${action.id}`}
            className={`script-registry-item ${hasErrors ? "has-errors" : ""}`}
            open={diagnosticCount > 0}
          >
            <summary>
              <span className="script-title">{action.title}</span>
              <ShortcutBadge shortcut={normalizeShortcutString(action.shortcut)} />
              <span className={`script-status ${hasErrors ? "is-error" : ""}`}>
                {statusLabel}
              </span>
            </summary>
            <div className="script-details">
              <span title={action.script?.path ?? action.id}>
                {action.script?.fileName ?? action.id}
              </span>
              <span>{action.triggers.length > 0 ? action.triggers.join(", ") : "no triggers"}</span>
              <span>
                {action.capabilities.length > 0
                  ? action.capabilities.join(", ")
                  : "no capabilities"}
              </span>
              <span>{shortHash(action.script?.sourceHash)}</span>
            </div>
            <div className="script-actions">
              <Menu withinPortal position="bottom-end">
                <Menu.Target>
                  <UiButton type="button" variant="default" size="xs" style={{ minWidth: 70 }}>
                    Actions
                  </UiButton>
                </Menu.Target>
                <Menu.Dropdown>
                  <Menu.Item
                    disabled={!canRun}
                    leftSection={<Terminal size={14} strokeWidth={2.2} />}
                    onClick={() => onRunScript(action)}
                  >
                    Run
                  </Menu.Item>
                </Menu.Dropdown>
              </Menu>
            </div>
            {action.diagnostics.length > 0 ? (
              <ul className="script-diagnostics">
                {action.diagnostics.map((diagnostic, index) => (
                  <li
                    key={`${diagnostic.severity}-${index}-${diagnostic.message}`}
                    className={`diagnostic-${diagnostic.severity}`}
                  >
                    <strong>{diagnostic.severity}</strong>
                    <span>{diagnostic.message}</span>
                  </li>
                ))}
              </ul>
            ) : null}
          </details>
        );
      })}
    </div>
  );
}


function shortHash(value: string | null | undefined) {
  if (!value) {
    return "no hash";
  }
  return value.length <= 10 ? value : value.slice(0, 10);
}

function tagSearchText(tag: TagSummary) {
  return [
    tag.label,
    tag.slug,
    tag.autoApplyEnabled ? "auto apply" : "",
    tag.pinned ? "pinned" : "",
  ].join(" ").toLocaleLowerCase();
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
    actionMatchesMime(action, items)
  );
}

function itemMenuScriptActions(actions: ActionDefinition[], items: HistoryItem[]) {
  return actions.filter(
    (action) =>
      action.source === "script" &&
      actionRunnableForTrigger(action, "itemMenu", itemsForActionContext(action, items)),
  );
}

function itemsForActionContext(action: ActionDefinition, items: HistoryItem[]) {
  if (action.input.selection === "none" || action.input.source === "none") {
    return [];
  }
  if (action.input.selection === "active") {
    return items.slice(0, 1);
  }
  return items;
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
    action.input.mime?.some((pattern) => mimePatternMatches(pattern, item.mime_primary ?? "")),
  );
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
