#[cfg(not(test))]
use serde::{Deserialize, Serialize};
#[cfg(not(test))]
use serde_json::json;
use std::{
    path::Path,
    process::{Child, ExitStatus},
    thread,
    time::{Duration, Instant},
};

#[cfg(all(not(test), windows))]
use std::os::windows::process::CommandExt;
#[cfg(not(test))]
use std::{
    io::{BufRead, BufReader, Read, Write},
    path::PathBuf,
    process::{Command, Stdio},
    sync::mpsc,
    time::{SystemTime, UNIX_EPOCH},
};

#[cfg(not(test))]
use tauri::{path::BaseDirectory, AppHandle, Emitter, Manager, Runtime, WebviewWindow};
#[cfg(not(test))]
use tauri_plugin_clipboard_manager::ClipboardExt;
#[cfg(not(test))]
use tauri_plugin_notification::NotificationExt;

#[path = "actions/builtin.rs"]
mod builtin;
#[path = "actions/capabilities.rs"]
mod capabilities;
#[path = "actions/discovery.rs"]
mod discovery;
#[cfg(not(test))]
#[path = "actions/host_api.rs"]
mod host_api;
#[cfg(not(test))]
#[path = "actions/input.rs"]
mod input;
#[path = "actions/logging.rs"]
mod logging;
#[path = "actions/model.rs"]
mod model;
#[path = "actions/shortcuts.rs"]
mod shortcuts;
#[path = "actions/url.rs"]
mod url;

use self::builtin::{
    CLEAR_PASTE_QUEUE_ID, JOIN_SELECTED_ID, OPEN_URL_ID, PASTE_PLAIN_ID,
    QUEUE_SELECTED_BOTTOM_TO_TOP_ID,
};
use self::capabilities::{
    unsupported_script_capabilities, validate_script_command_capabilities,
    validate_script_host_capabilities,
};
use self::discovery::discover_script_actions;
#[cfg(not(test))]
pub(crate) use self::discovery::parse_script_action;
#[cfg(not(test))]
use self::host_api::dispatch_script_host_call;
#[cfg(not(test))]
use self::input::validate_action_input;
use self::logging::now_unix_ms;
#[cfg(not(test))]
use self::logging::{input_summary_json, redact_error};
pub use self::shortcuts::normalize_shortcut_string;
const MAIN_WINDOW_LABEL: &str = "main";
const NOTIFICATIONS_WINDOW_LABEL: &str = "notifications";
const NOTIFICATION_TOAST_EVENT: &str = "copicu://toast";
const PICKER_FILTER_EVENT: &str = "copicu://picker/filter";
#[cfg(not(test))]
const PICKER_ACTIVE_ITEM_EVENT: &str = "copicu://picker/active-item";
#[cfg(not(test))]
const SCRIPT_RUNNER_TIMEOUT: Duration = Duration::from_secs(15);
const SCRIPT_RUNNER_TIMEOUT_ERROR_PREFIX: &str = "script runner timed out after";
pub(crate) const VERIFICATION_FAILURE_PREFIX: &str = "[LOCAL_VERIFICATION_FAILED]";

#[cfg(not(test))]
pub use self::model::ActionNotification;
#[allow(unused_imports)]
pub use self::model::{
    ActionContext, ActionDefinition, ActionDiagnostic, ActionEffect, ActionInput,
    ActionInputSource, ActionLogging, ActionRunResult, ActionRunStatus, ActionSource, ActionToast,
    ActionVerification, ActionViewContext, ClipKind, DiagnosticSeverity, RunActionRequest,
    ScriptActionMetadata, SelectionRequirement, ToastTone, Trigger,
};

pub fn builtin_actions() -> Vec<ActionDefinition> {
    builtin::builtin_actions()
}

pub(crate) fn shared_script_reads_clipboard(action: &ActionDefinition) -> bool {
    action
        .capabilities
        .iter()
        .any(|capability| capability == "shared:publish")
        && action
            .capabilities
            .iter()
            .any(|capability| capability == "clipboard:read")
}

pub fn list_actions(storage: &crate::storage::AppStorage) -> Result<Vec<ActionDefinition>, String> {
    let mut actions = builtin_actions();
    #[cfg(feature = "shared-clipboard")]
    {
        let configured = crate::shared_clipboard::runtime::snapshot(storage)?.configured;
        if configured {
            for (action_id, shortcut) in
                crate::shared_clipboard::runtime::configured_hotkeys(storage)?
            {
                if let Some(action) = actions.iter_mut().find(|action| action.id == action_id) {
                    action.shortcut = normalize_shortcut_string(Some(&shortcut));
                }
            }
        } else {
            actions.retain(|action| {
                !matches!(
                    action.id.as_str(),
                    builtin::SHARED_SEND_ACTIVE_ID | builtin::SHARED_SEND_CLIPBOARD_ID
                )
            });
        }
    }
    actions.extend(storage.list_cached_script_actions()?);
    Ok(actions)
}

pub fn refresh_script_action_cache(
    storage: &crate::storage::AppStorage,
) -> Result<Vec<ActionDefinition>, String> {
    let settings = storage.get_settings()?;
    let mut discovered_scripts = discover_script_actions(&settings.scripts.folder_path)?;
    annotate_global_shortcut_diagnostics(
        &mut discovered_scripts,
        &settings.general.paste_next_shortcut,
    );
    storage.replace_script_action_cache(&discovered_scripts)?;
    Ok(discovered_scripts)
}

fn annotate_global_shortcut_diagnostics(
    actions: &mut [ActionDefinition],
    paste_next_shortcut: &str,
) {
    let mut counts = std::collections::BTreeMap::<String, usize>::new();
    for action in actions.iter() {
        if action.source == ActionSource::Script
            && action.triggers.contains(&Trigger::GlobalShortcut)
        {
            if let Some(shortcut) = normalize_shortcut_string(action.shortcut.as_deref()) {
                *counts.entry(shortcut).or_default() += 1;
            }
        }
    }

    for action in actions.iter_mut() {
        if action.source != ActionSource::Script
            || !action.triggers.contains(&Trigger::GlobalShortcut)
        {
            continue;
        }

        let Some(shortcut) = normalize_shortcut_string(action.shortcut.as_deref()) else {
            action.diagnostics.push(ActionDiagnostic {
                severity: DiagnosticSeverity::Error,
                message: "globalShortcut trigger requires a valid shortcut".to_string(),
            });
            continue;
        };

        if matches!(
            shortcut.as_str(),
            "Ctrl+Shift+,"
                | "Ctrl+Shift+Space"
                | "Ctrl+Shift+C"
                | "Ctrl+Shift+ArrowUp"
                | "Ctrl+Shift+ArrowDown"
        ) || shortcut == paste_next_shortcut
        {
            action.diagnostics.push(ActionDiagnostic {
                severity: DiagnosticSeverity::Error,
                message: "global shortcut is reserved by Copicu".to_string(),
            });
        }

        if counts.get(&shortcut).copied().unwrap_or_default() > 1 {
            action.diagnostics.push(ActionDiagnostic {
                severity: DiagnosticSeverity::Error,
                message: format!("global shortcut collides with another script: {shortcut}"),
            });
        }

        if !matches!(
            action.input.selection,
            SelectionRequirement::None
                | SelectionRequirement::Optional
                | SelectionRequirement::Active
        ) {
            action.diagnostics.push(ActionDiagnostic {
                severity: DiagnosticSeverity::Error,
                message: "globalShortcut actions must accept an empty or active selection context"
                    .to_string(),
            });
        }

        let unsupported = unsupported_script_capabilities(action);
        if !unsupported.is_empty() {
            action.diagnostics.push(ActionDiagnostic {
                severity: DiagnosticSeverity::Error,
                message: format!(
                    "globalShortcut action uses unsupported capabilities: {}",
                    unsupported.join(", ")
                ),
            });
        }
    }
}

#[cfg(not(test))]
pub(crate) fn is_image_ocr_action(id: &str) -> bool {
    matches!(id, builtin::EXTRACT_IMAGE_TEXT_ID | builtin::COPY_IMAGE_TEXT_ID)
}

#[cfg(not(test))]
pub fn run_action<R: Runtime + 'static>(
    app: &AppHandle<R>,
    window: Option<&WebviewWindow<R>>,
    storage: &crate::storage::AppStorage,
    suppression: &crate::clipboard::SelfWriteSuppression,
    previous_window: &crate::window_focus::PreviousWindow,
    request: RunActionRequest,
) -> ActionRunResult {
    let sequence = if request.action_id == builtin::SHARED_SEND_CLIPBOARD_ID
        || (request.context.trigger == Trigger::GlobalShortcut
            && find_script_action(storage, &request.action_id)
                .ok()
                .flatten()
                .is_some_and(|action| shared_script_reads_clipboard(&action)))
    {
        #[cfg(feature = "shared-clipboard")]
        {
            if crate::shared_clipboard::runtime::publish_channels(storage).is_ok() {
                crate::shared_clipboard_sequence()
            } else {
                None
            }
        }
        #[cfg(not(feature = "shared-clipboard"))]
        {
            None
        }
    } else {
        None
    };
    run_action_with_clipboard_sequence(
        app,
        window,
        storage,
        suppression,
        previous_window,
        request,
        sequence,
    )
}

/// Global-shortcut dispatch supplies the sequence sampled at key press, before spawning a worker.
#[cfg(not(test))]
pub fn run_action_with_clipboard_sequence<R: Runtime + 'static>(
    app: &AppHandle<R>,
    window: Option<&WebviewWindow<R>>,
    storage: &crate::storage::AppStorage,
    suppression: &crate::clipboard::SelfWriteSuppression,
    previous_window: &crate::window_focus::PreviousWindow,
    request: RunActionRequest,
    clipboard_sequence: Option<u32>,
) -> ActionRunResult {
    let started_at = now_unix_ms();
    crate::diag_log(
        "script.action.start",
        format!(
            "action_id={} trigger={}",
            request.action_id,
            request.context.trigger.as_log_value()
        ),
    );
    let input_summary_json = input_summary_json(storage, &request.context);
    let result = match request.action_id.as_str() {
        PASTE_PLAIN_ID => {
            builtin::paste_plain(app, window, storage, suppression, previous_window, &request).map(
                |message| ScriptOrBuiltinRun {
                    message,
                    toasts: Vec::new(),
                    effects: Vec::new(),
                    verification: None,
                },
            )
        }
        JOIN_SELECTED_ID => {
            builtin::join_selected(app, storage, suppression, &request).map(|message| {
                ScriptOrBuiltinRun {
                    message,
                    toasts: Vec::new(),
                    effects: Vec::new(),
                    verification: None,
                }
            })
        }
        OPEN_URL_ID => {
            url::open_selected_url(storage, &request).map(|message| ScriptOrBuiltinRun {
                message,
                toasts: Vec::new(),
                effects: Vec::new(),
                verification: None,
            })
        }
        QUEUE_SELECTED_BOTTOM_TO_TOP_ID => {
            builtin::queue_selected_bottom_to_top(app, window, previous_window, &request).map(
                |message| ScriptOrBuiltinRun {
                    message,
                    toasts: Vec::new(),
                    effects: Vec::new(),
                    verification: None,
                },
            )
        }
        CLEAR_PASTE_QUEUE_ID => builtin::clear_paste_queue(app).map(|message| ScriptOrBuiltinRun {
            message,
            toasts: Vec::new(),
            effects: Vec::new(),
            verification: None,
        }),
        builtin::EXTRACT_IMAGE_TEXT_ID | builtin::COPY_IMAGE_TEXT_ID => {
            builtin::run_image_ocr(app, storage, suppression, &request).map(|message| {
                ScriptOrBuiltinRun {
                    message,
                    toasts: Vec::new(),
                    effects: Vec::new(),
                    verification: None,
                }
            })
        }
        builtin::SHARED_SEND_ACTIVE_ID | builtin::SHARED_SEND_CLIPBOARD_ID => {
            shared_publish_builtin(storage, &request, clipboard_sequence).map(|message| {
                ScriptOrBuiltinRun {
                    message,
                    toasts: Vec::new(),
                    effects: Vec::new(),
                    verification: None,
                }
            })
        }
        _ => run_script_action(
            app,
            window,
            storage,
            suppression,
            previous_window,
            &request,
            clipboard_sequence,
        ),
    };
    let finished_at = now_unix_ms();

    let (status, message, toasts, effects, verification, error_class, error_message) = match result
    {
        Ok(run) => (
            ActionRunStatus::Completed,
            run.message,
            run.toasts,
            run.effects,
            run.verification,
            None,
            None,
        ),
        Err(error) => (
            ActionRunStatus::Failed,
            error.clone(),
            Vec::new(),
            Vec::new(),
            None,
            Some("ActionError".to_string()),
            Some(redact_error(&error)),
        ),
    };

    if let Err(error) = storage.insert_action_run(crate::storage::NewActionRun {
        action_id: request.action_id.clone(),
        trigger: request.context.trigger.as_log_value().to_string(),
        status: match status {
            ActionRunStatus::Completed => "completed".to_string(),
            ActionRunStatus::Failed => "failed".to_string(),
        },
        started_at_unix_ms: started_at,
        finished_at_unix_ms: finished_at,
        duration_ms: finished_at.saturating_sub(started_at),
        input_summary_json,
        error_class,
        error_message,
    }) {
        eprintln!("action run logging failed: {error}");
    }

    crate::diag_log(
        "script.action.done",
        format!(
            "action_id={} status={} duration_ms={}",
            request.action_id,
            match status {
                ActionRunStatus::Completed => "completed",
                ActionRunStatus::Failed => "failed",
            },
            finished_at.saturating_sub(started_at)
        ),
    );

    ActionRunResult {
        action_id: request.action_id,
        status,
        message,
        toasts,
        effects,
        verification,
    }
}

#[cfg(not(test))]
fn shared_publish_builtin(
    storage: &crate::storage::AppStorage,
    request: &RunActionRequest,
    clipboard_sequence: Option<u32>,
) -> Result<String, String> {
    #[cfg(feature = "shared-clipboard")]
    {
        // Resolve authorization before reading any clipboard content.
        let channel_id = crate::shared_clipboard::runtime::default_publish_channel(storage)?;
        let (content, source) = if request.action_id == builtin::SHARED_SEND_ACTIVE_ID {
            let item_id = request
                .context
                .current_item_id
                .ok_or_else(|| "an active Copicu clip is required".to_string())?;
            (crate::clipboard_content::ClipboardContent::from_item(storage, item_id)?, "builtinActive")
        } else {
            let sequence = clipboard_sequence
                .ok_or_else(|| "clipboard invocation sequence is unavailable".to_string())?;
            (crate::shared_native::snapshot_content(sequence)?, "builtinClipboard")
        };
        crate::shared_clipboard::runtime::publish_content(storage, &channel_id, &content, source)?;
        Ok(format!("Queued {} for shared channel", content.kind()))
    }
    #[cfg(not(feature = "shared-clipboard"))]
    {
        let _ = (storage, request, clipboard_sequence);
        Err("shared clipboard is unavailable in this build".to_string())
    }
}

#[cfg(not(test))]
fn script_shared_channels(
    storage: &crate::storage::AppStorage,
    action: &ActionDefinition,
) -> Result<serde_json::Value, String> {
    #[cfg(feature = "shared-clipboard")]
    {
        let channels = crate::shared_clipboard::runtime::publish_channels(storage)?;
        let channels = channels
            .as_array()
            .ok_or_else(|| "invalid host channel list".to_string())?;
        Ok(json!(channels
            .iter()
            .filter(|channel| channel["id"].as_str().is_some_and(|id| {
                capabilities::validate_shared_channel_capability(action, id).is_ok()
            }))
            .cloned()
            .collect::<Vec<_>>()))
    }
    #[cfg(not(feature = "shared-clipboard"))]
    {
        let _ = (storage, action);
        Err("shared clipboard is unavailable in this build".to_string())
    }
}

#[cfg(not(test))]
fn script_shared_publish(
    storage: &crate::storage::AppStorage,
    action: &ActionDefinition,
    payload: serde_json::Value,
) -> Result<serde_json::Value, String> {
    #[derive(Deserialize)]
    #[serde(rename_all = "camelCase", deny_unknown_fields)]
    struct Publish {
        channel_id: String,
        text: String,
    }
    let payload: Publish = serde_json::from_value(payload)
        .map_err(|_| "invalid sharedClipboard.publish payload".to_string())?;
    capabilities::validate_shared_channel_capability(action, &payload.channel_id)?;
    #[cfg(feature = "shared-clipboard")]
    {
        crate::shared_clipboard::runtime::publish_text(
            storage,
            &payload.channel_id,
            &payload.text,
            &format!("script:{}", action.id),
        )
    }
    #[cfg(not(feature = "shared-clipboard"))]
    {
        let _ = (storage, payload.text);
        Err("shared clipboard is unavailable in this build".to_string())
    }
}

#[cfg(not(test))]
pub(crate) fn validate_shared_publish_destination(storage: &crate::storage::AppStorage, action_id: &str, channel_id: &str) -> Result<(), String> {
    let action = find_script_action(storage,action_id)?.ok_or("Choose an available script Action")?;
    capabilities::validate_script_host_capabilities(&action,"sharedClipboard.publish")?;
    capabilities::validate_shared_channel_capability(&action,channel_id)
}

#[cfg(not(test))]
fn script_shared_target(storage: &crate::storage::AppStorage, action: &ActionDefinition) -> Result<serde_json::Value, String> {
    #[cfg(feature="shared-clipboard")]
    {
        let target = crate::shared_clipboard::runtime::action_target(storage,&action.id)?;
        if let Some(ref id) = target { capabilities::validate_shared_channel_capability(action,id)?; }
        Ok(json!(target))
    }
    #[cfg(not(feature="shared-clipboard"))]
    { let _ = (storage,action); Err("sharing is unavailable".into()) }
}

#[cfg(not(test))]
fn script_shared_state(storage: &crate::storage::AppStorage, action: &ActionDefinition) -> Result<serde_json::Value, String> {
    #[cfg(feature="shared-clipboard")]
    {
        let snapshot = crate::shared_clipboard::runtime::snapshot(storage)?;
        let permitted = |id:&str| capabilities::validate_shared_channel_capability(action,id).is_ok() || action.capabilities.iter().any(|c| c == &format!("shared:receive:{id}"));
        Ok(json!({"sendPaused":snapshot.send_paused,"receivePaused":snapshot.receive_paused,
            "resources":snapshot.channels.iter().filter(|c| permitted(&c.id)).map(|c| json!({"id":c.id,"name":c.name,"canPublish":c.can_publish,"sendPaused":snapshot.send_paused || c.send_paused,"receivePaused":snapshot.receive_paused || c.receive_paused})).collect::<Vec<_>>(),
            "publications":snapshot.outbox.iter().filter(|p| p["channelId"].as_str().is_some_and(permitted)).collect::<Vec<_>>() }))
    }
    #[cfg(not(feature="shared-clipboard"))]
    { let _ = (storage,action); Err("sharing is unavailable".into()) }
}

#[cfg(not(test))]
fn script_shared_history(storage: &crate::storage::AppStorage, action: &ActionDefinition, payload: serde_json::Value) -> Result<serde_json::Value,String> {
    #[derive(Deserialize)]
    #[serde(rename_all="camelCase",deny_unknown_fields)]
    struct Query { channel_id:String, cursor:Option<String> }
    let input:Query=serde_json::from_value(payload).map_err(|_| "Invalid shared history query")?;
    if !action.capabilities.contains(&format!("shared:history:{}",input.channel_id)) {return Err("Shared history requires an explicit channel content scope".into());}
    #[cfg(feature="shared-clipboard")]
    { crate::shared_clipboard::runtime::history_page(storage,&input.channel_id,input.cursor.as_deref()) }
    #[cfg(not(feature="shared-clipboard"))]
    { let _=(storage,input); Err("Sharing is unavailable".into()) }
}

#[cfg(not(test))]
struct ScriptOrBuiltinRun {
    message: String,
    toasts: Vec<ActionToast>,
    effects: Vec<ActionEffect>,
    verification: Option<ActionVerification>,
}

#[cfg(not(test))]
fn run_script_action<R: Runtime + 'static>(
    app: &AppHandle<R>,
    window: Option<&WebviewWindow<R>>,
    storage: &crate::storage::AppStorage,
    suppression: &crate::clipboard::SelfWriteSuppression,
    previous_window: &crate::window_focus::PreviousWindow,
    request: &RunActionRequest,
    clipboard_sequence: Option<u32>,
) -> Result<ScriptOrBuiltinRun, String> {
    let action = find_script_action(storage, &request.action_id)?
        .ok_or_else(|| format!("unknown action: {}", request.action_id))?;
    if action
        .diagnostics
        .iter()
        .any(|diagnostic| diagnostic.severity == DiagnosticSeverity::Error)
    {
        return Err("script action has diagnostics errors".to_string());
    }
    if !matches!(
        request.context.trigger,
        Trigger::DevRun
            | Trigger::CommandPalette
            | Trigger::ItemMenu
            | Trigger::LocalShortcut
            | Trigger::GlobalShortcut
            | Trigger::ClipboardChange
    ) {
        return Err(
            "script actions can only run from manual, shortcut, or clipboardChange triggers in this slice"
                .to_string(),
        );
    }
    if !action.triggers.contains(&request.context.trigger) {
        return Err(format!(
            "script action does not declare trigger {}",
            request.context.trigger.as_log_value()
        ));
    }
    validate_action_input(storage, &action, &request.context)?;

    let script = action
        .script
        .as_ref()
        .ok_or_else(|| "script action is missing source metadata".to_string())?;
    let action_file = PathBuf::from(&script.path);
    if !action_file.exists() {
        return Err(format!("script file not found: {}", action_file.display()));
    }

    run_script_action_definition_with_reception(
        app,
        window,
        storage,
        suppression,
        previous_window,
        action,
        action_file,
        request.context.clone(),
        None,
        clipboard_sequence,
    )
}

#[cfg(not(test))]
pub fn run_temporary_script_action<R: Runtime + 'static>(
    app: &AppHandle<R>,
    window: Option<&WebviewWindow<R>>,
    storage: &crate::storage::AppStorage,
    suppression: &crate::clipboard::SelfWriteSuppression,
    previous_window: &crate::window_focus::PreviousWindow,
    action: ActionDefinition,
    script_source: &str,
    context: ActionContext,
) -> ActionRunResult {
    let started_at = now_unix_ms();
    let input_summary_json = input_summary_json(storage, &context);
    let temp_path = std::env::temp_dir().join(format!(
        "copicu-ai-script-{}-{}.ts",
        started_at,
        std::process::id()
    ));
    let run_result = (|| {
        std::fs::write(&temp_path, script_source)
            .map_err(|error| format!("failed to write temporary AI script: {error}"))?;
        run_script_action_definition(
            app,
            window,
            storage,
            suppression,
            previous_window,
            action.clone(),
            temp_path.clone(),
            context.clone(),
        )
    })();
    let _ = std::fs::remove_file(&temp_path);
    let finished_at = now_unix_ms();

    let (status, message, toasts, effects, verification, error_class, error_message) =
        match run_result {
            Ok(run) => (
                ActionRunStatus::Completed,
                run.message,
                run.toasts,
                run.effects,
                run.verification,
                None,
                None,
            ),
            Err(error) => (
                ActionRunStatus::Failed,
                error.clone(),
                Vec::new(),
                Vec::new(),
                None,
                Some("AiScriptError".to_string()),
                Some(redact_error(&error)),
            ),
        };

    if let Err(error) = storage.insert_action_run(crate::storage::NewActionRun {
        action_id: action.id.clone(),
        trigger: context.trigger.as_log_value().to_string(),
        status: match status {
            ActionRunStatus::Completed => "completed".to_string(),
            ActionRunStatus::Failed => "failed".to_string(),
        },
        started_at_unix_ms: started_at,
        finished_at_unix_ms: finished_at,
        duration_ms: finished_at.saturating_sub(started_at),
        input_summary_json,
        error_class,
        error_message,
    }) {
        eprintln!("AI script action run logging failed: {error}");
    }

    ActionRunResult {
        action_id: action.id,
        status,
        message,
        toasts,
        effects,
        verification,
    }
}

#[cfg(not(test))]
fn run_script_action_definition<R: Runtime + 'static>(
    app: &AppHandle<R>,
    window: Option<&WebviewWindow<R>>,
    storage: &crate::storage::AppStorage,
    suppression: &crate::clipboard::SelfWriteSuppression,
    previous_window: &crate::window_focus::PreviousWindow,
    action: ActionDefinition,
    action_file: PathBuf,
    context: ActionContext,
) -> Result<ScriptOrBuiltinRun, String> {
    run_script_action_definition_with_reception(
        app,
        window,
        storage,
        suppression,
        previous_window,
        action,
        action_file,
        context,
        None,
        None,
    )
}

#[cfg(not(test))]
fn run_script_action_definition_with_reception<R: Runtime + 'static>(
    app: &AppHandle<R>,
    window: Option<&WebviewWindow<R>>,
    storage: &crate::storage::AppStorage,
    suppression: &crate::clipboard::SelfWriteSuppression,
    previous_window: &crate::window_focus::PreviousWindow,
    action: ActionDefinition,
    action_file: PathBuf,
    context: ActionContext,
    shared_reception: Option<SharedReceptionContext>,
    clipboard_sequence: Option<u32>,
) -> Result<ScriptOrBuiltinRun, String> {
    let paste_target = previous_window.snapshot_target();
    if !unsupported_script_capabilities(&action).is_empty() {
        return Err(format!(
            "script action uses unsupported capabilities: {}",
            unsupported_script_capabilities(&action).join(", ")
        ));
    }
    validate_action_input(storage, &action, &context)?;

    let settings = storage.get_settings()?;
    let logs_folder = Path::new(&settings.scripts.folder_path).join(".logs");
    let selection_items =
        script_selection_items(storage, &context.selected_item_ids, context.current_item_id)?;
    let runner_request = ScriptRunnerRequest {
        action_file: action_file.to_string_lossy().into_owned(),
        logs_folder: logs_folder.to_string_lossy().into_owned(),
        action,
        context,
        selection_items,
        shared_reception,
        clipboard_sequence,
    };
    let runner_result =
        run_node_script_runner(app, window, storage, previous_window, &runner_request)?;
    let mut toasts = Vec::new();
    let mut effects = Vec::new();

    if let Some(reception) = &runner_request.shared_reception {
        validate_reception_invocation(storage, &runner_request.action, reception)?;
        // Deferred outputs have not been admitted yet. A failed script can have
        // earlier host effects, but its buffered native outputs remain untouched.
        if runner_result.status == "failed" {
            return Err(runner_result.message);
        }
        validate_reception_output_plan(
            runner_request
                .action
                .capabilities
                .iter()
                .any(|capability| capability == "clipboard:write"),
            runner_result
                .raw_operations
                .iter()
                .map(|operation| match operation {
                    ScriptOperation::ClipboardWriteText { .. } => {
                        ReceptionOutputKind::ClipboardText
                    }
                    ScriptOperation::UiToast { .. }
                    | ScriptOperation::UiNotify { .. }
                    | ScriptOperation::UiMarkdownOutput { .. } => ReceptionOutputKind::Ui,
                    _ => ReceptionOutputKind::Unsupported,
                }),
        )?;
    }

    for operation in runner_result.raw_operations {
        match operation {
            ScriptOperation::ClipboardWriteText { text } => {
                if let Some(reception) = &runner_request.shared_reception {
                    #[cfg(feature = "shared-clipboard")]
                    {
                        crate::shared_host::write_reception_action_clipboard(
                            storage,
                            &runner_request.action.id,
                            reception,
                            &text,
                        )?;
                        continue;
                    }
                    #[cfg(not(feature = "shared-clipboard"))]
                    {
                        let _ = reception;
                        return Err("shared clipboard is unavailable in this build".to_string());
                    }
                }
                let hash = crate::storage::hash_text(&text);
                suppression.suppress_hash(hash.clone());
                app.clipboard().write_text(text).map_err(|error| {
                    suppression.clear_if_hash(&hash);
                    format!("script failed to write clipboard text: {error}")
                })?;
            }
            ScriptOperation::ClipboardWriteItem { item_id } => {
                crate::host::write_item(
                    app,
                    storage,
                    suppression,
                    parse_script_item_id(&item_id)?,
                )?;
            }
            ScriptOperation::UiToast { toast } => toasts.push(toast),
            ScriptOperation::UiNotify { notification } => {
                send_script_notification_on_main_thread(app, notification)?;
            }
            ScriptOperation::UiMarkdownOutput { output } => {
                open_ai_output_window_on_main_thread(app, output)?;
            }
            ScriptOperation::PickerOpen { options } => {
                let window =
                    window.ok_or_else(|| "picker window is required to open picker".to_string())?;
                open_picker_window_on_main_thread(window.clone(), previous_window, options)?;
            }
            ScriptOperation::PickerFilter { query } => {
                effects.push(ActionEffect::PickerFilter { query });
            }
            ScriptOperation::PickerActivate { item_id, options } => {
                let item_id = parse_script_item_id(&item_id)?;
                crate::host::activate_item(
                    app,
                    window,
                    storage,
                    suppression,
                    previous_window,
                    crate::host::ActivateItemRequest {
                        item_id,
                        copy: options.copy,
                        mark_used: options.mark_used,
                        hide_picker: options.hide_picker,
                        focus_previous: options.focus_previous,
                        paste: options.paste,
                        paste_shortcut: options.paste_shortcut,
                    },
                )?;
                if runner_request.context.trigger == Trigger::GlobalShortcut {
                    app.emit_to(
                        MAIN_WINDOW_LABEL,
                        PICKER_ACTIVE_ITEM_EVENT,
                        json!({ "itemId": item_id }),
                    )
                    .map_err(|error| format!("picker active item emit failed: {error}"))?;
                }
            }
            ScriptOperation::PickerShow => {
                let window =
                    window.ok_or_else(|| "picker window is required to show picker".to_string())?;
                show_picker_window_on_main_thread(window.clone())?;
            }
            ScriptOperation::PickerHide => {
                let window =
                    window.ok_or_else(|| "picker window is required to hide picker".to_string())?;
                hide_picker_window_on_main_thread(window.clone())?;
            }
            ScriptOperation::WindowRememberPrevious => {
                previous_window.remember_foreground_excluding(window)?;
            }
            ScriptOperation::WindowFocusPrevious => {
                paste_target
                    .as_ref()
                    .map_err(Clone::clone)?
                    .focus_previous()?;
            }
            ScriptOperation::InputPaste { shortcut } => {
                paste_target
                    .as_ref()
                    .map_err(Clone::clone)?
                    .send_paste_shortcut(&shortcut)?;
            }
        }
    }

    if runner_result.status == "failed" {
        return Err(runner_result.message);
    }
    if let Some((name, _)) = runner_result
        .verification
        .as_ref()
        .and_then(|verification| verification.checks.iter().find(|(_, passed)| !**passed))
    {
        return Err(format!(
            "{VERIFICATION_FAILURE_PREFIX} check {name} reported false"
        ));
    }

    let message = if runner_result.log_count > 0 {
        format!(
            "{} ({} log entries)",
            runner_result.message, runner_result.log_count
        )
    } else {
        runner_result.message
    };

    Ok(ScriptOrBuiltinRun {
        message,
        toasts,
        effects,
        verification: runner_result.verification,
    })
}

#[cfg(not(test))]
fn send_script_notification<R: Runtime>(
    app: &AppHandle<R>,
    notification: ActionNotification,
) -> Result<(), String> {
    let title = notification
        .title
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .unwrap_or("Copicu");
    let body = notification.body.trim();
    if body.is_empty() {
        return Ok(());
    }

    let native_title = title.to_string();
    let native_body = body.to_string();
    app.emit_to(
        MAIN_WINDOW_LABEL,
        NOTIFICATION_TOAST_EVENT,
        ActionToast {
            title: Some(native_title.clone()),
            message: native_body.clone(),
            tone: ToastTone::Info,
            duration_ms: Some(2800),
        },
    )
    .map_err(|error| format!("failed to emit script notification toast: {error}"))?;

    let app = app.clone();
    thread::spawn(move || {
        if let Err(error) = app
            .notification()
            .builder()
            .title(&native_title)
            .body(&native_body)
            .show()
        {
            eprintln!("script native notification failed: {error}");
        }
    });

    Ok(())
}

#[cfg(not(test))]
fn send_script_notification_on_main_thread<R: Runtime + 'static>(
    app: &AppHandle<R>,
    notification: ActionNotification,
) -> Result<(), String> {
    let app = app.clone();
    app.clone()
        .run_on_main_thread(move || {
            if let Err(error) = send_script_notification(&app, notification) {
                eprintln!("script native notification failed: {error}");
            }
        })
        .map_err(|error| format!("native notification dispatch failed: {error}"))
}

#[cfg(not(test))]
fn open_ai_output_window_on_main_thread<R: Runtime + 'static>(
    app: &AppHandle<R>,
    output: crate::MarkdownOutputPayload,
) -> Result<(), String> {
    let app = app.clone();
    app.clone()
        .run_on_main_thread(move || {
            if let Err(error) = crate::open_ai_output_window(&app, output) {
                eprintln!("script markdown output failed: {error}");
            }
        })
        .map_err(|error| format!("markdown output dispatch failed: {error}"))
}

#[cfg(not(test))]
fn open_metadata_editor_window_on_main_thread<R: Runtime + 'static>(
    app: &AppHandle<R>,
    payload: crate::MetadataEditorPayload,
) -> Result<(), String> {
    let app = app.clone();
    app.clone()
        .run_on_main_thread(move || {
            if let Err(error) = crate::open_metadata_editor_window(&app, payload) {
                eprintln!("script metadata editor failed: {error}");
            }
        })
        .map_err(|error| format!("metadata editor dispatch failed: {error}"))
}

#[cfg(not(test))]
fn show_picker_window_on_main_thread<R: Runtime + 'static>(
    window: WebviewWindow<R>,
) -> Result<(), String> {
    let app = window.app_handle().clone();
    app.run_on_main_thread(move || {
        if let Err(error) = window.show() {
            eprintln!("script picker show failed: {error}");
            return;
        }
        if let Err(error) = window.set_focus() {
            eprintln!("script picker focus failed: {error}");
        }
    })
    .map_err(|error| format!("picker show dispatch failed: {error}"))
}

#[cfg(not(test))]
fn open_picker_window_on_main_thread<R: Runtime + 'static>(
    window: WebviewWindow<R>,
    previous_window: &crate::window_focus::PreviousWindow,
    options: ScriptPickerOpenOptions,
) -> Result<(), String> {
    if options.remember_previous.unwrap_or(false) {
        previous_window.remember_foreground_excluding(Some(&window))?;
    }

    let app = window.app_handle().clone();
    app.run_on_main_thread(move || {
        let started = std::time::Instant::now();
        script_diag_log(
            "script.picker.open.start",
            format!(
                "show={} focus={:?} query={}",
                options.show.unwrap_or(true),
                options.focus.unwrap_or(PickerOpenFocus::Search),
                options
                    .query
                    .as_ref()
                    .map(|query| !query.is_empty())
                    .unwrap_or(false)
            ),
        );
        if options.show.unwrap_or(true) {
            if let Err(error) = window.show() {
                eprintln!("script picker open show failed: {error}");
                return;
            }
            script_diag_log("script.picker.open.step", "show ok");
            if let Err(error) = window.unminimize() {
                eprintln!("script picker open unminimize failed: {error}");
            } else {
                script_diag_log("script.picker.open.step", "unminimize ok");
            }
        }
        if options.focus.unwrap_or(PickerOpenFocus::Search) != PickerOpenFocus::None {
            if let Err(error) = window.set_focus() {
                eprintln!("script picker open focus failed: {error}");
            } else {
                script_diag_log("script.picker.open.step", "set_focus requested");
            }
            if !window.is_focused().unwrap_or(false) {
                if let Err(error) = crate::window_focus::focus_tauri_window(&window) {
                    eprintln!("script picker open native focus failed: {error}");
                } else {
                    script_diag_log("script.picker.open.step", "native focus ok");
                }
            }
        }
        if let Some(query) = options.query {
            emit_picker_filter_deferred(window.clone(), query);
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
        script_diag_log(
            "script.picker.open.done",
            format!(
                "elapsed_ms={} visible={visible} focused={focused} position={position} size={size}",
                started.elapsed().as_millis()
            ),
        );
    })
    .map_err(|error| format!("picker open dispatch failed: {error}"))
}

#[cfg(not(test))]
fn emit_picker_filter_deferred<R: Runtime + 'static>(window: WebviewWindow<R>, query: String) {
    thread::spawn(move || {
        thread::sleep(std::time::Duration::from_millis(180));
        let app = window.app_handle().clone();
        if let Err(error) = app.run_on_main_thread(move || {
            if let Err(error) =
                window.emit(PICKER_FILTER_EVENT, serde_json::json!({ "query": query }))
            {
                eprintln!("script picker open filter emit failed: {error}");
            } else {
                script_diag_log("script.picker.open.step", "filter emitted deferred");
            }
        }) {
            eprintln!("script picker open filter dispatch failed: {error}");
        }
    });
}

#[cfg(not(test))]
fn script_diag_log(event: &str, detail: impl AsRef<str>) {
    let now = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|duration| duration.as_millis())
        .unwrap_or_default();
    eprintln!("[diag {now}] {event}: {}", detail.as_ref());
}

#[cfg(not(test))]
fn hide_picker_window_on_main_thread<R: Runtime + 'static>(
    window: WebviewWindow<R>,
) -> Result<(), String> {
    let app = window.app_handle().clone();
    app.run_on_main_thread(move || {
        if let Err(error) = crate::host::hide_picker(&window) {
            eprintln!("script picker hide failed: {error}");
        }
    })
    .map_err(|error| format!("picker hide dispatch failed: {error}"))
}

#[cfg(not(test))]
fn emit_script_toast_on_main_thread<R: Runtime + 'static>(
    app: &AppHandle<R>,
    toast: ActionToast,
    source: &'static str,
) {
    let app = app.clone();
    let app_for_main_thread = app.clone();
    if let Err(error) = app.run_on_main_thread(move || {
        if let Err(error) = crate::setup_notifications_window(&app_for_main_thread) {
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
pub fn run_clipboard_change_actions<R: Runtime>(
    app: &AppHandle<R>,
    storage: &crate::storage::AppStorage,
    suppression: &crate::clipboard::SelfWriteSuppression,
    previous_window: &crate::window_focus::PreviousWindow,
    item_id: i64,
) {
    if std::env::var("COPICU_DISABLE_CLIPBOARD_CHANGE_ACTIONS")
        .map(|value| matches!(value.as_str(), "1" | "true" | "TRUE" | "yes" | "YES"))
        .unwrap_or(false)
    {
        return;
    }

    let actions = match storage.list_cached_script_actions() {
        Ok(actions) => actions,
        Err(error) => {
            eprintln!("clipboardChange script cache read failed: {error}");
            return;
        }
    };
    let window = app.get_webview_window("main");

    for action in actions {
        if !is_clipboard_change_candidate(storage, &action, item_id) {
            continue;
        }

        let result = run_action(
            app,
            window.as_ref(),
            storage,
            suppression,
            previous_window,
            RunActionRequest {
                action_id: action.id.clone(),
                context: ActionContext {
                    trigger: Trigger::ClipboardChange,
                    shortcut: None,
                    current_item_id: Some(item_id),
                    selected_item_ids: Vec::new(),
                    view: None,
                },
            },
        );

        eprintln!(
            "clipboardChange script run: {} -> {:?}: {}",
            action.id, result.status, result.message
        );
        for toast in result.toasts {
            emit_script_toast_on_main_thread(app, toast.clone(), "clipboardChange script");
            eprintln!(
                "clipboardChange script toast from {}: {}",
                action.id, toast.message
            );
        }
    }
}

#[cfg(not(test))]
fn is_clipboard_change_candidate(
    storage: &crate::storage::AppStorage,
    action: &ActionDefinition,
    item_id: i64,
) -> bool {
    if action.source != ActionSource::Script
        || !action.triggers.contains(&Trigger::ClipboardChange)
        || action
            .diagnostics
            .iter()
            .any(|diagnostic| diagnostic.severity == DiagnosticSeverity::Error)
        || action.input.source != ActionInputSource::Clipboard
        || !matches!(
            action.input.selection,
            SelectionRequirement::None | SelectionRequirement::Optional
        )
    {
        return false;
    }

    if !unsupported_script_capabilities(action).is_empty() {
        return false;
    }

    let context = ActionContext {
        trigger: Trigger::ClipboardChange,
        shortcut: None,
        current_item_id: Some(item_id),
        selected_item_ids: Vec::new(),
        view: None,
    };

    validate_action_input(storage, action, &context).is_ok()
}

#[cfg(not(test))]
fn find_script_action(
    storage: &crate::storage::AppStorage,
    action_id: &str,
) -> Result<Option<ActionDefinition>, String> {
    let actions = storage.list_cached_script_actions()?;
    Ok(actions.into_iter().find(|action| action.id == action_id))
}

#[cfg(not(test))]
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct ScriptRunnerRequest {
    action_file: String,
    logs_folder: String,
    action: ActionDefinition,
    context: ActionContext,
    selection_items: Vec<ScriptSelectionItem>,
    #[serde(skip_serializing_if = "Option::is_none")]
    shared_reception: Option<SharedReceptionContext>,
    #[serde(skip)]
    clipboard_sequence: Option<u32>,
}

#[cfg(not(test))]
#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SharedReceptionContext {
    pub channel_id: String,
    pub publication_id: String,
    pub origin_device_id: String,
    pub generation: u64,
    #[serde(skip)]
    pub text: String,
    #[serde(skip)]
    pub subscription_id: String,
    #[serde(skip)]
    pub expected_sequence: Option<u32>,
    #[serde(skip)]
    pub lease_expires_at_unix_ms: u64,
    #[serde(skip)]
    pub lease_started: Instant,
    #[serde(skip)]
    pub lease_duration_ms: u64,
}

#[cfg(not(test))]
pub fn validate_shared_reception_binding(
    storage: &crate::storage::AppStorage,
    action_id: &str,
    channel_id: &str,
) -> Result<(), String> {
    let action = find_script_action(storage, action_id)?
        .ok_or_else(|| "reception action is unavailable".to_string())?;
    validate_reception_definition(&action, channel_id)
}

#[cfg(not(test))]
pub fn shared_reception_action_writes_clipboard(
    storage: &crate::storage::AppStorage,
    action_id: &str,
) -> Result<bool, String> {
    let action = find_script_action(storage, action_id)?
        .ok_or_else(|| "reception action is unavailable".to_string())?;
    Ok(action
        .capabilities
        .iter()
        .any(|capability| capability == "clipboard:write"))
}

#[derive(Clone, Copy)]
enum ReceptionOutputKind {
    ClipboardText,
    Ui,
    Unsupported,
}

fn reception_is_live(
    wall_time_ms: Option<u128>,
    expires_at_ms: u64,
    elapsed_ms: u128,
    duration_ms: u64,
) -> bool {
    wall_time_ms.is_some_and(|now| now < u128::from(expires_at_ms))
        && elapsed_ms < u128::from(duration_ms)
}

fn validate_reception_output_plan(
    has_clipboard_capability: bool,
    operations: impl Iterator<Item = ReceptionOutputKind>,
) -> Result<(), String> {
    let mut writes = 0;
    for operation in operations {
        match operation {
            ReceptionOutputKind::ClipboardText => {
                if !has_clipboard_capability { return Err("reception clipboard output requires clipboard:write capability".to_string()); }
                writes += 1;
                if writes > 1 { return Err("a reception Action can admit only one Windows clipboard output".to_string()); }
            },
            ReceptionOutputKind::Ui => {},
            ReceptionOutputKind::Unsupported => return Err("reception actions cannot execute history item copies, picker, paste or window operations".to_string()),
        }
    }
    Ok(())
}

fn validate_reception_definition(
    action: &ActionDefinition,
    channel_id: &str,
) -> Result<(), String> {
    if !action.triggers.contains(&Trigger::SharedReception)
        || action
            .diagnostics
            .iter()
            .any(|diagnostic| diagnostic.severity == DiagnosticSeverity::Error)
        || !unsupported_script_capabilities(action).is_empty()
    {
        return Err("reception action must declare sharedReception and have no errors".to_string());
    }
    if !action
        .capabilities
        .contains(&format!("shared:receive:{channel_id}"))
    {
        return Err("reception action requires an explicit channel receive capability".to_string());
    }
    if action
        .capabilities
        .iter()
        .any(|capability| matches!(capability.as_str(), "input:paste" | "picker:activate"))
    {
        return Err("reception scripts cannot paste or activate picker items".to_string());
    }
    if action.input.source != ActionInputSource::None
        || action.input.selection != SelectionRequirement::None
    {
        return Err("reception actions must use input source none and selection none".to_string());
    }
    Ok(())
}

#[cfg(not(test))]
fn validate_reception_invocation(
    storage: &crate::storage::AppStorage,
    action: &ActionDefinition,
    reception: &SharedReceptionContext,
) -> Result<(), String> {
    validate_reception_definition(action, &reception.channel_id)?;
    if !reception_is_live(
        SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .ok()
            .map(|now| now.as_millis()),
        reception.lease_expires_at_unix_ms,
        reception.lease_started.elapsed().as_millis(),
        reception.lease_duration_ms,
    ) {
        return Err("reception Action is no longer live".to_string());
    }
    #[cfg(feature = "shared-clipboard")]
    {
        crate::shared_clipboard::runtime::validate_reception_action(
            storage,
            &reception.channel_id,
            &reception.publication_id,
            reception.generation,
            &action.id,
        )
    }
    #[cfg(not(feature = "shared-clipboard"))]
    {
        let _ = storage;
        Err("shared clipboard is unavailable in this build".to_string())
    }
}

/// The scheduler must claim the action once durably before calling and persist the result afterward.
#[cfg(not(test))]
pub fn run_shared_reception_action<R: Runtime + 'static>(
    app: &AppHandle<R>,
    storage: &crate::storage::AppStorage,
    suppression: &crate::clipboard::SelfWriteSuppression,
    previous_window: &crate::window_focus::PreviousWindow,
    action_id: &str,
    reception: SharedReceptionContext,
) -> ActionRunResult {
    let started_at = now_unix_ms();
    let result = (|| {
        let action = find_script_action(storage, action_id)?
            .ok_or_else(|| "reception action is unavailable".to_string())?;
        validate_reception_invocation(storage, &action, &reception)?;
        let script = action
            .script
            .as_ref()
            .ok_or_else(|| "reception requires a local script action".to_string())?;
        let action_file = PathBuf::from(&script.path);
        run_script_action_definition_with_reception(
            app,
            None,
            storage,
            suppression,
            previous_window,
            action,
            action_file,
            ActionContext {
                trigger: Trigger::SharedReception,
                shortcut: None,
                current_item_id: None,
                selected_item_ids: Vec::new(),
                view: None,
            },
            Some(reception),
            None,
        )
    })();
    let (status, message, toasts, effects, verification) = match result {
        Ok(run) => (
            ActionRunStatus::Completed,
            run.message,
            run.toasts,
            run.effects,
            run.verification,
        ),
        Err(error) => (ActionRunStatus::Failed, error, Vec::new(), Vec::new(), None),
    };
    let finished_at = now_unix_ms();
    let failed = status == ActionRunStatus::Failed;
    let _ = storage.insert_action_run(crate::storage::NewActionRun {
        action_id: action_id.to_string(),
        trigger: "sharedReception".to_string(),
        status: if failed { "failed" } else { "completed" }.to_string(),
        started_at_unix_ms: started_at,
        finished_at_unix_ms: finished_at,
        duration_ms: finished_at.saturating_sub(started_at),
        input_summary_json: "{}".to_string(),
        error_class: failed.then(|| "SharedReceptionActionError".to_string()),
        error_message: failed.then(|| redact_error(&message)),
    });
    ActionRunResult {
        action_id: action_id.to_string(),
        status,
        message,
        toasts,
        effects,
        verification,
    }
}

#[cfg(not(test))]
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct ScriptSelectionItem {
    id: String,
    kind: String,
    text: Option<String>,
    title: Option<String>,
    notes: Option<String>,
    tags: Vec<String>,
    mime_primary: Option<String>,
}

#[cfg(not(test))]
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct ScriptRunnerResult {
    status: String,
    message: String,
    raw_operations: Vec<ScriptOperation>,
    log_count: i64,
    verification: Option<ActionVerification>,
}

#[cfg(not(test))]
#[derive(Deserialize)]
#[serde(tag = "type")]
enum ScriptOperation {
    #[serde(rename = "clipboard.writeText")]
    ClipboardWriteText { text: String },
    #[serde(rename = "clipboard.writeItem")]
    ClipboardWriteItem {
        #[serde(rename = "itemId")]
        item_id: String,
    },
    #[serde(rename = "ui.toast")]
    UiToast { toast: ActionToast },
    #[serde(rename = "ui.notify")]
    UiNotify { notification: ActionNotification },
    #[serde(rename = "ui.markdownOutput")]
    UiMarkdownOutput {
        output: crate::MarkdownOutputPayload,
    },
    #[serde(rename = "picker.filter")]
    PickerFilter { query: String },
    #[serde(rename = "picker.open")]
    PickerOpen { options: ScriptPickerOpenOptions },
    #[serde(rename = "picker.activate")]
    PickerActivate {
        #[serde(rename = "itemId")]
        item_id: String,
        options: ScriptPickerActivateOptions,
    },
    #[serde(rename = "picker.show")]
    PickerShow,
    #[serde(rename = "picker.hide")]
    PickerHide,
    #[serde(rename = "window.rememberPrevious")]
    WindowRememberPrevious,
    #[serde(rename = "window.focusPrevious")]
    WindowFocusPrevious,
    #[serde(rename = "input.paste")]
    InputPaste {
        shortcut: crate::host::PasteShortcut,
    },
}

#[cfg(not(test))]
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct ScriptPickerActivateOptions {
    copy: bool,
    mark_used: bool,
    hide_picker: bool,
    focus_previous: bool,
    paste: bool,
    paste_shortcut: crate::host::PasteShortcut,
}

#[cfg(not(test))]
#[derive(Clone, Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct ScriptPickerOpenOptions {
    query: Option<String>,
    remember_previous: Option<bool>,
    show: Option<bool>,
    focus: Option<PickerOpenFocus>,
}

#[cfg(not(test))]
#[derive(Clone, Copy, Debug, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
enum PickerOpenFocus {
    Search,
    None,
}

#[cfg(not(test))]
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct ScriptHostCall {
    #[serde(rename = "kind")]
    _kind: String,
    id: i64,
    method: String,
    payload: serde_json::Value,
}

#[cfg(not(test))]
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct ScriptCommandsRunPayload {
    command_id: String,
    params: serde_json::Value,
}

#[cfg(not(test))]
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct ScriptProtocolResult {
    #[serde(rename = "kind")]
    _kind: String,
    result: ScriptRunnerResult,
}

#[cfg(not(test))]
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct HistorySearchPayload {
    query: String,
    limit: Option<i64>,
    content: Option<bool>,
}
#[cfg(not(test))]
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct HistoryCreatePayload {
    text: String,
    title: Option<String>,
    notes: Option<String>,
    #[serde(default)]
    tags: Vec<String>,
    mime_primary: Option<String>,
}

#[cfg(not(test))]
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct HistoryGetPayload {
    id: String,
    content: Option<bool>,
}

#[cfg(not(test))]
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct HistoryNeighborPayload {
    id: String,
    direction: HistoryNeighborDirectionPayload,
    #[serde(default)]
    wrap: bool,
    content: Option<bool>,
}

#[cfg(not(test))]
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
enum HistoryNeighborDirectionPayload {
    Older,
    Newer,
}

#[cfg(not(test))]
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct HistoryUpdatePayload {
    id: String,
    patch: ScriptHistoryPatch,
}

#[cfg(not(test))]
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct HistoryRemovePayload {
    id: String,
}

#[cfg(not(test))]
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct HistoryMovePayload {
    id: String,
    position: HistoryMovePositionPayload,
}

#[cfg(not(test))]
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct MetadataEditActivePayload {
    id: String,
}

#[cfg(not(test))]
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct EnrichmentItemPayload {
    item_id: String,
}

#[cfg(not(test))]
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct EnrichmentRunForItemPayload {
    item_id: String,
    #[serde(default)]
    options: Option<crate::enrichment::RunForItemOptions>,
}

#[cfg(not(test))]
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
enum HistoryMovePositionPayload {
    Top,
}

#[cfg(not(test))]
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct ScriptHistoryPatch {
    text: Option<Option<String>>,
    #[serde(default, deserialize_with = "deserialize_patch_field")]
    title: Option<Option<String>>,
    #[serde(default, deserialize_with = "deserialize_patch_field")]
    notes: Option<Option<String>>,
    #[serde(default, deserialize_with = "deserialize_patch_field")]
    tags: Option<Option<serde_json::Value>>,
    marked: Option<bool>,
}

#[cfg(not(test))]
fn deserialize_patch_field<'de, D, T>(deserializer: D) -> Result<Option<Option<T>>, D::Error>
where
    D: serde::Deserializer<'de>,
    T: Deserialize<'de>,
{
    Option::<T>::deserialize(deserializer).map(Some)
}

#[cfg(not(test))]
fn script_selection_items(
    storage: &crate::storage::AppStorage,
    item_ids: &[i64],
    current_item_id: Option<i64>,
) -> Result<Vec<ScriptSelectionItem>, String> {
    let mut input_item_ids = Vec::new();
    if let Some(item_id) = current_item_id {
        input_item_ids.push(item_id);
    }
    for item_id in item_ids {
        if !input_item_ids.contains(item_id) {
            input_item_ids.push(*item_id);
        }
    }

    input_item_ids
        .iter()
        .map(|item_id| {
            let item = storage.get_item(*item_id)?;
            let value = serde_json::to_value(&item)
                .map_err(|error| format!("failed to encode selected item: {error}"))?;
            Ok(ScriptSelectionItem {
                id: value["id"].as_i64().unwrap_or(*item_id).to_string(),
                kind: value["content_kind"]
                    .as_str()
                    .unwrap_or("unknown")
                    .to_string(),
                text: value["text"].as_str().map(ToString::to_string),
                title: value["title"].as_str().map(ToString::to_string),
                notes: value["notes"].as_str().map(ToString::to_string),
                tags: value["tags"]
                    .as_str()
                    .map(parse_script_tags)
                    .unwrap_or_default(),
                mime_primary: value["mime_primary"].as_str().map(ToString::to_string),
            })
        })
        .collect()
}

#[cfg(not(test))]
fn parse_script_tags(value: &str) -> Vec<String> {
    value
        .split(|character: char| character.is_whitespace() || character == ',')
        .map(str::trim)
        .filter(|part| !part.is_empty())
        .map(ToString::to_string)
        .collect()
}

#[cfg(not(test))]
fn handle_script_host_call<R: Runtime + 'static>(
    app: &AppHandle<R>,
    window: Option<&WebviewWindow<R>>,
    storage: &crate::storage::AppStorage,
    previous_window: &crate::window_focus::PreviousWindow,
    action: &ActionDefinition,
    call: &ScriptHostCall,
    reception: Option<&SharedReceptionContext>,
    clipboard_sequence: Option<u32>,
    shared_clipboard_fence_required: bool,
) -> String {
    let result = validate_script_host_capabilities(action, call.method.as_str()).and_then(|()| {
        if call.method == "clipboard.read" && shared_clipboard_fence_required {
            let sequence = clipboard_sequence.ok_or_else(|| "clipboard invocation sequence is unavailable".to_string())?;
            #[cfg(feature = "shared-clipboard")]
            { crate::shared_clipboard::runtime::publish_channels(storage)?;
                return crate::shared_snapshot_text(sequence).map(|text| json!({ "text": text })); }
            #[cfg(not(feature = "shared-clipboard"))]
            { let _ = sequence; return Err("shared clipboard is unavailable in this build".to_string()); }
        }
        if let Some(reception) = reception {
            validate_reception_invocation(storage, action, reception)?;
            if call.method == "sharedClipboard.received" { return Ok(json!({ "text": reception.text })); }
            if call.method == "sharedClipboard.publish" {
                let target = call.payload["channelId"].as_str().ok_or_else(|| "invalid forwarding target channel".to_string())?;
                capabilities::validate_shared_forward_capability(action, &reception.channel_id, target)?;
                let text = call.payload["text"].as_str().ok_or_else(|| "invalid forwarding plain text".to_string())?;
                if call.payload.as_object().is_none_or(|payload| payload.len() != 2) {
                    return Err("invalid sharedClipboard.publish payload".to_string());
                }
                #[cfg(feature = "shared-clipboard")]
                { return crate::shared_clipboard::runtime::publish_reception_text(storage, &reception.channel_id, &reception.publication_id, target, reception.generation, &action.id, text); }
                #[cfg(not(feature = "shared-clipboard"))]
                { let _ = text; return Err("shared clipboard is unavailable in this build".to_string()); }
            }
            if !matches!(call.method.as_str(), "sharedClipboard.channels" | "sharedClipboard.target" | "sharedClipboard.state" | "ui.alert" | "ui.confirm" | "ui.input") {
                return Err("reception actions cannot mutate history, publish or access unrelated host content in this build".to_string());
            }
        } else if call.method == "sharedClipboard.received" {
            return Err("sharedClipboard.received requires a reception invocation".to_string());
        }
        dispatch_script_host_call(app, window, storage, previous_window, action, call)
    });

    match result {
        Ok(result) => json!({
            "kind": "hostResponse",
            "id": call.id,
            "result": result
        })
        .to_string(),
        Err(error) => json!({
            "kind": "hostResponse",
            "id": call.id,
            "error": redact_error(&error)
        })
        .to_string(),
    }
}

#[cfg(not(test))]
fn script_commands_run<R: Runtime + 'static>(
    window: Option<&WebviewWindow<R>>,
    previous_window: &crate::window_focus::PreviousWindow,
    action: &ActionDefinition,
    payload: serde_json::Value,
) -> Result<serde_json::Value, String> {
    let payload: ScriptCommandsRunPayload = serde_json::from_value(payload)
        .map_err(|error| format!("invalid commands.run payload: {error}"))?;
    validate_script_command_capabilities(action, payload.command_id.as_str())?;

    match payload.command_id.as_str() {
        "picker.open" => {
            let options: ScriptPickerOpenOptions = serde_json::from_value(payload.params)
                .map_err(|error| format!("invalid picker.open command params: {error}"))?;
            let window =
                window.ok_or_else(|| "picker window is required to run picker.open".to_string())?;
            open_picker_window_on_main_thread(window.clone(), previous_window, options)?;
            Ok(json!(null))
        }
        _ => Err(format!("unsupported host command: {}", payload.command_id)),
    }
}

#[cfg(not(test))]
fn script_ui_alert<R: Runtime>(
    app: &AppHandle<R>,
    payload: serde_json::Value,
) -> Result<serde_json::Value, String> {
    let options: crate::ui_host::UiAlertOptions = serde_json::from_value(payload)
        .map_err(|error| format!("invalid ui.alert payload: {error}"))?;
    crate::ui_host::request_alert(app, options).map(|()| json!(null))
}

#[cfg(not(test))]
fn script_ui_confirm<R: Runtime>(
    app: &AppHandle<R>,
    payload: serde_json::Value,
) -> Result<serde_json::Value, String> {
    let options: crate::ui_host::UiConfirmOptions = serde_json::from_value(payload)
        .map_err(|error| format!("invalid ui.confirm payload: {error}"))?;
    crate::ui_host::request_confirm(app, options).map(|value| json!(value))
}

#[cfg(not(test))]
fn script_ui_input<R: Runtime>(
    app: &AppHandle<R>,
    payload: serde_json::Value,
) -> Result<serde_json::Value, String> {
    let options: crate::ui_host::UiInputOptions = serde_json::from_value(payload)
        .map_err(|error| format!("invalid ui.input payload: {error}"))?;
    crate::ui_host::request_input(app, options).map(|value| json!(value))
}

#[cfg(not(test))]
fn script_metadata_edit_active<R: Runtime + 'static>(
    app: &AppHandle<R>,
    storage: &crate::storage::AppStorage,
    payload: serde_json::Value,
) -> Result<serde_json::Value, String> {
    let payload: MetadataEditActivePayload = serde_json::from_value(payload)
        .map_err(|error| format!("invalid metadata.editActive payload: {error}"))?;
    let item_id = parse_script_item_id(&payload.id)?;
    let snapshot =
        storage.get_metadata_selection_snapshot(crate::storage::MetadataSelectionRequest {
            item_ids: vec![item_id],
        })?;
    open_metadata_editor_window_on_main_thread(
        app,
        crate::MetadataEditorPayload {
            snapshot,
            focus_target: crate::MetadataFocusTarget::Overview,
        },
    )?;
    Ok(json!(null))
}

#[cfg(not(test))]
fn script_clipboard_read<R: Runtime>(app: &AppHandle<R>) -> Result<serde_json::Value, String> {
    let text = app
        .clipboard()
        .read_text()
        .map_err(|error| format!("failed to read clipboard text: {error}"))?;
    Ok(json!({ "text": text }))
}

#[cfg(not(test))]
fn script_ai_respond_markdown(
    storage: &crate::storage::AppStorage,
    method: &str,
    payload: serde_json::Value,
) -> Result<serde_json::Value, String> {
    let request = if method == "ai.summarizeMarkdown" {
        legacy_summary_payload_to_response(payload)?
    } else {
        serde_json::from_value::<crate::ai_planner::AiMarkdownResponseRequest>(payload)
            .map_err(|error| format!("invalid ai.respondMarkdown payload: {error}"))?
    };
    let settings = storage.get_settings()?;
    let markdown = crate::ai_planner::respond_markdown(&settings.ai, request)?;
    Ok(json!({ "markdown": markdown }))
}

#[cfg(not(test))]
fn legacy_summary_payload_to_response(
    payload: serde_json::Value,
) -> Result<crate::ai_planner::AiMarkdownResponseRequest, String> {
    #[derive(serde::Deserialize)]
    #[serde(rename_all = "camelCase")]
    struct LegacySummaryRequest {
        instruction: String,
        #[serde(default)]
        title: Option<String>,
        #[serde(default)]
        items: Vec<crate::ai_planner::AiMarkdownResponseItem>,
    }

    let legacy: LegacySummaryRequest = serde_json::from_value(payload)
        .map_err(|error| format!("invalid ai.summarizeMarkdown payload: {error}"))?;
    Ok(crate::ai_planner::AiMarkdownResponseRequest {
        instruction: legacy.instruction,
        context: crate::ai_planner::AiMarkdownResponseContext {
            title: legacy.title,
            source: Some("copicu.ai.summarizeMarkdown".to_string()),
            ..Default::default()
        },
        items: legacy.items,
    })
}

#[cfg(not(test))]
fn script_history_search(
    storage: &crate::storage::AppStorage,
    payload: serde_json::Value,
) -> Result<serde_json::Value, String> {
    let payload: HistorySearchPayload = serde_json::from_value(payload)
        .map_err(|error| format!("invalid history.search payload: {error}"))?;
    let page = storage.history_search(crate::storage::HistorySearchRequest {
        query: payload.query,
        display_query: None,
        cursor: None,
        limit: payload.limit,
        plan: None,
        mode: crate::storage::HistorySearchMode::Structured,
        include_content: payload.content.unwrap_or(false),
        include_counts: true,
        explain: false,
        ai_context: None,
        applied_descriptor: None,
    })?;
    let content = payload.content.unwrap_or(false);
    serde_json::to_value(
        page.items
            .iter()
            .map(|item| script_item_from_history(item, content))
            .collect::<Vec<_>>(),
    )
    .map_err(|error| format!("failed to encode history.search result: {error}"))
}
#[cfg(not(test))]
pub(crate) fn script_history_create(
    storage: &crate::storage::AppStorage,
    payload: serde_json::Value,
) -> Result<serde_json::Value, String> {
    let payload: HistoryCreatePayload = serde_json::from_value(payload)
        .map_err(|error| format!("invalid history.create payload: {error}"))?;
    let result = storage.create_text_item(crate::storage::CreateHistoryItemRequest {
        folder: None,
        text: payload.text,
        title: payload.title,
        notes: payload.notes,
        tags: payload.tags,
        mime_primary: payload.mime_primary,
    })?;
    Ok(serde_json::json!({
        "id": result.id.to_string(),
        "created": result.created,
    }))
}

#[cfg(not(test))]
fn script_history_get(
    storage: &crate::storage::AppStorage,
    payload: serde_json::Value,
) -> Result<serde_json::Value, String> {
    let payload: HistoryGetPayload = serde_json::from_value(payload)
        .map_err(|error| format!("invalid history.get payload: {error}"))?;
    let item = storage.get_item(parse_script_item_id(&payload.id)?)?;
    serde_json::to_value(script_item_from_history(
        &item,
        payload.content.unwrap_or(false),
    ))
    .map_err(|error| format!("failed to encode history.get result: {error}"))
}

#[cfg(not(test))]
fn script_history_neighbor(
    storage: &crate::storage::AppStorage,
    payload: serde_json::Value,
) -> Result<serde_json::Value, String> {
    let payload: HistoryNeighborPayload = serde_json::from_value(payload)
        .map_err(|error| format!("invalid history.neighbor payload: {error}"))?;
    let direction = match payload.direction {
        HistoryNeighborDirectionPayload::Older => crate::storage::HistoryNeighborDirection::Older,
        HistoryNeighborDirectionPayload::Newer => crate::storage::HistoryNeighborDirection::Newer,
    };
    let item =
        storage.get_neighbor_item(parse_script_item_id(&payload.id)?, direction, payload.wrap)?;
    serde_json::to_value(
        item.as_ref()
            .map(|item| script_item_from_history(item, payload.content.unwrap_or(false))),
    )
    .map_err(|error| format!("failed to encode history.neighbor result: {error}"))
}

#[cfg(not(test))]
fn script_history_remove(
    storage: &crate::storage::AppStorage,
    payload: serde_json::Value,
) -> Result<serde_json::Value, String> {
    let payload: HistoryRemovePayload = serde_json::from_value(payload)
        .map_err(|error| format!("invalid history.remove payload: {error}"))?;
    storage.delete_item(parse_script_item_id(&payload.id)?)?;
    Ok(json!(null))
}

#[cfg(not(test))]
fn script_history_promote(
    storage: &crate::storage::AppStorage,
    payload: serde_json::Value,
) -> Result<serde_json::Value, String> {
    let payload: HistoryRemovePayload = serde_json::from_value(payload)
        .map_err(|error| format!("invalid history.promote payload: {error}"))?;
    storage.move_to_position(
        parse_script_item_id(&payload.id)?,
        crate::storage::HistoryMovePosition::Top,
    )?;
    Ok(json!(null))
}

#[cfg(not(test))]
fn script_history_move(
    storage: &crate::storage::AppStorage,
    payload: serde_json::Value,
) -> Result<serde_json::Value, String> {
    let payload: HistoryMovePayload = serde_json::from_value(payload)
        .map_err(|error| format!("invalid history.move payload: {error}"))?;
    let position = match payload.position {
        HistoryMovePositionPayload::Top => crate::storage::HistoryMovePosition::Top,
    };
    storage.move_to_position(parse_script_item_id(&payload.id)?, position)?;
    Ok(json!(null))
}

#[cfg(not(test))]
pub(crate) fn script_history_update(
    storage: &crate::storage::AppStorage,
    payload: serde_json::Value,
) -> Result<serde_json::Value, String> {
    let payload: HistoryUpdatePayload = serde_json::from_value(payload)
        .map_err(|error| format!("invalid history.update payload: {error}"))?;
    storage.patch_item(
        parse_script_item_id(&payload.id)?,
        crate::storage::HistoryItemPatch {
            text: payload.patch.text.flatten(),
            title: payload.patch.title,
            notes: payload.patch.notes,
            tags: payload
                .patch
                .tags
                .map(|value| value.map(script_tags_to_string)),
            marked: payload.patch.marked,
        },
    )?;
    Ok(json!(null))
}

#[cfg(not(test))]
fn script_metadata_list_tags(
    storage: &crate::storage::AppStorage,
) -> Result<serde_json::Value, String> {
    let tags = storage.list_tags()?;
    serde_json::to_value(tags).map_err(|error| format!("failed to encode metadata tags: {error}"))
}

#[cfg(not(test))]
fn script_enrichment_get_result(
    storage: &crate::storage::AppStorage,
    payload: serde_json::Value,
) -> Result<serde_json::Value, String> {
    let payload: EnrichmentItemPayload = serde_json::from_value(payload)
        .map_err(|error| format!("invalid enrichment.getResult payload: {error}"))?;
    let result = builtin_enrichment_result_for_item(
        storage,
        parse_script_item_id(&payload.item_id)?,
        None,
        true,
    )?;
    serde_json::to_value(result)
        .map_err(|error| format!("failed to encode enrichment result: {error}"))
}

#[cfg(not(test))]
fn script_enrichment_run_for_item(
    storage: &crate::storage::AppStorage,
    payload: serde_json::Value,
) -> Result<serde_json::Value, String> {
    let payload: EnrichmentRunForItemPayload = serde_json::from_value(payload)
        .map_err(|error| format!("invalid enrichment.runForItem payload: {error}"))?;
    let result = builtin_enrichment_result_for_item(
        storage,
        parse_script_item_id(&payload.item_id)?,
        payload.options,
        true,
    )?;
    serde_json::to_value(result)
        .map_err(|error| format!("failed to encode enrichment run result: {error}"))
}

fn builtin_enrichment_result_for_item(
    storage: &crate::storage::AppStorage,
    item_id: i64,
    options: Option<crate::enrichment::RunForItemOptions>,
    allow_apply: bool,
) -> Result<crate::enrichment::BuiltinEnrichmentResult, String> {
    let settings = storage.get_settings()?.enrichment;
    let item = storage.get_item(item_id)?;
    let content_kind = item.content_kind().to_string();

    if item.content_kind() != "text" {
        return Ok(crate::enrichment::BuiltinEnrichmentResult {
            item_id,
            content_kind,
            enabled: settings.enabled,
            apply_mode: settings.apply_mode,
            auto_apply_enabled: settings.enabled
                && settings.apply_mode == crate::enrichment::EnrichmentApplyMode::AutoApply,
            manual_apply_allowed: false,
            eligible: false,
            tags: Vec::new(),
        });
    }

    let detected = crate::enrichment::detect_text_builtin_tags(item.text(), &settings);
    let applied_rule_tags = storage.list_item_rule_tag_slugs(item_id)?;
    let auto_apply_enabled = settings.enabled
        && settings.apply_mode == crate::enrichment::EnrichmentApplyMode::AutoApply;
    let manual_apply_allowed = allow_apply && !detected.is_empty();
    let should_apply = allow_apply
        && match options.as_ref().and_then(|options| options.apply) {
            Some(apply) => apply,
            None => auto_apply_enabled,
        };

    let newly_applied = if should_apply && !detected.is_empty() {
        storage.apply_builtin_enrichment(item_id, item.normalized_hash(), &detected)?
    } else {
        Vec::new()
    };

    let mut applied_tags = applied_rule_tags;
    for tag in newly_applied {
        if !applied_tags.contains(&tag) {
            applied_tags.push(tag);
        }
    }

    Ok(crate::enrichment::BuiltinEnrichmentResult {
        item_id,
        content_kind,
        enabled: settings.enabled,
        apply_mode: settings.apply_mode,
        auto_apply_enabled,
        manual_apply_allowed,
        eligible: true,
        tags: detected
            .into_iter()
            .map(|detected| crate::enrichment::BuiltinEnrichmentTagResult {
                detector: detected.detector,
                detector_label: detected.detector.label().to_string(),
                tag: detected.tag.slug().to_string(),
                confidence: detected.confidence,
                applied: applied_tags.iter().any(|tag| tag == detected.tag.slug()),
            })
            .collect(),
    })
}

#[cfg(not(test))]
fn script_item_from_history(
    item: &crate::storage::HistoryItem,
    content: bool,
) -> ScriptSelectionItem {
    let value = serde_json::to_value(item).unwrap_or_else(|_| json!({}));
    ScriptSelectionItem {
        id: value["id"].as_i64().unwrap_or_default().to_string(),
        kind: value["content_kind"]
            .as_str()
            .unwrap_or("unknown")
            .to_string(),
        text: if content {
            value["text"].as_str().map(ToString::to_string)
        } else {
            None
        },
        title: value["title"].as_str().map(ToString::to_string),
        notes: value["notes"].as_str().map(ToString::to_string),
        tags: value["tags"]
            .as_str()
            .map(parse_script_tags)
            .unwrap_or_default(),
        mime_primary: value["mime_primary"].as_str().map(ToString::to_string),
    }
}

#[cfg(not(test))]
fn script_tags_to_string(value: serde_json::Value) -> String {
    if let Some(items) = value.as_array() {
        return items
            .iter()
            .filter_map(serde_json::Value::as_str)
            .map(str::trim)
            .filter(|part| !part.is_empty())
            .collect::<Vec<_>>()
            .join(" ");
    }
    value.as_str().unwrap_or_default().to_string()
}

#[cfg(not(test))]
fn parse_script_item_id(value: &str) -> Result<i64, String> {
    value
        .parse::<i64>()
        .map_err(|_| format!("invalid item id: {value}"))
}

#[cfg(not(test))]
fn run_node_script_runner<R: Runtime>(
    app: &AppHandle<R>,
    window: Option<&WebviewWindow<R>>,
    storage: &crate::storage::AppStorage,
    previous_window: &crate::window_focus::PreviousWindow,
    request: &ScriptRunnerRequest,
) -> Result<ScriptRunnerResult, String> {
    let runner_path = find_script_runner_path(app)?;
    let project_root = runner_path
        .parent()
        .and_then(Path::parent)
        .ok_or_else(|| format!("invalid script runner path: {}", runner_path.display()))?;
    let mut command = Command::new("node");
    command
        .arg(node_entrypoint_arg(&runner_path))
        .current_dir(project_root)
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());
    #[cfg(windows)]
    command.creation_flags(0x08000000);
    let mut child = command
        .spawn()
        .map_err(|error| format!("failed to start Node script runner: {error}"))?;

    let mut stdin = child
        .stdin
        .take()
        .ok_or_else(|| "failed to open script runner stdin".to_string())?;
    let stdout = child
        .stdout
        .take()
        .ok_or_else(|| "failed to open script runner stdout".to_string())?;
    let mut stderr = child
        .stderr
        .take()
        .ok_or_else(|| "failed to open script runner stderr".to_string())?;
    let stderr_reader = thread::spawn(move || {
        let mut text = String::new();
        let _ = stderr.read_to_string(&mut text);
        text
    });
    let (stdout_tx, stdout_rx) = mpsc::channel::<Result<String, String>>();
    let stdout_reader = thread::spawn(move || {
        for line in BufReader::new(stdout).lines() {
            let message =
                line.map_err(|error| format!("failed to read script runner output: {error}"));
            let should_stop = message.is_err();
            if stdout_tx.send(message).is_err() || should_stop {
                break;
            }
        }
    });

    let payload = serde_json::to_string(request)
        .map_err(|error| format!("failed to encode script runner request: {error}"))?;
    writeln!(stdin, "{payload}")
        .map_err(|error| format!("failed to write script runner request: {error}"))?;

    let mut result: Option<ScriptRunnerResult> = None;
    let started_at = Instant::now();
    loop {
        if let Some(status) = child
            .try_wait()
            .map_err(|error| format!("failed to poll script runner: {error}"))?
        {
            if !status.success() && result.as_ref().is_none_or(|value| value.status != "failed") {
                break;
            }
        }

        let elapsed = started_at.elapsed();
        if elapsed >= SCRIPT_RUNNER_TIMEOUT {
            let error = kill_timed_out_script_runner(&mut child);
            drop(stdin);
            let _ = stdout_reader.join();
            let _ = stderr_reader.join();
            return Err(error);
        }

        let wait_for = SCRIPT_RUNNER_TIMEOUT.saturating_sub(elapsed);
        let line = match stdout_rx.recv_timeout(wait_for) {
            Ok(line) => line?,
            Err(mpsc::RecvTimeoutError::Timeout) => {
                let error = kill_timed_out_script_runner(&mut child);
                drop(stdin);
                let _ = stdout_reader.join();
                let _ = stderr_reader.join();
                return Err(error);
            }
            Err(mpsc::RecvTimeoutError::Disconnected) => break,
        };
        if line.trim().is_empty() {
            continue;
        }
        let value: serde_json::Value = serde_json::from_str(&line)
            .map_err(|error| format!("failed to decode script runner protocol: {error}"))?;
        match value.get("kind").and_then(serde_json::Value::as_str) {
            Some("hostCall") => {
                let call: ScriptHostCall = serde_json::from_value(value)
                    .map_err(|error| format!("failed to decode script host call: {error}"))?;
                let response = handle_script_host_call(
                    app,
                    window,
                    storage,
                    previous_window,
                    &request.action,
                    &call,
                    request.shared_reception.as_ref(),
                    request.clipboard_sequence,
                    request.context.trigger == Trigger::GlobalShortcut
                        && shared_script_reads_clipboard(&request.action),
                );
                writeln!(stdin, "{}", response)
                    .map_err(|error| format!("failed to write script host response: {error}"))?;
            }
            Some("result") => {
                let protocol_result: ScriptProtocolResult = serde_json::from_value(value)
                    .map_err(|error| format!("failed to decode script runner result: {error}"))?;
                result = Some(protocol_result.result);
                break;
            }
            _ => {
                return Err("script runner produced invalid protocol message".to_string());
            }
        }
    }

    drop(stdin);
    let status = wait_for_script_runner_exit(&mut child, started_at)?;
    let _ = stdout_reader.join();
    let stderr = stderr_reader.join().unwrap_or_default();
    let result = result.ok_or_else(|| {
        format!(
            "script runner produced no result{}",
            if stderr.trim().is_empty() {
                String::new()
            } else {
                format!(": {}", redact_error(stderr.trim()))
            }
        )
    })?;
    if !status.success() && result.status != "failed" {
        return Err(format!(
            "script runner failed: {}",
            redact_error(stderr.trim())
        ));
    }
    Ok(result)
}

#[cfg(not(test))]
fn wait_for_script_runner_exit(
    child: &mut Child,
    started_at: Instant,
) -> Result<ExitStatus, String> {
    wait_for_child_exit_with_timeout(child, started_at, SCRIPT_RUNNER_TIMEOUT)
}

fn wait_for_child_exit_with_timeout(
    child: &mut Child,
    started_at: Instant,
    timeout: Duration,
) -> Result<ExitStatus, String> {
    loop {
        if let Some(status) = child
            .try_wait()
            .map_err(|error| format!("failed to poll script runner: {error}"))?
        {
            return Ok(status);
        }
        let elapsed = started_at.elapsed();
        if elapsed >= timeout {
            return Err(kill_timed_out_child(child, timeout));
        }
        thread::sleep(Duration::from_millis(25).min(timeout - elapsed));
    }
}

#[cfg(not(test))]
fn kill_timed_out_script_runner(child: &mut Child) -> String {
    kill_timed_out_child(child, SCRIPT_RUNNER_TIMEOUT)
}

fn kill_timed_out_child(child: &mut Child, timeout: Duration) -> String {
    let _ = child.kill();
    let _ = child.wait();
    format!(
        "{} {}ms",
        SCRIPT_RUNNER_TIMEOUT_ERROR_PREFIX,
        timeout.as_millis()
    )
}

fn node_entrypoint_arg(path: &Path) -> String {
    let raw = path.to_string_lossy().replace('\\', "/");
    if let Some(rest) = raw.strip_prefix("//?/UNC/") {
        return format!("//{rest}");
    }
    if let Some(rest) = raw.strip_prefix("//?/") {
        return rest.to_string();
    }
    raw
}

#[cfg(not(test))]
fn find_script_runner_path<R: Runtime>(app: &AppHandle<R>) -> Result<PathBuf, String> {
    if let Ok(candidate) = app
        .path()
        .resolve("scripts/copicu-script-runner.mjs", BaseDirectory::Resource)
    {
        if candidate.is_file() {
            return Ok(candidate);
        }
    }

    let mut roots = Vec::new();
    if let Ok(current_dir) = std::env::current_dir() {
        roots.push(current_dir);
    }
    if let Ok(current_exe) = std::env::current_exe() {
        if let Some(parent) = current_exe.parent() {
            roots.push(parent.to_path_buf());
        }
    }

    for root in roots {
        for ancestor in root.ancestors() {
            let candidate = ancestor.join("scripts").join("copicu-script-runner.mjs");
            if candidate.is_file() {
                return Ok(candidate);
            }
            let sibling_candidate = ancestor
                .parent()
                .map(|parent| parent.join("scripts").join("copicu-script-runner.mjs"));
            if let Some(candidate) = sibling_candidate {
                if candidate.is_file() {
                    return Ok(candidate);
                }
            }
        }
    }

    Err("scripts/copicu-script-runner.mjs not found".to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn node_entrypoint_arg_normalizes_windows_style_paths_for_node() {
        let normalized = node_entrypoint_arg(Path::new(
            r"C:\Users\jpsal\AppData\Local\Copicu\scripts\copicu-script-runner.mjs",
        ));
        assert_eq!(
            normalized,
            "C:/Users/jpsal/AppData/Local/Copicu/scripts/copicu-script-runner.mjs"
        );
    }

    #[test]
    fn node_entrypoint_arg_strips_windows_verbatim_prefix_for_node() {
        let normalized = node_entrypoint_arg(Path::new(
            r"\\?\C:\Users\jpsal\AppData\Local\Copicu\scripts\copicu-script-runner.mjs",
        ));
        assert_eq!(
            normalized,
            "C:/Users/jpsal/AppData/Local/Copicu/scripts/copicu-script-runner.mjs"
        );
    }

    #[test]
    fn node_entrypoint_arg_strips_windows_verbatim_unc_prefix_for_node() {
        let normalized = node_entrypoint_arg(Path::new(
            r"\\?\UNC\server\share\scripts\copicu-script-runner.mjs",
        ));
        assert_eq!(
            normalized,
            "//server/share/scripts/copicu-script-runner.mjs"
        );
    }

    #[test]
    fn registry_has_stable_builtin_ids() {
        let actions = builtin_actions();
        let ids: Vec<_> = actions.iter().map(|action| action.id.as_str()).collect();

        assert_eq!(
            &ids[..5],
            vec![
                PASTE_PLAIN_ID,
                JOIN_SELECTED_ID,
                OPEN_URL_ID,
                QUEUE_SELECTED_BOTTOM_TO_TOP_ID,
                CLEAR_PASTE_QUEUE_ID,
            ]
            .as_slice()
        );
        assert!(actions.iter().all(|action| action.builtin));
    }

    #[test]
    fn action_context_accepts_frontend_camel_case_shape() {
        let context: ActionContext = serde_json::from_value(serde_json::json!({
            "trigger": "itemMenu",
            "shortcut": null,
            "currentItemId": 7,
            "selectedItemIds": [7, 8],
            "view": {
                "query": "tag:test",
                "visibleItemIds": [7, 8, 9],
                "currentIndex": 0
            }
        }))
        .expect("context should deserialize");

        assert_eq!(context.trigger, Trigger::ItemMenu);
        assert_eq!(context.selected_item_ids, vec![7, 8]);
        assert_eq!(context.view.expect("view").visible_item_ids.len(), 3);
    }

    #[test]
    fn first_url_trims_common_punctuation() {
        assert_eq!(
            url::first_url("open (https://example.test/path).").as_deref(),
            Some("https://example.test/path")
        );
    }

    #[test]
    fn script_discovery_extracts_define_action_metadata() {
        let path = write_temp_script(
            "valid-action.ts",
            r#"
            export default defineAction({
              id: "examples.valid",
              title: "Valid Example",
              description: "Reads selected text",
              shortcut: "Ctrl+Alt+J",
              triggers: ["itemMenu", "commandPalette", "localShortcut"],
              input: {
                source: "pickerSelection",
                selection: "active",
                kinds: ["text"],
                mime: ["text/plain"]
              },
              capabilities: ["history:read-content", "clipboard:write"],
              logging: { name: "valid-example.jsonl" },
              async run() {}
            });
            "#,
        );

        let action = super::discovery::discover_script_action(&path);

        assert_eq!(action.id, "examples.valid");
        assert_eq!(action.title, "Valid Example");
        assert_eq!(action.source, ActionSource::Script);
        assert!(!action.builtin);
        assert_eq!(action.shortcut.as_deref(), Some("Ctrl+Alt+J"));
        assert_eq!(
            action.triggers,
            vec![
                Trigger::ItemMenu,
                Trigger::CommandPalette,
                Trigger::LocalShortcut
            ]
        );
        assert_eq!(action.input.selection, SelectionRequirement::Active);
        assert_eq!(action.input.kinds, Some(vec![ClipKind::Text]));
        assert_eq!(
            action.logging.expect("logging").name.as_deref(),
            Some("valid-example.jsonl")
        );
        assert_eq!(action.diagnostics, Vec::new());
    }

    #[test]
    fn script_discovery_handles_regex_comments_and_division() {
        let action = super::discovery::parse_script_action(
            Path::new("local-extraction.ts"),
            r#"
            export default defineAction({
              id: "local.extract",
              async run() {
                // An unmatched quote " or closing brace } is not manifest syntax.
                /* Neither is an opening brace { or a backtick ` */
                const pattern = /(?:^|[\{\[\(,\s])api_key\s*["']?[:=]\s*["']?([^\s"'`,;}\]\)]+)/gi;
                const escapedSlash = /[\/}']+\/end/;
                const ratio = 12 / 3 / 2;
                const text = "plain / text";
                if (ratio) /["}]/.test(text);
                return /['{]/.test(text);
              },
              title: "Local extraction",
              triggers: ["clipboardChange"],
              input: { source: "none", selection: "none" },
              capabilities: ["history:search", "history:create"]
            });
            "#,
        );

        assert_eq!(action.diagnostics, Vec::new());
        assert_eq!(action.triggers, vec![Trigger::ClipboardChange]);
        assert!(validate_script_host_capabilities(&action, "history.create").is_ok());
    }

    #[test]
    fn script_discovery_reports_invalid_log_name() {
        let path = write_temp_script(
            "bad-log.ts",
            r#"
            export default defineAction({
              id: "examples.badLog",
              title: "Bad Log",
              triggers: ["devRun"],
              input: { source: "none", selection: "none" },
              capabilities: ["log:write"],
              logging: { name: "../bad.jsonl" },
              run() {}
            });
            "#,
        );

        let action = super::discovery::discover_script_action(&path);

        assert_eq!(action.id, "examples.badLog");
        assert!(action
            .diagnostics
            .iter()
            .any(|diagnostic| diagnostic.message.contains("logging.name")));
    }

    #[test]
    fn list_actions_reads_cache_and_refresh_materializes_scripts() {
        let base_dir = std::env::temp_dir().join(format!(
            "copicu-action-cache-test-{}-{}",
            std::process::id(),
            now_unix_ms()
        ));
        let app_data_dir = base_dir.join("app-data");
        let scripts_dir = base_dir.join("scripts");
        std::fs::create_dir_all(&scripts_dir).expect("scripts dir should be created");
        std::fs::write(
            scripts_dir.join("cached-action.ts"),
            r#"
            export default defineAction({
              id: "examples.cacheOnly",
              title: "Cache Only",
              triggers: ["devRun"],
              input: { source: "none", selection: "none" },
              capabilities: [],
              async run() {}
            });
            "#,
        )
        .expect("synthetic script should write");

        let storage =
            crate::storage::AppStorage::open(&app_data_dir).expect("test storage should open");
        let mut settings = storage
            .get_settings()
            .expect("settings should load for cache test");
        settings.scripts.folder_path = scripts_dir.to_string_lossy().into_owned();
        storage
            .update_settings(settings)
            .expect("script folder setting should persist");

        let cached_before_refresh = list_actions(&storage).expect("cached actions should list");
        assert!(cached_before_refresh.iter().all(|action| action.builtin));
        assert!(cached_before_refresh
            .iter()
            .any(|action| action.id == PASTE_PLAIN_ID));
        #[cfg(feature = "shared-clipboard")]
        assert!(!cached_before_refresh.iter().any(|action| matches!(
            action.id.as_str(),
            builtin::SHARED_SEND_ACTIVE_ID | builtin::SHARED_SEND_CLIPBOARD_ID
        )));
        assert!(!cached_before_refresh
            .iter()
            .any(|action| action.id == "examples.cacheOnly"));

        let refreshed =
            refresh_script_action_cache(&storage).expect("script cache should refresh explicitly");
        assert_eq!(refreshed.len(), 1);
        assert_eq!(refreshed[0].id, "examples.cacheOnly");

        let cached_after_refresh = list_actions(&storage).expect("cached actions should list");
        assert!(cached_after_refresh
            .iter()
            .any(|action| action.id == "examples.cacheOnly"));

        let _ = std::fs::remove_dir_all(base_dir);
    }

    #[test]
    fn shortcut_normalization_matches_frontend_shape() {
        assert_eq!(
            normalize_shortcut_string(Some("control + alt + j")).as_deref(),
            Some("Ctrl+Alt+J")
        );
        assert_eq!(
            normalize_shortcut_string(Some("Ctrl+Shift+Comma")).as_deref(),
            Some("Ctrl+Shift+,")
        );
        assert_eq!(normalize_shortcut_string(Some("J")), None);
        assert_eq!(normalize_shortcut_string(Some("Ctrl+Nope")), None);
    }

    #[test]
    fn global_shortcut_diagnostics_reject_reserved_and_duplicates() {
        let mut actions = vec![
            test_script_action(
                "examples.reserved",
                "Ctrl+Shift+ArrowUp",
                SelectionRequirement::None,
            ),
            test_script_action("examples.one", "Ctrl+Alt+J", SelectionRequirement::None),
            test_script_action("examples.two", "ctrl+alt+j", SelectionRequirement::None),
            test_script_action(
                "examples.selection",
                "Ctrl+Alt+K",
                SelectionRequirement::One,
            ),
            test_script_action(
                "examples.active",
                "Ctrl+Alt+A",
                SelectionRequirement::Active,
            ),
            {
                let mut action = test_script_action(
                    "examples.unsupported",
                    "Ctrl+Alt+L",
                    SelectionRequirement::None,
                );
                action.capabilities = vec!["network:fetch".to_string()];
                action
            },
        ];

        annotate_global_shortcut_diagnostics(&mut actions, "Ctrl+Alt+Shift+V");

        assert!(actions[0]
            .diagnostics
            .iter()
            .any(|diagnostic| diagnostic.message.contains("reserved")));
        assert!(actions[1]
            .diagnostics
            .iter()
            .any(|diagnostic| diagnostic.message.contains("collides")));
        assert!(actions[2]
            .diagnostics
            .iter()
            .any(|diagnostic| diagnostic.message.contains("collides")));
        assert!(actions[3]
            .diagnostics
            .iter()
            .any(|diagnostic| diagnostic.message.contains("empty or active")));
        assert!(actions[4].diagnostics.is_empty());
        assert!(actions[5]
            .diagnostics
            .iter()
            .any(|diagnostic| diagnostic.message.contains("unsupported capabilities")));
    }

    #[test]
    fn script_host_gateway_denies_history_remove_without_delete_capability() {
        let action =
            test_script_action("examples.delete", "Ctrl+Alt+D", SelectionRequirement::None);

        let error = validate_script_host_capabilities(&action, "history.remove")
            .expect_err("history.remove should require history:delete");

        assert!(error.contains("history.remove requires history:delete capability"));
    }

    #[test]
    fn script_host_gateway_denies_clipboard_read_without_read_capability() {
        let action = test_script_action(
            "examples.clipboard",
            "Ctrl+Alt+C",
            SelectionRequirement::None,
        );

        let error = validate_script_host_capabilities(&action, "clipboard.read")
            .expect_err("clipboard.read should require clipboard:read");

        assert!(error.contains("clipboard.read requires clipboard:read capability"));
    }

    #[test]
    fn script_host_gateway_allows_declared_host_capability() {
        let mut action =
            test_script_action("examples.search", "Ctrl+Alt+S", SelectionRequirement::None);
        action.capabilities = vec!["history:search".to_string()];

        validate_script_host_capabilities(&action, "history.search")
            .expect("history.search should allow history:search");
    }

    #[test]
    fn creating_history_requires_its_own_capability() {
        let mut action = test_script_action("examples.create", "", SelectionRequirement::None);
        action.capabilities = vec!["history:write-metadata".to_string()];
        assert!(validate_script_host_capabilities(&action, "history.create").is_err());
        action.capabilities.push("history:create".to_string());
        assert!(validate_script_host_capabilities(&action, "history.create").is_ok());
    }

    #[test]
    fn sharing_requires_method_and_specific_channel_grants() {
        let mut action = test_script_action("examples.share", "", SelectionRequirement::None);
        assert!(validate_script_host_capabilities(&action, "sharedClipboard.publish").is_err());
        assert!(validate_script_host_capabilities(&action, "sharedClipboard.channels").is_err());
        action.capabilities = vec!["shared:publish".to_string(), "shared:read".to_string()];
        assert!(validate_script_host_capabilities(&action, "sharedClipboard.publish").is_ok());
        assert!(validate_script_host_capabilities(&action, "sharedClipboard.channels").is_ok());
        assert!(capabilities::validate_shared_channel_capability(&action, "home").is_err());
        action.capabilities.push("shared:publish:home".to_string());
        assert!(unsupported_script_capabilities(&action).is_empty());
        assert!(capabilities::validate_shared_channel_capability(&action, "home").is_ok());
        assert!(capabilities::validate_shared_channel_capability(&action, "work").is_err());
        action.capabilities.push("shared:publish:*".to_string());
        assert!(capabilities::validate_shared_channel_capability(&action, "*").is_err());
        assert_eq!(
            unsupported_script_capabilities(&action),
            vec!["shared:publish:*".to_string()]
        );
    }

    #[test]
    fn reception_binding_requires_explicit_scope_and_allows_guarded_text_writer() {
        let mut action = test_script_action("examples.receive", "", SelectionRequirement::None);
        action.triggers = vec![Trigger::SharedReception];
        assert!(validate_reception_definition(&action, "home").is_err());
        action.capabilities = vec!["shared:receive:home".to_string()];
        assert!(validate_reception_definition(&action, "home").is_ok());
        assert!(validate_reception_definition(&action, "work").is_err());
        action.capabilities.push("clipboard:write".to_string());
        assert!(validate_reception_definition(&action, "home").is_ok());
        action.capabilities.push("input:paste".to_string());
        assert!(validate_reception_definition(&action, "home")
            .unwrap_err()
            .contains("cannot paste"));
    }

    #[test]
    fn reception_output_plan_rejects_multiple_or_undeclared_writes_before_admission() {
        use ReceptionOutputKind::*;
        assert!(validate_reception_output_plan(true, [Ui, ClipboardText, Ui].into_iter()).is_ok());
        assert!(validate_reception_output_plan(false, [Ui].into_iter()).is_ok());
        assert!(validate_reception_output_plan(false, [ClipboardText].into_iter()).is_err());
        assert!(
            validate_reception_output_plan(true, [ClipboardText, ClipboardText].into_iter())
                .is_err()
        );
        assert!(
            validate_reception_output_plan(true, [ClipboardText, Unsupported].into_iter()).is_err()
        );
    }

    #[test]
    fn reception_action_freshness_requires_wall_and_monotonic_budget() {
        assert!(reception_is_live(Some(99), 100, 9, 10));
        assert!(!reception_is_live(Some(100), 100, 9, 10));
        assert!(
            !reception_is_live(Some(1), 100, 10, 10),
            "clock rollback cannot extend the monotonic lease"
        );
        assert!(!reception_is_live(None, 100, 0, 10));
        assert!(!reception_is_live(Some(99), 100, 0, 0));
    }

    #[test]
    fn reception_forwarding_requires_route_and_target_grants_without_wildcards() {
        let mut action = test_script_action("examples.forward", "", SelectionRequirement::None);
        action.capabilities = vec![
            "shared:publish".to_string(),
            "shared:publish:work".to_string(),
        ];
        assert!(capabilities::validate_shared_forward_capability(&action, "home", "work").is_err());
        action
            .capabilities
            .push("shared:forward:home:work".to_string());
        assert!(unsupported_script_capabilities(&action).is_empty());
        assert!(capabilities::validate_shared_forward_capability(&action, "home", "work").is_ok());
        assert!(capabilities::validate_shared_forward_capability(&action, "work", "home").is_err());
        assert!(capabilities::validate_shared_forward_capability(&action, "*", "work").is_err());
        action
            .capabilities
            .push("shared:forward:work:work".to_string());
        assert!(capabilities::validate_shared_forward_capability(&action, "work", "work").is_err());
    }

    #[cfg(feature = "shared-clipboard")]
    #[test]
    fn shared_builtins_distinguish_active_clip_and_windows_clipboard() {
        let actions = builtin_actions();
        let active = actions
            .iter()
            .find(|action| action.id == builtin::SHARED_SEND_ACTIVE_ID)
            .unwrap();
        let clipboard = actions
            .iter()
            .find(|action| action.id == builtin::SHARED_SEND_CLIPBOARD_ID)
            .unwrap();
        assert_eq!(active.input.selection, SelectionRequirement::Active);
        assert_eq!(active.input.source, ActionInputSource::PickerSelection);
        assert_eq!(clipboard.input.source, ActionInputSource::Clipboard);
        assert!(active.triggers.contains(&Trigger::GlobalShortcut));
        assert!(clipboard
            .capabilities
            .contains(&"clipboard:read".to_string()));
        assert!(!active.capabilities.contains(&"clipboard:read".to_string()));
    }

    #[test]
    fn commands_run_picker_open_requires_command_specific_capability() {
        let mut action =
            test_script_action("examples.picker", "Ctrl+Alt+P", SelectionRequirement::None);
        action.capabilities = vec!["commands:run".to_string()];

        let error = validate_script_command_capabilities(&action, "picker.open")
            .expect_err("picker.open should require picker:open");

        assert!(error.contains("picker.open command requires picker:open capability"));
    }

    #[test]
    fn commands_run_picker_open_allows_declared_capabilities() {
        let mut action =
            test_script_action("examples.picker", "Ctrl+Alt+P", SelectionRequirement::None);
        action.capabilities = vec!["commands:run".to_string(), "picker:open".to_string()];

        validate_script_command_capabilities(&action, "picker.open")
            .expect("picker.open should allow commands:run plus picker:open");
    }

    #[test]
    fn script_runner_wait_timeout_kills_synthetic_child() {
        let mut child = std::process::Command::new("powershell")
            .args(["-NoProfile", "-Command", "Start-Sleep -Seconds 5"])
            .stdin(std::process::Stdio::null())
            .stdout(std::process::Stdio::null())
            .stderr(std::process::Stdio::null())
            .spawn()
            .expect("synthetic child should start");

        let error =
            wait_for_child_exit_with_timeout(&mut child, Instant::now(), Duration::from_millis(50))
                .expect_err("synthetic child should time out");

        assert!(error.contains(SCRIPT_RUNNER_TIMEOUT_ERROR_PREFIX));
        assert!(child
            .try_wait()
            .expect("child status should be readable")
            .is_some());
    }

    #[test]
    fn enrichment_run_for_item_does_not_auto_apply_when_disabled() {
        let storage = open_test_storage("enrichment-disabled-auto-apply");
        let item_id = storage
            .insert_text(r"C:\dev\chat\copyq-tauri", "hash-enrichment-disabled")
            .expect("text item should insert");
        let mut settings = storage.get_settings().expect("settings should load");
        settings.enrichment.enabled = false;
        settings.enrichment.apply_mode = crate::enrichment::EnrichmentApplyMode::AutoApply;
        storage
            .update_settings(settings)
            .expect("settings should persist");

        let result = builtin_enrichment_result_for_item(&storage, item_id, None, true)
            .expect("result should load");

        assert!(!result.enabled);
        assert!(!result.auto_apply_enabled);
        assert!(result.manual_apply_allowed);
        assert!(result
            .tags
            .iter()
            .any(|tag| tag.tag == "path" && !tag.applied));
        assert!(storage
            .list_item_rule_tag_slugs(item_id)
            .expect("rule tags should load")
            .is_empty());
    }

    #[test]
    fn enrichment_run_for_item_can_apply_explicitly_in_suggest_only_mode() {
        let storage = open_test_storage("enrichment-suggest-only-manual-apply");
        let item_id = storage
            .insert_text("/usr/local/bin/copicu", "hash-enrichment-suggest-only")
            .expect("text item should insert");
        let mut settings = storage.get_settings().expect("settings should load");
        settings.enrichment.enabled = true;
        settings.enrichment.apply_mode = crate::enrichment::EnrichmentApplyMode::SuggestOnly;
        storage
            .update_settings(settings)
            .expect("settings should persist");

        let result = builtin_enrichment_result_for_item(
            &storage,
            item_id,
            Some(crate::enrichment::RunForItemOptions { apply: Some(true) }),
            true,
        )
        .expect("result should load");

        assert!(!result.auto_apply_enabled);
        assert!(result.manual_apply_allowed);
        assert!(result
            .tags
            .iter()
            .any(|tag| tag.tag == "path" && tag.applied));
        assert_eq!(
            storage
                .list_item_rule_tag_slugs(item_id)
                .expect("rule tags should load"),
            vec!["path".to_string()]
        );
    }

    fn test_script_action(
        id: &str,
        shortcut: &str,
        selection: SelectionRequirement,
    ) -> ActionDefinition {
        ActionDefinition {
            id: id.to_string(),
            title: id.to_string(),
            description: String::new(),
            shortcut: Some(shortcut.to_string()),
            triggers: vec![Trigger::GlobalShortcut],
            input: ActionInput {
                source: ActionInputSource::None,
                selection,
                kinds: None,
                mime: None,
                query: None,
            },
            capabilities: Vec::new(),
            builtin: false,
            source: ActionSource::Script,
            script: Some(ScriptActionMetadata {
                path: format!("{id}.ts"),
                file_name: format!("{id}.ts"),
                source_hash: "hash".to_string(),
            }),
            diagnostics: Vec::new(),
            logging: None,
        }
    }

    fn write_temp_script(file_name: &str, source: &str) -> std::path::PathBuf {
        let dir = std::env::temp_dir().join(format!("copicu-action-test-{}", now_unix_ms()));
        std::fs::create_dir_all(&dir).expect("temp dir should be created");
        let path = dir.join(file_name);
        std::fs::write(&path, source).expect("temp script should be written");
        path
    }

    fn open_test_storage(label: &str) -> crate::storage::AppStorage {
        let app_data_dir = std::env::temp_dir().join(format!(
            "copicu-actions-test-{label}-{}-{}",
            std::process::id(),
            now_unix_ms()
        ));
        crate::storage::AppStorage::open(&app_data_dir).expect("test storage should open")
    }
}
