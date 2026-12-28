. "$PSScriptRoot\_lib.ps1"

Write-Host "=== Fear & Hunger - Screen Reader Accessibility - DEV Installer ==="
Write-Host ""

$RepoRoot  = Split-Path $PSScriptRoot -Parent
$PluginSrc = Join-Path $RepoRoot 'plugins'
$game      = Join-Path $RepoRoot 'Fear & Hunger'

if (-not (Test-Path -LiteralPath $PluginSrc)) {
    Write-Err "Cannot find the 'plugins' folder next to the installer."
    exit 1
}

$SpeechSrc = Join-Path (Split-Path $PSScriptRoot -Parent) 'speech\bin'
if (-not (Test-Path -LiteralPath (Join-Path $SpeechSrc 'FnhSpeech.exe'))) {
    Write-Err "Cannot find the 'speech' folder next to the installer. Unzip the whole download first."
    exit 1
}

try {
    Write-Step "Looking for the local dev game copy..."
    if (-not (Test-Path -LiteralPath (Join-Path $game 'www\js\plugins.js'))) {
        throw "No dev game copy found at '$game'. Expected a 'Fear & Hunger' folder (with a 'www' subfolder) next to the repo."
    }
    Write-Ok "Found dev game at: $game"
    Assert-GameClosed $game

    $pluginsDir = Join-Path $game 'www\js\plugins'
    $pluginsJs  = Join-Path $game 'www\js\plugins.js'
    $backup     = "$pluginsJs.a11y-bak"

    $names = Get-ModPluginNames $PluginSrc
    Write-Step ("Installing " + $names.Count + " plugins...")

    if (-not (Test-Path -LiteralPath $backup)) {
        Copy-Item -LiteralPath $pluginsJs -Destination $backup -Force
        Write-Ok "Saved a backup: plugins.js.a11y-bak"
    }

    Copy-Item -Path (Join-Path $PluginSrc '*.js') -Destination $pluginsDir -Force
    Write-Ok "Copied plugin files."

    Install-SpeechHelper -Source $SpeechSrc -Game $game
    Write-Ok "Copied the speech helper (Prism)."

    # The plugin logs everything it speaks, but only if this file exists.
    $speechLog = Join-Path (Get-SpeechFolder $game) 'speech.log'
    if (-not (Test-Path -LiteralPath $speechLog)) { New-Item -ItemType File -Path $speechLog | Out-Null }
    Write-Ok "Speech log enabled: $speechLog"

    $res = Add-PluginsToList -PluginsJsPath $pluginsJs -Names $names
    if ($res -eq 'already') { Write-Ok "Plugins were already registered." }
    else { Write-Ok "Registered plugins in plugins.js." }

    Write-Host ""
    Write-Host "SUCCESS. Launch the dev copy of Fear & Hunger with your screen reader running."
}
catch {
    Write-Host ""
    Write-Err $_.Exception.Message
    Write-Host "Nothing was changed permanently; you can try again."
    exit 1
}
