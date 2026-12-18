#!/usr/bin/env bash
# Regenerates every diagram (LLD v1, flow maps, banner, HLD) and renders them to PNG at 2x.
# Adaptado para rodar também no Windows (Git Bash): acha o Python e o Chrome e usa caminhos C:/...
set -euo pipefail
cd "$(dirname "$0")/.."
PY="${PYTHON:-}"
if [ -z "$PY" ]; then for c in python3 python; do if "$c" -c "" 2>/dev/null; then PY="$c"; break; fi; done; fi
if [ -z "${CHROME:-}" ]; then
  for c in "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" "/c/Program Files/Google/Chrome/Application/chrome.exe" \
           "/c/Program Files (x86)/Google/Chrome/Application/chrome.exe" "/c/Program Files (x86)/Microsoft/Edge/Application/msedge.exe" \
           "$(command -v google-chrome 2>/dev/null || true)" "$(command -v chromium 2>/dev/null || true)"; do
    if [ -n "$c" ] && [ -x "$c" ]; then CHROME="$c"; break; fi
  done
fi
# Caminho absoluto no formato do sistema: C:/... no Git Bash, /... no resto.
HERE="$(pwd -W 2>/dev/null || pwd)"
shot() { "$CHROME" --headless=new --disable-gpu --hide-scrollbars --force-device-scale-factor=2 --virtual-time-budget=4000 --window-size="$2,$3" --screenshot="$HERE/$4" "file:///${HERE#/}/$1" 2>/dev/null; }
size() { "$PY" -c "import re,sys;m=re.search(r'viewBox=\"0 0 (\d+) (\d+)',open(sys.argv[1],encoding='utf-8').read());print(m[1],m[2])" "$1" | tr -d '\r'; }
export PYTHONUTF8=1
"$PY" architecture/draw_flows.py >/dev/null
for f in architecture/v*.svg architecture/flows/*.svg; do read w h < <(size "$f"); shot "$f" "$w" "$h" "${f%.svg}.png"; done
if [ -f assets/build.py ]; then
  bh=$("$PY" assets/build.py | tr -d '\r')
  shot assets/banner.html 1280 "$bh" assets/banner.png
  shot assets/hld.html 1200 500 assets/hld-light.png
fi
echo "rendered; now open every PNG and check it"
