import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Loader2,
  Maximize,
  Minimize,
  Pause,
  Play,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { formatDuration } from '@gurukulsetu/shared';

interface VideoPlayerProps {
  src: string;
  initialPositionSeconds?: number;
  initialWatchedSeconds?: number;
  onSaveProgress: (payload: {
    currentPositionSeconds: number;
    watchedSeconds: number;
    durationSeconds: number;
  }) => void;
}

const SPEEDS = [0.5, 1, 1.25, 1.5, 2];

export function VideoPlayer({
  src,
  initialPositionSeconds = 0,
  initialWatchedSeconds = 0,
  onSaveProgress,
}: VideoPlayerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(1);
  const [speed, setSpeed] = useState(1);
  const [currentTime, setCurrentTime] = useState(initialPositionSeconds);
  const [duration, setDuration] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const maxWatchedRef = useRef(initialWatchedSeconds);
  const lastSavedAtRef = useRef(0);
  const resumedRef = useRef(false);
  const onSaveRef = useRef(onSaveProgress);
  onSaveRef.current = onSaveProgress;

  useEffect(() => {
    resumedRef.current = false;
    maxWatchedRef.current = initialWatchedSeconds;
    setCurrentTime(initialPositionSeconds);
    setIsPlaying(false);
    setIsBuffering(false);
  }, [src, initialPositionSeconds, initialWatchedSeconds]);

  const emitSave = useCallback((force = false) => {
    const v = videoRef.current;
    if (!v || !v.duration || Number.isNaN(v.duration)) return;
    const now = Date.now();
    if (!force && now - lastSavedAtRef.current < 5000) return;
    lastSavedAtRef.current = now;
    const pos = Math.floor(v.currentTime);
    if (pos > maxWatchedRef.current) {
      maxWatchedRef.current = pos;
    }
    onSaveRef.current({
      currentPositionSeconds: pos,
      watchedSeconds: maxWatchedRef.current,
      durationSeconds: Math.round(v.duration),
    });
  }, []);

  const togglePlay = useCallback(async () => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused || v.ended) {
      try {
        await v.play();
      } catch {
        setIsPlaying(false);
        setIsBuffering(false);
      }
    } else {
      v.pause();
    }
  }, []);

  const handleLoadedMetadata = () => {
    const v = videoRef.current;
    if (!v) return;
    setDuration(v.duration || 0);
    if (
      !resumedRef.current &&
      initialPositionSeconds > 0 &&
      initialPositionSeconds < v.duration - 2
    ) {
      v.currentTime = initialPositionSeconds;
      resumedRef.current = true;
    }
  };

  const handleTimeUpdate = () => {
    const v = videoRef.current;
    if (!v) return;
    setCurrentTime(v.currentTime);
    if (v.currentTime > maxWatchedRef.current) {
      maxWatchedRef.current = Math.floor(v.currentTime);
    }
    emitSave(false);
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const v = videoRef.current;
    if (!v) return;
    const next = Number(e.target.value);
    v.currentTime = next;
    setCurrentTime(next);
    emitSave(true);
  };

  const handleVolumeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const v = videoRef.current;
    if (!v) return;
    const next = Number(e.target.value);
    v.volume = next;
    v.muted = next === 0;
  };

  const toggleMute = () => {
    const v = videoRef.current;
    if (!v) return;
    v.muted = !v.muted;
  };

  const changeSpeed = (nextSpeed: number) => {
    const v = videoRef.current;
    if (v) v.playbackRate = nextSpeed;
    setSpeed(nextSpeed);
  };

  const toggleFullscreen = async () => {
    if (!containerRef.current) return;
    if (!document.fullscreenElement) {
      await containerRef.current.requestFullscreen().catch(() => {});
    } else {
      await document.exitFullscreen().catch(() => {});
    }
  };

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  return (
    <div
      ref={containerRef}
      className="bg-[#0B1120] rounded-2xl overflow-hidden border border-slate-800 shadow-xl select-none"
    >
      <div className="relative aspect-video bg-black flex items-center justify-center">
        <video
          ref={videoRef}
          src={src}
          className="w-full h-full object-contain cursor-pointer"
          playsInline
          preload="metadata"
          controlsList="nodownload"
          onClick={togglePlay}
          onLoadedMetadata={handleLoadedMetadata}
          onPlay={() => {
            setIsPlaying(true);
          }}
          onPlaying={() => {
            setIsPlaying(true);
            setIsBuffering(false);
          }}
          onPause={() => {
            setIsPlaying(false);
            setIsBuffering(false);
            emitSave(true);
          }}
          onWaiting={() => {
            if (videoRef.current && !videoRef.current.paused) {
              setIsBuffering(true);
            }
          }}
          onCanPlay={() => {
            setIsBuffering(false);
          }}
          onEnded={() => {
            setIsPlaying(false);
            setIsBuffering(false);
            if (videoRef.current?.duration) {
              maxWatchedRef.current = Math.round(videoRef.current.duration);
            }
            emitSave(true);
          }}
          onTimeUpdate={handleTimeUpdate}
          onVolumeChange={() => {
            const v = videoRef.current;
            if (!v) return;
            setMuted(v.muted);
            setVolume(v.muted ? 0 : v.volume);
          }}
          onRateChange={() => {
            if (videoRef.current) setSpeed(videoRef.current.playbackRate);
          }}
        />

        {/* Buffering indicator (non-blocking pointer-events-none) */}
        {isBuffering && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/20">
            <div className="w-12 h-12 rounded-full bg-black/70 text-white flex items-center justify-center">
              <Loader2 className="w-6 h-6 animate-spin" />
            </div>
          </div>
        )}

        {/* Play overlay shown ONLY when paused and not buffering */}
        {!isPlaying && !isBuffering && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              togglePlay();
            }}
            className="absolute inset-0 flex items-center justify-center bg-black/25 hover:bg-black/35 transition-colors group"
            aria-label="Play video"
          >
            <span className="w-16 h-16 rounded-full bg-[#3155D9]/95 text-white flex items-center justify-center shadow-lg group-hover:scale-105 transition-transform">
              <Play className="w-7 h-7 fill-current ml-1" />
            </span>
          </button>
        )}
      </div>

      {/* Custom Controls Bar */}
      <div className="px-4 py-3 bg-[#10192E] text-white space-y-2.5">
        <input
          type="range"
          min={0}
          max={duration || 100}
          step={1}
          value={Math.min(currentTime, duration || 100)}
          onChange={handleSeek}
          className="w-full accent-[#3155D9] cursor-pointer h-2"
          aria-label="Seek video"
        />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={togglePlay}
              className="p-2.5 rounded-lg bg-white/10 hover:bg-white/20 active:scale-95 transition-all"
              aria-label={isPlaying ? 'Pause' : 'Play'}
            >
              {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 fill-current" />}
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={toggleMute}
                className="p-2 rounded-lg hover:bg-white/10 transition-colors"
                aria-label={muted ? 'Unmute' : 'Mute'}
              >
                {muted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4" />}
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={muted ? 0 : volume}
                onChange={handleVolumeChange}
                className="w-16 sm:w-20 accent-[#F5A623] cursor-pointer h-1.5"
                aria-label="Volume"
              />
            </div>

            <span className="text-xs font-mono text-slate-300">
              {formatDuration(currentTime)} / {formatDuration(duration)}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1 bg-white/5 rounded-lg p-0.5">
              {SPEEDS.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => changeSpeed(s)}
                  className={`px-2 py-1 rounded-md text-xs font-medium transition-colors ${
                    speed === s
                      ? 'bg-[#3155D9] text-white'
                      : 'text-slate-300 hover:bg-white/10'
                  }`}
                >
                  {s}x
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={toggleFullscreen}
              className="p-2 rounded-lg hover:bg-white/10 transition-colors"
              aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
            >
              {isFullscreen ? <Minimize className="w-4 h-4" /> : <Maximize className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
