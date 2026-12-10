// Browser-only image helpers (they use <canvas>).

export function loadImage(source) {
  return new Promise((resolve, reject) => {
    const own = typeof source !== "string";
    const url = own ? URL.createObjectURL(source) : source;
    const img = new Image();
    img.onload = () => {
      if (own) URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      if (own) URL.revokeObjectURL(url);
      reject(new Error("Could not read this image. Try a JPG or PNG."));
    };
    img.src = url;
  });
}

function canvasToBlob(canvas, type = "image/jpeg", quality = 0.85) {
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Could not process the image."))), type, quality)
  );
}

// Shrink big phone photos before upload: faster, and stays under hosting size limits.
export async function resizeImage(file, maxSize = 1024, quality = 0.85) {
  const img = await loadImage(file);
  const w = img.naturalWidth || maxSize;
  const h = img.naturalHeight || maxSize;
  const scale = Math.min(1, maxSize / Math.max(w, h));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(w * scale);
  canvas.height = Math.round(h * scale);
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#fff"; // transparent PNGs get a white background, not black
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvasToBlob(canvas, "image/jpeg", quality);
}

export function blobToDataURL(blob) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = reject;
    r.readAsDataURL(blob);
  });
}

export async function dataURLToFile(dataUrl, name = "photo.jpg") {
  const blob = await (await fetch(dataUrl)).blob();
  return new File([blob], name, { type: blob.type });
}

/**
 * "Studio" product image: crop to the product (box from Gemini), whiten a plain
 * background, and centre it on a white square. Works best on plain backgrounds;
 * on busy backgrounds it only crops and centres.
 * box = [ymin, xmin, ymax, xmax] in 0–1000.
 */
export async function makeStudioImage(source, box, size = 1200) {
  const img = await loadImage(source);
  const W = img.naturalWidth;
  const H = img.naturalHeight;

  const valid = Array.isArray(box) && box.length === 4 && box.every(Number.isFinite);
  let [y0, x0, y1, x1] = valid ? box.map((n) => Math.min(1000, Math.max(0, n)) / 1000) : [0, 0, 1, 1];
  if (y1 - y0 < 0.05 || x1 - x0 < 0.05) [y0, x0, y1, x1] = [0, 0, 1, 1];

  const padY = (y1 - y0) * 0.06;
  const padX = (x1 - x0) * 0.06;
  const sx = Math.max(0, (x0 - padX) * W);
  const sy = Math.max(0, (y0 - padY) * H);
  const sw = Math.min(W, (x1 + padX) * W) - sx;
  const sh = Math.min(H, (y1 + padY) * H) - sy;

  const scale = Math.min(1, 1000 / Math.max(sw, sh));
  const cw = Math.max(1, Math.round(sw * scale));
  const ch = Math.max(1, Math.round(sh * scale));
  const crop = document.createElement("canvas");
  crop.width = cw;
  crop.height = ch;
  const cx = crop.getContext("2d", { willReadFrequently: true });
  cx.fillStyle = "#fff";
  cx.fillRect(0, 0, cw, ch);
  cx.drawImage(img, sx, sy, sw, sh, 0, 0, cw, ch);

  const image = cx.getImageData(0, 0, cw, ch);
  const d = image.data;
  const eachBorder = (fn) => {
    for (let x = 0; x < cw; x++) fn(x, 0), fn(x, ch - 1);
    for (let y = 1; y < ch - 1; y++) fn(0, y), fn(cw - 1, y);
  };

  // What colour is the background, and is it plain?
  let n = 0;
  const sum = [0, 0, 0];
  const sq = [0, 0, 0];
  eachBorder((x, y) => {
    const i = (y * cw + x) * 4;
    for (let c = 0; c < 3; c++) {
      sum[c] += d[i + c];
      sq[c] += d[i + c] ** 2;
    }
    n++;
  });
  const mean = sum.map((s) => s / n);
  const spread = Math.sqrt(sq.reduce((a, s, c) => a + (s / n - mean[c] ** 2), 0) / 3);

  let cleaned = false;
  if (spread < 30) {
    // Flood-fill the background from the edges, then paint it white.
    const tol2 = 42 * 42;
    const near = (p) => {
      const i = p * 4;
      const r = d[i] - mean[0];
      const g = d[i + 1] - mean[1];
      const b = d[i + 2] - mean[2];
      return r * r + g * g + b * b < tol2;
    };
    const bg = new Uint8Array(cw * ch);
    const queue = new Int32Array(cw * ch);
    let head = 0;
    let tail = 0;
    const push = (p) => {
      if (!bg[p] && near(p)) {
        bg[p] = 1;
        queue[tail++] = p;
      }
    };
    eachBorder((x, y) => push(y * cw + x));
    while (head < tail) {
      const p = queue[head++];
      const x = p % cw;
      if (x > 0) push(p - 1);
      if (x < cw - 1) push(p + 1);
      if (p >= cw) push(p - cw);
      if (p < cw * (ch - 1)) push(p + cw);
    }
    // Soft edge: blend towards white by how much of the 3×3 neighbourhood is background.
    for (let y = 0; y < ch; y++) {
      for (let x = 0; x < cw; x++) {
        let count = 0;
        let total = 0;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const yy = y + dy;
            const xx = x + dx;
            if (yy < 0 || yy >= ch || xx < 0 || xx >= cw) continue;
            total++;
            count += bg[yy * cw + xx];
          }
        }
        if (!count) continue;
        const f = count / total;
        const i = (y * cw + x) * 4;
        for (let c = 0; c < 3; c++) d[i + c] = d[i + c] + (255 - d[i + c]) * f;
      }
    }
    cx.putImageData(image, 0, 0);
    cleaned = tail > cw * ch * 0.05;
  }

  const out = document.createElement("canvas");
  out.width = out.height = size;
  const o = out.getContext("2d");
  o.fillStyle = "#fff";
  o.fillRect(0, 0, size, size);
  const fit = Math.min((size * 0.84) / cw, (size * 0.84) / ch);
  o.imageSmoothingQuality = "high";
  o.drawImage(crop, (size - cw * fit) / 2, (size - ch * fit) / 2, cw * fit, ch * fit);
  return { url: out.toDataURL("image/jpeg", 0.92), cleaned };
}
