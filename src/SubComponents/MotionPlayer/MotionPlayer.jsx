import { useCallback, useEffect, useRef, useState } from "react";
import {
  FiPlay,
  FiPause,
  FiVolume2,
  FiVolumeX,
  FiMaximize,
  FiMinimize,
  FiRotateCcw,
  FiRotateCw,
} from "react-icons/fi";
import "./MotionPlayer.css";

const SKIP = 10;
const IDLE_MS = 2500;

const PORTRAIT_QUERY = "(max-width: 700px)";
const isPhone = () =>
  typeof window !== "undefined" && window.matchMedia(PORTRAIT_QUERY).matches;

const fmt = (s) => {
  if (!Number.isFinite(s)) return "0:00";
  const m = Math.floor(s / 60);
  return `${m}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
};

/* Motion-design showcase player. Poster-first with a big play button (the
   piece has sound and is a few minutes long, so no autoplay/loop), pauses
   when scrolled out of view, and has a floating pill control bar styled
   like the app's own UI: play/pause, ±10s, scrubber, mute, fullscreen.
   Controls fade out while playing and return on hover/touch. */
const MotionPlayer = ({ landscape, portrait, title = "Kampos motion design" }) => {
  // Phones get the vertical story, everything else the wide cut. Follows the
  // screen size until the first play, then stays put so a resize or rotate
  // never swaps the video out from under a viewer.
  const [phone, setPhone] = useState(isPhone);
  const startedRef = useRef(false);
  useEffect(() => {
    const mq = window.matchMedia(PORTRAIT_QUERY);
    const onChange = () => {
      if (!startedRef.current) setPhone(mq.matches);
    };
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);
  const { src: videoSrc, poster } = phone ? portrait : landscape;
  const wrapRef = useRef(null);
  const videoRef = useRef(null);
  const idleRef = useRef(null);
  const userPausedRef = useRef(false);

  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [buffered, setBuffered] = useState(0);
  const [started, setStarted] = useState(false);
  const [showUi, setShowUi] = useState(true);
  const [fullscreen, setFullscreen] = useState(false);
  const [failed, setFailed] = useState(false);
  const [inView, setInView] = useState(false);

  const wake = useCallback(() => {
    setShowUi(true);
    clearTimeout(idleRef.current);
    idleRef.current = setTimeout(() => setShowUi(false), IDLE_MS);
  }, []);

  useEffect(() => () => clearTimeout(idleRef.current), []);

  const toggle = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) {
      userPausedRef.current = false;
      v.play().catch(() => {});
    } else {
      userPausedRef.current = true;
      v.pause();
    }
  }, []);

  const skip = useCallback((delta) => {
    const v = videoRef.current;
    if (!v || !Number.isFinite(v.duration)) return;
    v.currentTime = Math.min(Math.max(v.currentTime + delta, 0), v.duration);
  }, []);

  const toggleMute = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    v.muted = !v.muted;
    setMuted(v.muted);
  }, []);

  const toggleFullscreen = useCallback(() => {
    const el = wrapRef.current;
    const v = videoRef.current;
    if (!el) return;
    if (document.fullscreenElement) document.exitFullscreen?.();
    else if (el.requestFullscreen) el.requestFullscreen();
    // iPhone Safari can't fullscreen a div, only the <video> itself.
    else v?.webkitEnterFullscreen?.();
  }, []);

  useEffect(() => {
    const onFs = () => setFullscreen(document.fullscreenElement === wrapRef.current);
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);

  // Pause when scrolled out of view (never autoplays).
  useEffect(() => {
    const el = wrapRef.current;
    const v = videoRef.current;
    if (!el || !v || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(
      ([entry]) => {
        setInView(entry.isIntersecting);
        if (!entry.isIntersecting) v.pause();
      },
      { threshold: 0.25 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const onKeyDown = (e) => {
    if (e.target.closest("input")) return;
    if (e.key === " " || e.key === "k") {
      e.preventDefault();
      toggle();
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      skip(-SKIP);
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      skip(SKIP);
    } else if (e.key === "m") toggleMute();
    else if (e.key === "f") toggleFullscreen();
    wake();
  };

  const onProgress = () => {
    const v = videoRef.current;
    if (v && v.buffered.length) setBuffered(v.buffered.end(v.buffered.length - 1));
  };

  const pct = duration ? (time / duration) * 100 : 0;
  const bufPct = duration ? (buffered / duration) * 100 : 0;
  // No bar over the poster (it would cover the burned-in captions) — the big
  // play button is the only control until the first play.
  const uiVisible = started && (showUi || !playing);

  // On phones the site's floating menu button sits where the fullscreen
  // button is, so it steps aside while our controls are showing.
  useEffect(() => {
    const on = inView && uiVisible;
    document.body.classList.toggle("mp-controls-open", on);
    return () => document.body.classList.remove("mp-controls-open");
  }, [inView, uiVisible]);

  if (failed) {
    return (
      <div className="motion-player motion-player-empty">
        <p>Motion video coming soon</p>
      </div>
    );
  }

  return (
    <div
      ref={wrapRef}
      className={`motion-player ${phone ? "is-portrait" : "is-landscape"}${uiVisible ? " is-ui" : ""}${fullscreen ? " is-fs" : ""}`}
      onMouseMove={wake}
      onTouchStart={wake}
      onKeyDown={onKeyDown}
      role="group"
      aria-label={title}
      tabIndex={0}
    >
      <video
        ref={videoRef}
        className="motion-player-video"
        src={videoSrc}
        poster={poster}
        playsInline
        preload="metadata"
        onVolumeChange={(e) => setMuted(e.currentTarget.muted)}
        aria-label={title}
        onClick={toggle}
        onPlay={() => {
          setPlaying(true);
          startedRef.current = true;
          setStarted(true);
          wake();
        }}
        onPause={() => setPlaying(false)}
        onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => setDuration(e.currentTarget.duration)}
        onProgress={onProgress}
        onError={() => setFailed(true)}
      />

      {!playing && (
        <button
          type="button"
          className="motion-player-big"
          onClick={toggle}
          aria-label={started ? "Resume video" : "Play video"}
        >
          <FiPlay />
        </button>
      )}

      <div className="motion-player-bar">
        <div className="motion-player-scrub">
          <div className="motion-player-track">
            <span className="motion-player-buf" style={{ width: `${bufPct}%` }} />
            <span className="motion-player-fill" style={{ width: `${pct}%` }} />
          </div>
          <input
            type="range"
            min={0}
            max={duration || 0}
            step={0.1}
            value={time}
            aria-label="Seek"
            onChange={(e) => {
              const v = videoRef.current;
              if (v) v.currentTime = Number(e.target.value);
              setTime(Number(e.target.value));
            }}
          />
        </div>

        <div className="motion-player-row">
          <button type="button" onClick={toggle} aria-label={playing ? "Pause" : "Play"}>
            {playing ? <FiPause /> : <FiPlay />}
          </button>
          <button type="button" onClick={() => skip(-SKIP)} aria-label="Rewind 10 seconds">
            <FiRotateCcw />
            <span className="motion-player-skip">10</span>
          </button>
          <button type="button" onClick={() => skip(SKIP)} aria-label="Forward 10 seconds">
            <FiRotateCw />
            <span className="motion-player-skip">10</span>
          </button>
          <span className="motion-player-time">
            {fmt(time)} / {fmt(duration)}
          </span>
          <span className="motion-player-spacer" />
          <button type="button" onClick={toggleMute} aria-label={muted ? "Unmute" : "Mute"}>
            {muted ? <FiVolumeX /> : <FiVolume2 />}
          </button>
          <button
            type="button"
            onClick={toggleFullscreen}
            aria-label={fullscreen ? "Exit full screen" : "Full screen"}
          >
            {fullscreen ? <FiMinimize /> : <FiMaximize />}
          </button>
        </div>
      </div>
    </div>
  );
};

export default MotionPlayer;
