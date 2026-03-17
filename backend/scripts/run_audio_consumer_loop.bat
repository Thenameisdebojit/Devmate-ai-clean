@echo off
REM Phase 2 Sprint 3 – run audio upload consumer in a loop (processes jobs every 30s)
set SCRIPT_DIR=%~dp0
set REPO_ROOT=%SCRIPT_DIR%..\..
cd /d "%REPO_ROOT%"
set PYTHONPATH=%CD%
set REDIS_URL=redis://localhost:6380/0
set S3_ENDPOINT=http://localhost:9001
set S3_ACCESS_KEY=kre_dev
set S3_SECRET_KEY=kre_dev_password
if "%UPLOAD_QUEUE_KEY%"=="" set UPLOAD_QUEUE_KEY=kre-general:upload:queue
if "%CHUNKS_QUEUE_KEY%"=="" set CHUNKS_QUEUE_KEY=kre-general:crawler:chunks
echo DevMate Audio Consumer – polling every 30s (Ctrl+C to stop)
:loop
python -m backend.services.upload_service.audio_processor --limit 50
timeout /t 30 /nobreak >nul
goto loop
