# Rebuilds speech\bin\FnhSpeech.exe from FnhSpeech.cs with the C# compiler that
# ships with Windows (.NET Framework 4.x), so no toolchain needs installing.
$ErrorActionPreference = 'Stop'
$csc = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
# winexe: no console window may ever flash up over the game.
& $csc /nologo /target:winexe /platform:x64 /optimize+ /warnaserror+ `
    "/out:$PSScriptRoot\bin\FnhSpeech.exe" "$PSScriptRoot\FnhSpeech.cs"
if ($LASTEXITCODE -ne 0) { throw 'Build failed.' }
Write-Host 'Built speech\bin\FnhSpeech.exe'
