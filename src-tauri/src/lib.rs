#![cfg_attr(test, allow(dead_code))]

mod actions;
pub mod ai_planner;
#[cfg(not(test))]
mod assistant;
mod assistant_database;
#[cfg(not(test))]
mod assistant_operations;
mod clip_export;

static EXPORT_DIALOG_OPEN: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(false);
mod clipboard;
mod clipboard_content;
#[cfg(feature = "shared-clipboard")]
pub mod shared_native;
#[cfg(all(feature = "shared-clipboard", feature = "shared-clipboard-n1"))]
pub mod shared_product_fixture;

pub(crate) fn shared_clipboard_sequence() -> Option<u32> {
    #[cfg(feature = "shared-clipboard")]
    { shared_native::sequence() }
    #[cfg(not(feature = "shared-clipboard"))]
    { None }
}

pub(crate) fn shared_snapshot_text(expected: u32) -> Result<String, String> {
    #[cfg(feature = "shared-clipboard")]
    { shared_native::snapshot(expected) }
    #[cfg(not(feature = "shared-clipboard"))]
    { let _ = expected; Err("Sharing is not available in this build".into()) }
}

static SHARED_ACTIVE_ITEM: std::sync::atomic::AtomicI64 = std::sync::atomic::AtomicI64::new(0);

#[tauri::command]
#[cfg(not(test))]
fn shared_clipboard_set_active_item(window: tauri::WebviewWindow, item_id: Option<i64>) -> Result<(), String> {
    if window.label() != MAIN_WINDOW_LABEL { return Err("Only the picker can set its active item".into()); }
    SHARED_ACTIVE_ITEM.store(item_id.filter(|id| *id > 0).unwrap_or(0), std::sync::atomic::Ordering::Release);
    Ok(())
}
mod clipboard_probe;
mod diagnostics;
mod enrichment;
mod external_editor;
mod find;
mod host;
mod hotkeys;
mod image_capture;
mod image_ocr;
mod markdown_output;
mod paste_queue;
mod picker_session;
mod scenario;
mod script_editor;
#[cfg(not(test))]
mod shared_host;
#[cfg(not(test))]
mod shared_product_host;
#[cfg(not(test))]
mod shared_identity_host;
// Shared runtime is opt-in; normal builds do not initialize sharing.
#[cfg(any(test, feature = "shared-clipboard"))]
#[allow(dead_code)] // Candidate APIs are exercised by tests, not app startup.
mod shared_clipboard;
pub mod storage;
mod surface_registry;
mod ui_host;
mod window_focus;
mod window_interaction;
#[cfg(not(test))]
mod window_state;

#[cfg(not(test))]
use std::{
    collections::HashMap,
    path::Path,
    sync::{
        atomic::{AtomicBool, AtomicU64, Ordering},
        mpsc, Arc, Mutex,
    },
    thread,
    time::{Duration, Instant, SystemTime, UNIX_EPOCH},
};
#[cfg(not(test))]
use tauri::{
    menu::{CheckMenuItem, Menu, MenuItem, PredefinedMenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    Emitter, Manager, PhysicalPosition, PhysicalSize, State, WebviewUrl, WebviewWindowBuilder,
    WindowEvent,
};
#[cfg(not(test))]
use tauri_plugin_clipboard_manager::ClipboardExt;
#[cfg(not(test))]
use tauri_plugin_global_shortcut::{Code, GlobalShortcutExt, Modifiers, Shortcut, ShortcutState};
#[cfg(all(not(test), target_os = "windows"))]
use winreg::{
    enums::{HKEY_CURRENT_USER, KEY_READ, KEY_WRITE, REG_BINARY},
    RegKey, RegValue,
};

#[cfg(not(test))]
const MAIN_WINDOW_LABEL: &str = surface_registry::MAIN;
#[cfg(not(test))]
const NOTIFICATIONS_WINDOW_LABEL: &str = surface_registry::NOTIFICATIONS;
#[cfg(not(test))]
const UI_HOST_WINDOW_LABEL: &str = ui_host::UI_HOST_WINDOW_LABEL;
#[cfg(not(test))]
const SETTINGS_WINDOW_LABEL: &str = surface_registry::SETTINGS;
#[cfg(not(test))]
const AI_OUTPUT_WINDOW_LABEL: &str = surface_registry::AI_OUTPUT;
#[cfg(not(test))]
const ASSISTANT_WINDOW_LABEL: &str = surface_registry::ASSISTANT;
#[cfg(not(test))]
const METADATA_WINDOW_LABEL: &str = surface_registry::METADATA;
#[cfg(not(test))]
const ITEM_PREVIEW_WINDOW_LABEL: &str = surface_registry::ITEM_PREVIEW;
#[cfg(not(test))]
const WHICHKEY_WINDOW_LABEL: &str = surface_registry::WHICHKEY;
const NOTIFICATION_TOAST_EVENT: &str = "copicu://toast";
#[cfg(not(test))]
const AI_OUTPUT_OPEN_EVENT: &str = "copicu://ai-output/open";
#[cfg(not(test))]
const COMPOUND_HOTKEY_PENDING_EVENT: &str = "copicu://hotkeys/compound-pending";
#[cfg(not(test))]
const COMMAND_PALETTE_OPEN_EVENT: &str = "copicu://command-palette/open";
#[cfg(not(test))]
const PICKER_FILTER_EVENT: &str = "copicu://picker/filter";
#[cfg(not(test))]
const PICKER_HIDDEN_EVENT: &str = "copicu://picker/hidden";
#[cfg(not(test))]
const PICKER_SHOWN_EVENT: &str = "copicu://picker/shown";
#[cfg(not(test))]
const SETTINGS_FOCUS_SECTION_EVENT: &str = "copicu://settings/focus-section";
#[cfg(not(test))]
const SETTINGS_UPDATED_EVENT: &str = "copicu://settings/updated";
const PICKER_PIN_STATE_EVENT: &str = "copicu://picker/pin-state";
#[cfg(not(test))]
const HISTORY_CHANGED_EVENT: &str = "copicu://history/changed";
#[cfg(not(test))]
const SCENARIO_SESSION_CHANGED_EVENT: &str = "copicu://scenario/session-changed";
#[cfg(not(test))]
const METADATA_OPEN_EVENT: &str = "copicu://metadata/open";
#[cfg(not(test))]
const METADATA_SELECTION_SAVED_EVENT: &str = "copicu://metadata/selection-saved";
#[cfg(not(test))]
const ITEM_PREVIEW_OPEN_EVENT: &str = "copicu://item-preview/open";
#[cfg(not(test))]
const NOTIFICATIONS_WINDOW_WIDTH: u32 = 340;
#[cfg(not(test))]
const NOTIFICATIONS_WINDOW_HEIGHT: u32 = 430;
#[cfg(not(test))]
const NOTIFICATIONS_WINDOW_MARGIN: i32 = 10;
#[cfg(not(test))]
const TRAY_TOGGLE_ID: &str = "toggle";
#[cfg(not(test))]
const TRAY_SETTINGS_ID: &str = "settings";
#[cfg(not(test))]
const TRAY_EDIT_SCRIPTS_ID: &str = "edit-scripts";
#[cfg(not(test))]
const TRAY_ASSISTANT_ID: &str = "assistant";
#[cfg(not(test))]
const TRAY_PAUSE_CAPTURE_ID: &str = "pause-capture";
#[cfg(not(test))]
const TRAY_PAUSE_SHARING_ID: &str = "pause-sharing";
#[cfg(not(test))]
const TRAY_PAUSE_SHARED_SEND_ID: &str = "pause-shared-send";
#[cfg(not(test))]
const TRAY_PAUSE_SHARED_RECEIVE_ID: &str = "pause-shared-receive";
#[cfg(not(test))]
const TRAY_RESUME_SHARED_ID: &str = "resume-shared-flows";
#[cfg(not(test))]
const TRAY_QUIT_ID: &str = "quit";
#[cfg(not(test))]
const PICKER_SHORTCUT_LABEL: &str = "Ctrl+Shift+,";
#[cfg(not(test))]
const COMMAND_PALETTE_SHORTCUT_LABEL: &str = "Ctrl+Shift+Space";
#[cfg(not(test))]
const METADATA_SHORTCUT_LABEL: &str = "Ctrl+Shift+C";
#[cfg(not(test))]
const ASSISTANT_SHORTCUT_LABEL: &str = "Ctrl+Shift+J";
#[cfg(not(test))]
const ACTIVE_PREVIOUS_SHORTCUT_LABEL: &str = "Ctrl+Shift+ArrowUp";
#[cfg(not(test))]
const ACTIVE_NEXT_SHORTCUT_LABEL: &str = "Ctrl+Shift+ArrowDown";
#[cfg(not(test))]
const EXTERNAL_EDITOR_EDIT_ACTIVE_EVENT: &str = "copicu://external-editor/edit-active";
#[cfg(not(test))]
const METADATA_EDIT_ACTIVE_EVENT: &str = "copicu://metadata/edit-active";
#[cfg(not(test))]
const PICKER_ACTIVE_ITEM_EVENT: &str = "copicu://picker/active-item";
#[cfg(not(test))]
const HIDE_ON_FOCUS_LOST_DELAY: Duration = Duration::from_millis(320);
#[cfg(not(test))]
const STARTUP_HIDE_ENFORCE_INTERVAL: Duration = Duration::from_millis(100);
#[cfg(not(test))]
const STARTUP_HIDE_ENFORCE_ATTEMPTS: usize = 24;
#[cfg(not(test))]
const NATIVE_WINDOW_TASK_DELAY: Duration = Duration::from_millis(90);
#[cfg(not(test))]
const METADATA_PREWARM_DELAY: Duration = Duration::from_millis(350);
#[cfg(not(test))]
const SCRIPT_ACTION_REFRESH_INTERVAL: Duration = Duration::from_millis(1500);
#[cfg(not(test))]
const COMPOUND_HOTKEY_STEP_TIMEOUT: Duration = Duration::from_millis(10_000);
#[cfg(not(test))]
const ENABLE_COMPOUND_GLOBAL_SHORTCUTS: bool = true;
#[cfg(not(test))]
const ENABLE_COMPOUND_TEMPORARY_NEXT_STEPS: bool = false;

fn should_dispatch_global_shortcut(is_release_dispatch: bool, is_pressed: bool) -> bool {
    if is_release_dispatch {
        !is_pressed
    } else {
        is_pressed
    }
}

#[cfg(test)]
mod global_shortcut_dispatch_tests {
    use super::should_dispatch_global_shortcut;

    #[test]
    fn paste_next_dispatches_only_after_the_trigger_chord_is_released() {
        assert!(!should_dispatch_global_shortcut(true, true));
        assert!(should_dispatch_global_shortcut(true, false));
    }

    #[test]
    fn other_global_shortcuts_still_dispatch_on_press() {
        assert!(should_dispatch_global_shortcut(false, true));
        assert!(!should_dispatch_global_shortcut(false, false));
    }
}

#[cfg(not(test))]
#[derive(Clone, Default)]
struct PickerFocusPolicy {
    generation: Arc<AtomicU64>,
}

#[cfg(not(test))]
pub(crate) use picker_session::PickerSessionController;
#[cfg(not(test))]
use picker_session::PickerSessionSnapshot;

#[cfg(not(test))]
#[derive(Clone)]
struct InitialMainWindowHide {
    pending: Arc<AtomicBool>,
}

#[cfg(not(test))]
#[derive(Clone, Default)]
struct ItemPreviewState {
    latest: Arc<Mutex<Option<storage::ItemPreviewPayload>>>,
    visible: Arc<AtomicBool>,
}

#[cfg(not(test))]
struct TrayCapturePauseItem(CheckMenuItem<tauri::Wry>);

#[cfg(not(test))]
struct TrayShortcutItems {
    toggle: MenuItem<tauri::Wry>,
    settings: MenuItem<tauri::Wry>,
}

#[cfg(not(test))]
#[derive(Clone, Default)]
struct GlobalScriptShortcuts {
    actions_by_shortcut: Arc<Mutex<HashMap<Shortcut, GlobalScriptShortcutAction>>>,
    saved_views_by_shortcut: Arc<Mutex<HashMap<Shortcut, GlobalSavedViewShortcut>>>,
}

#[cfg(not(test))]
#[derive(Clone, Default)]
struct CompoundShortcutRuntime {
    state: Arc<Mutex<CompoundShortcutState>>,
}

#[cfg(not(test))]
#[derive(Default)]
struct CompoundShortcutState {
    registry: hotkeys::ShortcutRegistry,
    prefixes_by_shortcut: HashMap<Shortcut, hotkeys::HotkeySequence>,
    temporary_next_steps_by_shortcut: HashMap<Shortcut, hotkeys::HotkeyStep>,
    pending: Option<PendingCompoundShortcut>,
    pending_generation: u64,
}

#[cfg(not(test))]
#[derive(Clone)]
struct PendingCompoundShortcut {
    prefix: hotkeys::HotkeySequence,
    started_at: Instant,
    updated_at: Instant,
    generation: u64,
}

#[cfg(not(test))]
#[derive(Clone, serde::Serialize)]
#[serde(rename_all = "camelCase")]
struct CompoundShortcutPendingInfo {
    prefix_label: String,
    next_steps: Vec<String>,
    entries: Vec<WhichKeyEntry>,
    expires_at_unix_ms: u128,
}

#[cfg(not(test))]
#[derive(Clone, serde::Serialize)]
#[serde(rename_all = "camelCase")]
struct HotkeyNormalizationResult {
    normalized: Option<String>,
    valid: bool,
    error: Option<String>,
}

#[cfg(not(test))]
#[derive(Clone, serde::Serialize)]
#[serde(rename_all = "camelCase")]
#[derive(Default)]
struct NativeShortcutStatus {
    label: String,
    registered: bool,
    supported: bool,
    error: Option<String>,
}

#[cfg(not(test))]
#[derive(Clone, serde::Serialize)]
#[serde(rename_all = "camelCase")]
struct AppShortcutStatus {
    picker: NativeShortcutStatus,
    pin: NativeShortcutStatus,
    external_editor: NativeShortcutStatus,
    paste_next: NativeShortcutStatus,
    inbox: NativeShortcutStatus,
}

#[cfg(not(test))]
#[derive(Clone, serde::Serialize)]
#[serde(rename_all = "camelCase")]
struct AutostartStatus {
    supported: bool,
    enabled: bool,
    reason: Option<String>,
}
fn quoted_executable_command(exe: &std::path::Path) -> String {
    format!("\"{}\"", exe.to_string_lossy())
}

fn paths_equal_case_insensitive(left: &std::path::Path, right: &std::path::Path) -> bool {
    left.to_string_lossy()
        .eq_ignore_ascii_case(right.to_string_lossy().as_ref())
}

fn command_points_to_exe(command: &str, exe: &std::path::Path) -> bool {
    let command = command.trim_start();
    let Some(command_exe) = command
        .strip_prefix('"')
        .and_then(|rest| rest.find('"').map(|end| &rest[..end]))
    else {
        return command
            .split_whitespace()
            .next()
            .is_some_and(|token| paths_equal_case_insensitive(std::path::Path::new(token), exe));
    };
    paths_equal_case_insensitive(std::path::Path::new(command_exe), exe)
}

fn startup_approved_is_disabled(value: &[u8]) -> bool {
    value.first() == Some(&3)
}

#[cfg(test)]
mod autostart_helper_tests {
    use super::{
        command_points_to_exe, paths_equal_case_insensitive, quoted_executable_command,
        startup_approved_is_disabled,
    };
    use std::path::Path;

    #[test]
    fn quotes_executable_path_for_run_value() {
        assert_eq!(
            quoted_executable_command(Path::new(r"C:\Program Files\Copicu\copicu.exe")),
            r#""C:\Program Files\Copicu\copicu.exe""#
        );
    }

    #[test]
    fn compares_run_command_executable_case_insensitively() {
        let exe = Path::new(r"C:\Program Files\Copicu\copicu.exe");
        assert!(command_points_to_exe(
            r#""c:\program files\copicu\COPICU.EXE" --background"#,
            exe
        ));
        assert!(!command_points_to_exe(
            r#""C:\Program Files\Other\copicu.exe""#,
            exe
        ));
        assert!(paths_equal_case_insensitive(
            exe,
            Path::new(r"c:\PROGRAM FILES\COPICU\COPICU.EXE")
        ));
    }

    #[test]
    fn only_disabled_startup_approved_flag_is_disabled() {
        assert!(startup_approved_is_disabled(&[3, 0, 0, 0]));
        assert!(!startup_approved_is_disabled(&[2, 0, 0, 0]));
        assert!(!startup_approved_is_disabled(&[]));
    }
}

#[cfg(not(test))]
#[derive(Clone, serde::Serialize)]
#[serde(rename_all = "camelCase")]
struct WhichKeyEntry {
    key: String,
    label: String,
    group: String,
    route_id: String,
    disabled: bool,
    diagnostic: Option<String>,
}

#[cfg(not(test))]
#[derive(Clone)]
struct CurrentPickerShortcut {
    shortcut: Arc<Mutex<Shortcut>>,
    status: Arc<Mutex<NativeShortcutStatus>>,
}

#[cfg(not(test))]
#[derive(Clone, Default)]
struct CurrentPickerPinShortcut {
    shortcut: Arc<Mutex<Option<Shortcut>>>,
    status: Arc<Mutex<NativeShortcutStatus>>,
}

#[cfg(not(test))]
#[derive(Clone, Default)]
struct CurrentExternalEditorShortcut(CurrentPickerPinShortcut);

#[cfg(not(test))]
#[derive(Clone, Default)]
struct CurrentInboxShortcut(CurrentPickerPinShortcut);

#[cfg(not(test))]
#[derive(Clone, Default)]
struct CurrentPasteNextShortcut(CurrentPickerPinShortcut);
#[cfg(not(test))]
impl CurrentInboxShortcut {
    fn get(&self) -> Option<Shortcut> {
        self.0.get()
    }
    fn set(&self, shortcut: Option<Shortcut>) {
        self.0.set(shortcut);
    }
    fn status(&self) -> NativeShortcutStatus {
        self.0.status()
    }
    fn set_status(&self, status: NativeShortcutStatus) {
        self.0.set_status(status);
    }
}

#[cfg(not(test))]
#[derive(Clone)]
struct GlobalScriptShortcutAction {
    action_id: String,
    shortcut_label: String,
    selection: actions::SelectionRequirement,
}

#[cfg(not(test))]
#[derive(Clone)]
struct GlobalSavedViewShortcut {
    view: storage::SavedHistoryView,
    shortcut_label: String,
}

#[cfg(not(test))]
#[cfg(debug_assertions)]
fn dev_log(args: std::fmt::Arguments<'_>) {
    eprintln!("{args}");
}

#[cfg(not(test))]
#[cfg(not(debug_assertions))]
fn dev_log(_args: std::fmt::Arguments<'_>) {}

#[cfg(not(test))]
fn diag_log(event: &str, detail: impl AsRef<str>) {
    let detail = detail.as_ref();
    diagnostics::log_event(event, detail);
    #[cfg(debug_assertions)]
    {
        let unix_ms = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|duration| duration.as_millis())
            .unwrap_or_default();
        eprintln!("[diag {unix_ms}] {event}: {detail}");
    }
}

#[cfg(not(test))]
fn require_surface_window<R: tauri::Runtime>(
    window: &tauri::WebviewWindow<R>,
    allowed_labels: &[&str],
    command: &str,
) -> Result<(), String> {
    if allowed_labels.iter().any(|label| *label == window.label()) {
        return Ok(());
    }

    Err(format!(
        "{command} cannot be called from window '{}'",
        window.label()
    ))
}

#[cfg(not(test))]
fn build_surface_window<R: tauri::Runtime>(
    app: &tauri::AppHandle<R>,
    label: &str,
) -> Result<tauri::WebviewWindow<R>, String> {
    let surface = surface_registry::require(label)?;
    let started_at = Instant::now();
    diag_log(
        "surface.build.start",
        format!(
            "label={} route={} lifecycle={:?}",
            surface.label, surface.route, surface.lifecycle
        ),
    );
    dev_log(format_args!(
        "build surface: label={} kind={:?} chrome={:?} lifecycle={:?} bounds={:?} capability={}",
        surface.label,
        surface.kind,
        surface.chrome,
        surface.lifecycle,
        surface.bounds_policy,
        surface.capability
    ));
    let mut builder =
        WebviewWindowBuilder::new(app, surface.label, WebviewUrl::App(surface.route.into()))
            .title(surface.title)
            .inner_size(surface.width as f64, surface.height as f64)
            .min_inner_size(surface.min_width as f64, surface.min_height as f64)
            .decorations(surface.decorations)
            .transparent(surface.transparent)
            .resizable(surface.resizable)
            .shadow(surface.shadow)
            .skip_taskbar(surface.skip_taskbar)
            .always_on_top(surface.always_on_top)
            .visible(false)
            .focused(false);

    if let (Some(max_width), Some(max_height)) = (surface.max_width, surface.max_height) {
        builder = builder.max_inner_size(max_width as f64, max_height as f64);
    }

    let window = builder
        .build()
        .map_err(|error| format!("{} window build failed: {error}", surface.label))?;
    diag_log(
        "surface.build.done",
        format!(
            "label={} elapsed_ms={}",
            surface.label,
            started_at.elapsed().as_millis()
        ),
    );
    Ok(window)
}

#[cfg(not(test))]
impl PickerFocusPolicy {
    fn cancel_pending_hide(&self) {
        self.generation.fetch_add(1, Ordering::SeqCst);
    }

    fn schedule_hide<R: tauri::Runtime>(&self, window: tauri::Window<R>) {
        let generation = self.generation.fetch_add(1, Ordering::SeqCst) + 1;
        let policy = self.clone();
        let app = window.app_handle().clone();

        thread::spawn(move || {
            thread::sleep(HIDE_ON_FOCUS_LOST_DELAY);
            if policy.generation.load(Ordering::SeqCst) != generation {
                return;
            }

            let reset_app = app.clone();
            if let Err(error) = app.run_on_main_thread(move || {
                if window.is_focused().unwrap_or(false)
                    || !window.is_visible().unwrap_or(false)
                    || window.is_always_on_top().unwrap_or(false)
                    || !should_hide_on_focus_lost(&window)
                {
                    return;
                }

                mark_picker_transient_hidden(&reset_app);
                cancel_find_owner(&reset_app, MAIN_WINDOW_LABEL);
                if let Err(error) = window.hide() {
                    eprintln!("window delayed hide on focus lost failed: {error}");
                } else {
                    hide_item_preview_for_app(&reset_app);
                    diag_log("window.focus.hide", "focus lost");
                }
            }) {
                eprintln!("window delayed hide dispatch failed: {error}");
            }
        });
    }
}

#[cfg(not(test))]
impl ItemPreviewState {
    fn set_latest(&self, payload: storage::ItemPreviewPayload) -> Result<(), String> {
        let mut latest = self
            .latest
            .lock()
            .map_err(|_| "item preview state lock poisoned".to_string())?;
        *latest = Some(payload);
        Ok(())
    }

    fn latest(&self) -> Result<Option<storage::ItemPreviewPayload>, String> {
        self.latest
            .lock()
            .map_err(|_| "item preview state lock poisoned".to_string())
            .map(|latest| latest.clone())
    }

    fn set_visible(&self, visible: bool) {
        self.visible.store(visible, Ordering::SeqCst);
    }

    fn is_visible(&self) -> bool {
        self.visible.load(Ordering::SeqCst)
    }
}

#[cfg(not(test))]
impl Default for InitialMainWindowHide {
    fn default() -> Self {
        Self {
            pending: Arc::new(AtomicBool::new(true)),
        }
    }
}

#[cfg(not(test))]
impl InitialMainWindowHide {
    fn cancel(&self) {
        self.pending.store(false, Ordering::SeqCst);
    }

    fn is_pending(&self) -> bool {
        self.pending.load(Ordering::SeqCst)
    }

    fn hide_now<R: tauri::Runtime>(&self, window: &tauri::Window<R>, reason: &str) -> bool {
        if !self.is_pending() {
            return false;
        }

        if let Err(error) = window.hide() {
            eprintln!("initial main window hide failed: {error}");
            return false;
        }

        diag_log("window.startup.hide", reason);
        true
    }

    fn schedule<R: tauri::Runtime + 'static>(&self, window: tauri::WebviewWindow<R>) {
        let policy = self.clone();
        let app = window.app_handle().clone();
        thread::spawn(move || {
            for attempt in 1..=STARTUP_HIDE_ENFORCE_ATTEMPTS {
                thread::sleep(STARTUP_HIDE_ENFORCE_INTERVAL);
                if !policy.is_pending() {
                    return;
                }

                let policy_for_main_thread = policy.clone();
                let window_for_main_thread = window.clone();
                if let Err(error) = app.run_on_main_thread(move || {
                    if policy_for_main_thread.is_pending()
                        && window_for_main_thread.is_visible().unwrap_or(false)
                    {
                        if let Err(error) = window_for_main_thread.hide() {
                            eprintln!("initial main window delayed hide failed: {error}");
                        } else {
                            diag_log(
                                "window.startup.hide",
                                format!("delayed enforcement attempt={attempt}"),
                            );
                        }
                    }
                }) {
                    eprintln!("initial main window hide dispatch failed: {error}");
                }
            }
        });
    }
}

#[cfg(not(test))]
impl Default for CurrentPickerShortcut {
    fn default() -> Self {
        Self {
            shortcut: Arc::new(Mutex::new(picker_shortcut())),
            status: Arc::new(Mutex::new(NativeShortcutStatus {
                label: PICKER_SHORTCUT_LABEL.to_string(),
                registered: false,
                supported: true,
                error: None,
            })),
        }
    }
}

#[cfg(not(test))]
impl CurrentPickerShortcut {
    fn get(&self) -> Shortcut {
        self.shortcut
            .lock()
            .map(|shortcut| *shortcut)
            .unwrap_or_else(|_| picker_shortcut())
    }

    fn set(&self, next_shortcut: Shortcut) {
        match self.shortcut.lock() {
            Ok(mut shortcut) => {
                *shortcut = next_shortcut;
            }
            Err(_) => eprintln!("picker shortcut mutex poisoned"),
        }
    }

    fn status(&self) -> NativeShortcutStatus {
        self.status
            .lock()
            .map(|status| status.clone())
            .unwrap_or_else(|_| NativeShortcutStatus {
                label: PICKER_SHORTCUT_LABEL.to_string(),
                registered: false,
                supported: true,
                error: Some("picker shortcut status unavailable".to_string()),
            })
    }

    fn set_status(&self, status: NativeShortcutStatus) {
        match self.status.lock() {
            Ok(mut current) => {
                *current = status;
            }
            Err(_) => eprintln!("picker shortcut status mutex poisoned"),
        }
    }
}

#[cfg(not(test))]
impl CurrentPickerPinShortcut {
    fn get(&self) -> Option<Shortcut> {
        self.shortcut.lock().ok().and_then(|shortcut| *shortcut)
    }

    fn set(&self, next_shortcut: Option<Shortcut>) {
        match self.shortcut.lock() {
            Ok(mut shortcut) => {
                *shortcut = next_shortcut;
            }
            Err(_) => eprintln!("picker pin shortcut mutex poisoned"),
        }
    }

    fn status(&self) -> NativeShortcutStatus {
        self.status
            .lock()
            .map(|status| status.clone())
            .unwrap_or_else(|_| NativeShortcutStatus {
                label: String::new(),
                registered: false,
                supported: false,
                error: Some("picker pin shortcut status unavailable".to_string()),
            })
    }

    fn set_status(&self, status: NativeShortcutStatus) {
        match self.status.lock() {
            Ok(mut current) => {
                *current = status;
            }
            Err(_) => eprintln!("picker pin shortcut status mutex poisoned"),
        }
    }
}

#[cfg(not(test))]
impl CurrentExternalEditorShortcut {
    fn get(&self) -> Option<Shortcut> {
        self.0.get()
    }

    fn set(&self, next_shortcut: Option<Shortcut>) {
        self.0.set(next_shortcut);
    }

    fn status(&self) -> NativeShortcutStatus {
        self.0.status()
    }

    fn set_status(&self, status: NativeShortcutStatus) {
        self.0.set_status(status);
    }
}

#[cfg(not(test))]
impl CurrentPasteNextShortcut {
    fn get(&self) -> Option<Shortcut> {
        self.0.get()
    }

    fn set(&self, next_shortcut: Option<Shortcut>) {
        self.0.set(next_shortcut);
    }

    fn status(&self) -> NativeShortcutStatus {
        self.0.status()
    }

    fn set_status(&self, status: NativeShortcutStatus) {
        self.0.set_status(status);
    }
}

#[cfg(not(test))]
#[tauri::command]
fn get_capture_stats<R: tauri::Runtime>(app: tauri::AppHandle<R>) -> clipboard::CaptureStats {
    app.try_state::<clipboard::ClipboardCapture>()
        .map(|capture| capture.stats())
        .unwrap_or_default()
}

#[cfg(not(test))]
#[tauri::command]
fn get_capture_snapshot<R: tauri::Runtime>(app: tauri::AppHandle<R>) -> clipboard::CaptureSnapshot {
    app.try_state::<clipboard::ClipboardCapture>()
        .map(|capture| capture.snapshot())
        .unwrap_or_default()
}

#[cfg(not(test))]
#[tauri::command]
fn get_clipboard_probe() -> Result<clipboard_probe::ClipboardProbe, String> {
    clipboard_probe::probe_clipboard()
}

#[cfg(not(test))]
#[tauri::command]
fn get_main_window_pin_state<R: tauri::Runtime>(app: tauri::AppHandle<R>) -> Result<bool, String> {
    let window = app
        .get_webview_window(MAIN_WINDOW_LABEL)
        .ok_or_else(|| "main window not available".to_string())?;
    window
        .is_always_on_top()
        .map_err(|error| format!("failed to read main window pin state: {error}"))
}

#[cfg(not(test))]
#[tauri::command]
fn set_main_window_pin_state<R: tauri::Runtime + 'static>(
    app: tauri::AppHandle<R>,
    pinned: bool,
) -> Result<bool, String> {
    let (tx, rx) = mpsc::channel();
    let app_for_main_thread = app.clone();
    app.run_on_main_thread(move || {
        let result = set_main_window_pin_state_on_main_thread(&app_for_main_thread, pinned);
        let _ = tx.send(result);
    })
    .map_err(|error| format!("main window pin dispatch failed: {error}"))?;

    rx.recv_timeout(Duration::from_secs(2))
        .map_err(|error| format!("main window pin dispatch did not complete: {error}"))?
}

#[cfg(not(test))]
fn set_main_window_pin_state_on_main_thread<R: tauri::Runtime>(
    app: &tauri::AppHandle<R>,
    pinned: bool,
) -> Result<bool, String> {
    let window = app
        .get_webview_window(MAIN_WINDOW_LABEL)
        .ok_or_else(|| "main window not available".to_string())?;
    window
        .set_always_on_top(pinned)
        .map_err(|error| format!("failed to set main window pin state: {error}"))?;
    let actual_pinned = window
        .is_always_on_top()
        .map_err(|error| format!("failed to read main window pin state after set: {error}"))?;
    window_interaction::sync_layers(app, false);
    emit_picker_pin_state(app, actual_pinned);

    Ok(actual_pinned)
}
#[cfg(all(not(test), target_os = "windows"))]
const AUTOSTART_RUN_KEY: &str = r"Software\Microsoft\Windows\CurrentVersion\Run";
#[cfg(all(not(test), target_os = "windows"))]
const AUTOSTART_APPROVED_RUN_KEY: &str =
    r"Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run";
#[cfg(all(not(test), target_os = "windows"))]
const AUTOSTART_APPROVED_ENABLED: [u8; 12] = [2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];

#[cfg(all(not(test), target_os = "windows"))]
fn registry_entry_missing(error: &std::io::Error) -> bool {
    error.kind() == std::io::ErrorKind::NotFound
}

#[cfg(all(not(test), target_os = "windows"))]
fn read_autostart_registry_state(canonical_name: &str) -> Result<bool, String> {
    let current_exe = std::env::current_exe().map_err(|error| {
        format!("failed to resolve current executable for startup state: {error}")
    })?;
    let hkcu = RegKey::predef(HKEY_CURRENT_USER);
    let run = match hkcu.open_subkey_with_flags(AUTOSTART_RUN_KEY, KEY_READ) {
        Ok(key) => key,
        Err(error) if registry_entry_missing(&error) => return Ok(false),
        Err(error) => {
            return Err(format!(
                "failed to open startup Run key for reading: {error}"
            ));
        }
    };
    let command = match run.get_value::<String, _>(canonical_name) {
        Ok(command) => command,
        Err(error) if registry_entry_missing(&error) => return Ok(false),
        Err(error) => {
            return Err(format!(
                "failed to read startup Run value {canonical_name}: {error}"
            ));
        }
    };
    if !command_points_to_exe(&command, &current_exe) {
        return Ok(false);
    }

    let approved = match hkcu.open_subkey_with_flags(AUTOSTART_APPROVED_RUN_KEY, KEY_READ) {
        Ok(key) => key,
        Err(error) if registry_entry_missing(&error) => return Ok(true),
        Err(error) => {
            return Err(format!(
                "failed to open StartupApproved Run key for reading: {error}"
            ));
        }
    };
    let value = match approved.get_raw_value(canonical_name) {
        Ok(value) => value,
        Err(error) if registry_entry_missing(&error) => return Ok(true),
        Err(error) => {
            return Err(format!(
                "failed to read StartupApproved value {canonical_name}: {error}"
            ));
        }
    };
    Ok(!startup_approved_is_disabled(&value.bytes))
}

#[cfg(all(not(test), target_os = "windows"))]
fn enable_autostart_registry(canonical_name: &str) -> Result<(), String> {
    let current_exe = std::env::current_exe()
        .map_err(|error| format!("failed to resolve current executable for startup: {error}"))?;
    let command = quoted_executable_command(&current_exe);
    let hkcu = RegKey::predef(HKEY_CURRENT_USER);
    let (run, _) = hkcu
        .create_subkey(AUTOSTART_RUN_KEY)
        .map_err(|error| format!("failed to create startup Run key: {error}"))?;
    run.set_value(canonical_name, &command)
        .map_err(|error| format!("failed to write startup Run value {canonical_name}: {error}"))?;

    let approved = match hkcu.create_subkey(AUTOSTART_APPROVED_RUN_KEY) {
        Ok((key, _)) => key,
        Err(error) => {
            let _ = run.delete_value(canonical_name);
            return Err(format!("failed to create StartupApproved Run key: {error}"));
        }
    };
    if let Err(error) = approved.set_raw_value(
        canonical_name,
        &RegValue {
            vtype: REG_BINARY,
            bytes: AUTOSTART_APPROVED_ENABLED.to_vec(),
        },
    ) {
        let _ = run.delete_value(canonical_name);
        return Err(format!(
            "failed to enable StartupApproved value {canonical_name}: {error}"
        ));
    }
    Ok(())
}

#[cfg(all(not(test), target_os = "windows"))]
fn delete_autostart_value(
    hkcu: &RegKey,
    key_path: &str,
    value_name: &str,
    key_description: &str,
) -> Result<(), String> {
    let key = match hkcu.open_subkey_with_flags(key_path, KEY_WRITE) {
        Ok(key) => key,
        Err(error) if registry_entry_missing(&error) => return Ok(()),
        Err(error) => {
            return Err(format!(
                "failed to open {key_description} key for deletion: {error}"
            ));
        }
    };
    match key.delete_value(value_name) {
        Ok(()) => Ok(()),
        Err(error) if registry_entry_missing(&error) => Ok(()),
        Err(error) => Err(format!(
            "failed to delete {key_description} value {value_name}: {error}"
        )),
    }
}

#[cfg(all(not(test), target_os = "windows"))]
fn disable_autostart_registry(canonical_name: &str) -> Result<(), String> {
    let hkcu = RegKey::predef(HKEY_CURRENT_USER);
    delete_autostart_value(
        &hkcu,
        AUTOSTART_APPROVED_RUN_KEY,
        canonical_name,
        "StartupApproved Run",
    )?;
    delete_autostart_value(&hkcu, AUTOSTART_RUN_KEY, canonical_name, "startup Run")?;
    Ok(())
}

#[cfg(not(test))]
#[tauri::command]
fn get_app_about_info() -> AppAboutInfo {
    AppAboutInfo {
        name: "Copicu",
        version: env!("CARGO_PKG_VERSION"),
        description: "A fast local clipboard manager inspired by CopyQ, built for keyboard-first Windows workflows.",
        target: if cfg!(debug_assertions) { "debug" } else { "release" },
    }
}

#[cfg(not(test))]
#[tauri::command]
fn get_app_shortcut_status<R: tauri::Runtime>(app: tauri::AppHandle<R>) -> AppShortcutStatus {
    let picker = app
        .try_state::<CurrentPickerShortcut>()
        .map(|current| current.status())
        .unwrap_or_else(|| NativeShortcutStatus {
            label: PICKER_SHORTCUT_LABEL.to_string(),
            registered: false,
            supported: true,
            error: Some("picker shortcut state unavailable".to_string()),
        });
    let pin = app
        .try_state::<CurrentPickerPinShortcut>()
        .map(|current| current.status())
        .unwrap_or_else(|| NativeShortcutStatus {
            label: String::new(),
            registered: false,
            supported: false,
            error: Some("picker pin shortcut state unavailable".to_string()),
        });
    let external_editor = app
        .try_state::<CurrentExternalEditorShortcut>()
        .map(|current| current.status())
        .unwrap_or_else(|| NativeShortcutStatus {
            label: String::new(),
            registered: false,
            supported: false,
            error: Some("external editor shortcut state unavailable".to_string()),
        });
    let paste_next = app
        .try_state::<CurrentPasteNextShortcut>()
        .map(|current| current.status())
        .unwrap_or_else(|| NativeShortcutStatus {
            label: String::new(),
            registered: false,
            supported: false,
            error: Some("paste next shortcut state unavailable".to_string()),
        });

    let inbox = app
        .try_state::<CurrentInboxShortcut>()
        .map(|current| current.status())
        .unwrap_or_else(|| NativeShortcutStatus {
            label: String::new(),
            registered: false,
            supported: false,
            error: Some("inbox shortcut state unavailable".to_string()),
        });

    AppShortcutStatus {
        picker,
        pin,
        external_editor,
        paste_next,
        inbox,
    }
}

#[cfg(not(test))]
#[tauri::command]
fn get_autostart_status<R: tauri::Runtime>(app: tauri::AppHandle<R>) -> AutostartStatus {
    if let Some(reason) = autostart_unavailable_reason() {
        return AutostartStatus {
            supported: false,
            enabled: false,
            reason: Some(reason),
        };
    }

    #[cfg(target_os = "windows")]
    {
        let canonical_name = app.package_info().name.clone();
        return match read_autostart_registry_state(&canonical_name) {
            Ok(enabled) => AutostartStatus {
                supported: true,
                enabled,
                reason: None,
            },
            Err(error) => AutostartStatus {
                supported: true,
                enabled: false,
                reason: Some(error),
            },
        };
    }

    #[cfg(not(target_os = "windows"))]
    {
        let _ = app;
        unreachable!("unsupported platforms return before reading autostart state");
    }
}

#[cfg(not(test))]
#[tauri::command]
async fn list_recent_items(
    storage: State<'_, storage::AppStorage>,
) -> Result<Vec<storage::HistoryItem>, String> {
    let storage = storage.inner().clone();
    tauri::async_runtime::spawn_blocking(move || storage.list_recent())
        .await
        .map_err(|error| format!("history worker failed: {error}"))?
}

#[cfg(not(test))]
#[tauri::command]
async fn search_items(
    storage: State<'_, storage::AppStorage>,
    query: String,
) -> Result<Vec<storage::HistoryItem>, String> {
    let storage = storage.inner().clone();
    tauri::async_runtime::spawn_blocking(move || storage.search(&query))
        .await
        .map_err(|error| format!("search worker failed: {error}"))?
}

#[cfg(not(test))]
#[tauri::command]
async fn list_history_page(
    storage: State<'_, storage::AppStorage>,
    request: storage::HistoryPageRequest,
) -> Result<storage::HistoryPage, String> {
    let storage = storage.inner().clone();
    tauri::async_runtime::spawn_blocking(move || storage.list_page(request))
        .await
        .map_err(|error| format!("history page worker failed: {error}"))?
}

#[cfg(not(test))]
#[tauri::command]
async fn history_search(
    app: tauri::AppHandle,
    window: tauri::WebviewWindow,
    storage: State<'_, storage::AppStorage>,
    reader: State<'_, storage::picker_reader::PickerHistoryReader>,
    request: storage::HistorySearchRequest,
    picker_read: Option<storage::picker_reader::ReadToken>,
) -> Result<storage::HistoryPage, String> {
    if let Some(token) = picker_read {
        require_surface_window(&window, &[MAIN_WINDOW_LABEL], "picker history read")?;
        return reader.search(token, request).await;
    }
    let storage = storage.inner().clone();
    tauri::async_runtime::spawn_blocking(move || {
        if request.mode == storage::HistorySearchMode::Ai && request.applied_descriptor.is_none() {
            return history_search_with_ai_planner(&app, &storage, request);
        }
        storage.history_search(request)
    })
    .await
    .map_err(|error| format!("history search worker failed: {error}"))?
}

#[cfg(not(test))]
#[tauri::command]
fn begin_picker_history_read_session(
    window: tauri::WebviewWindow,
    reader: State<'_, storage::picker_reader::PickerHistoryReader>,
) -> Result<u64, String> {
    require_surface_window(&window, &[MAIN_WINDOW_LABEL], "begin picker history read session")?;
    reader.begin_session()
}

#[cfg(not(test))]
#[tauri::command]
async fn find_start(
    window: tauri::WebviewWindow,
    storage: State<'_, storage::AppStorage>,
    sessions: State<'_, find::FindSessionStore>,
    mut request: find::FindStartRequest,
) -> Result<find::FindStartResponse, String> {
    require_surface_window(&window, &[MAIN_WINDOW_LABEL], "find_start")?;
    request.owner_id = window.label().to_string();
    sessions.start(storage.inner().clone(), request).await
}

#[cfg(not(test))]
#[tauri::command]
fn find_navigate(
    sessions: State<'_, find::FindSessionStore>,
    request: find::FindNavigateRequest,
) -> Result<find::FindNavigateResponse, String> {
    sessions.navigate(request)
}

#[cfg(not(test))]
#[tauri::command]
async fn find_matches_for_items(
    storage: State<'_, storage::AppStorage>,
    sessions: State<'_, find::FindSessionStore>,
    request: find::FindMatchesForItemsRequest,
) -> Result<find::FindMatchesForItemsResponse, String> {
    let storage = storage.inner().clone();
    let sessions = sessions.inner().clone();
    tauri::async_runtime::spawn_blocking(move || {
        sessions.matches_for_items_materialized(&storage, request)
    })
    .await
    .map_err(|error| format!("find matches worker failed: {error}"))?
}

#[cfg(not(test))]
#[tauri::command]
async fn find_target(
    storage: State<'_, storage::AppStorage>,
    sessions: State<'_, find::FindSessionStore>,
    request: find::FindTargetRequest,
) -> Result<find::FindTargetResponse, String> {
    let storage = storage.inner().clone();
    let sessions = sessions.inner().clone();
    tauri::async_runtime::spawn_blocking(move || sessions.target_materialized(&storage, request))
        .await
        .map_err(|error| format!("find target worker failed: {error}"))?
}

#[cfg(not(test))]
#[tauri::command]
fn find_resolve_anchor(
    sessions: State<'_, find::FindSessionStore>,
    request: find::FindResolveAnchorRequest,
) -> Result<find::FindResolveAnchorResponse, String> {
    sessions.resolve_anchor(request)
}

#[cfg(not(test))]
#[tauri::command]
fn find_close(
    window: tauri::WebviewWindow,
    sessions: State<'_, find::FindSessionStore>,
    mut request: find::FindCloseRequest,
) -> Result<find::FindCloseResponse, String> {
    require_surface_window(&window, &[MAIN_WINDOW_LABEL], "find_close")?;
    request.owner_id = Some(window.label().to_string());
    sessions.close(request)
}

#[cfg(not(test))]
#[tauri::command]
fn find_cancel_owner(
    window: tauri::WebviewWindow,
    sessions: State<'_, find::FindSessionStore>,
) -> Result<find::FindCancelOwnerResponse, String> {
    require_surface_window(&window, &[MAIN_WINDOW_LABEL], "find_cancel_owner")?;
    Ok(sessions.cancel_owner(window.label()))
}

#[cfg(not(test))]
fn canonical_folder_scope(query: &str) -> Option<&str> {
    query.split_whitespace().last().filter(|token| {
        *token == "folder:/"
            || token.strip_prefix("folder-id:").is_some_and(|id| id.parse::<i64>().is_ok_and(|id| id > 0))
    })
}

#[cfg(not(test))]
fn history_search_with_ai_planner(
    app: &tauri::AppHandle,
    storage: &storage::AppStorage,
    request: storage::HistorySearchRequest,
) -> Result<storage::HistoryPage, String> {
    let settings = storage.get_settings()?;
    let plan = match ai_planner::plan_history_search(&settings.ai, &request.query, "") {
        Ok(plan) => plan,
        Err(error) => {
            let original_query = request.query.clone();
            let display_query = request
                .display_query
                .clone()
                .unwrap_or_else(|| original_query.clone());
            let mut fallback_request = request;
            fallback_request.mode = storage::HistorySearchMode::Structured;
            fallback_request.explain = true;
            fallback_request.applied_descriptor =
                Some(storage::AppliedSearchDescriptor::for_query(
                    display_query,
                    original_query.clone(),
                    storage::AppliedSearchMode::Ai,
                )?);
            let mut page = storage.history_search(fallback_request)?;
            page.interpreted_query = Some(original_query);
            page.explanation =
                Some("AI search unavailable; using structured local history search.".to_string());
            page.warnings.push(error);
            return Ok(page);
        }
    };
    if plan.intent == ai_planner::AiSearchIntent::HistoryAction {
        return execute_ai_history_action_plan(app, storage, request, plan);
    }
    let display_query = request
        .display_query
        .clone()
        .unwrap_or_else(|| request.query.clone());
    let mut planned_request = request.clone();
    let scope = canonical_folder_scope(&request.query);
    let effective_query = match scope {
        Some(scope) => format!("{} {}", plan.query.trim(), scope),
        None => plan.query.trim().to_string(),
    };
    planned_request.query = effective_query.clone();
    planned_request.mode = storage::HistorySearchMode::Structured;
    planned_request.explain = true;
    planned_request.applied_descriptor = Some(storage::AppliedSearchDescriptor::for_query(
        display_query,
        effective_query,
        storage::AppliedSearchMode::Ai,
    )?);

    let mut page = storage.history_search(planned_request)?;
    page.interpreted_query = Some(plan.query);
    page.explanation = Some(plan.explanation);
    if let Some(question) = plan.needs_clarification {
        page.warnings
            .push(format!("AI clarification suggested: {question}"));
    }
    page.warnings.extend(plan.warnings);
    let _ = app.emit(
        NOTIFICATION_TOAST_EVENT,
        serde_json::json!({
            "title": "AI search",
            "message": page.explanation.clone().unwrap_or_else(|| "Planned history search".to_string()),
            "tone": "info",
            "durationMs": 2800
        }),
    );
    Ok(page)
}

#[cfg(not(test))]
fn execute_ai_history_action_plan(
    app: &tauri::AppHandle,
    storage: &storage::AppStorage,
    request: storage::HistorySearchRequest,
    plan: ai_planner::AiHistorySearchPlan,
) -> Result<storage::HistoryPage, String> {
    match plan
        .action
        .ok_or_else(|| "AI planner returned action intent without action".to_string())?
    {
        ai_planner::AiHistoryActionPlan::RunAiScript { prompt } => {
            let script_context =
                request
                    .ai_context
                    .clone()
                    .unwrap_or(ai_planner::AiScriptContext {
                        current_query: request.query.clone(),
                        visible_item_ids: Vec::new(),
                        active_item_id: None,
                        current_item_id: None,
                        selected_item_ids: Vec::new(),
                    });
            let settings = storage.get_settings()?;
            let script_plan =
                ai_planner::plan_ai_script(&settings.ai, &prompt, script_context.clone())?;
            eprintln!(
                "AI script generated from ai: id={} capabilities={} summary={}",
                script_plan.id,
                script_plan.capabilities.join(","),
                script_plan.summary
            );
            eprintln!("AI script source:\n{}", script_plan.script);

            let action = actions::ActionDefinition {
                id: script_plan.id.clone(),
                title: script_plan.title.clone(),
                description: script_plan.summary.clone(),
                shortcut: None,
                triggers: vec![actions::Trigger::DevRun],
                input: actions::ActionInput {
                    source: actions::ActionInputSource::None,
                    selection: actions::SelectionRequirement::None,
                    kinds: None,
                    mime: None,
                    query: None,
                },
                capabilities: script_plan.capabilities.clone(),
                builtin: false,
                source: actions::ActionSource::Script,
                script: None,
                diagnostics: Vec::new(),
                logging: Some(actions::ActionLogging {
                    name: Some(format!(
                        "{}.jsonl",
                        script_plan.id.replace(['/', '\\'], ".")
                    )),
                    redact: true,
                }),
            };
            let suppression = app
                .state::<clipboard::SelfWriteSuppression>()
                .inner()
                .clone();
            let previous_window = app.state::<window_focus::PreviousWindow>().inner().clone();
            let window = app.get_webview_window(MAIN_WINDOW_LABEL);
            let result = actions::run_temporary_script_action(
                app,
                window.as_ref(),
                storage,
                &suppression,
                &previous_window,
                action,
                &script_plan.script,
                actions::ActionContext {
                    trigger: actions::Trigger::DevRun,
                    shortcut: None,
                    current_item_id: script_context.current_item_id,
                    selected_item_ids: script_context.selected_item_ids.clone(),
                    view: Some(actions::ActionViewContext {
                        query: script_context.current_query.clone(),
                        visible_item_ids: script_context.visible_item_ids.clone(),
                        current_index: None,
                    }),
                },
            );

            let mut refreshed_request = request.clone();
            refreshed_request.query = script_plan
                .display_query
                .as_deref()
                .map(str::trim)
                .unwrap_or("")
                .to_string();
            if let Some(scope) = canonical_folder_scope(&request.query) {
                refreshed_request.query = format!("{} {}", refreshed_request.query, scope);
            }
            refreshed_request.mode = storage::HistorySearchMode::Structured;
            refreshed_request.explain = true;
            refreshed_request.applied_descriptor =
                Some(storage::AppliedSearchDescriptor::for_query(
                    refreshed_request.query.clone(),
                    refreshed_request.query.clone(),
                    storage::AppliedSearchMode::Ai,
                )?);
            let mut page = storage.history_search(refreshed_request)?;
            page.interpreted_query = Some(
                script_plan
                    .display_query
                    .as_deref()
                    .map(str::trim)
                    .unwrap_or("")
                    .to_string(),
            );
            page.explanation = Some(format!("{}: {}", script_plan.summary, result.message));
            if let Some(question) = plan.needs_clarification {
                page.warnings
                    .push(format!("AI clarification suggested: {question}"));
            }
            if result.status == actions::ActionRunStatus::Failed {
                page.warnings
                    .push(format!("AI script failed: {}", result.message));
            }
            page.warnings.extend(plan.warnings);
            page.warnings.extend(script_plan.warnings);
            let _ = app.emit(
                NOTIFICATION_TOAST_EVENT,
                serde_json::json!({
                    "title": "AI action",
                    "message": page.explanation.clone().unwrap_or_else(|| "Updated history items".to_string()),
                    "tone": "info",
                    "durationMs": 2200
                }),
            );
            Ok(page)
        }
    }
}

#[cfg(not(test))]
#[derive(serde::Deserialize)]
#[serde(rename_all = "camelCase")]
struct AiScriptRunRequest {
    prompt: String,
    context: Option<ai_planner::AiScriptContext>,
}

#[cfg(not(test))]
#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
struct AiScriptRunResponse {
    script: String,
    capabilities: Vec<String>,
    summary: String,
    warnings: Vec<String>,
    result: actions::ActionRunResult,
}

#[cfg(not(test))]
#[tauri::command]
fn ai_script_run(
    app: tauri::AppHandle,
    window: tauri::WebviewWindow,
    storage: State<'_, storage::AppStorage>,
    suppression: State<'_, clipboard::SelfWriteSuppression>,
    previous_window: State<'_, window_focus::PreviousWindow>,
    request: AiScriptRunRequest,
) -> Result<AiScriptRunResponse, String> {
    let settings = storage.get_settings()?;
    let context = request.context.unwrap_or(ai_planner::AiScriptContext {
        current_query: String::new(),
        visible_item_ids: Vec::new(),
        active_item_id: None,
        current_item_id: None,
        selected_item_ids: Vec::new(),
    });
    let plan = ai_planner::plan_ai_script(&settings.ai, &request.prompt, context.clone())?;
    eprintln!(
        "AI script generated: id={} capabilities={} summary={}",
        plan.id,
        plan.capabilities.join(","),
        plan.summary
    );
    eprintln!("AI script source:\n{}", plan.script);

    let action = actions::ActionDefinition {
        id: plan.id.clone(),
        title: plan.title.clone(),
        description: plan.summary.clone(),
        shortcut: None,
        triggers: vec![actions::Trigger::DevRun],
        input: actions::ActionInput {
            source: actions::ActionInputSource::None,
            selection: actions::SelectionRequirement::None,
            kinds: None,
            mime: None,
            query: None,
        },
        capabilities: plan.capabilities.clone(),
        builtin: false,
        source: actions::ActionSource::Script,
        script: None,
        diagnostics: Vec::new(),
        logging: Some(actions::ActionLogging {
            name: Some(format!("{}.jsonl", plan.id.replace(['/', '\\'], "."))),
            redact: true,
        }),
    };
    let result = actions::run_temporary_script_action(
        &app,
        Some(&window),
        &storage,
        &suppression,
        &previous_window,
        action,
        &plan.script,
        actions::ActionContext {
            trigger: actions::Trigger::DevRun,
            shortcut: None,
            current_item_id: context.current_item_id,
            selected_item_ids: context.selected_item_ids.clone(),
            view: Some(actions::ActionViewContext {
                query: context.current_query.clone(),
                visible_item_ids: context.visible_item_ids.clone(),
                current_index: None,
            }),
        },
    );

    Ok(AiScriptRunResponse {
        script: plan.script,
        capabilities: plan.capabilities,
        summary: plan.summary,
        warnings: plan.warnings,
        result,
    })
}

#[cfg(not(test))]
#[tauri::command]
fn record_renderer_diagnostic(event: String, detail: Option<String>) {
    let event_name = if event.starts_with("renderer.") || event.starts_with("updater.") {
        event
    } else {
        format!("renderer.{event}")
    };
    diag_log(&event_name, detail.unwrap_or_default());
}

#[cfg(not(test))]
#[tauri::command]
fn show_picker(app: tauri::AppHandle) -> Result<(), String> {
    show_main_window(&app, false)
}

#[cfg(not(test))]
#[tauri::command]
fn hide_picker(
    window: tauri::WebviewWindow,
    sessions: State<'_, find::FindSessionStore>,
) -> Result<(), String> {
    require_surface_window(&window, &[MAIN_WINDOW_LABEL], "hide_picker")?;
    sessions.cancel_owner(window.label());
    host::hide_picker(&window)
}

#[cfg(not(test))]
fn cancel_find_owner<R: tauri::Runtime>(app: &tauri::AppHandle<R>, owner_id: &str) {
    if let Some(sessions) = app.try_state::<find::FindSessionStore>() {
        sessions.cancel_owner(owner_id);
    }
}

#[cfg(not(test))]
#[tauri::command]
fn quit_app(app: tauri::AppHandle) -> Result<(), String> {
    diag_log("app.quit.requested", "renderer command");
    app.exit(0);
    Ok(())
}

#[cfg(not(test))]
#[tauri::command]
fn consume_picker_session_snapshot(
    window: tauri::WebviewWindow,
    session: tauri::State<PickerSessionController>,
) -> Result<PickerSessionSnapshot, String> {
    require_surface_window(
        &window,
        &[MAIN_WINDOW_LABEL],
        "consume_picker_session_snapshot",
    )?;
    Ok(session.consume_snapshot())
}

#[cfg(not(test))]
#[derive(serde::Deserialize)]
#[serde(rename_all = "camelCase")]
struct PickerFocusAckRequest {
    request_id: String,
    item_id: i64,
    ok: bool,
}

#[cfg(not(test))]
#[tauri::command]
fn picker_focus_ack(
    window: tauri::WebviewWindow,
    session: tauri::State<PickerSessionController>,
    request: PickerFocusAckRequest,
) -> Result<(), String> {
    require_surface_window(&window, &[MAIN_WINDOW_LABEL], "picker_focus_ack")?;
    session.acknowledge_focus(&request.request_id, request.item_id, request.ok)
}
#[cfg(not(test))]
#[derive(serde::Deserialize)]
#[serde(rename_all = "camelCase")]
struct PickerFilterAckRequest {
    request_id: String,
    query: String,
    error: Option<String>,
}

#[cfg(not(test))]
#[tauri::command]
fn picker_filter_ack(
    window: tauri::WebviewWindow,
    session: tauri::State<PickerSessionController>,
    request: PickerFilterAckRequest,
) -> Result<(), String> {
    require_surface_window(&window, &[MAIN_WINDOW_LABEL], "picker_filter_ack")?;
    session.acknowledge_filter(&request.request_id, &request.query, request.error)
}

#[cfg(not(test))]
#[tauri::command]
fn open_settings_window(app: tauri::AppHandle) -> Result<(), String> {
    thread::spawn(move || {
        let app_for_main_thread = app.clone();
        if let Err(error) = app.run_on_main_thread(move || {
            if let Err(error) = open_settings_window_on_main_thread(&app_for_main_thread) {
                eprintln!("{error}");
            }
        }) {
            eprintln!("settings window dispatch failed: {error}");
        }
    });
    Ok(())
}

#[cfg(not(test))]
#[tauri::command]
fn open_scenario_settings(app: tauri::AppHandle) -> Result<(), String> {
    open_settings_window(app.clone())?;
    focus_settings_section(app, "scenarios");
    Ok(())
}

#[cfg(not(test))]
#[tauri::command]
fn open_saved_views_settings(app: tauri::AppHandle) -> Result<(), String> {
    open_settings_window(app.clone())?;
    focus_settings_section(app, "history");
    Ok(())
}

#[cfg(not(test))]
#[tauri::command]
fn close_settings_window(window: tauri::WebviewWindow) -> Result<(), String> {
    if window.label() != SETTINGS_WINDOW_LABEL {
        return Err("close_settings_window can only be called from settings".to_string());
    }

    close_product_surface(&window)
}

#[cfg(not(test))]
#[derive(Clone, serde::Serialize)]
#[serde(rename_all = "camelCase")]
struct AppAboutInfo {
    name: &'static str,
    version: &'static str,
    description: &'static str,
    target: &'static str,
}

#[cfg(not(test))]
#[derive(serde::Deserialize, serde::Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub(crate) struct MarkdownOutputPayload {
    title: String,
    markdown: String,
    summary: Option<String>,
    source: Option<String>,
    suggested_file_name: Option<String>,
}

#[cfg(not(test))]
#[derive(Clone, Default)]
struct AiOutputState {
    latest: Arc<Mutex<Option<MarkdownOutputPayload>>>,
}

#[cfg(not(test))]
impl AiOutputState {
    fn set_latest(&self, payload: MarkdownOutputPayload) -> Result<(), String> {
        let mut latest = self
            .latest
            .lock()
            .map_err(|_| "ai-output state lock poisoned".to_string())?;
        *latest = Some(payload);
        Ok(())
    }

    fn latest(&self) -> Result<Option<MarkdownOutputPayload>, String> {
        self.latest
            .lock()
            .map_err(|_| "ai-output state lock poisoned".to_string())
            .map(|latest| latest.clone())
    }
}

#[cfg(not(test))]
#[derive(Default)]
struct AssistantShortcutState(Mutex<Option<Shortcut>>);

#[cfg(not(test))]
#[tauri::command]
fn open_assistant_window(
    app: tauri::AppHandle,
    window: tauri::WebviewWindow,
    state: State<'_, assistant::AssistantState>,
    context: Option<assistant::AssistantContext>,
) -> Result<(), String> {
    require_surface_window(
        &window,
        &[MAIN_WINDOW_LABEL, ASSISTANT_WINDOW_LABEL],
        "open_assistant_window",
    )?;
    if let Some(context) = context {
        state.update_context(context)?;
    }
    spawn_open_assistant_window(app);
    Ok(())
}

#[cfg(not(test))]
#[tauri::command]
fn assistant_quick_prompt(
    app: tauri::AppHandle,
    window: tauri::WebviewWindow,
    state: State<'_, assistant::AssistantState>,
    storage: State<'_, storage::AppStorage>,
    text: String,
    context: assistant::AssistantContext,
) -> Result<(), String> {
    require_surface_window(&window, &[MAIN_WINDOW_LABEL], "assistant_quick_prompt")?;
    state.update_context(context)?;
    state.send(
        app.clone(),
        storage.inner().clone(),
        assistant::AssistantSendRequest {
            text,
            picker_quick_prompt: true,
        },
    )?;
    spawn_open_assistant_window(app);
    Ok(())
}

#[cfg(not(test))]
#[derive(serde::Deserialize)]
#[serde(rename_all = "camelCase")]
struct OpenItemPreviewRequest {
    item_id: i64,
    #[serde(default)]
    show_ocr: bool,
}

#[derive(Clone, Copy, serde::Deserialize, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) enum MetadataFocusTarget {
    Tags,
    Overview,
}

#[cfg(not(test))]
#[derive(serde::Deserialize)]
#[serde(rename_all = "camelCase")]
struct OpenMetadataWindowRequest {
    item_ids: Vec<i64>,
    focus_target: MetadataFocusTarget,
}

#[cfg(not(test))]
#[derive(Clone, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct MetadataEditorPayload {
    snapshot: storage::MetadataSelectionSnapshot,
    focus_target: MetadataFocusTarget,
}

#[cfg(not(test))]
#[derive(Clone, Default)]
struct MetadataEditorState {
    latest: Arc<Mutex<Option<MetadataEditorPayload>>>,
}

#[cfg(not(test))]
impl MetadataEditorState {
    fn set_latest(&self, payload: MetadataEditorPayload) -> Result<(), String> {
        let mut latest = self
            .latest
            .lock()
            .map_err(|_| "metadata state lock poisoned".to_string())?;
        *latest = Some(payload);
        Ok(())
    }

    fn latest(&self) -> Result<Option<MetadataEditorPayload>, String> {
        self.latest
            .lock()
            .map_err(|_| "metadata state lock poisoned".to_string())
            .map(|latest| latest.clone())
    }
}

#[cfg(not(test))]
#[tauri::command]
async fn open_markdown_output(
    app: tauri::AppHandle,
    payload: MarkdownOutputPayload,
) -> Result<(), String> {
    open_ai_output_window(&app, payload)
}

#[cfg(not(test))]
#[tauri::command]
fn open_metadata_window(
    window: tauri::WebviewWindow,
    app: tauri::AppHandle,
    storage: State<'_, storage::AppStorage>,
    request: OpenMetadataWindowRequest,
) -> Result<bool, String> {
    let started_at = Instant::now();
    require_surface_window(&window, &[MAIN_WINDOW_LABEL], "open_metadata_window")?;
    let snapshot = storage.get_metadata_selection_snapshot(storage::MetadataSelectionRequest {
        item_ids: request.item_ids,
    })?;
    let item_ids = snapshot.item_ids.clone();
    let payload = MetadataEditorPayload {
        snapshot,
        focus_target: request.focus_target,
    };
    thread::spawn(move || {
        let app_for_main_thread = app.clone();
        if let Err(error) = app.run_on_main_thread(move || {
            if let Err(error) = open_metadata_editor_window(&app_for_main_thread, payload) {
                eprintln!("metadata window open failed: {error}");
            }
        }) {
            eprintln!("metadata window dispatch failed: {error}");
        }
    });
    diag_log(
        "metadata.open.command.dispatched",
        format!(
            "item_ids={item_ids:?} total_ms={}",
            started_at.elapsed().as_millis()
        ),
    );
    Ok(true)
}

#[cfg(not(test))]
#[tauri::command]
fn pending_metadata_editor(
    window: tauri::WebviewWindow,
    state: State<'_, MetadataEditorState>,
) -> Result<Option<MetadataEditorPayload>, String> {
    require_surface_window(&window, &[METADATA_WINDOW_LABEL], "pending_metadata_editor")?;
    let payload = state.latest()?;
    diag_log(
        "metadata.pending",
        format!(
            "window={} has_payload={} item_count={}",
            window.label(),
            payload.is_some(),
            payload
                .as_ref()
                .map(|payload| payload.snapshot.item_count)
                .unwrap_or_default()
        ),
    );
    Ok(payload)
}

#[cfg(not(test))]
#[tauri::command]
fn close_metadata_window(window: tauri::WebviewWindow) -> Result<(), String> {
    require_surface_window(&window, &[METADATA_WINDOW_LABEL], "close_metadata_window")?;
    let started_at = Instant::now();
    close_product_surface(&window)?;
    diag_log(
        "metadata.close.hide.done",
        format!("elapsed_ms={}", started_at.elapsed().as_millis()),
    );
    Ok(())
}

#[cfg(not(test))]
#[tauri::command]
async fn open_item_preview(
    window: tauri::WebviewWindow,
    app: tauri::AppHandle,
    storage: State<'_, storage::AppStorage>,
    request: OpenItemPreviewRequest,
) -> Result<bool, String> {
    require_surface_window(&window, &[MAIN_WINDOW_LABEL], "open_item_preview")?;
    let storage = storage.inner().clone();
    let payload = tauri::async_runtime::spawn_blocking(move || {
        let mut payload = storage.get_item_preview(request.item_id)?;
        payload.show_ocr = request.show_ocr && payload.content_kind == "image";
        Ok::<_, String>(payload)
    })
    .await
    .map_err(|error| format!("preview worker failed: {error}"))??;
    dispatch_item_preview_open(app, payload);
    Ok(true)
}

#[cfg(not(test))]
#[tauri::command]
fn toggle_item_preview(
    window: tauri::WebviewWindow,
    app: tauri::AppHandle,
    storage: State<'_, storage::AppStorage>,
    state: State<'_, ItemPreviewState>,
    request: OpenItemPreviewRequest,
) -> Result<bool, String> {
    require_surface_window(&window, &[MAIN_WINDOW_LABEL], "toggle_item_preview")?;
    let same_item = state
        .latest()?
        .map(|payload| payload.item_id == request.item_id)
        .unwrap_or(false);
    let visible = state.is_visible();
    diag_log(
        "item-preview.toggle",
        format!(
            "item_id={} same_item={same_item} visible={visible}",
            request.item_id
        ),
    );
    if same_item && visible {
        hide_item_preview_for_app(&app);
        return Ok(false);
    }
    dispatch_item_preview_open(app, storage.get_item_preview(request.item_id)?);
    Ok(true)
}

#[cfg(not(test))]
fn dispatch_item_preview_open(app: tauri::AppHandle, payload: storage::ItemPreviewPayload) {
    thread::spawn(move || {
        let app_for_main_thread = app.clone();
        if let Err(error) = app.run_on_main_thread(move || {
            if let Err(error) = open_item_preview_window(&app_for_main_thread, payload) {
                eprintln!("item preview window open failed: {error}");
            }
        }) {
            eprintln!("item preview window dispatch failed: {error}");
        }
    });
}

#[cfg(not(test))]
#[tauri::command]
fn pending_item_preview(
    window: tauri::WebviewWindow,
    state: State<'_, ItemPreviewState>,
) -> Result<Option<storage::ItemPreviewPayload>, String> {
    require_surface_window(
        &window,
        &[ITEM_PREVIEW_WINDOW_LABEL],
        "pending_item_preview",
    )?;
    state.latest()
}

#[cfg(not(test))]
#[tauri::command]
async fn load_item_preview_image(
    window: tauri::WebviewWindow,
    storage: State<'_, storage::AppStorage>,
    item_id: i64,
) -> Result<String, String> {
    require_surface_window(
        &window,
        &[ITEM_PREVIEW_WINDOW_LABEL, MAIN_WINDOW_LABEL],
        "load_item_preview_image",
    )?;
    let storage = storage.inner().clone();
    tauri::async_runtime::spawn_blocking(move || storage.read_item_preview_image_data_url(item_id))
        .await
        .map_err(|error| format!("preview image worker failed: {error}"))?
}

#[cfg(not(test))]
#[tauri::command]
fn pending_ai_output(
    window: tauri::WebviewWindow,
    state: State<'_, AiOutputState>,
) -> Result<Option<MarkdownOutputPayload>, String> {
    require_surface_window(&window, &[AI_OUTPUT_WINDOW_LABEL], "pending_ai_output")?;
    state.latest()
}

#[cfg(not(test))]
#[tauri::command]
fn copy_markdown_output(
    window: tauri::WebviewWindow,
    app: tauri::AppHandle,
    suppression: State<'_, clipboard::SelfWriteSuppression>,
    markdown: String,
) -> Result<(), String> {
    require_surface_window(&window, &[AI_OUTPUT_WINDOW_LABEL], "copy_markdown_output")?;
    let hash = storage::hash_text(&markdown);
    suppression.suppress_hash(hash.clone());
    app.clipboard().write_text(markdown).map_err(|error| {
        suppression.clear_if_hash(&hash);
        format!("failed to copy markdown output: {error}")
    })
}

#[cfg(not(test))]
#[tauri::command]
fn add_markdown_output_to_history(
    window: tauri::WebviewWindow,
    storage: State<'_, storage::AppStorage>,
    markdown: String,
) -> Result<i64, String> {
    require_surface_window(
        &window,
        &[AI_OUTPUT_WINDOW_LABEL],
        "add_markdown_output_to_history",
    )?;
    let hash = storage::hash_text(&markdown);
    storage.insert_text(&markdown, &hash)
}

#[cfg(not(test))]
#[tauri::command]
fn export_markdown_output(
    window: tauri::WebviewWindow,
    app: tauri::AppHandle,
    payload: MarkdownOutputPayload,
) -> Result<String, String> {
    require_surface_window(&window, &[AI_OUTPUT_WINDOW_LABEL], "export_markdown_output")?;
    let document_dir = app
        .path()
        .document_dir()
        .map_err(|error| format!("failed to resolve Documents folder: {error}"))?;
    let export_dir = document_dir.join("Copicu").join("Exports");
    std::fs::create_dir_all(&export_dir).map_err(|error| {
        format!(
            "failed to create export folder {}: {error}",
            export_dir.display()
        )
    })?;
    let file_name = markdown_output::safe_file_name(
        payload
            .suggested_file_name
            .as_deref()
            .unwrap_or(payload.title.as_str()),
    );
    let path = markdown_output::unique_path(&export_dir, &file_name);
    std::fs::write(&path, payload.markdown)
        .map_err(|error| format!("failed to write markdown file {}: {error}", path.display()))?;
    Ok(path.to_string_lossy().into_owned())
}

#[cfg(not(test))]
#[tauri::command]
fn position_notifications_window(app: tauri::AppHandle) -> Result<(), String> {
    setup_notifications_window(&app)?;
    position_notifications_window_for_monitor(&app)
}

#[cfg(not(test))]
#[tauri::command]
fn resolve_ui_host_request(
    window: tauri::WebviewWindow,
    app: tauri::AppHandle,
    ui_host: State<'_, ui_host::UiHostState>,
    request: ui_host::UiHostResolveRequest,
) -> Result<(), String> {
    require_surface_window(&window, &[UI_HOST_WINDOW_LABEL], "resolve_ui_host_request")?;
    ui_host.resolve(request, || {
        if let Some(window) = app.get_webview_window(UI_HOST_WINDOW_LABEL) {
            close_product_surface(&window)?;
        }
        Ok(())
    })
}

#[cfg(not(test))]
#[tauri::command]
fn pending_ui_host_request(
    window: tauri::WebviewWindow,
    ui_host: State<'_, ui_host::UiHostState>,
) -> Result<Option<serde_json::Value>, String> {
    require_surface_window(&window, &[UI_HOST_WINDOW_LABEL], "pending_ui_host_request")?;
    ui_host.active_request()
}

#[cfg(not(test))]
#[tauri::command]
fn write_history_item(
    app: tauri::AppHandle,
    storage: State<'_, storage::AppStorage>,
    suppression: State<'_, clipboard::SelfWriteSuppression>,
    id: i64,
) -> Result<(), String> {
    host::write_item(&app, &storage, &suppression, id)
}

#[cfg(not(test))]
#[tauri::command]
async fn mark_history_item_used(
    storage: State<'_, storage::AppStorage>,
    id: i64,
) -> Result<(), String> {
    let storage = storage.inner().clone();
    tauri::async_runtime::spawn_blocking(move || host::mark_used(&storage, id))
        .await
        .map_err(|error| format!("mark used worker failed: {error}"))?
}

#[cfg(not(test))]
#[tauri::command]
async fn set_history_items_marked(
    storage: State<'_, storage::AppStorage>,
    request: storage::SetHistoryItemsMarkedRequest,
) -> Result<(), String> {
    let storage = storage.inner().clone();
    tauri::async_runtime::spawn_blocking(move || storage.set_items_marked(request))
        .await
        .map_err(|error| format!("mark items worker failed: {error}"))?
}

#[cfg(not(test))]
#[tauri::command]
async fn set_history_query_marked(
    window: tauri::WebviewWindow,
    storage: State<'_, storage::AppStorage>,
    request: storage::SetHistoryQueryMarkedRequest,
) -> Result<(), String> {
    require_surface_window(&window, &[MAIN_WINDOW_LABEL], "set_history_query_marked")?;
    let storage = storage.inner().clone();
    tauri::async_runtime::spawn_blocking(move || storage.set_query_marked(request))
        .await
        .map_err(|error| format!("mark query worker failed: {error}"))?
}

#[cfg(not(test))]
#[tauri::command]
async fn clear_marked_history_items(storage: State<'_, storage::AppStorage>) -> Result<(), String> {
    let storage = storage.inner().clone();
    tauri::async_runtime::spawn_blocking(move || storage.clear_marked())
        .await
        .map_err(|error| format!("clear marks worker failed: {error}"))?
}

#[cfg(not(test))]
#[tauri::command]
async fn count_marked_history_items(
    storage: State<'_, storage::AppStorage>,
) -> Result<i64, String> {
    let storage = storage.inner().clone();
    tauri::async_runtime::spawn_blocking(move || storage.count_marked())
        .await
        .map_err(|error| format!("count marks worker failed: {error}"))?
}

#[cfg(not(test))]
#[tauri::command]
async fn update_history_item_text(
    window: tauri::WebviewWindow,
    storage: State<'_, storage::AppStorage>,
    id: i64,
    text: String,
) -> Result<(), String> {
    require_surface_window(&window, &[MAIN_WINDOW_LABEL], "update_history_item_text")?;
    let storage = storage.inner().clone();
    tauri::async_runtime::spawn_blocking(move || storage.update_item_text(id, text))
        .await
        .map_err(|error| format!("content edit worker failed: {error}"))?
}

#[cfg(not(test))]
#[tauri::command]
async fn get_metadata_selection_snapshot(
    window: tauri::WebviewWindow,
    storage: State<'_, storage::AppStorage>,
    request: storage::MetadataSelectionRequest,
) -> Result<storage::MetadataSelectionSnapshot, String> {
    require_surface_window(
        &window,
        &[MAIN_WINDOW_LABEL, METADATA_WINDOW_LABEL],
        "get_metadata_selection_snapshot",
    )?;
    let storage = storage.inner().clone();
    tauri::async_runtime::spawn_blocking(move || storage.get_metadata_selection_snapshot(request))
        .await
        .map_err(|error| format!("metadata snapshot worker failed: {error}"))?
}

#[cfg(not(test))]
#[tauri::command]
async fn apply_metadata_selection_intent(
    window: tauri::WebviewWindow,
    app: tauri::AppHandle,
    storage: State<'_, storage::AppStorage>,
    intent: storage::MetadataSelectionIntent,
) -> Result<storage::MetadataSelectionApplyResult, String> {
    require_surface_window(
        &window,
        &[MAIN_WINDOW_LABEL, METADATA_WINDOW_LABEL],
        "apply_metadata_selection_intent",
    )?;
    let storage = storage.inner().clone();
    let result = tauri::async_runtime::spawn_blocking(move || {
        storage.apply_metadata_selection_intent(intent)
    })
    .await
    .map_err(|error| format!("metadata selection worker failed: {error}"))??;
    let item_ids = result.snapshot.item_ids.clone();
    if let Err(error) = app.emit(
        METADATA_SELECTION_SAVED_EVENT,
        serde_json::json!({ "itemIds": item_ids.clone() }),
    ) {
        eprintln!("metadata selection saved emit failed: {error}");
    }
    if let Err(error) = app.emit(
        HISTORY_CHANGED_EVENT,
        serde_json::json!({ "itemIds": item_ids }),
    ) {
        eprintln!("history changed emit failed: {error}");
    }
    Ok(result)
}

#[cfg(not(test))]
#[tauri::command]
async fn list_folders(window: tauri::WebviewWindow, storage: State<'_, storage::AppStorage>) -> Result<Vec<storage::FolderSummary>, String> {
    require_surface_window(&window, &[MAIN_WINDOW_LABEL, METADATA_WINDOW_LABEL, SETTINGS_WINDOW_LABEL], "list_folders")?;
    let storage = storage.inner().clone();
    tauri::async_runtime::spawn_blocking(move || storage.list_folders())
        .await
        .map_err(|error| format!("folders worker failed: {error}"))?
}
#[cfg(not(test))]
#[tauri::command]
async fn root_item_count(window: tauri::WebviewWindow, storage: State<'_, storage::AppStorage>) -> Result<i64, String> {
    require_surface_window(&window, &[MAIN_WINDOW_LABEL], "root_item_count")?;
    let storage = storage.inner().clone();
    tauri::async_runtime::spawn_blocking(move || storage.root_item_count())
        .await
        .map_err(|error| format!("root count worker failed: {error}"))?
}

#[cfg(not(test))]
#[tauri::command]
fn create_folder(window: tauri::WebviewWindow, app: tauri::AppHandle, storage: State<'_, storage::AppStorage>, parent_id: Option<i64>, name: String) -> Result<storage::FolderSummary, String> {
    require_surface_window(&window, &[MAIN_WINDOW_LABEL], "create_folder")?;
    let folder = storage.create_folder(parent_id, &name)?;
    let _ = app.emit(HISTORY_CHANGED_EVENT, serde_json::json!({ "foldersChanged": true }));
    Ok(folder)
}

#[cfg(not(test))]
#[tauri::command]
fn create_folder_path(window: tauri::WebviewWindow, app: tauri::AppHandle, storage: State<'_, storage::AppStorage>, path: String) -> Result<storage::FolderSummary, String> {
    require_surface_window(&window, &[MAIN_WINDOW_LABEL], "create_folder_path")?;
    let folder = storage.create_folder_path(&path)?;
    if let Err(error) = app.emit(HISTORY_CHANGED_EVENT, serde_json::json!({ "foldersChanged": true })) {
        eprintln!("folder creation emit failed: {error}");
    }
    Ok(folder)
}

#[cfg(not(test))]
#[tauri::command]
fn rename_folder(window: tauri::WebviewWindow, app: tauri::AppHandle, storage: State<'_, storage::AppStorage>, id: i64, name: String) -> Result<storage::FolderSummary, String> {
    require_surface_window(&window, &[MAIN_WINDOW_LABEL], "rename_folder")?;
    let folder = storage.rename_folder(id, &name)?;
    let _ = app.emit(HISTORY_CHANGED_EVENT, serde_json::json!({ "foldersChanged": true }));
    Ok(folder)
}

#[cfg(not(test))]
#[tauri::command]
fn move_folder(window: tauri::WebviewWindow, app: tauri::AppHandle, storage: State<'_, storage::AppStorage>, id: i64, parent_id: Option<i64>) -> Result<storage::FolderSummary, String> {
    require_surface_window(&window, &[MAIN_WINDOW_LABEL], "move_folder")?;
    let folder = storage.move_folder(id, parent_id)?;
    let _ = app.emit(HISTORY_CHANGED_EVENT, serde_json::json!({ "foldersChanged": true }));
    Ok(folder)
}

#[cfg(not(test))]
#[tauri::command]
fn folder_delete_preview(window: tauri::WebviewWindow, storage: State<'_, storage::AppStorage>, id: i64) -> Result<storage::FolderDeletePreview, String> {
    require_surface_window(&window, &[MAIN_WINDOW_LABEL], "folder_delete_preview")?;
    storage.folder_delete_preview(id)
}

#[cfg(not(test))]
#[tauri::command]
fn delete_folder(window: tauri::WebviewWindow, app: tauri::AppHandle, storage: State<'_, storage::AppStorage>, id: i64, delete_clips: bool, delete_descendants: bool) -> Result<storage::FolderDeletePreview, String> {
    require_surface_window(&window, &[MAIN_WINDOW_LABEL], "delete_folder")?;
    let preview = storage.delete_folder(id, delete_clips, delete_descendants)?;
    let _ = app.emit(HISTORY_CHANGED_EVENT, serde_json::json!({ "foldersChanged": true }));
    Ok(preview)
}

#[cfg(not(test))]
#[tauri::command]
fn move_history_items_to_folder(window: tauri::WebviewWindow, app: tauri::AppHandle, storage: State<'_, storage::AppStorage>, item_ids: Vec<i64>, folder_id: Option<i64>, folder_path: Option<String>) -> Result<usize, String> {
    require_surface_window(&window, &[MAIN_WINDOW_LABEL], "move_history_items_to_folder")?;
    let changed = match folder_path {
        Some(path) => storage.move_history_items_to_folder_path(item_ids, &path)?,
        None => storage.move_history_items_to_folder(item_ids, folder_id)?,
    };
    let _ = app.emit(HISTORY_CHANGED_EVENT, serde_json::json!({ "foldersChanged": true }));
    Ok(changed)
}

#[cfg(not(test))]
#[tauri::command]
fn copy_history_items_to_folder(window: tauri::WebviewWindow, app: tauri::AppHandle, storage: State<'_, storage::AppStorage>, item_ids: Vec<i64>, folder_id: Option<i64>, folder_path: Option<String>) -> Result<serde_json::Value, String> {
    require_surface_window(&window, &[MAIN_WINDOW_LABEL], "copy_history_items_to_folder")?;
    let result = storage.copy_history_items_to_folder(item_ids, folder_id, folder_path.as_deref())?;
    let _ = app.emit(HISTORY_CHANGED_EVENT, serde_json::json!({ "foldersChanged": true }));
    serde_json::to_value(result).map_err(|e| e.to_string())
}

#[cfg(not(test))]
#[tauri::command]
fn get_capture_folder_destination(window: tauri::WebviewWindow, storage: State<'_, storage::AppStorage>) -> Result<Option<i64>, String> {
    require_surface_window(&window, &[MAIN_WINDOW_LABEL], "get_capture_folder_destination")?;
    storage.get_capture_folder_destination()
}

#[cfg(not(test))]
#[tauri::command]
fn get_capture_folder_destination_state(window: tauri::WebviewWindow, storage: State<'_, storage::AppStorage>) -> Result<storage::CaptureFolderDestinationState, String> {
    require_surface_window(&window, &[MAIN_WINDOW_LABEL], "get_capture_folder_destination_state")?;
    storage.get_capture_folder_destination_state()
}

#[cfg(not(test))]
#[tauri::command]
fn set_capture_folder_destination(window: tauri::WebviewWindow, storage: State<'_, storage::AppStorage>, folder_id: Option<i64>, armed: Option<bool>) -> Result<Option<i64>, String> {
    require_surface_window(&window, &[MAIN_WINDOW_LABEL], "set_capture_folder_destination")?;
    storage.set_capture_folder_destination(folder_id, armed.unwrap_or(folder_id.is_some()))
}

#[cfg(not(test))]
#[tauri::command]
fn consume_capture_folder_feedback(window: tauri::WebviewWindow, storage: State<'_, storage::AppStorage>) -> Result<Vec<storage::CaptureFolderFeedback>, String> {
    require_surface_window(&window, &[MAIN_WINDOW_LABEL], "consume_capture_folder_feedback")?;
    Ok(storage.consume_capture_folder_feedback())
}

#[cfg(not(test))]
#[tauri::command]
async fn create_history_item(
    window: tauri::WebviewWindow,
    app: tauri::AppHandle,
    storage: State<'_, storage::AppStorage>,
    request: storage::CreateHistoryItemRequest,
) -> Result<storage::CreateHistoryItemResult, String> {
    require_surface_window(&window, &[MAIN_WINDOW_LABEL], "create_history_item")?;
    let storage = storage.inner().clone();
    let result = tauri::async_runtime::spawn_blocking(move || storage.create_text_item(request))
        .await
        .map_err(|error| format!("create item worker failed: {error}"))??;
    if let Err(error) = app.emit(
        HISTORY_CHANGED_EVENT,
        serde_json::json!({
            "itemId": result.id,
            "contentKind": "text",
        }),
    ) {
        eprintln!("history changed emit failed: {error}");
    }
    Ok(result)
}

#[cfg(not(test))]
#[tauri::command]
async fn delete_history_item(
    window: tauri::WebviewWindow,
    storage: State<'_, storage::AppStorage>,
    id: i64,
) -> Result<(), String> {
    require_surface_window(&window, &[MAIN_WINDOW_LABEL], "delete_history_item")?;
    let storage = storage.inner().clone();
    tauri::async_runtime::spawn_blocking(move || storage.delete_item(id))
        .await
        .map_err(|error| format!("delete item worker failed: {error}"))?
}

#[cfg(not(test))]
#[tauri::command]
async fn get_history_item(
    storage: State<'_, storage::AppStorage>,
    id: i64,
) -> Result<storage::HistoryItem, String> {
    let storage = storage.inner().clone();
    tauri::async_runtime::spawn_blocking(move || storage.get_item(id))
        .await
        .map_err(|error| format!("load item worker failed: {error}"))?
}

#[cfg(not(test))]
#[tauri::command]
async fn get_history_items_preview(
    window: tauri::WebviewWindow,
    storage: State<'_, storage::AppStorage>,
    ids: Vec<i64>,
    applied_descriptor: Option<storage::AppliedSearchDescriptor>,
) -> Result<Vec<storage::HistoryItem>, String> {
    require_surface_window(&window, &[MAIN_WINDOW_LABEL], "get_history_items_preview")?;
    let storage = storage.inner().clone();
    tauri::async_runtime::spawn_blocking(move || storage.get_items_preview(ids, applied_descriptor))
        .await
        .map_err(|error| format!("preview refresh worker failed: {error}"))?
}

#[cfg(not(test))]
#[tauri::command]
async fn set_history_item_inbox(
    window: tauri::WebviewWindow,
    storage: State<'_, storage::AppStorage>,
    item_id: i64,
    inbox: bool,
) -> Result<(), String> {
    require_surface_window(&window, &[MAIN_WINDOW_LABEL], "set_history_item_inbox")?;
    let storage = storage.inner().clone();
    tauri::async_runtime::spawn_blocking(move || storage.set_history_item_inbox(item_id, inbox))
        .await
        .map_err(|error| format!("inbox worker failed: {error}"))?
}

#[cfg(not(test))]
#[tauri::command]
async fn choose_clip_export_folder(
    window: tauri::WebviewWindow,
    storage: State<'_, storage::AppStorage>,
) -> Result<Option<String>, String> {
    use tauri_plugin_dialog::DialogExt;
    use std::sync::atomic::Ordering;
    require_surface_window(&window, &[MAIN_WINDOW_LABEL], "choose_clip_export_folder")?;
    if EXPORT_DIALOG_OPEN.swap(true, Ordering::SeqCst) { return Err("An export destination dialog is already open".into()); }
    let storage = storage.inner().clone();
    let result = tauri::async_runtime::spawn_blocking(move || {
        let settings = storage.get_settings()?;
        let suggested = match clip_export::suggested_folder(&settings.export.default_folder, None) {
            Some(path) => Some(path),
            None => storage.last_export_folder()?,
        };
        let mut dialog = window.app_handle().dialog().file().set_parent(&window).set_title("Save selected clips — choose destination");
        if let Some(path) = suggested {
            clip_export::destination(&path)?;
            dialog = dialog.set_directory(path);
        }
        dialog.blocking_pick_folder().map(|path| {
            let path = path.into_path().map_err(|_| "Invalid local destination")?;
            let path = path.to_string_lossy().to_string();
            clip_export::destination(&path)?;
            Ok(path)
        }).transpose()
    }).await.map_err(|_| "Destination dialog failed".to_string());
    EXPORT_DIALOG_OPEN.store(false, Ordering::SeqCst);
    result?
}

#[cfg(not(test))]
#[tauri::command]
async fn begin_clip_export(
    window: tauri::WebviewWindow, storage: State<'_, storage::AppStorage>,
    exports: State<'_, clip_export::batch::ExportState>, folder: String,
    ids: Vec<i64>, compressed: bool, allow_ai: bool,
) -> Result<String, String> {
    require_surface_window(&window, &[MAIN_WINDOW_LABEL], "begin_clip_export")?;
    exports.begin(&storage, &folder, ids, compressed, allow_ai)
}

#[cfg(not(test))]
#[tauri::command]
async fn next_clip_export(
    window: tauri::WebviewWindow, app: tauri::AppHandle, token: String,
) -> Result<clip_export::ItemResult, String> {
    require_surface_window(&window, &[MAIN_WINDOW_LABEL], "next_clip_export")?;
    tauri::async_runtime::spawn_blocking(move || app.state::<clip_export::batch::ExportState>().next(&app.state::<storage::AppStorage>(), &token))
        .await.map_err(|_| "Export worker failed".to_string())?
}

#[cfg(not(test))]
#[tauri::command]
async fn finish_clip_export(
    window: tauri::WebviewWindow, app: tauri::AppHandle, token: String, publish: bool,
) -> Result<clip_export::batch::Finished, String> {
    require_surface_window(&window, &[MAIN_WINDOW_LABEL], "finish_clip_export")?;
    tauri::async_runtime::spawn_blocking(move || app.state::<clip_export::batch::ExportState>().finish(&app.state::<storage::AppStorage>(), &token, publish))
        .await.map_err(|_| "Export finalization failed".to_string())?
}

#[cfg(not(test))]
#[tauri::command]
async fn confirm_clip_export_ai(window: tauri::WebviewWindow, storage: State<'_, storage::AppStorage>, count: usize) -> Result<bool, String> {
    use tauri_plugin_dialog::{DialogExt, MessageDialogButtons};
    use std::sync::atomic::Ordering;
    require_surface_window(&window, &[MAIN_WINDOW_LABEL], "confirm_clip_export_ai")?;
    if count == 0 || count > 10_000 { return Err("Invalid AI export scope".into()); }
    let settings = storage.get_settings()?;
    if !settings.export.ai_names || !settings.ai.enabled || settings.export.naming_model.trim().is_empty() { return Ok(false); }
    if EXPORT_DIALOG_OPEN.swap(true, Ordering::SeqCst) { return Err("An export dialog is already open".into()); }
    let message = format!("This export includes {count} clips and may make up to {count} naming requests, sequentially with no retries. AI naming sends up to 4,000 characters of each supported text clip to your configured AI provider using model {}. Do not include secrets, credentials or personal data. Automatic detection is not exhaustive. Images use conventional names and are not sent. Continue with AI, or use conventional names for this export?", settings.export.naming_model);
    let answer = tauri::async_runtime::spawn_blocking(move || window.app_handle().dialog().message(message).parent(&window).title("AI export names: confirm remote content").buttons(MessageDialogButtons::OkCancelCustom("Continue with AI".into(), "Use conventional names".into())).blocking_show())
        .await.map_err(|_| "AI naming confirmation failed".to_string());
    EXPORT_DIALOG_OPEN.store(false, Ordering::SeqCst);
    answer
}

#[cfg(not(test))]
#[tauri::command]
async fn clip_export_models(window: tauri::WebviewWindow, storage: State<'_, storage::AppStorage>, ai: Option<storage::AiSettings>) -> Result<assistant::AssistantModelCatalog, String> {
    require_surface_window(&window, &[SETTINGS_WINDOW_LABEL], "clip_export_models")?;
    let settings = match ai { Some(settings) => settings, None => storage.get_settings()?.ai };
    if settings.endpoint.len() > 2048 || settings.api_key.len() > 8192 {
        return Err("AI provider settings are too long".into());
    }
    tauri::async_runtime::spawn_blocking(move || assistant::list_models_for_settings(&settings)).await.map_err(|_| "Model catalog worker failed".to_string())?
}

#[cfg(not(test))]
#[tauri::command]
async fn open_clip_export_folder(
    window: tauri::WebviewWindow,
    folder: String,
) -> Result<(), String> {
    require_surface_window(&window, &[MAIN_WINDOW_LABEL], "open_clip_export_folder")?;
    tauri::async_runtime::spawn_blocking(move || clip_export::open_destination(&folder))
        .await.map_err(|_| "Could not open destination folder".to_string())?
}

#[cfg(not(test))]
#[tauri::command]
async fn export_selected_clip(
    window: tauri::WebviewWindow,
    storage: State<'_, storage::AppStorage>,
    item_id: i64,
    ordinal: usize,
    folder: String,
) -> Result<clip_export::ItemResult, String> {
    require_surface_window(&window, &[MAIN_WINDOW_LABEL], "export_selected_clip")?;
    let storage = storage.inner().clone();
    tauri::async_runtime::spawn_blocking(move || clip_export::export_item(&storage, item_id, ordinal, &folder))
        .await.map_err(|_| "Export worker failed".to_string())?
}

#[cfg(not(test))]
#[tauri::command]
async fn get_settings(
    storage: State<'_, storage::AppStorage>,
) -> Result<storage::AppSettings, String> {
    let storage = storage.inner().clone();
    tauri::async_runtime::spawn_blocking(move || storage.get_settings())
        .await
        .map_err(|error| format!("settings worker failed: {error}"))?
}

#[cfg(not(test))]
#[tauri::command]
fn update_settings(
    window: tauri::WebviewWindow,
    app: tauri::AppHandle,
    storage: State<'_, storage::AppStorage>,
    mut settings: storage::AppSettings,
) -> Result<storage::AppSettings, String> {
    require_surface_window(&window, &[SETTINGS_WINDOW_LABEL], "update_settings")?;
    settings.general.global_shortcut =
        normalize_picker_global_shortcut(&settings.general.global_shortcut)?;
    settings.general.inbox_shortcut =
        normalize_optional_single_shortcut(&settings.general.inbox_shortcut, "inbox")?;
    if settings.general.inbox_shortcut.is_empty() {
        return Err("inbox shortcut cannot be empty".to_string());
    }
    settings.general.paste_next_shortcut =
        normalize_optional_single_shortcut(&settings.general.paste_next_shortcut, "paste next")?;
    if settings.general.paste_next_shortcut.is_empty() {
        return Err("paste next shortcut cannot be empty".to_string());
    }
    settings.picker.pin_toggle_shortcut =
        normalize_optional_single_shortcut(&settings.picker.pin_toggle_shortcut, "pin toggle")?;
    settings.picker.settings_shortcut =
        normalize_optional_single_shortcut(&settings.picker.settings_shortcut, "settings")?;
    settings.picker.preview_shortcut =
        normalize_optional_single_shortcut(&settings.picker.preview_shortcut, "preview")?;
    settings.picker.external_editor_shortcut = normalize_optional_single_shortcut(
        &settings.picker.external_editor_shortcut,
        "external editor",
    )?;
    settings.picker.image_ocr_shortcut = normalize_optional_single_shortcut(
        &settings.picker.image_ocr_shortcut, "image OCR",
    )?;
    validate_image_ocr_shortcut(&storage, &settings)?;
    let current_settings = storage.get_settings()?;
    validate_inbox_shortcut(&app, &storage, &settings)?;
    validate_paste_next_shortcut(&app, &storage, &settings)?;
    apply_inbox_shortcut_from_settings(&app, &settings)?;
    if let Err(error) = apply_paste_next_shortcut_from_settings(&app, &settings) {
        if let Err(restore_error) = apply_inbox_shortcut_from_settings(&app, &current_settings) {
            eprintln!("inbox shortcut restore failed after paste next error: {restore_error}");
        }
        return Err(error);
    }
    let requested_launch_on_startup = settings.general.launch_on_startup;
    if let Err(error) = sync_autostart_setting(
        &app,
        current_settings.general.launch_on_startup,
        requested_launch_on_startup,
    ) {
        if let Err(restore_error) = apply_paste_next_shortcut_from_settings(&app, &current_settings)
        {
            eprintln!("paste next shortcut restore failed after autostart error: {restore_error}");
        }
        if let Err(restore_error) = apply_inbox_shortcut_from_settings(&app, &current_settings) {
            eprintln!("inbox shortcut restore failed after autostart error: {restore_error}");
        }
        return Err(error);
    }
    let next_settings = match storage.update_settings(settings) {
        Ok(settings) => settings,
        Err(error) => {
            if let Err(restore_error) =
                apply_paste_next_shortcut_from_settings(&app, &current_settings)
            {
                eprintln!(
                    "paste next shortcut restore failed after settings error: {restore_error}"
                );
            }
            if let Err(restore_error) = apply_inbox_shortcut_from_settings(&app, &current_settings)
            {
                eprintln!("inbox shortcut restore failed after settings error: {restore_error}");
            }
            if let Err(restore_error) = sync_autostart_setting(
                &app,
                requested_launch_on_startup,
                current_settings.general.launch_on_startup,
            ) {
                eprintln!("autostart restore failed after settings error: {restore_error}");
            }
            return Err(error);
        }
    };
    apply_capture_enabled_state(&app, next_settings.general.capture_enabled)?;
    apply_tray_shortcuts(&app, &next_settings)?;
    apply_picker_keep_open_window_policy(&app, &next_settings);
    actions::refresh_script_action_cache(&storage)?;
    refresh_global_shortcuts_from_storage(&app, &storage)?;
    Ok(next_settings)
}

#[cfg(not(test))]
#[tauri::command]
fn set_external_editor_shortcut(
    window: tauri::WebviewWindow,
    app: tauri::AppHandle,
    storage: State<'_, storage::AppStorage>,
    shortcut: String,
) -> Result<storage::AppSettings, String> {
    require_surface_window(
        &window,
        &[SETTINGS_WINDOW_LABEL],
        "set_external_editor_shortcut",
    )?;
    let normalized = normalize_optional_single_shortcut(&shortcut, "external editor")?;
    let previous_settings = storage.get_settings()?;
    if previous_settings.picker.external_editor_shortcut == normalized {
        refresh_external_editor_shortcut_from_settings(&app, &previous_settings);
        return Ok(previous_settings);
    }

    let mut next_settings = previous_settings.clone();
    next_settings.picker.external_editor_shortcut = normalized.clone();
    let persisted = storage.update_settings(next_settings)?;
    refresh_external_editor_shortcut_from_settings(&app, &persisted);
    let status = app
        .try_state::<CurrentExternalEditorShortcut>()
        .map(|current| current.status())
        .ok_or_else(|| "external editor shortcut state unavailable".to_string())?;
    if normalized.is_empty() || status.registered {
        return Ok(persisted);
    }

    let registration_error = status
        .error
        .unwrap_or_else(|| "shortcut registration failed".to_string());
    let restored = storage.update_settings(previous_settings)?;
    refresh_external_editor_shortcut_from_settings(&app, &restored);
    Err(format!(
        "External editor shortcut was not saved: {registration_error}"
    ))
}

#[cfg(not(test))]
#[tauri::command]
fn set_picker_keep_open(
    window: tauri::WebviewWindow,
    storage: State<'_, storage::AppStorage>,
    keep_open: bool,
) -> Result<storage::AppSettings, String> {
    require_surface_window(&window, &[MAIN_WINDOW_LABEL], "set_picker_keep_open")?;
    let mut settings = storage.get_settings()?;
    settings.picker.hide_on_focus_lost = !keep_open;
    let next_settings = storage.update_settings(settings)?;
    apply_picker_keep_open_policy_to_window(&window, &next_settings)?;
    diag_log(
        "picker.keep_open",
        format!(
            "keep_open={keep_open} hide_on_focus_lost={}",
            next_settings.picker.hide_on_focus_lost
        ),
    );
    Ok(next_settings)
}

#[cfg(not(test))]
#[tauri::command]
fn set_picker_search_trigger_mode(
    window: tauri::WebviewWindow,
    app: tauri::AppHandle,
    storage: State<'_, storage::AppStorage>,
    mode: storage::SearchTriggerMode,
) -> Result<storage::AppSettings, String> {
    require_surface_window(
        &window,
        &[MAIN_WINDOW_LABEL],
        "set_picker_search_trigger_mode",
    )?;
    let next_settings = storage.update_search_trigger_mode(mode)?;
    if let Err(error) = app.emit_to(
        SETTINGS_WINDOW_LABEL,
        SETTINGS_UPDATED_EVENT,
        next_settings.clone(),
    ) {
        diag_log(
            "picker.search_trigger_mode.sync_failed",
            format!("error={error}"),
        );
    }
    diag_log(
        "picker.search_trigger_mode",
        format!("mode={:?}", next_settings.picker.search_trigger_mode),
    );
    Ok(next_settings)
}

#[cfg(not(test))]
#[tauri::command]
fn set_picker_folder_sidebar_width(
    window: tauri::WebviewWindow,
    app: tauri::AppHandle,
    storage: State<'_, storage::AppStorage>,
    width: u32,
) -> Result<storage::AppSettings, String> {
    require_surface_window(&window, &[MAIN_WINDOW_LABEL], "set_picker_folder_sidebar_width")?;
    let next_settings = storage.update_folder_sidebar_width(width)?;
    if let Err(error) = app.emit_to(SETTINGS_WINDOW_LABEL, SETTINGS_UPDATED_EVENT, next_settings.clone()) {
        diag_log("picker.folder_sidebar_width.sync_failed", format!("error={error}"));
    }
    Ok(next_settings)
}

#[cfg(not(test))]
#[tauri::command]
fn set_picker_default_search_scopes(
    window: tauri::WebviewWindow,
    app: tauri::AppHandle,
    storage: State<'_, storage::AppStorage>,
    included: Vec<storage::SearchDefaultScope>,
    excluded: Vec<storage::SearchPlanTextScopeV1>,
) -> Result<storage::AppSettings, String> {
    require_surface_window(
        &window,
        &[MAIN_WINDOW_LABEL],
        "set_picker_default_search_scopes",
    )?;
    let next_settings = storage.update_default_search_scopes(included, excluded)?;
    if let Err(error) = app.emit_to(
        SETTINGS_WINDOW_LABEL,
        SETTINGS_UPDATED_EVENT,
        next_settings.clone(),
    ) {
        diag_log(
            "picker.default_search_scopes.sync_failed",
            format!("error={error}"),
        );
    }
    diag_log(
        "picker.default_search_scopes",
        format!(
            "included={:?} excluded={:?}",
            next_settings.picker.default_search_scopes,
            next_settings.picker.default_excluded_search_scopes
        ),
    );
    Ok(next_settings)
}

#[cfg(not(test))]
#[tauri::command]
fn edit_scripts_in_vscode(
    window: tauri::WebviewWindow,
    app: tauri::AppHandle,
    storage: State<'_, storage::AppStorage>,
) -> Result<(), String> {
    require_surface_window(&window, &[SETTINGS_WINDOW_LABEL], "edit_scripts_in_vscode")?;
    script_editor::open_scripts_path_in_vscode(&app, &storage, None)
}

#[cfg(not(test))]
#[tauri::command]
fn edit_script_in_vscode(
    window: tauri::WebviewWindow,
    app: tauri::AppHandle,
    storage: State<'_, storage::AppStorage>,
    path: String,
) -> Result<(), String> {
    require_surface_window(&window, &[SETTINGS_WINDOW_LABEL], "edit_script_in_vscode")?;
    script_editor::open_scripts_path_in_vscode(&app, &storage, Some(Path::new(&path)))
}

#[cfg(not(test))]
#[tauri::command]
fn list_external_editors(
    window: tauri::WebviewWindow,
    storage: State<'_, storage::AppStorage>,
) -> Result<Vec<external_editor::ExternalEditorCandidate>, String> {
    require_surface_window(
        &window,
        &[MAIN_WINDOW_LABEL, SETTINGS_WINDOW_LABEL],
        "list_external_editors",
    )?;
    let settings = storage.get_settings()?;
    Ok(external_editor::detect_external_editors(
        &settings.editor.external_editor_path,
    ))
}

#[cfg(not(test))]
#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
struct ExternalEditorLaunch {
    editor_name: String,
}

#[cfg(not(test))]
#[tauri::command]
fn edit_history_item_external(
    window: tauri::WebviewWindow,
    app: tauri::AppHandle,
    storage: State<'_, storage::AppStorage>,
    item_id: i64,
) -> Result<ExternalEditorLaunch, String> {
    require_surface_window(&window, &[MAIN_WINDOW_LABEL], "edit_history_item_external")?;
    let item = storage.get_item(item_id)?;
    if item.content_kind() != "text" {
        return Err("External editing currently supports text items only.".to_string());
    }
    let settings = storage.get_settings()?;
    let editor =
        match external_editor::resolve_external_editor(&settings.editor.external_editor_path) {
            Ok(editor) => editor,
            Err(error) => {
                spawn_open_settings_window(app.clone());
                focus_settings_section(app.clone(), "editor");
                return Err(error);
            }
        };
    let session_folder = storage
        .db_path()
        .parent()
        .ok_or_else(|| "Could not resolve the external editor session folder.".to_string())?
        .join("external-editor");
    std::fs::create_dir_all(&session_folder)
        .map_err(|error| format!("Could not create the external editor session folder: {error}"))?;
    let session_id = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|value| value.as_millis())
        .unwrap_or_default();
    let session_path = session_folder.join(format!("item-{item_id}-{session_id}.txt"));
    std::fs::write(&session_path, item.text())
        .map_err(|error| format!("Could not prepare the external editor file: {error}"))?;

    let launch = ExternalEditorLaunch {
        editor_name: editor.name.clone(),
    };
    let storage = storage.inner().clone();
    thread::Builder::new()
        .name(format!("copicu-external-editor-{item_id}"))
        .spawn(move || {
            let result = (|| {
                let status = external_editor::launch_and_wait(&editor, &session_path)?;
                if !status.success() {
                    return Err(format!(
                        "{} exited before the edit completed ({status}). The session file was kept at {}.",
                        editor.name,
                        session_path.display()
                    ));
                }
                let edited_text = std::fs::read_to_string(&session_path)
                    .map_err(|error| format!("Could not read the edited file: {error}"))?;
                let changed = edited_text != item.text();
                if changed {
                    storage.update_item_text(item_id, edited_text)?;
                    let app_for_main_thread = app.clone();
                    app.run_on_main_thread(move || {
                        if let Err(error) = app_for_main_thread.emit(
                            HISTORY_CHANGED_EVENT,
                            serde_json::json!({
                                "itemId": item_id,
                                "contentKind": "text",
                            }),
                        ) {
                            eprintln!("external editor history changed emit failed: {error}");
                        }
                    })
                    .map_err(|error| {
                        format!("Could not refresh history after external editing: {error}")
                    })?;
                }
                if let Err(error) = std::fs::remove_file(&session_path) {
                    eprintln!(
                        "external editor session cleanup failed for {}: {error}",
                        session_path.display()
                    );
                }
                Ok(changed)
            })();

            let (message, tone) = match result {
                Ok(true) => (
                    "Saved changes back to clipboard history.".to_string(),
                    actions::ToastTone::Success,
                ),
                Ok(false) => (
                    "Closed without changing the clipboard item.".to_string(),
                    actions::ToastTone::Info,
                ),
                Err(error) => (error, actions::ToastTone::Warning),
            };
            emit_toast_on_main_thread(
                app,
                actions::ActionToast {
                    title: Some("External editor".to_string()),
                    message,
                    tone,
                    duration_ms: Some(5_000),
                },
                "external editor completion",
            );
        })
        .map_err(|error| format!("Could not start the external editor session: {error}"))?;
    Ok(launch)
}

#[cfg(not(test))]
fn normalize_picker_global_shortcut(input: &str) -> Result<String, String> {
    let sequence = hotkeys::HotkeySequence::parse(input)
        .map_err(|error| format!("invalid picker shortcut: {error}"))?;
    if !sequence.is_simple() {
        return Err("picker shortcut must be a single shortcut, not a sequence".to_string());
    }
    let normalized = sequence.to_string();
    if shortcut_from_label(&normalized).is_none() {
        return Err(format!("unsupported picker shortcut: {normalized}"));
    }
    Ok(normalized)
}

#[cfg(not(test))]
fn normalize_optional_single_shortcut(input: &str, label: &str) -> Result<String, String> {
    let trimmed = input.trim();
    if trimmed.is_empty() {
        return Ok(String::new());
    }

    let sequence = hotkeys::HotkeySequence::parse(trimmed)
        .map_err(|error| format!("invalid {label} shortcut: {error}"))?;
    if !sequence.is_simple() {
        return Err(format!(
            "{label} shortcut must be a single shortcut, not a sequence"
        ));
    }
    let normalized = sequence.to_string();
    if shortcut_from_label(&normalized).is_none() {
        return Err(format!("unsupported {label} shortcut: {normalized}"));
    }
    Ok(normalized)
}

#[cfg(not(test))]
fn validate_image_ocr_shortcut(
    storage: &storage::AppStorage,
    settings: &storage::AppSettings,
) -> Result<(), String> {
    let label = settings.picker.image_ocr_shortcut.as_str();
    if label.is_empty() {
        return Ok(());
    }
    let reserved = [
        settings.general.global_shortcut.as_str(), settings.general.inbox_shortcut.as_str(),
        settings.general.paste_next_shortcut.as_str(), settings.picker.pin_toggle_shortcut.as_str(),
        settings.picker.settings_shortcut.as_str(), settings.picker.preview_shortcut.as_str(),
        settings.picker.external_editor_shortcut.as_str(),
        COMMAND_PALETTE_SHORTCUT_LABEL, METADATA_SHORTCUT_LABEL, ASSISTANT_SHORTCUT_LABEL,
        ACTIVE_PREVIOUS_SHORTCUT_LABEL, ACTIVE_NEXT_SHORTCUT_LABEL,
        "F2", "Ctrl+F2", "Shift+F2", "F6", "Ctrl+I", "Ctrl+D", "Ctrl+P", "Ctrl+Shift+L",
        "Ctrl+C", "Ctrl+V", "Ctrl+X", "Ctrl+A", "Ctrl+N", "Ctrl+F", "Ctrl+Z", "Ctrl+Y", "Alt+S",
    ];
    if !label.contains('+') || label.starts_with("Shift+") ||
        ["Enter", "Escape", "Tab", "Backspace", "Delete", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "PageUp", "PageDown"].contains(&label.rsplit('+').next().unwrap_or("")) ||
        reserved.contains(&label) ||
        storage.list_saved_history_views()?.iter().any(|view| view.hotkey.as_deref() == Some(label)) ||
        actions::list_actions(storage)?.iter().any(|action| {
            action.source == actions::ActionSource::Script &&
                actions::normalize_shortcut_string(action.shortcut.as_deref())
                    .is_some_and(|shortcut| shortcut.split(", ").next() == Some(label))
        })
    {
        return Err("Choose an unused modified key for image OCR, for example Ctrl+Alt+O.".into());
    }
    Ok(())
}

#[cfg(not(test))]
fn validate_paste_next_shortcut<R: tauri::Runtime>(
    app: &tauri::AppHandle<R>,
    storage: &storage::AppStorage,
    settings: &storage::AppSettings,
) -> Result<(), String> {
    let label = &settings.general.paste_next_shortcut;
    let conflicting_app_shortcuts = [
        settings.general.global_shortcut.as_str(),
        settings.general.inbox_shortcut.as_str(),
        settings.picker.settings_shortcut.as_str(),
        settings.picker.preview_shortcut.as_str(),
        settings.picker.external_editor_shortcut.as_str(),
        COMMAND_PALETTE_SHORTCUT_LABEL,
        METADATA_SHORTCUT_LABEL,
        ASSISTANT_SHORTCUT_LABEL,
        ACTIVE_PREVIOUS_SHORTCUT_LABEL,
        ACTIVE_NEXT_SHORTCUT_LABEL,
    ];
    if conflicting_app_shortcuts
        .iter()
        .any(|candidate| !candidate.is_empty() && *candidate == label)
    {
        return Err(format!(
            "paste next shortcut conflicts with an app shortcut: {label}"
        ));
    }
    if storage
        .list_saved_history_views()?
        .iter()
        .any(|view| view.hotkey.as_deref() == Some(label))
    {
        return Err(format!(
            "paste next shortcut conflicts with a saved view: {label}"
        ));
    }
    if actions::list_actions(storage)?.iter().any(|action| {
        action.source == actions::ActionSource::Script
            && actions::normalize_shortcut_string(action.shortcut.as_deref()).as_deref()
                == Some(label)
    }) {
        return Err(format!(
            "paste next shortcut conflicts with a script action: {label}"
        ));
    }

    let shortcut = shortcut_from_label(label)
        .ok_or_else(|| format!("unsupported paste next shortcut: {label}"))?;
    let current = app
        .try_state::<CurrentPasteNextShortcut>()
        .and_then(|state| state.get());
    if current == Some(shortcut) && app.global_shortcut().is_registered(shortcut) {
        return Ok(());
    }
    if app.global_shortcut().is_registered(shortcut) {
        return Err(format!(
            "paste next shortcut is already registered: {label}"
        ));
    }
    app.global_shortcut()
        .register(shortcut)
        .map_err(|error| format!("paste next shortcut registration failed for {label}: {error}"))?;
    app.global_shortcut().unregister(shortcut).map_err(|error| {
        format!("paste next shortcut registration cleanup failed for {label}: {error}")
    })
}
#[cfg(not(test))]
fn validate_inbox_shortcut<R: tauri::Runtime>(
    app: &tauri::AppHandle<R>,
    storage: &storage::AppStorage,
    settings: &storage::AppSettings,
) -> Result<(), String> {
    let label = settings.general.inbox_shortcut.as_str();
    let candidates = [
        settings.general.global_shortcut.as_str(),
        settings.general.paste_next_shortcut.as_str(),
        settings.picker.pin_toggle_shortcut.as_str(),
        settings.picker.settings_shortcut.as_str(),
        settings.picker.preview_shortcut.as_str(),
        settings.picker.external_editor_shortcut.as_str(),
        COMMAND_PALETTE_SHORTCUT_LABEL,
        METADATA_SHORTCUT_LABEL,
        ASSISTANT_SHORTCUT_LABEL,
        ACTIVE_PREVIOUS_SHORTCUT_LABEL,
        ACTIVE_NEXT_SHORTCUT_LABEL,
    ];
    if candidates
        .iter()
        .any(|candidate| !candidate.is_empty() && *candidate == label)
    {
        return Err(format!(
            "inbox shortcut conflicts with an app shortcut: {label}"
        ));
    }
    if storage
        .list_saved_history_views()?
        .iter()
        .any(|view| view.hotkey.as_deref() == Some(label))
    {
        return Err(format!(
            "inbox shortcut conflicts with a saved view: {label}"
        ));
    }
    if actions::list_actions(storage)?.iter().any(|action| {
        actions::normalize_shortcut_string(action.shortcut.as_deref()).as_deref() == Some(label)
    }) {
        return Err(format!(
            "inbox shortcut conflicts with a script action: {label}"
        ));
    }
    let shortcut =
        shortcut_from_label(label).ok_or_else(|| format!("unsupported inbox shortcut: {label}"))?;
    let current = app
        .try_state::<CurrentInboxShortcut>()
        .and_then(|state| state.get());
    if current == Some(shortcut) && app.global_shortcut().is_registered(shortcut) {
        return Ok(());
    }
    if app.global_shortcut().is_registered(shortcut) {
        return Err(format!("inbox shortcut is already registered: {label}"));
    }
    app.global_shortcut()
        .register(shortcut)
        .map_err(|error| format!("inbox shortcut registration failed for {label}: {error}"))?;
    app.global_shortcut()
        .unregister(shortcut)
        .map_err(|error| format!("inbox shortcut registration cleanup failed for {label}: {error}"))
}
#[cfg(not(test))]
fn apply_inbox_shortcut_from_settings<R: tauri::Runtime>(
    app: &tauri::AppHandle<R>,
    settings: &storage::AppSettings,
) -> Result<(), String> {
    let current = app
        .try_state::<CurrentInboxShortcut>()
        .ok_or_else(|| "inbox shortcut state not ready".to_string())?;
    let label = settings.general.inbox_shortcut.trim();
    let next =
        shortcut_from_label(label).ok_or_else(|| format!("unsupported inbox shortcut: {label}"))?;
    let previous = current.get();
    if previous == Some(next) && app.global_shortcut().is_registered(next) {
        current.set_status(NativeShortcutStatus {
            label: label.to_string(),
            registered: true,
            supported: true,
            error: None,
        });
        return Ok(());
    }
    if app.global_shortcut().is_registered(next) {
        let error = format!("inbox shortcut is already registered: {label}");
        current.set_status(NativeShortcutStatus {
            label: label.to_string(),
            registered: false,
            supported: true,
            error: Some(error.clone()),
        });
        return Err(error);
    }
    app.global_shortcut().register(next).map_err(|error| {
        let message = format!("inbox shortcut registration failed for {label}: {error}");
        current.set_status(NativeShortcutStatus {
            label: label.to_string(),
            registered: false,
            supported: true,
            error: Some(message.clone()),
        });
        message
    })?;
    if let Some(previous) = previous.filter(|value| *value != next) {
        let _ = app.global_shortcut().unregister(previous);
    }
    current.set(Some(next));
    current.set_status(NativeShortcutStatus {
        label: label.to_string(),
        registered: true,
        supported: true,
        error: None,
    });
    Ok(())
}

#[cfg(not(test))]
fn normalize_saved_view_hotkey<R: tauri::Runtime>(
    app: &tauri::AppHandle<R>,
    storage: &storage::AppStorage,
    hotkey: Option<String>,
    editing_id: Option<i64>,
) -> Result<Option<String>, String> {
    let Some(input) = hotkey else { return Ok(None) };
    let normalized = normalize_optional_single_shortcut(&input, "saved view")?;
    if normalized.is_empty() {
        return Ok(None);
    }
    if normalized.starts_with("Ctrl+Alt+") {
        return Err(format!(
            "saved view shortcut uses Ctrl+Alt, which is AltGr on many keyboard layouts: {normalized}. Use Ctrl+Shift instead"
        ));
    }
    let shortcut = shortcut_from_label(&normalized)
        .ok_or_else(|| format!("unsupported saved view shortcut: {normalized}"))?;
    let settings = storage.get_settings()?;
    if normalized == settings.general.global_shortcut
        || normalized == settings.general.inbox_shortcut
        || normalized == settings.general.paste_next_shortcut
        || normalized == settings.picker.pin_toggle_shortcut
        || normalized == settings.picker.settings_shortcut
        || normalized == settings.picker.external_editor_shortcut
        || normalized == COMMAND_PALETTE_SHORTCUT_LABEL
        || normalized == METADATA_SHORTCUT_LABEL
        || normalized == ASSISTANT_SHORTCUT_LABEL
        || normalized == ACTIVE_PREVIOUS_SHORTCUT_LABEL
        || normalized == ACTIVE_NEXT_SHORTCUT_LABEL
    {
        return Err(format!(
            "saved view shortcut conflicts with an app shortcut: {normalized}"
        ));
    }
    let existing_views = storage.list_saved_history_views()?;
    let retains_own_hotkey = existing_views.iter().any(|view| {
        Some(view.id) == editing_id && view.hotkey.as_deref() == Some(normalized.as_str())
    });
    for view in &existing_views {
        if Some(view.id) != editing_id && view.hotkey.as_deref() == Some(normalized.as_str()) {
            return Err(format!(
                "saved view shortcut already belongs to {}",
                view.title
            ));
        }
    }
    if retains_own_hotkey {
        return Ok(Some(normalized));
    }
    for action in actions::list_actions(storage)? {
        if actions::normalize_shortcut_string(action.shortcut.as_deref()).as_deref()
            == Some(&normalized)
        {
            return Err(format!(
                "saved view shortcut conflicts with script action {}",
                action.title
            ));
        }
    }
    if app.global_shortcut().is_registered(shortcut) {
        return Err(format!(
            "saved view shortcut is already registered: {normalized}"
        ));
    }
    app.global_shortcut().register(shortcut).map_err(|error| {
        format!("saved view shortcut registration failed for {normalized}: {error}")
    })?;
    if let Err(error) = app.global_shortcut().unregister(shortcut) {
        return Err(format!(
            "saved view shortcut registration cleanup failed for {normalized}: {error}"
        ));
    }
    Ok(Some(normalized))
}

#[cfg(not(test))]
#[tauri::command]
async fn list_tags(
    storage: State<'_, storage::AppStorage>,
) -> Result<Vec<storage::TagSummary>, String> {
    let storage = storage.inner().clone();
    tauri::async_runtime::spawn_blocking(move || storage.list_tags())
        .await
        .map_err(|error| format!("tags worker failed: {error}"))?
}

#[cfg(not(test))]
#[tauri::command]
fn list_saved_history_views(
    storage: State<'_, storage::AppStorage>,
) -> Result<Vec<storage::SavedHistoryView>, String> {
    storage.list_saved_history_views()
}

#[cfg(not(test))]
#[tauri::command]
fn create_saved_history_view(
    window: tauri::WebviewWindow,
    app: tauri::AppHandle,
    storage: State<'_, storage::AppStorage>,
    mut request: storage::CreateSavedHistoryViewRequest,
) -> Result<storage::SavedHistoryView, String> {
    require_surface_window(
        &window,
        &[MAIN_WINDOW_LABEL, SETTINGS_WINDOW_LABEL],
        "create_saved_history_view",
    )?;
    request.hotkey = normalize_saved_view_hotkey(&app, &storage, request.hotkey, None)?;
    let view = storage.create_saved_history_view(request)?;
    refresh_global_shortcuts_from_storage(&app, &storage)?;
    Ok(view)
}

#[cfg(not(test))]
#[tauri::command]
fn update_saved_history_view(
    window: tauri::WebviewWindow,
    app: tauri::AppHandle,
    storage: State<'_, storage::AppStorage>,
    mut request: storage::UpdateSavedHistoryViewRequest,
) -> Result<storage::SavedHistoryView, String> {
    require_surface_window(
        &window,
        &[SETTINGS_WINDOW_LABEL],
        "update_saved_history_view",
    )?;
    request.hotkey = normalize_saved_view_hotkey(&app, &storage, request.hotkey, Some(request.id))?;
    let view = storage.update_saved_history_view(request)?;
    refresh_global_shortcuts_from_storage(&app, &storage)?;
    Ok(view)
}

#[cfg(not(test))]
#[tauri::command]
fn delete_saved_history_view(
    window: tauri::WebviewWindow,
    app: tauri::AppHandle,
    storage: State<'_, storage::AppStorage>,
    id: i64,
) -> Result<(), String> {
    require_surface_window(
        &window,
        &[SETTINGS_WINDOW_LABEL],
        "delete_saved_history_view",
    )?;
    storage.delete_saved_history_view(id)?;
    refresh_global_shortcuts_from_storage(&app, &storage)
}

#[cfg(not(test))]
#[tauri::command]
fn open_saved_history_view(
    window: tauri::WebviewWindow,
    app: tauri::AppHandle,
    storage: State<'_, storage::AppStorage>,
    id: i64,
) -> Result<(), String> {
    require_surface_window(&window, &[SETTINGS_WINDOW_LABEL], "open_saved_history_view")?;
    let view = storage.get_saved_history_view(id)?;
    open_picker_for_saved_history_view(app, view, true)
}

#[cfg(not(test))]
#[tauri::command]
fn list_scenarios(
    window: tauri::WebviewWindow,
    storage: State<'_, storage::AppStorage>,
) -> Result<Vec<storage::Scenario>, String> {
    require_surface_window(
        &window,
        &[MAIN_WINDOW_LABEL, SETTINGS_WINDOW_LABEL],
        "list_scenarios",
    )?;
    storage.list_scenarios()
}

#[cfg(not(test))]
#[tauri::command]
fn create_scenario(
    window: tauri::WebviewWindow,
    storage: State<'_, storage::AppStorage>,
    request: storage::CreateScenarioRequest,
) -> Result<storage::Scenario, String> {
    require_surface_window(&window, &[SETTINGS_WINDOW_LABEL], "create_scenario")?;
    storage.create_scenario(request)
}

#[cfg(not(test))]
#[tauri::command]
fn create_scenario_from_query(
    window: tauri::WebviewWindow,
    storage: State<'_, storage::AppStorage>,
    request: storage::CreateScenarioFromQueryRequest,
) -> Result<storage::Scenario, String> {
    require_surface_window(
        &window,
        &[MAIN_WINDOW_LABEL, SETTINGS_WINDOW_LABEL],
        "create_scenario_from_query",
    )?;
    storage.create_scenario_from_query(request)
}

#[cfg(not(test))]
#[tauri::command]
fn update_scenario_from_query(
    window: tauri::WebviewWindow,
    storage: State<'_, storage::AppStorage>,
    request: storage::UpdateScenarioFromQueryRequest,
) -> Result<storage::Scenario, String> {
    require_surface_window(
        &window,
        &[SETTINGS_WINDOW_LABEL],
        "update_scenario_from_query",
    )?;
    storage.update_scenario_from_query(request)
}

#[cfg(not(test))]
#[tauri::command]
fn update_scenario(
    window: tauri::WebviewWindow,
    storage: State<'_, storage::AppStorage>,
    request: storage::UpdateScenarioRequest,
) -> Result<storage::Scenario, String> {
    require_surface_window(&window, &[SETTINGS_WINDOW_LABEL], "update_scenario")?;
    storage.update_scenario(request)
}

#[cfg(not(test))]
#[tauri::command]
fn delete_scenario(
    window: tauri::WebviewWindow,
    app: tauri::AppHandle,
    storage: State<'_, storage::AppStorage>,
    state: State<'_, scenario::ActiveScenarioState>,
    id: i64,
) -> Result<(), String> {
    require_surface_window(&window, &[SETTINGS_WINDOW_LABEL], "delete_scenario")?;
    storage.delete_scenario(id)?;
    if state
        .snapshot()?
        .is_some_and(|session| session.scenario_id == id)
    {
        state.clear()?;
        app.emit(
            SCENARIO_SESSION_CHANGED_EVENT,
            Option::<storage::ActiveScenarioSession>::None,
        )
        .map_err(|error| format!("failed to emit scenario stop: {error}"))?;
    }
    Ok(())
}

#[cfg(not(test))]
#[tauri::command]
fn get_active_scenario_session(
    window: tauri::WebviewWindow,
    state: State<'_, scenario::ActiveScenarioState>,
) -> Result<Option<storage::ActiveScenarioSession>, String> {
    require_surface_window(
        &window,
        &[MAIN_WINDOW_LABEL, SETTINGS_WINDOW_LABEL],
        "get_active_scenario_session",
    )?;
    state.snapshot()
}

#[cfg(not(test))]
#[tauri::command]
fn activate_scenario(
    window: tauri::WebviewWindow,
    app: tauri::AppHandle,
    storage: State<'_, storage::AppStorage>,
    state: State<'_, scenario::ActiveScenarioState>,
    id: i64,
) -> Result<storage::ActiveScenarioSession, String> {
    require_surface_window(
        &window,
        &[MAIN_WINDOW_LABEL, SETTINGS_WINDOW_LABEL],
        "activate_scenario",
    )?;
    let scenario = storage.get_scenario(id)?;
    open_picker_for_history_query(app.clone(), scenario.query.clone(), None)?;
    let session = state.activate(scenario)?;
    app.emit(SCENARIO_SESSION_CHANGED_EVENT, Some(session.clone()))
        .map_err(|error| format!("failed to emit scenario activation: {error}"))?;
    Ok(session)
}

#[cfg(not(test))]
#[tauri::command]
fn stop_active_scenario(
    window: tauri::WebviewWindow,
    app: tauri::AppHandle,
    state: State<'_, scenario::ActiveScenarioState>,
) -> Result<(), String> {
    require_surface_window(
        &window,
        &[MAIN_WINDOW_LABEL, SETTINGS_WINDOW_LABEL],
        "stop_active_scenario",
    )?;
    state.clear()?;
    app.emit(
        SCENARIO_SESSION_CHANGED_EVENT,
        Option::<storage::ActiveScenarioSession>::None,
    )
    .map_err(|error| format!("failed to emit scenario stop: {error}"))
}

#[cfg(not(test))]
#[tauri::command]
fn get_capture_tag_context(
    window: tauri::WebviewWindow,
    context: State<'_, clipboard::CaptureTagContextState>,
) -> Result<Option<clipboard::CaptureTagContextSnapshot>, String> {
    require_surface_window(&window, &[MAIN_WINDOW_LABEL], "get_capture_tag_context")?;
    context.snapshot()
}

#[cfg(not(test))]
#[tauri::command]
fn arm_capture_tag_context(
    window: tauri::WebviewWindow,
    storage: State<'_, storage::AppStorage>,
    context: State<'_, clipboard::CaptureTagContextState>,
    view_id: i64,
) -> Result<clipboard::CaptureTagContextSnapshot, String> {
    require_surface_window(&window, &[MAIN_WINDOW_LABEL], "arm_capture_tag_context")?;
    let view = storage.get_saved_history_view(view_id)?;
    context.arm(view.id, view.title, view.query, view.capture_tags)
}

#[cfg(not(test))]
#[tauri::command]
fn stop_capture_tag_context(
    window: tauri::WebviewWindow,
    context: State<'_, clipboard::CaptureTagContextState>,
) -> Result<(), String> {
    require_surface_window(&window, &[MAIN_WINDOW_LABEL], "stop_capture_tag_context")?;
    context.clear()
}

#[cfg(not(test))]
#[tauri::command]
fn create_tag(
    window: tauri::WebviewWindow,
    storage: State<'_, storage::AppStorage>,
    request: storage::CreateTagRequest,
) -> Result<storage::TagSummary, String> {
    require_surface_window(&window, &[SETTINGS_WINDOW_LABEL], "create_tag")?;
    storage.create_tag(request)
}

#[cfg(not(test))]
#[tauri::command]
fn update_tag_config(
    window: tauri::WebviewWindow,
    storage: State<'_, storage::AppStorage>,
    request: storage::UpdateTagConfigRequest,
) -> Result<storage::TagSummary, String> {
    require_surface_window(&window, &[SETTINGS_WINDOW_LABEL], "update_tag_config")?;
    storage.update_tag_config(request)
}

#[cfg(not(test))]
#[tauri::command]
fn delete_tag(
    window: tauri::WebviewWindow,
    app: tauri::AppHandle,
    storage: State<'_, storage::AppStorage>,
    state: State<'_, scenario::ActiveScenarioState>,
    id: i64,
) -> Result<(), String> {
    require_surface_window(&window, &[SETTINGS_WINDOW_LABEL], "delete_tag")?;
    let deleted = storage
        .list_tags()?
        .into_iter()
        .find(|tag| tag.id == id)
        .ok_or_else(|| format!("tag not found: {id}"))?;
    let active_before = state.snapshot()?;
    storage.delete_tag(id)?;
    if let Some(active) = active_before {
        let removed_from_active = active
            .tags
            .iter()
            .any(|tag| tag.eq_ignore_ascii_case(&deleted.label));
        if removed_from_active {
            let refreshed = state.activate(storage.get_scenario(active.scenario_id)?)?;
            app.emit(SCENARIO_SESSION_CHANGED_EVENT, refreshed)
                .map_err(|error| format!("failed to refresh active scenario: {error}"))?;
        }
    }
    app.emit(HISTORY_CHANGED_EVENT, ())
        .map_err(|error| format!("failed to emit history change after tag deletion: {error}"))
}

#[cfg(not(test))]
#[tauri::command]
fn normalize_hotkey_sequence(input: String) -> HotkeyNormalizationResult {
    let trimmed = input.trim();
    if trimmed.is_empty() {
        return HotkeyNormalizationResult {
            normalized: None,
            valid: true,
            error: None,
        };
    }

    match hotkeys::HotkeySequence::parse(trimmed) {
        Ok(sequence) => HotkeyNormalizationResult {
            normalized: Some(sequence.to_string()),
            valid: true,
            error: None,
        },
        Err(error) => HotkeyNormalizationResult {
            normalized: None,
            valid: false,
            error: Some(error),
        },
    }
}

#[cfg(not(test))]
#[tauri::command]
fn list_builtin_actions() -> Vec<actions::ActionDefinition> {
    actions::builtin_actions()
}

#[cfg(not(test))]
#[tauri::command]
fn list_actions(
    app: tauri::AppHandle,
    storage: State<'_, storage::AppStorage>,
) -> Result<Vec<actions::ActionDefinition>, String> {
    let actions = actions::list_actions(&storage)?;
    refresh_global_shortcuts_from_storage(&app, &storage)?;
    Ok(actions)
}

#[cfg(not(test))]
#[tauri::command]
fn refresh_script_action_cache(
    app: tauri::AppHandle,
    storage: State<'_, storage::AppStorage>,
) -> Result<Vec<actions::ActionDefinition>, String> {
    actions::refresh_script_action_cache(&storage)?;
    let actions = actions::list_actions(&storage)?;
    refresh_global_shortcuts_from_storage(&app, &storage)?;
    Ok(actions)
}

#[cfg(not(test))]
#[tauri::command]
fn open_picker_for_tag(app: tauri::AppHandle, slug: String) -> Result<(), String> {
    open_picker_for_tag_slug(app, slug)
}

#[cfg(not(test))]
#[tauri::command]
fn list_script_action_diagnostics(
    storage: State<'_, storage::AppStorage>,
) -> Result<Vec<storage::CachedScriptDiagnostic>, String> {
    storage.list_cached_script_diagnostics()
}

#[cfg(not(test))]
#[tauri::command]
fn run_action(
    app: tauri::AppHandle,
    window: tauri::WebviewWindow,
    storage: State<'_, storage::AppStorage>,
    suppression: State<'_, clipboard::SelfWriteSuppression>,
    previous_window: State<'_, window_focus::PreviousWindow>,
    request: actions::RunActionRequest,
) -> actions::ActionRunResult {
    // Extraction must run on a worker, even if an older renderer calls this command.
    if actions::is_image_ocr_action(&request.action_id) {
        return actions::ActionRunResult {
            action_id: request.action_id,
            status: actions::ActionRunStatus::Failed,
            message: "Use the image OCR command.".into(),
            toasts: Vec::new(),
            effects: Vec::new(),
            verification: None,
        };
    }
    actions::run_action(
        &app,
        Some(&window),
        &storage,
        &suppression,
        &previous_window,
        request,
    )
}

#[cfg(not(test))]
#[tauri::command]
async fn run_image_ocr_action(
    app: tauri::AppHandle,
    window: tauri::WebviewWindow,
    request: actions::RunActionRequest,
) -> Result<actions::ActionRunResult, String> {
    require_surface_window(&window, &[MAIN_WINDOW_LABEL, ITEM_PREVIEW_WINDOW_LABEL], "run_image_ocr_action")?;
    if !actions::is_image_ocr_action(&request.action_id) {
        return Err("Unknown OCR action.".into());
    }
    if window.label() == ITEM_PREVIEW_WINDOW_LABEL {
        let [id] = request.context.selected_item_ids.as_slice() else {
            return Err("Select one image to run OCR.".into());
        };
        require_current_ocr_preview(&app, *id)?;
    }
    tauri::async_runtime::spawn_blocking(move || {
        let storage = app.state::<storage::AppStorage>();
        let suppression = app.state::<clipboard::SelfWriteSuppression>();
        let previous_window = app.state::<window_focus::PreviousWindow>();
        actions::run_action(&app, None, &storage, &suppression, &previous_window, request)
    })
    .await
    .map_err(|_| "Local OCR worker failed.".into())
}

#[cfg(not(test))]
fn require_current_ocr_preview(app: &tauri::AppHandle, item_id: i64) -> Result<(), String> {
    if app.state::<ItemPreviewState>().latest()?.is_some_and(|item| {
        item.item_id == item_id && item.content_kind == "image"
    }) {
        Ok(())
    } else {
        Err("That image is no longer in the preview.".into())
    }
}

#[cfg(not(test))]
#[tauri::command]
async fn load_item_preview_ocr(
    window: tauri::WebviewWindow,
    app: tauri::AppHandle,
    storage: State<'_, storage::AppStorage>,
    item_id: i64,
) -> Result<Option<String>, String> {
    require_surface_window(&window, &[ITEM_PREVIEW_WINDOW_LABEL], "load_item_preview_ocr")?;
    require_current_ocr_preview(&app, item_id)?;
    let storage = storage.inner().clone();
    tauri::async_runtime::spawn_blocking(move || storage.image_ocr_text(item_id))
        .await
        .map_err(|_| "Could not load extracted text.".to_string())?
}

#[cfg(not(test))]
#[tauri::command]
fn local_ocr_availability(window: tauri::WebviewWindow) -> Result<Option<String>, String> {
    require_surface_window(&window, &[SETTINGS_WINDOW_LABEL], "local_ocr_availability")?;
    Ok(image_ocr::availability_error())
}

#[cfg(not(test))]
#[derive(serde::Deserialize)]
#[serde(rename_all = "camelCase")]
struct CompoundHotkeyStepRequest {
    shortcut: String,
}

#[cfg(not(test))]
#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
struct CompoundHotkeyStepResponse {
    handled: bool,
    pending: bool,
    executed: bool,
    diagnostic: Option<String>,
}

#[cfg(not(test))]
#[tauri::command]
fn handle_compound_hotkey_step(
    window: tauri::WebviewWindow,
    app: tauri::AppHandle,
    runtime: State<'_, CompoundShortcutRuntime>,
    request: CompoundHotkeyStepRequest,
) -> CompoundHotkeyStepResponse {
    if let Err(error) = require_surface_window(
        &window,
        &[MAIN_WINDOW_LABEL, WHICHKEY_WINDOW_LABEL],
        "handle_compound_hotkey_step",
    ) {
        return CompoundHotkeyStepResponse {
            handled: false,
            pending: false,
            executed: false,
            diagnostic: Some(error),
        };
    }
    eprintln!("compound shortcut step requested: {}", request.shortcut);
    let step = match hotkeys::HotkeyStep::parse(&request.shortcut) {
        Ok(step) => step,
        Err(error) => {
            eprintln!("compound shortcut step parse failed: {error}");
            runtime.clear_pending();
            return CompoundHotkeyStepResponse {
                handled: false,
                pending: false,
                executed: false,
                diagnostic: Some(error),
            };
        }
    };

    clear_compound_temporary_shortcuts(&app, &runtime);
    match runtime.advance(step) {
        CompoundShortcutOutcome::Pending => {
            if let Some(pending_info) = runtime.pending_info() {
                if ENABLE_COMPOUND_TEMPORARY_NEXT_STEPS {
                    register_compound_temporary_next_steps(&app, &runtime, &pending_info);
                    let _ = app.emit(COMPOUND_HOTKEY_PENDING_EVENT, pending_info);
                }
            }
            CompoundHotkeyStepResponse {
                handled: true,
                pending: true,
                executed: false,
                diagnostic: None,
            }
        }
        CompoundShortcutOutcome::Matched(route, shortcut_label) => {
            execute_shortcut_route(app, route, shortcut_label);
            CompoundHotkeyStepResponse {
                handled: true,
                pending: false,
                executed: true,
                diagnostic: None,
            }
        }
        CompoundShortcutOutcome::Expired => CompoundHotkeyStepResponse {
            handled: true,
            pending: false,
            executed: false,
            diagnostic: Some("compound shortcut expired".to_string()),
        },
        CompoundShortcutOutcome::NoMatch => CompoundHotkeyStepResponse {
            handled: false,
            pending: false,
            executed: false,
            diagnostic: Some("compound shortcut did not match".to_string()),
        },
        CompoundShortcutOutcome::Idle => CompoundHotkeyStepResponse {
            handled: false,
            pending: false,
            executed: false,
            diagnostic: None,
        },
    }
}

#[cfg(not(test))]
#[tauri::command]
fn clear_compound_hotkey_pending(
    window: tauri::WebviewWindow,
    app: tauri::AppHandle,
    runtime: State<'_, CompoundShortcutRuntime>,
) {
    if let Err(error) = require_surface_window(
        &window,
        &[WHICHKEY_WINDOW_LABEL],
        "clear_compound_hotkey_pending",
    ) {
        eprintln!("{error}");
        return;
    }
    eprintln!("compound shortcut pending clear requested by command");
    clear_compound_temporary_shortcuts(&app, &runtime);
    runtime.clear_pending();
}

#[cfg(not(test))]
fn clear_compound_hotkey_pending_for_app<R: tauri::Runtime>(app: &tauri::AppHandle<R>) {
    if let Some(runtime) = app.try_state::<CompoundShortcutRuntime>() {
        eprintln!("compound shortcut pending clear requested by app");
        clear_compound_temporary_shortcuts(app, &runtime);
        runtime.clear_pending();
    }
}

#[cfg(not(test))]
#[tauri::command]
fn get_compound_hotkey_pending(
    window: tauri::WebviewWindow,
    runtime: State<'_, CompoundShortcutRuntime>,
) -> Option<CompoundShortcutPendingInfo> {
    if let Err(error) = require_surface_window(
        &window,
        &[MAIN_WINDOW_LABEL, WHICHKEY_WINDOW_LABEL],
        "get_compound_hotkey_pending",
    ) {
        eprintln!("{error}");
        return None;
    }
    runtime.pending_info()
}

#[cfg(not(test))]
#[tauri::command]
fn hide_whichkey_window(window: tauri::WebviewWindow) -> Result<(), String> {
    if window.label() != WHICHKEY_WINDOW_LABEL {
        return Err("hide_whichkey_window can only be called from whichkey".to_string());
    }
    window
        .destroy()
        .map_err(|error| format!("whichkey window destroy failed: {error}"))
}

#[cfg(not(test))]
#[tauri::command]
async fn activate_item(
    app: tauri::AppHandle,
    window: tauri::WebviewWindow,
    storage: State<'_, storage::AppStorage>,
    suppression: State<'_, clipboard::SelfWriteSuppression>,
    previous_window: State<'_, window_focus::PreviousWindow>,
    request: host::ActivateItemRequest,
) -> Result<(), String> {
    require_surface_window(&window, &[MAIN_WINDOW_LABEL], "activate_item")?;
    let storage = storage.inner().clone();
    let suppression = suppression.inner().clone();
    let previous_window = previous_window.inner().clone();
    tauri::async_runtime::spawn_blocking(move || {
        host::activate_item(
            &app,
            Some(&window),
            &storage,
            &suppression,
            &previous_window,
            request,
        )
    })
    .await
    .map_err(|error| format!("activation worker failed: {error}"))?
}

#[cfg(not(test))]
#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_clipboard_manager::init())
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(|app, shortcut, event| {
                    let is_inbox = app
                        .try_state::<CurrentInboxShortcut>()
                        .and_then(|current| current.get())
                        .is_some_and(|inbox_shortcut| *shortcut == inbox_shortcut);
                    let is_release_dispatch = app
                        .try_state::<CurrentPasteNextShortcut>()
                        .and_then(|current| current.get())
                        .is_some_and(|paste_next_shortcut| *shortcut == paste_next_shortcut)
                        || is_inbox;
                    if should_dispatch_global_shortcut(
                        is_release_dispatch,
                        event.state == ShortcutState::Pressed,
                    ) {
                        handle_global_shortcut(app, shortcut);
                    }
                })
                .build(),
        )
        .on_window_event(|window, event| {
            if surface_registry::is_interactive(window.label()) {
                if let WindowEvent::Focused(focused) = event {
                    if let Some(policy) = window.app_handle().try_state::<PickerFocusPolicy>() {
                        if *focused {
                            policy.cancel_pending_hide();
                            window_interaction::sync_layers(window.app_handle(), false);
                        } else if let Some(main) = window.app_handle().get_webview_window(MAIN_WINDOW_LABEL)
                            .filter(|main| main.is_visible().unwrap_or(false))
                        {
                            // Evaluate after the focus transition settles, including
                            // leaving Settings while the picker is already unfocused.
                            policy.schedule_hide(main.as_ref().window());
                        }
                    }
                }
            }
            if let WindowEvent::CloseRequested { api, .. } = event {
                if surface_registry::hides_on_close(window.label())
                    && window.label() != METADATA_WINDOW_LABEL
                {
                    api.prevent_close();
                    hide_cached_surface_on_close(window);
                    return;
                }
            }

            match window.label() {
                MAIN_WINDOW_LABEL => match event {
                    WindowEvent::Focused(true)
                    | WindowEvent::Moved(_)
                    | WindowEvent::Resized(_) => {
                        diag_log("window.event", format!("main {event:?}"));
                        if matches!(event, WindowEvent::Moved(_) | WindowEvent::Resized(_)) {
                            save_window_bounds_from_event(window);
                            window_interaction::sync_layers(window.app_handle(), false);
                        }
                        if matches!(event, WindowEvent::Focused(true))
                            && window
                                .app_handle()
                                .try_state::<InitialMainWindowHide>()
                                .map(|policy| policy.hide_now(window, "initial focus"))
                                .unwrap_or(false)
                        {
                            return;
                        }
                        let focus_policy = window.app_handle().state::<PickerFocusPolicy>();
                        focus_policy.cancel_pending_hide();
                    }
                    WindowEvent::Focused(false) => {
                        diag_log("window.event", "main focused false evaluate app focus");
                        save_window_bounds_from_event(window);
                    }
                    _ => {}
                },
                SETTINGS_WINDOW_LABEL => match event {
                    WindowEvent::Moved(_)
                    | WindowEvent::Resized(_)
                    | WindowEvent::Focused(false) => {
                        save_window_bounds_from_event(window);
                    }
                    _ => {}
                },
                ASSISTANT_WINDOW_LABEL => match event {
                    WindowEvent::Moved(_)
                    | WindowEvent::Resized(_)
                    | WindowEvent::Focused(false) => {
                        save_window_bounds_from_event(window);
                    }
                    _ => {}
                },
                AI_OUTPUT_WINDOW_LABEL => match event {
                    WindowEvent::Moved(_)
                    | WindowEvent::Resized(_)
                    | WindowEvent::Focused(false) => {
                        save_window_bounds_from_event(window);
                    }
                    _ => {}
                },
                METADATA_WINDOW_LABEL => match event {
                    WindowEvent::Moved(_)
                    | WindowEvent::Resized(_)
                    | WindowEvent::Focused(false) => {
                        save_window_bounds_from_event(window);
                    }
                    _ => {}
                },
                ITEM_PREVIEW_WINDOW_LABEL => match event {
                    WindowEvent::Focused(true) => {
                        let focus_policy = window.app_handle().state::<PickerFocusPolicy>();
                        focus_policy.cancel_pending_hide();
                    }
                    WindowEvent::Focused(false) => {
                        save_window_bounds_from_event(window);
                        let app = window.app_handle().clone();
                        thread::spawn(move || {
                            thread::sleep(HIDE_ON_FOCUS_LOST_DELAY);
                            let app_for_main_thread = app.clone();
                            if let Err(error) = app.run_on_main_thread(move || {
                                if !window_interaction::has_interactive_focus(&app_for_main_thread) {
                                    hide_item_preview_for_app(&app_for_main_thread);
                                }
                            }) {
                                eprintln!("item preview focus hide dispatch failed: {error}");
                            }
                        });
                    }
                    WindowEvent::Moved(_) | WindowEvent::Resized(_) => {
                        save_window_bounds_from_event(window);
                    }
                    _ => {}
                },
                WHICHKEY_WINDOW_LABEL => match event {
                    WindowEvent::CloseRequested { api, .. } => {
                        diag_log("window.event", "whichkey close requested");
                        clear_compound_hotkey_pending_for_app(window.app_handle());
                        let _ = api;
                    }
                    WindowEvent::Focused(false) => {
                        diag_log("window.event", "whichkey focused false");
                    }
                    _ => {}
                },
                _ => {}
            };
        })
        .on_menu_event(|app, event| match event.id().as_ref() {
            TRAY_TOGGLE_ID => {
                spawn_toggle_main_window(app.clone());
            }
            TRAY_SETTINGS_ID => {
                spawn_open_settings_window(app.clone());
            }
            TRAY_ASSISTANT_ID => {
                spawn_open_assistant_window(app.clone());
            }
            TRAY_EDIT_SCRIPTS_ID => {
                let result = app
                    .try_state::<storage::AppStorage>()
                    .ok_or_else(|| "app storage not available".to_string())
                    .and_then(|storage| {
                        script_editor::open_scripts_folder_in_vscode(app, &storage)
                    });
                if let Err(error) = result {
                    emit_toast_on_main_thread(
                        app.clone(),
                        actions::ActionToast {
                            title: Some("Edit scripts".to_string()),
                            message: error,
                            tone: actions::ToastTone::Warning,
                            duration_ms: Some(4_500),
                        },
                        "tray edit scripts",
                    );
                }
            }
            TRAY_PAUSE_CAPTURE_ID => {
                let result = toggle_capture_enabled_from_tray(app);
                if let Err(error) = result {
                    emit_toast_on_main_thread(
                        app.clone(),
                        actions::ActionToast {
                            title: Some("Clipboard capture".to_string()),
                            message: error,
                            tone: actions::ToastTone::Warning,
                            duration_ms: Some(4_500),
                        },
                        "tray capture toggle",
                    );
                }
            }
            TRAY_QUIT_ID => app.exit(0),
            TRAY_PAUSE_SHARING_ID => {
                let app = app.clone();
                thread::spawn(move || {
                    let storage = app.state::<storage::AppStorage>();
                    let message = match shared_host::set_paused(&storage, true) {
                        Ok(_) => "Shared clipboard paused. Resume in Settings → Sharing.".to_string(),
                        Err(error) => error,
                    };
                    emit_toast_on_main_thread(app.clone(), actions::ActionToast { title: Some("Sharing".into()), message, tone: actions::ToastTone::Info, duration_ms: Some(4500) }, "tray sharing pause");
                });
            }
            TRAY_PAUSE_SHARED_SEND_ID | TRAY_PAUSE_SHARED_RECEIVE_ID | TRAY_RESUME_SHARED_ID => {
                let app = app.clone();
                let id = event.id().as_ref().to_owned();
                thread::spawn(move || {
                    let storage = app.state::<storage::AppStorage>();
                    let (send,receive) = match id.as_str() { TRAY_PAUSE_SHARED_SEND_ID => (Some(true),None), TRAY_PAUSE_SHARED_RECEIVE_ID => (None,Some(true)), _ => (Some(false),Some(false)) };
                    let message = match shared_host::set_device_flow_paused(&storage,send,receive) { Ok(_) => "Device sharing pause updated. Individual clipboard pauses remain in effect.".to_owned(), Err(e) => e };
                    emit_toast_on_main_thread(app.clone(),actions::ActionToast{title:Some("Sharing".into()),message,tone:actions::ToastTone::Info,duration_ms:Some(4500)},"tray sharing flow");
                });
            }
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                eprintln!("tray left click: toggle main window requested");
                spawn_toggle_main_window(tray.app_handle().clone());
            }
        })
        .invoke_handler(tauri::generate_handler![
            shared_clipboard_set_active_item,
            shared_host::shared_clipboard_status,
            shared_identity_host::shared_clipboard_identity,
            shared_host::shared_clipboard_preview_enrollment,
            shared_host::shared_clipboard_configure,
            shared_host::shared_clipboard_update_channel,
            shared_host::shared_clipboard_set_paused,
            shared_host::shared_clipboard_set_hotkeys,
            shared_host::shared_clipboard_receipt_text,
            shared_host::shared_clipboard_receipt_preview,
            shared_host::shared_clipboard_copy_receipt,
            shared_product_host::shared_clipboard_catalog,
            shared_product_host::shared_clipboard_operation,
            shared_product_host::shared_clipboard_connection,
            shared_product_host::shared_clipboard_history,
            shared_product_host::shared_clipboard_publish,
            shared_product_host::shared_clipboard_publish_current,
            shared_product_host::shared_clipboard_history_action,
            shared_product_host::shared_clipboard_action_target,
            open_assistant_window,
            assistant_quick_prompt,
            assistant::assistant_update_context,
            assistant::assistant_snapshot,
            assistant::assistant_list_models,
            assistant::assistant_set_model,
            assistant::assistant_set_execution_mode,
            assistant::assistant_send,
            assistant::assistant_cancel,
            assistant::assistant_approve,
            assistant::assistant_reset,
            get_capture_stats,
            get_capture_snapshot,
            get_clipboard_probe,
            get_main_window_pin_state,
            set_main_window_pin_state,
            get_app_about_info,
            get_app_shortcut_status,
            get_autostart_status,
            list_recent_items,
            search_items,
            list_history_page,
            history_search,
            begin_picker_history_read_session,
            update_history_item_text,
            get_history_items_preview,
            find_start,
            find_navigate,
            find_matches_for_items,
            find_target,
            find_resolve_anchor,
            find_close,
            find_cancel_owner,
            show_picker,
            hide_picker,
            quit_app,
            consume_picker_session_snapshot,
            picker_focus_ack,
            picker_filter_ack,
            open_settings_window,
            open_scenario_settings,
            open_saved_views_settings,
            hide_whichkey_window,
            close_settings_window,
            position_notifications_window,
            record_renderer_diagnostic,
            open_markdown_output,
            open_metadata_window,
            get_metadata_selection_snapshot,
            apply_metadata_selection_intent,
            pending_metadata_editor,
            close_metadata_window,
            open_item_preview,
            toggle_item_preview,
            pending_item_preview,
            load_item_preview_image,
            pending_ai_output,
            copy_markdown_output,
            add_markdown_output_to_history,
            export_markdown_output,
            resolve_ui_host_request,
            pending_ui_host_request,
            write_history_item,
            mark_history_item_used,
            set_history_items_marked,
            set_history_query_marked,
            clear_marked_history_items,
            count_marked_history_items,
            create_history_item,
            delete_history_item,
            list_folders,
            root_item_count,
            create_folder,
            create_folder_path,
            rename_folder,
            move_folder,
            folder_delete_preview,
            delete_folder,
            move_history_items_to_folder,
            copy_history_items_to_folder,
            get_capture_folder_destination,
            get_capture_folder_destination_state,
            set_capture_folder_destination,
            consume_capture_folder_feedback,
            get_history_item,
            set_history_item_inbox,
            set_picker_default_search_scopes,
            set_picker_folder_sidebar_width,
            get_settings,
            choose_clip_export_folder,
            open_clip_export_folder,
            begin_clip_export,
            next_clip_export,
            finish_clip_export,
            confirm_clip_export_ai,
            clip_export_models,
            export_selected_clip,
            update_settings,
            set_external_editor_shortcut,
            set_picker_keep_open,
            set_picker_search_trigger_mode,
            edit_scripts_in_vscode,
            edit_script_in_vscode,
            list_external_editors,
            edit_history_item_external,
            list_tags,
            list_saved_history_views,
            create_saved_history_view,
            update_saved_history_view,
            delete_saved_history_view,
            open_saved_history_view,
            list_scenarios,
            create_scenario,
            create_scenario_from_query,
            update_scenario_from_query,
            update_scenario,
            delete_scenario,
            get_active_scenario_session,
            activate_scenario,
            stop_active_scenario,
            get_capture_tag_context,
            arm_capture_tag_context,
            stop_capture_tag_context,
            create_tag,
            update_tag_config,
            delete_tag,
            open_picker_for_tag,
            normalize_hotkey_sequence,
            list_builtin_actions,
            list_actions,
            refresh_script_action_cache,
            list_script_action_diagnostics,
            run_action,
            run_image_ocr_action,
            load_item_preview_ocr,
            local_ocr_availability,
            handle_compound_hotkey_step,
            clear_compound_hotkey_pending,
            get_compound_hotkey_pending,
            ai_script_run,
            activate_item
        ])
        .setup(|app| {
            app.handle().plugin(tauri_plugin_dialog::init())?;
            log_shortcut_registration(app);
            let app_data_dir = std::env::var_os("COPICU_APP_DATA_DIR")
                .map(std::path::PathBuf::from)
                .map(Ok)
                .unwrap_or_else(|| {
                    app.path()
                        .app_data_dir()
                        .map_err(|error| tauri::Error::Anyhow(error.into()))
                })?;
            diagnostics::init(&app_data_dir);
            diag_log(
                "app.startup",
                format!(
                    "app_data_dir={} profile_kind={}",
                    app_data_dir.display(),
                    if std::env::var_os("COPICU_APP_DATA_DIR").is_some() {
                        "dev_or_override"
                    } else {
                        "installed"
                    }
                ),
            );
            let storage = storage::AppStorage::open(&app_data_dir)
                .map_err(|error| tauri::Error::Anyhow(std::io::Error::other(error).into()))?;
            dev_log(format_args!(
                "sqlite storage ready: {}",
                storage.db_path().display()
            ));
            diag_log(
                "storage.ready",
                format!("db_path={}", storage.db_path().display()),
            );
            let window_registry = window_state::WindowStateRegistry::open(app_data_dir.clone());

            app.manage(PickerFocusPolicy::default());
            app.manage(window_interaction::WindowInteraction::default());
            app.manage(PickerSessionController::default());
            app.manage(find::FindSessionStore::default());
            let initial_main_window_hide = InitialMainWindowHide::default();
            app.manage(initial_main_window_hide.clone());
            app.manage(GlobalScriptShortcuts::default());
            app.manage(CompoundShortcutRuntime::default());
            app.manage(CurrentPickerShortcut::default());
            app.manage(CurrentPickerPinShortcut::default());
            app.manage(CurrentExternalEditorShortcut::default());
            app.manage(CurrentPasteNextShortcut::default());
            app.manage(CurrentInboxShortcut::default());
            app.manage(paste_queue::PasteQueue::default());
            app.manage(ui_host::UiHostState::default());
            app.manage(AiOutputState::default());
            app.manage(
                assistant::AssistantState::open(&app_data_dir)
                    .map_err(|error| tauri::Error::Anyhow(std::io::Error::other(error).into()))?,
            );
            app.manage(AssistantShortcutState::default());
            app.manage(MetadataEditorState::default());
            app.manage(ItemPreviewState::default());
            app.manage(window_registry.clone());
            app.manage(storage.clone());
            app.manage(storage::picker_reader::PickerHistoryReader::new(storage.clone())
                .map_err(|error| tauri::Error::Anyhow(std::io::Error::other(error).into()))?);
            app.manage(clip_export::batch::ExportState::default());
            let initial_settings = storage
                .get_settings()
                .map_err(|error| tauri::Error::Anyhow(std::io::Error::other(error).into()))?;
            setup_tray(app, &initial_settings)?;
            let suppression = clipboard::SelfWriteSuppression::default();
            app.manage(suppression.clone());
            let capture_tag_context = clipboard::CaptureTagContextState::default();
            app.manage(capture_tag_context.clone());
            let active_scenario = scenario::ActiveScenarioState::default();
            app.manage(active_scenario.clone());
            let previous_window = window_focus::PreviousWindow::default();
            if let Some(window) = app.get_webview_window(MAIN_WINDOW_LABEL) {
                #[cfg(all(feature = "shared-clipboard", windows))]
                if let Ok(handle) = window.hwnd() { shared_native::set_owner_window(handle.0 as isize); }
                if let Err(error) = initialize_picker_window(&window) {
                    eprintln!("picker window configuration failed: {error}");
                }
                if let Err(error) =
                    window_registry.restore(&window, window_state::RestoreTarget::LastMonitor)
                {
                    eprintln!("picker window state restore failed: {error}");
                }
                log_main_window_startup_state(&window);
                initial_main_window_hide.schedule(window.clone());
                schedule_dev_empty_root_recovery(window.clone());
            }
            if let Err(error) = setup_notifications_window(app.handle()) {
                eprintln!("notifications window prewarm failed: {error}");
            }
            previous_window.spawn_foreground_tracker();
            app.manage(previous_window.clone());
            match clipboard::spawn_text_watcher(
                app.handle().clone(),
                storage.clone(),
                suppression,
                previous_window,
                capture_tag_context,
                active_scenario,
                initial_settings.general.capture_enabled,
            ) {
                Ok(capture) => {
                    app.manage(capture);
                }
                Err(error) => eprintln!("clipboard watcher failed to start: {error}"),
            }
            if let Err(error) = actions::refresh_script_action_cache(&storage) {
                eprintln!("script action startup refresh failed: {error}");
            }
            if let Err(error) = refresh_global_shortcuts_from_storage(app.handle(), &storage) {
                eprintln!("global shortcut registration failed: {error}");
            }
            if std::env::var_os("COPICU_TAURI_DEV").is_some() {
                diag_log("metadata.prewarm.skip", "tauri_dev_vite");
            } else {
                spawn_prewarm_metadata_window(app.handle().clone());
            }
            spawn_script_action_refresh(app.handle().clone(), storage);
            shared_host::start(app.handle().clone());
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("error while building Copicu")
        .run(|_, event| {
            #[cfg(feature = "shared-clipboard")]
            if matches!(event, tauri::RunEvent::Exit) { shared_clipboard::control_sync::stop(); }
        });
}

#[cfg(not(test))]
fn setup_notifications_window<R: tauri::Runtime>(app: &tauri::AppHandle<R>) -> Result<(), String> {
    if app.get_webview_window(NOTIFICATIONS_WINDOW_LABEL).is_none() {
        build_surface_window(app, NOTIFICATIONS_WINDOW_LABEL)?;
    }

    position_notifications_window_for_monitor(app)?;
    Ok(())
}

#[cfg(not(test))]
fn spawn_prewarm_metadata_window<R: tauri::Runtime + 'static>(app: tauri::AppHandle<R>) {
    thread::spawn(move || {
        thread::sleep(METADATA_PREWARM_DELAY);
        let app_for_main_thread = app.clone();
        if let Err(error) = app.run_on_main_thread(move || {
            if app_for_main_thread
                .get_webview_window(METADATA_WINDOW_LABEL)
                .is_some()
            {
                diag_log("metadata.prewarm.skip", "already_exists");
                return;
            }

            let started_at = Instant::now();
            diag_log("metadata.prewarm.start", "label=metadata");
            let window = match build_surface_window(&app_for_main_thread, METADATA_WINDOW_LABEL) {
                Ok(window) => window,
                Err(error) => {
                    eprintln!("metadata prewarm build failed: {error}");
                    diag_log("metadata.prewarm.failed", error);
                    return;
                }
            };

            if let Some(registry) =
                app_for_main_thread.try_state::<window_state::WindowStateRegistry>()
            {
                if let Err(error) =
                    registry.restore(&window, window_state::RestoreTarget::LastMonitor)
                {
                    eprintln!("metadata prewarm restore failed: {error}");
                }
            }
            if let Err(error) = window.hide() {
                eprintln!("metadata prewarm hide failed: {error}");
            }

            diag_log(
                "metadata.prewarm.done",
                format!(
                    "elapsed_ms={} visible={}",
                    started_at.elapsed().as_millis(),
                    window.is_visible().unwrap_or(false)
                ),
            );
        }) {
            eprintln!("metadata prewarm dispatch failed: {error}");
        }
    });
}

#[cfg(not(test))]
fn open_settings_window_on_main_thread<R: tauri::Runtime>(
    app: &tauri::AppHandle<R>,
) -> Result<(), String> {
    open_product_surface(app, SETTINGS_WINDOW_LABEL, true).map(|_| ())
}

#[cfg(not(test))]
fn open_product_surface<R: tauri::Runtime>(
    app: &tauri::AppHandle<R>,
    label: &str,
    activate: bool,
) -> Result<tauri::WebviewWindow<R>, String> {
    window_interaction::prepare_open(app, label);
    let window = match app.get_webview_window(label) {
        Some(window) => window,
        None => build_surface_window(app, label)?,
    };
    if !window.is_visible().unwrap_or(false) {
        if let Some(registry) = app.try_state::<window_state::WindowStateRegistry>() {
            registry.restore(&window, window_state::RestoreTarget::CursorMonitor)?;
        }
    }
    if activate || !window.is_minimized().unwrap_or(false) {
        window_interaction::prepare_layer(app, &window)?;
    }
    if activate {
        window.show().map_err(|error| error.to_string())?;
        window.unminimize().map_err(|error| error.to_string())?;
        window.set_focus().map_err(|error| error.to_string())?;
        window_focus::focus_tauri_window(&window)?;
    } else {
        // Results arriving while another application is active do not take focus.
        if !window.is_minimized().unwrap_or(false) {
            window_focus::show_tauri_window_no_activate(&window)?;
        }
        window.request_user_attention(Some(tauri::UserAttentionType::Informational))
            .map_err(|error| error.to_string())?;
    }
    Ok(window)
}

#[cfg(not(test))]
fn close_product_surface<R: tauri::Runtime>(window: &tauri::WebviewWindow<R>) -> Result<(), String> {
    let app = window.app_handle();
    let was_foreground = window_focus::is_tauri_window_foreground(window);
    save_window_bounds_from_event(&window.as_ref().window());
    window_focus::hide_tauri_webview_window(window)?;
    window_interaction::sync_layers(app, false);
    window_interaction::return_after_close(app, window.label(), was_foreground);
    Ok(())
}

#[cfg(not(test))]
#[allow(dead_code)]
fn open_whichkey_window_on_main_thread<R: tauri::Runtime>(
    app: &tauri::AppHandle<R>,
) -> Result<(), String> {
    if let Some(window) = app.get_webview_window(WHICHKEY_WINDOW_LABEL) {
        window
            .destroy()
            .map_err(|error| format!("whichkey stale window destroy failed: {error}"))?;
    }

    let window = build_surface_window(app, WHICHKEY_WINDOW_LABEL)?;

    let previous_window = app.state::<window_focus::PreviousWindow>();
    if let Err(error) = previous_window.remember_foreground_excluding(Some(&window)) {
        eprintln!("previous window remember for whichkey failed: {error}");
    }

    position_whichkey_window_for_monitor(app, &window)?;
    window
        .show()
        .map_err(|error| format!("whichkey window show failed: {error}"))?;
    window
        .set_always_on_top(true)
        .map_err(|error| format!("whichkey window always-on-top failed: {error}"))?;
    window
        .unminimize()
        .map_err(|error| format!("whichkey window unminimize failed: {error}"))?;
    window
        .set_focus()
        .map_err(|error| format!("whichkey window focus failed: {error}"))?;
    if !window.is_focused().unwrap_or(false) {
        if let Err(error) = window_focus::focus_tauri_window(&window) {
            eprintln!("whichkey native focus failed: {error}");
        }
    }
    Ok(())
}

#[cfg(not(test))]
pub(crate) fn open_ai_output_window<R: tauri::Runtime>(
    app: &tauri::AppHandle<R>,
    payload: MarkdownOutputPayload,
) -> Result<(), String> {
    if let Some(state) = app.try_state::<AiOutputState>() {
        state.set_latest(payload.clone())?;
    }

    let activate = window_interaction::has_interactive_focus(app);
    let window = open_product_surface(app, AI_OUTPUT_WINDOW_LABEL, activate)?;
    window
        .emit(AI_OUTPUT_OPEN_EVENT, payload)
        .map_err(|error| format!("ai-output emit failed: {error}"))?;
    Ok(())
}

#[cfg(not(test))]
fn open_item_preview_window<R: tauri::Runtime>(
    app: &tauri::AppHandle<R>,
    payload: storage::ItemPreviewPayload,
) -> Result<(), String> {
    window_interaction::prepare_open(app, ITEM_PREVIEW_WINDOW_LABEL);
    let window_was_visible = if let Some(state) = app.try_state::<ItemPreviewState>() {
        state.set_latest(payload.clone())?;
        state.is_visible()
    } else {
        false
    };
    let window = match app.get_webview_window(ITEM_PREVIEW_WINDOW_LABEL) {
        Some(window) => window,
        None => build_surface_window(app, ITEM_PREVIEW_WINDOW_LABEL)?,
    };

    if !window_was_visible {
        if let Some(registry) = app.try_state::<window_state::WindowStateRegistry>() {
            registry
                .restore(&window, window_state::RestoreTarget::CursorMonitor)
                .map_err(|error| format!("item preview window state restore failed: {error}"))?;
        }
    }
    window
        .unminimize()
        .map_err(|error| format!("item preview window unminimize failed: {error}"))?;
    window_interaction::prepare_layer(app, &window)?;
    if let Err(error) = window_focus::show_tauri_window_no_activate(&window) {
        window.show().map_err(|show_error| {
            format!("item preview show failed: {show_error}; no-activate failed: {error}")
        })?;
    }
    window
        .emit(ITEM_PREVIEW_OPEN_EVENT, payload)
        .map_err(|error| format!("item preview emit failed: {error}"))?;
    if let Some(state) = app.try_state::<ItemPreviewState>() {
        state.set_visible(true);
    }
    Ok(())
}

#[cfg(not(test))]
pub(crate) fn hide_item_preview_for_app<R: tauri::Runtime>(app: &tauri::AppHandle<R>) {
    if let Some(state) = app.try_state::<ItemPreviewState>() {
        state.set_visible(false);
    }
    if let Some(window) = app.get_webview_window(ITEM_PREVIEW_WINDOW_LABEL) {
        let was_foreground = window_focus::is_tauri_window_foreground(&window);
        if let Err(error) = window_focus::hide_tauri_webview_window(&window) {
            eprintln!("item preview hide failed: {error}");
        } else {
            diag_log("item-preview.hide", "hidden");
            window_interaction::sync_layers(app, false);
            window_interaction::return_after_close(app, ITEM_PREVIEW_WINDOW_LABEL, was_foreground);
        }
    }
}

#[cfg(not(test))]
fn open_metadata_editor_window<R: tauri::Runtime>(
    app: &tauri::AppHandle<R>,
    payload: MetadataEditorPayload,
) -> Result<(), String> {
    window_interaction::prepare_open(app, METADATA_WINDOW_LABEL);
    let started_at = Instant::now();
    let item_id = payload.snapshot.item_ids[0];
    let cache_hit = app.get_webview_window(METADATA_WINDOW_LABEL).is_some();
    diag_log(
        "metadata.open.backend.start",
        format!("item_id={} cache_hit={}", item_id, cache_hit),
    );
    if let Some(state) = app.try_state::<MetadataEditorState>() {
        state.set_latest(payload.clone())?;
        diag_log(
            "metadata.open.pending-set.done",
            format!(
                "item_id={} total_ms={}",
                item_id,
                started_at.elapsed().as_millis()
            ),
        );
    }

    let window = match app.get_webview_window(METADATA_WINDOW_LABEL) {
        Some(window) => window,
        None => build_surface_window(app, METADATA_WINDOW_LABEL)?,
    };
    diag_log(
        "metadata.open.window-ready",
        format!(
            "item_id={} cache_hit={} total_ms={}",
            item_id,
            cache_hit,
            started_at.elapsed().as_millis()
        ),
    );

    if let Some(registry) = app.try_state::<window_state::WindowStateRegistry>()
        .filter(|_| !window.is_visible().unwrap_or(false))
    {
        let restore_started_at = Instant::now();
        registry
            .restore(&window, window_state::RestoreTarget::CursorMonitor)
            .map_err(|error| format!("metadata window state restore failed: {error}"))?;
        diag_log(
            "metadata.open.restore.done",
            format!(
                "item_id={} elapsed_ms={} total_ms={}",
                item_id,
                restore_started_at.elapsed().as_millis(),
                started_at.elapsed().as_millis()
            ),
        );
    }
    let show_started_at = Instant::now();
    window_interaction::prepare_layer(app, &window)?;
    window
        .show()
        .map_err(|error| format!("metadata window show failed: {error}"))?;
    diag_log(
        "metadata.open.show.done",
        format!(
            "item_id={} elapsed_ms={} total_ms={}",
            item_id,
            show_started_at.elapsed().as_millis(),
            started_at.elapsed().as_millis()
        ),
    );
    window
        .unminimize()
        .map_err(|error| format!("metadata window unminimize failed: {error}"))?;
    let focus_started_at = Instant::now();
    window
        .set_focus()
        .map_err(|error| format!("metadata window focus failed: {error}"))?;
    if !window.is_focused().unwrap_or(false) {
        if let Err(error) = window_focus::focus_tauri_window(&window) {
            eprintln!("metadata native focus failed: {error}");
        }
    }
    diag_log(
        "metadata.open.focus.done",
        format!(
            "item_id={} elapsed_ms={} total_ms={} focused={}",
            item_id,
            focus_started_at.elapsed().as_millis(),
            started_at.elapsed().as_millis(),
            window.is_focused().unwrap_or(false)
        ),
    );
    let emit_started_at = Instant::now();
    window
        .emit(METADATA_OPEN_EVENT, payload)
        .map_err(|error| format!("metadata emit failed: {error}"))?;
    diag_log(
        "metadata.open.emit.done",
        format!(
            "item_id={} elapsed_ms={} total_ms={}",
            item_id,
            emit_started_at.elapsed().as_millis(),
            started_at.elapsed().as_millis()
        ),
    );
    Ok(())
}

#[cfg(not(test))]
fn position_notifications_window_for_monitor<R: tauri::Runtime>(
    app: &tauri::AppHandle<R>,
) -> Result<(), String> {
    let Some(window) = app.get_webview_window(NOTIFICATIONS_WINDOW_LABEL) else {
        return Err("notifications window not found".to_string());
    };

    let monitor = app
        .get_webview_window(MAIN_WINDOW_LABEL)
        .and_then(|main| main.current_monitor().ok().flatten())
        .or_else(|| app.primary_monitor().ok().flatten());
    let Some(monitor) = monitor else {
        return Ok(());
    };

    let monitor_position = monitor.position();
    let monitor_size = monitor.size();
    let x = monitor_position.x + monitor_size.width as i32
        - NOTIFICATIONS_WINDOW_WIDTH as i32
        - NOTIFICATIONS_WINDOW_MARGIN;
    let y = monitor_position.y + NOTIFICATIONS_WINDOW_MARGIN;

    window
        .set_size(PhysicalSize::new(
            NOTIFICATIONS_WINDOW_WIDTH,
            NOTIFICATIONS_WINDOW_HEIGHT,
        ))
        .map_err(|error| format!("notifications window size failed: {error}"))?;
    window
        .set_position(PhysicalPosition::new(x, y))
        .map_err(|error| format!("notifications window position failed: {error}"))?;
    window
        .set_always_on_top(true)
        .map_err(|error| format!("notifications window always-on-top failed: {error}"))?;
    Ok(())
}

#[cfg(not(test))]
#[allow(dead_code)]
fn position_whichkey_window_for_monitor<R: tauri::Runtime>(
    app: &tauri::AppHandle<R>,
    window: &tauri::WebviewWindow<R>,
) -> Result<(), String> {
    let monitor = app
        .get_webview_window(MAIN_WINDOW_LABEL)
        .and_then(|main| main.current_monitor().ok().flatten())
        .or_else(|| app.primary_monitor().ok().flatten());
    let Some(monitor) = monitor else {
        return Ok(());
    };

    let monitor_position = monitor.position();
    let monitor_size = monitor.size();
    let surface = surface_registry::require(WHICHKEY_WINDOW_LABEL)?;
    let x = monitor_position.x + ((monitor_size.width.saturating_sub(surface.width)) / 2) as i32;
    let y = monitor_position.y + monitor_size.height as i32 - surface.height as i32 - 96;

    window
        .set_position(PhysicalPosition::new(x, y))
        .map_err(|error| format!("whichkey window position failed: {error}"))?;
    Ok(())
}

#[cfg(not(test))]
fn apply_capture_enabled_state<R: tauri::Runtime>(
    app: &tauri::AppHandle<R>,
    enabled: bool,
) -> Result<(), String> {
    if let Some(capture) = app.try_state::<clipboard::ClipboardCapture>() {
        capture.set_enabled(enabled);
    }
    if let Some(item) = app.try_state::<TrayCapturePauseItem>() {
        item.0
            .set_checked(!enabled)
            .map_err(|error| format!("failed to update tray capture state: {error}"))?;
    }
    diag_log("clipboard.capture.setting", format!("enabled={enabled}"));
    Ok(())
}

#[cfg(not(test))]
fn toggle_capture_enabled_from_tray(app: &tauri::AppHandle) -> Result<(), String> {
    let storage = app
        .try_state::<storage::AppStorage>()
        .ok_or_else(|| "app storage not available".to_string())?;
    let mut settings = storage.get_settings()?;
    settings.general.capture_enabled = !settings.general.capture_enabled;
    let next_settings = storage.update_settings(settings)?;
    apply_capture_enabled_state(app, next_settings.general.capture_enabled)?;
    app.emit(SETTINGS_UPDATED_EVENT, next_settings.clone())
        .map_err(|error| format!("failed to sync capture setting: {error}"))?;
    emit_toast_on_main_thread(
        app.clone(),
        actions::ActionToast {
            title: Some("Clipboard capture".to_string()),
            message: if next_settings.general.capture_enabled {
                "Capture resumed".to_string()
            } else {
                "Capture paused".to_string()
            },
            tone: actions::ToastTone::Info,
            duration_ms: Some(2_500),
        },
        "tray capture toggle",
    );
    Ok(())
}

#[cfg(not(test))]
fn tray_accelerator_label(shortcut: &str) -> String {
    shortcut
        .split('+')
        .map(|part| match part.trim() {
            "Meta" | "Win" => "Super",
            other => other,
        })
        .collect::<Vec<_>>()
        .join("+")
}

#[cfg(not(test))]
fn apply_tray_shortcuts<R: tauri::Runtime>(
    app: &tauri::AppHandle<R>,
    settings: &storage::AppSettings,
) -> Result<(), String> {
    let Some(items) = app.try_state::<TrayShortcutItems>() else {
        return Ok(());
    };
    let picker_shortcut = tray_accelerator_label(&settings.general.global_shortcut);
    let settings_shortcut = tray_accelerator_label(&settings.picker.settings_shortcut);
    items
        .toggle
        .set_accelerator(Some(picker_shortcut.as_str()))
        .map_err(|error| format!("failed to update tray picker shortcut: {error}"))?;
    items
        .settings
        .set_accelerator(Some(settings_shortcut.as_str()))
        .map_err(|error| format!("failed to update tray settings shortcut: {error}"))?;
    Ok(())
}

#[cfg(not(test))]
fn setup_tray(app: &mut tauri::App, settings_value: &storage::AppSettings) -> tauri::Result<()> {
    let is_dev_profile = std::env::var_os("COPICU_APP_DATA_DIR").is_some();
    let app_label = if is_dev_profile {
        "Copicu Dev"
    } else {
        "Copicu"
    };
    let toggle_label = if is_dev_profile {
        "Toggle Copicu Dev"
    } else {
        "Toggle Copicu"
    };

    let picker_shortcut = tray_accelerator_label(&settings_value.general.global_shortcut);
    let settings_shortcut = tray_accelerator_label(&settings_value.picker.settings_shortcut);
    let toggle = MenuItem::with_id(
        app,
        TRAY_TOGGLE_ID,
        toggle_label,
        true,
        Some(picker_shortcut.as_str()),
    )?;
    let settings = MenuItem::with_id(
        app,
        TRAY_SETTINGS_ID,
        "Settings",
        true,
        Some(settings_shortcut.as_str()),
    )?;
    let pause_capture = CheckMenuItem::with_id(
        app,
        TRAY_PAUSE_CAPTURE_ID,
        "Pause clipboard capture",
        true,
        !settings_value.general.capture_enabled,
        None::<&str>,
    )?;
    let edit_scripts = MenuItem::with_id(
        app,
        TRAY_EDIT_SCRIPTS_ID,
        "Edit scripts",
        true,
        None::<&str>,
    )?;
    let assistant = MenuItem::with_id(
        app,
        TRAY_ASSISTANT_ID,
        "Open assistant",
        true,
        Some(ASSISTANT_SHORTCUT_LABEL),
    )?;
    let quit = MenuItem::with_id(app, TRAY_QUIT_ID, "Quit", true, None::<&str>)?;
    let pause_sharing = MenuItem::with_id(app, TRAY_PAUSE_SHARING_ID, "Pause shared clipboard", cfg!(feature = "shared-clipboard"), None::<&str>)?;
    let pause_shared_send = MenuItem::with_id(app, TRAY_PAUSE_SHARED_SEND_ID, "Pause shared sending on this device", cfg!(feature = "shared-clipboard"), None::<&str>)?;
    let pause_shared_receive = MenuItem::with_id(app, TRAY_PAUSE_SHARED_RECEIVE_ID, "Pause shared reception on this device", cfg!(feature = "shared-clipboard"), None::<&str>)?;
    let resume_shared = MenuItem::with_id(app, TRAY_RESUME_SHARED_ID, "Resume both directions on this device", cfg!(feature = "shared-clipboard"), None::<&str>)?;
    let primary_separator = PredefinedMenuItem::separator(app)?;
    let menu = Menu::with_items(
        app,
        &[
            &toggle,
            &settings,
            &assistant,
            &pause_capture,
            &pause_sharing,
            &pause_shared_send,
            &pause_shared_receive,
            &resume_shared,
            &edit_scripts,
            &primary_separator,
            &quit,
        ],
    )?;
    app.manage(TrayCapturePauseItem(pause_capture));
    app.manage(TrayShortcutItems { toggle, settings });

    let mut tray_builder = TrayIconBuilder::with_id("main")
        .tooltip(app_label)
        .menu(&menu)
        .show_menu_on_left_click(false);

    if is_dev_profile {
        tray_builder = tray_builder.icon(tauri::include_image!("icons/tray-dev.png").clone());
    } else if let Some(icon) = app.default_window_icon() {
        tray_builder = tray_builder.icon(icon.clone());
    }

    tray_builder.build(app)?;
    Ok(())
}

#[cfg(not(test))]
pub(crate) fn mark_picker_transient_hidden<R: tauri::Runtime>(app: &tauri::AppHandle<R>) {
    window_interaction::sync_layers(app, true);
    if let Some(session) = app.try_state::<PickerSessionController>() {
        session.mark_transient_hidden();
    }
    if let Err(error) = app.emit_to(MAIN_WINDOW_LABEL, PICKER_HIDDEN_EVENT, ()) {
        eprintln!("picker hidden event failed: {error}");
    }
}

#[cfg(not(test))]
fn show_main_window<R: tauri::Runtime>(
    app: &tauri::AppHandle<R>,
    remember_previous: bool,
) -> Result<(), String> {
    show_main_window_with_focus(app, remember_previous, true)
}

#[cfg(not(test))]
pub(crate) fn show_picker_for_assistant_focus(app: &tauri::AppHandle) -> Result<(), String> {
    show_main_window(app, false)
}

#[cfg(not(test))]
fn show_main_window_with_focus<R: tauri::Runtime>(
    app: &tauri::AppHandle<R>,
    remember_previous: bool,
    focus_window: bool,
) -> Result<(), String> {
    let started = Instant::now();
    diag_log(
        "window.show.start",
        format!("remember_previous={remember_previous} focus={focus_window}"),
    );
    let Some(window) = app.get_webview_window(MAIN_WINDOW_LABEL) else {
        return Err("main window not found".to_string());
    };
    let was_visible = window.is_visible().unwrap_or(false);

    if remember_previous {
        let previous_window = app.state::<window_focus::PreviousWindow>();
        if let Err(error) = previous_window.remember_foreground_excluding(Some(&window)) {
            eprintln!("previous window remember failed: {error}");
        }
    }

    if let Some(initial_hide) = app.try_state::<InitialMainWindowHide>() {
        initial_hide.cancel();
    }

    if let Some(registry) = app.try_state::<window_state::WindowStateRegistry>()
        .filter(|_| !was_visible)
    {
        if let Err(error) = registry.restore(&window, window_state::RestoreTarget::CursorMonitor) {
            eprintln!("main window state restore failed: {error}");
        }
    }
    if let Err(error) = window.show() {
        return Err(format!("window show failed: {error}"));
    }
    diag_log("window.show.step", "show ok");
    if let Err(error) = window.unminimize() {
        return Err(format!("window unminimize failed: {error}"));
    }
    diag_log("window.show.step", "unminimize ok");
    window_interaction::sync_layers(app, false);

    if focus_window {
        if let Err(error) = window.set_focus() {
            return Err(format!("window focus failed: {error}"));
        }
        diag_log("window.show.step", "set_focus requested");
        if !window.is_focused().unwrap_or(false) {
            if let Err(error) = window_focus::focus_tauri_window(&window) {
                eprintln!("window native focus failed: {error}");
            } else {
                diag_log("window.show.step", "native focus ok");
            }
        }
    } else if let Err(error) = window_focus::show_tauri_window_no_activate(&window) {
        eprintln!("window no-activate show failed: {error}");
    } else {
        diag_log("window.show.step", "show no-activate ok");
    }

    let visible = window.is_visible().unwrap_or(false);
    let focused = window.is_focused().unwrap_or(false);
    let position = window
        .outer_position()
        .map(|position| format!("{},{}", position.x, position.y))
        .unwrap_or_else(|error| format!("unknown:{error}"));
    let size = window
        .outer_size()
        .map(|size| format!("{}x{}", size.width, size.height))
        .unwrap_or_else(|error| format!("unknown:{error}"));
    eprintln!(
        "main window show ok: visible={visible} focused={focused} position={position} size={size}"
    );
    diag_log(
        "window.show.done",
        format!(
            "elapsed_ms={} visible={visible} focused={focused} position={position} size={size}",
            started.elapsed().as_millis()
        ),
    );
    if !was_visible {
        app.emit_to(MAIN_WINDOW_LABEL, PICKER_SHOWN_EVENT, ())
            .map_err(|error| format!("picker shown event failed: {error}"))?;
    }

    Ok(())
}

#[cfg(not(test))]
fn initialize_picker_window<R: tauri::Runtime>(
    window: &tauri::WebviewWindow<R>,
) -> Result<(), String> {
    if let Some(registry) = window
        .app_handle()
        .try_state::<window_state::WindowStateRegistry>()
    {
        registry.apply_runtime_config(window)?;
    }
    window
        .set_always_on_top(false)
        .map_err(|error| format!("window initial always-on-top reset failed: {error}"))?;
    if let Some(storage) = window.app_handle().try_state::<storage::AppStorage>() {
        let settings = storage.get_settings()?;
        apply_picker_keep_open_policy_to_window(window, &settings)?;
    }
    Ok(())
}

#[cfg(not(test))]
fn apply_picker_keep_open_window_policy<R: tauri::Runtime>(
    app: &tauri::AppHandle<R>,
    settings: &storage::AppSettings,
) {
    if let Some(window) = app.get_webview_window(MAIN_WINDOW_LABEL) {
        if let Err(error) = apply_picker_keep_open_policy_to_window(&window, settings) {
            eprintln!("picker keep-open window policy failed: {error}");
        }
    }
}

#[cfg(not(test))]
fn apply_picker_keep_open_policy_to_window<R: tauri::Runtime>(
    window: &tauri::WebviewWindow<R>,
    settings: &storage::AppSettings,
) -> Result<(), String> {
    let keep_open = !settings.picker.hide_on_focus_lost;
    let skip_taskbar = !keep_open;
    window
        .set_skip_taskbar(skip_taskbar)
        .map_err(|error| format!("picker skip-taskbar policy failed: {error}"))?;
    diag_log(
        "picker.keep_open.window_policy",
        format!("keep_open={keep_open} skip_taskbar={skip_taskbar}"),
    );
    Ok(())
}

#[cfg(not(test))]
fn save_window_bounds_from_event<R: tauri::Runtime>(window: &tauri::Window<R>) {
    if let Some(registry) = window
        .app_handle()
        .try_state::<window_state::WindowStateRegistry>()
    {
        if let Err(error) = registry.save_from_window_event(window) {
            eprintln!("window state save failed: {error}");
        }
    }
}

#[cfg(not(test))]
fn hide_cached_surface_on_close<R: tauri::Runtime>(window: &tauri::Window<R>) {
    let was_foreground = window.app_handle().get_webview_window(window.label())
        .is_some_and(|webview| window_focus::is_tauri_window_foreground(&webview));
    save_window_bounds_from_event(window);
    diag_log(
        "window.close.cached-hide",
        format!("label={}", window.label()),
    );

    if window.label() == ITEM_PREVIEW_WINDOW_LABEL {
        hide_item_preview_for_app(window.app_handle());
        return;
    }

    if window.label() == MAIN_WINDOW_LABEL {
        mark_picker_transient_hidden(window.app_handle());
        cancel_find_owner(window.app_handle(), MAIN_WINDOW_LABEL);
    }
    if let Err(error) = window_focus::hide_tauri_window(window) {
        eprintln!("{} window hide on close failed: {error}", window.label());
    }
    if window.label() == MAIN_WINDOW_LABEL {
        hide_item_preview_for_app(window.app_handle());
    } else {
        window_interaction::sync_layers(window.app_handle(), false);
        window_interaction::return_after_close(window.app_handle(), window.label(), was_foreground);
    }
}

#[cfg(not(test))]
fn log_main_window_startup_state<R: tauri::Runtime>(window: &tauri::WebviewWindow<R>) {
    let visible = window.is_visible().unwrap_or(false);
    let focused = window.is_focused().unwrap_or(false);
    let always_on_top = window.is_always_on_top().unwrap_or(false);
    dev_log(format_args!(
        "main window startup state: visible={visible} focused={focused} always_on_top={always_on_top}"
    ));
    diag_log(
        "window.startup",
        format!("visible={visible} focused={focused} always_on_top={always_on_top}"),
    );
}

#[cfg(all(not(test), debug_assertions))]
fn schedule_dev_empty_root_recovery<R: tauri::Runtime + 'static>(_window: tauri::WebviewWindow<R>) {
}

#[cfg(any(test, not(debug_assertions)))]
fn schedule_dev_empty_root_recovery<R: tauri::Runtime + 'static>(_window: tauri::WebviewWindow<R>) {
}

#[cfg(not(test))]
fn should_hide_on_focus_lost<R: tauri::Runtime>(window: &tauri::Window<R>) -> bool {
    if EXPORT_DIALOG_OPEN.load(std::sync::atomic::Ordering::SeqCst) { return false; }
    if window.is_always_on_top().unwrap_or(false) {
        return false;
    }
    if window_interaction::has_interactive_focus(window.app_handle()) {
        return false;
    }

    window
        .app_handle()
        .try_state::<storage::AppStorage>()
        .and_then(|storage| storage.get_settings().ok())
        .map(|settings| settings.picker.hide_on_focus_lost)
        .unwrap_or(true)
}

#[cfg(not(test))]
fn sync_autostart_setting<R: tauri::Runtime>(
    app: &tauri::AppHandle<R>,
    current_enabled: bool,
    next_enabled: bool,
) -> Result<(), String> {
    if let Some(reason) = autostart_unavailable_reason() {
        if current_enabled != next_enabled {
            return Err(reason);
        }
        return Ok(());
    }

    let canonical_name = app.package_info().name.clone();
    #[cfg(target_os = "windows")]
    {
        if next_enabled {
            enable_autostart_registry(&canonical_name)?;
        } else {
            disable_autostart_registry(&canonical_name)?;
        }
        cleanup_legacy_autostart_entries(&canonical_name);
    }
    #[cfg(not(target_os = "windows"))]
    {
        let _ = (app, canonical_name, next_enabled);
        unreachable!("unsupported platforms return before changing autostart state");
    }
    Ok(())
}

#[cfg(test)]
fn sync_autostart_setting<R: tauri::Runtime>(
    _app: &tauri::AppHandle<R>,
    _current_enabled: bool,
    _next_enabled: bool,
) -> Result<(), String> {
    Ok(())
}

#[cfg(not(test))]
fn autostart_unavailable_reason() -> Option<String> {
    if std::env::var_os("COPICU_APP_DATA_DIR").is_some()
        || std::env::var_os("COPICU_TAURI_DEV").is_some()
    {
        return Some(
            "Launch on startup can only be changed from the installed Copicu app.".to_string(),
        );
    }

    if cfg!(debug_assertions) {
        return Some(
            "Launch on startup can only be changed from a release-installed Copicu app."
                .to_string(),
        );
    }

    #[cfg(target_os = "windows")]
    {
        if !current_exe_looks_installed() {
            return Some(
                "Launch on startup can only be changed from the installed Copicu app.".to_string(),
            );
        }
    }

    #[cfg(not(target_os = "windows"))]
    {
        return Some("Launch on startup is currently supported only on Windows.".to_string());
    }

    None
}

#[cfg(all(not(test), target_os = "windows"))]
fn current_exe_looks_installed() -> bool {
    let Ok(current_exe) = std::env::current_exe() else {
        return false;
    };
    let Some(local_app_data) = std::env::var_os("LOCALAPPDATA") else {
        return false;
    };
    let expected = std::path::PathBuf::from(local_app_data)
        .join("Copicu")
        .join("copicu.exe");
    paths_equal_case_insensitive(&current_exe, &expected)
}

#[cfg(not(test))]
fn cleanup_legacy_autostart_entries(canonical_name: &str) {
    #[cfg(target_os = "windows")]
    {
        let hkcu = RegKey::predef(HKEY_CURRENT_USER);
        let run = match hkcu.open_subkey_with_flags(AUTOSTART_RUN_KEY, KEY_WRITE) {
            Ok(key) => key,
            Err(error) if registry_entry_missing(&error) => return,
            Err(error) => {
                diag_log(
                    "autostart.cleanup.error",
                    format!("failed to open startup Run key: {error}"),
                );
                return;
            }
        };
        for name in ["Copicu", "copicu"] {
            if name.eq_ignore_ascii_case(canonical_name) {
                continue;
            }
            if let Err(error) = run.delete_value(name) {
                if !registry_entry_missing(&error) {
                    diag_log(
                        "autostart.cleanup.error",
                        format!("failed to delete legacy value {name}: {error}"),
                    );
                }
            }
        }
    }

    #[cfg(not(target_os = "windows"))]
    {
        let _ = canonical_name;
    }
}

#[cfg(not(test))]
fn toggle_main_window<R: tauri::Runtime>(app: &tauri::AppHandle<R>) -> Result<(), String> {
    let Some(window) = app.get_webview_window(MAIN_WINDOW_LABEL) else {
        return Err("main window not found".to_string());
    };

    diag_log(
        "window.toggle",
        format!("visible={}", window.is_visible().unwrap_or(false)),
    );
    if window.is_visible().unwrap_or(false) {
        if window.is_minimized().unwrap_or(false)
            || !window_focus::is_tauri_window_foreground(&window)
        {
            return show_main_window(app, true);
        }
        cancel_find_owner(app, MAIN_WINDOW_LABEL);
        host::hide_picker(&window)?;
        eprintln!("main window toggle ok: hidden");
        diag_log("window.toggle", "hidden");
        return Ok(());
    }

    show_main_window(app, true)
}

#[cfg(not(test))]
fn toggle_main_window_without_focus<R: tauri::Runtime>(
    app: &tauri::AppHandle<R>,
) -> Result<(), String> {
    let Some(window) = app.get_webview_window(MAIN_WINDOW_LABEL) else {
        return Err("main window not found".to_string());
    };
    let visible = window.is_visible().unwrap_or(false);
    let focused = window.is_focused().unwrap_or(false);
    let foreground = visible && window_focus::is_tauri_window_foreground(&window);

    diag_log(
        "window.toggle.no_focus",
        format!("visible={visible} focused={focused} foreground={foreground}"),
    );
    if visible {
        let pinned = window.is_always_on_top().unwrap_or(false);
        let keep_open = app
            .try_state::<storage::AppStorage>()
            .and_then(|storage| storage.get_settings().ok())
            .map(|settings| !settings.picker.hide_on_focus_lost)
            .unwrap_or(false);
        if !foreground || window.is_minimized().unwrap_or(false) {
            eprintln!("main window no-focus toggle ok: focused persistent picker");
            diag_log(
                "window.toggle.no_focus",
                format!(
                    "focus persistent focused={focused} foreground={foreground} pinned={pinned} keep_open={keep_open}"
                ),
            );
            return show_main_window_with_focus(app, true, true);
        }

        cancel_find_owner(app, MAIN_WINDOW_LABEL);
        host::hide_picker(&window)?;
        eprintln!("main window no-focus toggle ok: hidden");
        diag_log(
            "window.toggle.no_focus",
            format!(
                "hidden focused={focused} foreground={foreground} pinned={pinned} keep_open={keep_open}"
            ),
        );
        return Ok(());
    }

    show_main_window_with_focus(app, true, false)
}

#[cfg(not(test))]
fn toggle_main_window_pin<R: tauri::Runtime>(app: &tauri::AppHandle<R>) -> Result<(), String> {
    let window = app
        .get_webview_window(MAIN_WINDOW_LABEL)
        .ok_or_else(|| "main window not available".to_string())?;
    let next_pinned = !window
        .is_always_on_top()
        .map_err(|error| format!("failed to read main window pin state: {error}"))?;
    set_main_window_pin_state_on_main_thread(app, next_pinned)?;
    Ok(())
}

#[cfg(not(test))]
fn spawn_open_settings_window<R: tauri::Runtime + 'static>(app: tauri::AppHandle<R>) {
    thread::spawn(move || {
        thread::sleep(NATIVE_WINDOW_TASK_DELAY);
        let app_for_main_thread = app.clone();
        if let Err(error) = app.run_on_main_thread(move || {
            if let Err(error) = open_settings_window_on_main_thread(&app_for_main_thread) {
                eprintln!("{error}");
            }
        }) {
            eprintln!("settings window dispatch failed: {error}");
        }
    });
}

#[cfg(not(test))]
fn spawn_open_assistant_window<R: tauri::Runtime + 'static>(app: tauri::AppHandle<R>) {
    thread::spawn(move || {
        let target = app.clone();
        if let Err(error) = app.run_on_main_thread(move || {
            let result = (|| -> Result<(), String> {
                open_product_surface(&target, ASSISTANT_WINDOW_LABEL, true)?;
                Ok(())
            })();
            if let Err(error) = result {
                eprintln!("assistant window open failed: {error}");
            }
        }) {
            eprintln!("assistant window dispatch failed: {error}");
        }
    });
}

#[cfg(not(test))]
fn refresh_assistant_shortcut<R: tauri::Runtime>(app: &tauri::AppHandle<R>) {
    let Some(shortcut) = shortcut_from_label(ASSISTANT_SHORTCUT_LABEL) else {
        return;
    };
    let state = app.state::<AssistantShortcutState>();
    let Ok(mut registered) = state.0.lock() else {
        return;
    };
    if registered.is_some() {
        return;
    }
    if app.global_shortcut().is_registered(shortcut) {
        eprintln!("assistant shortcut unavailable: {ASSISTANT_SHORTCUT_LABEL}; use tray or picker");
        return;
    }
    match app.global_shortcut().register(shortcut) {
        Ok(()) => {
            *registered = Some(shortcut);
            eprintln!("assistant shortcut registered: {ASSISTANT_SHORTCUT_LABEL}");
        }
        Err(error) => eprintln!("assistant shortcut registration failed: {error}"),
    }
}

#[cfg(not(test))]
fn spawn_toggle_main_window<R: tauri::Runtime + 'static>(app: tauri::AppHandle<R>) {
    // Defer beyond the shortcut callback without imposing a fixed opening delay.
    thread::spawn(move || {
        let app_for_main_thread = app.clone();
        if let Err(error) = app.run_on_main_thread(move || {
            if let Err(error) = toggle_main_window(&app_for_main_thread) {
                eprintln!("{error}");
            }
        }) {
            eprintln!("main window toggle dispatch failed: {error}");
        }
    });
}

#[cfg(not(test))]
fn spawn_toggle_main_window_without_focus<R: tauri::Runtime + 'static>(app: tauri::AppHandle<R>) {
    thread::spawn(move || {
        let app_for_main_thread = app.clone();
        if let Err(error) = app.run_on_main_thread(move || {
            if let Err(error) = toggle_main_window_without_focus(&app_for_main_thread) {
                eprintln!("{error}");
            }
        }) {
            eprintln!("main window no-focus toggle dispatch failed: {error}");
        }
    });
}

#[cfg(not(test))]
fn spawn_open_command_palette<R: tauri::Runtime + 'static>(app: tauri::AppHandle<R>) {
    thread::spawn(move || {
        thread::sleep(NATIVE_WINDOW_TASK_DELAY);
        let app_for_main_thread = app.clone();
        if let Err(error) = app.run_on_main_thread(move || {
            if let Err(error) = show_main_window(&app_for_main_thread, true) {
                eprintln!("{error}");
            }
            if let Err(error) =
                app_for_main_thread.emit_to(MAIN_WINDOW_LABEL, COMMAND_PALETTE_OPEN_EVENT, ())
            {
                eprintln!("command palette open event failed: {error}");
            }
        }) {
            eprintln!("command palette dispatch failed: {error}");
        }
    });
}

#[cfg(not(test))]
fn spawn_edit_active_metadata<R: tauri::Runtime + 'static>(app: tauri::AppHandle<R>) {
    thread::spawn(move || {
        thread::sleep(NATIVE_WINDOW_TASK_DELAY);
        let app_for_main_thread = app.clone();
        if let Err(error) = app.run_on_main_thread(move || {
            if let Err(error) =
                app_for_main_thread.emit_to(MAIN_WINDOW_LABEL, METADATA_EDIT_ACTIVE_EVENT, ())
            {
                eprintln!("metadata edit-active event failed: {error}");
            }
        }) {
            eprintln!("metadata edit-active dispatch failed: {error}");
        }
    });
}

#[cfg(not(test))]
fn spawn_edit_active_external<R: tauri::Runtime + 'static>(app: tauri::AppHandle<R>) {
    thread::spawn(move || {
        thread::sleep(NATIVE_WINDOW_TASK_DELAY);
        let app_for_main_thread = app.clone();
        if let Err(error) = app.run_on_main_thread(move || {
            if let Err(error) = app_for_main_thread.emit_to(
                MAIN_WINDOW_LABEL,
                EXTERNAL_EDITOR_EDIT_ACTIVE_EVENT,
                (),
            ) {
                eprintln!("external editor edit-active event failed: {error}");
            }
        }) {
            eprintln!("external editor edit-active dispatch failed: {error}");
        }
    });
}

#[cfg(not(test))]
fn spawn_paste_next<R: tauri::Runtime + 'static>(app: tauri::AppHandle<R>) {
    thread::spawn(move || {
        let queue = app.state::<paste_queue::PasteQueue>();
        let attempt = match queue.begin() {
            Ok(paste_queue::BeginPaste::Ready(attempt)) => attempt,
            Ok(paste_queue::BeginPaste::Empty) => {
                emit_paste_queue_toast(
                    app,
                    "Paste Queue is empty".to_string(),
                    actions::ToastTone::Info,
                );
                return;
            }
            Ok(paste_queue::BeginPaste::Busy) => {
                emit_paste_queue_toast(
                    app,
                    "Paste Queue is already processing an item".to_string(),
                    actions::ToastTone::Warning,
                );
                return;
            }
            Err(error) => {
                emit_paste_queue_toast(app, error, actions::ToastTone::Danger);
                return;
            }
        };

        let storage = app.state::<storage::AppStorage>().inner().clone();
        let suppression = app
            .state::<clipboard::SelfWriteSuppression>()
            .inner()
            .clone();
        let previous_window = app.state::<window_focus::PreviousWindow>().inner().clone();
        let activation = host::activate_item(
            &app,
            None,
            &storage,
            &suppression,
            &previous_window,
            host::ActivateItemRequest {
                item_id: attempt.item_id,
                copy: true,
                mark_used: true,
                hide_picker: false,
                focus_previous: true,
                paste: true,
                paste_shortcut: host::PasteShortcut::Default,
            },
        );
        let finish = queue.finish(attempt, activation.is_ok());

        if let Err(error) = activation {
            let message = match finish {
                Ok(_) => format!(
                    "Could not paste item {}. It remains next in the queue: {error}",
                    attempt.item_id
                ),
                Err(queue_error) => format!(
                    "Could not paste item {}: {error}. Queue state error: {queue_error}",
                    attempt.item_id
                ),
            };
            emit_paste_queue_toast(app, message, actions::ToastTone::Danger);
            return;
        }

        match finish {
            Ok(paste_queue::FinishPaste::Completed) => emit_paste_queue_toast(
                app,
                "Paste Queue completed".to_string(),
                actions::ToastTone::Success,
            ),
            Ok(
                paste_queue::FinishPaste::Advanced
                | paste_queue::FinishPaste::Stale
                | paste_queue::FinishPaste::Retained,
            ) => {}
            Err(error) => emit_paste_queue_toast(app, error, actions::ToastTone::Danger),
        }
    });
}

#[cfg(not(test))]
fn emit_paste_queue_toast<R: tauri::Runtime + 'static>(
    app: tauri::AppHandle<R>,
    message: String,
    tone: actions::ToastTone,
) {
    emit_toast_on_main_thread(
        app,
        actions::ActionToast {
            title: Some("Paste Queue".to_string()),
            message,
            tone,
            duration_ms: Some(4_500),
        },
        "paste queue",
    );
}

#[cfg(not(test))]
fn spawn_activate_neighbor<R: tauri::Runtime + 'static>(
    app: tauri::AppHandle<R>,
    direction: storage::HistoryNeighborDirection,
) {
    thread::spawn(move || {
        let title = match direction {
            storage::HistoryNeighborDirection::Older => "← Previous item",
            storage::HistoryNeighborDirection::Newer => "Next item →",
        };
        let result = (|| {
            let storage = app.state::<storage::AppStorage>().inner().clone();
            let current_id = storage
                .list_recent()?
                .first()
                .map(|item| item.id())
                .ok_or_else(|| "Clipboard history is empty.".to_string())?;
            let target = storage
                .get_neighbor_item(current_id, direction, true)?
                .ok_or_else(|| "There is no other item to activate.".to_string())?;
            if target.id() == current_id {
                return Err("There is no other item to activate.".to_string());
            }

            let suppression = app
                .state::<clipboard::SelfWriteSuppression>()
                .inner()
                .clone();
            let previous_window = app.state::<window_focus::PreviousWindow>().inner().clone();
            host::activate_item(
                &app,
                None,
                &storage,
                &suppression,
                &previous_window,
                host::ActivateItemRequest {
                    item_id: target.id(),
                    copy: true,
                    mark_used: true,
                    hide_picker: false,
                    focus_previous: false,
                    paste: false,
                    paste_shortcut: host::PasteShortcut::Default,
                },
            )?;
            app.emit_to(
                MAIN_WINDOW_LABEL,
                PICKER_ACTIVE_ITEM_EVENT,
                serde_json::json!({ "itemId": target.id() }),
            )
            .map_err(|error| format!("picker active item emit failed: {error}"))?;
            Ok(active_item_preview(&target))
        })();

        let (message, tone) = match result {
            Ok(preview) => (preview, actions::ToastTone::Info),
            Err(error) => (error, actions::ToastTone::Warning),
        };
        emit_toast_on_main_thread(
            app,
            actions::ActionToast {
                title: Some(title.to_string()),
                message,
                tone,
                duration_ms: Some(3_600),
            },
            "active item navigation",
        );
    });
}

#[cfg(not(test))]
fn active_item_preview(item: &storage::HistoryItem) -> String {
    let compact = item.text().split_whitespace().collect::<Vec<_>>().join(" ");
    let value = if compact.is_empty() {
        format!("[{}]", item.content_kind())
    } else {
        compact
    };
    let mut characters = value.chars();
    let preview = characters.by_ref().take(95).collect::<String>();
    if characters.next().is_some() {
        format!("{preview}…")
    } else {
        preview
    }
}

#[cfg(not(test))]
fn spawn_toggle_main_window_pin<R: tauri::Runtime + 'static>(app: tauri::AppHandle<R>) {
    thread::spawn(move || {
        thread::sleep(NATIVE_WINDOW_TASK_DELAY);
        let app_for_main_thread = app.clone();
        if let Err(error) = app.run_on_main_thread(move || {
            if let Err(error) = toggle_main_window_pin(&app_for_main_thread) {
                eprintln!("{error}");
            }
        }) {
            eprintln!("main window pin toggle dispatch failed: {error}");
        }
    });
}

#[cfg(not(test))]
fn handle_global_shortcut<R: tauri::Runtime + 'static>(
    app: &tauri::AppHandle<R>,
    shortcut: &Shortcut,
) {
    if let Some(step) = app
        .try_state::<CompoundShortcutRuntime>()
        .and_then(|runtime| runtime.temporary_step_for_shortcut(shortcut))
    {
        eprintln!("compound shortcut temporary step pressed: {shortcut:?}");
        if let Some(runtime) = app.try_state::<CompoundShortcutRuntime>() {
            let runtime = runtime.inner().clone();
            let app: tauri::AppHandle<R> = app.clone();
            thread::spawn(move || {
                thread::sleep(NATIVE_WINDOW_TASK_DELAY);
                clear_compound_temporary_shortcuts(&app, &runtime);
                handle_compound_shortcut_outcome(&app, runtime.advance(step));
            });
        }
        return;
    }

    if app
        .try_state::<CurrentInboxShortcut>()
        .and_then(|current| current.get())
        .is_some_and(|inbox_shortcut| *shortcut == inbox_shortcut)
    {
        let app = app.clone();
        thread::spawn(move || {
            if let Err(error) = window_focus::wait_for_copy_shortcut_modifiers_released() {
                eprintln!("inbox copy shortcut dispatch failed: {error}");
                return;
            }
            if let Some(capture) = app.try_state::<clipboard::ClipboardCapture>() {
                capture.arm_inbox_capture();
                if let Err(error) = window_focus::send_copy_shortcut() {
                    capture.cancel_inbox_capture();
                    eprintln!("inbox copy shortcut dispatch failed: {error}");
                }
            }
        });
        return;
    }
    let picker_shortcut = app
        .try_state::<CurrentPickerShortcut>()
        .map(|current| current.get())
        .unwrap_or_else(picker_shortcut);
    if *shortcut == picker_shortcut {
        eprintln!("global shortcut pressed: {shortcut:?}");
        if std::env::var_os("COPICU_PICKER_NO_ACTIVATE").is_some() {
            spawn_toggle_main_window_without_focus(app.clone());
        } else {
            spawn_toggle_main_window(app.clone());
        }
        return;
    }

    if app
        .try_state::<CurrentPickerPinShortcut>()
        .and_then(|current| current.get())
        .is_some_and(|pin_shortcut| *shortcut == pin_shortcut)
    {
        eprintln!("picker pin shortcut pressed: {shortcut:?}");
        spawn_toggle_main_window_pin(app.clone());
        return;
    }

    if app
        .try_state::<CurrentExternalEditorShortcut>()
        .and_then(|current| current.get())
        .is_some_and(|external_shortcut| *shortcut == external_shortcut)
    {
        eprintln!("external editor shortcut pressed: {shortcut:?}");
        spawn_edit_active_external(app.clone());
        return;
    }

    if app
        .try_state::<CurrentPasteNextShortcut>()
        .and_then(|current| current.get())
        .is_some_and(|paste_next_shortcut| *shortcut == paste_next_shortcut)
    {
        eprintln!("paste next shortcut released: {shortcut:?}");
        spawn_paste_next(app.clone());
        return;
    }
    if app
        .try_state::<AssistantShortcutState>()
        .and_then(|state| state.0.lock().ok().and_then(|value| *value))
        .is_some_and(|assistant_shortcut| *shortcut == assistant_shortcut)
    {
        spawn_open_assistant_window(app.clone());
        return;
    }

    if shortcut_from_label(COMMAND_PALETTE_SHORTCUT_LABEL)
        .is_some_and(|command_palette_shortcut| *shortcut == command_palette_shortcut)
    {
        eprintln!("command palette shortcut pressed: {shortcut:?}");
        spawn_open_command_palette(app.clone());
        return;
    }

    if shortcut_from_label(METADATA_SHORTCUT_LABEL)
        .is_some_and(|metadata_shortcut| *shortcut == metadata_shortcut)
    {
        eprintln!("metadata shortcut pressed: {shortcut:?}");
        spawn_edit_active_metadata(app.clone());
        return;
    }

    if shortcut_from_label(ACTIVE_PREVIOUS_SHORTCUT_LABEL)
        .is_some_and(|active_previous_shortcut| *shortcut == active_previous_shortcut)
    {
        eprintln!("active previous shortcut pressed: {shortcut:?}");
        spawn_activate_neighbor(app.clone(), storage::HistoryNeighborDirection::Older);
        return;
    }

    if shortcut_from_label(ACTIVE_NEXT_SHORTCUT_LABEL)
        .is_some_and(|active_next_shortcut| *shortcut == active_next_shortcut)
    {
        eprintln!("active next shortcut pressed: {shortcut:?}");
        spawn_activate_neighbor(app.clone(), storage::HistoryNeighborDirection::Newer);
        return;
    }

    if let Some(saved_view) = app
        .try_state::<GlobalScriptShortcuts>()
        .and_then(|shortcuts| shortcuts.saved_view_for(shortcut))
    {
        spawn_open_saved_history_view(app.clone(), saved_view);
        return;
    }

    let Some(shortcut_action) = app
        .try_state::<GlobalScriptShortcuts>()
        .and_then(|shortcuts| shortcuts.action_for(shortcut))
    else {
        if let Some(pending_info) = app
            .try_state::<CompoundShortcutRuntime>()
            .and_then(|runtime| runtime.begin_for_shortcut(shortcut))
        {
            eprintln!("compound shortcut prefix pressed: {shortcut:?}");
            if let Some(runtime) = app.try_state::<CompoundShortcutRuntime>() {
                let runtime = runtime.inner().clone();
                let app: tauri::AppHandle<R> = app.clone();
                let pending_info_for_thread = pending_info.clone();
                thread::spawn(move || {
                    if ENABLE_COMPOUND_TEMPORARY_NEXT_STEPS {
                        register_compound_temporary_next_steps(
                            &app,
                            &runtime,
                            &pending_info_for_thread,
                        );
                    } else {
                        thread::sleep(NATIVE_WINDOW_TASK_DELAY);
                        let app_for_main_thread = app.clone();
                        if let Err(error) = app.run_on_main_thread(move || {
                            if let Err(error) = show_main_window(&app_for_main_thread, true) {
                                eprintln!("{error}");
                            }
                        }) {
                            eprintln!("compound main window show dispatch failed: {error}");
                        }
                        thread::sleep(Duration::from_millis(120));
                    }
                    if ENABLE_COMPOUND_TEMPORARY_NEXT_STEPS {
                        emit_compound_pending_on_main_thread(app, pending_info_for_thread);
                    }
                });
            } else if ENABLE_COMPOUND_TEMPORARY_NEXT_STEPS {
                emit_compound_pending_on_main_thread(app.clone(), pending_info);
            }
            return;
        }
        eprintln!("unmapped global shortcut pressed: {shortcut:?}");
        return;
    };

    let clipboard_sequence = shared_clipboard_sequence();
    let active_item = SHARED_ACTIVE_ITEM.load(std::sync::atomic::Ordering::Acquire);
    let app = app.clone();
    thread::spawn(move || run_global_script_shortcut_with_sequence(app, shortcut_action, clipboard_sequence, (active_item > 0).then_some(active_item)));
}

#[cfg(not(test))]
impl GlobalScriptShortcuts {
    fn current_shortcuts(&self) -> Vec<Shortcut> {
        let mut shortcuts = self
            .actions_by_shortcut
            .lock()
            .map(|current| current.keys().copied().collect::<Vec<_>>())
            .unwrap_or_default();
        shortcuts.extend(
            self.saved_views_by_shortcut
                .lock()
                .map(|current| current.keys().copied().collect::<Vec<_>>())
                .unwrap_or_default(),
        );
        shortcuts
    }

    fn replace(
        &self,
        actions: HashMap<Shortcut, GlobalScriptShortcutAction>,
        saved_views: HashMap<Shortcut, GlobalSavedViewShortcut>,
    ) {
        match self.actions_by_shortcut.lock() {
            Ok(mut current) => *current = actions,
            Err(_) => eprintln!("global script shortcuts mutex poisoned"),
        }
        match self.saved_views_by_shortcut.lock() {
            Ok(mut current) => *current = saved_views,
            Err(_) => eprintln!("global saved view shortcuts mutex poisoned"),
        }
    }

    fn action_for(&self, shortcut: &Shortcut) -> Option<GlobalScriptShortcutAction> {
        self.actions_by_shortcut
            .lock()
            .ok()
            .and_then(|current| current.get(shortcut).cloned())
    }

    fn saved_view_for(&self, shortcut: &Shortcut) -> Option<GlobalSavedViewShortcut> {
        self.saved_views_by_shortcut
            .lock()
            .ok()
            .and_then(|current| current.get(shortcut).cloned())
    }
}

#[cfg(not(test))]
enum CompoundShortcutOutcome {
    Idle,
    Pending,
    Matched(hotkeys::ShortcutRoute, String),
    NoMatch,
    Expired,
}

#[cfg(not(test))]
impl CompoundShortcutRuntime {
    fn replace(
        &self,
        registry: hotkeys::ShortcutRegistry,
        prefixes_by_shortcut: HashMap<Shortcut, hotkeys::HotkeySequence>,
    ) {
        match self.state.lock() {
            Ok(mut state) => {
                state.registry = registry;
                state.prefixes_by_shortcut = prefixes_by_shortcut;
                state.temporary_next_steps_by_shortcut.clear();
                if state.pending.is_none() {
                    state.pending_generation = state.pending_generation.wrapping_add(1);
                }
            }
            Err(_) => eprintln!("compound shortcut runtime mutex poisoned"),
        }
    }

    fn current_prefix_shortcuts(&self) -> Vec<Shortcut> {
        self.state
            .lock()
            .map(|state| state.prefixes_by_shortcut.keys().copied().collect())
            .unwrap_or_default()
    }

    fn begin_for_shortcut(&self, shortcut: &Shortcut) -> Option<CompoundShortcutPendingInfo> {
        let now = Instant::now();
        let result = match self.state.lock() {
            Ok(mut state) => {
                let Some(prefix) = state.prefixes_by_shortcut.get(shortcut).cloned() else {
                    return None;
                };
                state.pending_generation = state.pending_generation.wrapping_add(1);
                let generation = state.pending_generation;
                let entries = state.whichkey_entries(&prefix);
                let next_steps = entries.iter().map(|entry| entry.key.clone()).collect();
                let info = CompoundShortcutPendingInfo {
                    prefix_label: prefix.to_string(),
                    next_steps,
                    entries,
                    expires_at_unix_ms: unix_ms_after(COMPOUND_HOTKEY_STEP_TIMEOUT),
                };
                state.pending = Some(PendingCompoundShortcut {
                    prefix,
                    started_at: now,
                    updated_at: now,
                    generation,
                });
                Some((info, generation))
            }
            Err(_) => {
                eprintln!("compound shortcut runtime mutex poisoned");
                None
            }
        };

        result.map(|(info, _generation)| info)
    }

    fn temporary_step_for_shortcut(&self, shortcut: &Shortcut) -> Option<hotkeys::HotkeyStep> {
        self.state.lock().ok().and_then(|state| {
            state
                .temporary_next_steps_by_shortcut
                .get(shortcut)
                .cloned()
        })
    }

    fn replace_temporary_next_steps(
        &self,
        next_steps_by_shortcut: HashMap<Shortcut, hotkeys::HotkeyStep>,
    ) {
        match self.state.lock() {
            Ok(mut state) => {
                state.temporary_next_steps_by_shortcut = next_steps_by_shortcut;
            }
            Err(_) => eprintln!("compound shortcut runtime mutex poisoned"),
        }
    }

    fn take_temporary_next_step_shortcuts(&self) -> Vec<Shortcut> {
        match self.state.lock() {
            Ok(mut state) => {
                let shortcuts = state
                    .temporary_next_steps_by_shortcut
                    .keys()
                    .copied()
                    .collect::<Vec<_>>();
                state.temporary_next_steps_by_shortcut.clear();
                shortcuts
            }
            Err(_) => {
                eprintln!("compound shortcut runtime mutex poisoned");
                Vec::new()
            }
        }
    }

    fn current_pending_generation(&self) -> Option<u64> {
        self.state
            .lock()
            .ok()
            .and_then(|state| state.pending.as_ref().map(|pending| pending.generation))
    }

    fn advance(&self, step: hotkeys::HotkeyStep) -> CompoundShortcutOutcome {
        let now = Instant::now();
        match self.state.lock() {
            Ok(mut state) => {
                let Some(pending) = state.pending.clone() else {
                    return CompoundShortcutOutcome::Idle;
                };
                if now.duration_since(pending.updated_at) > COMPOUND_HOTKEY_STEP_TIMEOUT {
                    state.pending = None;
                    state.temporary_next_steps_by_shortcut.clear();
                    return CompoundShortcutOutcome::Expired;
                }

                let next_prefix = pending.prefix.prefixed_with(step);
                if let Some(route) = state.registry.resolve(&next_prefix).cloned() {
                    state.pending = None;
                    state.temporary_next_steps_by_shortcut.clear();
                    return CompoundShortcutOutcome::Matched(route, next_prefix.to_string());
                }

                if state
                    .registry
                    .next_steps(&next_prefix)
                    .is_some_and(|steps| !steps.is_empty())
                {
                    state.pending = Some(PendingCompoundShortcut {
                        prefix: next_prefix,
                        started_at: pending.started_at,
                        updated_at: now,
                        generation: pending.generation,
                    });
                    return CompoundShortcutOutcome::Pending;
                }

                state.pending = None;
                state.temporary_next_steps_by_shortcut.clear();
                CompoundShortcutOutcome::NoMatch
            }
            Err(_) => {
                eprintln!("compound shortcut runtime mutex poisoned");
                CompoundShortcutOutcome::NoMatch
            }
        }
    }

    fn pending_info(&self) -> Option<CompoundShortcutPendingInfo> {
        let now = Instant::now();
        match self.state.lock() {
            Ok(mut state) => {
                let Some(pending) = state.pending.clone() else {
                    return None;
                };
                if now.duration_since(pending.updated_at) > COMPOUND_HOTKEY_STEP_TIMEOUT {
                    eprintln!("compound shortcut pending expired during sync");
                    state.pending = None;
                    state.temporary_next_steps_by_shortcut.clear();
                    state.pending_generation = state.pending_generation.wrapping_add(1);
                    return None;
                }
                let remaining = COMPOUND_HOTKEY_STEP_TIMEOUT
                    .saturating_sub(now.duration_since(pending.updated_at));
                let entries = state.whichkey_entries(&pending.prefix);
                let next_steps = entries.iter().map(|entry| entry.key.clone()).collect();
                Some(CompoundShortcutPendingInfo {
                    prefix_label: pending.prefix.to_string(),
                    next_steps,
                    entries,
                    expires_at_unix_ms: unix_ms_after(remaining),
                })
            }
            Err(_) => {
                eprintln!("compound shortcut runtime mutex poisoned");
                None
            }
        }
    }

    fn clear_pending(&self) {
        match self.state.lock() {
            Ok(mut state) => {
                if state.pending.is_some() {
                    eprintln!("compound shortcut pending cleared");
                }
                state.pending = None;
                state.temporary_next_steps_by_shortcut.clear();
                state.pending_generation = state.pending_generation.wrapping_add(1);
            }
            Err(_) => eprintln!("compound shortcut runtime mutex poisoned"),
        }
    }

    fn clear_pending_generation(&self, generation: u64) -> bool {
        match self.state.lock() {
            Ok(mut state) => {
                if state
                    .pending
                    .as_ref()
                    .is_some_and(|pending| pending.generation == generation)
                {
                    eprintln!("compound shortcut pending auto-expired");
                    state.pending = None;
                    state.temporary_next_steps_by_shortcut.clear();
                    state.pending_generation = state.pending_generation.wrapping_add(1);
                    return true;
                }
                false
            }
            Err(_) => {
                eprintln!("compound shortcut runtime mutex poisoned");
                false
            }
        }
    }
}

#[cfg(not(test))]
impl CompoundShortcutState {
    fn whichkey_entries(&self, prefix: &hotkeys::HotkeySequence) -> Vec<WhichKeyEntry> {
        self.registry
            .next_step_routes(prefix)
            .unwrap_or_default()
            .into_iter()
            .map(|entry| {
                let (group, label) = whichkey_route_label(&entry.route, &entry.id);
                WhichKeyEntry {
                    key: entry.step.to_string(),
                    label,
                    group,
                    route_id: entry.id,
                    disabled: false,
                    diagnostic: None,
                }
            })
            .collect()
    }
}

#[cfg(not(test))]
fn whichkey_route_label(route: &hotkeys::ShortcutRoute, fallback_id: &str) -> (String, String) {
    let (group, label) = match route {
        hotkeys::ShortcutRoute::PickerOpen => ("Picker".to_string(), "Open picker".to_string()),
        hotkeys::ShortcutRoute::SavedViewOpen { view_id } => (
            "Saved views".to_string(),
            format!("Open saved view {view_id}"),
        ),
        hotkeys::ShortcutRoute::ScriptRun { action_id } => {
            ("Scripts".to_string(), readable_route_label(action_id))
        }
        hotkeys::ShortcutRoute::Command { command_id } => {
            ("Commands".to_string(), readable_route_label(command_id))
        }
        hotkeys::ShortcutRoute::WhichKeyOpen { .. } => {
            ("WhichKey".to_string(), "Show shortcuts".to_string())
        }
    };
    if label.trim().is_empty() {
        (group, fallback_id.to_string())
    } else {
        (group, label)
    }
}

#[cfg(not(test))]
fn readable_route_label(id: &str) -> String {
    id.rsplit(['.', '/'])
        .next()
        .unwrap_or(id)
        .replace(['_', '-'], " ")
}

#[cfg(not(test))]
fn unix_ms_after(duration: Duration) -> u128 {
    SystemTime::now()
        .checked_add(duration)
        .unwrap_or_else(SystemTime::now)
        .duration_since(UNIX_EPOCH)
        .map(|value| value.as_millis())
        .unwrap_or_default()
}

#[cfg(not(test))]
fn refresh_global_shortcuts_from_storage<R: tauri::Runtime>(
    app: &tauri::AppHandle<R>,
    storage: &storage::AppStorage,
) -> Result<(), String> {
    let actions = actions::list_actions(storage)?;
    let settings = storage.get_settings()?;
    let saved_views = storage.list_saved_history_views()?;
    refresh_global_shortcuts(app, &actions, &saved_views, &settings);
    Ok(())
}

#[cfg(not(test))]
fn refresh_global_shortcuts<R: tauri::Runtime>(
    app: &tauri::AppHandle<R>,
    actions: &[actions::ActionDefinition],
    saved_views: &[storage::SavedHistoryView],
    settings: &storage::AppSettings,
) {
    refresh_picker_shortcut_from_settings(app, settings);
    refresh_picker_pin_shortcut_from_settings(app, settings);
    refresh_external_editor_shortcut_from_settings(app, settings);
    if let Err(error) = apply_inbox_shortcut_from_settings(app, settings) {
        eprintln!("inbox shortcut refresh failed: {error}");
    }
    if let Err(error) = apply_paste_next_shortcut_from_settings(app, settings) {
        eprintln!("paste next shortcut refresh failed: {error}");
    }
    refresh_command_palette_shortcut(app);
    refresh_metadata_shortcut(app);
    refresh_active_item_navigation_shortcuts(app);

    if let Some(shortcuts) = app.try_state::<GlobalScriptShortcuts>() {
        for shortcut in shortcuts.current_shortcuts() {
            if let Err(error) = app.global_shortcut().unregister(shortcut) {
                eprintln!("global script shortcut unregister failed: {shortcut:?}: {error}");
            }
        }
    }
    if let Some(compound) = app.try_state::<CompoundShortcutRuntime>() {
        clear_compound_temporary_shortcuts(app, &compound);
        for shortcut in compound.current_prefix_shortcuts() {
            if let Err(error) = app.global_shortcut().unregister(shortcut) {
                eprintln!("compound shortcut prefix unregister failed: {shortcut:?}: {error}");
            }
        }
    }
    refresh_assistant_shortcut(app);

    let mut registered = HashMap::new();
    let mut compound_registry = hotkeys::ShortcutRegistry::default();
    let mut compound_prefixes = HashMap::new();
    for action in actions {
        if (action.source != actions::ActionSource::Script && !matches!(action.id.as_str(), "builtin.sharedSendActive" | "builtin.sharedSendClipboard"))
            || !action.triggers.contains(&actions::Trigger::GlobalShortcut)
            || action
                .diagnostics
                .iter()
                .any(|diagnostic| diagnostic.severity == actions::DiagnosticSeverity::Error)
        {
            continue;
        }

        let Some(shortcut_label) = actions::normalize_shortcut_string(action.shortcut.as_deref())
        else {
            continue;
        };
        let sequence = match hotkeys::HotkeySequence::parse(&shortcut_label) {
            Ok(sequence) => sequence,
            Err(error) => {
                eprintln!(
                    "global script shortcut not registered for {}: invalid shortcut {}: {}",
                    action.id, shortcut_label, error
                );
                continue;
            }
        };

        let Some(first_step) = sequence.first_step() else {
            continue;
        };
        let Some(shortcut) = shortcut_from_label(&first_step.to_string()) else {
            eprintln!(
                "global script shortcut not registered for {}: unsupported shortcut {}",
                action.id, shortcut_label
            );
            continue;
        };

        if sequence.is_simple() {
            register_simple_global_script_shortcut(
                app,
                &mut registered,
                action,
                shortcut,
                shortcut_label,
            );
            continue;
        }

        if !ENABLE_COMPOUND_GLOBAL_SHORTCUTS {
            eprintln!(
                "compound script shortcut temporarily disabled for {} ({})",
                action.id, shortcut_label
            );
            continue;
        }

        if let Err(diagnostic) =
            compound_registry.register_sequence(hotkeys::ShortcutRegistration {
                id: action.id.clone(),
                sequence: sequence.clone(),
                route: hotkeys::ShortcutRoute::ScriptRun {
                    action_id: action.id.clone(),
                },
            })
        {
            eprintln!(
                "compound script shortcut not registered for {} ({}): {}",
                action.id, shortcut_label, diagnostic.message
            );
            continue;
        }

        if compound_prefixes.contains_key(&shortcut) {
            dev_log(format_args!(
                "compound script shortcut shares registered prefix: {} -> {}",
                first_step, action.id
            ));
            continue;
        }

        if app.global_shortcut().is_registered(shortcut) {
            eprintln!(
                "compound script shortcut prefix not registered for {}: already registered {}",
                action.id, first_step
            );
            continue;
        }

        match app.global_shortcut().register(shortcut) {
            Ok(()) => {
                dev_log(format_args!(
                    "compound script shortcut prefix registered: {} -> {}",
                    first_step, action.id
                ));
                compound_prefixes.insert(
                    shortcut,
                    hotkeys::HotkeySequence::parse(&first_step.to_string())
                        .expect("first step parses"),
                );
            }
            Err(error) => eprintln!(
                "compound script shortcut prefix registration failed for {} ({}): {error}",
                action.id, first_step
            ),
        }
    }

    let mut registered_saved_views = HashMap::new();
    for view in saved_views {
        let Some(shortcut_label) = view.hotkey.as_deref() else {
            continue;
        };
        let Some(shortcut) = shortcut_from_label(shortcut_label) else {
            eprintln!(
                "saved view shortcut not registered for {}: unsupported shortcut {}",
                view.title, shortcut_label
            );
            continue;
        };
        if app.global_shortcut().is_registered(shortcut) {
            eprintln!(
                "saved view shortcut not registered for {}: already registered {}",
                view.title, shortcut_label
            );
            continue;
        }
        match app.global_shortcut().register(shortcut) {
            Ok(()) => {
                registered_saved_views.insert(
                    shortcut,
                    GlobalSavedViewShortcut {
                        view: view.clone(),
                        shortcut_label: shortcut_label.to_string(),
                    },
                );
            }
            Err(error) => eprintln!(
                "saved view shortcut registration failed for {} ({}): {error}",
                view.title, shortcut_label
            ),
        }
    }

    if let Some(shortcuts) = app.try_state::<GlobalScriptShortcuts>() {
        shortcuts.replace(registered, registered_saved_views);
    }
    if let Some(compound) = app.try_state::<CompoundShortcutRuntime>() {
        compound.replace(compound_registry, compound_prefixes);
    }
}

#[cfg(not(test))]
fn register_simple_global_script_shortcut<R: tauri::Runtime>(
    app: &tauri::AppHandle<R>,
    registered: &mut HashMap<Shortcut, GlobalScriptShortcutAction>,
    action: &actions::ActionDefinition,
    shortcut: Shortcut,
    shortcut_label: String,
) {
    if app.global_shortcut().is_registered(shortcut) {
        eprintln!(
            "global script shortcut not registered for {}: already registered {}",
            action.id, shortcut_label
        );
        return;
    }

    match app.global_shortcut().register(shortcut) {
        Ok(()) => {
            dev_log(format_args!(
                "global script shortcut registered: {} -> {}",
                shortcut_label, action.id
            ));
            registered.insert(
                shortcut,
                GlobalScriptShortcutAction {
                    action_id: action.id.clone(),
                    shortcut_label,
                    selection: action.input.selection.clone(),
                },
            );
        }
        Err(error) => eprintln!(
            "global script shortcut registration failed for {} ({}): {error}",
            action.id, shortcut_label
        ),
    }
}

#[cfg(not(test))]
fn refresh_command_palette_shortcut<R: tauri::Runtime>(app: &tauri::AppHandle<R>) {
    let Some(shortcut) = shortcut_from_label(COMMAND_PALETTE_SHORTCUT_LABEL) else {
        eprintln!("command palette shortcut not refreshed: unsupported shortcut {COMMAND_PALETTE_SHORTCUT_LABEL}");
        return;
    };

    if app.global_shortcut().is_registered(shortcut) {
        return;
    }

    match app.global_shortcut().register(shortcut) {
        Ok(()) => eprintln!("command palette shortcut registered: {COMMAND_PALETTE_SHORTCUT_LABEL}"),
        Err(error) => eprintln!(
            "command palette shortcut registration failed for {COMMAND_PALETTE_SHORTCUT_LABEL}: {error}"
        ),
    }
}

#[cfg(not(test))]
fn refresh_metadata_shortcut<R: tauri::Runtime>(app: &tauri::AppHandle<R>) {
    let Some(shortcut) = shortcut_from_label(METADATA_SHORTCUT_LABEL) else {
        eprintln!(
            "metadata shortcut not refreshed: unsupported shortcut {METADATA_SHORTCUT_LABEL}"
        );
        return;
    };
    if app.global_shortcut().is_registered(shortcut) {
        return;
    }
    match app.global_shortcut().register(shortcut) {
        Ok(()) => eprintln!("metadata shortcut registered: {METADATA_SHORTCUT_LABEL}"),
        Err(error) => eprintln!(
            "metadata shortcut registration failed for {METADATA_SHORTCUT_LABEL}: {error}"
        ),
    }
}

#[cfg(not(test))]
fn refresh_active_item_navigation_shortcuts<R: tauri::Runtime>(app: &tauri::AppHandle<R>) {
    for label in [ACTIVE_PREVIOUS_SHORTCUT_LABEL, ACTIVE_NEXT_SHORTCUT_LABEL] {
        let Some(shortcut) = shortcut_from_label(label) else {
            eprintln!("active item shortcut not refreshed: unsupported shortcut {label}");
            continue;
        };
        if app.global_shortcut().is_registered(shortcut) {
            continue;
        }
        match app.global_shortcut().register(shortcut) {
            Ok(()) => eprintln!("active item shortcut registered: {label}"),
            Err(error) => {
                eprintln!("active item shortcut registration failed for {label}: {error}")
            }
        }
    }
}

#[cfg(not(test))]
fn refresh_picker_shortcut_from_settings<R: tauri::Runtime>(
    app: &tauri::AppHandle<R>,
    settings: &storage::AppSettings,
) {
    let Some(current) = app.try_state::<CurrentPickerShortcut>() else {
        eprintln!("picker shortcut state not ready");
        return;
    };
    let Some(next_shortcut) = shortcut_from_label(&settings.general.global_shortcut) else {
        eprintln!(
            "picker shortcut not refreshed: unsupported shortcut {}",
            settings.general.global_shortcut
        );
        current.set_status(NativeShortcutStatus {
            label: settings.general.global_shortcut.clone(),
            registered: false,
            supported: false,
            error: Some("unsupported shortcut".to_string()),
        });
        return;
    };

    let previous_shortcut = current.get();
    let already_registered = app.global_shortcut().is_registered(next_shortcut);
    if previous_shortcut == next_shortcut && already_registered {
        current.set_status(NativeShortcutStatus {
            label: settings.general.global_shortcut.clone(),
            registered: true,
            supported: true,
            error: None,
        });
        return;
    }

    if app.global_shortcut().is_registered(previous_shortcut) {
        if let Err(error) = app.global_shortcut().unregister(previous_shortcut) {
            eprintln!("picker shortcut unregister failed: {previous_shortcut:?}: {error}");
        }
    }

    match app.global_shortcut().register(next_shortcut) {
        Ok(()) => {
            current.set(next_shortcut);
            current.set_status(NativeShortcutStatus {
                label: settings.general.global_shortcut.clone(),
                registered: true,
                supported: true,
                error: None,
            });
            eprintln!(
                "picker shortcut registered from settings: {}",
                settings.general.global_shortcut
            );
        }
        Err(error) => {
            eprintln!(
                "picker shortcut registration failed for {}: {error}",
                settings.general.global_shortcut
            );
            current.set_status(NativeShortcutStatus {
                label: settings.general.global_shortcut.clone(),
                registered: false,
                supported: true,
                error: Some(error.to_string()),
            });
            if !app.global_shortcut().is_registered(previous_shortcut) {
                if let Err(restore_error) = app.global_shortcut().register(previous_shortcut) {
                    eprintln!(
                        "picker shortcut restore failed for {previous_shortcut:?}: {restore_error}"
                    );
                }
            }
        }
    }
}

#[cfg(not(test))]
fn refresh_picker_pin_shortcut_from_settings<R: tauri::Runtime>(
    app: &tauri::AppHandle<R>,
    settings: &storage::AppSettings,
) {
    let Some(current) = app.try_state::<CurrentPickerPinShortcut>() else {
        eprintln!("picker pin shortcut state not ready");
        return;
    };
    let next_shortcut = if settings.picker.pin_toggle_shortcut.trim().is_empty() {
        None
    } else {
        shortcut_from_label(&settings.picker.pin_toggle_shortcut)
    };

    if !settings.picker.pin_toggle_shortcut.trim().is_empty() && next_shortcut.is_none() {
        current.set_status(NativeShortcutStatus {
            label: settings.picker.pin_toggle_shortcut.clone(),
            registered: false,
            supported: false,
            error: Some("unsupported shortcut".to_string()),
        });
        eprintln!(
            "picker pin shortcut not refreshed: unsupported shortcut {}",
            settings.picker.pin_toggle_shortcut
        );
        return;
    }

    let previous_shortcut = current.get();
    let already_registered = next_shortcut
        .map(|shortcut| app.global_shortcut().is_registered(shortcut))
        .unwrap_or(false);
    if previous_shortcut == next_shortcut && already_registered {
        current.set_status(NativeShortcutStatus {
            label: settings.picker.pin_toggle_shortcut.clone(),
            registered: true,
            supported: true,
            error: None,
        });
        return;
    }

    if let Some(previous_shortcut) = previous_shortcut {
        if app.global_shortcut().is_registered(previous_shortcut) {
            if let Err(error) = app.global_shortcut().unregister(previous_shortcut) {
                eprintln!("picker pin shortcut unregister failed: {previous_shortcut:?}: {error}");
            }
        }
    }

    let Some(next_shortcut) = next_shortcut else {
        current.set(None);
        current.set_status(NativeShortcutStatus {
            label: settings.picker.pin_toggle_shortcut.clone(),
            registered: false,
            supported: true,
            error: None,
        });
        eprintln!("picker pin shortcut disabled from settings");
        return;
    };

    match app.global_shortcut().register(next_shortcut) {
        Ok(()) => {
            current.set(Some(next_shortcut));
            current.set_status(NativeShortcutStatus {
                label: settings.picker.pin_toggle_shortcut.clone(),
                registered: true,
                supported: true,
                error: None,
            });
            eprintln!(
                "picker pin shortcut registered from settings: {}",
                settings.picker.pin_toggle_shortcut
            );
        }
        Err(error) => {
            eprintln!(
                "picker pin shortcut registration failed for {}: {error}",
                settings.picker.pin_toggle_shortcut
            );
            current.set_status(NativeShortcutStatus {
                label: settings.picker.pin_toggle_shortcut.clone(),
                registered: false,
                supported: true,
                error: Some(error.to_string()),
            });
            if let Some(previous_shortcut) = previous_shortcut {
                if !app.global_shortcut().is_registered(previous_shortcut) {
                    if let Err(restore_error) = app.global_shortcut().register(previous_shortcut) {
                        eprintln!(
                            "picker pin shortcut restore failed for {previous_shortcut:?}: {restore_error}"
                        );
                    } else {
                        current.set(Some(previous_shortcut));
                    }
                }
            }
        }
    }
}

#[cfg(not(test))]
fn refresh_external_editor_shortcut_from_settings<R: tauri::Runtime>(
    app: &tauri::AppHandle<R>,
    settings: &storage::AppSettings,
) {
    let Some(current) = app.try_state::<CurrentExternalEditorShortcut>() else {
        eprintln!("external editor shortcut state not ready");
        return;
    };
    let label = settings.picker.external_editor_shortcut.trim();
    let next_shortcut = if label.is_empty() {
        None
    } else {
        shortcut_from_label(label)
    };

    if !label.is_empty() && next_shortcut.is_none() {
        current.set_status(NativeShortcutStatus {
            label: label.to_string(),
            registered: false,
            supported: false,
            error: Some("unsupported shortcut".to_string()),
        });
        eprintln!("external editor shortcut not refreshed: unsupported shortcut {label}");
        return;
    }

    let previous_shortcut = current.get();
    let already_registered = next_shortcut
        .map(|shortcut| app.global_shortcut().is_registered(shortcut))
        .unwrap_or(false);
    if previous_shortcut == next_shortcut && already_registered {
        current.set_status(NativeShortcutStatus {
            label: label.to_string(),
            registered: true,
            supported: true,
            error: None,
        });
        return;
    }

    if let Some(previous_shortcut) = previous_shortcut {
        if app.global_shortcut().is_registered(previous_shortcut) {
            if let Err(error) = app.global_shortcut().unregister(previous_shortcut) {
                eprintln!(
                    "external editor shortcut unregister failed: {previous_shortcut:?}: {error}"
                );
            }
        }
    }

    let Some(next_shortcut) = next_shortcut else {
        current.set(None);
        current.set_status(NativeShortcutStatus {
            label: String::new(),
            registered: false,
            supported: true,
            error: None,
        });
        eprintln!("external editor shortcut disabled from settings");
        return;
    };

    match app.global_shortcut().register(next_shortcut) {
        Ok(()) => {
            current.set(Some(next_shortcut));
            current.set_status(NativeShortcutStatus {
                label: label.to_string(),
                registered: true,
                supported: true,
                error: None,
            });
            eprintln!("external editor shortcut registered from settings: {label}");
        }
        Err(error) => {
            eprintln!("external editor shortcut registration failed for {label}: {error}");
            current.set_status(NativeShortcutStatus {
                label: label.to_string(),
                registered: false,
                supported: true,
                error: Some(error.to_string()),
            });
            if let Some(previous_shortcut) = previous_shortcut {
                if !app.global_shortcut().is_registered(previous_shortcut) {
                    if let Err(restore_error) = app.global_shortcut().register(previous_shortcut) {
                        eprintln!(
                            "external editor shortcut restore failed for {previous_shortcut:?}: {restore_error}"
                        );
                    } else {
                        current.set(Some(previous_shortcut));
                    }
                }
            }
        }
    }
}

#[cfg(not(test))]
fn apply_paste_next_shortcut_from_settings<R: tauri::Runtime>(
    app: &tauri::AppHandle<R>,
    settings: &storage::AppSettings,
) -> Result<(), String> {
    let current = app
        .try_state::<CurrentPasteNextShortcut>()
        .ok_or_else(|| "paste next shortcut state not ready".to_string())?;
    let label = settings.general.paste_next_shortcut.trim();
    let next_shortcut = shortcut_from_label(label).ok_or_else(|| {
        current.set_status(NativeShortcutStatus {
            label: label.to_string(),
            registered: false,
            supported: false,
            error: Some("unsupported shortcut".to_string()),
        });
        format!("unsupported paste next shortcut: {label}")
    })?;
    let previous_shortcut = current.get();
    if previous_shortcut == Some(next_shortcut)
        && app.global_shortcut().is_registered(next_shortcut)
    {
        current.set_status(NativeShortcutStatus {
            label: label.to_string(),
            registered: true,
            supported: true,
            error: None,
        });
        return Ok(());
    }
    if app.global_shortcut().is_registered(next_shortcut) {
        let error = format!("paste next shortcut is already registered: {label}");
        current.set_status(NativeShortcutStatus {
            label: label.to_string(),
            registered: false,
            supported: true,
            error: Some(error.clone()),
        });
        return Err(error);
    }

    app.global_shortcut()
        .register(next_shortcut)
        .map_err(|error| {
            let message = format!("paste next shortcut registration failed for {label}: {error}");
            current.set_status(NativeShortcutStatus {
                label: label.to_string(),
                registered: false,
                supported: true,
                error: Some(message.clone()),
            });
            message
        })?;

    if let Some(previous_shortcut) = previous_shortcut.filter(|value| *value != next_shortcut) {
        if app.global_shortcut().is_registered(previous_shortcut) {
            if let Err(error) = app.global_shortcut().unregister(previous_shortcut) {
                let _ = app.global_shortcut().unregister(next_shortcut);
                let message =
                    format!("previous paste next shortcut could not be unregistered: {error}");
                current.set_status(NativeShortcutStatus {
                    label: label.to_string(),
                    registered: false,
                    supported: true,
                    error: Some(message.clone()),
                });
                return Err(message);
            }
        }
    }

    current.set(Some(next_shortcut));
    current.set_status(NativeShortcutStatus {
        label: label.to_string(),
        registered: true,
        supported: true,
        error: None,
    });
    eprintln!("paste next shortcut registered from settings: {label}");
    Ok(())
}

#[cfg(not(test))]
fn spawn_script_action_refresh<R: tauri::Runtime>(
    app: tauri::AppHandle<R>,
    storage: storage::AppStorage,
) {
    thread::Builder::new()
        .name("copicu-script-actions-refresh".to_string())
        .spawn(move || {
            let mut last_signature = script_folder_signature(&storage).unwrap_or_default();
            loop {
                thread::sleep(SCRIPT_ACTION_REFRESH_INTERVAL);
                let signature = match script_folder_signature(&storage) {
                    Ok(signature) => signature,
                    Err(error) => {
                        eprintln!("script action refresh signature failed: {error}");
                        continue;
                    }
                };
                if signature == last_signature {
                    continue;
                }
                last_signature = signature;

                match actions::refresh_script_action_cache(&storage) {
                    Ok(_) => {
                        let app_for_main_thread = app.clone();
                        let storage_for_main_thread = storage.clone();
                        if let Err(error) = app.run_on_main_thread(move || {
                            if let Err(error) = refresh_global_shortcuts_from_storage(
                                &app_for_main_thread,
                                &storage_for_main_thread,
                            ) {
                                eprintln!("script action refresh shortcut update failed: {error}");
                            }
                        }) {
                            eprintln!("script action refresh shortcut dispatch failed: {error}");
                        }
                        eprintln!("script actions refreshed after filesystem change");
                    }
                    Err(error) => eprintln!("script action refresh failed: {error}"),
                }
            }
        })
        .expect("failed to spawn script action refresh thread");
}

#[cfg(not(test))]
fn script_folder_signature(storage: &storage::AppStorage) -> Result<String, String> {
    let settings = storage.get_settings()?;
    let folder = std::path::Path::new(&settings.scripts.folder_path);
    if !folder.exists() {
        return Ok(format!("{}|missing", folder.display()));
    }

    let mut parts = Vec::new();
    let entries = std::fs::read_dir(folder).map_err(|error| {
        format!(
            "failed to read scripts folder {}: {error}",
            folder.display()
        )
    })?;
    for entry in entries.filter_map(Result::ok) {
        let path = entry.path();
        if !is_script_refresh_file(&path) {
            continue;
        }
        let metadata = match entry.metadata() {
            Ok(metadata) => metadata,
            Err(error) => {
                parts.push(format!("{}|metadata-error:{error}", path.display()));
                continue;
            }
        };
        let modified = metadata
            .modified()
            .ok()
            .and_then(|value| value.duration_since(std::time::UNIX_EPOCH).ok())
            .map(|value| value.as_millis())
            .unwrap_or_default();
        parts.push(format!(
            "{}|{}|{}",
            path.display(),
            metadata.len(),
            modified
        ));
    }
    parts.sort();
    Ok(format!("{}|{}", folder.display(), parts.join(";")))
}

#[cfg(not(test))]
fn is_script_refresh_file(path: &std::path::Path) -> bool {
    if path
        .file_name()
        .is_some_and(|name| name.to_string_lossy().ends_with(".d.ts"))
    {
        return false;
    }

    path.extension()
        .and_then(|extension| extension.to_str())
        .is_some_and(|extension| matches!(extension, "ts" | "js" | "mjs"))
}

#[cfg(not(test))]
fn run_global_script_shortcut<R: tauri::Runtime>(
    app: tauri::AppHandle<R>,
    shortcut_action: GlobalScriptShortcutAction,
) {
    let clipboard_sequence = shared_clipboard_sequence();
    let active_item = SHARED_ACTIVE_ITEM.load(std::sync::atomic::Ordering::Acquire);
    run_global_script_shortcut_with_sequence(app, shortcut_action, clipboard_sequence, (active_item > 0).then_some(active_item));
}

#[cfg(not(test))]
fn run_global_script_shortcut_with_sequence<R: tauri::Runtime>(
    app: tauri::AppHandle<R>,
    shortcut_action: GlobalScriptShortcutAction,
    clipboard_sequence: Option<u32>,
    active_item: Option<i64>,
) {
    let storage = app.state::<storage::AppStorage>().inner().clone();
    let suppression = app
        .state::<clipboard::SelfWriteSuppression>()
        .inner()
        .clone();
    let previous_window = app.state::<window_focus::PreviousWindow>().inner().clone();
    let window = app.get_webview_window(MAIN_WINDOW_LABEL);
    let current_item_id = if shortcut_action.action_id == "builtin.sharedSendActive" {
        active_item
    } else if shortcut_action.selection == actions::SelectionRequirement::Active {
        match storage.list_recent() {
            Ok(items) => items.first().map(|item| item.id()),
            Err(error) => {
                eprintln!(
                    "global script shortcut active item lookup failed for {}: {}",
                    shortcut_action.action_id, error
                );
                None
            }
        }
    } else {
        None
    };
    let result = actions::run_action_with_clipboard_sequence(
        &app,
        window.as_ref(),
        &storage,
        &suppression,
        &previous_window,
        actions::RunActionRequest {
            action_id: shortcut_action.action_id.clone(),
            context: actions::ActionContext {
                trigger: actions::Trigger::GlobalShortcut,
                shortcut: Some(shortcut_action.shortcut_label.clone()),
                current_item_id,
                selected_item_ids: Vec::new(),
                view: None,
            },
        },
        clipboard_sequence,
    );

    eprintln!(
        "global script shortcut run: {} via {} -> {:?}: {}",
        shortcut_action.action_id, shortcut_action.shortcut_label, result.status, result.message
    );
    for toast in result.toasts {
        emit_toast_on_main_thread(app.clone(), toast.clone(), "global script shortcut");
        eprintln!(
            "global script shortcut toast from {}: {}",
            shortcut_action.action_id, toast.message
        );
    }
}

#[cfg(not(test))]
fn open_picker_for_saved_history_view<R: tauri::Runtime + 'static>(
    app: tauri::AppHandle<R>,
    view: storage::SavedHistoryView,
    identify_view: bool,
) -> Result<(), String> {
    let identity = identify_view.then(|| {
        serde_json::json!({
            "id": view.id,
            "title": view.title,
        })
    });
    open_picker_for_history_query(app, view.query, identity)
}

#[cfg(not(test))]
fn open_picker_for_history_query<R: tauri::Runtime + 'static>(
    app: tauri::AppHandle<R>,
    query: String,
    view_identity: Option<serde_json::Value>,
) -> Result<(), String> {
    if let Some(context) = app.try_state::<clipboard::CaptureTagContextState>() {
        context.clear()?;
    }
    let payload = match view_identity {
        Some(view) => serde_json::json!({ "query": query, "view": view }),
        None => serde_json::json!({ "query": query }),
    };
    let app_for_main_thread = app.clone();
    app.run_on_main_thread(move || {
        if let Err(error) = show_main_window(&app_for_main_thread, true) {
            eprintln!("history filter picker show failed: {error}");
            return;
        }
        if let Err(error) =
            app_for_main_thread.emit_to(MAIN_WINDOW_LABEL, PICKER_FILTER_EVENT, payload)
        {
            eprintln!("history filter picker emit failed: {error}");
        }
    })
    .map_err(|error| format!("history filter picker dispatch failed: {error}"))
}

#[cfg(not(test))]
fn spawn_open_saved_history_view<R: tauri::Runtime + 'static>(
    app: tauri::AppHandle<R>,
    saved_view: GlobalSavedViewShortcut,
) {
    thread::spawn(move || {
        eprintln!(
            "saved history view shortcut pressed: {} -> {}",
            saved_view.shortcut_label, saved_view.view.id
        );
        if let Err(error) = open_picker_for_saved_history_view(app, saved_view.view, true) {
            eprintln!("saved history view shortcut open failed: {error}");
        }
    });
}

#[cfg(not(test))]
fn open_picker_for_tag_slug<R: tauri::Runtime + 'static>(
    app: tauri::AppHandle<R>,
    slug: String,
) -> Result<(), String> {
    if let Some(context) = app.try_state::<clipboard::CaptureTagContextState>() {
        context.clear()?;
    }
    let query = format!("tag:{}", slug.trim().trim_start_matches('#'));
    let app_for_main_thread = app.clone();
    app.run_on_main_thread(move || {
        if let Err(error) = show_main_window(&app_for_main_thread, true) {
            eprintln!("tag picker show failed for {query}: {error}");
            return;
        }
        if let Err(error) = app_for_main_thread.emit_to(
            MAIN_WINDOW_LABEL,
            PICKER_FILTER_EVENT,
            serde_json::json!({ "query": query }),
        ) {
            eprintln!("tag picker filter emit failed: {error}");
        }
    })
    .map_err(|error| format!("tag picker dispatch failed: {error}"))
}

#[cfg(not(test))]
fn clear_compound_temporary_shortcuts<R: tauri::Runtime>(
    app: &tauri::AppHandle<R>,
    runtime: &CompoundShortcutRuntime,
) {
    for shortcut in runtime.take_temporary_next_step_shortcuts() {
        if app.global_shortcut().is_registered(shortcut) {
            if let Err(error) = app.global_shortcut().unregister(shortcut) {
                eprintln!("compound temporary shortcut unregister failed: {shortcut:?}: {error}");
            }
        }
    }
}

#[cfg(not(test))]
fn register_compound_temporary_next_steps<R: tauri::Runtime>(
    app: &tauri::AppHandle<R>,
    runtime: &CompoundShortcutRuntime,
    pending_info: &CompoundShortcutPendingInfo,
) {
    clear_compound_temporary_shortcuts(app, runtime);

    let mut registered = HashMap::new();
    let mut registered_shortcuts = Vec::new();
    for step_label in &pending_info.next_steps {
        let Ok(step) = hotkeys::HotkeyStep::parse(step_label) else {
            eprintln!("compound temporary shortcut skipped: invalid next step {step_label}");
            continue;
        };
        let Some(shortcut) = shortcut_from_label(&step.to_string()) else {
            eprintln!("compound temporary shortcut skipped: unsupported next step {step}");
            continue;
        };
        if app.global_shortcut().is_registered(shortcut) {
            eprintln!("compound temporary shortcut skipped: already registered {step}");
            continue;
        }
        match app.global_shortcut().register(shortcut) {
            Ok(()) => {
                eprintln!(
                    "compound temporary shortcut registered: {} after {}",
                    step, pending_info.prefix_label
                );
                registered.insert(shortcut, step);
                registered_shortcuts.push(shortcut);
            }
            Err(error) => eprintln!(
                "compound temporary shortcut registration failed for {} after {}: {error}",
                step, pending_info.prefix_label
            ),
        }
    }

    runtime.replace_temporary_next_steps(registered);
    let Some(generation) = runtime.current_pending_generation() else {
        return;
    };

    let app = app.clone();
    let runtime = runtime.clone();
    thread::spawn(move || {
        thread::sleep(COMPOUND_HOTKEY_STEP_TIMEOUT + Duration::from_millis(150));
        if !runtime.clear_pending_generation(generation) {
            return;
        }
        for shortcut in registered_shortcuts {
            if app.global_shortcut().is_registered(shortcut) {
                if let Err(error) = app.global_shortcut().unregister(shortcut) {
                    eprintln!(
                        "compound temporary shortcut timeout unregister failed: {shortcut:?}: {error}"
                    );
                }
            }
        }
    });
}

#[cfg(not(test))]
fn handle_compound_shortcut_outcome<R: tauri::Runtime + 'static>(
    app: &tauri::AppHandle<R>,
    outcome: CompoundShortcutOutcome,
) {
    match outcome {
        CompoundShortcutOutcome::Pending => {
            let Some(runtime) = app.try_state::<CompoundShortcutRuntime>() else {
                return;
            };
            if let Some(pending_info) = runtime.pending_info() {
                if ENABLE_COMPOUND_TEMPORARY_NEXT_STEPS {
                    register_compound_temporary_next_steps(app, &runtime, &pending_info);
                    emit_compound_pending_on_main_thread(app.clone(), pending_info);
                }
            }
        }
        CompoundShortcutOutcome::Matched(route, shortcut_label) => {
            execute_shortcut_route(app.clone(), route, shortcut_label);
        }
        CompoundShortcutOutcome::Expired => eprintln!("compound shortcut expired"),
        CompoundShortcutOutcome::NoMatch => eprintln!("compound shortcut did not match"),
        CompoundShortcutOutcome::Idle => {
            eprintln!("compound shortcut step ignored: no pending state")
        }
    }
}

#[cfg(not(test))]
fn emit_compound_pending_on_main_thread<R: tauri::Runtime + 'static>(
    app: tauri::AppHandle<R>,
    pending_info: CompoundShortcutPendingInfo,
) {
    let app_for_main_thread = app.clone();
    if let Err(error) = app.run_on_main_thread(move || {
        if let Err(error) = app_for_main_thread.emit(COMPOUND_HOTKEY_PENDING_EVENT, pending_info) {
            eprintln!("compound pending emit failed: {error}");
        }
    }) {
        eprintln!("compound pending emit dispatch failed: {error}");
    }
}

#[cfg(not(test))]
fn emit_toast_on_main_thread<R: tauri::Runtime + 'static>(
    app: tauri::AppHandle<R>,
    toast: actions::ActionToast,
    source: &'static str,
) {
    let app_for_main_thread = app.clone();
    if let Err(error) = app.run_on_main_thread(move || {
        if let Err(error) = setup_notifications_window(&app_for_main_thread) {
            eprintln!("{source} toast window setup failed: {error}");
            return;
        }
        if let Err(error) = app_for_main_thread.emit_to(
            NOTIFICATIONS_WINDOW_LABEL,
            NOTIFICATION_TOAST_EVENT,
            &toast,
        ) {
            eprintln!("{source} toast emit failed: {error}");
        }
    }) {
        eprintln!("{source} toast emit dispatch failed: {error}");
    }
}

#[cfg(not(test))]
fn emit_picker_pin_state<R: tauri::Runtime>(app: &tauri::AppHandle<R>, pinned: bool) {
    if let Err(error) = app.emit_to(MAIN_WINDOW_LABEL, PICKER_PIN_STATE_EVENT, pinned) {
        eprintln!("picker pin state emit failed: {error}");
    }
}

#[cfg(not(test))]
fn focus_settings_section<R: tauri::Runtime + 'static>(
    app: tauri::AppHandle<R>,
    section: &'static str,
) {
    thread::spawn(move || {
        thread::sleep(Duration::from_millis(150));
        let app_for_main_thread = app.clone();
        if let Err(error) = app.run_on_main_thread(move || {
            if let Err(error) = app_for_main_thread.emit_to(
                SETTINGS_WINDOW_LABEL,
                SETTINGS_FOCUS_SECTION_EVENT,
                section,
            ) {
                eprintln!("settings focus section emit failed: {error}");
            }
        }) {
            eprintln!("settings focus section dispatch failed: {error}");
        }
    });
}

#[cfg(not(test))]
fn execute_shortcut_route<R: tauri::Runtime + 'static>(
    app: tauri::AppHandle<R>,
    route: hotkeys::ShortcutRoute,
    shortcut_label: String,
) {
    match route {
        hotkeys::ShortcutRoute::PickerOpen => {
            spawn_toggle_main_window(app);
        }
        hotkeys::ShortcutRoute::SavedViewOpen { view_id } => {
            let Some(storage) = app
                .try_state::<storage::AppStorage>()
                .map(|state| state.inner().clone())
            else {
                eprintln!("saved view shortcut route storage unavailable");
                return;
            };
            thread::spawn(move || match storage.get_saved_history_view(view_id) {
                Ok(view) => {
                    if let Err(error) = open_picker_for_saved_history_view(app, view, true) {
                        eprintln!("saved view shortcut route open failed: {error}");
                    }
                }
                Err(error) => eprintln!("saved view shortcut route lookup failed: {error}"),
            });
        }
        hotkeys::ShortcutRoute::ScriptRun { action_id } => {
            thread::spawn(move || {
                run_global_script_shortcut(
                    app,
                    GlobalScriptShortcutAction {
                        action_id,
                        shortcut_label,
                        selection: actions::SelectionRequirement::None,
                    },
                )
            });
        }
        hotkeys::ShortcutRoute::Command { command_id } => {
            eprintln!("command shortcut route not implemented yet: {command_id}");
        }
        hotkeys::ShortcutRoute::WhichKeyOpen { prefix } => {
            eprintln!("whichkey shortcut route not implemented yet: {prefix:?}");
        }
    }
}

#[cfg(not(test))]
fn shortcut_from_label(label: &str) -> Option<Shortcut> {
    let mut parts = label.split('+').collect::<Vec<_>>();
    let key = parts.pop()?;
    let mut modifiers = Modifiers::empty();
    for modifier in parts {
        match modifier {
            "Ctrl" => modifiers |= Modifiers::CONTROL,
            "Alt" => modifiers |= Modifiers::ALT,
            "Shift" => modifiers |= Modifiers::SHIFT,
            "Meta" => modifiers |= Modifiers::META,
            _ => return None,
        }
    }
    Some(Shortcut::new(
        if modifiers.is_empty() {
            None
        } else {
            Some(modifiers)
        },
        code_from_shortcut_key(key)?,
    ))
}

#[cfg(not(test))]
fn code_from_shortcut_key(key: &str) -> Option<Code> {
    match key {
        "A" => Some(Code::KeyA),
        "B" => Some(Code::KeyB),
        "C" => Some(Code::KeyC),
        "D" => Some(Code::KeyD),
        "E" => Some(Code::KeyE),
        "F" => Some(Code::KeyF),
        "G" => Some(Code::KeyG),
        "H" => Some(Code::KeyH),
        "I" => Some(Code::KeyI),
        "J" => Some(Code::KeyJ),
        "K" => Some(Code::KeyK),
        "L" => Some(Code::KeyL),
        "M" => Some(Code::KeyM),
        "N" => Some(Code::KeyN),
        "O" => Some(Code::KeyO),
        "P" => Some(Code::KeyP),
        "Q" => Some(Code::KeyQ),
        "R" => Some(Code::KeyR),
        "S" => Some(Code::KeyS),
        "T" => Some(Code::KeyT),
        "U" => Some(Code::KeyU),
        "V" => Some(Code::KeyV),
        "W" => Some(Code::KeyW),
        "X" => Some(Code::KeyX),
        "Y" => Some(Code::KeyY),
        "Z" => Some(Code::KeyZ),
        "0" => Some(Code::Digit0),
        "1" => Some(Code::Digit1),
        "2" => Some(Code::Digit2),
        "3" => Some(Code::Digit3),
        "4" => Some(Code::Digit4),
        "5" => Some(Code::Digit5),
        "6" => Some(Code::Digit6),
        "7" => Some(Code::Digit7),
        "8" => Some(Code::Digit8),
        "9" => Some(Code::Digit9),
        "," => Some(Code::Comma),
        "." => Some(Code::Period),
        "/" => Some(Code::Slash),
        ";" => Some(Code::Semicolon),
        "'" => Some(Code::Quote),
        "[" => Some(Code::BracketLeft),
        "]" => Some(Code::BracketRight),
        "\\" => Some(Code::Backslash),
        "-" => Some(Code::Minus),
        "=" => Some(Code::Equal),
        "`" => Some(Code::Backquote),
        "Enter" => Some(Code::Enter),
        "Space" => Some(Code::Space),
        "Tab" => Some(Code::Tab),
        "Backspace" => Some(Code::Backspace),
        "Delete" => Some(Code::Delete),
        "End" => Some(Code::End),
        "Escape" => Some(Code::Escape),
        "Home" => Some(Code::Home),
        "Insert" => Some(Code::Insert),
        "PageDown" => Some(Code::PageDown),
        "PageUp" => Some(Code::PageUp),
        "ArrowDown" => Some(Code::ArrowDown),
        "ArrowLeft" => Some(Code::ArrowLeft),
        "ArrowRight" => Some(Code::ArrowRight),
        "ArrowUp" => Some(Code::ArrowUp),
        "F1" => Some(Code::F1),
        "F2" => Some(Code::F2),
        "F3" => Some(Code::F3),
        "F4" => Some(Code::F4),
        "F5" => Some(Code::F5),
        "F6" => Some(Code::F6),
        "F7" => Some(Code::F7),
        "F8" => Some(Code::F8),
        "F9" => Some(Code::F9),
        "F10" => Some(Code::F10),
        "F11" => Some(Code::F11),
        "F12" => Some(Code::F12),
        _ => None,
    }
}

#[cfg(not(test))]
fn log_shortcut_registration<R: tauri::Runtime, M: Manager<R>>(app: &M) {
    if app.global_shortcut().is_registered(picker_shortcut()) {
        dev_log(format_args!(
            "global shortcut registered: {PICKER_SHORTCUT_LABEL}"
        ));
    } else {
        eprintln!("global shortcut not registered: {PICKER_SHORTCUT_LABEL}");
    }
}

#[cfg(not(test))]
fn picker_shortcut() -> Shortcut {
    Shortcut::new(Some(Modifiers::CONTROL | Modifiers::SHIFT), Code::Comma)
}
