#!/usr/bin/env bash
# One-time setup for running Fetch locally on Linux.
set -e

echo ""
echo "🎬 Fetch — Local Setup"
echo "======================"
echo ""

# Detect package manager
if command -v apt &>/dev/null; then
  PM="apt"
elif command -v dnf &>/dev/null; then
  PM="dnf"
elif command -v pacman &>/dev/null; then
  PM="pacman"
else
  echo "❌ Couldn't detect your package manager. Install python3, python3-pip, nodejs, npm, ffmpeg manually."
  exit 1
fi

echo "📦 Installing system packages (you may be asked for your password)..."
case "$PM" in
  apt)    sudo apt update && sudo apt install -y python3 python3-pip python3-venv nodejs npm ffmpeg ;;
  dnf)    sudo dnf install -y python3 python3-pip nodejs npm ffmpeg ;;
  pacman) sudo pacman -Syu --noconfirm python python-pip nodejs npm ffmpeg ;;
esac

echo ""
echo "🐍 Setting up Python backend..."
cd "$(dirname "$0")/backend"
python3 -m venv .venv
source .venv/bin/activate
pip install --upgrade pip --quiet
pip install -r requirements.txt --quiet
deactivate
cd ..

echo ""
echo "📦 Setting up Node frontend..."
cd frontend
npm install --silent --no-audit --no-fund
# Local frontend should point at local backend
echo "NEXT_PUBLIC_API_URL=http://localhost:8000" > .env.local
cd ..

echo ""
echo "✅ All done!"
echo ""
echo "👉 To start the app, run:"
echo "   ./run-local.sh"
echo ""
