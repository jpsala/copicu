# Synthetic benchmark only: never reads Copicu, the screen, or the clipboard.
param(
    [string]$Engine = "$env:ProgramFiles\Tesseract-OCR\tesseract.exe",
    [string]$DataDirectory,
    [ValidateSet('eng', 'spa', 'eng+spa', 'spa+eng')][string]$Languages,
    [ValidateRange(1, 20)][int]$Repeats = 3
)

$ErrorActionPreference = 'Stop'
$Engine = (Resolve-Path -LiteralPath $Engine).ProviderPath
$dataArgs = if ($DataDirectory) { @('--tessdata-dir', (Resolve-Path -LiteralPath $DataDirectory).ProviderPath) }
Add-Type -AssemblyName System.Drawing

function Invoke-Engine([string[]]$Arguments, [string]$InputPng) {
    $info = [System.Diagnostics.ProcessStartInfo]::new($Engine)
    $info.UseShellExecute = $false
    $info.CreateNoWindow = $true
    $info.RedirectStandardInput = [bool]$InputPng
    $info.Environment['OMP_THREAD_LIMIT'] = '2'
    $info.RedirectStandardOutput = $true
    $info.RedirectStandardError = $true
    $info.StandardOutputEncoding = [System.Text.Encoding]::UTF8
    $info.StandardErrorEncoding = [System.Text.Encoding]::UTF8
    foreach ($arg in $Arguments) { $info.ArgumentList.Add($arg) }
    $clock = [System.Diagnostics.Stopwatch]::StartNew()
    $process = [System.Diagnostics.Process]::Start($info)
    try {
        $stdout = $process.StandardOutput.ReadToEndAsync()
        $stderr = $process.StandardError.ReadToEndAsync()
        if ($InputPng) {
            $pngBytes = [System.IO.File]::ReadAllBytes($InputPng)
            $process.StandardInput.BaseStream.Write($pngBytes, 0, $pngBytes.Length)
            $process.StandardInput.Close()
        }
        if (-not $process.WaitForExit(10000)) {
            $process.Kill($true)
            $process.WaitForExit()
            throw 'Tesseract exceeded 10 s'
        }
        $clock.Stop()
        if ($process.ExitCode -ne 0) { throw "Tesseract failed: $($stderr.GetAwaiter().GetResult())" }
        [pscustomobject]@{ Text = $stdout.GetAwaiter().GetResult(); Ms = $clock.ElapsedMilliseconds }
    } finally { $process.Dispose() }
}

function Write-Fixture($Case, [string]$Path) {
    $bmp = [System.Drawing.Bitmap]::new(760, 110)
    $graphics = [System.Drawing.Graphics]::FromImage($bmp)
    $font = [System.Drawing.Font]::new('Segoe UI', $Case.Pixels, [System.Drawing.GraphicsUnit]::Pixel)
    try {
        $graphics.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit
        $graphics.Clear($(if ($Case.Dark) { [System.Drawing.Color]::FromArgb(32, 33, 36) } else { [System.Drawing.Color]::White }))
        $brush = if ($Case.Dark) { [System.Drawing.Brushes]::White } else { [System.Drawing.Brushes]::Black }
        $graphics.DrawString($Case.Text, $font, $brush, [single]12, [single]14)
        $bmp.Save($Path, [System.Drawing.Imaging.ImageFormat]::Png)
    } finally {
        $font.Dispose()
        $graphics.Dispose()
        $bmp.Dispose()
    }
}

function Normalize-Whitespace([string]$Text) { ($Text -replace '\s+', ' ').Trim() }

$installedLanguages = (Invoke-Engine -Arguments ($dataArgs + @('--list-langs'))).Text -split '\r?\n'
$requiredLanguages = if ($Languages) { $Languages -split '\+' } else { @('eng') }
foreach ($requiredLanguage in $requiredLanguages) {
    if ($installedLanguages -cnotcontains $requiredLanguage) { throw "Missing Tesseract language: $requiredLanguage." }
}
$cases = @(
    @{ Name = 'english-light-18px'; Pixels = 18; Dark = $false; Lang = 'eng'; Text = "Invoice number: INV-50279`nTotal due: 123.45 USD" },
    @{ Name = 'english-dark-13px'; Pixels = 13; Dark = $true; Lang = 'eng'; Text = "Build completed with 0 errors`nTicket: OCR-1028" },
    @{ Name = 'mixed-dark-11px'; Pixels = 11; Dark = $true; Lang = 'eng+spa'; Text = "Importe total: 987,65 EUR`nShipment 0O1I — revisión 42" },
    @{ Name = 'spanish-light-18px'; Pixels = 18; Dark = $false; Lang = 'spa'; Text = "Información de facturación`nNúmero de envío: 654321" }
)
$scratch = [System.IO.Directory]::CreateTempSubdirectory('copicu-ocr-')
try {
    $results = foreach ($case in $cases) {
        $png = Join-Path $scratch.FullName "$($case.Name).png"
        Write-Fixture $case $png
        $lang = if ($Languages) { $Languages } elseif ($installedLanguages -ccontains 'spa') { $case.Lang } else { 'eng' }
        $runs = @(for ($i = 0; $i -lt $Repeats; $i++) {
            Invoke-Engine -Arguments (@('stdin', 'stdout', '-l', $lang) + $dataArgs) -InputPng $png
        })
        $expected = Normalize-Whitespace $case.Text
        $matchesExactly = @($runs | Where-Object { (Normalize-Whitespace $_.Text) -ceq $expected }).Count
        [pscustomobject]@{
            Case = $case.Name; RequestedLanguage = $case.Lang; TestedLanguage = $lang
            Exact = $matchesExactly; Runs = $Repeats; Milliseconds = @($runs.Ms)
            Expected = $expected; FirstResult = Normalize-Whitespace $runs[0].Text
        }
    }
    $results | ConvertTo-Json -Depth 4 -AsArray -EscapeHandling EscapeNonAscii
} finally { $scratch.Delete($true) }
