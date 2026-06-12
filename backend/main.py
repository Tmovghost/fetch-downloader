"""
Universal Media Downloader — FastAPI backend
Powered by yt-dlp (1000+ sites) and spotdl (Spotify).
"""
import asyncio
import json
import os
import shutil
import tempfile
import uuid
from pathlib import Path
from typing import Optional

from fastapi import FastAPI, HTTPException, BackgroundTasks
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, StreamingResponse, JSONResponse
from pydantic import BaseModel, Field

import yt_dlp

app = FastAPI(title="Universal Downloader API", version="1.0.0")

# CORS — allow your Vercel frontend
ALLOWED_ORIGINS = os.getenv("ALLOWED_ORIGINS", "*").split(",")
app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Temp storage for downloaded files
DOWNLOAD_DIR = Path(tempfile.gettempdir()) / "downloader_files"
DOWNLOAD_DIR.mkdir(parents=True, exist_ok=True)

# In-memory job tracking
JOBS: dict[str, dict] = {}


# ---------- Models ----------
class InfoRequest(BaseModel):
    url: str


class DownloadRequest(BaseModel):
    url: str
    format: str = Field(default="mp4", description="mp4|mkv|webm|mp3|m4a|flac|wav|opus")
    quality: str = Field(default="best", description="best|4320|2160|1440|1080|720|480|360|240")
    audio_bitrate: str = Field(default="320", description="320|256|192|128|96")
    embed_thumbnail: bool = True
    embed_subs: bool = False
    audio_only: bool = False


# ---------- Helpers ----------
def is_spotify(url: str) -> bool:
    return "spotify.com" in url or url.startswith("spotify:")


def build_ydl_opts(req: DownloadRequest, outtmpl: str) -> dict:
    audio_formats = {"mp3", "m4a", "flac", "wav", "opus"}
    is_audio = req.audio_only or req.format in audio_formats

    opts: dict = {
        "outtmpl": outtmpl,
        "noplaylist": False,
        "quiet": True,
        "no_warnings": True,
        "writethumbnail": req.embed_thumbnail,
        "postprocessors": [],
        "concurrent_fragment_downloads": 4,
        "retries": 3,
    }

    if is_audio:
        opts["format"] = "bestaudio/best"
        opts["postprocessors"].append({
            "key": "FFmpegExtractAudio",
            "preferredcodec": req.format if req.format in audio_formats else "mp3",
            "preferredquality": req.audio_bitrate,
        })
        if req.embed_thumbnail:
            opts["postprocessors"].append({"key": "EmbedThumbnail"})
        opts["postprocessors"].append({"key": "FFmpegMetadata"})
    else:
        # Video
        if req.quality == "best":
            fmt = f"bestvideo[ext={req.format}]+bestaudio/best[ext={req.format}]/best"
        else:
            fmt = (
                f"bestvideo[height<={req.quality}][ext={req.format}]+bestaudio[ext=m4a]/"
                f"bestvideo[height<={req.quality}]+bestaudio/"
                f"best[height<={req.quality}]"
            )
        opts["format"] = fmt
        opts["merge_output_format"] = req.format
        if req.embed_subs:
            opts["writesubtitles"] = True
            opts["writeautomaticsub"] = True
            opts["subtitleslangs"] = ["en.*"]
            opts["postprocessors"].append({"key": "FFmpegEmbedSubtitle"})
        if req.embed_thumbnail:
            opts["postprocessors"].append({"key": "EmbedThumbnail"})
        opts["postprocessors"].append({"key": "FFmpegMetadata"})

    return opts


# ---------- Endpoints ----------
@app.get("/")
def root():
    return {"status": "ok", "service": "Universal Downloader API"}


@app.get("/health")
def health():
    return {"status": "healthy"}


@app.post("/api/info")
async def get_info(req: InfoRequest):
    """Fetch metadata + available formats for a URL."""
    if is_spotify(req.url):
        # Spotify metadata is fetched at download time via spotdl
        return {
            "title": "Spotify Track/Playlist",
            "thumbnail": None,
            "duration": None,
            "uploader": "Spotify",
            "is_spotify": True,
            "formats": [],
        }

    try:
        with yt_dlp.YoutubeDL({"quiet": True, "no_warnings": True, "skip_download": True}) as ydl:
            info = await asyncio.to_thread(ydl.extract_info, req.url, download=False)
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Failed to fetch info: {e}")

    if "entries" in info:  # playlist
        first = info["entries"][0] if info["entries"] else {}
        return {
            "title": info.get("title", "Playlist"),
            "thumbnail": first.get("thumbnail"),
            "duration": None,
            "uploader": info.get("uploader"),
            "is_playlist": True,
            "entry_count": len(info.get("entries", [])),
            "formats": [],
        }

    qualities = sorted({
        f.get("height") for f in info.get("formats", [])
        if f.get("height") and f.get("vcodec") != "none"
    }, reverse=True)

    return {
        "title": info.get("title"),
        "thumbnail": info.get("thumbnail"),
        "duration": info.get("duration"),
        "uploader": info.get("uploader"),
        "view_count": info.get("view_count"),
        "is_spotify": False,
        "available_qualities": qualities,
    }


def _run_ytdlp(job_id: str, req: DownloadRequest):
    """Background worker: run yt-dlp and update job state."""
    job_dir = DOWNLOAD_DIR / job_id
    job_dir.mkdir(parents=True, exist_ok=True)
    outtmpl = str(job_dir / "%(title)s.%(ext)s")

    def progress_hook(d):
        if d["status"] == "downloading":
            JOBS[job_id]["progress"] = {
                "percent": d.get("_percent_str", "0%").strip(),
                "speed": d.get("_speed_str", "").strip(),
                "eta": d.get("_eta_str", "").strip(),
                "downloaded": d.get("downloaded_bytes", 0),
                "total": d.get("total_bytes") or d.get("total_bytes_estimate", 0),
            }
        elif d["status"] == "finished":
            JOBS[job_id]["progress"] = {"percent": "100%", "speed": "", "eta": "0s"}

    opts = build_ydl_opts(req, outtmpl)
    opts["progress_hooks"] = [progress_hook]

    try:
        JOBS[job_id]["status"] = "downloading"
        with yt_dlp.YoutubeDL(opts) as ydl:
            ydl.download([req.url])

        files = list(job_dir.glob("*"))
        # Filter out residual files
        media = [f for f in files if f.suffix.lower() not in {".part", ".ytdl", ".webp", ".jpg", ".png"}]
        if not media:
            media = files
        if not media:
            raise RuntimeError("No file produced")

        # Single file → direct; multiple → zip
        if len(media) == 1:
            JOBS[job_id]["file"] = str(media[0])
            JOBS[job_id]["filename"] = media[0].name
        else:
            zip_path = job_dir / f"download_{job_id}.zip"
            shutil.make_archive(str(zip_path).removesuffix(".zip"), "zip", job_dir)
            JOBS[job_id]["file"] = str(zip_path)
            JOBS[job_id]["filename"] = zip_path.name

        JOBS[job_id]["status"] = "complete"
    except Exception as e:
        JOBS[job_id]["status"] = "error"
        JOBS[job_id]["error"] = str(e)


def _run_spotdl(job_id: str, url: str, bitrate: str, fmt: str):
    job_dir = DOWNLOAD_DIR / job_id
    job_dir.mkdir(parents=True, exist_ok=True)
    try:
        JOBS[job_id]["status"] = "downloading"
        # spotdl CLI is the most reliable interface
        import subprocess
        cmd = [
            "spotdl", "download", url,
            "--output", str(job_dir),
            "--format", fmt if fmt in {"mp3", "flac", "m4a", "opus", "wav"} else "mp3",
            "--bitrate", f"{bitrate}k",
        ]
        result = subprocess.run(cmd, capture_output=True, text=True, timeout=1800)
        if result.returncode != 0:
            raise RuntimeError(result.stderr or result.stdout)

        files = [f for f in job_dir.glob("*") if f.is_file()]
        if not files:
            raise RuntimeError("No file produced")
        if len(files) == 1:
            JOBS[job_id]["file"] = str(files[0])
            JOBS[job_id]["filename"] = files[0].name
        else:
            zip_base = job_dir / f"spotify_{job_id}"
            shutil.make_archive(str(zip_base), "zip", job_dir)
            JOBS[job_id]["file"] = f"{zip_base}.zip"
            JOBS[job_id]["filename"] = f"{zip_base.name}.zip"
        JOBS[job_id]["status"] = "complete"
    except Exception as e:
        JOBS[job_id]["status"] = "error"
        JOBS[job_id]["error"] = str(e)


@app.post("/api/download")
async def start_download(req: DownloadRequest, bg: BackgroundTasks):
    job_id = uuid.uuid4().hex
    JOBS[job_id] = {"status": "queued", "progress": {}, "url": req.url}

    if is_spotify(req.url):
        bg.add_task(_run_spotdl, job_id, req.url, req.audio_bitrate, req.format)
    else:
        bg.add_task(_run_ytdlp, job_id, req)

    return {"job_id": job_id}


@app.get("/api/status/{job_id}")
def status(job_id: str):
    job = JOBS.get(job_id)
    if not job:
        raise HTTPException(404, "Job not found")
    return {
        "status": job["status"],
        "progress": job.get("progress", {}),
        "filename": job.get("filename"),
        "error": job.get("error"),
    }


@app.get("/api/file/{job_id}")
def get_file(job_id: str):
    job = JOBS.get(job_id)
    if not job:
        raise HTTPException(404, "Job not found")
    if job["status"] != "complete":
        raise HTTPException(400, f"Not ready (status: {job['status']})")
    path = Path(job["file"])
    if not path.exists():
        raise HTTPException(404, "File missing")
    return FileResponse(
        path,
        filename=job["filename"],
        media_type="application/octet-stream",
    )


@app.delete("/api/cleanup/{job_id}")
def cleanup(job_id: str):
    job = JOBS.pop(job_id, None)
    if job:
        job_dir = DOWNLOAD_DIR / job_id
        if job_dir.exists():
            shutil.rmtree(job_dir, ignore_errors=True)
    return {"ok": True}


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=int(os.getenv("PORT", "8000")))
