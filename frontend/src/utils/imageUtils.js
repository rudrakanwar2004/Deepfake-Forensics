
/**
 * VeriSight - Image Utilities
 *
 * Provides:
 * - Image file validation
 * - File size and image metadata formatting
 * - Safe image decoding
 * - Thumbnail generation
 * - Session-based original image registry
 * - Date and numeric formatting helpers
 */

export const ACCEPTED_TYPES = Object.freeze([
  "image/jpeg",
  "image/png",
  "image/webp",
]);

export const ACCEPTED_EXT = Object.freeze([
  "jpg",
  "jpeg",
  "png",
  "webp",
]);

export const MAX_FILE_BYTES = 15 * 1024 * 1024; // 15 MB

/* ---------- File formatting ---------- */

export function formatBytes(bytes) {
  if (
    typeof bytes !== "number" ||
    !Number.isFinite(bytes) ||
    bytes < 0
  ) {
    return "—";
  }

  if (bytes < 1024) return `${bytes} B`;

  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }

  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatMegapixels(width, height) {
  if (
    !Number.isFinite(width) ||
    !Number.isFinite(height) ||
    width <= 0 ||
    height <= 0
  ) {
    return "—";
  }

  return `${((width * height) / 1_000_000).toFixed(1)} MP`;
}

export function prettyType(mime) {
  if (typeof mime !== "string" || !mime.trim()) {
    return "—";
  }

  const normalized = mime.toLowerCase().trim();

  const types = {
    "image/jpeg": "JPEG",
    "image/jpg": "JPEG",
    "image/png": "PNG",
    "image/webp": "WEBP",
  };

  return (
    types[normalized] ||
    normalized.replace(/^image\//, "").toUpperCase()
  );
}

/* ---------- File validation ---------- */

/**
 * Returns a user-friendly error message or null when valid.
 *
 * Both MIME type and file extension are checked.
 * An empty MIME type is accepted only when the extension is supported.
 */
export function validateFile(file) {
  if (!file || typeof file !== "object") {
    return "No file received. Please choose an image and try again.";
  }

  const fileName =
    typeof file.name === "string" ? file.name.trim() : "";

  if (!fileName) {
    return "The selected file does not have a valid filename.";
  }

  const extension = fileName.includes(".")
    ? fileName.split(".").pop().toLowerCase()
    : "";

  if (!ACCEPTED_EXT.includes(extension)) {
    return `“${fileName}” is not supported. Please choose a JPG, JPEG, PNG or WEBP image.`;
  }

  const mimeType =
    typeof file.type === "string" ? file.type.toLowerCase() : "";

  if (
    mimeType &&
    !ACCEPTED_TYPES.includes(mimeType)
  ) {
    return `“${fileName}” has an unsupported image type. Please choose a JPG, JPEG, PNG or WEBP image.`;
  }

  if (
    typeof file.size !== "number" ||
    !Number.isFinite(file.size) ||
    file.size <= 0
  ) {
    return `“${fileName}” appears to be empty or invalid.`;
  }

  if (file.size > MAX_FILE_BYTES) {
    return `“${fileName}” is ${formatBytes(file.size)}. The maximum supported file size is ${formatBytes(MAX_FILE_BYTES)}. Please choose a smaller image.`;
  }

  return null;
}

/* ---------- Image loading ---------- */

/**
 * Loads an image File and resolves with:
 * { src, width, height }
 *
 * The caller is responsible for revoking the returned object URL
 * when it is no longer needed.
 */
export function readImageFile(file) {
  return new Promise((resolve, reject) => {
    if (!(file instanceof Blob)) {
      reject(new Error("Invalid image file."));
      return;
    }

    if (typeof URL === "undefined" || !URL.createObjectURL) {
      reject(new Error("Image preview is not supported in this browser."));
      return;
    }

    const src = URL.createObjectURL(file);
    const img = new Image();

    img.onload = () => {
      const width = img.naturalWidth;
      const height = img.naturalHeight;

      if (!width || !height) {
        URL.revokeObjectURL(src);
        reject(new Error("The selected image has invalid dimensions."));
        return;
      }

      resolve({
        src,
        width,
        height,
      });
    };

    img.onerror = () => {
      URL.revokeObjectURL(src);
      reject(
        new Error(
          `“${file.name || "Image"}” could not be decoded. The file may be corrupted or unsupported.`
        )
      );
    };

    img.src = src;
  });
}

/* ---------- Thumbnail generation ---------- */

/**
 * Creates a compressed JPEG data URL.
 *
 * Intended for small history previews, not forensic analysis.
 * Returns null if decoding or canvas conversion fails.
 */
export function makeThumbnail(src, size = 180) {
  return new Promise((resolve) => {
    if (
      typeof src !== "string" ||
      !src.trim() ||
      typeof document === "undefined"
    ) {
      resolve(null);
      return;
    }

    const thumbnailSize =
      Number.isFinite(size) && size > 0 ? size : 180;

    const img = new Image();

    img.onload = () => {
      try {
        const naturalWidth = img.naturalWidth;
        const naturalHeight = img.naturalHeight;

        if (!naturalWidth || !naturalHeight) {
          resolve(null);
          return;
        }

        const scale = Math.min(
          1,
          thumbnailSize / Math.max(naturalWidth, naturalHeight)
        );

        const width = Math.max(
          1,
          Math.round(naturalWidth * scale)
        );

        const height = Math.max(
          1,
          Math.round(naturalHeight * scale)
        );

        const canvas = document.createElement("canvas");

        canvas.width = width;
        canvas.height = height;

        const context = canvas.getContext("2d");

        if (!context) {
          resolve(null);
          return;
        }

        context.drawImage(img, 0, 0, width, height);

        resolve(canvas.toDataURL("image/jpeg", 0.7));
      } catch {
        resolve(null);
      }
    };

    img.onerror = () => resolve(null);

    img.src = src;
  });
}

/* ---------- Session image registry ---------- */

/**
 * Stores original image object URLs by analysis ID.
 *
 * These URLs are session-only and are not persisted.
 * The original image should be retained separately if required
 * for re-analysis after a page reload.
 */
const sessionImages = new Map();

export const imageRegistry = {
  set(id, src) {
    if (
      id === null ||
      id === undefined ||
      !src
    ) {
      return false;
    }

    sessionImages.set(id, src);
    return true;
  },

  get(id) {
    return sessionImages.get(id) || null;
  },

  has(id) {
    return sessionImages.has(id);
  },

  delete(id, revoke = false) {
    const src = sessionImages.get(id);

    if (!src) return false;

    sessionImages.delete(id);

    if (revoke && src.startsWith("blob:")) {
      URL.revokeObjectURL(src);
    }

    return true;
  },

  clear(revoke = false) {
    if (revoke) {
      for (const src of sessionImages.values()) {
        if (typeof src === "string" && src.startsWith("blob:")) {
          URL.revokeObjectURL(src);
        }
      }
    }

    sessionImages.clear();
  },
};

/* ---------- Date formatting ---------- */

export function formatDate(iso, withTime = true) {
  if (!iso) return "Unknown date";

  const date = new Date(iso);

  if (Number.isNaN(date.getTime())) {
    return "Unknown date";
  }

  const options = withTime
    ? {
        year: "numeric",
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      }
    : {
        year: "numeric",
        month: "short",
        day: "numeric",
      };

  return date.toLocaleString(undefined, options);
}

export function timeAgo(iso) {
  if (!iso) return "";

  const timestamp = new Date(iso).getTime();

  if (!Number.isFinite(timestamp)) {
    return "";
  }

  const difference = Date.now() - timestamp;

  // Avoid displaying negative elapsed time for future dates.
  if (difference < 0) {
    return "Upcoming";
  }

  const seconds = Math.floor(difference / 1000);

  if (seconds < 60) return "just now";

  const minutes = Math.floor(seconds / 60);

  if (minutes < 60) return `${minutes} min ago`;

  const hours = Math.floor(minutes / 60);

  if (hours < 24) return `${hours} h ago`;

  const days = Math.floor(hours / 24);

  if (days < 30) return `${days} d ago`;

  return formatDate(iso, false);
}

/* ---------- Numeric helpers ---------- */

export function clamp(value, min, max) {
  if (
    !Number.isFinite(value) ||
    !Number.isFinite(min) ||
    !Number.isFinite(max)
  ) {
    return min;
  }

  if (min > max) {
    return min;
  }

  return Math.min(max, Math.max(min, value));
}
