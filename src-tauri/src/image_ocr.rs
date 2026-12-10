//! Local OCR shared by manual actions and the bounded post-capture queue.
use std::{
    io::{Read, Write},
    path::PathBuf,
    process::{Command, Stdio},
    sync::{Condvar, Mutex},
    thread,
    time::{Duration, Instant},
};

use crate::storage::AppStorage;

pub(crate) const MAX_TEXT_BYTES: usize = 128 * 1024;
const MAX_IMAGE_BYTES: usize = 32 * 1024 * 1024;
const TIMEOUT: Duration = Duration::from_secs(10);
#[derive(Default)]
struct EngineState {
    running: bool,
    manual_waiting: bool,
}

static ENGINE_STATE: Mutex<EngineState> = Mutex::new(EngineState { running: false, manual_waiting: false });
static ENGINE_READY: Condvar = Condvar::new();

struct EngineTurn;

impl EngineTurn {
    fn acquire(manual: bool) -> Result<Self, String> {
        let mut state = ENGINE_STATE.lock().map_err(|_| "Local OCR worker is unavailable.")?;
        if manual {
            if state.manual_waiting {
                return Err("A manual OCR request is already waiting.".into());
            }
            state.manual_waiting = true;
        }
        state = ENGINE_READY
            .wait_while(state, |s| s.running || (!manual && s.manual_waiting))
            .map_err(|_| "Local OCR worker is unavailable.")?;
        if manual {
            state.manual_waiting = false;
        }
        state.running = true;
        Ok(Self)
    }
}

impl Drop for EngineTurn {
    fn drop(&mut self) {
        if let Ok(mut state) = ENGINE_STATE.lock() {
            state.running = false;
            ENGINE_READY.notify_all();
        }
    }
}

pub(crate) struct OcrOutput {
    pub text: String,
    pub english_only: bool,
}

pub(crate) fn availability_error() -> Option<String> {
    installed_engine().err()
}

pub(crate) fn extract_for_item(storage: &AppStorage, id: i64) -> Result<OcrOutput, String> {
    let _turn = EngineTurn::acquire(true)?;
    recognize_item(storage, id, false)?.ok_or_else(|| "Image OCR was not run.".to_string())
}

pub(crate) fn extract_after_capture(storage: &AppStorage, id: i64) -> Result<bool, String> {
    let _turn = EngineTurn::acquire(false)?;
    if !storage.image_auto_ocr_enabled()? || storage.image_ocr_text(id)?.is_some() {
        return Ok(false);
    }
    Ok(recognize_item(storage, id, true)?.is_some())
}

fn recognize_item(storage: &AppStorage, id: i64, automatic: bool) -> Result<Option<OcrOutput>, String> {
    let item = storage.get_item(id)?;
    if item.content_kind() != "image" {
        return Err("Local OCR requires an image item.".into());
    }
    let engine = installed_engine()?;
    let png = storage.read_blob_for_item_up_to(&item, MAX_IMAGE_BYTES)?;
    let text = engine.recognize(png)?;
    if automatic && !storage.image_auto_ocr_enabled()? {
        return Ok(None);
    }
    storage.save_image_ocr_text(&item, &text)?;
    Ok(Some(OcrOutput { text, english_only: engine.languages == "eng" }))
}

struct Tesseract {
    exe: PathBuf,
    data: PathBuf,
    languages: &'static str,
}

fn installed_engine() -> Result<Tesseract, String> {
    let programs = std::env::var_os("ProgramW6432")
        .or_else(|| std::env::var_os("ProgramFiles"))
        .map(PathBuf::from)
        .filter(|path| path.is_absolute())
        .ok_or("Windows Program Files directory is unavailable.")?;
    let home = programs.join("Tesseract-OCR");
    let exe = home.join("tesseract.exe");
    if !exe.is_file() {
        return Err("Local OCR needs Tesseract in Program Files\\Tesseract-OCR.".into());
    }
    // Optional pilot model directory. Never resolve an executable via PATH or an item value.
    let data = std::env::var_os("COPICU_OCR_TESSDATA_DIR")
        .map(PathBuf::from)
        .unwrap_or_else(|| home.join("tessdata"));
    let languages = match (
        data.is_absolute() && data.join("eng.traineddata").is_file(),
        data.is_absolute() && data.join("spa.traineddata").is_file(),
    ) {
        (true, true) => "eng+spa",
        (true, false) => "eng",
        _ => return Err("Local OCR needs eng.traineddata in the Tesseract model folder.".into()),
    };
    Ok(Tesseract { exe, data, languages })
}

impl Tesseract {
    fn recognize(&self, png: Vec<u8>) -> Result<String, String> {
        let mut command = Command::new(&self.exe);
        command
            .args(["stdin", "stdout", "-l", self.languages, "--tessdata-dir"])
            .arg(&self.data)
            .current_dir(self.exe.parent().expect("absolute executable path"))
            .env("OMP_THREAD_LIMIT", "2")
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::null());
        #[cfg(windows)]
        {
            use std::os::windows::process::CommandExt;
            command.creation_flags(0x08000000); // CREATE_NO_WINDOW
        }
        let mut child = command.spawn().map_err(|_| "Could not start local OCR.")?;
        // Drain both pipes concurrently: a large image must not block the deadline,
        // and the child must be able to produce output while stdin is being written.
        let mut input = child.stdin.take().expect("piped stdin");
        let output = child.stdout.take().expect("piped stdout");
        let writer = thread::spawn(move || input.write_all(&png));
        let reader = thread::spawn(move || {
            let mut bytes = Vec::new();
            output.take((MAX_TEXT_BYTES + 1) as u64).read_to_end(&mut bytes)?;
            Ok::<_, std::io::Error>(bytes)
        });
        let started = Instant::now();
        let status = loop {
            match child.try_wait() {
                Ok(Some(status)) => break Ok(status),
                Ok(None) if started.elapsed() < TIMEOUT => thread::sleep(Duration::from_millis(20)),
                state => {
                    let _ = child.kill();
                    let _ = child.wait();
                    break Err(if state.is_ok() {
                        "Local OCR timed out after 10 seconds."
                    } else {
                        "Could not wait for local OCR."
                    });
                }
            }
        };
        let written = writer.join();
        let bytes = reader
            .join()
            .ok()
            .and_then(Result::ok)
            .ok_or("Could not read local OCR output.")?;
        let status = status?;
        if bytes.len() > MAX_TEXT_BYTES {
            return Err("Local OCR output is too large to save.".into());
        }
        if !status.success() || !matches!(written, Ok(Ok(()))) {
            return Err("Local OCR could not read the image. Check the Tesseract installation and language files.".into());
        }
        decode_output(bytes)
    }
}

fn decode_output(bytes: Vec<u8>) -> Result<String, String> {
    let output = String::from_utf8(bytes).map_err(|_| "Local OCR returned invalid UTF-8.")?;
    let text = output.trim_matches(|c: char| c.is_whitespace() || c == '\u{feff}');
    if text.is_empty() || text.contains('\0') {
        return Err("No readable text found. The saved OCR result was not changed.".into());
    }
    Ok(text.replace("\r\n", "\n"))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn image_ocr_preserves_accents_and_rejects_empty_or_invalid_text() {
        assert_eq!(decode_output("  Número\r\n0012\r\n\u{c}".as_bytes().to_vec()).unwrap(), "Número\n0012");
        assert!(decode_output(b" \n\x0c ".to_vec()).is_err());
        assert!(decode_output(b"\xff".to_vec()).is_err());
        assert!(decode_output(b"a\0b".to_vec()).is_err());
    }
}
