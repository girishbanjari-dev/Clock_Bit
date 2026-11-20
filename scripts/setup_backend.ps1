# AutoMix AI - Backend Setup Script
Write-Host "=== Setting up AutoMix AI Backend ===" -ForegroundColor Cyan

$backendDir = Join-Path $PSScriptRoot "..\backend"
Set-Location $backendDir

if (-not (Test-Path ".venv")) {
    Write-Host "Creating Python virtual environment..." -ForegroundColor Yellow
    python -m venv .venv
}

Write-Host "Activating virtual environment..." -ForegroundColor Yellow
& ".\.venv\Scripts\Activate.ps1"

Write-Host "Upgrading pip..." -ForegroundColor Yellow
python -m pip install --upgrade pip

Write-Host "Installing backend dependencies..." -ForegroundColor Yellow
pip install -r requirements.txt

Write-Host "Initializing SQLite database..." -ForegroundColor Yellow
python -c "from app.database.connection import init_db; init_db()"

Write-Host "=== Backend setup complete! ===" -ForegroundColor Green
Write-Host "To start the backend server run: .\.venv\Scripts\Activate.ps1 ; uvicorn app.main:app --reload --port 8000"
