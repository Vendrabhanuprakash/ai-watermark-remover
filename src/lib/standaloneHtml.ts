export const GITHUB_PAGES_INDEX_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Photo & Video Watermark Remover — Free & Unlimited</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; font-family: system-ui, -apple-system, sans-serif; }
    body { background: #0b0f19; color: #f1f5f9; min-height: 100vh; display: flex; flex-direction: column; }
    header { padding: 14px 24px; background: #111827; border-bottom: 1px solid #1f2937; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px; }
    header h1 { font-size: 16px; font-weight: 700; color: #38bdf8; }
    .badge { font-size: 12px; padding: 4px 10px; border-radius: 999px; background: #064e3b; color: #6ee7b7; }
    main { flex: 1; display: grid; grid-template-columns: 1fr 320px; gap: 16px; padding: 16px; max-width: 1400px; width: 100%; margin: 0 auto; }
    .stage { background: #111827; border: 1px solid #1f2937; border-radius: 12px; padding: 16px; display: flex; flex-direction: column; align-items: center; justify-content: center; min-height: 500px; }
    .canvas-wrap { position: relative; display: inline-block; max-width: 100%; border-radius: 8px; overflow: hidden; background: #000; }
    video, img.preview { display: block; max-width: 100%; max-height: 62vh; }
    canvas#overlay { position: absolute; top: 0; left: 0; width: 100%; height: 100%; cursor: crosshair; touch-action: none; }
    .controls { background: #111827; border: 1px solid #1f2937; border-radius: 12px; padding: 16px; display: flex; flex-direction: column; gap: 14px; }
    label { font-size: 13px; font-weight: 600; color: #e2e8f0; display: block; margin-bottom: 4px; }
    .sub { font-size: 11px; color: #94a3b8; margin-top: 3px; }
    input[type="file"], input[type="number"], select { width: 100%; padding: 9px 10px; border-radius: 8px; border: 1px solid #334155; background: #0f172a; color: #f8fafc; font-size: 13px; }
    .row { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
    button { padding: 11px 14px; border: none; border-radius: 8px; font-weight: 700; cursor: pointer; font-size: 14px; transition: opacity 0.2s; }
    button:disabled { opacity: 0.45; cursor: not-allowed; }
    .btn-primary { background: #0ea5e9; color: #082f49; }
    .btn-secondary { background: #1e293b; color: #e2e8f0; border: 1px solid #334155; }
    .btn-success { background: #10b981; color: #052e16; text-align: center; text-decoration: none; display: block; padding: 11px; border-radius: 8px; font-weight: 700; }
    .coords { font-size: 12px; color: #94a3b8; background: #0f172a; padding: 8px 10px; border-radius: 6px; border: 1px solid #1f2937; }
    #status { font-size: 13px; color: #38bdf8; min-height: 18px; }
    .progress-bar { width: 100%; height: 6px; background: #1e293b; border-radius: 99px; overflow: hidden; display: none; }
    .progress-fill { height: 100%; width: 0%; background: #38bdf8; transition: width 0.15s; }
    @media (max-width: 900px) { main { grid-template-columns: 1fr; } }
  </style>
</head>
<body>
  <header>
    <h1>Photo & Video Watermark Remover</h1>
    <span class="badge">100% Free • Runs in Browser • Zero Upload</span>
  </header>

  <main>
    <div class="stage">
      <div class="canvas-wrap" id="wrap" style="display:none;">
        <video id="video" controls playsinline style="display:none;"></video>
        <img id="photo" class="preview" style="display:none;" alt="Uploaded preview" />
        <canvas id="overlay"></canvas>
      </div>
      <p id="hint" style="color:#64748b; font-size:14px; text-align:center;">
        1. Choose a photo or video &nbsp;→&nbsp; 2. Drag a box over the logo &nbsp;→&nbsp; 3. Click Remove Logo
      </p>
    </div>

    <div class="controls">
      <div>
        <label>1. Choose Photo or Video</label>
        <input type="file" id="fileInput" accept="image/*,video/*" />
        <p class="sub">JPG, PNG, WebP, MP4, MOV, WebM — stays on your device</p>
      </div>

      <div class="coords" id="boxInfo">Selected Area: Drag a box over the logo</div>

      <div class="row" id="timeControls" style="display:none;">
        <div>
          <label>Start Time (sec)</label>
          <input type="number" id="startSec" value="0" min="0" step="0.1" />
        </div>
        <div>
          <label>End Time (sec)</label>
          <input type="number" id="endSec" value="60" min="0" step="0.1" />
        </div>
      </div>

      <div>
        <label>2. How to Hide the Logo</label>
        <select id="method">
          <option value="erase">Erase (Best) — Blends with background</option>
          <option value="soft">Soft Erase — Softer edges, looks natural</option>
          <option value="blur">Blur — Covers text or logo with a blur</option>
        </select>
      </div>

      <div>
        <label>3. Blend Strength</label>
        <select id="strength">
          <option value="4">Light (Small text / thin logo)</option>
          <option value="8" selected>Normal (Recommended)</option>
          <option value="14">Strong (Thick logo / watermark)</option>
        </select>
      </div>

      <button class="btn-secondary" id="clearBtn" type="button">Clear Box</button>
      <button class="btn-primary" id="processBtn" type="button" disabled>Remove Logo</button>

      <div class="progress-bar" id="progressBar"><div class="progress-fill" id="progressFill"></div></div>
      <div id="status"></div>
      <a id="downloadLink" class="btn-success" style="display:none;" href="#" download>Download Cleaned File</a>
    </div>
  </main>

  <script>
    const fileInput = document.getElementById("fileInput");
    const video = document.getElementById("video");
    const photo = document.getElementById("photo");
    const overlay = document.getElementById("overlay");
    const ctx = overlay.getContext("2d");
    const wrap = document.getElementById("wrap");
    const hint = document.getElementById("hint");
    const boxInfo = document.getElementById("boxInfo");
    const timeControls = document.getElementById("timeControls");
    const processBtn = document.getElementById("processBtn");
    const clearBtn = document.getElementById("clearBtn");
    const startSec = document.getElementById("startSec");
    const endSec = document.getElementById("endSec");
    const statusEl = document.getElementById("status");
    const downloadLink = document.getElementById("downloadLink");
    const progressBar = document.getElementById("progressBar");
    const progressFill = document.getElementById("progressFill");

    let currentFile = null;
    let isImage = false;
    let isDrawing = false;
    let startX = 0, startY = 0;
    let box = null;

    fileInput.addEventListener("change", (e) => {
      const file = e.target.files[0];
      if (!file) return;
      currentFile = file;
      isImage = file.type.startsWith("image/");
      const url = URL.createObjectURL(file);

      wrap.style.display = "inline-block";
      hint.style.display = "none";
      downloadLink.style.display = "none";
      progressBar.style.display = "none";
      statusEl.textContent = "";
      box = null;
      processBtn.disabled = true;
      boxInfo.textContent = "Selected Area: Drag a box over the logo";

      if (isImage) {
        video.pause();
        video.style.display = "none";
        timeControls.style.display = "none";
        photo.src = url;
        photo.style.display = "block";
      } else {
        photo.style.display = "none";
        video.src = url;
        video.style.display = "block";
        timeControls.style.display = "grid";
      }
    });

    photo.addEventListener("load", () => {
      overlay.width = photo.naturalWidth;
      overlay.height = photo.naturalHeight;
      ctx.clearRect(0, 0, overlay.width, overlay.height);
    });

    video.addEventListener("loadedmetadata", () => {
      overlay.width = video.videoWidth;
      overlay.height = video.videoHeight;
      startSec.value = 0;
      endSec.value = video.duration.toFixed(1);
      ctx.clearRect(0, 0, overlay.width, overlay.height);
    });

    function getPointerCoords(evt) {
      const rect = overlay.getBoundingClientRect();
      const clientX = evt.touches ? evt.touches[0].clientX : evt.clientX;
      const clientY = evt.touches ? evt.touches[0].clientY : evt.clientY;
      return {
        x: Math.max(0, Math.min(overlay.width, Math.round(((clientX - rect.left) / rect.width) * overlay.width))),
        y: Math.max(0, Math.min(overlay.height, Math.round(((clientY - rect.top) / rect.height) * overlay.height))),
      };
    }

    function drawBox(b) {
      ctx.clearRect(0, 0, overlay.width, overlay.height);
      if (!b) return;
      ctx.fillStyle = "rgba(14, 165, 233, 0.25)";
      ctx.strokeStyle = "#38bdf8";
      ctx.lineWidth = Math.max(2, overlay.width / 350);
      ctx.fillRect(b.x, b.y, b.w, b.h);
      ctx.strokeRect(b.x, b.y, b.w, b.h);
    }

    function onStart(e) {
      if (!currentFile) return;
      e.preventDefault();
      isDrawing = true;
      const p = getPointerCoords(e);
      startX = p.x; startY = p.y;
    }
    function onMove(e) {
      if (!isDrawing) return;
      e.preventDefault();
      const p = getPointerCoords(e);
      box = {
        x: Math.min(startX, p.x),
        y: Math.min(startY, p.y),
        w: Math.abs(p.x - startX),
        h: Math.abs(p.y - startY),
      };
      drawBox(box);
      boxInfo.textContent = \`Selected Box: \${box.w} × \${box.h} px\`;
    }
    function onEnd() {
      if (!isDrawing) return;
      isDrawing = false;
      processBtn.disabled = !(box && box.w > 2 && box.h > 2);
    }

    overlay.addEventListener("mousedown", onStart);
    overlay.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onEnd);
    overlay.addEventListener("touchstart", onStart, { passive: false });
    overlay.addEventListener("touchmove", onMove, { passive: false });
    window.addEventListener("touchend", onEnd);

    clearBtn.addEventListener("click", () => {
      box = null;
      ctx.clearRect(0, 0, overlay.width, overlay.height);
      boxInfo.textContent = "Selected Area: Drag a box over the logo";
      processBtn.disabled = true;
    });

    function applyRemoval(wCtx, cw, ch, b, method, strength) {
      const x = Math.max(0, b.x);
      const y = Math.max(0, b.y);
      const w = Math.min(b.w, cw - x);
      const h = Math.min(b.h, ch - y);
      if (w <= 0 || h <= 0) return;

      if (method === "blur") {
        wCtx.save();
        wCtx.beginPath();
        wCtx.rect(x, y, w, h);
        wCtx.clip();
        wCtx.filter = \`blur(\${strength * 1.5}px)\`;
        wCtx.drawImage(wCtx.canvas, 0, 0);
        wCtx.restore();
        return;
      }

      const imgData = wCtx.getImageData(0, 0, cw, ch);
      const d = imgData.data;
      const getPx = (px, py) => {
        const cx = Math.max(0, Math.min(cw - 1, px));
        const cy = Math.max(0, Math.min(ch - 1, py));
        const i = (cy * cw + cx) * 4;
        return [d[i], d[i + 1], d[i + 2]];
      };

      const pad = method === "soft" ? Math.min(strength, 6) : 0;
      for (let py = y; py < y + h; py++) {
        const v = (py - y + 1) / (h + 1);
        const left = getPx(x - 1, py);
        const right = getPx(x + w, py);
        for (let px = x; px < x + w; px++) {
          const u = (px - x + 1) / (w + 1);
          const top = getPx(px, y - 1);
          const bottom = getPx(px, y + h);

          const r = (left[0] * (1 - u) + right[0] * u + top[0] * (1 - v) + bottom[0] * v) * 0.5;
          const g = (left[1] * (1 - u) + right[1] * u + top[1] * (1 - v) + bottom[1] * v) * 0.5;
          const bl = (left[2] * (1 - u) + right[2] * u + top[2] * (1 - v) + bottom[2] * v) * 0.5;

          const idx = (py * cw + px) * 4;
          if (method === "soft" && pad > 0) {
            const distEdge = Math.min(px - x, x + w - 1 - px, py - y, y + h - 1 - py);
            const alpha = Math.min(1, (distEdge + 1) / (pad + 1));
            d[idx]     = d[idx]     * (1 - alpha) + r * alpha;
            d[idx + 1] = d[idx + 1] * (1 - alpha) + g * alpha;
            d[idx + 2] = d[idx + 2] * (1 - alpha) + bl * alpha;
          } else {
            d[idx] = r;
            d[idx + 1] = g;
            d[idx + 2] = bl;
          }
        }
      }
      wCtx.putImageData(imgData, 0, 0);
    }

    processBtn.addEventListener("click", async () => {
      if (!currentFile || !box) return;
      const method = document.getElementById("method").value;
      const strength = parseInt(document.getElementById("strength").value, 10);

      processBtn.disabled = true;
      downloadLink.style.display = "none";

      if (isImage) {
        statusEl.textContent = "Cleaning photo...";
        const work = document.createElement("canvas");
        work.width = photo.naturalWidth;
        work.height = photo.naturalHeight;
        const wCtx = work.getContext("2d");
        wCtx.drawImage(photo, 0, 0);
        applyRemoval(wCtx, work.width, work.height, box, method, strength);

        const mime = currentFile.type === "image/png" ? "image/png" : "image/jpeg";
        const ext = mime === "image/png" ? "png" : "jpg";
        const url = work.toDataURL(mime, 0.95);
        downloadLink.href = url;
        downloadLink.download = \`cleaned_\${currentFile.name.replace(/\\.[^/.]+$/, "")}.\${ext}\`;
        downloadLink.textContent = "Download Cleaned Photo";
        downloadLink.style.display = "block";
        statusEl.textContent = "Done! Your photo is ready.";
        processBtn.disabled = false;
        return;
      }

      const tStart = parseFloat(startSec.value) || 0;
      const tEnd = parseFloat(endSec.value) || video.duration;
      statusEl.textContent = "Processing video in browser... keep this tab open.";
      progressBar.style.display = "block";
      progressFill.style.width = "0%";

      const work = document.createElement("canvas");
      work.width = video.videoWidth;
      work.height = video.videoHeight;
      const wCtx = work.getContext("2d");

      const stream = work.captureStream(30);
      if (video.captureStream) {
        const vStream = video.captureStream();
        vStream.getAudioTracks().forEach((track) => stream.addTrack(track));
      }

      const chunks = [];
      const mimeType = MediaRecorder.isTypeSupported("video/webm;codecs=vp9")
        ? "video/webm;codecs=vp9"
        : "video/webm";
      const recorder = new MediaRecorder(stream, { mimeType });
      recorder.ondataavailable = (e) => { if (e.data.size > 0) chunks.push(e.data); };

      const done = new Promise((resolve) => { recorder.onstop = resolve; });

      video.currentTime = 0;
      await new Promise((r) => { video.onseeked = r; });

      recorder.start();
      video.play();

      function renderLoop() {
        if (video.paused || video.ended) {
          recorder.stop();
          return;
        }
        wCtx.drawImage(video, 0, 0, work.width, work.height);
        if (video.currentTime >= tStart && video.currentTime <= tEnd) {
          applyRemoval(wCtx, work.width, work.height, box, method, strength);
        }
        const pct = Math.min(100, (video.currentTime / video.duration) * 100);
        progressFill.style.width = pct.toFixed(1) + "%";
        requestAnimationFrame(renderLoop);
      }
      renderLoop();

      await done;
      const blob = new Blob(chunks, { type: "video/webm" });
      downloadLink.href = URL.createObjectURL(blob);
      downloadLink.download = \`cleaned_\${currentFile.name.replace(/\\.[^/.]+$/, "")}.webm\`;
      downloadLink.textContent = "Download Cleaned Video";
      downloadLink.style.display = "block";
      statusEl.textContent = "Done! Your video is ready.";
      progressFill.style.width = "100%";
      processBtn.disabled = false;
    });
  </script>
</body>
</html>
`;
