export const REQUIREMENTS_TXT = `flask
opencv-python
numpy
`;

export const APP_PY = `import os
import subprocess
import uuid
import cv2
import numpy as np
from flask import Flask, jsonify, render_template, request, send_file

app = Flask(__name__)

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
UPLOAD_DIR = os.path.join(BASE_DIR, "uploads")
OUTPUT_DIR = os.path.join(BASE_DIR, "outputs")
os.makedirs(UPLOAD_DIR, exist_ok=True)
os.makedirs(OUTPUT_DIR, exist_ok=True)

IMAGE_EXTS = {".jpg", ".jpeg", ".png", ".webp", ".bmp"}


def has_ffmpeg():
    try:
        subprocess.run(
            ["ffmpeg", "-version"],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            check=True,
        )
        return True
    except Exception:
        return False


def clean_region(frame, mask, x1, y1, x2, y2, method, radius):
    if method == "blur":
        out = frame.copy()
        roi = out[y1:y2, x1:x2]
        if roi.size > 0:
            k = max(15, (radius * 6) | 1)  # Must be odd
            out[y1:y2, x1:x2] = cv2.GaussianBlur(roi, (k, k), 0)
        return out
    elif method == "ns":
        return cv2.inpaint(frame, mask, radius + 2, cv2.INPAINT_NS)
    else:  # "telea" -> Erase (Best)
        return cv2.inpaint(frame, mask, radius, cv2.INPAINT_TELEA)


@app.route("/")
def index():
    return render_template("index.html", ffmpeg_ready=has_ffmpeg())


@app.route("/process", methods=["POST"])
def process_media():
    if "file" not in request.files:
        return jsonify({"error": "Please upload a photo or video first."}), 400

    media_file = request.files["file"]
    if not media_file.filename:
        return jsonify({"error": "Empty filename."}), 400

    try:
        x = int(float(request.form.get("x", 0)))
        y = int(float(request.form.get("y", 0)))
        w = int(float(request.form.get("w", 0)))
        h = int(float(request.form.get("h", 0)))
        start_sec = float(request.form.get("start_sec", 0))
        end_sec = float(request.form.get("end_sec", 999999))
        method = request.form.get("method", "telea")  # "telea", "ns", or "blur"
        radius = int(float(request.form.get("radius", 6)))
    except ValueError:
        return jsonify({"error": "Invalid selection values."}), 400

    if w <= 2 or h <= 2:
        return jsonify({"error": "Please drag a box over the logo first."}), 400

    job_id = str(uuid.uuid4())[:8]
    ext = os.path.splitext(media_file.filename)[1].lower() or ".mp4"
    input_path = os.path.join(UPLOAD_DIR, f"{job_id}_in{ext}")
    media_file.save(input_path)

    # --- IMAGE MODE ---
    if ext in IMAGE_EXTS:
        img = cv2.imread(input_path)
        if img is None:
            return jsonify({"error": "Could not read image file."}), 400

        height, width = img.shape[:2]
        x1 = max(0, min(x, width - 1))
        y1 = max(0, min(y, height - 1))
        x2 = max(x1 + 1, min(x + w, width))
        y2 = max(y1 + 1, min(y + h, height))

        mask = np.zeros((height, width), dtype=np.uint8)
        mask[y1:y2, x1:x2] = 255

        cleaned = clean_region(img, mask, x1, y1, x2, y2, method, radius)
        out_ext = ".png" if ext == ".png" else ".jpg"
        out_name = f"{job_id}_clean{out_ext}"
        out_path = os.path.join(OUTPUT_DIR, out_name)
        cv2.imwrite(out_path, cleaned)

        return jsonify({"download_url": f"/download/{out_name}", "media_type": "image"})

    # --- VIDEO MODE ---
    silent_output_path = os.path.join(OUTPUT_DIR, f"{job_id}_silent.mp4")
    final_output_path = os.path.join(OUTPUT_DIR, f"{job_id}_clean.mp4")

    cap = cv2.VideoCapture(input_path)
    if not cap.isOpened():
        return jsonify({"error": "Could not open video file."}), 400

    fps = cap.get(cv2.CAP_PROP_FPS) or 30.0
    width = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
    height = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))

    x1 = max(0, min(x, width - 1))
    y1 = max(0, min(y, height - 1))
    x2 = max(x1 + 1, min(x + w, width))
    y2 = max(y1 + 1, min(y + h, height))

    mask = np.zeros((height, width), dtype=np.uint8)
    mask[y1:y2, x1:x2] = 255

    fourcc = cv2.VideoWriter_fourcc(*"mp4v")
    writer = cv2.VideoWriter(silent_output_path, fourcc, fps, (width, height))

    frame_idx = 0
    while True:
        ret, frame = cap.read()
        if not ret:
            break

        current_sec = frame_idx / fps
        if start_sec <= current_sec <= end_sec:
            frame = clean_region(frame, mask, x1, y1, x2, y2, method, radius)

        writer.write(frame)
        frame_idx += 1

    cap.release()
    writer.release()

    if has_ffmpeg():
        cmd = [
            "ffmpeg", "-y",
            "-i", silent_output_path,
            "-i", input_path,
            "-map", "0:v:0",
            "-map", "1:a:0?",
            "-c:v", "libx264",
            "-preset", "fast",
            "-crf", "20",
            "-pix_fmt", "yuv420p",
            "-c:a", "aac",
            "-shortest",
            final_output_path,
        ]
        subprocess.run(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, check=False)
        if os.path.exists(final_output_path) and os.path.getsize(final_output_path) > 0:
            os.remove(silent_output_path)
            return jsonify({"download_url": f"/download/{job_id}_clean.mp4", "media_type": "video"})

    return jsonify({"download_url": f"/download/{job_id}_silent.mp4", "media_type": "video"})


@app.route("/download/<filename>")
def download_file(filename):
    path = os.path.join(OUTPUT_DIR, os.path.basename(filename))
    if not os.path.exists(path):
        return "File not found", 404
    return send_file(path, as_attachment=True, download_name=os.path.basename(filename))


if __name__ == "__main__":
    app.run(host="127.0.0.1", port=5000, debug=True)
`;

export const RUN_COMMANDS = `python -m venv venv
.\\venv\\Scripts\\activate
pip install -r requirements.txt
python app.py`;

export const FFMPEG_INSTALL_WIN = `winget install Gyan.FFmpeg`;

export function downloadTextFile(filename: string, content: string): void {
  const blob = new Blob([content], {type: 'text/plain;charset=utf-8'});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
