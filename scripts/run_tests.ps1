# AutoMix AI - Run Backend Test Suite
Write-Host "=== Running AutoMix AI Test Suite ===" -ForegroundColor Cyan
$backendDir = Join-Path $PSScriptRoot "..\backend"
Set-Location $backendDir

if (Test-Path ".\.venv\Scripts\Activate.ps1") {
    & ".\.venv\Scripts\Activate.ps1"
}

pytest -v
