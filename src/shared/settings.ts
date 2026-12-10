import type { EnrichmentSettings, EnterAction } from "./contracts";
import type {
  ActionSizeSetting,
  DensitySetting,
  ImagePreviewSetting,
  ImageHoverPreviewSetting,
  ItemActionsSetting,
  ItemDetailsSetting,
  TextPreviewLinesSetting,
  ThemeId,
  ThemeSetting,
} from "../themeCatalog";

export type SearchTriggerMode = "realtime" | "enter";
export type SearchScope = "all" | "content" | "metadata" | "title" | "notes" | "tags" | "context";

export type EditorFontFamily = "systemMono" | "cascadiaMono" | "consolas" | "uiSans";
export type EditorLineHeight = "compact" | "comfortable" | "relaxed";

export type EditorSettings = {
  fontFamily: EditorFontFamily;
  fontSize: number;
  lineHeight: EditorLineHeight;
  wrapLines: boolean;
  tabSize: 2 | 4 | 8;
  lineNumbers: boolean;
  highlightActiveLine: boolean;
  externalEditorPath: string;
};

export const EDITOR_FONT_OPTIONS = [
  { value: "systemMono", label: "System monospace" },
  { value: "cascadiaMono", label: "Cascadia Mono" },
  { value: "consolas", label: "Consolas" },
  { value: "uiSans", label: "UI sans" },
];

export const EDITOR_LINE_HEIGHT_OPTIONS = [
  { value: "compact", label: "Compact" },
  { value: "comfortable", label: "Comfortable" },
  { value: "relaxed", label: "Relaxed" },
];

export function editorFontStack(fontFamily: EditorFontFamily): string {
  switch (fontFamily) {
    case "cascadiaMono":
      return '"Cascadia Mono", "Cascadia Code", Consolas, monospace';
    case "consolas":
      return 'Consolas, "Cascadia Mono", monospace';
    case "uiSans":
      return '"Segoe UI Variable", "Segoe UI", system-ui, sans-serif';
    default:
      return 'ui-monospace, "Cascadia Mono", "Cascadia Code", Consolas, monospace';
  }
}

export function editorLineHeightValue(lineHeight: EditorLineHeight): number {
  return lineHeight === "compact" ? 1.35 : lineHeight === "relaxed" ? 1.7 : 1.52;
}

export type AppSettings = {
  schemaVersion: 1;
  export: { defaultFolder: string; openDestinationAfterSave: boolean; aiNames: boolean; namingModel: string };
  general: {
    globalShortcut: string;
    inboxShortcut: string;
    pasteNextShortcut: string;
    launchOnStartup: boolean;
    captureEnabled: boolean;
    autoImageOcr: boolean;
  };
  autoUpdate: {
    enabled: boolean;
    checkIntervalMinutes: number;
  };
  picker: {
    folderSidebarWidth: number;
    hideOnFocusLost: boolean;
    enterAction: EnterAction;
    promoteActiveOnCopy: boolean;
    searchTriggerMode: SearchTriggerMode;
    deferStructuredSearchUntilEnter: boolean;
    defaultSearchScopes: SearchScope[];
    defaultExcludedSearchScopes: Exclude<SearchScope, "all">[];
    pinToggleShortcut: string;
    settingsShortcut: string;
    previewShortcut: string;
    externalEditorShortcut: string;
    imageOcrShortcut: string;
  };
  history: {
    retentionCount: number;
    deleteFolderClipsDefault: boolean;
    deleteFolderDescendantsDefault: boolean;
  };
  appearance: {
    theme: ThemeSetting;
    themeId: ThemeId;
    density: DensitySetting;
    imagePreview: ImagePreviewSetting;
    imageHoverPreview: ImageHoverPreviewSetting;
    itemActions: ItemActionsSetting;
    actionSize: ActionSizeSetting;
    textPreviewLines: TextPreviewLinesSetting;
    itemDetails: ItemDetailsSetting;
  };
  editor: EditorSettings;
  scripts: {
    folderPath: string;
    vscodePath: string;
  };
  enrichment: EnrichmentSettings;
  ai: {
    enabled: boolean;
    endpoint: string;
    model: string;
    apiKey: string;
  };
};

export const DEFAULT_SETTINGS: AppSettings = {
  schemaVersion: 1,
  export: { defaultFolder: "", openDestinationAfterSave: false, aiNames: false, namingModel: "" },
  general: {
    globalShortcut: "Ctrl+Shift+,",
    inboxShortcut: "Ctrl+Alt+I",
    pasteNextShortcut: "Ctrl+Alt+F11",
    launchOnStartup: false,
    captureEnabled: true,
    autoImageOcr: false,
  },
  autoUpdate: {
    enabled: true,
    checkIntervalMinutes: 60,
  },
  picker: {
    folderSidebarWidth: 214,
    hideOnFocusLost: true,
    enterAction: "copy",
    promoteActiveOnCopy: true,
    searchTriggerMode: "realtime",
    deferStructuredSearchUntilEnter: false,
    defaultSearchScopes: ["all"],
    defaultExcludedSearchScopes: [],
    pinToggleShortcut: "F8",
    settingsShortcut: "Ctrl+,",
    previewShortcut: "Alt+Enter",
    externalEditorShortcut: "",
    imageOcrShortcut: "",
  },
  history: {
    retentionCount: 0,
    deleteFolderClipsDefault: false,
    deleteFolderDescendantsDefault: false,
  },
  appearance: {
    theme: "system",
    themeId: "default",
    density: "standard",
    imagePreview: "large",
    imageHoverPreview: "off",
    itemActions: "auto",
    actionSize: "auto",
    textPreviewLines: 4,
    itemDetails: "always",
  },
  editor: {
    fontFamily: "systemMono",
    fontSize: 13,
    lineHeight: "comfortable",
    wrapLines: true,
    tabSize: 4,
    lineNumbers: true,
    highlightActiveLine: true,
    externalEditorPath: "",
  },
  scripts: {
    folderPath: "Documents\\Copicu\\Scripts",
    vscodePath: "",
  },
  enrichment: {
    enabled: true,
    applyMode: "autoApply",
    detectors: {
      path: true,
      url: true,
      json: true,
      code: true,
      secretRisk: true,
    },
  },
  ai: {
    enabled: false,
    endpoint: "https://openrouter.ai/api/v1",
    model: "openai/gpt-4.1-mini",
    apiKey: "",
  },
};

export const FOLDER_SIDEBAR_MIN = 140;
export const FOLDER_SIDEBAR_MAX = 600;
export const FOLDER_FEED_MIN = 320;

export function normalizeFolderSidebarWidth(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.max(FOLDER_SIDEBAR_MIN, Math.min(FOLDER_SIDEBAR_MAX, Math.round(value)))
    : 214;
}

export function folderSidebarMaximum(workspaceWidth: number): number {
  return Math.max(FOLDER_SIDEBAR_MIN, Math.min(FOLDER_SIDEBAR_MAX, Math.floor(workspaceWidth - FOLDER_FEED_MIN)));
}

function normalizeSearchTriggerMode(value: unknown): SearchTriggerMode {
  return value === "enter" || value === "manual" ? "enter" : "realtime";
}

function normalizeImageHoverPreview(value: unknown): ImageHoverPreviewSetting {
  return value === "hover" || value === "ctrlHover" || value === "altHover"
    ? value
    : "off";
}

function normalizeSearchScopes(value: unknown): SearchScope[] {
  if (!Array.isArray(value)) return ["all"];
  const scopes = value.filter((scope): scope is SearchScope =>
    scope === "all"
    || scope === "content"
    || scope === "metadata"
    || scope === "title"
    || scope === "notes"
    || scope === "tags"
    || scope === "context");
  if (scopes.length === 0 || scopes.includes("all")) return ["all"];
  return [...new Set(scopes)];
}

function normalizeExcludedSearchScopes(value: unknown): Exclude<SearchScope, "all">[] {
  if (!Array.isArray(value)) return [];
  const scopes = value.filter((scope): scope is Exclude<SearchScope, "all"> =>
    scope === "content"
    || scope === "metadata"
    || scope === "title"
    || scope === "notes"
    || scope === "tags"
    || scope === "context");
  return [...new Set(scopes)];
}

export function normalizeSettings(settings: Partial<AppSettings> = {}): AppSettings {
  const picker = { ...DEFAULT_SETTINGS.picker, ...settings.picker };
  return {
    ...DEFAULT_SETTINGS,
    ...settings,
    export: {
      defaultFolder: typeof settings.export?.defaultFolder === "string" ? settings.export.defaultFolder : "",
      openDestinationAfterSave: settings.export?.openDestinationAfterSave === true,
      aiNames: settings.export?.aiNames === true,
      namingModel: typeof settings.export?.namingModel === "string" ? settings.export.namingModel : "",
    },
    general: { ...DEFAULT_SETTINGS.general, ...settings.general },
    autoUpdate: { ...DEFAULT_SETTINGS.autoUpdate, ...settings.autoUpdate },
    picker: {
      ...picker,
      folderSidebarWidth: normalizeFolderSidebarWidth(picker.folderSidebarWidth),
      searchTriggerMode: normalizeSearchTriggerMode(picker.searchTriggerMode),
      defaultSearchScopes: normalizeSearchScopes(picker.defaultSearchScopes),
      defaultExcludedSearchScopes: normalizeExcludedSearchScopes(picker.defaultExcludedSearchScopes),
    },
    history: {
      ...DEFAULT_SETTINGS.history,
      ...settings.history,
      deleteFolderClipsDefault: settings.history?.deleteFolderClipsDefault === true,
      deleteFolderDescendantsDefault: settings.history?.deleteFolderDescendantsDefault === true,
    },
    appearance: {
      ...DEFAULT_SETTINGS.appearance,
      ...settings.appearance,
      density: settings.appearance?.density === "compact" ? "compact" : "standard",
      imagePreview: settings.appearance?.imagePreview === "small"
        || settings.appearance?.imagePreview === "medium"
        ? settings.appearance.imagePreview
        : "large",
      imageHoverPreview: normalizeImageHoverPreview(settings.appearance?.imageHoverPreview),
      itemActions: settings.appearance?.itemActions === "inline"
        || settings.appearance?.itemActions === "menuOnly"
        ? settings.appearance.itemActions
        : "auto",
      actionSize: settings.appearance?.actionSize === "small"
        || settings.appearance?.actionSize === "medium"
        || settings.appearance?.actionSize === "large"
        ? settings.appearance.actionSize
        : "auto",
      textPreviewLines: settings.appearance?.textPreviewLines === 2
        || settings.appearance?.textPreviewLines === 6
        ? settings.appearance.textPreviewLines
        : 4,
      itemDetails: settings.appearance?.itemDetails === "selectedOnly"
        ? "selectedOnly"
        : "always",
    },
    editor: {
      ...DEFAULT_SETTINGS.editor,
      ...settings.editor,
      fontSize: Math.min(20, Math.max(11, Number(settings.editor?.fontSize) || DEFAULT_SETTINGS.editor.fontSize)),
      tabSize: settings.editor?.tabSize === 2 || settings.editor?.tabSize === 8 ? settings.editor.tabSize : 4,
    },
    scripts: { ...DEFAULT_SETTINGS.scripts, ...settings.scripts },
    enrichment: {
      ...DEFAULT_SETTINGS.enrichment,
      ...settings.enrichment,
      detectors: {
        ...DEFAULT_SETTINGS.enrichment.detectors,
        ...settings.enrichment?.detectors,
      },
    },
    ai: { ...DEFAULT_SETTINGS.ai, ...settings.ai },
  };
}
