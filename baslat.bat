@echo off
title StreamerChatHub
setlocal
cd /d "%~dp0"

where node >nul 2>&1
if errorlevel 1 (
  echo [HATA] Node.js bulunamadi.
  echo Lutfen https://nodejs.org adresinden Node.js LTS surumunu kurun.
  pause
  exit /b 1
)

where npm >nul 2>&1
if errorlevel 1 (
  echo [HATA] npm bulunamadi. Lutfen Node.js kurulumunu yenileyin.
  pause
  exit /b 1
)

if not exist "node_modules\.bin\vite.cmd" (
  echo Ilk kurulum yapiliyor, lutfen bekleyin...
  call npm install
  if errorlevel 1 (
    echo.
    echo [HATA] Bagimlilik kurulumu basarisiz oldu.
    pause
    exit /b 1
  )
)

if not exist "dist\index.html" goto :build
if not exist "dist\server.mjs" goto :build
goto :run

:build
echo Uygulama derleniyor, lutfen bekleyin...
call npm run build
if errorlevel 1 (
  echo.
  echo [HATA] Uygulama derlenemedi.
  pause
  exit /b 1
)

:run
echo StreamerChatHub baslatiliyor (http://localhost:3000)...
echo Kapatmak icin bu pencereyi kapatabilir veya Ctrl+C tusuna basabilirsiniz.
node dist\server.mjs --prod --open
if errorlevel 1 (
  echo.
  echo [HATA] Sunucu durduruldu veya baslatilamadi.
  pause
  exit /b 1
)
