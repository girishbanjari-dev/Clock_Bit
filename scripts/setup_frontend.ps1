# AutoMix AI - Frontend Setup Script
Write-Host "=== Setting up AutoMix AI Frontend ===" -ForegroundColor Cyan

$frontendDir = Join-Path $PSScriptRoot "..\frontend"
Set-Location $frontendDir

Write-Host "Installing npm dependencies..." -ForegroundColor Yellow
npm install

Write-Host "Verifying frontend build..." -ForegroundColor Yellow
npm run build

Write-Host "=== Frontend setup complete! ===" -ForegroundColor Green
Write-Host "To start the frontend dev server run: npm run dev"
