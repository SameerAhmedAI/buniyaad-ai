@echo off
REM Buniyaad AI: one-click start on Windows. First run sets everything up.
cd /d "%~dp0"

if not exist .venv (
    echo Creating virtual environment...
    python -m venv .venv || goto :error
)
call .venv\Scripts\activate.bat || goto :error

python -c "import fastapi, google.genai" 2>nul || (
    echo Installing dependencies...
    pip install -r requirements.txt || goto :error
)

if not exist .env (
    copy .env.example .env >nul
    echo Created .env - add your GEMINI_API_KEY to it for AI features.
)

if not exist model\artifacts\bkt_params.json (
    python -m data.generate_synthetic || goto :error
    python -m model.bkt || goto :error
)
if not exist app\data\demo_class.json python -m model.demo_class
python -m model.bundle || goto :error

echo.
echo Teacher app: http://localhost:8000/app/
echo API docs:    http://localhost:8000/docs
echo.
start "" http://localhost:8000/app/
uvicorn api.main:app --port 8000
goto :eof

:error
echo.
echo Setup failed. Check the message above.
pause
