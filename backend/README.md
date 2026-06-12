# Downloader Backend

FastAPI + yt-dlp + spotdl. Handles YouTube, Spotify, and ~1000 other sites.

## Run locally

```bash
pip install -r requirements.txt
# Install ffmpeg via your package manager (brew install ffmpeg / apt install ffmpeg)
python main.py
```

Open http://localhost:8000/docs for interactive API docs.

## Run with Docker

```bash
docker build -t downloader-backend .
docker run -p 8000:8000 -e ALLOWED_ORIGINS="https://your-app.vercel.app" downloader-backend
```

## Deploy

Works out-of-the-box on:

- **Railway** — `railway up` (auto-detects Dockerfile)
- **Fly.io** — `fly launch`
- **Render** — connect repo, select Docker
- **Any VPS** — `docker run` above

Set `ALLOWED_ORIGINS` to your Vercel URL in production.

## Endpoints

- `POST /api/info` — `{ "url": "..." }` → metadata + available qualities
- `POST /api/download` — start a download job, returns `{ job_id }`
- `GET /api/status/{job_id}` — poll progress
- `GET /api/file/{job_id}` — download the finished file
- `DELETE /api/cleanup/{job_id}` — remove temp files
