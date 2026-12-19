export type InpaintMethod = 'telea' | 'ns' | 'blur';

export type ExportQuality = 'high' | 'balanced' | 'compact';

export type MediaType = 'video' | 'image';

export interface MaskRegion {
  id: string;
  label: string;
  /** Real video pixel coordinates */
  x: number;
  y: number;
  w: number;
  h: number;
  startSec: number;
  endSec: number;
  enabled: boolean;
}

export interface VideoMeta {
  name: string;
  mediaType: MediaType;
  mimeType: string;
  width: number;
  height: number;
  duration: number;
  fps: number;
  sizeBytes: number;
  hasAudio?: boolean;
}

export interface ServerCapabilities {
  ffmpegReady: boolean;
  ffprobeReady: boolean;
  ffmpegVersion: string;
  codecs: {
    h264: boolean;
    aac: boolean;
    delogo: boolean;
  };
}

export interface ProcessingJob {
  jobId: string;
  mediaType: MediaType;
  status: 'queued' | 'probing' | 'processing' | 'done' | 'error';
  progress: number;
  frame: number;
  totalFrames: number;
  speed: string;
  elapsedSec: number;
  originalSize: number;
  outputSize: number;
  hasAudio: boolean;
  outputFilename: string;
  previewUrl: string | null;
  downloadUrl: string | null;
  error: string | null;
}

export type ActiveWorkspaceTab = 'editor' | 'compare' | 'local';
