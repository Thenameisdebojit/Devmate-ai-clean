@echo off
cd /d "%~dp0"
echo Starting DevMate v2.0...
echo.

REM Check if node_modules exists
if not exist "node_modules\" (
    echo Installing Node.js dependencies...
    call npm install
    echo.
)   

REM Check if Python dependencies are installed for autonomus-dev-agent
echo Checking Python dependencies for App Generator...
cd autonomus-dev-agent
python -c "import langchain_google_genai" >nul 2>&1
if errorlevel 1 (
    echo Python dependencies not found. Installing...
    python -m pip install --upgrade pip >nul 2>&1
    python -m pip install -r requirements.txt
    if errorlevel 1 (
        echo Failed to install Python dependencies. App Generator may not work.
        echo Please run manually: cd autonomus-dev-agent ^&^& pip install -r requirements.txt
    ) else (
        echo Python dependencies installed successfully.
    )
) else (
    echo Python dependencies are installed.
)
cd ..

REM Backend (KRE General): upload service, audio diarization + summary (Phase 2 Sprint 3)
echo Checking backend Python dependencies incl. pyannote for audio...
python -c "import fastapi, openai" >nul 2>&1
if errorlevel 1 (
    echo Installing backend dependencies...
    python -m pip install --upgrade pip >nul 2>&1
    python -m pip install -r backend\requirements.txt
    if errorlevel 1 (
        echo Backend install failed. Upload/audio pipeline may not work.
    ) else (
        echo Backend dependencies installed.
    )
) else (
    python -c "import pyannote.audio" >nul 2>&1
    if errorlevel 1 (
        echo Installing audio dependencies pyannote...
        python -m pip install -r backend\requirements.txt
    )
    echo Backend dependencies OK.
)

REM Start Docker Compose (Redis, MinIO, etc.) in background so startup is not blocked
where docker >nul 2>&1
if not errorlevel 1 (
    echo Starting Docker services Redis, MinIO... in background.
    echo First run may take 1-2 min to pull images. App will start without waiting.
    start "DevMate Docker" cmd /k "cd /d "%~dp0" && docker compose -f docker-compose.dev.yml up -d && echo. && echo Docker services ready. && pause"
    timeout /t 2 /nobreak >nul
) else (
    echo Docker not found. Ensure Redis localhost:6380 and MinIO localhost:9001 for upload/audio.
)

REM Start Upload API and Audio Consumer in separate windows (Phase 2 Sprint 3)
echo Starting Upload API port 8000...
start "DevMate Upload API" cmd /k "call backend\scripts\run_upload_api.bat"
timeout /t 2 /nobreak >nul
echo Starting Audio Consumer polling queue...
start "DevMate Audio Consumer" cmd /k "call backend\scripts\run_audio_consumer_loop.bat"
timeout /t 2 /nobreak >nul
echo Starting PDF Consumer polling queue...
start "DevMate PDF Consumer" cmd /k "call backend\scripts\run_pdf_consumer_loop.bat"
timeout /t 2 /nobreak >nul
echo Starting Image Consumer polling queue...
start "DevMate Image Consumer" cmd /k "call backend\scripts\run_image_consumer_loop.bat"

REM Env for Next.js: same Redis as backend, upload service URL
if "%REDIS_URL%"=="" set REDIS_URL=redis://localhost:6380/0
if "%UPLOAD_SERVICE_URL%"=="" set UPLOAD_SERVICE_URL=http://localhost:8000

echo.
REM Start the development server
echo Starting Next.js server on port 5000...
npm run dev
