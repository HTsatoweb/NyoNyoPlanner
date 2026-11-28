from __future__ import annotations

import base64
import json
import logging
import math
import socket
import ipaddress
import os
import re
import shutil
import subprocess
import sys
sys.dont_write_bytecode = True
os.environ.setdefault("PYTHONDONTWRITEBYTECODE", "1")
import tempfile
import threading
import time
import uuid
from datetime import date, datetime, timedelta, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse, urlunparse
from urllib.request import Request, build_opener, HTTPRedirectHandler

APP_NAME = "にょきっと予定管理"
APP_VERSION = "3.0.0"
IS_FROZEN = bool(getattr(sys, "frozen", False))
APP_DIR = Path(sys.executable).resolve().parent if IS_FROZEN else Path(__file__).resolve().parent
RESOURCE_DIR = Path(getattr(sys, "_MEIPASS", APP_DIR)).resolve() if IS_FROZEN else APP_DIR
UI_DIR = RESOURCE_DIR / "ui"
# All app-managed persistence lives under the folder created by Setup.iss.
DATA_DIR = APP_DIR / "data"
LOG_DIR = DATA_DIR / "logs"
TEMP_DIR = DATA_DIR / "temp"
BACKUP_DIR = DATA_DIR / "backups"
EXPORT_DIR = DATA_DIR / "exports"
WEBVIEW_DIR = DATA_DIR / "webview2"
DATA_FILE = DATA_DIR / "schedule.json"
LOG_FILE = LOG_DIR / "app.log"
SNOOZE_HOST = "127.0.0.1"
SNOOZE_PORT = 43827
STARTUP_LINK_NAME = "にょきっと予定管理.lnk"
DESKTOP_LINK_NAME = "にょきっと予定管理.lnk"
GLOBAL_SHORTCUT_TEXT = "Ctrl + Alt + N"

for _folder in (DATA_DIR, LOG_DIR, TEMP_DIR, BACKUP_DIR, EXPORT_DIR, WEBVIEW_DIR):
    _folder.mkdir(parents=True, exist_ok=True)


def _migrate_legacy_user_data():
    """Copy the old %LOCALAPPDATA% store into the installer-owned data folder.

    Existing new-store files always win. The legacy folder is intentionally kept
    untouched so a rollback to an older version remains possible.
    """
    legacy_root = Path(os.environ.get("LOCALAPPDATA", str(Path.home()))) / "NyoNyoPlanner"
    try:
        if legacy_root.resolve() == DATA_DIR.resolve() or not legacy_root.exists():
            return
        for source in legacy_root.iterdir():
            if source.is_file():
                if source.name == "app.log":
                    target = LOG_DIR / source.name
                elif source.name == "speech.log":
                    target = LOG_DIR / source.name
                else:
                    target = DATA_DIR / source.name
                if not target.exists():
                    target.parent.mkdir(parents=True, exist_ok=True)
                    shutil.copy2(source, target)
            elif source.is_dir():
                target = DATA_DIR / source.name
                shutil.copytree(source, target, dirs_exist_ok=True, copy_function=_copy_missing_file)
    except Exception:
        # Migration is best-effort and must never prevent the planner from opening.
        pass


def _copy_missing_file(source, destination):
    destination = Path(destination)
    if not destination.exists():
        destination.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(source, destination)


_migrate_legacy_user_data()
logging.basicConfig(
    filename=str(LOG_FILE),
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(message)s",
    encoding="utf-8",
)

def _directory_size(root: Path) -> int:
    total = 0
    try:
        for item in root.rglob("*"):
            if item.is_file():
                try:
                    total += item.stat().st_size
                except OSError:
                    pass
    except OSError:
        pass
    return total


DEFAULT_SETTINGS = {
    "speech_enabled": True,
    "acknowledgement_sound_enabled": True,
    "speech_rate": 175,
    "speech_volume": 0.72,
    "speech_voice": "",
    "speech_read_details": False,
    "speech_prefix": "確認しました。",
    "notification_repeat_enabled": True,
    "notification_repeat_interval": 0.8,
    "notification_audio_mode": "sound_popup",
    "notification_environment": "family_quiet",
    "sound_enabled": True,
    "sound_profile": "muted_tone",
    "sound_volume": 25,
    "auto_close_seconds": 0,
    "popup_position": "bottom_left",
    "popup_size": "standard",
    "popup_animation": True,
    "popup_show_details": True,
    "popup_opacity": 96,
    "snooze_minutes": 5,
    "quiet_hours_enabled": False,
    "quiet_hours_start": "22:00",
    "quiet_hours_end": "07:00",
    "ui_sound_enabled": False,
    "ui_sound_profile": "wood_pop",
    "ui_sound_volume": 35,
    "close_to_tray": True,
    "start_hidden": True,
    "theme": "mint",
    "language": "ja",
    "calendar_sync_minutes": 15,
    "ambient_particles_enabled": True,
    "ambient_particle_density": 24,
    "motion_intensity": "balanced",
}

VALID_THEMES = {"mint", "lavender", "forest", "sakura", "midnight", "ocean", "sunset", "mono", "cream", "cyber"}
VALID_SOUND_PROFILES = {"gentle_chime", "soft_bell", "muted_tone", "wood_pop", "glass_drop", "kalimba", "warm_marimba", "water_drop", "soft_double", "none"}
VALID_UI_SOUND_PROFILES = {"wood_pop", "soft_tick", "bubble", "none"}
VALID_LANGUAGES = {"ja", "en"}
VALID_POSITIONS = {"bottom_left", "bottom_right", "top_left", "top_right"}
VALID_SIZES = {"compact", "standard", "large"}
ICS_WEEKDAY_NUMBERS = {"MO": 0, "TU": 1, "WE": 2, "TH": 3, "FR": 4, "SA": 5, "SU": 6}

ACHIEVEMENT_CATALOG = [
    {"id":"welcome_tour", "title":"はじめの案内", "description":"初回チュートリアルを完了する", "icon":"✦", "metric":"tutorial", "target":1, "category":"スタート"},
    {"id":"first_plan", "title":"最初の一歩", "description":"最初の予定を登録する", "icon":"🌱", "metric":"plans", "target":1, "category":"予定"},
    {"id":"plan_10", "title":"予定の芽", "description":"予定を10件登録する", "icon":"🪴", "metric":"plans", "target":10, "category":"予定"},
    {"id":"plan_50", "title":"スケジュール職人", "description":"予定を50件登録する", "icon":"🗓️", "metric":"plans", "target":50, "category":"予定"},
    {"id":"first_done", "title":"やり遂げた！", "description":"予定を初めて完了にする", "icon":"✅", "metric":"completed", "target":1, "category":"達成"},
    {"id":"done_10", "title":"着実な前進", "description":"予定を10件完了する", "icon":"🏁", "metric":"completed", "target":10, "category":"達成"},
    {"id":"done_50", "title":"達成マスター", "description":"予定を50件完了する", "icon":"🏆", "metric":"completed", "target":50, "category":"達成"},
    {"id":"first_focus", "title":"集中のはじまり", "description":"集中セッションを記録する", "icon":"⏱️", "metric":"focus_sessions", "target":1, "category":"集中"},
    {"id":"focus_hour", "title":"集中の1時間", "description":"集中時間を合計60分記録する", "icon":"⌛", "metric":"focus_minutes", "target":60, "category":"集中"},
    {"id":"focus_five_hours", "title":"フローに乗って", "description":"集中時間を合計300分記録する", "icon":"🌊", "metric":"focus_minutes", "target":300, "category":"集中"},
    {"id":"focus_ten_sessions", "title":"集中リズム", "description":"集中セッションを10回記録する", "icon":"🎯", "metric":"focus_sessions", "target":10, "category":"集中"},
    {"id":"first_habit", "title":"小さな習慣", "description":"習慣をひとつ登録する", "icon":"🌿", "metric":"habits", "target":1, "category":"習慣"},
    {"id":"habit_checks_10", "title":"積み重ね上手", "description":"習慣を合計10回チェックする", "icon":"🌼", "metric":"habit_checks", "target":10, "category":"習慣"},
    {"id":"calendar_connected", "title":"時間をひとつに", "description":"外部カレンダーを連携する", "icon":"🔗", "metric":"integrations", "target":1, "category":"連携"},
    {"id":"category_collector", "title":"色分け上手", "description":"3種類以上のカテゴリを予定に使う", "icon":"🎨", "metric":"categories", "target":3, "category":"整理"},
]

# v2.7: 85 additional real, metric-driven milestones are appended to the
# original 15 achievements. Every achievement awards XP exactly once.
_EXTRA_ACHIEVEMENT_GROUPS = [
    ("plans", "予定", "🗓️", "予定を積み重ねる", [25, 75, 100, 200, 500]),
    ("completed", "達成", "🏁", "完了の足あと", [25, 75, 100, 200, 500]),
    ("focus_minutes", "集中", "⌛", "集中時間の記録", [15, 30, 120, 600, 1200, 3000, 6000]),
    ("focus_sessions", "集中", "🎯", "集中セッション", [3, 5, 20, 30, 50, 75, 100, 200]),
    ("habits", "習慣", "🌿", "習慣コレクション", [2, 3, 5, 7, 10, 15, 20, 30, 50]),
    ("habit_checks", "習慣", "🌼", "習慣チェック", [1, 5, 25, 50, 100, 200, 365, 500, 1000]),
    ("integrations", "連携", "🔗", "カレンダー連携", [2, 3]),
    ("categories", "整理", "🎨", "カテゴリの使い分け", [1, 2, 4]),
    ("recurring", "計画", "🔁", "繰り返し予定", [1, 2, 3, 5, 10, 20, 30, 50]),
    ("rich_events", "整理", "🧩", "詳細付き予定", [1, 3, 5, 10, 20, 40, 60, 100]),
    ("checklist_done", "達成", "☑️", "チェックリスト完了", [1, 5, 10, 20, 50, 100, 250]),
    ("active_days", "継続", "📆", "活動した日", [1, 3, 5, 10, 30, 60, 120]),
    ("streak_days", "継続", "🔥", "連続活動記録", [1, 3, 5, 7, 14, 30, 60]),
]
_ACHIEVEMENT_XP_TIERS = [10, 10, 15, 15, 20, 20, 25, 30, 40, 50]
_ACHIEVEMENT_SUFFIX = {
    "plans": "件の予定を登録する", "completed": "件の予定を完了する",
    "focus_minutes": "分の集中時間を記録する", "focus_sessions": "回の集中セッションを記録する",
    "habits": "個の習慣を登録する", "habit_checks": "回の習慣チェックを記録する",
    "integrations": "件のカレンダーを連携する", "categories": "種類のカテゴリを使う",
    "recurring": "件の繰り返し予定を登録する", "rich_events": "件の詳細付き予定を作る",
    "checklist_done": "個のチェック項目を完了する", "active_days": "日活動を記録する",
    "streak_days": "日連続で活動を記録する",
}
for _base_index, _base_item in enumerate(ACHIEVEMENT_CATALOG):
    _base_item.setdefault("xp", 15 if _base_index in (0, 6, 10, 14) else 10)

for _metric, _category, _icon, _stem, _targets in _EXTRA_ACHIEVEMENT_GROUPS:
    for _index, _target in enumerate(_targets):
        _tier_index = round(_index * (len(_ACHIEVEMENT_XP_TIERS) - 1) / max(1, len(_targets) - 1))
        _xp = _ACHIEVEMENT_XP_TIERS[_tier_index]
        _id = f"extra_{_metric}_{_target}"
        _title = f"{_stem} · {_target}"
        _description = f"{_target}{_ACHIEVEMENT_SUFFIX[_metric]}。記録を積み重ねて解除できます。"
        ACHIEVEMENT_CATALOG.append({
            "id": _id, "title": _title, "description": _description,
            "icon": _icon, "metric": _metric, "target": _target,
            "category": _category, "xp": _xp,
        })

if len(ACHIEVEMENT_CATALOG) != 100:
    raise RuntimeError(f"Achievement catalog must contain 100 items, got {len(ACHIEVEMENT_CATALOG)}")


def _level_title(level: int) -> str:
    bands = [
        (1, "たね"), (5, "芽吹き"), (10, "若葉"), (15, "つぼみ"),
        (20, "花ひらく"), (25, "樹木"), (35, "森の守り手"),
        (50, "森の主"), (75, "時間の賢者"), (100, "レジェンド"),
    ]
    chosen = bands[0][1]
    for threshold, title in bands:
        if level >= threshold:
            chosen = title
    return chosen



def _default_data():
    return {
        "schema_version": 9, "events": [], "settings": DEFAULT_SETTINGS.copy(),
        "integrations": [], "habits": [], "focus_sessions": [], "activity_log": [],
        "notes": [], "projects": [], "goals": [], "automation_rules": [], "notification_history": [],
        "achievements": [], "pending_achievement_unlocks": [], "pending_level_ups": [],
        "player_profile": {"level": 1, "xp_total": 0}, "onboarding_completed": False
    }


def _load_data():
    try:
        if DATA_FILE.exists():
            with DATA_FILE.open("r", encoding="utf-8") as f:
                data = json.load(f)
            if not isinstance(data, dict):
                raise ValueError("データ形式が正しくありません")
            data.setdefault("events", [])
            data.setdefault("onboarding_completed", False)
            if not isinstance(data.get("achievements"), list):
                data["achievements"] = []
            if not isinstance(data.get("pending_achievement_unlocks"), list):
                data["pending_achievement_unlocks"] = []
            if not isinstance(data.get("pending_level_ups"), list):
                data["pending_level_ups"] = []
            if not isinstance(data.get("player_profile"), dict):
                data["player_profile"] = {"level": 1, "xp_total": 0}
            if not isinstance(data.get("integrations"), list):
                data["integrations"] = []
            if not isinstance(data.get("events"), list):
                data["events"] = []
            for list_key in ("habits", "focus_sessions", "activity_log", "notes", "projects", "goals", "automation_rules", "notification_history"):
                if not isinstance(data.get(list_key), list):
                    data[list_key] = []
            if not isinstance(data.get("settings"), dict):
                data["settings"] = {}
            old_schema = int(data.get("schema_version", 1) or 1)
            for key, value in DEFAULT_SETTINGS.items():
                data["settings"].setdefault(key, value)
            # v1.1 shipped with 22% as its default notification volume. Raise only
            # that untouched legacy default so existing installs hear the new tones.
            if old_schema < 2 and data["settings"].get("sound_volume") == 22:
                data["settings"]["sound_volume"] = DEFAULT_SETTINGS["sound_volume"]
            # v5: preserve manual acknowledgement for repeating alerts.
            if old_schema < 5 and data["settings"].get("auto_close_seconds") == 25:
                data["settings"]["auto_close_seconds"] = 0
            # v6: notifications now repeat the tone + persistent popup, not the plan TTS.
            if data["settings"].get("notification_audio_mode") not in ("sound_popup", "popup_only"):
                data["settings"]["notification_audio_mode"] = "sound_popup"
            if "notification_environment" not in data["settings"]:
                data["settings"]["notification_environment"] = "custom"
            if data["settings"].get("speech_prefix") == "予定のお知らせです。":
                data["settings"]["speech_prefix"] = "確認しました。"
            if old_schema < 6:
                # The new acknowledgement voice confirms receipt only by default.
                # Reading the plan title remains an explicit opt-in setting.
                data["settings"]["speech_read_details"] = False
            data["settings"].setdefault("acknowledgement_sound_enabled", True)
            data["schema_version"] = 9
            if old_schema < 9:
                try:
                    _save_data(data)
                except Exception:
                    logging.exception("設定データの移行保存に失敗しました")
            return data
    except Exception:
        logging.exception("データ読み込みに失敗しました")
    return _default_data()


def _save_data(data):
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    tmp = DATA_FILE.with_suffix(".tmp")
    with tmp.open("w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
    tmp.replace(DATA_FILE)


def _powershell_path():
    return shutil.which("powershell.exe") or shutil.which("powershell")


def _run_powershell(script: str, timeout: int = 10):
    executable = _powershell_path()
    if not executable:
        raise RuntimeError("Windows PowerShell が見つかりません")
    encoded = base64.b64encode(script.encode("utf-16le")).decode("ascii")
    flags = getattr(subprocess, "CREATE_NO_WINDOW", 0) if os.name == "nt" else 0
    return subprocess.run(
        [executable, "-NoLogo", "-NoProfile", "-NonInteractive", "-EncodedCommand", encoded],
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        timeout=timeout,
        creationflags=flags,
        check=False,
    )


def _get_speech_voices():
    script = r"""
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
Add-Type -AssemblyName System.Speech
$s = New-Object System.Speech.Synthesis.SpeechSynthesizer
$items = @($s.GetInstalledVoices() | Where-Object { $_.Enabled } | ForEach-Object {
  [PSCustomObject]@{ name = $_.VoiceInfo.Name; culture = $_.VoiceInfo.Culture.Name; id = $_.VoiceInfo.Id }
})
ConvertTo-Json -InputObject $items -Compress
$s.Dispose()
"""
    try:
        result = _run_powershell(script, timeout=12)
        if result.returncode != 0:
            logging.warning("音声一覧取得失敗: %s", result.stderr.strip())
            return []
        raw = result.stdout.strip()
        if not raw:
            return []
        parsed = json.loads(raw)
        if isinstance(parsed, dict):
            parsed = [parsed]
        return [v for v in parsed if isinstance(v, dict) and v.get("name")]
    except Exception:
        logging.exception("Windows音声一覧の取得に失敗しました")
        return []


def _startup_dir():
    appdata = os.environ.get("APPDATA")
    if not appdata:
        return None
    return Path(appdata) / "Microsoft" / "Windows" / "Start Menu" / "Programs" / "Startup"


def _desktop_dir():
    try:
        result = _run_powershell("[Environment]::GetFolderPath([Environment+SpecialFolder]::Desktop)", timeout=8)
        if result.returncode == 0 and result.stdout.strip():
            return Path(result.stdout.strip())
    except Exception:
        logging.exception("デスクトップの保存先を取得できませんでした")
    return Path.home() / "Desktop"


def _pythonw_path():
    executable = Path(sys.executable)
    if executable.name.lower() == "python.exe":
        candidate = executable.with_name("pythonw.exe")
        if candidate.exists():
            return candidate
    return executable


def _create_windows_shortcut(path: Path, start_hidden: bool = False, hotkey: bool = False):
    frozen_target = IS_FROZEN
    shortcut_arguments = ("--background" if start_hidden else "") if frozen_target else (f'"{APP_DIR / "app.py"}"' + (" --background" if start_hidden else ""))
    payload = {
        "path": str(path),
        "target": str(sys.executable if frozen_target else _pythonw_path()),
        "arguments": shortcut_arguments,
        "workdir": str(APP_DIR),
        "description": APP_NAME,
        "hotkey": "CTRL+ALT+N" if hotkey else "",
    }
    encoded_payload = base64.b64encode(json.dumps(payload, ensure_ascii=False).encode("utf-8")).decode("ascii")
    script = rf"""
$ErrorActionPreference = 'Stop'
$p = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('{encoded_payload}')) | ConvertFrom-Json
$w = New-Object -ComObject WScript.Shell
$s = $w.CreateShortcut([string]$p.path)
$s.TargetPath = [string]$p.target
$s.Arguments = [string]$p.arguments
$s.WorkingDirectory = [string]$p.workdir
$s.Description = [string]$p.description
if ([string]$p.hotkey) {{ $s.Hotkey = [string]$p.hotkey }}
$s.WindowStyle = 1
$s.Save()
"""
    result = _run_powershell(script, timeout=12)
    if result.returncode != 0:
        raise RuntimeError(result.stderr.strip() or "ショートカットを作成できませんでした")


def _autostart_link():
    folder = _startup_dir()
    return folder / STARTUP_LINK_NAME if folder else None


def _autostart_enabled():
    link = _autostart_link()
    return bool(link and link.exists())


def _activate_existing_instance():
    try:
        with urlopen(f"http://{SNOOZE_HOST}:{SNOOZE_PORT}/activate", timeout=0.45) as response:
            return response.status == 200
    except Exception:
        return False


def _parse_due(event, today=None):
    today = today or date.today()
    try:
        start_date = date.fromisoformat(event["date"])
        hour, minute = map(int, event["time"].split(":"))
        repeat = event.get("repeat", "none")
        if repeat == "daily":
            due_day = max(today, start_date)
        elif repeat == "weekly":
            weekdays = event.get("repeat_days") or [start_date.weekday()]
            weekdays = sorted({int(day) for day in weekdays if str(day).isdigit() and 0 <= int(day) <= 6}) or [start_date.weekday()]
            cursor = max(today, start_date)
            # Select the nearest upcoming weekday, not the first weekday number
            # in the sorted list (e.g. Sunday must beat next Saturday when today is Sunday).
            offset = min((weekday - cursor.weekday()) % 7 for weekday in weekdays)
            due_day = cursor + timedelta(days=offset)
        else:
            due_day = start_date
        return datetime.combine(due_day, datetime.min.time()).replace(hour=hour, minute=minute)
    except Exception:
        return None


def _normalize_and_validate_feed_url(value):
    raw = str(value or "").strip()
    if raw.lower().startswith("webcal://"):
        raw = "https://" + raw[9:]
    parsed = urlparse(raw)
    if parsed.scheme.lower() != "https" or not parsed.hostname:
        raise ValueError("安全のため、https:// で始まるiCalendar URLを入力してください。")
    if parsed.username or parsed.password or len(raw) > 2048:
        raise ValueError("URLの形式を確認してください。")
    if parsed.port not in (None, 443):
        raise ValueError("HTTPSの標準ポート以外のURLには接続できません。")
    _assert_public_host(parsed.hostname)
    return urlunparse(parsed._replace(fragment=""))


def _assert_public_host(hostname):
    try:
        addresses = {item[4][0] for item in socket.getaddrinfo(hostname, 443, type=socket.SOCK_STREAM)}
    except OSError as exc:
        raise ValueError("カレンダーのホスト名を確認できません。ネット接続とURLを確認してください。") from exc
    if not addresses:
        raise ValueError("カレンダーの接続先を確認できません。")
    for address in addresses:
        ip = ipaddress.ip_address(address)
        if not ip.is_global:
            raise ValueError("ローカルネットワーク内のURLには接続できません。公開HTTPSのカレンダーURLを使ってください。")


class _SafeCalendarRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        normalized = _normalize_and_validate_feed_url(newurl)
        return super().redirect_request(req, fp, code, msg, headers, normalized)


def _fetch_ics_feed(url):
    _normalize_and_validate_feed_url(url)
    opener = build_opener(_SafeCalendarRedirect())
    request = Request(url, headers={"User-Agent": "NyoNyoPlanner/1.3 calendar-sync", "Accept": "text/calendar,text/plain;q=0.9,*/*;q=0.5"})
    with opener.open(request, timeout=18) as response:
        content_type = response.headers.get("Content-Type", "").lower()
        data = response.read(4 * 1024 * 1024 + 1)
    if len(data) > 4 * 1024 * 1024:
        raise ValueError("カレンダーデータが4MBを超えています。")
    try:
        text = data.decode("utf-8-sig")
    except UnicodeDecodeError:
        text = data.decode("utf-8", errors="replace")
    if "BEGIN:VCALENDAR" not in text.upper() and "calendar" not in content_type:
        raise ValueError("取得した内容がiCalendar形式ではありません。サインイン画面ではなくICS URLを指定してください。")
    return text


def _ics_unescape(value):
    return (value.replace(r"\n", "\n").replace(r"\N", "\n")
            .replace(r"\,", ",").replace(r"\;", ";").replace(r"\\", "\\"))


def _parse_ics_datetime(line):
    if not line:
        raise ValueError("DTSTARTがありません")
    left, _, value = line.partition(":")
    params = left.split(";")[1:]
    value = value.strip()
    is_date = any(p.upper() == "VALUE=DATE" for p in params) or re.fullmatch(r"\d{8}", value)
    if is_date:
        day = date(int(value[:4]), int(value[4:6]), int(value[6:8]))
        return day.isoformat(), "09:00"
    match = re.match(r"^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})?(Z?)$", value)
    if not match:
        raise ValueError("DTSTARTの形式が正しくありません")
    y, mo, d, hh, mm, ss, zulu = match.groups()
    dt = datetime(int(y), int(mo), int(d), int(hh), int(mm), int(ss or 0))
    if zulu:
        from datetime import timezone
        dt = dt.replace(tzinfo=timezone.utc).astimezone()
    return dt.date().isoformat(), dt.strftime("%H:%M")


def _parse_ics_feed(text):
    unfolded = re.sub(r"\r?\n[ \t]", "", text)
    if "BEGIN:VCALENDAR" not in unfolded.upper() or "END:VCALENDAR" not in unfolded.upper():
        raise ValueError("ICSカレンダーの開始行または終了行がありません。")
    events = []
    for block in re.split(r"BEGIN:VEVENT", unfolded, flags=re.IGNORECASE)[1:]:
        block = re.split(r"END:VEVENT", block, flags=re.IGNORECASE)[0]
        props = {}
        for line in block.splitlines():
            if not line or ":" not in line:
                continue
            left, _, value = line.partition(":")
            prop = left.split(";", 1)[0].upper()
            props.setdefault(prop, []).append((left, value))
        def one(key, default=""):
            values = props.get(key, [])
            return values[0][1].strip() if values else default
        title = _ics_unescape(one("SUMMARY", "(タイトルなし)"))
        details = _ics_unescape(one("DESCRIPTION", ""))
        uid = one("UID")
        if one("STATUS").upper() == "CANCELLED":
            if uid:
                events.append({"uid": uid[:500], "cancelled": True})
            continue
        if not title.strip() or not props.get("DTSTART"):
            continue
        date_line = ":".join(props["DTSTART"][0])
        date_value, time_value = _parse_ics_datetime(date_line)
        uid = uid or uuid.uuid5(uuid.NAMESPACE_URL, f"nyonyo:{title}:{date_line}").hex
        rrule = one("RRULE").upper()
        repeat = "daily" if "FREQ=DAILY" in rrule else "weekly" if "FREQ=WEEKLY" in rrule else "none"
        repeat_days = []
        if repeat == "weekly":
            byday = re.search(r"(?:^|;)BYDAY=([^;]+)", rrule)
            if byday:
                for day_code in byday.group(1).split(","):
                    day_code = day_code[-2:]
                    if day_code in ICS_WEEKDAY_NUMBERS:
                        repeat_days.append(ICS_WEEKDAY_NUMBERS[day_code])
            if not repeat_days:
                repeat_days = [date.fromisoformat(date_value).weekday()]
        events.append({"uid": uid[:500], "title": title.strip(), "details": details,
                       "date": date_value, "time": time_value, "repeat": repeat,
                       "repeat_days": sorted(set(repeat_days))})
    return events


def _ics_escape(value):
    value = str(value or "")
    return value.replace("\\", "\\\\").replace(";", r"\;").replace(",", r"\,").replace("\r\n", r"\n").replace("\n", r"\n")


def _serialize_ics(events):
    lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//NyoNyoPlanner//JA", "CALSCALE:GREGORIAN", "METHOD:PUBLISH"]
    stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    for event in events:
        try:
            day = date.fromisoformat(str(event.get("date", ""))[:10])
            hour, minute = map(int, str(event.get("time", "09:00"))[:5].split(":"))
            start = f"{day:%Y%m%d}T{hour:02d}{minute:02d}00"
        except Exception:
            continue
        lines.extend(["BEGIN:VEVENT", f"UID:{_ics_escape(event.get('id') or uuid.uuid4().hex)}@nyonyoplanner",
                      f"DTSTAMP:{stamp}", f"DTSTART:{start}", f"SUMMARY:{_ics_escape(event.get('title', ''))}",
                      f"DESCRIPTION:{_ics_escape(event.get('details', ''))}", "DURATION:PT30M"])
        repeat = event.get("repeat", "none")
        if repeat == "daily":
            lines.append("RRULE:FREQ=DAILY")
        elif repeat == "weekly":
            days = event.get("repeat_days") or []
            day_codes = [code for code, number in ICS_WEEKDAY_NUMBERS.items() if number in days]
            lines.append("RRULE:FREQ=WEEKLY" + (";BYDAY=" + ",".join(day_codes) if day_codes else ""))
        if event.get("completed"):
            lines.append("X-NYONYO-COMPLETED:TRUE")
        lines.extend(["END:VEVENT"])
    lines.append("END:VCALENDAR")
    # RFC 5545 line folding at 75 octets, without splitting UTF-8 code points.
    folded = []
    for line in lines:
        current = ""
        octets = 0
        for char in line:
            size = len(char.encode("utf-8"))
            if octets + size > 75:
                folded.append(current)
                current = " "
                octets = 1
            current += char
            octets += size
        folded.append(current)
    return "\r\n".join(folded) + "\r\n"


def _event_sort_key(event):
    due = _parse_due(event)
    return due or datetime.max


class PlannerAPI:
    def __init__(self):
        self.lock = threading.RLock()
        self.data = _load_data()
        self.speech_voices = _get_speech_voices()
        self._undo_deleted = []

    def _persist(self):
        _save_data(self.data)

    def _refresh_achievements(self):
        events = [e for e in self.data.get("events", []) if not e.get("deleted")]
        local_events = [e for e in events if not e.get("external")]
        focus = self.data.get("focus_sessions", [])
        habits = self.data.get("habits", [])
        categories = {str(e.get("category", "その他")).strip() for e in local_events if str(e.get("category", "その他")).strip()}
        recurring_events = [e for e in local_events if e.get("repeat") in ("daily", "weekly")]
        rich_events = [e for e in local_events if (
            str(e.get("details", "")).strip() or e.get("tags") or e.get("location") or e.get("url")
            or e.get("checklist") or int(e.get("reminder_minutes", 0) or 0) > 0
        )]
        checklist_done = 0
        for event in local_events:
            for item in event.get("checklist", []) if isinstance(event.get("checklist", []), list) else []:
                if isinstance(item, dict) and item.get("done"):
                    checklist_done += 1
        active_days = set()
        for session in focus:
            day_value = str(session.get("date", ""))[:10]
            try:
                date.fromisoformat(day_value)
                active_days.add(day_value)
            except ValueError:
                pass
        for event in local_events:
            if event.get("completed"):
                day_value = str(event.get("completed_at", ""))[:10]
                try:
                    date.fromisoformat(day_value)
                    active_days.add(day_value)
                except ValueError:
                    pass
        habit_checks = 0
        for habit in habits:
            for day_value in habit.get("completed_dates", []) if isinstance(habit, dict) else []:
                try:
                    normalized = str(day_value)[:10]
                    date.fromisoformat(normalized)
                    active_days.add(normalized)
                    habit_checks += 1
                except ValueError:
                    pass
        sorted_days = sorted(active_days)
        longest_streak = 0
        streak = 0
        previous = None
        for day_value in sorted_days:
            current_day = date.fromisoformat(day_value)
            if previous is not None and (current_day - previous).days == 1:
                streak += 1
            else:
                streak = 1
            longest_streak = max(longest_streak, streak)
            previous = current_day

        metrics = {
            "tutorial": 1 if self.data.get("onboarding_completed") else 0,
            "plans": len(local_events),
            "completed": len([e for e in local_events if e.get("completed")]),
            "focus_sessions": len(focus),
            "focus_minutes": sum(max(0, int(x.get("minutes", 0) or 0)) for x in focus),
            "habits": len(habits),
            "habit_checks": habit_checks,
            "integrations": len(self.data.get("integrations", [])),
            "categories": len(categories),
            "recurring": len(recurring_events),
            "rich_events": len(rich_events),
            "checklist_done": checklist_done,
            "active_days": len(active_days),
            "streak_days": longest_streak,
        }
        unlocked = {str(x.get("id")): x for x in self.data.get("achievements", []) if isinstance(x, dict)}
        pending = self.data.setdefault("pending_achievement_unlocks", [])
        pending_ids = {str(x.get("id")) for x in pending if isinstance(x, dict)}
        result = []
        changed = False
        for item in ACHIEVEMENT_CATALOG:
            current = max(0, int(metrics.get(item["metric"], 0) or 0))
            earned_record = unlocked.get(item["id"])
            earned = earned_record is not None or current >= int(item["target"])
            if earned and earned_record is None:
                earned_record = {
                    "id": item["id"],
                    "earned_at": datetime.now().isoformat(timespec="seconds"),
                    "xp": int(item.get("xp", 10)),
                }
                self.data.setdefault("achievements", []).append(earned_record)
                unlocked[item["id"]] = earned_record
                if item["id"] not in pending_ids:
                    pending.append({
                        "id": item["id"], "title": item["title"], "icon": item["icon"],
                        "category": item["category"], "xp": int(item.get("xp", 10)),
                        "earned_at": earned_record["earned_at"],
                    })
                    pending_ids.add(item["id"])
                changed = True
            elif earned and earned_record is not None and not earned_record.get("xp"):
                earned_record["xp"] = int(item.get("xp", 10))
                changed = True
            earned_xp = int((earned_record or {}).get("xp", item.get("xp", 10))) if earned else int(item.get("xp", 10))
            result.append({
                **item,
                "progress": int(item["target"]) if earned else min(current, int(item["target"])),
                "earned": earned,
                "earned_xp": earned_xp,
                "earned_at": (earned_record or {}).get("earned_at") if earned_record else None,
            })

        xp_total = sum(max(0, int(record.get("xp", 0) or 0)) for record in self.data.get("achievements", []) if isinstance(record, dict))
        profile = self.data.setdefault("player_profile", {"level": 1, "xp_total": 0})
        try:
            previous_level = max(1, int(profile.get("level", 1) or 1))
        except (TypeError, ValueError):
            previous_level = 1
        new_level = 1 + xp_total // 100
        level_queue = self.data.setdefault("pending_level_ups", [])
        queued_levels = {
            int(x.get("to_level", 0) or 0)
            for x in level_queue if isinstance(x, dict)
        }
        if new_level > previous_level:
            for reached_level in range(previous_level + 1, new_level + 1):
                if reached_level not in queued_levels:
                    level_queue.append({
                        "from_level": reached_level - 1,
                        "to_level": reached_level,
                        "xp_total": (reached_level - 1) * 100,
                        "at": datetime.now().isoformat(timespec="seconds"),
                    })
                    queued_levels.add(reached_level)
                    changed = True
        # Repair an interrupted/outdated queue so every pending level is shown
        # in order, e.g. 2 -> 3 -> 4 rather than jumping directly to 4.
        if level_queue:
            pending_targets = sorted({
                int(x.get("to_level", 0) or 0)
                for x in level_queue if isinstance(x, dict) and int(x.get("to_level", 0) or 0) >= 2
            })
            if pending_targets:
                for reached_level in range(pending_targets[0], pending_targets[-1] + 1):
                    if reached_level not in queued_levels:
                        level_queue.append({
                            "from_level": reached_level - 1,
                            "to_level": reached_level,
                            "xp_total": (reached_level - 1) * 100,
                            "at": datetime.now().isoformat(timespec="seconds"),
                        })
                        queued_levels.add(reached_level)
                        changed = True
                level_queue.sort(key=lambda x: int(x.get("to_level", 0) or 0) if isinstance(x, dict) else 999999)
        if int(profile.get("xp_total", -1) or 0) != xp_total or int(profile.get("level", 1) or 1) != new_level:
            changed = True
        profile.update({"level": new_level, "xp_total": xp_total, "level_title": _level_title(new_level)})
        self.data["schema_version"] = 9
        if changed:
            self._persist()
        return result, metrics

    def acknowledge_achievement_notifications(self, achievement_ids=None, clear_level_ups=True, level_numbers=None):
        ids = {str(x) for x in achievement_ids} if isinstance(achievement_ids, list) else set()
        levels = {int(x) for x in level_numbers if str(x).isdigit()} if isinstance(level_numbers, list) else set()
        with self.lock:
            if ids:
                self.data["pending_achievement_unlocks"] = [
                    x for x in self.data.get("pending_achievement_unlocks", [])
                    if not isinstance(x, dict) or str(x.get("id")) not in ids
                ]
            if levels:
                self.data["pending_level_ups"] = [
                    x for x in self.data.get("pending_level_ups", [])
                    if not isinstance(x, dict) or int(x.get("to_level", 0) or 0) not in levels
                ]
            elif clear_level_ups:
                self.data["pending_level_ups"] = []
            self._persist()
        return {"ok": True}

    def complete_tutorial(self):
        with self.lock:
            self.data["onboarding_completed"] = True
            achievements, _ = self._refresh_achievements()
            self._persist()
            unlocked = [x for x in achievements if x["id"] == "welcome_tour" and x["earned"]]
            return {"ok": True, "onboarding_completed": True, "new_achievement": bool(unlocked)}

    def reset_tutorial(self):
        with self.lock:
            self.data["onboarding_completed"] = False
            self._persist()
        return {"ok": True}

    def get_state(self):
        with self.lock:
            achievements, achievement_metrics = self._refresh_achievements()
            events = [dict(e) for e in self.data["events"] if not e.get("deleted")]
            events.sort(key=_event_sort_key)
            today = date.today().isoformat()
            today_date = date.today()
            today_events = []
            for e in events:
                if e.get("completed"):
                    continue
                try:
                    start = date.fromisoformat(e.get("date", today))
                except ValueError:
                    continue
                weekly_days = e.get("repeat_days") or [start.weekday()]
                if e.get("date") == today or (e.get("repeat") == "daily" and start <= today_date) or (
                    e.get("repeat") == "weekly" and start <= today_date and today_date.weekday() in weekly_days
                ):
                    today_events.append(e)
            upcoming = [e for e in events if not e.get("completed")]
            return {
                "events": events,
                "settings": dict(self.data["settings"]),
                "integrations": [{k: v for k, v in item.items() if k != "url"} for item in self.data.get("integrations", [])],
                "habits": [dict(h) for h in self.data.get("habits", [])],
                "focus_sessions": [dict(x) for x in self.data.get("focus_sessions", [])[-200:]],
                "achievements": achievements,
                "achievement_metrics": achievement_metrics,
                "player_profile": dict(self.data.get("player_profile", {})),
                "pending_achievement_unlocks": [dict(x) for x in self.data.get("pending_achievement_unlocks", []) if isinstance(x, dict)],
                "pending_level_ups": [dict(x) for x in self.data.get("pending_level_ups", []) if isinstance(x, dict)],
                "onboarding_completed": bool(self.data.get("onboarding_completed", False)),
                "activity_log": [dict(x) for x in self.data.get("activity_log", [])[-200:]],
                "speech_voices": self.speech_voices,
                "runtime": {"autostart_enabled": _autostart_enabled(), "tray_supported": os.name == "nt",
                            "data_dir": str(DATA_DIR), "shortcut": GLOBAL_SHORTCUT_TEXT,
                            "data_size_bytes": _directory_size(DATA_DIR)},
                "today": today,
                "now": datetime.now().isoformat(timespec="seconds"),
                "stats": {
                    "total": len([e for e in events if not e.get("completed")]),
                    "today": len(today_events),
                    "upcoming": len([e for e in upcoming if e.get("date", "") >= today or
                                      (e.get("repeat", "none") != "none" and e.get("date", "") <= today)]),
                    "completed_total": len([e for e in events if e.get("completed")]),
                    "focus_minutes_week": sum(max(0, int(x.get("minutes", 0) or 0)) for x in self.data.get("focus_sessions", []) if str(x.get("date", "")) >= (date.today() - timedelta(days=6)).isoformat()),
                    "completed_week": len([e for e in events if e.get("completed") and str(e.get("completed_at", ""))[:10] >= (date.today() - timedelta(days=6)).isoformat()]),
                },
            }

    def save_event(self, payload):
        if not isinstance(payload, dict):
            return {"ok": False, "error": "入力内容を読み取れませんでした。"}
        title = str(payload.get("title", "")).strip()
        details = str(payload.get("details", "")).strip()
        event_date = str(payload.get("date", ""))
        event_time = str(payload.get("time", ""))
        repeat = payload.get("repeat", "none")
        category = str(payload.get("category", "その他") or "その他").strip()[:32]
        priority = str(payload.get("priority", "normal") or "normal")
        location = str(payload.get("location", "") or "").strip()[:160]
        url = str(payload.get("url", "") or "").strip()[:500]
        color = str(payload.get("color", "default") or "default")
        reminder_minutes = payload.get("reminder_minutes", 0)
        duration = payload.get("duration", 30)
        tags_raw = payload.get("tags", [])
        checklist_raw = payload.get("checklist", [])
        repeat_days_raw = payload.get("repeat_days", [])
        if not title:
            return {"ok": False, "error": "予定の名前を入力してください。"}
        if len(title) > 240 or len(details) > 5000:
            return {"ok": False, "error": "予定名は240文字、メモは5,000文字以内にしてください。"}
        try:
            date.fromisoformat(event_date)
            if not re.fullmatch(r"\d{2}:\d{2}", event_time):
                raise ValueError()
            hour, minute = map(int, event_time.split(":"))
            if hour > 23 or minute > 59:
                raise ValueError()
        except ValueError:
            return {"ok": False, "error": "日付または時刻を正しく入力してください。"}
        if repeat not in ("none", "daily", "weekly"):
            repeat = "none"
        if priority not in ("low", "normal", "high", "urgent"):
            priority = "normal"
        if color not in ("default", "mint", "blue", "violet", "amber", "rose", "teal"):
            color = "default"
        try:
            reminder_minutes = max(0, min(1440, int(reminder_minutes)))
        except (TypeError, ValueError):
            reminder_minutes = 0
        try:
            duration = max(5, min(10080, int(duration)))
        except (TypeError, ValueError):
            duration = 30
        if url and not re.match(r"^https?://", url, re.I):
            url = ""
        repeat_days = sorted({int(day) for day in repeat_days_raw if str(day).isdigit() and 0 <= int(day) <= 6}) if isinstance(repeat_days_raw, list) else []
        if repeat == "weekly" and not repeat_days:
            repeat_days = [date.fromisoformat(event_date).weekday()]
        tags = []
        if isinstance(tags_raw, str):
            tags_raw = tags_raw.split(",")
        if isinstance(tags_raw, list):
            tags = list(dict.fromkeys(str(tag).strip()[:24] for tag in tags_raw if str(tag).strip()))[:12]
        checklist = []
        if isinstance(checklist_raw, str):
            checklist_raw = checklist_raw.splitlines()
        if isinstance(checklist_raw, list):
            for item in checklist_raw[:30]:
                if isinstance(item, dict):
                    text_value = str(item.get("text", "")).strip()[:250]
                    done_value = bool(item.get("done", False))
                else:
                    text_value = str(item).strip()[:250]
                    done_value = False
                if text_value:
                    checklist.append({"text": text_value, "done": done_value})

        with self.lock:
            event_id = str(payload.get("id") or uuid.uuid4().hex)
            current = next((e for e in self.data["events"] if e.get("id") == event_id), None)
            if current is None and payload.get("id"):
                return {"ok": False, "error": "編集する予定が見つかりません。"}
            if current and current.get("external"):
                return {"ok": False, "error": "外部カレンダーの予定は、元のカレンダー側で編集してください。"}
            schedule_changed = bool(current) and any(
                current.get(key) != value
                for key, value in (("date", event_date), ("time", event_time), ("repeat", repeat))
            )
            event = {
                "id": event_id,
                "title": title,
                "details": details,
                "date": event_date,
                "time": event_time,
                "repeat": repeat,
                "repeat_days": repeat_days,
                "category": category or "その他",
                "priority": priority,
                "location": location,
                "url": url,
                "color": color,
                "duration": duration,
                "reminder_minutes": reminder_minutes,
                "tags": tags,
                "checklist": checklist,
                "completed": bool(current.get("completed", False)) if current else False,
                "completed_at": current.get("completed_at") if current else None,
                "last_fired": None if schedule_changed else (current.get("last_fired") if current else None),
                "last_pre_fired": None if schedule_changed else (current.get("last_pre_fired") if current else None),
                "snooze_at": None if schedule_changed else (current.get("snooze_at") if current else None),
                "created_at": current.get("created_at") if current else datetime.now().isoformat(timespec="seconds"),
            }
            if current:
                current.update(event)
            else:
                self.data["events"].append(event)
            self._persist()
        return {"ok": True, "event": event}

    def import_events(self, payload):
        """Validate and import a batch of events without discarding existing data."""
        if not isinstance(payload, list):
            return {"ok": False, "error": "読み込む予定データの形式が正しくありません。"}
        imported = 0
        skipped = 0
        errors = []
        now_stamp = datetime.now().isoformat(timespec="seconds")
        with self.lock:
            existing_keys = {
                (str(e.get("title", "")).strip().casefold(), e.get("date"), e.get("time"), e.get("repeat", "none"))
                for e in self.data["events"]
            }
            for index, raw in enumerate(payload[:2000], start=1):
                if not isinstance(raw, dict):
                    skipped += 1
                    if len(errors) < 5:
                        errors.append(f"{index}件目: データ形式が不正")
                    continue
                title = str(raw.get("title", raw.get("summary", ""))).strip()
                details = str(raw.get("details", raw.get("description", ""))).strip()
                event_date = str(raw.get("date", ""))[:10]
                event_time = str(raw.get("time", "09:00"))[:5]
                repeat = str(raw.get("repeat", "none")).lower()
                if repeat not in ("none", "daily", "weekly"):
                    repeat = "none"
                repeat_days_raw = raw.get("repeat_days", [])
                repeat_days = sorted({int(day) for day in repeat_days_raw
                                      if str(day).isdigit() and 0 <= int(day) <= 6}) if isinstance(repeat_days_raw, list) else []
                if repeat == "weekly" and not repeat_days:
                    try: repeat_days = [date.fromisoformat(event_date).weekday()]
                    except ValueError: repeat_days = []
                try:
                    date.fromisoformat(event_date)
                    if not re.fullmatch(r"\d{2}:\d{2}", event_time):
                        raise ValueError()
                    hour, minute = map(int, event_time.split(":"))
                    if hour > 23 or minute > 59 or not title or len(title) > 240 or len(details) > 5000:
                        raise ValueError()
                except ValueError:
                    skipped += 1
                    if len(errors) < 5:
                        errors.append(f"{index}件目: 予定名・日付・時刻を確認してください")
                    continue
                key = (title.casefold(), event_date, event_time, repeat)
                if key in existing_keys:
                    skipped += 1
                    continue
                priority_raw = str(raw.get("priority", "normal") or "normal").strip().lower()
                priority_value = {"最優先": "urgent", "緊急": "urgent", "高": "high", "通常": "normal", "低": "low"}.get(priority_raw, priority_raw)
                completed_raw = raw.get("completed", False)
                if isinstance(completed_raw, str):
                    completed_value = completed_raw.strip().casefold() in ("1", "true", "yes", "done", "completed", "完了")
                else:
                    completed_value = bool(completed_raw)
                self.data["events"].append({
                    "id": uuid.uuid4().hex,
                    "title": title,
                    "details": details,
                    "date": event_date,
                    "time": event_time,
                    "repeat": repeat,
                    "repeat_days": repeat_days,
                    "category": str(raw.get("category", "その他") or "その他")[:32],
                    "priority": priority_value if priority_value in ("low", "normal", "high", "urgent") else "normal",
                    "location": str(raw.get("location", "") or "")[:160],
                    "url": str(raw.get("url", "") or "")[:500],
                    "color": raw.get("color", "default") if raw.get("color") in ("default", "mint", "blue", "violet", "amber", "rose", "teal") else "default",
                    "duration": max(5, min(10080, int(raw.get("duration", 30) or 30))) if str(raw.get("duration", 30)).lstrip('-').isdigit() else 30,
                    "reminder_minutes": max(0, min(1440, int(raw.get("reminder_minutes", 0) or 0))) if str(raw.get("reminder_minutes", 0)).lstrip('-').isdigit() else 0,
                    "tags": ([str(x).strip()[:24] for x in raw.get("tags", []) if str(x).strip()][:12]
                             if isinstance(raw.get("tags", []), list)
                             else [x.strip()[:24] for x in str(raw.get("tags", "")).replace(";", ",").split(",") if x.strip()][:12]),
                    "checklist": ([{"text": str(x.get("text", "") if isinstance(x, dict) else x).strip()[:250],
                                    "done": bool(x.get("done", False)) if isinstance(x, dict) else False}
                                   for x in raw.get("checklist", [])[:30]
                                   if str(x.get("text", "") if isinstance(x, dict) else x).strip()]
                                  if isinstance(raw.get("checklist", []), list)
                                  else [{"text": line.strip()[:250], "done": False}
                                        for line in str(raw.get("checklist", "")).splitlines() if line.strip()][:30]),
                    "completed": completed_value,
                    "completed_at": now_stamp if completed_value else None,
                    "last_fired": None,
                    "snooze_at": None,
                    "created_at": now_stamp,
                })
                existing_keys.add(key)
                imported += 1
            if imported:
                self._persist()
        if len(payload) > 2000:
            skipped += len(payload) - 2000
        return {"ok": True, "imported": imported, "skipped": skipped, "errors": errors}

    def delete_event(self, event_id):
        with self.lock:
            before = len(self.data["events"])
            self.data["events"] = [e for e in self.data["events"] if e.get("id") != str(event_id)]
            if len(self.data["events"]) == before:
                return {"ok": False, "error": "予定が見つかりません。"}
            self._persist()
        return {"ok": True}

    def complete_event(self, event_id):
        with self.lock:
            event = next((e for e in self.data["events"] if e.get("id") == str(event_id)), None)
            if not event:
                return {"ok": False, "error": "予定が見つかりません。"}
            event["completed"] = True
            event["completed_at"] = datetime.now().isoformat(timespec="seconds")
            event["snooze_at"] = None
            self.data.setdefault("activity_log", []).append({"type": "complete", "event_id": event["id"], "title": event.get("title", ""), "at": event["completed_at"]})
            self.data["activity_log"] = self.data["activity_log"][-500:]
            self._persist()
        return {"ok": True}

    def update_settings(self, payload):
        if not isinstance(payload, dict):
            return {"ok": False, "error": "設定を読み取れませんでした。"}
        bool_keys = (
            "speech_enabled", "acknowledgement_sound_enabled", "speech_read_details", "sound_enabled", "notification_repeat_enabled", "popup_animation",
            "popup_show_details", "quiet_hours_enabled", "ui_sound_enabled",
            "close_to_tray", "start_hidden", "ambient_particles_enabled",
        )
        with self.lock:
            settings = self.data["settings"]
            for key in bool_keys:
                if key in payload:
                    settings[key] = bool(payload[key])
            int_ranges = {
                "speech_rate": (100, 250), "sound_volume": (0, 100),
                "auto_close_seconds": (0, 180), "popup_opacity": (55, 100),
                "snooze_minutes": (1, 120), "ui_sound_volume": (0, 100),
                "ambient_particle_density": (0, 60),
            }
            for key, (low, high) in int_ranges.items():
                if key in payload:
                    try:
                        settings[key] = max(low, min(high, int(payload[key])))
                    except (ValueError, TypeError):
                        pass
            if "notification_repeat_interval" in payload:
                try:
                    settings["notification_repeat_interval"] = max(0.8, min(10.0, round(float(payload["notification_repeat_interval"]), 1)))
                except (ValueError, TypeError):
                    pass
            if "speech_volume" in payload:
                try:
                    settings["speech_volume"] = max(0.0, min(1.0, float(payload["speech_volume"])))
                except (ValueError, TypeError):
                    pass
            for key in ("quiet_hours_start", "quiet_hours_end"):
                if key in payload:
                    value = str(payload[key])[:5]
                    if re.fullmatch(r"\d{2}:\d{2}", value):
                        hour, minute = map(int, value.split(":"))
                        if hour <= 23 and minute <= 59:
                            settings[key] = value
            if "speech_voice" in payload:
                voice = str(payload["speech_voice"] or "")[:200]
                known = {v.get("name") for v in self.speech_voices}
                settings["speech_voice"] = voice if not voice or voice in known else ""
            if "speech_prefix" in payload:
                settings["speech_prefix"] = str(payload["speech_prefix"]).strip()[:60] or "確認しました。"
            for key, valid in (
                ("notification_audio_mode", {"sound_popup", "popup_only"}),
                ("notification_environment", {"family_quiet", "normal", "clear", "silent", "custom"}),
                ("sound_profile", VALID_SOUND_PROFILES),
                ("ui_sound_profile", VALID_UI_SOUND_PROFILES),
                ("popup_position", VALID_POSITIONS),
                ("popup_size", VALID_SIZES),
                ("theme", VALID_THEMES),
                ("language", VALID_LANGUAGES),
                ("motion_intensity", {"calm", "balanced", "playful"}),
            ):
                if key in payload and payload[key] in valid:
                    settings[key] = payload[key]
            if "calendar_sync_minutes" in payload:
                try:
                    settings["calendar_sync_minutes"] = max(5, min(120, int(payload["calendar_sync_minutes"])))
                except (ValueError, TypeError):
                    pass
            self._persist()
            return {"ok": True, "settings": dict(settings)}

    def duplicate_event(self, event_id):
        with self.lock:
            source = next((e for e in self.data["events"] if e.get("id") == str(event_id)), None)
            if not source or source.get("external"):
                return {"ok": False, "error": "複製できる予定が見つかりません。"}
            clone = dict(source)
            clone["id"] = uuid.uuid4().hex
            clone["title"] = (str(source.get("title", "予定")) + "（コピー）")[:240]
            clone["completed"] = False
            clone["completed_at"] = None
            clone["last_fired"] = None
            clone["last_pre_fired"] = None
            clone["snooze_at"] = None
            clone["created_at"] = datetime.now().isoformat(timespec="seconds")
            self.data["events"].append(clone)
            self._persist()
            return {"ok": True, "event": dict(clone)}

    def delete_event(self, event_id):
        with self.lock:
            event = next((e for e in self.data["events"] if e.get("id") == str(event_id)), None)
            if not event:
                return {"ok": False, "error": "予定が見つかりません。"}
            if event.get("external"):
                return {"ok": False, "error": "外部予定は連携元で管理してください。"}
            self._undo_deleted.append(dict(event))
            self._undo_deleted = self._undo_deleted[-20:]
            self.data["events"] = [e for e in self.data["events"] if e.get("id") != str(event_id)]
            self._persist()
        return {"ok": True, "undo_available": True}

    def undo_delete_event(self):
        with self.lock:
            if not self._undo_deleted:
                return {"ok": False, "error": "元に戻せる削除履歴がありません。"}
            event = self._undo_deleted.pop()
            if any(x.get("id") == event.get("id") for x in self.data["events"]):
                return {"ok": False, "error": "同じ予定がすでに存在します。"}
            self.data["events"].append(event)
            self._persist()
        return {"ok": True}

    def bulk_event_action(self, event_ids, action):
        if not isinstance(event_ids, list):
            return {"ok": False, "error": "選択内容が正しくありません。"}
        ids = {str(x) for x in event_ids[:500]}
        changed = 0
        with self.lock:
            if action == "complete":
                stamp = datetime.now().isoformat(timespec="seconds")
                for event in self.data["events"]:
                    if event.get("id") in ids and not event.get("external") and not event.get("completed"):
                        event["completed"] = True
                        event["completed_at"] = stamp
                        event["snooze_at"] = None
                        changed += 1
            elif action == "delete":
                kept = []
                for event in self.data["events"]:
                    if event.get("id") in ids and not event.get("external"):
                        self._undo_deleted.append(dict(event)); changed += 1
                    else:
                        kept.append(event)
                self._undo_deleted = self._undo_deleted[-20:]
                self.data["events"] = kept
            else:
                return {"ok": False, "error": "対応していない操作です。"}
            if changed:
                self._persist()
        return {"ok": True, "changed": changed, "undo_available": action == "delete" and changed > 0}

    def toggle_event_subtask(self, event_id, index, checked):
        with self.lock:
            event = next((e for e in self.data["events"] if e.get("id") == str(event_id)), None)
            if not event or event.get("external"):
                return {"ok": False, "error": "予定を編集できません。"}
            checklist = event.get("checklist", [])
            try:
                index = int(index)
                if index < 0 or index >= len(checklist): raise IndexError()
            except (TypeError, ValueError, IndexError):
                return {"ok": False, "error": "チェック項目が見つかりません。"}
            item = checklist[index]
            if isinstance(item, dict): item["done"] = bool(checked)
            else: checklist[index] = {"text": str(item), "done": bool(checked)}
            event["checklist"] = checklist
            self._persist()
        return {"ok": True}

    def create_habit(self, name, color="mint", target=7):
        name = str(name or "").strip()[:80]
        if not name: return {"ok": False, "error": "習慣の名前を入力してください。"}
        with self.lock:
            if any(h.get("name", "").casefold() == name.casefold() for h in self.data.get("habits", [])):
                return {"ok": False, "error": "同じ名前の習慣がすでにあります。"}
            habit = {"id": uuid.uuid4().hex, "name": name, "color": color if color in ("mint", "blue", "violet", "amber", "rose") else "mint", "target": max(1, min(7, int(target or 7))), "created_at": date.today().isoformat(), "completed_dates": []}
            self.data.setdefault("habits", []).append(habit)
            self._persist()
        return {"ok": True, "habit": habit}

    def toggle_habit(self, habit_id, day=None):
        day = str(day or date.today().isoformat())[:10]
        try: date.fromisoformat(day)
        except ValueError: return {"ok": False, "error": "日付が正しくありません。"}
        with self.lock:
            habit = next((h for h in self.data.get("habits", []) if h.get("id") == str(habit_id)), None)
            if not habit: return {"ok": False, "error": "習慣が見つかりません。"}
            dates = set(habit.get("completed_dates", []))
            if day in dates: dates.remove(day)
            else: dates.add(day)
            habit["completed_dates"] = sorted(dates)[-500:]
            self._persist()
            done = day in dates
        return {"ok": True, "done": done}

    def delete_habit(self, habit_id):
        with self.lock:
            before = len(self.data.get("habits", []))
            self.data["habits"] = [h for h in self.data.get("habits", []) if h.get("id") != str(habit_id)]
            if len(self.data["habits"]) == before: return {"ok": False, "error": "習慣が見つかりません。"}
            self._persist()
        return {"ok": True}

    def record_focus_session(self, minutes, label="集中"):
        try: minutes = max(1, min(600, int(minutes)))
        except (TypeError, ValueError): return {"ok": False, "error": "時間が正しくありません。"}
        with self.lock:
            record = {"id": uuid.uuid4().hex, "minutes": minutes, "label": str(label or "集中")[:80], "date": date.today().isoformat(), "created_at": datetime.now().isoformat(timespec="seconds")}
            self.data.setdefault("focus_sessions", []).append(record)
            self.data["focus_sessions"] = self.data["focus_sessions"][-1000:]
            self._persist()
        return {"ok": True, "session": record}

    def notify_focus_complete(self, minutes, label="集中タイマー"):
        try:
            minutes = max(1, min(600, int(minutes)))
        except (TypeError, ValueError):
            minutes = 25
        with self.lock:
            settings = dict(self.data["settings"])
        launch_popup({
            "id": "focus-complete-" + uuid.uuid4().hex,
            "title": "集中時間が終了しました" if settings.get("language") != "en" else "Focus session completed",
            "details": f"{minutes}分の集中を記録しました。少し休憩しましょう。" if settings.get("language") != "en" else f"Your {minutes}-minute focus session is recorded. Take a short break.",
            "time": datetime.now().strftime("%H:%M"),
            "settings": settings,
            "speech_available": bool(self.speech_voices),
            "test": False,
            "notice_kind": "focus",
        })
        return {"ok": True}

    def create_backup(self):
        with self.lock:
            snapshot = json.loads(json.dumps(self.data, ensure_ascii=False))
        stamp = datetime.now().strftime("%Y%m%d-%H%M%S")
        try:
            import tkinter as tk
            from tkinter import filedialog
            root = tk.Tk(); root.withdraw()
            try: root.attributes("-topmost", True)
            except Exception: pass
            target = filedialog.asksaveasfilename(parent=root, title="完全バックアップを保存", initialdir=str(BACKUP_DIR), initialfile=f"nyonyo-backup-{stamp}.nyo.json", defaultextension=".json", filetypes=[("NyoNyo backup", "*.json"), ("JSON", "*.json")])
            root.destroy()
            if not target: return {"ok": False, "cancelled": True}
            Path(target).write_text(json.dumps({"product":"NyoNyoPlanner","version":APP_VERSION,"backup":snapshot}, ensure_ascii=False, indent=2), encoding="utf-8")
            return {"ok": True, "path": target}
        except Exception as exc:
            logging.exception("バックアップ保存に失敗")
            return {"ok": False, "error": str(exc)}

    def restore_backup(self, payload):
        if not isinstance(payload, dict): return {"ok": False, "error": "バックアップ形式が正しくありません。"}
        snapshot = payload.get("backup", payload)
        if not isinstance(snapshot, dict) or not isinstance(snapshot.get("events"), list):
            return {"ok": False, "error": "予定データを含むバックアップではありません。"}
        if len(snapshot.get("events", [])) > 10000: return {"ok": False, "error": "予定が多すぎます。10,000件以内にしてください。"}
        with self.lock:
            before = self.data
            try:
                restored = _default_data()
                restored["events"] = snapshot.get("events", [])
                restored["settings"].update(snapshot.get("settings", {}))
                restored["integrations"] = snapshot.get("integrations", []) if isinstance(snapshot.get("integrations", []), list) else []
                restored["habits"] = snapshot.get("habits", []) if isinstance(snapshot.get("habits", []), list) else []
                restored["focus_sessions"] = snapshot.get("focus_sessions", []) if isinstance(snapshot.get("focus_sessions", []), list) else []
                restored["activity_log"] = snapshot.get("activity_log", []) if isinstance(snapshot.get("activity_log", []), list) else []
                restored["achievements"] = snapshot.get("achievements", []) if isinstance(snapshot.get("achievements", []), list) else []
                restored["player_profile"] = snapshot.get("player_profile", {"level": 1, "xp_total": 0}) if isinstance(snapshot.get("player_profile", {}), dict) else {"level": 1, "xp_total": 0}
                restored["pending_achievement_unlocks"] = snapshot.get("pending_achievement_unlocks", []) if isinstance(snapshot.get("pending_achievement_unlocks", []), list) else []
                restored["pending_level_ups"] = snapshot.get("pending_level_ups", []) if isinstance(snapshot.get("pending_level_ups", []), list) else []
                restored["onboarding_completed"] = bool(snapshot.get("onboarding_completed", False))
                self.data = restored
                self._persist()
            except Exception as exc:
                self.data = before
                return {"ok": False, "error": f"復元に失敗しました: {exc}"}
        return {"ok": True, "count": len(self.data["events"])}

    def export_events(self, export_format, filters=None):
        """Export selected plans through a native Windows Save As dialog."""
        export_format = str(export_format or "").lower().strip()
        if export_format not in ("json", "csv", "ics", "html", "md"):
            return {"ok": False, "error": "対応していない書き出し形式です。"}
        filters = filters if isinstance(filters, dict) else {}
        scope = str(filters.get("scope", "all")).lower()
        allowed_scopes = {"all", "active", "completed", "today", "tomorrow", "next7", "next30", "overdue", "high", "with_notes", "recurring"}
        if scope not in allowed_scopes:
            scope = "all"
        with self.lock:
            events = [dict(e) for e in self.data["events"] if not e.get("deleted")]
        today = date.today()
        tomorrow = today + timedelta(days=1)
        end7, end30 = today + timedelta(days=7), today + timedelta(days=30)
        def event_day(event):
            try:
                return date.fromisoformat(str(event.get("date", ""))[:10])
            except Exception:
                return None
        if scope != "all":
            selected = []
            for event in events:
                day = event_day(event)
                completed = bool(event.get("completed"))
                repeat = str(event.get("repeat", "none")) != "none"
                keep = True
                if scope == "active": keep = not completed
                elif scope == "completed": keep = completed
                elif scope == "today": keep = day == today
                elif scope == "tomorrow": keep = day == tomorrow
                elif scope == "next7": keep = day is not None and today <= day <= end7
                elif scope == "next30": keep = day is not None and today <= day <= end30
                elif scope == "overdue": keep = day is not None and day < today and not completed and not repeat
                elif scope == "high": keep = str(event.get("priority", "normal")) in ("high", "urgent")
                elif scope == "with_notes": keep = bool(str(event.get("details", "")).strip() or event.get("tags") or event.get("checklist"))
                elif scope == "recurring": keep = repeat
                if keep: selected.append(event)
            events = selected
        stamp = date.today().isoformat()
        defaults = {
            "json": (f"nyonyo-plans-{stamp}.json", "JSON files", "*.json"),
            "csv": (f"nyonyo-plans-{stamp}.csv", "CSV files", "*.csv"),
            "ics": (f"nyonyo-calendar-{stamp}.ics", "iCalendar files", "*.ics"),
            "html": (f"nyonyo-plans-{stamp}.html", "HTML files", "*.html"),
            "md": (f"nyonyo-plans-{stamp}.md", "Markdown files", "*.md"),
        }
        default_name, file_label, pattern = defaults[export_format]
        try:
            import tkinter as tk
            from tkinter import filedialog
            root_window = tk.Tk()
            root_window.withdraw()
            try: root_window.attributes("-topmost", True)
            except Exception: pass
            target = filedialog.asksaveasfilename(
                parent=root_window, title="予定データを書き出す", initialdir=str(EXPORT_DIR), initialfile=default_name,
                defaultextension="." + export_format,
                filetypes=[(file_label, pattern), ("All files", "*.*")],
            )
            root_window.destroy()
            if not target: return {"ok": False, "cancelled": True}
            target_path = Path(target)
            if export_format == "json":
                content = json.dumps({"format": "NyoNyoPlanner", "version": 3,
                                      "exported_at": datetime.now().astimezone().isoformat(),
                                      "filter": scope, "events": events}, ensure_ascii=False, indent=2)
                target_path.write_text(content, encoding="utf-8")
            elif export_format == "csv":
                import csv, io
                buffer = io.StringIO(newline="")
                writer = csv.writer(buffer, lineterminator="\r\n")
                writer.writerow(["title", "date", "time", "details", "repeat", "completed", "category", "priority", "location", "url", "duration", "reminder_minutes", "tags", "checklist", "color", "repeat_days"])
                for event in events:
                    writer.writerow([event.get("title", ""), event.get("date", ""), event.get("time", ""),
                                     event.get("details", ""), event.get("repeat", "none"), str(bool(event.get("completed"))).lower(),
                                     event.get("category", "その他"), event.get("priority", "normal"), event.get("location", ""),
                                     event.get("url", ""), event.get("duration", 30), event.get("reminder_minutes", 0),
                                     ",".join(event.get("tags", [])),
                                     "\n".join(x.get("text", "") if isinstance(x, dict) else str(x) for x in event.get("checklist", [])),
                                     event.get("color", "default"), ";".join(str(x) for x in event.get("repeat_days", []))])
                target_path.write_text("\ufeff" + buffer.getvalue(), encoding="utf-8")
            elif export_format == "ics":
                target_path.write_text(_serialize_ics(events), encoding="utf-8", newline="")
            elif export_format == "html":
                import html as html_module
                rows = []
                for event in events:
                    rows.append("<tr>" + "".join(f"<td>{html_module.escape(str(value or ''))}</td>" for value in (
                        event.get("date", ""), event.get("time", ""), event.get("title", ""),
                        event.get("category", ""), event.get("priority", ""), event.get("details", ""))) + "</tr>")
                document = "<!doctype html><html lang='ja'><meta charset='utf-8'><title>にょきっと予定管理</title><style>body{font-family:system-ui,sans-serif;margin:2rem;color:#26334b}table{border-collapse:collapse;width:100%}th,td{border:1px solid #dce2ed;padding:.65rem;text-align:left;vertical-align:top}th{background:#eef3f7}tr:nth-child(even){background:#f8fafc}</style><h1>予定一覧</h1><p>出力日: " + stamp + " / " + str(len(events)) + "件</p><table><thead><tr><th>日付</th><th>時刻</th><th>予定</th><th>カテゴリ</th><th>優先度</th><th>メモ</th></tr></thead><tbody>" + "".join(rows) + "</tbody></table></html>"
                target_path.write_text(document, encoding="utf-8")
            else:
                lines = ["# 予定一覧", "", f"出力日: {stamp} / {len(events)}件", ""]
                for event in events:
                    lines.extend([f"## {event.get('date','')} {event.get('time','')} — {event.get('title','(無題)')}",
                                  f"- カテゴリ: {event.get('category','その他')} / 優先度: {event.get('priority','normal')} / 状態: {'完了' if event.get('completed') else '未完了'}"])
                    if event.get("details"): lines.append("- メモ: " + str(event["details"]).replace("\n", "  \n  "))
                    if event.get("location"): lines.append("- 場所: " + str(event["location"]))
                    lines.append("")
                target_path.write_text("\n".join(lines), encoding="utf-8")
            return {"ok": True, "path": str(target_path), "count": len(events), "format": export_format, "scope": scope}
        except Exception as exc:
            logging.exception("予定データの書き出しに失敗しました")
            return {"ok": False, "error": f"ファイルを書き出せませんでした: {exc}"}

    def add_calendar_feed(self, name, url):
        name = str(name or "外部カレンダー").strip()[:60] or "外部カレンダー"
        try:
            clean_url = _normalize_and_validate_feed_url(url)
        except Exception as exc:
            return {"ok": False, "error": str(exc)}
        feed = {"id": uuid.uuid4().hex, "name": name, "url": clean_url,
                "enabled": True, "last_sync": None, "status": "未同期", "event_count": 0}
        with self.lock:
            if any(x.get("url") == clean_url for x in self.data.get("integrations", [])):
                return {"ok": False, "error": "このカレンダーURLはすでに登録されています。"}
            self.data.setdefault("integrations", []).append(feed)
            self._persist()
        result = self.sync_calendar_feed(feed["id"])
        return {"ok": True, "feed": {k: v for k, v in feed.items() if k != "url"},
                "sync": result}

    def remove_calendar_feed(self, feed_id):
        with self.lock:
            feed = next((x for x in self.data.get("integrations", []) if x.get("id") == str(feed_id)), None)
            if not feed:
                return {"ok": False, "error": "連携カレンダーが見つかりません。"}
            self.data["integrations"] = [x for x in self.data.get("integrations", []) if x.get("id") != str(feed_id)]
            self.data["events"] = [e for e in self.data["events"] if e.get("source_id") != str(feed_id)]
            self._persist()
        return {"ok": True}

    def sync_calendar_feed(self, feed_id):
        with self.lock:
            feed = next((dict(x) for x in self.data.get("integrations", []) if x.get("id") == str(feed_id)), None)
        if not feed:
            return {"ok": False, "error": "連携カレンダーが見つかりません。"}
        try:
            raw = _fetch_ics_feed(feed["url"])
            parsed = _parse_ics_feed(raw)
            if not parsed and "BEGIN:VCALENDAR" not in raw.upper():
                raise ValueError("カレンダー形式のデータではありません。URLを確認してください。")
            now_stamp = datetime.now().isoformat(timespec="seconds")
            seen = set()
            cancelled_uids = set()
            changed = 0
            with self.lock:
                current_feed = next((x for x in self.data.get("integrations", []) if x.get("id") == str(feed_id)), None)
                if current_feed is None:
                    return {"ok": False, "error": "連携カレンダーが削除されました。"}
                existing = {e.get("source_uid"): e for e in self.data["events"] if e.get("source_id") == str(feed_id)}
                for item in parsed:
                    source_uid = item["uid"]
                    seen.add(source_uid)
                    if item.get("cancelled"):
                        cancelled_uids.add(source_uid)
                        continue
                    current = existing.get(source_uid)
                    event_id = current.get("id") if current else uuid.uuid5(uuid.NAMESPACE_URL, f"nyonyo:{feed_id}:{source_uid}").hex
                    schedule_changed = bool(current) and any(current.get(key) != item.get(key) for key in ("date", "time", "repeat", "repeat_days"))
                    event = {
                        "id": event_id, "title": item["title"][:240], "details": item["details"][:5000],
                        "date": item["date"], "time": item["time"], "repeat": item["repeat"],
                        "repeat_days": item.get("repeat_days", []),
                        "completed": bool(current.get("completed", False)) if current else False,
                        "last_fired": None if schedule_changed else (current.get("last_fired") if current else None),
                        "snooze_at": None if schedule_changed else (current.get("snooze_at") if current else None),
                        "created_at": current.get("created_at", now_stamp) if current else now_stamp,
                        "external": True, "source_id": str(feed_id), "source_uid": source_uid,
                        "source_name": feed.get("name", "外部カレンダー"),
                    }
                    if current:
                        current.update(event)
                    else:
                        self.data["events"].append(event)
                    changed += 1
                # A valid empty calendar means all previously subscribed events were removed.
                self.data["events"] = [e for e in self.data["events"]
                                        if not (e.get("source_id") == str(feed_id) and
                                                (e.get("source_uid") in cancelled_uids or e.get("source_uid") not in seen))]
                current_feed.update({"last_sync": now_stamp, "status": "同期済み",
                                     "event_count": sum(1 for item in parsed if not item.get("cancelled"))})
                self._persist()
            return {"ok": True, "count": len(parsed), "updated": changed, "status": "同期済み"}
        except Exception as exc:
            # Never leak a private iCalendar URL/token into status text or logs.
            safe_error = re.sub(r"https?://\S+", "[URL]", str(exc))[:160]
            with self.lock:
                current_feed = next((x for x in self.data.get("integrations", []) if x.get("id") == str(feed_id)), None)
                if current_feed:
                    current_feed["status"] = f"同期エラー: {safe_error}"
                    self._persist()
            logging.warning("カレンダー同期失敗 (feed_id=%s): %s", feed_id, safe_error)
            return {"ok": False, "error": safe_error}

    def sync_all_calendars(self):
        with self.lock:
            feed_ids = [x.get("id") for x in self.data.get("integrations", []) if x.get("enabled", True)]
        return [{"id": fid, **self.sync_calendar_feed(fid)} for fid in feed_ids]

    def set_autostart(self, enabled, start_hidden=None):
        if os.name != "nt":
            return {"ok": False, "error": "Windowsでのみ利用できる機能です。"}
        link = _autostart_link()
        if not link:
            return {"ok": False, "error": "Windowsのスタートアップフォルダーを確認できません。"}
        try:
            with self.lock:
                if start_hidden is not None:
                    self.data["settings"]["start_hidden"] = bool(start_hidden)
                    self._persist()
                hidden = bool(self.data["settings"].get("start_hidden", True))
            if enabled:
                link.parent.mkdir(parents=True, exist_ok=True)
                _create_windows_shortcut(link, hidden)
            elif link.exists():
                link.unlink()
            return {"ok": True, "enabled": bool(enabled)}
        except Exception as exc:
            logging.exception("Windows自動起動設定に失敗しました")
            return {"ok": False, "error": f"自動起動を変更できませんでした: {exc}"}

    def create_desktop_shortcut(self):
        if os.name != "nt":
            return {"ok": False, "error": "Windowsでのみ利用できる機能です。"}
        try:
            desktop = _desktop_dir()
            desktop.mkdir(parents=True, exist_ok=True)
            path = desktop / DESKTOP_LINK_NAME
            _create_windows_shortcut(path, False, True)
            return {"ok": True, "path": str(path), "hotkey": GLOBAL_SHORTCUT_TEXT}
        except Exception as exc:
            logging.exception("デスクトップショートカット作成に失敗しました")
            return {"ok": False, "error": f"ショートカットを作成できませんでした: {exc}"}

    def open_data_folder(self):
        try:
            DATA_DIR.mkdir(parents=True, exist_ok=True)
            if os.name == "nt":
                os.startfile(str(DATA_DIR))
            elif sys.platform == "darwin":
                subprocess.Popen(["open", str(DATA_DIR)])
            else:
                subprocess.Popen(["xdg-open", str(DATA_DIR)])
            return {"ok": True, "path": str(DATA_DIR)}
        except Exception as exc:
            logging.exception("データフォルダーを開けませんでした")
            return {"ok": False, "error": f"保存フォルダーを開けませんでした: {exc}"}

    def test_sound(self):
        with self.lock:
            settings = dict(self.data["settings"])
        settings["speech_enabled"] = False
        settings["sound_enabled"] = True
        if settings.get("sound_profile") == "none" or int(settings.get("sound_volume", 0)) <= 0:
            return {"ok": True, "silent": True}
        launch_popup({
            "id": "sound-test-" + uuid.uuid4().hex,
            "title": "効果音テスト",
            "details": "選択した通知音を確認しています。",
            "time": datetime.now().strftime("%H:%M"),
            "settings": settings,
            "test": True,
            "speech_only": False,
            "sound_only": True,
        })
        return {"ok": True}

    def test_notification(self):
        with self.lock:
            settings = dict(self.data["settings"])
        launch_popup({
            "id": "test-" + uuid.uuid4().hex,
            "speech_available": bool(self.speech_voices),
            "title": "通知テスト",
            "details": "音声と通知表示の設定を確認しています。",
            "time": datetime.now().strftime("%H:%M"),
            "settings": settings,
            "test": True,
        })
        return {"ok": True, "voice_count": len(self.speech_voices)}

    def test_speech(self):
        with self.lock:
            settings = dict(self.data["settings"])
        if not self.speech_voices:
            language_hint = "English" if settings.get("language") == "en" else "日本語"
            return {
                "ok": False,
                "voice_count": 0,
                "error": f"Windowsに利用可能な音声が見つかりません。Windowsの音声設定で{language_hint}音声を追加してから、アプリを再起動してください。",
            }
        language = str(settings.get("language", "ja"))
        data = {
            "text": "Acknowledged." if language == "en" else "確認しました。",
            "voice": str(settings.get("speech_voice", "")),
            "language": language,
            "rate": max(-10, min(10, round((int(settings.get("speech_rate", 175)) - 175) / 8))),
            "volume": max(0, min(100, round(float(settings.get("speech_volume", 0.72)) * 100))),
        }
        encoded_payload = base64.b64encode(json.dumps(data, ensure_ascii=False).encode("utf-8")).decode("ascii")
        script = rf"""
$ErrorActionPreference = 'Stop'
$p = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('{encoded_payload}')) | ConvertFrom-Json
Add-Type -AssemblyName System.Speech
$s = New-Object System.Speech.Synthesis.SpeechSynthesizer
try {{
  if ([string]$p.voice) {{
    try {{ $s.SelectVoice([string]$p.voice) }} catch {{ }}
  }} else {{
    $prefix = if ([string]$p.language -eq 'en') {{ 'en*' }} else {{ 'ja*' }}
    $preferred = @($s.GetInstalledVoices() | Where-Object {{ $_.Enabled -and $_.VoiceInfo.Culture.Name -like $prefix }})
    if ($preferred.Count -eq 0) {{ $preferred = @($s.GetInstalledVoices() | Where-Object {{ $_.Enabled }}) }}
    if ($preferred.Count -gt 0) {{ $s.SelectVoice($preferred[0].VoiceInfo.Name) }}
  }}
  $s.Rate = [int]$p.rate
  $s.Volume = [int]$p.volume
  $s.Speak([string]$p.text)
}} finally {{ $s.Dispose() }}
"""
        try:
            result = _run_powershell(script, timeout=45)
            if result.returncode != 0:
                detail = (result.stderr or result.stdout or "音声合成がエラーを返しました。").strip()
                logging.error("読み上げテスト失敗: %s", detail)
                return {"ok": False, "voice_count": len(self.speech_voices), "error": f"読み上げに失敗しました: {detail[:400]}"}
            return {"ok": True, "voice_count": len(self.speech_voices), "message": "確認メッセージの音声テストが完了しました。"}
        except Exception as exc:
            logging.exception("読み上げテストで例外が発生しました")
            return {"ok": False, "voice_count": len(self.speech_voices), "error": f"音声テストを実行できませんでした: {exc}"}

    def fire_due_events(self):
        now = datetime.now()
        to_notify = []
        with self.lock:
            settings = dict(self.data["settings"])
            for event in self.data["events"]:
                if event.get("completed"):
                    continue
                snooze_at = event.get("snooze_at")
                if snooze_at:
                    try:
                        snooze_dt = datetime.fromisoformat(snooze_at)
                        if now >= snooze_dt:
                            event["snooze_at"] = None
                            to_notify.append(event)
                    except ValueError:
                        event["snooze_at"] = None
                    continue
                repeat = event.get("repeat", "none")
                due = _parse_due(event, now.date())
                if due is None:
                    continue
                # For recurring plans, move to the next occurrence after today's one
                # has passed or already fired. This also allows a reminder on the day
                # before a weekly event without firing on unrelated weekdays.
                if repeat in ("daily", "weekly") and event.get("last_fired") == due.date().isoformat():
                    due = _parse_due(event, now.date() + timedelta(days=1)) or due
                occurrence = due.date().isoformat()
                lead_minutes = max(0, min(1440, int(event.get("reminder_minutes", 0) or 0)))
                if lead_minutes and now < due:
                    lead_due = due - timedelta(minutes=lead_minutes)
                    if now >= lead_due and event.get("last_pre_fired") != occurrence:
                        event["last_pre_fired"] = occurrence
                        pre_event = dict(event)
                        pre_event["title"] = f"まもなく：{event.get('title', '')}"
                        pre_event["details"] = (f"開始まで約{lead_minutes}分です。\n" + str(event.get("details", ""))).strip()
                        pre_event["_pre_notification"] = True
                        to_notify.append(pre_event)
                if now < due:
                    continue
                if event.get("last_fired") == occurrence:
                    continue
                event["last_fired"] = occurrence
                if (now - due).total_seconds() <= 180:
                    to_notify.append(event)
            if to_notify:
                self._persist()
        quiet = False
        if settings.get("quiet_hours_enabled"):
            try:
                now_minutes = now.hour * 60 + now.minute
                sh, sm = map(int, str(settings.get("quiet_hours_start", "22:00")).split(":"))
                eh, em = map(int, str(settings.get("quiet_hours_end", "07:00")).split(":"))
                start_minutes, end_minutes = sh * 60 + sm, eh * 60 + em
                quiet = (start_minutes <= now_minutes < end_minutes) if start_minutes < end_minutes else (now_minutes >= start_minutes or now_minutes < end_minutes)
            except Exception:
                quiet = False
        for event in to_notify:
            event_settings = dict(settings)
            if quiet:
                event_settings["sound_enabled"] = False
                event_settings["speech_enabled"] = False
                event_settings["acknowledgement_sound_enabled"] = False
                event_settings["notification_repeat_enabled"] = False
                if not int(event_settings.get("auto_close_seconds", 0) or 0):
                    event_settings["auto_close_seconds"] = 25
            launch_popup({
                "id": event["id"],
                "speech_available": bool(self.speech_voices),
                "title": event["title"],
                "details": event.get("details", ""),
                "time": event.get("time", ""),
                "settings": event_settings,
                "test": False,
            })

    def snooze(self, event_id, minutes=None):
        with self.lock:
            event = next((e for e in self.data["events"] if e.get("id") == str(event_id)), None)
            if not event:
                return False
            interval = minutes if minutes is not None else self.data["settings"].get("snooze_minutes", 5)
            try:
                interval = max(1, min(120, int(interval)))
            except (TypeError, ValueError):
                interval = 5
            event["snooze_at"] = (datetime.now() + timedelta(minutes=interval)).isoformat(timespec="seconds")
            self._persist()
            return True


def launch_popup(payload):
    try:
        popup_file = tempfile.NamedTemporaryFile(
            mode="w", encoding="utf-8", suffix=".json", prefix="nyon_popup_", delete=False, dir=str(TEMP_DIR)
        )
        with popup_file:
            json.dump(payload, popup_file, ensure_ascii=False)
        creation_flags = 0
        if os.name == "nt":
            creation_flags = getattr(subprocess, "CREATE_NEW_PROCESS_GROUP", 0) | getattr(subprocess, "DETACHED_PROCESS", 0)
        python = sys.executable
        if python.lower().endswith("python.exe"):
            pythonw = python[:-10] + "pythonw.exe"
            if Path(pythonw).exists():
                python = pythonw
        command = ([sys.executable, "--popup", str(popup_file.name)] if IS_FROZEN
                   else [python, str(APP_DIR / "popup.py"), popup_file.name])
        subprocess.Popen(
            command,
            cwd=str(APP_DIR),
            stdin=subprocess.DEVNULL,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            creationflags=creation_flags,
        )
    except Exception:
        logging.exception("通知ポップアップを起動できませんでした")


class SnoozeHandler(BaseHTTPRequestHandler):
    api: PlannerAPI | None = None
    activate_callback = None

    def do_GET(self):
        parsed = urlparse(self.path)
        if parsed.path == "/snooze":
            query = parse_qs(parsed.query)
            event_id = query.get("id", [""])[0]
            minutes = query.get("minutes", [None])[0]
            ok = self.api.snooze(event_id, minutes) if self.api and event_id else False
            body = b"OK" if ok else b"NOT FOUND"
            self.send_response(200 if ok else 404)
        elif parsed.path == "/activate":
            if callable(self.activate_callback):
                self.activate_callback()
            body = b"OK"
            self.send_response(200)
        else:
            body = b"NOT FOUND"
            self.send_response(404)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, *_args):
        return


def start_snooze_server(api, activate_callback):
    SnoozeHandler.api = api
    SnoozeHandler.activate_callback = activate_callback
    try:
        server = ThreadingHTTPServer((SNOOZE_HOST, SNOOZE_PORT), SnoozeHandler)
        threading.Thread(target=server.serve_forever, daemon=True, name="local-control-server").start()
        return server
    except OSError:
        logging.exception("ローカル制御サーバーを開始できませんでした")
        return None


def create_tray_icon(window, runtime):
    try:
        import pystray
        from PIL import Image, ImageDraw

        tray_asset = RESOURCE_DIR / "assets" / "NyoNyoPlanner-tray.png"
        if tray_asset.exists():
            image = Image.open(tray_asset).convert("RGBA").resize((64, 64))
        else:
            image = Image.new("RGBA", (64, 64), (0, 0, 0, 0))
            draw = ImageDraw.Draw(image)
            draw.rounded_rectangle((4, 4, 60, 60), radius=16, fill=(29, 43, 70, 255), outline=(121, 226, 193, 255), width=2)
            draw.rounded_rectangle((17, 36, 25, 51), radius=4, fill=(121, 226, 193, 255))
            draw.rounded_rectangle((28, 22, 36, 51), radius=4, fill=(145, 137, 239, 255))
            draw.rounded_rectangle((39, 30, 47, 51), radius=4, fill=(121, 226, 193, 255))

        def show_app(_icon=None, _item=None):
            try:
                window.show()
                window.restore()
            except Exception:
                logging.exception("トレイから画面を開けませんでした")

        def quit_app(icon, _item=None):
            runtime["allow_exit"] = True
            try:
                icon.stop()
            except Exception:
                pass
            try:
                window.destroy()
            except Exception:
                logging.exception("アプリ終了時にエラーが発生しました")

        icon = pystray.Icon(
            "NyoNyoPlanner",
            image,
            APP_NAME,
            menu=pystray.Menu(
                pystray.MenuItem("画面を開く", show_app, default=True),
                pystray.Menu.SEPARATOR,
                pystray.MenuItem("終了", quit_app),
            ),
        )
        runtime["tray"] = icon
        threading.Thread(target=icon.run, daemon=True, name="system-tray").start()
        return True
    except Exception:
        logging.exception("システムトレイの初期化に失敗しました")
        return False


def main():
    if _activate_existing_instance():
        return

    try:
        # Keep Chromium/WebView2 profile, local storage and cache in the app-owned data folder.
        os.environ.setdefault("WEBVIEW2_USER_DATA_FOLDER", str(WEBVIEW_DIR))
        os.environ.setdefault("PYTHONDONTWRITEBYTECODE", "1")
        import webview
    except Exception:
        logging.exception("pywebviewを読み込めません")
        try:
            import tkinter as tk
            from tkinter import messagebox
            root = tk.Tk()
            root.withdraw()
            messagebox.showerror(APP_NAME, "必要な部品を読み込めませんでした。\nrun.bat をもう一度実行してください。\n\n詳細: " + str(LOG_FILE))
            root.destroy()
        except Exception:
            pass
        return

    api = PlannerAPI()
    runtime = {"window": None, "tray": None, "allow_exit": False, "show_pending": False}

    def show_window():
        window = runtime.get("window")
        if window is None:
            runtime["show_pending"] = True
            return
        try:
            window.show()
            window.restore()
        except Exception:
            logging.exception("画面の再表示に失敗しました")

    server = start_snooze_server(api, show_window)

    def monitor():
        while not runtime["allow_exit"]:
            try:
                api.fire_due_events()
            except Exception:
                logging.exception("予定の時刻チェック中にエラーが発生しました")
            time.sleep(1)

    def calendar_monitor():
        # Calendar network requests run separately so they never delay local reminders.
        while not runtime["allow_exit"]:
            try:
                if api.data.get("integrations"):
                    api.sync_all_calendars()
            except Exception:
                logging.exception("外部カレンダーの自動同期に失敗しました")
            with api.lock:
                interval = max(5, min(120, int(api.data["settings"].get("calendar_sync_minutes", 15))))
            for _ in range(interval * 12):
                if runtime["allow_exit"]:
                    return
                time.sleep(5)

    threading.Thread(target=monitor, daemon=True, name="schedule-monitor").start()
    threading.Thread(target=calendar_monitor, daemon=True, name="calendar-monitor").start()

    window = webview.create_window(
        APP_NAME,
        url=(UI_DIR / "index.html").as_uri(),
        js_api=api,
        width=1360,
        height=900,
        min_size=(980, 680),
        background_color="#f4f6fb",
        text_select=True,
        hidden=("--background" in sys.argv),
    )
    runtime["window"] = window
    tray_ready = create_tray_icon(window, runtime) if os.name == "nt" else False

    def on_closing():
        if runtime["allow_exit"]:
            return True
        if api.data["settings"].get("close_to_tray", True):
            try:
                if tray_ready:
                    window.hide()
                else:
                    window.minimize()
            except Exception:
                logging.exception("ウィンドウを隠す処理に失敗しました")
            return False
        runtime["allow_exit"] = True
        try:
            if runtime.get("tray"):
                runtime["tray"].stop()
        except Exception:
            pass
        return True

    def on_loaded():
        if "--background" in sys.argv:
            try:
                window.hide()
            except Exception:
                pass
        if runtime.get("show_pending"):
            show_window()

    window.events.closing += on_closing
    window.events.loaded += on_loaded

    try:
        icon_path = RESOURCE_DIR / "assets" / "NyoNyoPlanner.ico"
        if icon_path.exists():
            webview.start(debug=False, icon=str(icon_path))
        else:
            webview.start(debug=False)
    except Exception:
        logging.exception("アプリ画面の起動に失敗しました")
        raise
    finally:
        runtime["allow_exit"] = True
        try:
            if runtime.get("tray"):
                runtime["tray"].stop()
        except Exception:
            pass
        if server:
            try:
                server.shutdown()
                server.server_close()
            except Exception:
                pass


if __name__ == "__main__":
    if "--popup" in sys.argv:
        try:
            from popup import main as popup_main
            popup_index = sys.argv.index("--popup")
            popup_path = sys.argv[popup_index + 1] if popup_index + 1 < len(sys.argv) else None
            popup_main(popup_path)
        except Exception:
            logging.exception("通知ポップアップの表示に失敗しました")
    else:
        main()
