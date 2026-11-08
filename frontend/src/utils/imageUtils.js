// Image helpers: validation, metadata extraction, thumbnails, formatting.

export const ACCEPTED_TYPES = ["image/jpeg", "image/png", "image/webp"];
export const ACCEPTED_EXT = ["jpg", "jpeg", "png", "webp"];
export const MAX_FILE_BYTES = 15 * 1024 * 1024; // 15 MB

export function formatBytes(bytes) {
  if (!Number.isFinite(bytes)) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
}

export function formatMegapixels(w, h) {
  if (!w || !h) return "—";
  return `${((w * h) / 1e6).toFixed(1)} MP`;
}

export function prettyType(mime) {
  if (!mime) return "—";
  const map = { "image/jpeg": "JPEG", "image/jpg": "JPEG", "image/png": "PNG", "image/webp": "WEBP" };
  return map[mime] || mime.replace("image/", "").toUpperCase();
}

/** Returns an error string (user-friendly) or null when the file is acceptable. */
export function validateFile(file) {
  if (!file) return "No file received. Please try again.";
  const ext = (file.name.split(".").pop() || "").toLowerCase();
  const typeOk = ACCEPTED_TYPES.includes(file.type) || (!file.type && ACCEPTED_EXT.includes(ext));
  if (!typeOk || !ACCEPTED_EXT.includes(ext)) {
    return `“${file.name}” is not supported. Please choose a JPG, JPEG, PNG or WEBP image.`;
  }
  if (file.size === 0) return `“${file.name}” appears to be empty.`;
  if (file.size > MAX_FILE_BYTES) {
    return `“${file.name}” is ${formatBytes(file.size)} — the prototype limit is ${formatBytes(MAX_FILE_BYTES)}. Try a smaller image.`;
  }
  return null;
}

/** Loads a File and resolves with { src, width, height }. Rejects for unreadable/corrupt images. */
export function readImageFile(file) {
  return new Promise((resolve, reject) => {
    const src = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => resolve({ src, width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = () => {
      URL.revokeObjectURL(src);
      reject(new Error(`“${file.name}” could not be decoded. The file may be corrupted.`));
    };
    img.src = src;
  });
}

/** Creates a small JPEG data-URL thumbnail (used for history persistence). */
export function makeThumbnail(src, size = 180) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const scale = Math.min(1, size / Math.max(img.naturalWidth, img.naturalHeight));
        const w = Math.max(1, Math.round(img.naturalWidth * scale));
        const h = Math.max(1, Math.round(img.naturalHeight * scale));
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        canvas.getContext("2d").drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL("image/jpeg", 0.7));
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

/** Tiny in-memory registry: analysis id -> full-size object URL (not persisted across reloads). */
const sessionImages = new Map();
export const imageRegistry = {
  set: (id, src) => sessionImages.set(id, src),
  get: (id) => sessionImages.get(id) || null,
  has: (id) => sessionImages.has(id),
};

export function formatDate(iso, withTime = true) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "Unknown date";
  const opts = withTime
    ? { year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }
    : { year: "numeric", month: "short", day: "numeric" };
  return d.toLocaleString(undefined, opts);
}

export function timeAgo(iso) {
  const d = new Date(iso).getTime();
  if (Number.isNaN(d)) return "";
  const s = Math.max(1, Math.round((Date.now() - d) / 1000));
  if (s < 60) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  const days = Math.round(h / 24);
  if (days < 30) return `${days} d ago`;
  return formatDate(iso, false);
}

export function clamp(v, min, max) {
  return Math.min(max, Math.max(min, v));
}
