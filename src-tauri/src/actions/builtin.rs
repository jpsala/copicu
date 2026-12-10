use super::{
    ActionDefinition, ActionInput, ActionInputSource, ActionSource, ClipKind, SelectionRequirement,
    Trigger,
};

pub(super) const PASTE_PLAIN_ID: &str = "builtin.pastePlain";
pub(super) const JOIN_SELECTED_ID: &str = "builtin.joinSelected";
pub(super) const OPEN_URL_ID: &str = "builtin.openUrl";
pub(super) const QUEUE_SELECTED_BOTTOM_TO_TOP_ID: &str = "builtin.queueSelectedBottomToTop";
pub(super) const CLEAR_PASTE_QUEUE_ID: &str = "builtin.clearPasteQueue";
pub(super) const EXTRACT_IMAGE_TEXT_ID: &str = "builtin.extractImageText";
pub(super) const COPY_IMAGE_TEXT_ID: &str = "builtin.copyImageText";
pub(super) const SHARED_SEND_ACTIVE_ID: &str = "builtin.sharedSendActive";
pub(super) const SHARED_SEND_CLIPBOARD_ID: &str = "builtin.sharedSendClipboard";

pub(super) fn builtin_actions() -> Vec<ActionDefinition> {
    #[allow(unused_mut)]
    let mut actions = vec![
        ActionDefinition {
            id: PASTE_PLAIN_ID.to_string(),
            title: "Paste plain".to_string(),
            description: "Paste the selected text item as plain text.".to_string(),
            shortcut: None,
            triggers: vec![Trigger::ItemMenu, Trigger::CommandPalette],
            input: ActionInput {
                source: ActionInputSource::PickerSelection,
                selection: SelectionRequirement::One,
                kinds: Some(vec![ClipKind::Text]),
                mime: Some(vec!["text/plain".to_string()]),
                query: None,
            },
            capabilities: vec![
                "history:read-content".to_string(),
                "clipboard:write".to_string(),
                "window:focus-previous".to_string(),
                "input:paste".to_string(),
            ],
            builtin: true,
            source: ActionSource::Builtin,
            script: None,
            diagnostics: Vec::new(),
            logging: None,
        },
        ActionDefinition {
            id: JOIN_SELECTED_ID.to_string(),
            title: "Join selected".to_string(),
            description: "Join selected text items and copy the result.".to_string(),
            shortcut: None,
            triggers: vec![Trigger::ItemMenu, Trigger::CommandPalette],
            input: ActionInput {
                source: ActionInputSource::PickerSelection,
                selection: SelectionRequirement::OneOrMore,
                kinds: Some(vec![ClipKind::Text]),
                mime: Some(vec!["text/plain".to_string()]),
                query: None,
            },
            capabilities: vec![
                "history:read-content".to_string(),
                "clipboard:write".to_string(),
            ],
            builtin: true,
            source: ActionSource::Builtin,
            script: None,
            diagnostics: Vec::new(),
            logging: None,
        },
        ActionDefinition {
            id: OPEN_URL_ID.to_string(),
            title: "Open URL".to_string(),
            description: "Open the first URL found in the selected item.".to_string(),
            shortcut: None,
            triggers: vec![Trigger::ItemMenu, Trigger::CommandPalette],
            input: ActionInput {
                source: ActionInputSource::PickerSelection,
                selection: SelectionRequirement::One,
                kinds: Some(vec![ClipKind::Text]),
                mime: None,
                query: None,
            },
            capabilities: vec![
                "history:read-content".to_string(),
                "shell:open-url".to_string(),
            ],
            builtin: true,
            source: ActionSource::Builtin,
            script: None,
            diagnostics: Vec::new(),
            logging: None,
        },
        ActionDefinition {
            id: QUEUE_SELECTED_BOTTOM_TO_TOP_ID.to_string(),
            title: "Queue selected, bottom to top".to_string(),
            description: "Replace the Paste Queue with selected items in reverse visual order."
                .to_string(),
            shortcut: None,
            triggers: vec![Trigger::ItemMenu, Trigger::CommandPalette],
            input: ActionInput {
                source: ActionInputSource::PickerSelection,
                selection: SelectionRequirement::OneOrMore,
                kinds: None,
                mime: None,
                query: None,
            },
            capabilities: vec!["window:focus-previous".to_string()],
            builtin: true,
            source: ActionSource::Builtin,
            script: None,
            diagnostics: Vec::new(),
            logging: None,
        },
        ActionDefinition {
            id: CLEAR_PASTE_QUEUE_ID.to_string(),
            title: "Clear Paste Queue".to_string(),
            description: "Clear every pending item from the active Paste Queue.".to_string(),
            shortcut: None,
            triggers: vec![Trigger::ItemMenu, Trigger::CommandPalette],
            input: ActionInput {
                source: ActionInputSource::None,
                selection: SelectionRequirement::None,
                kinds: None,
                mime: None,
                query: None,
            },
            capabilities: Vec::new(),
            builtin: true,
            source: ActionSource::Builtin,
            script: None,
            diagnostics: Vec::new(),
            logging: None,
        },
        image_ocr_action(
            EXTRACT_IMAGE_TEXT_ID,
            "Extract & copy text (local OCR)",
            "Save text on the selected image and copy it to the clipboard. Runs on this PC.",
            &["history:read-content", "history:write", "clipboard:write"],
        ),
        image_ocr_action(
            COPY_IMAGE_TEXT_ID,
            "Copy OCR text",
            "Copy previously extracted text without changing the image item.",
            &["history:read-content", "clipboard:write"],
        ),
    ];
    #[cfg(feature = "shared-clipboard")]
    actions.extend([
        shared_publish_action(
            SHARED_SEND_ACTIVE_ID,
            "Send active clip to shared channel",
            "Send the active Copicu text or image clip to the configured channel.",
            ActionInputSource::PickerSelection,
            SelectionRequirement::Active,
            "history:read-content",
        ),
        shared_publish_action(
            SHARED_SEND_CLIPBOARD_ID,
            "Send Windows clipboard to shared channel",
            "Send the Windows clipboard captured at invocation to the configured channel.",
            ActionInputSource::Clipboard,
            SelectionRequirement::Optional,
            "clipboard:read",
        ),
    ]);
    actions
}

fn image_ocr_action(
    id: &str,
    title: &str,
    description: &str,
    capabilities: &[&str],
) -> ActionDefinition {
    ActionDefinition {
        id: id.into(),
        title: title.into(),
        description: description.into(),
        shortcut: None,
        triggers: if id == EXTRACT_IMAGE_TEXT_ID {
            vec![Trigger::ItemMenu, Trigger::CommandPalette, Trigger::LocalShortcut]
        } else {
            vec![Trigger::ItemMenu, Trigger::CommandPalette]
        },
        input: ActionInput {
            source: ActionInputSource::PickerSelection,
            selection: SelectionRequirement::One,
            kinds: Some(vec![ClipKind::Image]),
            mime: None,
            query: None,
        },
        capabilities: capabilities.iter().map(|s| (*s).into()).collect(),
        builtin: true,
        source: ActionSource::Builtin,
        script: None,
        diagnostics: Vec::new(),
        logging: None,
    }
}

#[cfg(not(test))]
pub(super) fn run_image_ocr<R: tauri::Runtime>(
    app: &tauri::AppHandle<R>,
    storage: &crate::storage::AppStorage,
    suppression: &crate::clipboard::SelfWriteSuppression,
    request: &super::RunActionRequest,
) -> Result<String, String> {
    use tauri::Emitter;
    use tauri_plugin_clipboard_manager::ClipboardExt;

    if !matches!(
        request.context.trigger,
        Trigger::ItemMenu | Trigger::CommandPalette | Trigger::LocalShortcut
    ) {
        return Err("Run OCR from the picker or image preview.".into());
    }
    let id = require_one_selected(&request.context)?;
    let extracted = request.action_id == EXTRACT_IMAGE_TEXT_ID;
    let (text, english_only) = if extracted {
        let output = crate::image_ocr::extract_for_item(storage, id)?;
        let _ = app.emit(crate::HISTORY_CHANGED_EVENT, serde_json::json!({ "itemIds": [id] }));
        (output.text, output.english_only)
    } else {
        (storage.read_image_ocr_text(id)?, false)
    };
    let hash = crate::storage::hash_text(&text);
    suppression.suppress_hash(hash.clone());
    if app.clipboard().write_text(text).is_err() {
        suppression.clear_if_hash(&hash);
        return Err(if extracted {
            "Text saved on the image, but could not be copied to the clipboard."
        } else {
            "Could not copy OCR text to the clipboard."
        }.into());
    }
    Ok(match (extracted, english_only) {
        (true, true) => "Text saved and copied (English model only).",
        (true, false) => "Text saved and copied.",
        _ => "OCR text copied.",
    }.into())
}

#[cfg(feature = "shared-clipboard")]
fn shared_publish_action(
    id: &str,
    title: &str,
    description: &str,
    source: ActionInputSource,
    selection: SelectionRequirement,
    read_capability: &str,
) -> ActionDefinition {
    ActionDefinition {
        id: id.to_string(),
        title: title.to_string(),
        description: description.to_string(),
        shortcut: None,
        triggers: vec![
            Trigger::ItemMenu,
            Trigger::CommandPalette,
            Trigger::LocalShortcut,
            Trigger::GlobalShortcut,
        ],
        input: ActionInput {
            source,
            selection,
            kinds: Some(vec![ClipKind::Text, ClipKind::Image]),
            mime: Some(vec!["text/plain".to_string(), "image/png".to_string()]),
            query: None,
        },
        capabilities: vec![read_capability.to_string(), "shared:publish".to_string()],
        builtin: true,
        source: ActionSource::Builtin,
        script: None,
        diagnostics: Vec::new(),
        logging: None,
    }
}

#[cfg(not(test))]
pub(super) fn queue_selected_bottom_to_top<R: tauri::Runtime + 'static>(
    app: &tauri::AppHandle<R>,
    window: Option<&tauri::WebviewWindow<R>>,
    previous_window: &crate::window_focus::PreviousWindow,
    request: &super::RunActionRequest,
) -> Result<String, String> {
    use tauri::Manager;

    let target = previous_window.snapshot_target()?;
    let item_ids = require_one_or_more_selected(&request.context)?;
    let queue = app
        .try_state::<crate::paste_queue::PasteQueue>()
        .ok_or_else(|| "Paste Queue state is unavailable".to_string())?;
    let count = queue.replace_bottom_to_top(item_ids)?;
    let prepare_result = (|| {
        let window =
            window.ok_or_else(|| "picker window is required to prepare Paste Queue".to_string())?;
        crate::host::hide_picker(window)?;
        target.focus_previous()
    })();
    if let Err(error) = prepare_result {
        crate::emit_paste_queue_toast(
            app.clone(),
            format!("Could not prepare Paste Queue: {error}"),
            super::ToastTone::Danger,
        );
        return Err(error);
    }

    let message = format!("Queued {count} items, bottom to top");
    crate::emit_paste_queue_toast(app.clone(), message.clone(), super::ToastTone::Success);
    Ok(message)
}

#[cfg(not(test))]
pub(super) fn clear_paste_queue<R: tauri::Runtime>(
    app: &tauri::AppHandle<R>,
) -> Result<String, String> {
    use tauri::Manager;

    let queue = app
        .try_state::<crate::paste_queue::PasteQueue>()
        .ok_or_else(|| "Paste Queue state is unavailable".to_string())?;
    if queue.clear()? {
        Ok("Paste Queue cleared".to_string())
    } else {
        Ok("Paste Queue is empty".to_string())
    }
}

#[cfg(not(test))]
pub(super) fn paste_plain<R: tauri::Runtime>(
    app: &tauri::AppHandle<R>,
    window: Option<&tauri::WebviewWindow<R>>,
    storage: &crate::storage::AppStorage,
    suppression: &crate::clipboard::SelfWriteSuppression,
    previous_window: &crate::window_focus::PreviousWindow,
    request: &super::RunActionRequest,
) -> Result<String, String> {
    use tauri_plugin_clipboard_manager::ClipboardExt;

    let target = previous_window.snapshot_target()?;
    let item_id = require_one_selected(&request.context)?;
    let item = storage.get_item(item_id)?;
    if item.content_kind() != "text" {
        return Err("paste plain requires a text item".to_string());
    }

    suppression.suppress_hash(item.normalized_hash().to_string());
    app.clipboard().write_text(item.text()).map_err(|error| {
        suppression.clear_if_hash(item.normalized_hash());
        format!("failed to write plain text to clipboard: {error}")
    })?;
    if storage.get_settings()?.picker.promote_active_on_copy {
        storage.mark_copied(item_id)?;
    }
    storage.mark_used(item_id)?;
    if let Some(window) = window {
        crate::host::hide_picker(window)?;
    }
    target.focus_previous()?;
    target.send_paste_shortcut(&crate::host::PasteShortcut::Default)?;

    Ok("Pasted plain text".to_string())
}

#[cfg(not(test))]
pub(super) fn join_selected<R: tauri::Runtime>(
    app: &tauri::AppHandle<R>,
    storage: &crate::storage::AppStorage,
    suppression: &crate::clipboard::SelfWriteSuppression,
    request: &super::RunActionRequest,
) -> Result<String, String> {
    use tauri_plugin_clipboard_manager::ClipboardExt;

    let item_ids = require_one_or_more_selected(&request.context)?;
    let mut parts = Vec::with_capacity(item_ids.len());
    for item_id in item_ids {
        let item = storage.get_item(*item_id)?;
        if item.content_kind() != "text" {
            return Err("join selected requires text items".to_string());
        }
        parts.push(item.text().to_string());
        storage.mark_used(*item_id)?;
    }

    let joined = parts.join("\n\n");
    let hash = crate::storage::hash_text(&joined);
    suppression.suppress_hash(hash.clone());
    app.clipboard().write_text(joined).map_err(|error| {
        suppression.clear_if_hash(&hash);
        format!("failed to write joined text to clipboard: {error}")
    })?;

    Ok(format!("Joined {} items", parts.len()))
}

#[cfg(not(test))]
fn require_one_selected(context: &super::ActionContext) -> Result<i64, String> {
    if context.selected_item_ids.len() != 1 {
        return Err("action requires exactly one selected item".to_string());
    }
    Ok(context.selected_item_ids[0])
}

#[cfg(not(test))]
fn require_one_or_more_selected(context: &super::ActionContext) -> Result<&[i64], String> {
    if context.selected_item_ids.is_empty() {
        return Err("action requires selected items".to_string());
    }
    Ok(&context.selected_item_ids)
}
