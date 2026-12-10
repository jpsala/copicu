# Starts a separate Copicu profile. Like any capturing Copicu instance, it reads the Windows clipboard.
param([switch]$Spanish)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '../..')).ProviderPath
$pilotPaths = @('src-tauri/target/debug/copicu.exe', 'src-tauri/target/x86_64-pc-windows-gnu/debug/copicu.exe') |
    ForEach-Object { Join-Path $root $_ }
$pilotImage = $pilotPaths | ForEach-Object { Get-Item -LiteralPath $_ -ErrorAction SilentlyContinue } |
    Sort-Object LastWriteTimeUtc -Descending | Select-Object -First 1
if (-not $pilotImage) {
    throw 'Pilot binary not built. From the repo run: npm exec --offline -- tauri build --debug --no-bundle'
}
$exe = $pilotImage.FullName
$runningPilot = Get-Process -Name copicu -ErrorAction SilentlyContinue |
    Where-Object { $_.Path -and $pilotPaths -contains $_.Path } | Select-Object -First 1
if ($runningPilot) {
    throw "A Copicu development binary is already running (PID $($runningPilot.Id): $($runningPilot.Path)). Exit that instance before opening the OCR pilot again. Leave the installed Copicu alone."
}
$programs = if ($env:ProgramW6432) { $env:ProgramW6432 } else { $env:ProgramFiles }
$tesseract = Join-Path $programs 'Tesseract-OCR'
$english = Join-Path $tesseract 'tessdata/eng.traineddata'
if (-not (Test-Path -LiteralPath (Join-Path $tesseract 'tesseract.exe') -PathType Leaf) -or
    -not (Test-Path -LiteralPath $english -PathType Leaf)) {
    throw 'This pilot needs Tesseract with English data in Program Files\Tesseract-OCR.'
}

$profile = Join-Path $root '.codex-run/ocr-pilot'
$launch = [System.Diagnostics.ProcessStartInfo]::new($exe)
$launch.UseShellExecute = $false
$launch.WorkingDirectory = Split-Path -Parent $exe
$launch.Environment['COPICU_APP_DATA_DIR'] = Join-Path $profile 'app-data'
$launch.Environment['COPICU_SCRIPTS_DIR'] = Join-Path $profile 'scripts'
$launch.Environment['WEBVIEW2_USER_DATA_FOLDER'] = Join-Path $profile 'webview'
$launch.Environment['COPICU_GLOBAL_SHORTCUT'] = 'Ctrl+Shift+.'
$launch.Environment.Remove('COPICU_OCR_TESSDATA_DIR') | Out-Null
if ($Spanish -and -not (Test-Path -LiteralPath (Join-Path $tesseract 'tessdata/spa.traineddata') -PathType Leaf)) {
    # Only -Spanish opts into a GET of a public model. Do not modify Program Files.
    $tessdata = Join-Path $profile 'tessdata'
    New-Item -ItemType Directory -Force -Path $tessdata | Out-Null
    $spa = Join-Path $tessdata 'spa.traineddata'
    $hash = '6f2e04d02774a18f01bed44b1111f2cd7f3ba7ac9dc4373cd3f898a40ea6b464'
    if (-not (Test-Path -LiteralPath $spa -PathType Leaf) -or (Get-FileHash -LiteralPath $spa -Algorithm SHA256).Hash -ne $hash) {
        $staging = Join-Path $tessdata ('spa-' + [Guid]::NewGuid().ToString('N') + '.tmp')
        try {
            Invoke-WebRequest -Uri 'https://raw.githubusercontent.com/tesseract-ocr/tessdata_fast/4.1.0/spa.traineddata' -OutFile $staging -TimeoutSec 30
            if ((Get-FileHash -LiteralPath $staging -Algorithm SHA256).Hash -ne $hash) {
                throw 'Spanish model verification failed. Copicu was not started.'
            }
            Move-Item -LiteralPath $staging -Destination $spa -Force
        } finally {
            if (Test-Path -LiteralPath $staging) { Remove-Item -LiteralPath $staging }
        }
    }
    Copy-Item -LiteralPath $english -Destination (Join-Path $tessdata 'eng.traineddata') -Force
    $launch.Environment['COPICU_OCR_TESSDATA_DIR'] = $tessdata
}

$process = [System.Diagnostics.Process]::Start($launch)
try {
    if ($process.WaitForExit(1500)) {
        throw "The OCR pilot exited at startup (code $($process.ExitCode)). Its shortcut will not work."
    }
    Write-Host "Copicu OCR pilot started (PID $($process.Id)). Open it with Ctrl+Shift+. or click its tray icon."
    Write-Host "Pilot data: $profile. Capture uses the desktop clipboard, not a separate clipboard."
} finally { $process.Dispose() }
