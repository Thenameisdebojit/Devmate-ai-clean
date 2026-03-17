@echo off
REM Phase 2 Sprint 3 – run General domain upload API (FastAPI)
set SCRIPT_DIR=%~dp0
set REPO_ROOT=%SCRIPT_DIR%..\..
cd /d "%REPO_ROOT%"
set PYTHONPATH=%CD%
set REDIS_URL=redis://localhost:6380/0
set S3_ENDPOINT=http://localhost:9001
set S3_ACCESS_KEY=kre_dev
set S3_SECRET_KEY=kre_dev_password
echo DevMate Upload API – http://127.0.0.1:8000
python -m uvicorn backend.services.upload_service.app:app --host 127.0.0.1 --port 8000
