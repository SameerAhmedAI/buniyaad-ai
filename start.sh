#!/usr/bin/env bash
# Buniyaad AI: one-command start on macOS/Linux. First run sets everything up.
set -euo pipefail
cd "$(dirname "$0")"

[ -d .venv ] || python3 -m venv .venv
source .venv/bin/activate
python -c "import fastapi, google.genai" 2>/dev/null || pip install -r requirements.txt
[ -f .env ] || { cp .env.example .env; echo "Created .env - add your GEMINI_API_KEY for AI features."; }

if [ ! -f model/artifacts/bkt_params.json ]; then
  python -m data.generate_synthetic
  python -m model.bkt
fi
[ -f app/data/demo_class.json ] || python -m model.demo_class
python -m model.bundle

echo
echo "Teacher app: http://localhost:8000/app/"
echo "API docs:    http://localhost:8000/docs"
echo
exec uvicorn api.main:app --port 8000
