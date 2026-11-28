from __future__ import annotations

import base64
import json
import logging
import math
import os
import struct
import subprocess
import sys
import tempfile
import threading
import urllib.parse
import urllib.request
import wave
from pathlib import Path

IS_FROZEN = bool(getattr(sys, "frozen", False))
APP_DIR = Path(sys.executable).resolve().parent if IS_FROZEN else Path(__file__).resolve().parent
DATA_DIR = APP_DIR / "data"
LOG_DIR = DATA_DIR / "logs"
TEMP_DIR = DATA_DIR / "temp"
for _folder in (DATA_DIR, LOG_DIR, TEMP_DIR):
    _folder.mkdir(parents=True, exist_ok=True)


def _powershell_path():
    import shutil
    return shutil.which("powershell.exe") or shutil.which("powershell")


def _log_speech_error(message):
    try:
        with (LOG_DIR / "speech.log").open("a", encoding="utf-8") as stream:
            stream.write(str(message).strip() + "\n")
    except Exception:
        pass


def speak(payload, stop_event=None):
    """Speak one reminder. Returns True only when Windows speech completed successfully."""
    settings = payload.get("settings", {})
    if not settings.get("speech_enabled", True):
        return False

    title = str(payload.get("title", "予定のお知らせ"))
    details = str(payload.get("details", ""))
    language = str(settings.get("language", "ja"))
    prefix = str(settings.get("speech_prefix", "予定のお知らせです。"))
    if language == "en" and prefix == "予定のお知らせです。":
        prefix = "A reminder for you. "
    if prefix and not prefix.endswith(("。", "!", "！", ".", "、")):
        prefix += ". " if language == "en" else "。"
    if payload.get("acknowledgement") and not title:
        # The configured confirmation phrase is already a complete sentence.
        spoken = prefix
    else:
        spoken = f"{prefix}{title}. " if language == "en" else f"{prefix}{title}。"
    if details and settings.get("speech_read_details", True):
        if payload.get("acknowledgement"):
            spoken += (f" {details}." if language == "en" else f"{details}。")
        else:
            spoken += (f"Note: {details}." if language == "en" else f"メモは、{details}。")

    powershell = _powershell_path()
    if not powershell:
        _log_speech_error("Windows PowerShell が見つからず、読み上げを開始できませんでした。")
        return False

    data = {
        "text": spoken[:700],
        "voice": str(settings.get("speech_voice", "")),
        "rate": max(-10, min(10, round((int(settings.get("speech_rate", 175)) - 175) / 8))),
        "volume": max(0, min(100, round(float(settings.get("speech_volume", 0.72)) * 100))),
        "language": language,
    }
    encoded_payload = base64.b64encode(json.dumps(data, ensure_ascii=False).encode("utf-8")).decode("ascii")
    script = rf"""
$ErrorActionPreference = 'Stop'
$p = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('{encoded_payload}')) | ConvertFrom-Json
Add-Type -AssemblyName System.Speech
$s = New-Object System.Speech.Synthesis.SpeechSynthesizer
try {{
  if ([string]$p.voice) {{
    $s.SelectVoice([string]$p.voice)
  }} else {{
    $prefix = if ([string]$p.language -eq 'en') {{ 'en*' }} else {{ 'ja*' }}
    $preferred = @($s.GetInstalledVoices() | Where-Object {{ $_.Enabled -and $_.VoiceInfo.Culture.Name -like $prefix }})
    if ($preferred.Count -eq 0) {{ $preferred = @($s.GetInstalledVoices() | Where-Object {{ $_.Enabled }}) }}
    if ($preferred.Count -eq 0) {{ throw '利用可能な音声がありません。' }}
    $s.SelectVoice($preferred[0].VoiceInfo.Name)
  }}
  $s.Rate = [int]$p.rate
  $s.Volume = [int]$p.volume
  $s.Speak([string]$p.text)
}} finally {{ $s.Dispose() }}
"""
    command = base64.b64encode(script.encode("utf-16le")).decode("ascii")
    flags = getattr(subprocess, "CREATE_NO_WINDOW", 0) if os.name == "nt" else 0
    proc = None
    try:
        proc = subprocess.Popen(
            [powershell, "-NoLogo", "-NoProfile", "-NonInteractive", "-EncodedCommand", command],
            stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True,
            encoding="utf-8", errors="replace", creationflags=flags,
        )
        deadline = __import__("time").monotonic() + 90
        while proc.poll() is None:
            if stop_event is not None and stop_event.is_set():
                proc.terminate()
                try:
                    proc.wait(timeout=1.5)
                except subprocess.TimeoutExpired:
                    proc.kill()
                return False
            if __import__("time").monotonic() >= deadline:
                proc.kill()
                _log_speech_error("読み上げが90秒でタイムアウトしました。")
                return False
            __import__("time").sleep(0.08)
        stdout, stderr = proc.communicate(timeout=1)
        if proc.returncode == 0:
            return True
        _log_speech_error(stderr or stdout or f"音声合成に失敗しました（終了コード {proc.returncode}）。")
        return False
    except Exception as exc:
        if proc and proc.poll() is None:
            try:
                proc.kill()
            except Exception:
                pass
        _log_speech_error(f"音声合成エラー: {exc}")
        return False


def _tone_sample(profile: str, t: float) -> float:
    """Small synthesized notification tones; intentionally soft, short and non-alarming."""
    if profile == "none":
        return 0.0
    if profile == "wood_pop":
        # Rounded wooden tap with a tiny second harmonic: a gentle "poki" sound.
        duration = 0.24
        if t >= duration:
            return 0.0
        env = min(1.0, t / 0.006) * math.exp(-17.0 * t)
        return env * (math.sin(2 * math.pi * 310 * t) * 0.72 + math.sin(2 * math.pi * 620 * t) * 0.18)
    if profile == "glass_drop":
        duration = 0.78
        if t >= duration:
            return 0.0
        env = min(1.0, t / 0.012) * math.exp(-5.2 * t)
        return env * (math.sin(2 * math.pi * 880 * t) * 0.58 + math.sin(2 * math.pi * 1320 * t) * 0.20 + math.sin(2 * math.pi * 1760 * t) * 0.08)
    if profile == "kalimba":
        duration = 0.62
        if t >= duration:
            return 0.0
        env = min(1.0, t / 0.009) * math.exp(-6.2 * t)
        return env * (math.sin(2 * math.pi * 659.25 * t) * 0.65 + math.sin(2 * math.pi * 1318.5 * t) * 0.16)
    if profile == "warm_marimba":
        duration = 0.42
        if t >= duration:
            return 0.0
        env = min(1.0, t / 0.009) * math.exp(-8.4 * t)
        return env * (math.sin(2 * math.pi * 523.25 * t) * 0.72 + math.sin(2 * math.pi * 1046.5 * t) * 0.12)
    if profile == "water_drop":
        duration = 0.46
        if t >= duration:
            return 0.0
        env = min(1.0, t / 0.008) * math.exp(-8.0 * t)
        # Smoothly falling pitch gives a soft droplet-like "plup".
        phase = 2 * math.pi * (760 * t - 270 * t * t)
        return env * (math.sin(phase) * 0.72 + math.sin(phase * 2.01) * 0.08)
    if profile == "soft_double":
        duration = 0.72
        if t >= duration:
            return 0.0
        total = 0.0
        for offset, freq, strength in ((0.0, 440.0, 0.72), (0.23, 587.33, 0.54)):
            local = t - offset
            if local >= 0:
                env = min(1.0, local / 0.008) * math.exp(-9.0 * local)
                total += env * math.sin(2 * math.pi * freq * local) * strength
        return total
    if profile == "soft_bell":
        duration = 0.92
        if t >= duration:
            return 0.0
        env = min(1.0, t / 0.025) * math.exp(-4.2 * t)
        return env * (math.sin(2 * math.pi * 587.33 * t) * 0.7 + math.sin(2 * math.pi * 1174.66 * t) * 0.17)
    if profile == "muted_tone":
        duration = 0.36
        if t >= duration:
            return 0.0
        env = min(1.0, t / 0.035) * math.exp(-7.2 * t)
        return env * math.sin(2 * math.pi * 392.0 * t) * 0.62

    # Gentle two-note chime; no repetitive warning beeps.
    duration = 0.86
    if t >= duration:
        return 0.0
    env = min(1.0, t / 0.045) * math.exp(-3.8 * t)
    lower = math.sin(2 * math.pi * 523.25 * t) * 0.55
    upper_t = max(0.0, t - 0.12)
    upper_env = min(1.0, upper_t / 0.06) * math.exp(-3.0 * upper_t) if t >= 0.12 else 0.0
    upper = math.sin(2 * math.pi * 659.25 * upper_t) * 0.34 * upper_env
    shimmer = math.sin(2 * math.pi * 1046.5 * t) * 0.07
    return env * (lower + upper + shimmer)


def stop_notification_sound():
    """Stop a currently playing Windows notification sound immediately."""
    if os.name != "nt":
        return
    try:
        import winsound
        winsound.PlaySound(None, winsound.SND_PURGE)
    except Exception:
        pass


def play_soft_sound(settings, stop_event=None):
    """Play one short notification sound; it can be interrupted by acknowledgement."""
    if not settings.get("sound_enabled", True):
        return False
    profile = settings.get("sound_profile", "gentle_chime")
    if profile == "none":
        return False
    volume = max(0, min(100, int(settings.get("sound_volume", 58)))) / 100.0
    if volume <= 0:
        return False
    path = None
    try:
        import winsound
        fd, name = tempfile.mkstemp(prefix="nyon_chime_", suffix=".wav", dir=str(TEMP_DIR))
        os.close(fd)
        path = Path(name)
        sample_rate = 24000
        durations = {
            "wood_pop": 0.25, "glass_drop": 0.8, "kalimba": 0.64,
            "warm_marimba": 0.44, "water_drop": 0.48,
            "soft_double": 0.74, "soft_bell": 0.94,
            "muted_tone": 0.38, "gentle_chime": 0.88,
        }
        duration = durations.get(profile, 0.88)
        frames = bytearray()
        amplitude = 0.46 * volume
        total_frames = int(sample_rate * duration)
        for i in range(total_frames):
            t = i / sample_rate
            sample = max(-1.0, min(1.0, _tone_sample(profile, t) * amplitude))
            frames.extend(struct.pack("<h", int(sample * 32767)))
        with wave.open(str(path), "wb") as wav:
            wav.setnchannels(1)
            wav.setsampwidth(2)
            wav.setframerate(sample_rate)
            wav.writeframes(frames)

        # Async playback lets the acknowledgement button purge the sound at once.
        winsound.PlaySound(str(path), winsound.SND_FILENAME | winsound.SND_ASYNC)
        deadline = __import__("time").monotonic() + duration + 0.12
        while __import__("time").monotonic() < deadline:
            if stop_event is not None and stop_event.wait(0.02):
                stop_notification_sound()
                return False
            __import__("time").sleep(0.02)
        return True
    except Exception as exc:
        _log_speech_error(f"通知音の再生に失敗しました: {exc}")
        return False
    finally:
        if path:
            # The sound has ended (or was purged) before the temporary file is removed.
            try:
                path.unlink(missing_ok=True)
            except Exception:
                pass


def play_notification_loop(payload, stop_event, speaker=None, sound_player=None):
    """Keep the reminder popup visible and repeat its tone until the user acknowledges.

    The reminder itself is deliberately NOT read aloud. The voice is reserved for
    the one-shot acknowledgement response after the user presses the button.
    """
    sound_player = sound_player or play_soft_sound
    settings = payload.get("settings", {})
    mode = str(settings.get("notification_audio_mode", "sound_popup"))
    repeat_enabled = bool(settings.get("notification_repeat_enabled", True)) and not payload.get("test_sound")
    try:
        interval = max(0.8, min(10.0, float(settings.get("notification_repeat_interval", 0.8))))
    except (TypeError, ValueError):
        interval = 0.8

    sound_enabled = (
        mode != "popup_only"
        and bool(settings.get("sound_enabled", True))
        and settings.get("sound_profile", "gentle_chime") != "none"
        and int(settings.get("sound_volume", 0) or 0) > 0
    )

    # Preview requests intentionally play only once.
    if payload.get("sound_only"):
        if sound_enabled:
            try:
                if sound_player is play_soft_sound:
                    sound_player(settings, stop_event=stop_event)
                else:
                    sound_player(settings)
            except Exception as exc:
                _log_speech_error(f"通知音プレビューに失敗しました: {exc}")
        return

    while not stop_event.is_set():
        if sound_enabled:
            try:
                if sound_player is play_soft_sound:
                    sound_player(settings, stop_event=stop_event)
                else:
                    sound_player(settings)
            except Exception as exc:
                _log_speech_error(f"通知音の再生に失敗しました: {exc}")
        if stop_event.is_set() or not repeat_enabled:
            break
        # 0.8 seconds are counted after the sound has finished, never overlapping.
        stop_event.wait(interval)


def play_acknowledgement(settings, plan_title=""):
    """Say the configured acknowledgement phrase once, then use a soft tone as fallback."""
    settings = dict(settings or {})
    if settings.get("speech_enabled", True):
        language = str(settings.get("language", "ja"))
        phrase = str(settings.get("speech_prefix") or ("確認しました" if language != "en" else "Acknowledged"))
        if language == "en" and phrase == "確認しました。":
            phrase = "Acknowledged"
        ack_settings = dict(settings)
        ack_settings["speech_enabled"] = True
        ack_settings["speech_prefix"] = phrase
        include_title = bool(settings.get("speech_read_details", False))
        ack_settings["speech_read_details"] = include_title
        result = False
        try:
            result = speak({"title": "", "details": str(plan_title) if include_title else "", "acknowledgement": True, "settings": ack_settings}, None)
        except Exception as exc:
            _log_speech_error(f"確認メッセージの読み上げに失敗しました: {exc}")
        if result:
            return

    # The user still gets an audible confirmation if speech is disabled/unavailable.
    if not settings.get("acknowledgement_sound_enabled", True):
        return
    ack_settings = dict(settings)
    ack_settings.update({"sound_enabled": True, "sound_profile": "muted_tone"})
    try:
        requested = int(ack_settings.get("sound_volume", 25) or 25)
    except (TypeError, ValueError):
        requested = 25
    ack_settings["sound_volume"] = max(18, min(32, requested))
    play_soft_sound(ack_settings)


def main(payload_path=None):
    if payload_path is None:
        if len(sys.argv) < 2:
            return
        payload_path = sys.argv[1]
    path = Path(payload_path)
    try:
        payload = json.loads(path.read_text(encoding="utf-8"))
    except Exception:
        return
    try:
        path.unlink(missing_ok=True)
    except Exception:
        pass

    import tkinter as tk
    settings = payload.get("settings", {})
    if payload.get("sound_only"):
        play_soft_sound(settings)
        return
    root = tk.Tk()
    root.overrideredirect(True)
    root.attributes("-topmost", True)
    try:
        root.attributes("-alpha", max(0.55, min(1.0, int(settings.get("popup_opacity", 96)) / 100)))
    except Exception:
        pass
    root.configure(bg="#17233c")

    size = settings.get("popup_size", "standard")
    if size == "compact":
        width, height, title_font = 340, 146, 13
    elif size == "large":
        width, height, title_font = 470, 204, 18
    else:
        width, height, title_font = 390, 174, 15

    screen_w = root.winfo_screenwidth()
    screen_h = root.winfo_screenheight()
    position = settings.get("popup_position", "bottom_left")
    margin = 24
    is_right = position.endswith("right")
    is_top = position.startswith("top")
    x = screen_w - width - margin if is_right else margin
    target_y = margin if is_top else screen_h - height - 54
    start_y = -height - 10 if is_top else screen_h + 8
    root.geometry(f"{width}x{height}+{x}+{start_y}")

    shell = tk.Frame(root, bg="#17233c", highlightbackground="#3b4c70", highlightthickness=1)
    shell.pack(fill="both", expand=True)
    top = tk.Frame(shell, bg="#243452", height=39)
    top.pack(fill="x")
    top.pack_propagate(False)
    tk.Label(top, text="✦  NYO-NYO  /  REMINDER", bg="#243452", fg="#b8c7e4", font=("Segoe UI", 8, "bold")).pack(side="left", padx=16)
    tk.Label(top, text=payload.get("time", ""), bg="#243452", fg="#e5edff", font=("Segoe UI", 10, "bold")).pack(side="right", padx=16)

    body = tk.Frame(shell, bg="#17233c")
    body.pack(fill="both", expand=True, padx=17, pady=(10, 4))
    status_label = tk.Label(body, text="● 通知中 · 確認すると停止します", bg="#17233c", fg="#90e6c8", font=("Yu Gothic UI", 9, "bold"), anchor="w")
    status_label.pack(fill="x")
    title = str(payload.get("title", "予定のお知らせ"))
    tk.Label(body, text=title, bg="#17233c", fg="#ffffff", font=("Yu Gothic UI", title_font, "bold"), anchor="w", wraplength=width - 42, justify="left").pack(fill="x", pady=(2, 2))
    details = str(payload.get("details", ""))
    if details and settings.get("popup_show_details", True):
        tk.Label(body, text=details, bg="#17233c", fg="#b6c4dc", font=("Yu Gothic UI", 9), anchor="w", wraplength=width - 42, justify="left").pack(fill="x")

    controls = tk.Frame(shell, bg="#17233c")
    controls.pack(fill="x", padx=15, pady=(4, 10))

    stop_audio = threading.Event()

    acknowledged = {"value": False}

    def close():
        stop_audio.set()
        stop_notification_sound()
        try:
            root.destroy()
        except Exception:
            pass

    def acknowledge():
        if acknowledged["value"]:
            return
        acknowledged["value"] = True
        # Stop the repeating tone before any confirmation voice is started.
        stop_audio.set()
        stop_notification_sound()
        try:
            root.destroy()
        except Exception:
            pass
        threading.Thread(
            target=play_acknowledgement,
            args=(settings, str(payload.get("title", ""))),
            daemon=False,
            name="notification-acknowledgement",
        ).start()

    def snooze():
        try:
            query = urllib.parse.urlencode({"id": payload.get("id", ""), "minutes": settings.get("snooze_minutes", 5)})
            urllib.request.urlopen(f"http://127.0.0.1:43827/snooze?{query}", timeout=1.5).read()
        except Exception:
            pass
        close()

    snooze_label = f"{settings.get('snooze_minutes', 5)}分後にもう一度"
    tk.Button(controls, text=snooze_label, command=snooze, bg="#2d405f", fg="#e8efff", activebackground="#3b5279", activeforeground="#ffffff", bd=0, padx=12, pady=7, font=("Yu Gothic UI", 9, "bold"), cursor="hand2").pack(side="left")
    tk.Button(controls, text="確認しました", command=acknowledge, bg="#83dfc0", fg="#142840", activebackground="#a4efd7", bd=0, padx=12, pady=7, font=("Yu Gothic UI", 9, "bold"), cursor="hand2").pack(side="right")

    def play_audio_sequence():
        play_notification_loop(payload, stop_audio)

    if settings.get("sound_enabled", True) and settings.get("notification_audio_mode", "sound_popup") != "popup_only":
        threading.Thread(target=play_audio_sequence, daemon=True, name="notification-audio-repeat").start()

    # A small visual pulse keeps the popup visibly active while the sound repeats.
    def pulse_notification(active=True):
        if not root.winfo_exists() or acknowledged["value"]:
            return
        try:
            status_label.configure(fg="#90e6c8" if active else "#668f91")
            root.after(800, lambda: pulse_notification(not active))
        except Exception:
            pass
    root.after(800, pulse_notification)

    def animate(y):
        if not root.winfo_exists():
            return
        if is_top:
            if y < target_y:
                y = min(target_y, y + 22)
                root.geometry(f"{width}x{height}+{x}+{y}")
                root.after(10, lambda: animate(y))
            else:
                root.geometry(f"{width}x{height}+{x}+{target_y}")
        else:
            if y > target_y:
                y = max(target_y, y - 22)
                root.geometry(f"{width}x{height}+{x}+{y}")
                root.after(10, lambda: animate(y))
            else:
                root.geometry(f"{width}x{height}+{x}+{target_y}")

    if settings.get("popup_animation", True):
        root.after(30, lambda: animate(start_y))
    else:
        root.geometry(f"{width}x{height}+{x}+{target_y}")
    try:
        auto_close = max(0, min(180, int(settings.get("auto_close_seconds", 0))))
    except (TypeError, ValueError):
        auto_close = 0
    # Do not auto-dismiss an alert that is configured to repeat until acknowledged.
    if auto_close > 0 and not settings.get("notification_repeat_enabled", True):
        root.after(auto_close * 1000, close)
    root.mainloop()
    stop_audio.set()
    stop_notification_sound()


if __name__ == "__main__":
    main()
