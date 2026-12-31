#!/bin/bash
# Installs the app on a connected test phone, logs Gym, restarts the app and checks the log is still there.
set -euo pipefail
app=io.github.dipakcodes.baani
screen() { adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1 || true; adb shell cat /sdcard/ui.xml 2>/dev/null || true; }
wait_for() { for _ in $(seq 30); do screen > ui.xml; grep -q "$1" ui.xml && return 0; sleep 2; done; echo "Never saw: $1"; adb exec-out screencap -p > screen-failed.png; return 1; }
open() { adb shell am start -W -n $app/.MainActivity >/dev/null; }
tap() {
  adb shell input tap $(python3 - "$1" <<'PY'
import re, sys
for node in re.findall(r'<node [^>]*>', open('ui.xml').read()):
    if re.search(r'(text|content-desc)="[^"]*' + re.escape(sys.argv[1]), node):
        x1, y1, x2, y2 = map(int, re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', node).groups())
        print((x1 + x2) // 2, (y1 + y2) // 2)
        break
PY
  )
}
adb shell dumpsys webviewupdate | grep -m1 'Current WebView package' || true
adb install -r Baani-Android.apk
open; wait_for 'of 5 habits done'; sleep 12; # a tap is lost while a slow test phone is still starting
 adb exec-out screencap -p > screen-1.png
tap 'Baani, '; wait_for 'Running'; tap Gym; wait_for '1 day'; sleep 3
adb shell am force-stop $app
open; wait_for '1 of 5 habits done'; sleep 8; tap 'Baani, '; wait_for '1 day'; sleep 1; adb exec-out screencap -p > screen-2.png
tap 'Switch to light'; wait_for 'Switch to dark'; sleep 1; adb exec-out screencap -p > screen-3.png
echo 'The app opens, logs a habit and keeps it.'
