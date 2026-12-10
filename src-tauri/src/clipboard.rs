use crate::storage::{CaptureContext, CaptureFormatContext};
use clipboard_rs::{ClipboardContext, ClipboardHandler, ClipboardWatcher, ClipboardWatcherContext};
use serde::Serialize;
use sha2::{Digest, Sha256};
use std::{
    collections::VecDeque,
    error::Error,
    sync::{
        atomic::{AtomicBool, Ordering},
        mpsc::{self, SyncSender, TrySendError},
        Arc, Mutex,
    },
    thread,
    time::{Duration, Instant, SystemTime, UNIX_EPOCH},
};
#[cfg(not(test))]
use tauri::Manager;
use tauri::{AppHandle, Emitter, Runtime};

const SELF_WRITE_SUPPRESSION_WINDOW: Duration = Duration::from_millis(1500);
const MAX_CAPTURE_EVENTS: usize = 80;
const INBOX_CAPTURE_WINDOW: Duration = Duration::from_millis(2_000);
const MAX_TEXT_PREVIEW_CHARS: usize = 700;
const HISTORY_CHANGED_EVENT: &str = "copicu://history/changed";
const CLIPBOARD_RETRY_DELAYS: [Duration; 4] = [
    Duration::from_millis(8),
    Duration::from_millis(16),
    Duration::from_millis(32),
    Duration::from_millis(64),
];

#[cfg(debug_assertions)]
fn dev_log(args: std::fmt::Arguments<'_>) {
    eprintln!("{args}");
}

#[cfg(not(debug_assertions))]
fn dev_log(_args: std::fmt::Arguments<'_>) {}

#[cfg(not(test))]
fn persistent_log(event: &str, detail: impl AsRef<str>) {
    crate::diag_log(event, detail);
}

#[cfg(test)]
fn persistent_log(_event: &str, _detail: impl AsRef<str>) {}

fn elapsed_ms(started_at: Instant) -> u128 {
    started_at.elapsed().as_millis()
}

#[derive(Clone, Default, Serialize)]
pub struct CaptureStats {
    captured_count: u64,
    captured_image_count: u64,
    ignored_duplicate_count: u64,
    ignored_empty_count: u64,
    ignored_image_with_text_count: u64,
    self_write_suppressed_count: u64,
    trusted_transient_transport_suppressed_count: u64,
    read_error_count: u64,
    event_count: u64,
}

#[derive(Clone, Default, Serialize)]
pub struct CaptureSnapshot {
    stats: CaptureStats,
    events: Vec<CaptureEvent>,
}

#[derive(Clone, Serialize)]
pub struct CaptureEvent {
    index: u64,
    at_unix_ms: u128,
    outcome: CaptureOutcome,
    has_probe: bool,
    probe_error: Option<String>,
    probe: Option<crate::clipboard_probe::ClipboardProbe>,
    text_preview: Option<String>,
    text_char_count: Option<usize>,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum CaptureOutcome {
    CapturedText,
    CapturedImage,
    IgnoredDuplicateOrCoalesced,
    IgnoredEmpty,
    SelfWriteSuppressed,
    TrustedTransientTransportSuppressed,
    ReadError,
}

#[derive(Default)]
struct ClipboardCaptureState {
    last_hash: Option<String>,
    captured_count: u64,
    captured_image_count: u64,
    ignored_duplicate_count: u64,
    ignored_empty_count: u64,
    ignored_image_with_text_count: u64,
    self_write_suppressed_count: u64,
    trusted_transient_transport_suppressed_count: u64,
    read_error_count: u64,
    event_count: u64,
    events: VecDeque<CaptureEvent>,
}

struct PendingInboxCapture {
    expires_at: Instant,
}

pub struct ClipboardCapture {
    state: Arc<Mutex<ClipboardCaptureState>>,
    enabled: Arc<AtomicBool>,
    pending_inbox: Arc<Mutex<Option<PendingInboxCapture>>>,
}

#[derive(Clone, Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct CaptureTagContextSnapshot {
    pub view_id: i64,
    pub view_title: String,
    pub query: String,
    pub tags: Vec<String>,
}

#[derive(Clone, Default)]
pub struct CaptureTagContextState {
    active: Arc<Mutex<Option<CaptureTagContextSnapshot>>>,
}

impl CaptureTagContextState {
    pub fn snapshot(&self) -> Result<Option<CaptureTagContextSnapshot>, String> {
        self.active
            .lock()
            .map(|active| active.clone())
            .map_err(|_| "capture tag context mutex poisoned".to_string())
    }

    pub fn arm(
        &self,
        view_id: i64,
        view_title: String,
        query: String,
        tags: Vec<String>,
    ) -> Result<CaptureTagContextSnapshot, String> {
        if tags.is_empty() {
            return Err("saved view has no capture tags".to_string());
        }
        let snapshot = CaptureTagContextSnapshot {
            view_id,
            view_title,
            query,
            tags,
        };
        *self
            .active
            .lock()
            .map_err(|_| "capture tag context mutex poisoned".to_string())? =
            Some(snapshot.clone());
        Ok(snapshot)
    }

    pub fn clear(&self) -> Result<(), String> {
        *self
            .active
            .lock()
            .map_err(|_| "capture tag context mutex poisoned".to_string())? = None;
        Ok(())
    }
}

struct PendingSelfWrite {
    normalized_hash: String,
    expires_at: Instant,
}

#[derive(Clone, Default)]
pub struct SelfWriteSuppression {
    pending: Arc<Mutex<VecDeque<PendingSelfWrite>>>,
}
struct TextClipboardHandler<R: Runtime> {
    app: AppHandle<R>,
    clipboard: ClipboardContext,
    state: Arc<Mutex<ClipboardCaptureState>>,
    enabled: Arc<AtomicBool>,
    suppression: SelfWriteSuppression,
    storage: crate::storage::AppStorage,
    post_capture: SyncSender<PostCaptureJob>,
    capture_tag_context: CaptureTagContextState,
    active_scenario: crate::scenario::ActiveScenarioState,
    pending_inbox: Arc<Mutex<Option<PendingInboxCapture>>>,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct HistoryChangedEvent {
    item_id: i64,
    content_kind: &'static str,
    activate: bool,
}

struct PostCaptureJob {
    item_id: i64,
    normalized_hash: String,
    content_kind: &'static str,
}

struct PostCaptureProcessor<R: Runtime> {
    app: AppHandle<R>,
    storage: crate::storage::AppStorage,
    suppression: SelfWriteSuppression,
    previous_window: crate::window_focus::PreviousWindow,
    #[cfg(not(test))]
    auto_ocr: Option<SyncSender<i64>>,
}

impl<R: Runtime> TextClipboardHandler<R> {
    fn new(
        app: AppHandle<R>,
        state: Arc<Mutex<ClipboardCaptureState>>,
        enabled: Arc<AtomicBool>,
        suppression: SelfWriteSuppression,
        storage: crate::storage::AppStorage,
        previous_window: crate::window_focus::PreviousWindow,
        capture_tag_context: CaptureTagContextState,
        active_scenario: crate::scenario::ActiveScenarioState,
        pending_inbox: Arc<Mutex<Option<PendingInboxCapture>>>,
    ) -> clipboard_rs::Result<Self> {
        let (post_capture, receiver) = mpsc::sync_channel::<PostCaptureJob>(128);
        let mut processor = PostCaptureProcessor {
            app: app.clone(),
            storage: storage.clone(),
            suppression: suppression.clone(),
            previous_window,
            #[cfg(not(test))]
            auto_ocr: None,
        };
        thread::Builder::new()
            .name("copicu-clipboard-post-capture".into())
            .spawn(move || {
                while let Ok(job) = receiver.recv() {
                    processor.process(job);
                }
            })?;
        Ok(Self {
            app,
            clipboard: ClipboardContext::new()?,
            state,
            enabled,
            suppression,
            storage,
            post_capture,
            capture_tag_context,
            active_scenario,
            pending_inbox,
        })
    }
}
impl<R: Runtime> TextClipboardHandler<R> {
    fn take_inbox_request(&self) -> bool {
        let mut pending = self
            .pending_inbox
            .lock()
            .expect("inbox pending mutex poisoned");
        let Some(request) = pending.take() else {
            return false;
        };
        Instant::now() <= request.expires_at
    }
}

impl<R: Runtime> ClipboardHandler for TextClipboardHandler<R> {
    fn on_clipboard_change(&mut self) {
        if !self.enabled.load(Ordering::Acquire) {
            persistent_log("clipboard.event.skipped", "capture_paused=true");
            return;
        }

        let started_at = Instant::now();
        let probe_result = crate::clipboard_probe::probe_clipboard();
        if probe_result
            .as_ref()
            .is_ok_and(|probe| probe.trusted_transient_transport)
        {
            record_event(
                &self.state,
                CaptureOutcome::TrustedTransientTransportSuppressed,
                probe_result,
                None,
            );
            persistent_log(
                "clipboard.event.end",
                format!(
                    "outcome=trusted_transient_transport_suppressed duration_ms={}",
                    elapsed_ms(started_at)
                ),
            );
            dev_log(format_args!(
                "clipboard text ignored: trusted transient transport"
            ));
            return;
        }
        let has_image_without_text = probe_result
            .as_ref()
            .is_ok_and(|probe| probe.has_image && !probe.has_text);
        let has_image_with_text = probe_result
            .as_ref()
            .is_ok_and(|probe| probe.has_image && probe.has_text);
        persistent_log(
            "clipboard.event.start",
            format!(
                "has_image_without_text={has_image_without_text} has_image_with_text={has_image_with_text} probe_ok={}",
                probe_result.is_ok()
            ),
        );

        if has_image_without_text {
            self.capture_image(probe_result, started_at);
            return;
        }

        let text = match get_text_with_retry(&mut self.clipboard) {
            Ok(text) => text,
            Err(error) => {
                record_event(&self.state, CaptureOutcome::ReadError, probe_result, None);
                persistent_log(
                    "clipboard.event.end",
                    format!(
                        "outcome=read_error kind=text duration_ms={} error={error}",
                        elapsed_ms(started_at)
                    ),
                );
                dev_log(format_args!("clipboard read skipped: {error}"));
                return;
            }
        };

        let normalized = normalize_text(&text);
        if normalized.is_empty() {
            record_event(
                &self.state,
                CaptureOutcome::IgnoredEmpty,
                probe_result,
                None,
            );
            persistent_log(
                "clipboard.event.end",
                format!(
                    "outcome=ignored_empty kind=text duration_ms={}",
                    elapsed_ms(started_at)
                ),
            );
            dev_log(format_args!("clipboard text ignored: empty"));
            return;
        }

        let text_char_count = normalized.chars().count();
        let preview = TextPreview {
            text: preview_text(&normalized),
            char_count: text_char_count,
        };
        let hash = hash_text(&normalized);
        #[cfg(feature = "shared-clipboard")]
        if crate::shared_native::is_remote_write(&hash) {
            // Shared writes retain remote provenance and bypass ordinary capture
            // enrichment/Actions as well as folder publication rules.
            record_self_write(&self.state, hash, probe_result, Some(preview));
            return;
        }
        if self.suppression.consume_if_matches(&hash) {
            record_self_write(&self.state, hash, probe_result, Some(preview));
            persistent_log(
                "clipboard.event.end",
                format!(
                    "outcome=self_write_suppressed kind=text chars={text_char_count} duration_ms={}",
                    elapsed_ms(started_at)
                ),
            );
            dev_log(format_args!("clipboard text ignored: self_write"));
            return;
        }

        if has_image_with_text {
            note_image_with_text_skipped(&self.state);
            dev_log(format_args!("clipboard image ignored: text_available"));
        }

        let inbox_requested = self.take_inbox_request();
        let outcome = if inbox_requested {
            record_forced_candidate(
                &self.state,
                hash.clone(),
                probe_result.clone(),
                Some(preview),
                CaptureOutcome::CapturedText,
            )
        } else {
            record_candidate(
                &self.state,
                hash.clone(),
                probe_result.clone(),
                Some(preview),
                CaptureOutcome::CapturedText,
            )
        };
        match outcome {
            CaptureOutcome::CapturedText => {
                let capture_context = capture_context_from_probe("clipboard", &probe_result);
                let capture_tags = self
                    .capture_tag_context
                    .snapshot()
                    .ok()
                    .flatten()
                    .map(|context| context.tags)
                    .unwrap_or_default();
                let active_scenario = self.active_scenario.snapshot().ok().flatten();
                match self.storage.insert_text_with_scenario(
                    &normalized,
                    &hash,
                    Some(capture_context),
                    &capture_tags,
                    active_scenario,
                ) {
                    Ok(item_id) => {
                        if inbox_requested {
                            if let Err(error) = self.storage.set_history_item_inbox(item_id, true) {
                                eprintln!("inbox state update failed: {error}");
                            }
                        }
                        self.emit_history_changed(item_id, "text");
                        self.queue_post_capture(item_id, hash.clone(), "text");
                        persistent_log(
                            "clipboard.event.end",
                            format!(
                                "outcome=captured_text item_id={item_id} chars={text_char_count} image_with_text_skipped={has_image_with_text} duration_ms={}",
                                elapsed_ms(started_at)
                            ),
                        );
                    }
                    Err(error) => {
                        persistent_log(
                            "clipboard.event.end",
                            format!(
                                "outcome=storage_error kind=text chars={text_char_count} duration_ms={} error={error}",
                                elapsed_ms(started_at)
                            ),
                        );
                        eprintln!("clipboard storage insert failed: {error}");
                    }
                }
                dev_log(format_args!("clipboard text captured"));
            }
            CaptureOutcome::IgnoredDuplicateOrCoalesced => {
                persistent_log(
                    "clipboard.event.end",
                    format!(
                        "outcome=ignored_duplicate_or_coalesced kind=text chars={text_char_count} duration_ms={}",
                        elapsed_ms(started_at)
                    ),
                );
                dev_log(format_args!(
                    "clipboard text ignored: duplicate_or_coalesced"
                ));
            }
            CaptureOutcome::IgnoredEmpty
            | CaptureOutcome::CapturedImage
            | CaptureOutcome::SelfWriteSuppressed
            | CaptureOutcome::TrustedTransientTransportSuppressed
            | CaptureOutcome::ReadError => {}
        };
    }
}

impl<R: Runtime> TextClipboardHandler<R> {
    fn capture_image(
        &self,
        probe_result: Result<crate::clipboard_probe::ClipboardProbe, String>,
        started_at: Instant,
    ) {
        let image = match crate::image_capture::read_clipboard_image() {
            Ok(image) => image,
            Err(error) => {
                record_event(&self.state, CaptureOutcome::ReadError, probe_result, None);
                persistent_log(
                    "clipboard.event.end",
                    format!(
                        "outcome=read_error kind=image duration_ms={} error={error}",
                        elapsed_ms(started_at)
                    ),
                );
                dev_log(format_args!("clipboard image read skipped: {error}"));
                return;
            }
        };

        #[cfg(feature = "shared-clipboard")]
        if crate::shared_native::is_remote_write(&image.normalized_hash) {
            record_self_write(&self.state, image.normalized_hash.clone(), probe_result, None);
            return;
        }
        if self.suppression.consume_if_matches(&image.normalized_hash) {
            record_self_write(
                &self.state,
                image.normalized_hash.clone(),
                probe_result,
                None,
            );
            persistent_log(
                "clipboard.event.end",
                format!(
                    "outcome=self_write_suppressed kind=image bytes={} duration_ms={}",
                    image.png_bytes.len(),
                    elapsed_ms(started_at)
                ),
            );
            dev_log(format_args!("clipboard image ignored: self_write"));
            return;
        }

        let inbox_requested = self.take_inbox_request();
        let outcome = if inbox_requested {
            record_forced_candidate(
                &self.state,
                image.normalized_hash.clone(),
                probe_result.clone(),
                None,
                CaptureOutcome::CapturedImage,
            )
        } else {
            record_candidate(
                &self.state,
                image.normalized_hash.clone(),
                probe_result.clone(),
                None,
                CaptureOutcome::CapturedImage,
            )
        };
        match outcome {
            CaptureOutcome::CapturedImage => {
                let capture_context = capture_context_from_probe("clipboard", &probe_result);
                let capture_tags = self
                    .capture_tag_context
                    .snapshot()
                    .ok()
                    .flatten()
                    .map(|context| context.tags)
                    .unwrap_or_default();
                let active_scenario = self.active_scenario.snapshot().ok().flatten();
                match self.storage.insert_image_with_scenario(
                    &image,
                    Some(capture_context),
                    &capture_tags,
                    active_scenario,
                ) {
                    Ok(item_id) => {
                        if inbox_requested {
                            if let Err(error) = self.storage.set_history_item_inbox(item_id, true) {
                                eprintln!("inbox state update failed: {error}");
                            }
                        }
                        self.emit_history_changed(item_id, "image");
                        self.queue_post_capture(item_id, image.normalized_hash.clone(), "image");
                        persistent_log(
                            "clipboard.event.end",
                            format!(
                                "outcome=captured_image item_id={item_id} width={} height={} bytes={} duration_ms={}",
                                image.width,
                                image.height,
                                image.png_bytes.len(),
                                elapsed_ms(started_at)
                            ),
                        );
                    }
                    Err(error) => {
                        persistent_log(
                            "clipboard.event.end",
                            format!(
                                "outcome=storage_error kind=image bytes={} duration_ms={} error={error}",
                                image.png_bytes.len(),
                                elapsed_ms(started_at)
                            ),
                        );
                        eprintln!("clipboard image storage insert failed: {error}");
                    }
                }
                dev_log(format_args!(
                    "clipboard image captured: {}x{} {} bytes",
                    image.width,
                    image.height,
                    image.png_bytes.len()
                ));
            }
            CaptureOutcome::IgnoredDuplicateOrCoalesced => {
                persistent_log(
                    "clipboard.event.end",
                    format!(
                        "outcome=ignored_duplicate_or_coalesced kind=image bytes={} duration_ms={}",
                        image.png_bytes.len(),
                        elapsed_ms(started_at)
                    ),
                );
                dev_log(format_args!(
                    "clipboard image ignored: duplicate_or_coalesced"
                ));
            }
            CaptureOutcome::CapturedText
            | CaptureOutcome::IgnoredEmpty
            | CaptureOutcome::SelfWriteSuppressed
            | CaptureOutcome::TrustedTransientTransportSuppressed
            | CaptureOutcome::ReadError => {}
        };
    }

    fn queue_post_capture(
        &self,
        item_id: i64,
        normalized_hash: String,
        content_kind: &'static str,
    ) {
        match self.post_capture.try_send(PostCaptureJob {
            item_id,
            normalized_hash,
            content_kind,
        }) {
            Ok(()) => {}
            Err(TrySendError::Full(_)) => persistent_log(
                "clipboard.post_capture.skipped",
                format!("item_id={item_id} queue_full=true"),
            ),
            Err(TrySendError::Disconnected(_)) => persistent_log(
                "clipboard.post_capture.skipped",
                format!("item_id={item_id} worker_disconnected=true"),
            ),
        }
    }

    fn emit_history_changed(&self, item_id: i64, content_kind: &'static str) {
        #[cfg(not(test))]
        if let Some(session) = self.app.try_state::<crate::PickerSessionController>() {
            session.remember_activation_if_hidden(item_id);
        }
        if let Err(error) = self.app.emit(
            HISTORY_CHANGED_EVENT,
            HistoryChangedEvent {
                item_id,
                content_kind,
                activate: true,
            },
        ) {
            eprintln!("history changed emit failed: {error}");
        }
    }
}

impl<R: Runtime> PostCaptureProcessor<R> {
    #[cfg(not(test))]
    fn queue_auto_ocr(&mut self, id: i64) {
        if !self.storage.image_auto_ocr_enabled().unwrap_or(false) {
            return;
        }
        if self.auto_ocr.is_none() {
            let (sender, receiver) = mpsc::sync_channel::<i64>(16);
            let app = self.app.clone();
            let storage = self.storage.clone();
            if thread::Builder::new().name("copicu-auto-ocr".into()).spawn(move || {
                while let Ok(id) = receiver.recv() {
                    // The automatic worker has no clipboard writer and never opens a surface.
                    if matches!(crate::image_ocr::extract_after_capture(&storage, id), Ok(true)) {
                        let _ = app.emit(HISTORY_CHANGED_EVENT, serde_json::json!({ "itemIds": [id] }));
                    }
                }
            }).is_err() {
                return;
            }
            self.auto_ocr = Some(sender);
        }
        if let Some(sender) = &self.auto_ocr {
            let _ = sender.try_send(id);
        }
    }

    fn process(&mut self, job: PostCaptureJob) {
        let Ok(item) = self.storage.get_item(job.item_id) else {
            return;
        };
        if item.normalized_hash() != job.normalized_hash {
            return;
        }
        if job.content_kind == "text" {
            self.apply_builtin_enrichment(job.item_id, item.text(), &job.normalized_hash);
        }
        #[cfg(not(test))]
        if job.content_kind == "image" {
            self.queue_auto_ocr(job.item_id);
        }
        self.run_clipboard_change_actions(job.item_id);
        if let Err(error) = self.app.emit(
            HISTORY_CHANGED_EVENT,
            HistoryChangedEvent {
                item_id: job.item_id,
                content_kind: job.content_kind,
                activate: false,
            },
        ) {
            eprintln!("post-capture history changed emit failed: {error}");
        }
    }

    fn run_clipboard_change_actions(&self, item_id: i64) {
        #[cfg(not(test))]
        crate::actions::run_clipboard_change_actions(
            &self.app,
            &self.storage,
            &self.suppression,
            &self.previous_window,
            item_id,
        );
        #[cfg(test)]
        let _ = item_id;
    }

    fn apply_builtin_enrichment(&self, item_id: i64, text: &str, expected_hash: &str) {
        let settings = match self.storage.get_settings() {
            Ok(settings) => settings.enrichment,
            Err(error) => {
                eprintln!("clipboard builtin enrichment settings load failed: {error}");
                return;
            }
        };
        if !settings.enabled
            || settings.apply_mode != crate::enrichment::EnrichmentApplyMode::AutoApply
        {
            return;
        }

        let tags = crate::enrichment::detect_text_builtin_tags(text, &settings);
        if tags.is_empty() {
            return;
        }

        match self
            .storage
            .apply_builtin_enrichment(item_id, expected_hash, &tags)
        {
            Ok(applied) if !applied.is_empty() => {
                dev_log(format_args!(
                    "clipboard builtin enrichment applied: item_id={item_id} tags={}",
                    applied.join(",")
                ));
            }
            Ok(_) => {}
            Err(error) => eprintln!("clipboard builtin enrichment failed: {error}"),
        }
    }
}

impl ClipboardCapture {
    pub fn set_enabled(&self, enabled: bool) {
        self.enabled.store(enabled, Ordering::Release);
        persistent_log("clipboard.capture.state", format!("enabled={enabled}"));
    }

    #[cfg(test)]
    pub fn is_enabled(&self) -> bool {
        self.enabled.load(Ordering::Acquire)
    }

    pub fn stats(&self) -> CaptureStats {
        let state = self.state.lock().expect("clipboard state mutex poisoned");

        capture_stats(&state)
    }

    pub fn snapshot(&self) -> CaptureSnapshot {
        let state = self.state.lock().expect("clipboard state mutex poisoned");

        CaptureSnapshot {
            stats: capture_stats(&state),
            events: state.events.iter().cloned().rev().collect(),
        }
    }
    #[cfg(not(test))]
    pub fn arm_inbox_capture(&self) {
        let mut pending = self
            .pending_inbox
            .lock()
            .expect("inbox pending mutex poisoned");
        *pending = Some(PendingInboxCapture {
            expires_at: Instant::now() + INBOX_CAPTURE_WINDOW,
        });
    }

    #[cfg(not(test))]
    pub fn cancel_inbox_capture(&self) {
        if let Ok(mut pending) = self.pending_inbox.lock() {
            *pending = None;
        }
    }
}

impl SelfWriteSuppression {
    pub fn suppress_hash(&self, normalized_hash: String) {
        let mut pending = self
            .pending
            .lock()
            .expect("self-write suppression mutex poisoned");

        let now = Instant::now();
        pending.retain(|write| now <= write.expires_at);
        if pending.len() == 256 {
            pending.pop_front();
        }
        pending.push_back(PendingSelfWrite {
            normalized_hash,
            expires_at: now + SELF_WRITE_SUPPRESSION_WINDOW,
        });
    }

    pub fn clear_if_hash(&self, normalized_hash: &str) {
        let mut pending = self
            .pending
            .lock()
            .expect("self-write suppression mutex poisoned");

        if let Some(index) = pending
            .iter()
            .rposition(|write| write.normalized_hash == normalized_hash)
        {
            pending.remove(index);
        }
    }

    fn consume_if_matches(&self, normalized_hash: &str) -> bool {
        let mut pending = self
            .pending
            .lock()
            .expect("self-write suppression mutex poisoned");
        let now = Instant::now();
        pending.retain(|write| now <= write.expires_at);
        let Some(index) = pending
            .iter()
            .position(|write| write.normalized_hash == normalized_hash)
        else {
            return false;
        };
        pending.remove(index);
        true
    }
}

pub fn spawn_text_watcher<R: Runtime>(
    app: AppHandle<R>,
    storage: crate::storage::AppStorage,
    suppression: SelfWriteSuppression,
    previous_window: crate::window_focus::PreviousWindow,
    capture_tag_context: CaptureTagContextState,
    active_scenario: crate::scenario::ActiveScenarioState,
    enabled: bool,
) -> clipboard_rs::Result<ClipboardCapture> {
    let state = Arc::new(Mutex::new(ClipboardCaptureState::default()));
    let capture_enabled = Arc::new(AtomicBool::new(enabled));
    let pending_inbox = Arc::new(Mutex::new(None));
    let handler = TextClipboardHandler::new(
        app,
        Arc::clone(&state),
        Arc::clone(&capture_enabled),
        suppression,
        storage,
        previous_window,
        capture_tag_context,
        active_scenario,
        Arc::clone(&pending_inbox),
    )?;
    let mut watcher = ClipboardWatcherContext::<TextClipboardHandler<R>>::new()?;
    watcher.add_handler(handler);
    let capture = ClipboardCapture {
        state: Arc::clone(&state),
        enabled: capture_enabled,
        pending_inbox,
    };

    thread::Builder::new()
        .name("copicu-clipboard-watch".to_string())
        .spawn(move || {
            dev_log(format_args!("clipboard watcher started"));
            watcher.start_watch();
        })
        .map_err(|error| -> Box<dyn Error + Send + Sync> { Box::new(error) })?;

    Ok(capture)
}

fn normalize_text(text: &str) -> String {
    text.replace("\r\n", "\n").trim().to_string()
}

fn hash_text(text: &str) -> String {
    let digest = Sha256::digest(text.as_bytes());
    digest.iter().map(|byte| format!("{byte:02x}")).collect()
}

#[cfg(target_os = "windows")]
fn get_text_with_retry(_clipboard: &mut ClipboardContext) -> clipboard_rs::Result<String> {
    retry_clipboard_operation(read_windows_unicode_text, &CLIPBOARD_RETRY_DELAYS)
}

#[cfg(not(target_os = "windows"))]
fn get_text_with_retry(clipboard: &mut ClipboardContext) -> clipboard_rs::Result<String> {
    retry_clipboard_operation(|| clipboard.get_text(), &CLIPBOARD_RETRY_DELAYS)
}

#[cfg(target_os = "windows")]
fn read_windows_unicode_text() -> clipboard_rs::Result<String> {
    windows_clipboard_text::read_unicode_text()
}

fn retry_clipboard_operation<T, E, F>(mut operation: F, delays: &[Duration]) -> Result<T, E>
where
    F: FnMut() -> Result<T, E>,
{
    for delay in delays {
        match operation() {
            Ok(value) => return Ok(value),
            Err(_) => thread::sleep(*delay),
        }
    }

    operation()
}

#[cfg(target_os = "windows")]
mod windows_clipboard_text {
    use windows::Win32::{
        Foundation::HGLOBAL,
        System::{
            DataExchange::{
                CloseClipboard, GetClipboardData, IsClipboardFormatAvailable, OpenClipboard,
            },
            Memory::{GlobalLock, GlobalSize, GlobalUnlock},
        },
    };

    const CF_TEXT: u32 = 1;
    const CF_UNICODETEXT: u32 = 13;

    pub fn read_unicode_text() -> clipboard_rs::Result<String> {
        let _guard = ClipboardOpenGuard::open()?;
        let unicode = if unsafe { IsClipboardFormatAvailable(CF_UNICODETEXT).is_ok() } {
            Some(read_cf_unicode_text()?)
        } else {
            None
        };
        let utf8_text = if unsafe { IsClipboardFormatAvailable(CF_TEXT).is_ok() } {
            read_cf_text_as_utf8().ok()
        } else {
            None
        };

        if let Some(utf8_text) = utf8_text {
            if unicode
                .as_ref()
                .is_none_or(|text| looks_like_utf8_mojibake(text))
            {
                return Ok(utf8_text);
            }
        }

        unicode.ok_or_else(|| "clipboard does not contain Unicode text".into())
    }

    fn read_cf_unicode_text() -> clipboard_rs::Result<String> {
        let handle = unsafe { GetClipboardData(CF_UNICODETEXT) }
            .map_err(|error| format!("get CF_UNICODETEXT failed: {error}"))?;
        let global = HGLOBAL(handle.0);
        let ptr = unsafe { GlobalLock(global) };
        if ptr.is_null() {
            return Err("lock CF_UNICODETEXT failed".into());
        }

        let size = unsafe { GlobalSize(global) };
        let result = if size < 2 || size > isize::MAX as usize || size % 2 != 0 {
            Err("CF_UNICODETEXT has invalid global memory size".into())
        } else {
            let units = unsafe { std::slice::from_raw_parts(ptr as *const u16, size / 2) };
            read_null_terminated_utf16(units)
        };
        unsafe {
            let _ = GlobalUnlock(global);
        }
        result
    }

    fn read_cf_text_as_utf8() -> clipboard_rs::Result<String> {
        let handle = unsafe { GetClipboardData(CF_TEXT) }
            .map_err(|error| format!("get CF_TEXT failed: {error}"))?;
        let global = HGLOBAL(handle.0);
        let ptr = unsafe { GlobalLock(global) };
        if ptr.is_null() {
            return Err("lock CF_TEXT failed".into());
        }

        let result = unsafe { read_null_terminated_bytes(global, ptr as *const u8) }
            .and_then(|bytes| String::from_utf8(bytes).map_err(|error| error.to_string().into()));
        unsafe {
            let _ = GlobalUnlock(global);
        }
        result
    }

    fn looks_like_utf8_mojibake(text: &str) -> bool {
        text.contains('├') || text.contains('┬') || text.contains('Γ')
    }

    struct ClipboardOpenGuard;

    impl ClipboardOpenGuard {
        fn open() -> clipboard_rs::Result<Self> {
            unsafe { OpenClipboard(None) }
                .map(|_| Self)
                .map_err(|error| format!("open clipboard failed: {error}").into())
        }
    }

    impl Drop for ClipboardOpenGuard {
        fn drop(&mut self) {
            let _ = unsafe { CloseClipboard() };
        }
    }

    fn read_null_terminated_utf16(units: &[u16]) -> clipboard_rs::Result<String> {
        let len = units
            .iter()
            .position(|unit| *unit == 0)
            .ok_or("CF_UNICODETEXT is not terminated within global memory")?;
        Ok(String::from_utf16_lossy(&units[..len]))
    }

    unsafe fn read_null_terminated_bytes(
        global: HGLOBAL,
        ptr: *const u8,
    ) -> clipboard_rs::Result<Vec<u8>> {
        let size = unsafe { GlobalSize(global) };
        if size == 0 || size > isize::MAX as usize {
            return Err("CF_TEXT has invalid global memory size".into());
        }

        let bytes = unsafe { std::slice::from_raw_parts(ptr, size) };
        let len = bytes
            .iter()
            .position(|byte| *byte == 0)
            .unwrap_or(bytes.len());
        Ok(bytes[..len].to_vec())
    }

    #[cfg(test)]
    mod tests {
        #[test]
        fn decodes_accented_unicode_text() {
            let mut units: Vec<u16> = "áéíóú, hola".encode_utf16().collect();
            units.push(0);
            let decoded = super::read_null_terminated_utf16(&units).expect("utf16 should decode");

            assert_eq!(decoded, "áéíóú, hola");
        }

        #[test]
        fn rejects_unterminated_utf16_without_reading_past_allocation() {
            assert!(super::read_null_terminated_utf16(&[]).is_err());
            assert!(super::read_null_terminated_utf16(&[65, 66]).is_err());
            assert_eq!(
                super::read_null_terminated_utf16(&[65, 0, 66]).unwrap(),
                "A"
            );
        }

        #[test]
        fn detects_utf8_as_oem_mojibake() {
            assert!(super::looks_like_utf8_mojibake("├í├®├¡"));
            assert!(!super::looks_like_utf8_mojibake("áéí"));
        }
    }
}

fn capture_context_from_probe(
    source_kind: &str,
    probe_result: &Result<crate::clipboard_probe::ClipboardProbe, String>,
) -> CaptureContext {
    let foreground = crate::window_focus::foreground_window_snapshot();
    let probe = probe_result.as_ref().ok();
    CaptureContext {
        source_kind: source_kind.to_string(),
        source_app_name: foreground
            .as_ref()
            .and_then(|window| window.process_name.clone()),
        source_app_path: foreground
            .as_ref()
            .and_then(|window| window.process_path.clone()),
        source_process_id: foreground
            .as_ref()
            .and_then(|window| window.process_id.map(i64::from)),
        source_window_id: foreground.as_ref().map(|window| window.window_id as i64),
        source_window_title: foreground.as_ref().and_then(|window| window.title.clone()),
        clipboard_platform: probe.map(|probe| probe.platform.to_string()),
        clipboard_sequence_number: probe.and_then(|probe| probe.sequence_number.map(i64::from)),
        clipboard_format_count: probe.map(|probe| i64::from(probe.format_count)),
        clipboard_formats: probe
            .map(|probe| {
                probe
                    .formats
                    .iter()
                    .map(|format| CaptureFormatContext {
                        id: format.id,
                        name: format.name.clone(),
                        kind: format!("{:?}", format.kind).to_ascii_lowercase(),
                        handle_size_bytes: format.handle_size_bytes.map(|value| value as i64),
                    })
                    .collect()
            })
            .unwrap_or_default(),
    }
}

fn record_candidate(
    state: &Arc<Mutex<ClipboardCaptureState>>,
    hash: String,
    probe_result: Result<crate::clipboard_probe::ClipboardProbe, String>,
    preview: Option<TextPreview>,
    captured_outcome: CaptureOutcome,
) -> CaptureOutcome {
    let mut state = state.lock().expect("clipboard state mutex poisoned");
    let duplicate = state.last_hash.as_ref() == Some(&hash);

    if duplicate {
        state.ignored_duplicate_count += 1;
        push_event(
            &mut state,
            CaptureOutcome::IgnoredDuplicateOrCoalesced,
            probe_result,
            preview,
        );
        return CaptureOutcome::IgnoredDuplicateOrCoalesced;
    }

    state.last_hash = Some(hash);
    state.captured_count += 1;
    if matches!(captured_outcome, CaptureOutcome::CapturedImage) {
        state.captured_image_count += 1;
    }
    push_event(&mut state, captured_outcome.clone(), probe_result, preview);
    captured_outcome
}
fn record_forced_candidate(
    state: &Arc<Mutex<ClipboardCaptureState>>,
    hash: String,
    probe_result: Result<crate::clipboard_probe::ClipboardProbe, String>,
    preview: Option<TextPreview>,
    outcome: CaptureOutcome,
) -> CaptureOutcome {
    let mut state = state.lock().expect("clipboard state mutex poisoned");
    state.last_hash = Some(hash);
    state.captured_count += 1;
    if matches!(outcome, CaptureOutcome::CapturedImage) {
        state.captured_image_count += 1;
    }
    push_event(&mut state, outcome.clone(), probe_result, preview);
    outcome
}

fn record_self_write(
    state: &Arc<Mutex<ClipboardCaptureState>>,
    hash: String,
    probe_result: Result<crate::clipboard_probe::ClipboardProbe, String>,
    preview: Option<TextPreview>,
) {
    let mut state = state.lock().expect("clipboard state mutex poisoned");
    state.last_hash = Some(hash);
    state.self_write_suppressed_count += 1;
    push_event(
        &mut state,
        CaptureOutcome::SelfWriteSuppressed,
        probe_result,
        preview,
    );
}

fn record_event(
    state: &Arc<Mutex<ClipboardCaptureState>>,
    outcome: CaptureOutcome,
    probe_result: Result<crate::clipboard_probe::ClipboardProbe, String>,
    preview: Option<TextPreview>,
) {
    let mut state = state.lock().expect("clipboard state mutex poisoned");

    match &outcome {
        CaptureOutcome::IgnoredEmpty => state.ignored_empty_count += 1,
        CaptureOutcome::SelfWriteSuppressed => state.self_write_suppressed_count += 1,
        CaptureOutcome::TrustedTransientTransportSuppressed => {
            state.trusted_transient_transport_suppressed_count += 1;
        }
        CaptureOutcome::ReadError => state.read_error_count += 1,
        CaptureOutcome::CapturedText
        | CaptureOutcome::CapturedImage
        | CaptureOutcome::IgnoredDuplicateOrCoalesced => {}
    }

    push_event(&mut state, outcome, probe_result, preview);
}

fn note_image_with_text_skipped(state: &Arc<Mutex<ClipboardCaptureState>>) {
    let mut state = state.lock().expect("clipboard state mutex poisoned");
    state.ignored_image_with_text_count += 1;
}

fn push_event(
    state: &mut ClipboardCaptureState,
    outcome: CaptureOutcome,
    probe_result: Result<crate::clipboard_probe::ClipboardProbe, String>,
    preview: Option<TextPreview>,
) {
    state.event_count += 1;

    let (probe, probe_error) = match probe_result {
        Ok(probe) => (Some(probe), None),
        Err(error) => (None, Some(error)),
    };

    state.events.push_back(CaptureEvent {
        index: state.event_count,
        at_unix_ms: now_unix_ms(),
        outcome,
        has_probe: probe.is_some(),
        probe_error,
        probe,
        text_preview: preview.as_ref().map(|preview| preview.text.clone()),
        text_char_count: preview.map(|preview| preview.char_count),
    });

    while state.events.len() > MAX_CAPTURE_EVENTS {
        state.events.pop_front();
    }
}

struct TextPreview {
    text: String,
    char_count: usize,
}

fn preview_text(text: &str) -> String {
    let mut preview = String::new();
    for character in text.chars().take(MAX_TEXT_PREVIEW_CHARS) {
        preview.push(character);
    }
    preview
}

fn capture_stats(state: &ClipboardCaptureState) -> CaptureStats {
    CaptureStats {
        captured_count: state.captured_count,
        captured_image_count: state.captured_image_count,
        ignored_duplicate_count: state.ignored_duplicate_count,
        ignored_empty_count: state.ignored_empty_count,
        ignored_image_with_text_count: state.ignored_image_with_text_count,
        self_write_suppressed_count: state.self_write_suppressed_count,
        trusted_transient_transport_suppressed_count: state
            .trusted_transient_transport_suppressed_count,
        read_error_count: state.read_error_count,
        event_count: state.event_count,
    }
}

fn now_unix_ms() -> u128 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|duration| duration.as_millis())
        .unwrap_or_default()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn normalize_text_trims_and_normalizes_newlines() {
        assert_eq!(normalize_text("  one\r\ntwo  "), "one\ntwo");
    }

    #[test]
    fn retry_clipboard_operation_retries_until_success() {
        let mut attempts = 0;

        let result = retry_clipboard_operation(
            || {
                attempts += 1;
                if attempts < 3 {
                    Err("locked")
                } else {
                    Ok("ready")
                }
            },
            &[Duration::ZERO, Duration::ZERO],
        );

        assert_eq!(result, Ok("ready"));
        assert_eq!(attempts, 3);
    }

    #[test]
    fn record_candidate_ignores_consecutive_duplicates() {
        let state = Arc::new(Mutex::new(ClipboardCaptureState::default()));
        let first = hash_text("first");

        let empty_probe = || Err("test probe skipped".to_string());

        assert!(matches!(
            record_candidate(
                &state,
                first.clone(),
                empty_probe(),
                None,
                CaptureOutcome::CapturedText
            ),
            CaptureOutcome::CapturedText
        ));
        assert!(matches!(
            record_candidate(
                &state,
                first,
                empty_probe(),
                None,
                CaptureOutcome::CapturedText
            ),
            CaptureOutcome::IgnoredDuplicateOrCoalesced
        ));

        let state = state.lock().expect("clipboard state mutex poisoned");
        assert_eq!(state.captured_count, 1);
        assert_eq!(state.ignored_duplicate_count, 1);
        assert_eq!(state.event_count, 2);
    }

    #[test]
    fn transient_diagnostics_preserve_capture_state_and_do_not_include_content() {
        for has_image in [false, true] {
            let state = Arc::new(Mutex::new(ClipboardCaptureState {
                last_hash: Some("previous-external-copy".into()),
                ..Default::default()
            }));
            let probe = crate::clipboard_probe::ClipboardProbe {
                platform: "synthetic",
                sequence_number: Some(42),
                format_count: 2,
                has_text: !has_image,
                has_html: false,
                has_rtf: false,
                has_image,
                has_files: false,
                file_count: None,
                formats: Vec::new(),
                trusted_transient_transport: true,
            };
            record_event(
                &state,
                CaptureOutcome::TrustedTransientTransportSuppressed,
                Ok(probe),
                None,
            );
            let state = state.lock().unwrap();
            assert_eq!(state.last_hash.as_deref(), Some("previous-external-copy"));
            assert_eq!(state.captured_count, 0);
            assert_eq!(state.captured_image_count, 0);
            assert_eq!(state.ignored_duplicate_count, 0);
            assert_eq!(state.trusted_transient_transport_suppressed_count, 1);
            assert_eq!(state.event_count, 1);
            let event = state.events.back().unwrap();
            assert!(event.text_preview.is_none());
            assert!(event.text_char_count.is_none());
            assert!(matches!(
                event.outcome,
                CaptureOutcome::TrustedTransientTransportSuppressed
            ));
        }
    }

    #[test]
    fn capture_enabled_state_can_pause_and_resume_without_stopping_watcher() {
        let capture = ClipboardCapture {
            state: Arc::new(Mutex::new(ClipboardCaptureState::default())),
            enabled: Arc::new(AtomicBool::new(true)),
            pending_inbox: Arc::new(Mutex::new(None)),
        };

        assert!(capture.is_enabled());
        capture.set_enabled(false);
        assert!(!capture.is_enabled());
        capture.set_enabled(true);
        assert!(capture.is_enabled());
    }

    #[test]
    fn self_write_suppression_consumes_matching_hash_once() {
        let suppression = SelfWriteSuppression::default();
        let hash = hash_text("synthetic");

        suppression.suppress_hash(hash.clone());

        assert!(suppression.consume_if_matches(&hash));
        assert!(!suppression.consume_if_matches(&hash));
    }

    #[test]
    fn self_write_suppression_keeps_different_hash_pending() {
        let suppression = SelfWriteSuppression::default();
        let hash = hash_text("synthetic");

        suppression.suppress_hash(hash.clone());

        assert!(!suppression.consume_if_matches(&hash_text("other")));
        assert!(suppression.consume_if_matches(&hash));
    }

    #[test]
    fn captures_distinct_contents_in_a_burst_including_return_to_first() {
        let state = Arc::new(Mutex::new(ClipboardCaptureState::default()));
        for text in ["first", "second", "first"] {
            assert!(matches!(
                record_candidate(
                    &state,
                    hash_text(text),
                    Err("synthetic".into()),
                    None,
                    CaptureOutcome::CapturedText,
                ),
                CaptureOutcome::CapturedText
            ));
        }
    }

    #[test]
    fn suppression_tracks_multiple_writes_without_consuming_external_content() {
        let suppression = SelfWriteSuppression::default();
        suppression.suppress_hash("a".into());
        suppression.suppress_hash("b".into());
        assert!(!suppression.consume_if_matches("external"));
        assert!(suppression.consume_if_matches("a"));
        assert!(suppression.consume_if_matches("b"));
        assert!(!suppression.consume_if_matches("a"));
        suppression.suppress_hash("a".into());
        suppression.suppress_hash("a".into());
        suppression.clear_if_hash("a");
        assert!(suppression.consume_if_matches("a"));
        assert!(!suppression.consume_if_matches("a"));
    }

    #[test]
    fn external_copy_after_different_self_write_is_not_a_consecutive_duplicate() {
        let state = Arc::new(Mutex::new(ClipboardCaptureState::default()));
        record_candidate(
            &state,
            "a".into(),
            Err("synthetic".into()),
            None,
            CaptureOutcome::CapturedText,
        );
        record_self_write(&state, "b".into(), Err("synthetic".into()), None);
        assert!(matches!(
            record_candidate(
                &state,
                "a".into(),
                Err("synthetic".into()),
                None,
                CaptureOutcome::CapturedText
            ),
            CaptureOutcome::CapturedText
        ));
    }
}
