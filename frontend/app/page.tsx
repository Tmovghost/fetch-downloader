"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import {
  Download,
  Link as LinkIcon,
  Loader2,
  Music,
  Video,
  Settings2,
  Sparkles,
  Check,
  X,
  ClipboardPaste,
  AudioLines,
  AlertCircle,
  ListMusic,
  Eye,
  Clock,
  User,
  Github,
  CheckCircle2,
  XCircle,
  Wifi,
  WifiOff,
} from "lucide-react";
import clsx from "clsx";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

type Info = {
  title?: string;
  thumbnail?: string | null;
  duration?: number | null;
  uploader?: string;
  view_count?: number;
  available_qualities?: number[];
  is_spotify?: boolean;
  is_playlist?: boolean;
  entry_count?: number;
};

type JobStatus = {
  status: "queued" | "downloading" | "complete" | "error";
  progress?: { percent?: string; speed?: string; eta?: string; downloaded?: number; total?: number };
  filename?: string;
  error?: string;
};

const VIDEO_FORMATS = ["mp4", "mkv", "webm"];
const AUDIO_FORMATS = ["mp3", "m4a", "flac", "wav", "opus"];

const ALL_QUALITIES = [
  { v: "best", label: "Best Available", height: Infinity, badge: "AUTO" },
  { v: "4320", label: "8K Ultra HD", height: 4320, badge: "8K" },
  { v: "2160", label: "4K Ultra HD", height: 2160, badge: "4K" },
  { v: "1440", label: "Quad HD", height: 1440, badge: "QHD" },
  { v: "1080", label: "Full HD", height: 1080, badge: "1080p" },
  { v: "720", label: "HD", height: 720, badge: "720p" },
  { v: "480", label: "Standard", height: 480, badge: "480p" },
  { v: "360", label: "Low", height: 360, badge: "360p" },
];

const BITRATES = [
  { value: "320", label: "320 kbps · Best" },
  { value: "256", label: "256 kbps · Great" },
  { value: "192", label: "192 kbps · Good" },
  { value: "128", label: "128 kbps · Standard" },
  { value: "96", label: "96 kbps · Low" },
];

const SUPPORTED_SITES = [
  "YouTube", "Spotify", "Twitter/X", "TikTok", "Instagram", "Vimeo",
  "SoundCloud", "Twitch", "Reddit", "Facebook", "Dailymotion", "Bandcamp",
];

const URL_REGEX = /^(https?:\/\/|spotify:)/i;

export default function Home() {
  const reduceMotion = useReducedMotion();
  const [url, setUrl] = useState("");
  const [info, setInfo] = useState<Info | null>(null);
  const [loadingInfo, setLoadingInfo] = useState(false);
  const [mode, setMode] = useState<"video" | "audio">("video");
  const [videoFormat, setVideoFormat] = useState("mp4");
  const [audioFormat, setAudioFormat] = useState("mp3");
  const [quality, setQuality] = useState("best");
  const [bitrate, setBitrate] = useState("320");
  const [embedThumb, setEmbedThumb] = useState(true);
  const [embedSubs, setEmbedSubs] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showAbout, setShowAbout] = useState(false);
  const [apiOnline, setApiOnline] = useState<boolean | null>(null);
  const [toast, setToast] = useState<{ msg: string; type: "success" | "error" | "info" } | null>(null);

  const [jobId, setJobId] = useState<string | null>(null);
  const [job, setJob] = useState<JobStatus | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const lastJobIdRef = useRef<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  /* ---------- Health check ---------- */
  useEffect(() => {
    let mounted = true;
    const check = async () => {
      try {
        const r = await fetch(`${API}/health`, { cache: "no-store" });
        if (mounted) setApiOnline(r.ok);
      } catch {
        if (mounted) setApiOnline(false);
      }
    };
    check();
    const i = setInterval(check, 30000);
    return () => {
      mounted = false;
      clearInterval(i);
    };
  }, []);

  /* ---------- Toast auto-dismiss ---------- */
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(t);
  }, [toast]);

  /* ---------- Spotify auto-switch (only once on info change) ---------- */
  useEffect(() => {
    if (info?.is_spotify) {
      setMode("audio");
    }
  }, [info?.is_spotify]);

  /* ---------- Cleanup previous job on unmount or new download ---------- */
  const cleanupJob = useCallback(async (id: string | null) => {
    if (!id) return;
    try {
      await fetch(`${API}/api/cleanup/${id}`, { method: "DELETE" });
    } catch {
      /* best-effort */
    }
  }, []);

  useEffect(() => {
    return () => {
      if (pollRef.current) clearInterval(pollRef.current);
      cleanupJob(lastJobIdRef.current);
    };
  }, [cleanupJob]);

  /* ---------- ESC to close sheets ---------- */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setShowSettings(false);
        setShowAbout(false);
      }
      if (e.key === "/" && document.activeElement?.tagName !== "INPUT") {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  /* ---------- Derived: available qualities (filtered by what video has) ---------- */
  const availableQualities = useMemo(() => {
    if (!info?.available_qualities?.length) return ALL_QUALITIES;
    const maxH = Math.max(...info.available_qualities);
    return ALL_QUALITIES.filter(q => q.height === Infinity || q.height <= maxH);
  }, [info]);

  /* ---------- Validation ---------- */
  const isValidUrl = useMemo(() => URL_REGEX.test(url.trim()), [url]);

  /* ---------- Actions ---------- */
  async function fetchInfo() {
    const trimmed = url.trim();
    if (!trimmed) {
      setErr("Please paste a link first.");
      inputRef.current?.focus();
      return;
    }
    if (!isValidUrl) {
      setErr("That doesn't look like a valid URL. It should start with http:// or https://");
      return;
    }
    if (apiOnline === false) {
      setErr("Backend is offline. Check your Railway service or NEXT_PUBLIC_API_URL setting.");
      return;
    }

    // Reset previous state
    setLoadingInfo(true);
    setErr(null);
    setInfo(null);
    if (jobId) {
      cleanupJob(jobId);
      setJobId(null);
      setJob(null);
    }

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 30000);
      const r = await fetch(`${API}/api/info`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: trimmed }),
        signal: controller.signal,
      });
      clearTimeout(timeout);

      if (!r.ok) {
        const data = await r.json().catch(() => ({}));
        throw new Error(data.detail || `Server returned ${r.status}`);
      }
      const data: Info = await r.json();
      setInfo(data);

      // Reset to default quality only if the previously chosen one isn't available
      const heights = data.available_qualities || [];
      if (quality !== "best" && heights.length && !heights.some(h => h >= parseInt(quality))) {
        setQuality("best");
      }
    } catch (e: any) {
      if (e.name === "AbortError") {
        setErr("Request timed out. The server may be waking up — try again in 10 seconds.");
      } else {
        setErr(e.message || "Failed to fetch info.");
      }
    } finally {
      setLoadingInfo(false);
    }
  }

  async function startDownload() {
    if (!info) return;
    setErr(null);

    // Cleanup previous before starting new
    if (jobId) {
      cleanupJob(jobId);
    }
    setJob(null);
    setJobId(null);

    const format = mode === "video" ? videoFormat : audioFormat;

    try {
      const r = await fetch(`${API}/api/download`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          url: url.trim(),
          format,
          quality,
          audio_bitrate: bitrate,
          embed_thumbnail: embedThumb,
          embed_subs: embedSubs,
          audio_only: mode === "audio",
        }),
      });
      if (!r.ok) {
        const data = await r.json().catch(() => ({}));
        throw new Error(data.detail || "Failed to start download.");
      }
      const { job_id } = await r.json();
      setJobId(job_id);
      lastJobIdRef.current = job_id;
      setJob({ status: "queued" });
    } catch (e: any) {
      setErr(e.message);
    }
  }

  /* ---------- Poll job ---------- */
  useEffect(() => {
    if (!jobId) return;
    if (pollRef.current) clearInterval(pollRef.current);

    const poll = async () => {
      try {
        const r = await fetch(`${API}/api/status/${jobId}`);
        if (!r.ok) return;
        const data: JobStatus = await r.json();
        setJob(data);
        if (data.status === "complete") {
          setToast({ msg: "Download ready!", type: "success" });
          if (pollRef.current) clearInterval(pollRef.current);
        } else if (data.status === "error") {
          setToast({ msg: data.error || "Download failed", type: "error" });
          if (pollRef.current) clearInterval(pollRef.current);
        }
      } catch {
        /* silent retry */
      }
    };

    poll();
    pollRef.current = setInterval(poll, 800);
    return () => {
      if (pollRef.current) clearInterval(pollRef.current);
    };
  }, [jobId]);

  function saveFile() {
    if (!jobId) return;
    window.location.href = `${API}/api/file/${jobId}`;
  }

  async function pasteFromClipboard() {
    if (!navigator.clipboard?.readText) {
      setToast({ msg: "Clipboard not available — paste manually with Ctrl+V", type: "info" });
      inputRef.current?.focus();
      return;
    }
    try {
      const text = await navigator.clipboard.readText();
      if (!text) {
        setToast({ msg: "Clipboard is empty", type: "info" });
        return;
      }
      setUrl(text);
      setToast({ msg: "Pasted!", type: "success" });
    } catch {
      setToast({ msg: "Please grant clipboard permission, or paste manually", type: "info" });
      inputRef.current?.focus();
    }
  }

  function clearUrl() {
    setUrl("");
    setInfo(null);
    setErr(null);
    if (jobId) {
      cleanupJob(jobId);
      setJobId(null);
      setJob(null);
    }
    inputRef.current?.focus();
  }

  const percent = parseFloat(job?.progress?.percent?.replace("%", "") || "0");
  const isWorking = !!(job && (job.status === "queued" || job.status === "downloading"));
  const currentFormat = mode === "video" ? videoFormat : audioFormat;

  return (
    <main className="relative min-h-screen w-full overflow-x-hidden">
      {/* ============ ANIMATED BACKGROUND ============ */}
      <div className="fixed inset-0 -z-10 overflow-hidden bg-[#06060a]">
        {!reduceMotion && (
          <>
            <motion.div
              className="blob bg-indigo-600 w-[600px] h-[600px] top-[-200px] left-[-200px]"
              animate={{ x: [0, 100, 0], y: [0, 80, 0], scale: [1, 1.1, 1] }}
              transition={{ duration: 20, repeat: Infinity, ease: "easeInOut" }}
            />
            <motion.div
              className="blob bg-fuchsia-600 w-[500px] h-[500px] top-[35%] right-[-150px]"
              animate={{ x: [0, -80, 0], y: [0, 60, 0], scale: [1, 1.15, 1] }}
              transition={{ duration: 18, repeat: Infinity, ease: "easeInOut", delay: 2 }}
            />
            <motion.div
              className="blob bg-cyan-500 w-[500px] h-[500px] bottom-[-200px] left-[30%]"
              animate={{ x: [0, 60, 0], y: [0, -80, 0], scale: [1, 1.05, 1] }}
              transition={{ duration: 22, repeat: Infinity, ease: "easeInOut", delay: 4 }}
            />
          </>
        )}
        {/* Grid overlay */}
        <div
          className="absolute inset-0 opacity-[0.035]"
          style={{
            backgroundImage:
              "linear-gradient(rgba(255,255,255,.7) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.7) 1px, transparent 1px)",
            backgroundSize: "60px 60px",
          }}
        />
        {/* Noise */}
        <div className="absolute inset-0 opacity-[0.04] mix-blend-overlay" style={{ backgroundImage: "url(\"data:image/svg+xml;utf8,<svg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.9'/></filter><rect width='100%25' height='100%25' filter='url(%23n)'/></svg>\")" }} />
      </div>

      {/* ============ TOAST ============ */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: -40, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -40, scale: 0.9 }}
            transition={{ type: "spring", damping: 22, stiffness: 350 }}
            className="fixed top-6 left-1/2 -translate-x-1/2 z-[100]"
            role="status"
            aria-live="polite"
          >
            <div className={clsx(
              "glass-strong px-5 py-3 rounded-2xl flex items-center gap-3 shadow-2xl",
              toast.type === "success" && "border-emerald-500/40",
              toast.type === "error" && "border-red-500/40",
            )}>
              {toast.type === "success" && <CheckCircle2 className="w-5 h-5 text-emerald-400" />}
              {toast.type === "error" && <XCircle className="w-5 h-5 text-red-400" />}
              {toast.type === "info" && <AlertCircle className="w-5 h-5 text-amber-400" />}
              <span className="text-sm font-medium">{toast.msg}</span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ============ HEADER ============ */}
      <header className="px-6 pt-6 md:pt-10 flex items-center justify-between max-w-3xl mx-auto">
        <motion.div
          initial={{ opacity: 0, x: -20 }}
          animate={{ opacity: 1, x: 0 }}
          className="flex items-center gap-2.5"
        >
          <div className="relative w-10 h-10 rounded-2xl glass-strong flex items-center justify-center overflow-hidden">
            <motion.div
              className="absolute inset-0 bg-gradient-to-br from-indigo-500 via-fuchsia-500 to-cyan-500"
              animate={{ rotate: [0, 360] }}
              transition={{ duration: 12, repeat: Infinity, ease: "linear" }}
              style={{ opacity: 0.6 }}
            />
            <Sparkles className="w-4 h-4 text-white relative z-10" />
          </div>
          <span className="font-semibold text-lg tracking-tight">Fetch</span>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          className="flex items-center gap-2"
        >
          <ApiStatusPill online={apiOnline} />
          <IconButton onClick={() => setShowAbout(true)} title="About">
            <Github className="w-4 h-4" />
          </IconButton>
          <IconButton onClick={() => setShowSettings(true)} title="Settings">
            <Settings2 className="w-4 h-4" />
          </IconButton>
        </motion.div>
      </header>

      {/* ============ HERO ============ */}
      <section className="max-w-3xl mx-auto px-6 pt-12 md:pt-20 text-center">
        <motion.h1
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, delay: 0.05, ease: [0.16, 1, 0.3, 1] }}
          className="text-5xl md:text-7xl font-semibold tracking-tight leading-[1.02]"
        >
          Paste a link.
          <br />
          <span className="bg-gradient-to-r from-indigo-300 via-fuchsia-300 to-cyan-300 bg-clip-text text-transparent">
            Get the file.
          </span>
        </motion.h1>

        <motion.p
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, delay: 0.15, ease: [0.16, 1, 0.3, 1] }}
          className="mt-5 text-white/55 text-base md:text-lg max-w-xl mx-auto leading-relaxed"
        >
          Video and audio from YouTube, Spotify, and most other sites.
        </motion.p>
      </section>

      {/* ============ URL INPUT CARD ============ */}
      <motion.section
        initial={{ opacity: 0, y: 30 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.7, delay: 0.25, ease: [0.16, 1, 0.3, 1] }}
        className="max-w-3xl mx-auto px-6 mt-10"
      >
        <div className={clsx(
          "glass-strong rounded-[28px] p-2.5 md:p-3 shadow-2xl shadow-black/40 transition-all",
          loadingInfo && "ring-2 ring-indigo-500/40"
        )}>
          <div className="flex items-center gap-1.5">
            <div className="pl-3 text-white/40 shrink-0">
              <LinkIcon className="w-5 h-5" />
            </div>
            <input
              ref={inputRef}
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !loadingInfo) fetchInfo();
              }}
              placeholder="https://…"
              className="flex-1 bg-transparent py-3 md:py-4 px-2 text-base placeholder:text-white/30 focus:outline-none min-w-0"
              aria-label="URL"
              autoComplete="off"
              spellCheck={false}
            />
            {url && (
              <motion.button
                initial={{ opacity: 0, scale: 0.8 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.8 }}
                onClick={clearUrl}
                className="w-8 h-8 rounded-full text-white/40 hover:text-white hover:bg-white/10 transition flex items-center justify-center shrink-0"
                title="Clear"
                aria-label="Clear URL"
              >
                <X className="w-4 h-4" />
              </motion.button>
            )}
            <button
              onClick={pasteFromClipboard}
              className="hidden sm:flex w-9 h-9 rounded-xl text-white/60 hover:text-white hover:bg-white/10 transition items-center justify-center shrink-0"
              title="Paste from clipboard"
              aria-label="Paste from clipboard"
            >
              <ClipboardPaste className="w-4 h-4" />
            </button>
            <button
              onClick={fetchInfo}
              disabled={!url.trim() || loadingInfo}
              className="px-4 md:px-5 py-2.5 md:py-3 rounded-2xl bg-white text-black font-medium text-sm disabled:opacity-40 disabled:cursor-not-allowed hover:bg-white/90 active:scale-95 transition flex items-center gap-2 shrink-0"
            >
              {loadingInfo ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span className="hidden sm:inline">Loading</span>
                </>
              ) : (
                "Fetch"
              )}
            </button>
          </div>
        </div>

        {/* Tip line */}
        <div className="mt-3 px-2 flex items-center justify-between text-xs text-white/30">
          <span>Press <kbd className="px-1.5 py-0.5 rounded bg-white/10 text-white/60">/</kbd> to focus · <kbd className="px-1.5 py-0.5 rounded bg-white/10 text-white/60">Enter</kbd> to fetch</span>
          {url && !isValidUrl && (
            <span className="text-amber-300/80">Invalid URL format</span>
          )}
        </div>

        {/* Error */}
        <AnimatePresence>
          {err && (
            <motion.div
              initial={{ opacity: 0, y: -10, height: 0 }}
              animate={{ opacity: 1, y: 0, height: "auto" }}
              exit={{ opacity: 0, y: -10, height: 0 }}
              transition={{ duration: 0.25 }}
              className="overflow-hidden"
            >
              <div className="mt-4 rounded-2xl bg-red-500/10 border border-red-500/20 text-red-200 px-4 py-3 text-sm flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                <span className="flex-1">{err}</span>
                <button onClick={() => setErr(null)} className="text-red-300/60 hover:text-red-200 shrink-0">
                  <X className="w-4 h-4" />
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.section>

      {/* ============ INFO + OPTIONS CARD ============ */}
      <AnimatePresence mode="wait">
        {info && (
          <motion.section
            key="info"
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 20, transition: { duration: 0.2 } }}
            transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
            className="max-w-3xl mx-auto px-6 mt-6"
          >
            <div className="glass rounded-[28px] p-5 md:p-7 space-y-6">
              {/* Media preview */}
              <div className="flex gap-4 items-start">
                <ThumbnailDisplay info={info} />
                <div className="flex-1 min-w-0">
                  <h3 className="font-semibold text-lg md:text-xl leading-snug line-clamp-2 break-words">
                    {info.title || "Untitled"}
                  </h3>
                  {info.uploader && (
                    <p className="text-white/50 text-sm mt-1.5 flex items-center gap-1.5 truncate">
                      <User className="w-3.5 h-3.5 shrink-0" /> {info.uploader}
                    </p>
                  )}
                  <div className="flex gap-1.5 flex-wrap mt-3">
                    {info.duration && (
                      <MetaPill icon={<Clock className="w-3 h-3" />}>{formatDuration(info.duration)}</MetaPill>
                    )}
                    {info.view_count && (
                      <MetaPill icon={<Eye className="w-3 h-3" />}>{formatNumber(info.view_count)}</MetaPill>
                    )}
                    {info.is_playlist && (
                      <MetaPill icon={<ListMusic className="w-3 h-3" />}>{info.entry_count} items</MetaPill>
                    )}
                    {info.is_spotify && <MetaPill>Spotify</MetaPill>}
                  </div>
                </div>
              </div>

              {/* Mode toggle */}
              <div>
                <div className="text-xs text-white/50 mb-2 ml-1 uppercase tracking-wider">Format</div>
                <div className="grid grid-cols-2 gap-1.5 p-1.5 rounded-2xl bg-white/[0.04] border border-white/[0.06]">
                  <ModeButton
                    active={mode === "video"}
                    onClick={() => setMode("video")}
                    disabled={!!info.is_spotify}
                    title={info.is_spotify ? "Spotify supports audio only" : undefined}
                  >
                    <Video className="w-4 h-4" /> Video
                  </ModeButton>
                  <ModeButton active={mode === "audio"} onClick={() => setMode("audio")}>
                    <AudioLines className="w-4 h-4" /> Audio
                  </ModeButton>
                </div>
                {info.is_spotify && (
                  <p className="text-xs text-white/40 mt-2 ml-1">
                    Spotify tracks are downloaded as high-quality audio.
                  </p>
                )}
              </div>

              {/* Quality + format selectors */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {mode === "video" && (
                  <Field label="Resolution">
                    <Select
                      value={quality}
                      onChange={setQuality}
                      options={availableQualities.map(q => ({
                        value: q.v,
                        label: q.label,
                        badge: q.badge,
                      }))}
                    />
                  </Field>
                )}
                <Field label="Container">
                  <Select
                    value={currentFormat}
                    onChange={mode === "video" ? setVideoFormat : setAudioFormat}
                    options={(mode === "video" ? VIDEO_FORMATS : AUDIO_FORMATS).map(f => ({
                      value: f,
                      label: f.toUpperCase(),
                    }))}
                  />
                </Field>
                {mode === "audio" && (
                  <Field label="Bitrate">
                    <Select
                      value={bitrate}
                      onChange={setBitrate}
                      options={BITRATES}
                    />
                  </Field>
                )}
              </div>

              {/* Toggles */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                <Toggle label="Embed thumbnail" sub="Cover art in metadata" checked={embedThumb} onChange={setEmbedThumb} />
                {mode === "video" && (
                  <Toggle label="Embed subtitles" sub="If available, EN preferred" checked={embedSubs} onChange={setEmbedSubs} />
                )}
              </div>

              {/* Download button */}
              <motion.button
                onClick={startDownload}
                disabled={isWorking}
                whileTap={{ scale: 0.98 }}
                className="relative w-full py-4 rounded-2xl text-white font-semibold flex items-center justify-center gap-2 disabled:opacity-60 disabled:cursor-not-allowed overflow-hidden group"
              >
                <span
                  className="absolute inset-0 bg-gradient-to-r from-indigo-500 via-fuchsia-500 to-cyan-500 bg-[length:200%_auto] animate-gradient"
                />
                <span className="absolute inset-0 bg-gradient-to-r from-indigo-500 via-fuchsia-500 to-cyan-500 bg-[length:200%_auto] blur-xl opacity-50 group-hover:opacity-80 transition" />
                <span className="relative flex items-center gap-2">
                  {isWorking ? (
                    <>
                      <Loader2 className="w-5 h-5 animate-spin" />
                      {job?.status === "queued" ? "Starting…" : `Downloading ${job?.progress?.percent || ""}`}
                    </>
                  ) : (
                    <>
                      <Download className="w-5 h-5" />
                      Download
                    </>
                  )}
                </span>
              </motion.button>

              {/* Progress */}
              <AnimatePresence>
                {job && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={{ duration: 0.3 }}
                    className="overflow-hidden"
                  >
                    <ProgressPanel
                      job={job}
                      percent={percent}
                      onSave={saveFile}
                    />
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </motion.section>
        )}
      </AnimatePresence>

      {/* ============ SUPPORTED SITES ============ */}
      <section className="max-w-3xl mx-auto px-6 mt-16 mb-12">
        <div className="flex flex-wrap justify-center gap-2">
          {SUPPORTED_SITES.map((s, i) => (
            <motion.span
              key={s}
              initial={{ opacity: 0, y: 10 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: i * 0.03, duration: 0.4 }}
              className="px-3 py-1.5 rounded-full glass border border-white/[0.06] text-white/70 text-xs font-medium hover:bg-white/10 hover:text-white transition cursor-default"
            >
              {s}
            </motion.span>
          ))}
        </div>
      </section>

      {/* ============ FOOTER ============ */}
      <footer className="max-w-3xl mx-auto px-6 pb-12 text-center text-xs text-white/30">
        <p>yt-dlp + spotdl under the hood.</p>
      </footer>

      {/* ============ SETTINGS SHEET ============ */}
      <Sheet open={showSettings} onClose={() => setShowSettings(false)} title="Settings">
        <div className="space-y-4">
          <div className="rounded-2xl bg-white/5 border border-white/10 p-4">
            <div className="text-xs text-white/50 mb-1 uppercase tracking-wider">Backend API</div>
            <div className="font-mono text-sm text-white/80 break-all">{API}</div>
            <div className="mt-2 flex items-center gap-2 text-xs">
              {apiOnline === null && <span className="text-white/40">Checking…</span>}
              {apiOnline === true && (
                <span className="text-emerald-400 flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Connected
                </span>
              )}
              {apiOnline === false && (
                <span className="text-red-400 flex items-center gap-1.5">
                  <XCircle className="w-3.5 h-3.5" /> Unreachable
                </span>
              )}
            </div>
          </div>

          <div className="rounded-2xl bg-white/5 border border-white/10 p-4 text-sm text-white/60">
            <p className="font-medium text-white mb-1">Need to change the backend URL?</p>
            <p>Set <code className="bg-white/10 px-1.5 py-0.5 rounded text-xs">NEXT_PUBLIC_API_URL</code> in your Vercel project's environment variables and redeploy.</p>
          </div>

          <div className="rounded-2xl bg-white/5 border border-white/10 p-4 text-sm text-white/60">
            <p className="font-medium text-white mb-1">Keyboard shortcuts</p>
            <ul className="space-y-1">
              <li><kbd className="px-1.5 py-0.5 rounded bg-white/10 text-xs">/</kbd> Focus URL input</li>
              <li><kbd className="px-1.5 py-0.5 rounded bg-white/10 text-xs">Enter</kbd> Fetch info</li>
              <li><kbd className="px-1.5 py-0.5 rounded bg-white/10 text-xs">Esc</kbd> Close dialogs</li>
            </ul>
          </div>
        </div>
      </Sheet>

      {/* ============ ABOUT SHEET ============ */}
      <Sheet open={showAbout} onClose={() => setShowAbout(false)} title="About">
        <div className="space-y-4 text-sm text-white/70">
          <div className="rounded-2xl bg-white/5 border border-white/10 p-4 space-y-2">
            <div className="flex justify-between"><span className="text-white/50">Frontend</span><span>Next.js · Tailwind</span></div>
            <div className="flex justify-between"><span className="text-white/50">Backend</span><span>FastAPI · yt-dlp · spotdl</span></div>
            <div className="flex justify-between"><span className="text-white/50">Video</span><span>MP4 / MKV / WEBM</span></div>
            <div className="flex justify-between"><span className="text-white/50">Audio</span><span>MP3 / M4A / FLAC / WAV / Opus</span></div>
          </div>
          <p className="text-xs text-white/40">
            Personal use only. Don't pirate stuff.
          </p>
        </div>
      </Sheet>
    </main>
  );
}

/* ============================================================ */
/* COMPONENTS                                                   */
/* ============================================================ */

function IconButton({
  onClick, children, title,
}: { onClick: () => void; children: React.ReactNode; title: string }) {
  return (
    <motion.button
      whileTap={{ scale: 0.9 }}
      onClick={onClick}
      title={title}
      aria-label={title}
      className="w-10 h-10 rounded-full glass flex items-center justify-center hover:bg-white/10 transition"
    >
      {children}
    </motion.button>
  );
}

function ApiStatusPill({ online }: { online: boolean | null }) {
  if (online === null) return null;
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.8 }}
      animate={{ opacity: 1, scale: 1 }}
      className={clsx(
        "hidden sm:flex items-center gap-1.5 px-3 h-10 rounded-full glass border text-xs font-medium",
        online ? "text-emerald-300 border-emerald-500/20" : "text-red-300 border-red-500/20"
      )}
      title={online ? "Backend is online" : "Backend is unreachable"}
    >
      {online ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
      {online ? "Online" : "Offline"}
    </motion.div>
  );
}

function ThumbnailDisplay({ info }: { info: Info }) {
  const [loaded, setLoaded] = useState(false);
  const [errored, setErrored] = useState(false);
  const showFallback = !info.thumbnail || errored;

  return (
    <div className="relative w-24 h-24 md:w-36 md:h-36 shrink-0 rounded-2xl overflow-hidden bg-gradient-to-br from-indigo-500 to-fuchsia-500 shadow-lg shadow-black/30">
      {showFallback ? (
        <div className="w-full h-full flex items-center justify-center">
          {info.is_spotify ? <Music className="w-10 h-10 text-white/80" /> : <Video className="w-10 h-10 text-white/80" />}
        </div>
      ) : (
        <>
          {!loaded && (
            <div className="absolute inset-0 bg-white/5 animate-pulse" />
          )}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={info.thumbnail!}
            alt=""
            onLoad={() => setLoaded(true)}
            onError={() => setErrored(true)}
            className={clsx("w-full h-full object-cover transition-opacity duration-500", loaded ? "opacity-100" : "opacity-0")}
          />
        </>
      )}
    </div>
  );
}

function MetaPill({ icon, children }: { icon?: React.ReactNode; children: React.ReactNode }) {
  return (
    <span className="px-2.5 py-1 rounded-full bg-white/[0.08] text-white/80 text-[11px] font-medium flex items-center gap-1.5">
      {icon}{children}
    </span>
  );
}

function ModeButton({
  active, onClick, children, disabled, title,
}: { active: boolean; onClick: () => void; children: React.ReactNode; disabled?: boolean; title?: string }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      title={title}
      className={clsx(
        "relative py-2.5 rounded-xl flex items-center justify-center gap-2 text-sm font-medium transition",
        disabled && "opacity-30 cursor-not-allowed",
        !active && !disabled && "text-white/60 hover:text-white",
        active && "text-black"
      )}
    >
      {active && (
        <motion.div
          layoutId="mode-pill"
          className="absolute inset-0 bg-white rounded-xl shadow-md"
          transition={{ type: "spring", damping: 25, stiffness: 350 }}
        />
      )}
      <span className="relative flex items-center gap-2">{children}</span>
    </button>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="block text-xs text-white/50 mb-1.5 ml-1 uppercase tracking-wider">{label}</span>
      {children}
    </label>
  );
}

function Select({
  value, onChange, options,
}: { value: string; onChange: (v: string) => void; options: { value: string; label: string; badge?: string }[] }) {
  return (
    <div className="relative">
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full px-4 py-3 rounded-2xl bg-white/[0.04] border border-white/10 text-white text-sm appearance-none cursor-pointer hover:bg-white/[0.08] focus:bg-white/[0.08] focus:border-white/20 focus:outline-none transition pr-10"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value} className="bg-neutral-900 text-white">
            {o.badge ? `${o.badge} — ${o.label}` : o.label}
          </option>
        ))}
      </select>
      <div className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-white/40">
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
          <polyline points="6 9 12 15 18 9" />
        </svg>
      </div>
    </div>
  );
}

function Toggle({
  label, sub, checked, onChange,
}: { label: string; sub?: string; checked: boolean; onChange: (b: boolean) => void }) {
  return (
    <button
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="flex items-center justify-between px-4 py-3 rounded-2xl bg-white/[0.04] border border-white/10 hover:bg-white/[0.08] focus:outline-none focus:ring-2 focus:ring-indigo-400/40 transition text-left"
    >
      <div className="flex flex-col">
        <span className="text-sm text-white/90">{label}</span>
        {sub && <span className="text-[11px] text-white/40">{sub}</span>}
      </div>
      <span
        className={clsx(
          "relative w-11 h-6 rounded-full transition-colors shrink-0",
          checked ? "bg-emerald-500" : "bg-white/15"
        )}
      >
        <motion.span
          animate={{ x: checked ? 22 : 2 }}
          transition={{ type: "spring", stiffness: 500, damping: 30 }}
          className="absolute top-0.5 left-0 w-5 h-5 rounded-full bg-white shadow-md"
        />
      </span>
    </button>
  );
}

function ProgressPanel({ job, percent, onSave }: { job: JobStatus; percent: number; onSave: () => void }) {
  const isError = job.status === "error";
  const isDone = job.status === "complete";
  const bytesText = job.progress?.downloaded && job.progress?.total
    ? `${formatBytes(job.progress.downloaded)} / ${formatBytes(job.progress.total)}`
    : "";

  return (
    <div className={clsx(
      "rounded-2xl border p-4 transition-colors",
      isError ? "bg-red-500/5 border-red-500/20" : isDone ? "bg-emerald-500/5 border-emerald-500/20" : "bg-white/[0.04] border-white/10"
    )}>
      <div className="flex justify-between items-center text-sm mb-3">
        <span className="capitalize font-medium flex items-center gap-2">
          {isDone && <CheckCircle2 className="w-4 h-4 text-emerald-400" />}
          {isError && <XCircle className="w-4 h-4 text-red-400" />}
          {!isDone && !isError && <Loader2 className="w-4 h-4 animate-spin" />}
          {job.status}
        </span>
        <span className="text-white/50 tabular-nums text-xs">
          {job.progress?.speed} {job.progress?.eta && job.progress.eta !== "Unknown" && `· ETA ${job.progress.eta}`}
        </span>
      </div>

      <div className="relative h-2 rounded-full bg-white/10 overflow-hidden">
        <motion.div
          initial={{ width: 0 }}
          animate={{ width: `${isDone ? 100 : percent}%` }}
          transition={{ duration: 0.4 }}
          className={clsx(
            "h-full rounded-full",
            isError ? "bg-red-500" : isDone ? "bg-emerald-500" : "bg-gradient-to-r from-indigo-400 to-fuchsia-400"
          )}
        />
        {!isDone && !isError && (
          <motion.div
            className="absolute inset-y-0 w-1/3 bg-white/20 blur-md"
            animate={{ x: ["-100%", "300%"] }}
            transition={{ duration: 1.5, repeat: Infinity, ease: "linear" }}
          />
        )}
      </div>

      {bytesText && !isDone && (
        <div className="mt-2 text-xs text-white/40 tabular-nums">{bytesText}</div>
      )}

      {isDone && (
        <motion.button
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          onClick={onSave}
          className="mt-4 w-full py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 active:scale-[0.98] text-white font-medium flex items-center justify-center gap-2 transition"
        >
          <Check className="w-4 h-4" />
          <span className="truncate">Save {job.filename}</span>
        </motion.button>
      )}

      {isError && (
        <div className="mt-3 text-red-300 text-sm">
          {job.error || "Something went wrong"}
        </div>
      )}
    </div>
  );
}

function Sheet({
  open, onClose, title, children,
}: { open: boolean; onClose: () => void; title: string; children: React.ReactNode }) {
  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/60 backdrop-blur-md z-40"
          />
          <motion.div
            initial={{ y: "100%", opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: "100%", opacity: 0 }}
            transition={{ type: "spring", damping: 28, stiffness: 280 }}
            className="fixed inset-x-0 bottom-0 md:inset-0 md:flex md:items-center md:justify-center z-50 p-4 pointer-events-none"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="glass-strong rounded-t-[32px] md:rounded-[32px] p-6 w-full md:max-w-md max-h-[85vh] overflow-y-auto pointer-events-auto"
            >
              <div className="flex justify-between items-center mb-4">
                <h2 className="text-xl font-semibold">{title}</h2>
                <button onClick={onClose} className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/15 flex items-center justify-center transition" aria-label="Close">
                  <X className="w-4 h-4" />
                </button>
              </div>
              {children}
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}

/* ============================================================ */
/* HELPERS                                                      */
/* ============================================================ */

function formatDuration(s: number) {
  if (!s || s < 0) return "0:00";
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = Math.floor(s % 60);
  return h > 0
    ? `${h}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`
    : `${m}:${String(sec).padStart(2, "0")}`;
}

function formatNumber(n: number) {
  if (n >= 1e9) return (n / 1e9).toFixed(1) + "B";
  if (n >= 1e6) return (n / 1e6).toFixed(1) + "M";
  if (n >= 1e3) return (n / 1e3).toFixed(1) + "K";
  return String(n);
}

function formatBytes(b: number) {
  if (!b) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  let i = 0;
  let v = b;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i++;
  }
  return `${v.toFixed(v >= 100 ? 0 : 1)} ${units[i]}`;
}
