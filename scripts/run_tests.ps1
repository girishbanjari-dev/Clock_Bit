# AutoMix AI - Run every check: backend tests, then frontend lint, tests and build
$failed = @()

function Invoke-Check([string]$Name, [string]$Folder, [scriptblock]$Command) {
    Write-Host "=== $Name ===" -ForegroundColor Cyan
    Push-Location (Join-Path $PSScriptRoot "..\$Folder")
    try {
        & $Command
        if ($LASTEXITCODE -ne 0) { $script:failed += $Name }
    } finally {
        Pop-Location
    }
}

Invoke-Check "Backend tests" "backend" { & ".\.venv\Scripts\python.exe" -m pytest -q }
Invoke-Check "Frontend lint" "frontend" { npm run lint }
Invoke-Check "Frontend tests" "frontend" { npm test }
Invoke-Check "Frontend build" "frontend" { npm run build }

if ($failed.Count -gt 0) {
    Write-Host "Failed: $($failed -join ', ')" -ForegroundColor Red
    exit 1
}
Write-Host "All checks passed." -ForegroundColor Green
