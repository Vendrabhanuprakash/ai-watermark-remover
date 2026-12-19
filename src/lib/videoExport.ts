import {applyMaskInpaint} from './inpaint';
import type {InpaintMethod, MaskRegion} from '../types';

function pickSupportedWebmMime(): string {
  const candidates = [
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp9',
    'video/webm;codecs=vp8,opus',
    'video/webm;codecs=vp8',
    'video/webm',
  ];
  for (const mime of candidates) {
    if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(mime)) {
      return mime;
    }
  }
  return '';
}

function getCaptureStream(video: HTMLVideoElement): MediaStream | null {
  const v = video as HTMLVideoElement & {
    captureStream?: () => MediaStream;
    mozCaptureStream?: () => MediaStream;
  };
  if (typeof v.captureStream === 'function') return v.captureStream();
  if (typeof v.mozCaptureStream === 'function') return v.mozCaptureStream();
  return null;
}

export interface BrowserVideoExportResult {
  blob: Blob;
  mimeType: string;
  hasAudio: boolean;
  frameCount: number;
  elapsedSec: number;
}

/**
 * Cleans a video 100% client-side using Canvas frame processing + MediaRecorder.
 * No server upload required. Preserves original audio tracks when supported by browser.
 */
export async function processVideoInBrowser(options: {
  sourceUrl: string;
  masks: MaskRegion[];
  method: InpaintMethod;
  radius: number;
  quality: 'high' | 'balanced' | 'compact';
  onProgress: (info: {progress: number; frame: number; totalFrames: number; elapsedSec: number}) => void;
  signal?: AbortSignal;
}): Promise<BrowserVideoExportResult> {
  const {sourceUrl, masks, method, radius, quality, onProgress, signal} = options;

  if (typeof MediaRecorder === 'undefined') {
    throw new Error('This browser does not support video recording (MediaRecorder). Try Chrome or Edge.');
  }

  const startedAt = performance.now();

  // Use a dedicated hidden video element so playback never hijacks the editor UI
  const video = document.createElement('video');
  video.src = sourceUrl;
  video.playsInline = true;
  video.preload = 'auto';
  video.crossOrigin = 'anonymous';
  video.muted = false;
  video.volume = 0.001; // Keep audio track active without blasting speakers during export

  await new Promise<void>((resolve, reject) => {
    const onReady = () => {
      cleanup();
      resolve();
    };
    const onErr = () => {
      cleanup();
      reject(new Error('Could not decode this video in the browser.'));
    };
    const cleanup = () => {
      video.removeEventListener('loadedmetadata', onReady);
      video.removeEventListener('error', onErr);
    };
    video.addEventListener('loadedmetadata', onReady);
    video.addEventListener('error', onErr);
  });

  const width = video.videoWidth;
  const height = video.videoHeight;
  const duration = Math.max(0.1, video.duration || 0.1);
  const fps = 30;
  const totalFrames = Math.max(1, Math.round(duration * fps));

  const work = document.createElement('canvas');
  work.width = width;
  work.height = height;
  const wCtx = work.getContext('2d', {willReadFrequently: true});
  if (!wCtx) {
    throw new Error('Could not initialize video processing canvas.');
  }

  const canvasStream = work.captureStream(fps);
  let hasAudio = false;

  // Attempt to forward original audio track into the output WebM
  const mediaStream = getCaptureStream(video);
  if (mediaStream) {
    const audioTracks = mediaStream.getAudioTracks();
    if (audioTracks.length > 0) {
      hasAudio = true;
      audioTracks.forEach((track) => canvasStream.addTrack(track));
    }
  }

  const bitrate =
    quality === 'high' ? 6_000_000 : quality === 'compact' ? 1_800_000 : 3_500_000;
  const mimeType = pickSupportedWebmMime();
  const recorderOptions: MediaRecorderOptions = mimeType
    ? {mimeType, videoBitsPerSecond: bitrate}
    : {videoBitsPerSecond: bitrate};

  const recorder = new MediaRecorder(canvasStream, recorderOptions);
  const chunks: BlobPart[] = [];

  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) chunks.push(e.data);
  };

  const done = new Promise<Blob>((resolve, reject) => {
    recorder.onstop = () => {
      const outType = mimeType || 'video/webm';
      resolve(new Blob(chunks, {type: outType.split(';')[0] || 'video/webm'}));
    };
    recorder.onerror = () => reject(new Error('Browser video recording failed.'));
  });

  // Seek to start and draw initial frame
  video.currentTime = 0;
  await new Promise<void>((resolve) => {
    video.onseeked = () => resolve();
  });
  wCtx.drawImage(video, 0, 0, width, height);
  applyMaskInpaint(wCtx, video, masks, 0, method, radius, false);

  let frameCount = 0;
  let rafId = 0;
  let aborted = false;

  const stopAll = () => {
    if (rafId) cancelAnimationFrame(rafId);
    video.pause();
    if (recorder.state !== 'inactive') {
      recorder.stop();
    }
  };

  if (signal) {
    signal.addEventListener('abort', () => {
      aborted = true;
      stopAll();
    });
  }

  recorder.start(150);

  try {
    await video.play();
  } catch {
    // Retry muted if autoplay policy blocks unmuted hidden playback
    video.muted = true;
    await video.play();
  }

  await new Promise<void>((resolve) => {
    const drawFrame = () => {
      if (aborted || video.paused || video.ended) {
        stopAll();
        resolve();
        return;
      }

      wCtx.drawImage(video, 0, 0, width, height);
      applyMaskInpaint(wCtx, video, masks, video.currentTime, method, radius, false);
      frameCount += 1;

      const pct = Math.min(99, Math.round((video.currentTime / duration) * 100));
      onProgress({
        progress: pct,
        frame: Math.min(totalFrames, frameCount),
        totalFrames,
        elapsedSec: (performance.now() - startedAt) / 1000,
      });

      rafId = requestAnimationFrame(drawFrame);
    };
    drawFrame();
  });

  const blob = await done;
  // Clean up element & stream tracks
  canvasStream.getTracks().forEach((t) => t.stop());
  video.src = '';

  if (aborted) {
    throw new Error('Export cancelled.');
  }

  return {
    blob,
    mimeType: blob.type || 'video/webm',
    hasAudio,
    frameCount,
    elapsedSec: (performance.now() - startedAt) / 1000,
  };
}

/**
 * Generates a short 4-second 1280x720 WebM sample video 100% client-side
 * with moving geometric blocks, a corner watermark, and a timed top-left badge.
 */
export async function createSampleVideoFile(): Promise<File> {
  if (typeof MediaRecorder === 'undefined') {
    throw new Error('Sample video recording is not supported in this browser.');
  }

  const width = 1280;
  const height = 720;
  const fps = 30;
  const durationSec = 4;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable.');

  const stream = canvas.captureStream(fps);
  const mimeType = pickSupportedWebmMime();
  const recorder = new MediaRecorder(
    stream,
    mimeType ? {mimeType, videoBitsPerSecond: 2_500_000} : {videoBitsPerSecond: 2_500_000},
  );
  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) chunks.push(e.data);
  };

  const done = new Promise<Blob>((resolve) => {
    recorder.onstop = () => resolve(new Blob(chunks, {type: 'video/webm'}));
  });

  recorder.start();

  const totalFrames = fps * durationSec;
  for (let i = 0; i < totalFrames; i++) {
    const t = i / fps;

    // Rich dark studio gradient
    const grad = ctx.createLinearGradient(0, 0, width, height);
    grad.addColorStop(0, '#0f172a');
    grad.addColorStop(0.55, '#172554');
    grad.addColorStop(1, '#0c4a6e');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    // Subtle moving shapes for realistic motion testing
    ctx.fillStyle = 'rgba(30, 58, 95, 0.58)';
    ctx.fillRect(((t * 200) % 1480) - 200, 120, 220, 220);

    ctx.fillStyle = 'rgba(14, 165, 233, 0.25)';
    ctx.fillRect(920 - ((t * 160) % 760), 280, 300, 160);

    // Subtle studio grid
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
    ctx.lineWidth = 1;
    for (let x = 80; x < width; x += 80) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();
    }
    for (let y = 80; y < height; y += 80) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }

    // Main caption
    ctx.fillStyle = 'rgba(248, 250, 252, 0.9)';
    ctx.font = '600 32px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText('Browser Sample Clip', 96, 598);
    ctx.fillStyle = 'rgba(125, 211, 252, 0.85)';
    ctx.font = '500 16px "JetBrains Mono", monospace';
    ctx.fillText(`00:0${Math.floor(t)}.${Math.floor((t % 1) * 10)}  ·  1280×720`, 96, 628);

    // Persistent bottom-right watermark
    ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
    ctx.fillRect(954, 608, 280, 68);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.58)';
    ctx.lineWidth = 2;
    ctx.strokeRect(954, 608, 280, 68);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
    ctx.font = '700 22px "JetBrains Mono", monospace';
    ctx.fillText('SAMPLE WATERMARK', 980, 650);

    // Timed top-left watermark (1.0s – 3.0s)
    if (t >= 1.0 && t <= 3.0) {
      ctx.fillStyle = 'rgba(248, 250, 252, 0.24)';
      ctx.fillRect(44, 44, 232, 58);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
      ctx.lineWidth = 2;
      ctx.strokeRect(44, 44, 232, 58);
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 18px "JetBrains Mono", monospace';
      ctx.fillText('TIMED LOGO 1–3s', 62, 80);
    }

    await new Promise((r) => setTimeout(r, 1000 / fps));
  }

  recorder.stop();
  const blob = await done;
  stream.getTracks().forEach((t) => t.stop());

  return new File([blob], 'sample_demo.webm', {type: 'video/webm'});
}
