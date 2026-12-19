import {useRef, useState} from 'react';
import {Download, Pause, Play, RotateCcw} from 'lucide-react';
import {formatBytes, formatTimecode} from '../lib/format';
import type {ProcessingJob} from '../types';

interface CompareViewProps {
  originalUrl: string | null;
  job: ProcessingJob | null;
  onGoToEditor: () => void;
}

export function CompareView({originalUrl, job, onGoToEditor}: CompareViewProps) {
  const origRef = useRef<HTMLVideoElement | null>(null);
  const cleanRef = useRef<HTMLVideoElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);

  if (!originalUrl || !job || job.status !== 'done' || !job.previewUrl || !job.downloadUrl) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center px-6 py-20 text-center">
        <h2 className="text-xl font-semibold text-slate-100">Nothing to compare yet</h2>
        <p className="mt-2 max-w-md text-sm text-slate-400">
          Upload a photo or video in the editor, drag a box over the logo, and click Remove Logo to
          compare the original and cleaned file side by side here.
        </p>
        <button
          type="button"
          onClick={onGoToEditor}
          className="mt-6 rounded-lg bg-[#38BDF8] px-5 py-2.5 text-sm font-semibold text-[#082F49] hover:bg-[#7DD3FC] transition-colors cursor-pointer"
        >
          Back to Editor
        </button>
      </div>
    );
  }

  const isImage = job.mediaType === 'image';

  const syncPlayToggle = () => {
    const o = origRef.current;
    const c = cleanRef.current;
    if (!o || !c) return;

    if (o.paused) {
      c.currentTime = o.currentTime;
      void o.play();
      void c.play();
      setIsPlaying(true);
    } else {
      o.pause();
      c.pause();
      setIsPlaying(false);
    }
  };

  const syncSeek = (t: number) => {
    if (origRef.current) origRef.current.currentTime = t;
    if (cleanRef.current) cleanRef.current.currentTime = t;
    setCurrentTime(t);
  };

  const syncReset = () => {
    if (origRef.current) origRef.current.pause();
    if (cleanRef.current) cleanRef.current.pause();
    syncSeek(0);
    setIsPlaying(false);
  };

  return (
    <div className="flex-1 flex flex-col bg-[#0B0E14] px-4 lg:px-8 py-6 gap-5 max-w-[1440px] w-full mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-lg font-semibold text-slate-100">Before &amp; After</h1>
          <p className="mt-0.5 text-xs font-mono tabular-nums text-slate-500">
            Original {formatBytes(job.originalSize)}
            <span className="mx-2">·</span>
            Cleaned {formatBytes(job.outputSize)}
            {!isImage && (
              <>
                <span className="mx-2">·</span>
                {job.hasAudio ? 'Audio kept' : 'No audio track'}
              </>
            )}
            <span className="mx-2">·</span>
            {job.elapsedSec < 0.1 ? '<0.1s' : `${job.elapsedSec.toFixed(1)}s`}
          </p>
        </div>

        <a
          href={job.downloadUrl}
          download={job.outputFilename}
          className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-[#052E16] hover:bg-emerald-400 transition-colors whitespace-nowrap"
        >
          <Download className="h-3.5 w-3.5" />
          {isImage ? 'Download Cleaned Photo' : 'Download Cleaned Video'}
        </a>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch flex-1 min-h-0">
        <div className="flex flex-col rounded-xl border border-slate-800 bg-[#11161F] overflow-hidden">
          <div className="px-4 py-2.5 border-b border-slate-800 flex items-center justify-between text-xs">
            <span className="font-medium text-slate-300">Original</span>
            <span className="font-mono text-slate-500">{formatBytes(job.originalSize)}</span>
          </div>
          <div className="flex-1 bg-black flex items-center justify-center p-2">
            {isImage ? (
              <img
                src={originalUrl}
                alt="Original photo"
                className="max-h-[60vh] w-auto max-w-full rounded"
              />
            ) : (
              <video
                ref={origRef}
                src={originalUrl}
                playsInline
                muted
                className="max-h-[58vh] w-auto max-w-full rounded"
                onLoadedMetadata={(e) => setDuration(e.currentTarget.duration)}
                onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
                onEnded={() => setIsPlaying(false)}
              />
            )}
          </div>
        </div>

        <div className="flex flex-col rounded-xl border border-[#38BDF8]/40 bg-[#11161F] overflow-hidden">
          <div className="px-4 py-2.5 border-b border-slate-800 flex items-center justify-between text-xs">
            <span className="font-medium text-[#7DD3FC]">
              {isImage ? 'Cleaned Photo' : 'Cleaned Video'}
            </span>
            <span className="font-mono text-slate-400">{formatBytes(job.outputSize)}</span>
          </div>
          <div className="flex-1 bg-black flex items-center justify-center p-2">
            {isImage ? (
              <img
                src={job.previewUrl}
                alt="Cleaned photo"
                className="max-h-[60vh] w-auto max-w-full rounded"
              />
            ) : (
              <video
                ref={cleanRef}
                src={job.previewUrl}
                playsInline
                className="max-h-[58vh] w-auto max-w-full rounded"
              />
            )}
          </div>
        </div>
      </div>

      {/* Synchronized Playback Bar (videos only) */}
      {!isImage && (
        <div className="flex items-center gap-4 rounded-xl border border-slate-800 bg-[#11161F] px-4 py-3">
          <button
            type="button"
            onClick={syncPlayToggle}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-[#38BDF8] text-[#082F49] hover:bg-[#7DD3FC] transition-colors shrink-0 cursor-pointer"
            aria-label={isPlaying ? 'Pause both videos' : 'Play both videos'}
          >
            {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 ml-0.5" />}
          </button>
          <button
            type="button"
            onClick={syncReset}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-slate-800 text-slate-300 hover:bg-slate-700 transition-colors shrink-0 cursor-pointer"
            aria-label="Restart comparison"
          >
            <RotateCcw className="h-4 w-4" />
          </button>

          <input
            type="range"
            min={0}
            max={Math.max(0.1, duration)}
            step={0.05}
            value={currentTime}
            onChange={(e) => syncSeek(Number(e.target.value))}
            className="studio-slider flex-1"
          />

          <span className="font-mono text-xs tabular-nums text-slate-300 whitespace-nowrap">
            {formatTimecode(currentTime)} / {formatTimecode(duration)}
          </span>
        </div>
      )}
    </div>
  );
}
