#!/usr/bin/env python3
"""
ZaeCore YouTube Engine (Python / Flask) — Local & Cloud Ready
Multi-strategy resolver:
  1. yt-dlp (with optional YOUTUBE_COOKIES / YOUTUBE_COOKIES_B64 env var for Vercel/Cloud)
  2. Piped public API fallback
"""

import os
import re
import uuid
import base64
import shutil
import tempfile
import threading
from pathlib import Path
from urllib.parse import urlparse, parse_qs

import requests
from flask import Flask, jsonify, request, send_from_directory, Response, abort

try:
    import yt_dlp
    HAS_YTDLP = True
except ImportError:
    HAS_YTDLP = False

HAS_FFMPEG = bool(shutil.which("ffmpeg"))

BASE_DIR = Path(__file__).resolve().parent
IS_CLOUD = bool(
    os.environ.get("VERCEL")
    or os.environ.get("RENDER")
    or os.environ.get("RAILWAY_ENVIRONMENT")
)

DOWNLOADS_DIR = (Path(tempfile.gettempdir()) / "zaelabs_yt_downloads") if IS_CLOUD else (BASE_DIR / "downloads")
DOWNLOADS_DIR.mkdir(parents=True, exist_ok=True)

app = Flask(__name__, static_folder=str(BASE_DIR), static_url_path="")

USER_AGENT = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
    "AppleWebKit/537.36 (KHTML, like Gecko) "
    "Chrome/128.0.0.0 Safari/537.36"
)

PIPED_INSTANCES = [
    "https://pipedapi.kavin.rocks",
    "https://pipedapi.adminforge.de",
    "https://api.piped.yt",
]

JOBS = {}
JOBS_LOCK = threading.Lock()


def get_cookie_file():
    """Write cookies from Vercel Environment Variable to /tmp/yt_cookies.txt."""
    raw = os.environ.get("YOUTUBE_COOKIES") or ""
    b64 = os.environ.get("YOUTUBE_COOKIES_B64") or ""
    if not raw and b64:
        try:
            raw = base64.b64decode(b64).decode("utf-8")
        except Exception:
            return None
    if not raw.strip():
        return None
    cookie_path = Path(tempfile.gettempdir()) / "yt_cookies.txt"
    cookie_path.write_text(raw, encoding="utf-8")
    return str(cookie_path)


def extract_video_id(url: str) -> str:
    if not url:
        return ""
    url = url.strip()
    parsed = urlparse(url)
    host = (parsed.netloc or "").lower()
    if not any(d in host for d in ("youtube.com", "youtu.be", "youtube-nocookie.com")):
        return ""

    if "youtu.be" in host:
        vid = parsed.path.strip("/").split("/")[0]
        return vid if re.match(r"^[A-Za-z0-9_-]{11}$", vid) else ""

    qs = parse_qs(parsed.query)
    if "v" in qs and qs["v"]:
        vid = qs["v"][0]
        return vid if re.match(r"^[A-Za-z0-9_-]{11}$", vid) else ""

    m = re.search(r"/(?:shorts|embed|live|v)/([A-Za-z0-9_-]{11})", parsed.path)
    return m.group(1) if m else ""


def format_bytes(num) -> str:
    try:
        num = float(num or 0)
    except (TypeError, ValueError):
        return ""
    if num <= 0:
        return ""
    for unit in ("B", "KB", "MB", "GB"):
        if num < 1024:
            return f"{num:.1f} {unit}" if unit != "B" else f"{int(num)} B"
        num /= 1024
    return f"{num:.1f} TB"


def format_duration(seconds) -> str:
    try:
        sec = int(float(seconds or 0))
    except (TypeError, ValueError):
        return "--"
    if sec <= 0:
        return "LIVE"
    h, rem = divmod(sec, 3600)
    m, s = divmod(rem, 60)
    return f"{h}:{m:02d}:{s:02d}" if h else f"{m}:{s:02d}"


def clean_filename(name: str, fallback: str = "youtube_media") -> str:
    name = re.sub(r'[\\/*?:"<>|\r\n\t]+', "_", (name or "").strip())
    name = re.sub(r"\s+", " ", name).strip(" ._")
    return (name or fallback)[:80]


def fetch_via_ytdlp(url: str, video_id: str) -> dict:
    if not HAS_YTDLP:
        raise RuntimeError("yt-dlp not installed")

    ydl_opts = {
        "quiet": True,
        "no_warnings": True,
        "skip_download": True,
        "noplaylist": True,
        "extractor_args": {
            "youtube": {
                "player_client": ["web", "android", "tv_embedded"],
            }
        },
    }

    cookie_file = get_cookie_file()
    if cookie_file:
        ydl_opts["cookiefile"] = cookie_file

    with yt_dlp.YoutubeDL(ydl_opts) as ydl:
        info = ydl.extract_info(url, download=False)

    formats = info.get("formats") or []
    qualities = []
    seen_res = set()

    # 1. Progressive MP4/WEBM (video + audio combined)
    progressive = [
        f for f in formats
        if f.get("url")
        and f.get("vcodec") not in (None, "none")
        and f.get("acodec") not in (None, "none")
        and f.get("ext") in ("mp4", "webm")
    ]
    progressive.sort(key=lambda f: (f.get("height") or 0, f.get("tbr") or 0), reverse=True)

    for f in progressive:
        h = f.get("height") or 0
        if h <= 0 or h in seen_res:
            continue
        seen_res.add(h)
        ext = f.get("ext") or "mp4"
        sz = format_bytes(f.get("filesize") or f.get("filesize_approx"))
        qualities.append({
            "id": f"prog_{h}_{ext}",
            "format_id": f.get("format_id"),
            "label": f"{h}p {'HD ' if h >= 720 else ''}({ext.upper()})",
            "badge": sz or "Video + Audio",
            "type": "video",
            "ext": ext,
            "height": h,
            "url": f.get("url"),
            "needs_merge": False,
        })

    # 2. High-Res Adaptive MP4 (2160p, 1440p, 1080p, 720p, 480p)
    adaptive_video = [
        f for f in formats
        if f.get("url")
        and f.get("vcodec") not in (None, "none")
        and f.get("acodec") in (None, "none")
        and f.get("ext") == "mp4"
        and (f.get("height") or 0) in (2160, 1440, 1080, 720, 480)
    ]
    adaptive_video.sort(key=lambda f: (f.get("height") or 0, f.get("tbr") or 0), reverse=True)

    for f in adaptive_video:
        h = f.get("height") or 0
        if h in seen_res:
            continue
        seen_res.add(h)
        sz = format_bytes(f.get("filesize") or f.get("filesize_approx"))
        can_local_merge = (not IS_CLOUD) and HAS_FFMPEG
        tag = "Full HD" if h == 1080 else ("4K UHD" if h >= 2160 else ("2K QHD" if h == 1440 else "HD"))
        qualities.append({
            "id": f"adap_{h}_mp4",
            "format_id": f"{f.get('format_id')}+bestaudio[ext=m4a]/best[height<={h}]",
            "label": f"{h}p {tag} (MP4)",
            "badge": sz or ("Merged MP4" if can_local_merge else "Video Stream"),
            "type": "video",
            "ext": "mp4",
            "height": h,
            "url": f.get("url"),
            "needs_merge": can_local_merge,
        })

    qualities.sort(key=lambda q: q.get("height", 0), reverse=True)

    # 3. Audio-only streams (M4A / WEBM)
    audio_streams = [
        f for f in formats
        if f.get("url")
        and f.get("vcodec") in (None, "none")
        and f.get("acodec") not in (None, "none")
    ]
    audio_streams.sort(key=lambda f: (1 if f.get("ext") == "m4a" else 0, f.get("abr") or 0), reverse=True)

    added_audio = set()
    for f in audio_streams:
        abr = int(round(f.get("abr") or 128))
        ext = f.get("ext") or "m4a"
        key = (ext, abr // 32)
        if key in added_audio or len(added_audio) >= 2:
            continue
        added_audio.add(key)
        sz = format_bytes(f.get("filesize") or f.get("filesize_approx"))
        qualities.append({
            "id": f"audio_{ext}_{abr}",
            "format_id": f.get("format_id"),
            "label": f"Audio {abr}kbps ({ext.upper()})",
            "badge": sz or "Audio Only",
            "type": "audio",
            "ext": ext,
            "height": 0,
            "url": f.get("url"),
            "needs_merge": False,
        })

    is_short = "/shorts/" in url.lower() or (
        (info.get("height") or 0) > (info.get("width") or 0) and (info.get("duration") or 0) <= 65
    )

    thumb = info.get("thumbnail") or f"https://i.ytimg.com/vi/{video_id}/maxresdefault.jpg"
    return {
        "engine": "zaecore-yt",
        "id": video_id,
        "url": url,
        "is_short": is_short,
        "title": info.get("title") or "YouTube Video",
        "cover": thumb,
        "hd_thumb": f"https://i.ytimg.com/vi/{video_id}/maxresdefault.jpg",
        "creator": {
            "name": info.get("channel") or info.get("uploader") or "YouTube Channel",
            "handle": info.get("uploader_id") or "@youtube",
            "avatar": "",
        },
        "stats": {
            "views": info.get("view_count") or 0,
            "likes": info.get("like_count") or 0,
            "duration": format_duration(info.get("duration") or 0),
        },
        "qualities": qualities,
        "can_local_download": not IS_CLOUD,
    }


def fetch_via_piped(url: str, video_id: str) -> dict:
    """Cloud-friendly fallback using public Piped API instances."""
    last_err = "Piped instances unreachable"
    for base in PIPED_INSTANCES:
        try:
            r = requests.get(
                f"{base}/streams/{video_id}",
                headers={"User-Agent": USER_AGENT, "Accept": "application/json"},
                timeout=12,
            )
            if r.status_code != 200:
                continue
            d = r.json()
            if d.get("error"):
                last_err = d.get("message") or d.get("error")
                continue

            qualities = []
            seen_res = set()

            for s in d.get("videoStreams") or []:
                if not s.get("url"):
                    continue
                q_str = s.get("quality") or ""
                m = re.search(r"(\d+)p", q_str)
                h = int(m.group(1)) if m else 0
                if h <= 0 or h in seen_res:
                    continue
                is_muxed = not s.get("videoOnly", False)
                if not is_muxed and h not in (1080, 720, 480):
                    continue
                seen_res.add(h)
                ext = "mp4" if "mp4" in (s.get("mimeType") or "").lower() else "webm"
                qualities.append({
                    "id": f"piped_{h}_{ext}",
                    "format_id": q_str,
                    "label": f"{h}p {'HD ' if h >= 720 else ''}({ext.upper()})",
                    "badge": "Video + Audio" if is_muxed else "Video Stream",
                    "type": "video",
                    "ext": ext,
                    "height": h,
                    "url": s.get("url"),
                    "needs_merge": False,
                })

            qualities.sort(key=lambda q: q.get("height", 0), reverse=True)

            audio_list = sorted(
                [a for a in (d.get("audioStreams") or []) if a.get("url")],
                key=lambda a: a.get("bitrate") or 0,
                reverse=True,
            )
            for idx, a in enumerate(audio_list[:2]):
                kbps = int((a.get("bitrate") or 128000) / 1000)
                ext = "m4a" if "mp4" in (a.get("mimeType") or "").lower() else "webm"
                qualities.append({
                    "id": f"piped_audio_{idx}",
                    "format_id": f"audio_{kbps}",
                    "label": f"Audio {kbps}kbps ({ext.upper()})",
                    "badge": "Audio Only",
                    "type": "audio",
                    "ext": ext,
                    "height": 0,
                    "url": a.get("url"),
                    "needs_merge": False,
                })

            return {
                "engine": "zaecore-cloud",
                "id": video_id,
                "url": url,
                "is_short": "/shorts/" in url.lower(),
                "title": d.get("title") or "YouTube Video",
                "cover": d.get("thumbnailUrl") or f"https://i.ytimg.com/vi/{video_id}/hqdefault.jpg",
                "hd_thumb": f"https://i.ytimg.com/vi/{video_id}/maxresdefault.jpg",
                "creator": {
                    "name": d.get("uploader") or "YouTube Channel",
                    "handle": d.get("uploaderUrl") or "@youtube",
                    "avatar": d.get("uploaderAvatar") or "",
                },
                "stats": {
                    "views": d.get("views") or 0,
                    "likes": d.get("likes") or 0,
                    "duration": format_duration(d.get("duration") or 0),
                },
                "qualities": qualities,
                "can_local_download": False,
            }
        except Exception as exc:
            last_err = str(exc)

    raise RuntimeError(last_err)


def update_job(job_id: str, **kwargs):
    with JOBS_LOCK:
        if job_id in JOBS:
            JOBS[job_id].update(kwargs)


def is_cancelled(job_id: str) -> bool:
    with JOBS_LOCK:
        job = JOBS.get(job_id)
        return bool(job and job.get("cancel_requested"))


def run_local_download(job_id: str, params: dict):
    try:
        if not HAS_YTDLP:
            raise RuntimeError("yt-dlp is required for local merged downloads.")

        update_job(job_id, status="downloading", pct=2.0, speed="Connecting...")
        title = clean_filename(params.get("title") or "youtube")
        vid = clean_filename(params.get("video_id") or job_id[:6])
        fmt = params.get("format_id") or "best[ext=mp4]/best"
        out_tmpl = str(DOWNLOADS_DIR / f"{title}_{vid}.%(ext)s")

        def hook(d):
            if is_cancelled(job_id):
                raise RuntimeError("Cancelled by user.")
            if d.get("status") == "downloading":
                total = d.get("total_bytes") or d.get("total_bytes_estimate") or 0
                dl = d.get("downloaded_bytes") or 0
                pct = round((dl / total) * 100.0, 1) if total else 45.0
                spd = format_bytes(d.get("speed") or 0) + "/s" if d.get("speed") else "--"
                update_job(job_id, pct=pct, speed=spd)
            elif d.get("status") == "finished":
                update_job(job_id, pct=98.0, speed="Finalizing...")

        ydl_opts = {
            "outtmpl": out_tmpl,
            "format": fmt,
            "quiet": True,
            "no_warnings": True,
            "progress_hooks": [hook],
            "merge_output_format": "mp4" if params.get("type") == "video" else None,
            "extractor_args": {"youtube": {"player_client": ["web", "android", "tv_embedded"]}},
        }
        cookie_file = get_cookie_file()
        if cookie_file:
            ydl_opts["cookiefile"] = cookie_file

        with yt_dlp.YoutubeDL(ydl_opts) as ydl:
            info = ydl.extract_info(params.get("source_url"), download=True)
            final_path = Path(ydl.prepare_filename(info))
            if not final_path.exists():
                mp4_cand = final_path.with_suffix(".mp4")
                if mp4_cand.exists():
                    final_path = mp4_cand

        sz = format_bytes(final_path.stat().st_size) if final_path.exists() else "--"
        update_job(
            job_id,
            status="done",
            pct=100.0,
            speed="Complete",
            filename=final_path.name,
            filesize=sz,
            download_url=f"/api/files/{final_path.name}",
        )
    except Exception as exc:
        if is_cancelled(job_id):
            update_job(job_id, status="cancelled", speed="Cancelled")
        else:
            update_job(job_id, status="error", error=str(exc))


@app.route("/")
def serve_index():
    return send_from_directory(BASE_DIR, "index.html")


@app.route("/api/health", methods=["GET"])
def api_health():
    return jsonify({
        "ok": True,
        "cloud": IS_CLOUD,
        "ytdlp": HAS_YTDLP,
        "ffmpeg": HAS_FFMPEG,
        "has_cookies": bool(os.environ.get("YOUTUBE_COOKIES") or os.environ.get("YOUTUBE_COOKIES_B64")),
    })


@app.route("/api/inspect", methods=["POST"])
def api_inspect():
    body = request.get_json(silent=True) or {}
    url = (body.get("url") or "").strip()
    video_id = extract_video_id(url)
    if not video_id:
        return jsonify({"ok": False, "error": "Paste link YouTube yang valid (youtube.com, youtu.be, atau Shorts)."}), 400

    ytdlp_err = None
    if HAS_YTDLP:
        try:
            data = fetch_via_ytdlp(url, video_id)
            if data.get("qualities"):
                return jsonify({"ok": True, "data": data})
        except Exception as e:
            ytdlp_err = str(e)

    try:
        data = fetch_via_piped(url, video_id)
        return jsonify({"ok": True, "data": data})
    except Exception as e2:
        msg = ytdlp_err or str(e2)
        return jsonify({"ok": False, "error": f"Gagal mengambil video YouTube: {msg}"}), 502


@app.route("/api/download", methods=["POST"])
def api_download():
    if IS_CLOUD:
        return jsonify({"ok": False, "error": "Use direct download link in cloud mode."}), 400
    body = request.get_json(silent=True) or {}
    job_id = uuid.uuid4().hex
    with JOBS_LOCK:
        JOBS[job_id] = {
            "id": job_id,
            "status": "queued",
            "pct": 0.0,
            "speed": "--",
            "filename": "",
            "filesize": "",
            "download_url": "",
            "error": "",
            "cancel_requested": False,
        }
    threading.Thread(target=run_local_download, args=(job_id, body), daemon=True).start()
    return jsonify({"ok": True, "job_id": job_id})


@app.route("/api/job/<job_id>", methods=["GET"])
def api_job_status(job_id):
    with JOBS_LOCK:
        job = JOBS.get(job_id)
        if not job:
            return jsonify({"ok": False, "error": "Job not found"}), 404
        return jsonify({"ok": True, "job": dict(job)})


@app.route("/api/job/<job_id>/cancel", methods=["POST"])
def api_job_cancel(job_id):
    with JOBS_LOCK:
        if job_id in JOBS:
            JOBS[job_id]["cancel_requested"] = True
            return jsonify({"ok": True})
    return jsonify({"ok": False, "error": "Job not found"}), 404


@app.route("/api/files/<path:filename>", methods=["GET"])
def api_serve_file(filename):
    safe_name = os.path.basename(filename)
    target = DOWNLOADS_DIR / safe_name
    if not target.exists():
        abort(404)
    return send_from_directory(DOWNLOADS_DIR, safe_name, as_attachment=True)


@app.route("/api/proxy", methods=["GET"])
def api_proxy():
    target = (request.args.get("url") or "").strip()
    if not target or not target.startswith(("http://", "https://")):
        abort(400)
    try:
        upstream = requests.get(target, headers={"User-Agent": USER_AGENT}, timeout=15)
        return Response(
            upstream.content,
            status=upstream.status_code,
            content_type=upstream.headers.get("Content-Type", "image/jpeg"),
        )
    except Exception:
        abort(502)


if __name__ == "__main__":
    port = int(os.environ.get("PORT", "5000"))
    print(f"ZaeLabs YouTube Downloader running at http://127.0.0.1:{port}")
    app.run(host="0.0.0.0", port=port, debug=False, threaded=True)
