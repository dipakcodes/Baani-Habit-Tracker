#!/bin/bash
# Installs the app on a connected test phone, logs Gym, restarts the app and checks the log is still there.
set -euo pipefail
app=io.github.dipakcodes.baani
screen() { adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1 || true; adb shell cat /sdcard/ui.xml 2>/dev/null || true; }
wait_for() { for _ in $(seq 30); do screen > ui.xml; grep -q "$1" ui.xml && return 0; sleep 2; done; echo "Never saw: $1"; adb exec-out screencap -p > screen-failed.png; return 1; }
open() { adb shell am start -W -n $app/.MainActivity >/dev/null; }
adb install -r Baani-Android.apk
open; wait_for 'Running'; sleep 2; adb exec-out screencap -p > screen-1.png
xy=$(python3 -c "
import re
s = open('ui.xml').read()
x1, y1, x2, y2 = map(int, re.search(r'text=\"[^\"]*Gym[^\"]*\"[^>]*?bounds=\"\[(\d+),(\d+)\]\[(\d+),(\d+)\]\"', s).groups())
print((x1 + x2) // 2, (y1 + y2) // 2)")
adb shell input tap $xy; wait_for '1 day'; sleep 3
adb shell am force-stop $app
open; wait_for '1 day'; sleep 1; adb exec-out screencap -p > screen-2.png
echo 'The app opens, logs a habit and keeps it.'
