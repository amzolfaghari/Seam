#!/usr/bin/env bash
# Fallback KDE Plasma (KWin) Window Rule for "Seam Toast".
# Normally `gtk-layer-shell` anchors `toast-overlay` directly to Top-Right on
# Wayland. Run this script if your KWin session or XWayland environment prevents
# layer-shell attachment and you want KWin to force Top-Right placement.

set -euo pipefail

if command -v kwriteconfig6 >/dev/null 2>&1; then
  KWRITE="kwriteconfig6"
  KREAD="kreadconfig6"
elif command -v kwriteconfig5 >/dev/null 2>&1; then
  KWRITE="kwriteconfig5"
  KREAD="kreadconfig5"
else
  echo "Neither kwriteconfig6 nor kwriteconfig5 was found on PATH." >&2
  exit 1
fi

RULES_FILE="kwinrulesrc"
RULE_DESC="Seam Toast Top-Right"
TOAST_W=388
MARGIN=16

# Detect primary screen width (logical) if possible; default to 1920
SCREEN_W=1920
if command -v kscreen-doctor >/dev/null 2>&1; then
  DETECTED="$(kscreen-doctor -o 2>/dev/null | sed -r 's/\x1B\[[0-9;]*[mK]//g' | grep -oE 'Geometry: [0-9]+,[0-9]+ [0-9]+x[0-9]+' | head -n1 | awk '{print $3}' | cut -dx -f1 || true)"
  if [[ -n "${DETECTED}" && "${DETECTED}" -gt 320 ]]; then
    SCREEN_W="${DETECTED}"
  fi
elif command -v xrandr >/dev/null 2>&1; then
  DETECTED="$(xrandr --current 2>/dev/null | awk '/ connected primary/{print $4} / connected/{if(!p) print $3}' | head -n1 | cut -dx -f1 || true)"
  if [[ -n "${DETECTED}" && "${DETECTED}" -gt 320 ]]; then
    SCREEN_W="${DETECTED}"
  fi
fi

POS_X=$(( SCREEN_W - TOAST_W - MARGIN ))
if [[ "${POS_X}" -lt 0 ]]; then
  POS_X=0
fi
POS_Y=$(( MARGIN + 32 ))

# Reuse existing rule group if already created, otherwise append a new rule
COUNT="$("${KREAD}" --file "${RULES_FILE}" --group "General" --key "count" --default "0")"
RULES_LIST="$("${KREAD}" --file "${RULES_FILE}" --group "General" --key "rules" --default "")"

TARGET_GROUP=""
for grp in $(echo "${RULES_LIST}" | tr ',' ' '); do
  DESC="$("${KREAD}" --file "${RULES_FILE}" --group "${grp}" --key "Description" --default "")"
  if [[ "${DESC}" == "${RULE_DESC}" ]]; then
    TARGET_GROUP="${grp}"
    break
  fi
done

if [[ -z "${TARGET_GROUP}" ]]; then
  TARGET_GROUP="seam-toast-rule"
  COUNT=$(( COUNT + 1 ))
  if [[ -z "${RULES_LIST}" ]]; then
    NEW_RULES="${TARGET_GROUP}"
  else
    NEW_RULES="${RULES_LIST},${TARGET_GROUP}"
  fi
  "${KWRITE}" --file "${RULES_FILE}" --group "General" --key "count" "${COUNT}"
  "${KWRITE}" --file "${RULES_FILE}" --group "General" --key "rules" "${NEW_RULES}"
fi

# Match exact window title "Seam Toast"
"${KWRITE}" --file "${RULES_FILE}" --group "${TARGET_GROUP}" --key "Description" "${RULE_DESC}"
"${KWRITE}" --file "${RULES_FILE}" --group "${TARGET_GROUP}" --key "title" "Seam Toast"
"${KWRITE}" --file "${RULES_FILE}" --group "${TARGET_GROUP}" --key "titlematch" "1"
"${KWRITE}" --file "${RULES_FILE}" --group "${TARGET_GROUP}" --key "wmclass" "app.seam.desktop"
"${KWRITE}" --file "${RULES_FILE}" --group "${TARGET_GROUP}" --key "wmclassmatch" "2"

# Force Top-Right position, Keep Above, Skip Taskbar/Pager/Switcher, No border
"${KWRITE}" --file "${RULES_FILE}" --group "${TARGET_GROUP}" --key "position" "${POS_X},${POS_Y}"
"${KWRITE}" --file "${RULES_FILE}" --group "${TARGET_GROUP}" --key "positionrule" "2"
"${KWRITE}" --file "${RULES_FILE}" --group "${TARGET_GROUP}" --key "above" --type bool true
"${KWRITE}" --file "${RULES_FILE}" --group "${TARGET_GROUP}" --key "aboverule" "2"
"${KWRITE}" --file "${RULES_FILE}" --group "${TARGET_GROUP}" --key "noborder" --type bool true
"${KWRITE}" --file "${RULES_FILE}" --group "${TARGET_GROUP}" --key "noborderrule" "2"
"${KWRITE}" --file "${RULES_FILE}" --group "${TARGET_GROUP}" --key "skiptaskbar" --type bool true
"${KWRITE}" --file "${RULES_FILE}" --group "${TARGET_GROUP}" --key "skiptaskbarrule" "2"
"${KWRITE}" --file "${RULES_FILE}" --group "${TARGET_GROUP}" --key "skippager" --type bool true
"${KWRITE}" --file "${RULES_FILE}" --group "${TARGET_GROUP}" --key "skippagerrule" "2"
"${KWRITE}" --file "${RULES_FILE}" --group "${TARGET_GROUP}" --key "skipswitcher" --type bool true
"${KWRITE}" --file "${RULES_FILE}" --group "${TARGET_GROUP}" --key "skipswitcherrule" "2"

# Reload KWin configuration immediately
if command -v qdbus6 >/dev/null 2>&1; then
  qdbus6 org.kde.KWin /KWin reconfigure >/dev/null 2>&1 || true
elif command -v qdbus >/dev/null 2>&1; then
  qdbus org.kde.KWin /KWin reconfigure >/dev/null 2>&1 || true
elif command -v dbus-send >/dev/null 2>&1; then
  dbus-send --session --dest=org.kde.KWin /KWin org.kde.KWin.reconfigure >/dev/null 2>&1 || true
fi

echo "Configured KDE KWin rule '${RULE_DESC}' at Top-Right (${POS_X},${POS_Y})."
