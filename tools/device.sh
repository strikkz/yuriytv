#!/bin/bash
# Starts the app on the emulator like a viewer with a remote would, and takes pictures.
mkdir -p out
shot() { adb exec-out screencap -p > "out/$1.png"; }
key() { adb shell input keyevent "$1"; sleep "${2:-1}"; }
adb shell wm size 1920x1080; adb shell wm density 320
adb shell settings put system user_rotation 0
adb install -r app/build/outputs/apk/release/app-release.apk
adb logcat -c
adb shell am start -W -n lt.strikkz.yuriytv/.MainActivity
sleep 25; shot 1_list
key KEYCODE_DPAD_CENTER 15; shot 2_first
key KEYCODE_DPAD_RIGHT 15; shot 3_next
key KEYCODE_DPAD_CENTER 2; shot 4_panel
key KEYCODE_BACK 2
key KEYCODE_BACK 3; shot 5_back
# Lithuania section, TV1 (DASH)
adb shell input tap 200 913; sleep 3; shot 6_lt
adb shell input tap 560 758; sleep 20; shot 7_tv1
key KEYCODE_BACK 2
# update from inside the app: this build calls itself 2.0, so the published release is newer
adb shell appops set lt.strikkz.yuriytv REQUEST_INSTALL_PACKAGES allow
adb shell input tap 1730 58; sleep 3; shot 8_update
key KEYCODE_DPAD_CENTER 15; shot 9_installer
adb shell dumpsys window | grep -E 'mCurrentFocus' > out/resumed.txt
key KEYCODE_BACK 2; key KEYCODE_BACK 2
adb shell dumpsys activity activities | grep -E 'ResumedActivity' >> out/resumed.txt
key KEYCODE_BACK 2
adb shell dumpsys activity activities | grep -E 'ResumedActivity' >> out/resumed.txt
adb logcat -d > out/full.txt
grep -E 'AndroidRuntime|chromium|yuriytv|cr_' out/full.txt | tail -200 > out/log.txt
rm out/full.txt
exit 0
