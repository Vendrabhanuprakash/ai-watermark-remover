import type {InpaintMethod, MaskRegion} from '../types';

/**
 * Applies fast, visually faithful watermark removal directly on an ImageData buffer
 * for real-time video frame preview and instant full-resolution photo export.
 */
export function applyMaskInpaint(
  ctx: CanvasRenderingContext2D,
  source: HTMLVideoElement | HTMLImageElement,
  masks: MaskRegion[],
  currentTime: number,
  method: InpaintMethod,
  radius: number,
  ignoreTimeWindow = false,
): void {
  const vw = source instanceof HTMLVideoElement ? source.videoWidth : source.naturalWidth;
  const vh = source instanceof HTMLVideoElement ? source.videoHeight : source.naturalHeight;
  if (vw <= 0 || vh <= 0) return;

  const active = masks.filter(
    (m) =>
      m.enabled &&
      m.w >= 2 &&
      m.h >= 2 &&
      (ignoreTimeWindow || (currentTime >= m.startSec - 0.01 && currentTime <= m.endSec + 0.01)),
  );
  if (active.length === 0) return;

  for (const m of active) {
    const x = Math.max(1, Math.min(vw - 3, Math.round(m.x)));
    const y = Math.max(1, Math.min(vh - 3, Math.round(m.y)));
    const w = Math.max(2, Math.min(vw - x - 1, Math.round(m.w)));
    const h = Math.max(2, Math.min(vh - y - 1, Math.round(m.h)));

    // Grab 1px border halo around mask for clean edge sampling
    const padX = Math.max(0, x - 1);
    const padY = Math.max(0, y - 1);
    const padW = Math.min(vw - padX, w + 2);
    const padH = Math.min(vh - padY, h + 2);

    let img: ImageData;
    try {
      img = ctx.getImageData(padX, padY, padW, padH);
    } catch {
      return;
    }

    const data = img.data;
    const innerX0 = x - padX;
    const innerY0 = y - padY;

    if (method === 'blur') {
      const blurR = Math.max(3, Math.round(radius * 1.6));
      boxBlurRegion(data, padW, padH, innerX0, innerY0, w, h, blurR);
      boxBlurRegion(data, padW, padH, innerX0, innerY0, w, h, blurR);
    } else {
      delogoInterpolate(data, padW, padH, innerX0, innerY0, w, h);
      if (method === 'ns') {
        const passes = Math.max(1, Math.min(3, Math.round(radius / 3)));
        const blurR = Math.max(2, Math.min(10, Math.round(radius * 0.7)));
        for (let p = 0; p < passes; p++) {
          boxBlurRegion(data, padW, padH, innerX0, innerY0, w, h, blurR);
        }
      }
    }

    ctx.putImageData(img, padX, padY);
  }
}

/**
 * Inverse-distance weighted boundary interpolation mirroring FFmpeg's `delogo` filter.
 */
function delogoInterpolate(
  data: Uint8ClampedArray,
  bufW: number,
  bufH: number,
  x0: number,
  y0: number,
  w: number,
  h: number,
): void {
  const topY = Math.max(0, y0 - 1);
  const botY = Math.min(bufH - 1, y0 + h);
  const leftX = Math.max(0, x0 - 1);
  const rightX = Math.min(bufW - 1, x0 + w);

  for (let dy = 0; dy < h; dy++) {
    const py = y0 + dy;
    const distTop = dy + 1;
    const distBot = h - dy;
    const wTop = 1 / distTop;
    const wBot = 1 / distBot;

    const leftIdx = (py * bufW + leftX) * 4;
    const rightIdx = (py * bufW + rightX) * 4;
    const lr = data[leftIdx];
    const lg = data[leftIdx + 1];
    const lb = data[leftIdx + 2];
    const rr = data[rightIdx];
    const rg = data[rightIdx + 1];
    const rb = data[rightIdx + 2];

    for (let dx = 0; dx < w; dx++) {
      const px = x0 + dx;
      const distLeft = dx + 1;
      const distRight = w - dx;
      const wLeft = 1 / distLeft;
      const wRight = 1 / distRight;

      const topIdx = (topY * bufW + px) * 4;
      const botIdx = (botY * bufW + px) * 4;

      // Slight smoothing along boundary interpolation reduces sharp streaks
      const weightSum = wTop + wBot + wLeft + wRight;
      const outIdx = (py * bufW + px) * 4;

      data[outIdx] = Math.round(
        (data[topIdx] * wTop + data[botIdx] * wBot + lr * wLeft + rr * wRight) / weightSum,
      );
      data[outIdx + 1] = Math.round(
        (data[topIdx + 1] * wTop + data[botIdx + 1] * wBot + lg * wLeft + rg * wRight) / weightSum,
      );
      data[outIdx + 2] = Math.round(
        (data[topIdx + 2] * wTop + data[botIdx + 2] * wBot + lb * wLeft + rb * wRight) / weightSum,
      );
    }
  }
}

/**
 * Separable 2-pass box blur restricted to the target rectangle.
 */
function boxBlurRegion(
  data: Uint8ClampedArray,
  bufW: number,
  bufH: number,
  x0: number,
  y0: number,
  w: number,
  h: number,
  radius: number,
): void {
  const r = Math.max(1, Math.min(radius, Math.floor(Math.min(w, h) / 2)));
  const temp = new Uint8ClampedArray(w * h * 4);

  // Horizontal pass
  for (let dy = 0; dy < h; dy++) {
    const py = y0 + dy;
    for (let dx = 0; dx < w; dx++) {
      const px = x0 + dx;
      let sr = 0;
      let sg = 0;
      let sb = 0;
      let count = 0;
      const sxStart = Math.max(0, px - r);
      const sxEnd = Math.min(bufW - 1, px + r);
      for (let sx = sxStart; sx <= sxEnd; sx++) {
        const idx = (py * bufW + sx) * 4;
        sr += data[idx];
        sg += data[idx + 1];
        sb += data[idx + 2];
        count++;
      }
      const out = (dy * w + dx) * 4;
      temp[out] = Math.round(sr / count);
      temp[out + 1] = Math.round(sg / count);
      temp[out + 2] = Math.round(sb / count);
      temp[out + 3] = 255;
    }
  }

  // Vertical pass
  for (let dy = 0; dy < h; dy++) {
    const py = y0 + dy;
    for (let dx = 0; dx < w; dx++) {
      const px = x0 + dx;
      let sr = 0;
      let sg = 0;
      let sb = 0;
      let count = 0;
      const syStart = Math.max(0, dy - r);
      const syEnd = Math.min(h - 1, dy + r);
      for (let sy = syStart; sy <= syEnd; sy++) {
        const idx = (sy * w + dx) * 4;
        sr += temp[idx];
        sg += temp[idx + 1];
        sb += temp[idx + 2];
        count++;
      }
      const out = (py * bufW + px) * 4;
      data[out] = Math.round(sr / count);
      data[out + 1] = Math.round(sg / count);
      data[out + 2] = Math.round(sb / count);
    }
  }
}

/**
 * Renders a full-resolution cleaned image Blob directly in the browser.
 */
export async function renderCleanedPhotoBlob(
  image: HTMLImageElement,
  masks: MaskRegion[],
  method: InpaintMethod,
  radius: number,
  originalMimeType: string,
): Promise<{blob: Blob; ext: string}> {
  const width = image.naturalWidth;
  const height = image.naturalHeight;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas context unavailable.');

  ctx.drawImage(image, 0, 0, width, height);
  applyMaskInpaint(ctx, image, masks, 0, method, radius, true);

  const isPng = originalMimeType === 'image/png';
  const isWebp = originalMimeType === 'image/webp';
  const targetMime = isPng ? 'image/png' : isWebp ? 'image/webp' : 'image/jpeg';
  const ext = isPng ? '.png' : isWebp ? '.webp' : '.jpg';

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Failed to encode cleaned photo.'))),
      targetMime,
      targetMime === 'image/png' ? undefined : 0.94,
    );
  });

  return {blob, ext};
}

/**
 * Generates a crisp sample studio photo with a corner watermark for instant testing.
 */
export async function createSamplePhotoFile(): Promise<File> {
  const w = 1280;
  const h = 720;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas context unavailable.');

  // Soft studio twilight gradient background
  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, '#0f172a');
  grad.addColorStop(0.55, '#1e3a5f');
  grad.addColorStop(1, '#0c4a6e');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Subtle architectural light rings
  ctx.strokeStyle = 'rgba(125, 211, 252, 0.14)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(360, 290, 210, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = 'rgba(56, 189, 248, 0.1)';
  ctx.beginPath();
  ctx.arc(820, 260, 260, 0, Math.PI * 2);
  ctx.fill();

  // Gentle grid horizon lines
  ctx.strokeStyle = 'rgba(226, 232, 240, 0.08)';
  ctx.lineWidth = 1;
  for (let x = 80; x < w; x += 80) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  for (let y = 80; y < h; y += 80) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  // Clean sample photo subject card
  ctx.fillStyle = '#f8fafc';
  ctx.font = '600 40px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('Studio Sample Photo', 96, 330);
  ctx.fillStyle = 'rgba(226, 232, 240, 0.72)';
  ctx.font = '400 20px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('Drag the box or pick Erase, Soft Erase, or Blur to clean instantly.', 96, 372);

  // Corner watermark badge to remove
  ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.fillRect(948, 608, 286, 68);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.6)';
  ctx.lineWidth = 2;
  ctx.strokeRect(948, 608, 286, 68);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
  ctx.font = '700 22px "JetBrains Mono", monospace';
  ctx.fillText('SAMPLE WATERMARK', 974, 650);

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Failed to create sample photo.'))), 'image/png');
  });

  return new File([blob], 'sample_photo.png', {type: 'image/png'});
}

