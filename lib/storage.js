import { v4 as uuidv4 } from "uuid";
import fs from "fs";
import path from "path";

/**
 * File storage with three interchangeable backends, picked from the environment:
 *
 *   1. Google Cloud Storage  when GCP_BUCKET_NAME and GCP credentials are set
 *   2. Vercel Blob           when BLOB_READ_WRITE_TOKEN is set
 *   3. Local disk            otherwise (development only: public/uploads, gitignored)
 *
 * In production with nothing configured, uploads fail with a clear message
 * instead of silently writing to a read-only filesystem.
 */

const LOCAL_ROOT = path.join(process.cwd(), "public", "uploads");

function hasGcsConfig() {
  return Boolean(
    process.env.GCP_BUCKET_NAME &&
      (process.env.GCP_SERVICE_ACCOUNT_KEY || process.env.GCP_KEY_FILE)
  );
}

export function storageBackend() {
  if (hasGcsConfig()) return "gcs";
  if (process.env.BLOB_READ_WRITE_TOKEN) return "blob";
  return "local";
}

let gcsClient = null;
async function getGcsBucket() {
  if (!gcsClient) {
    const { Storage } = await import("@google-cloud/storage");
    const config = { projectId: process.env.GCP_PROJECT_ID };
    if (process.env.GCP_SERVICE_ACCOUNT_KEY) {
      config.credentials = JSON.parse(process.env.GCP_SERVICE_ACCOUNT_KEY);
    } else if (process.env.GCP_KEY_FILE) {
      config.keyFilename = process.env.GCP_KEY_FILE;
    }
    gcsClient = new Storage(config);
  }
  return gcsClient.bucket(process.env.GCP_BUCKET_NAME);
}

function uniqueName(filename) {
  const ext = (filename.split(".").pop() || "bin").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 8) || "bin";
  return `${uuidv4()}.${ext}`;
}

/** Keep folder names to safe path segments (no "..", no leading slash). */
function safeFolder(folder = "") {
  return folder
    .split("/")
    .map((part) => part.replace(/[^a-zA-Z0-9_-]/g, ""))
    .filter(Boolean)
    .join("/");
}

/**
 * Store a file and return its public URL.
 * @returns {Promise<{url: string, filename: string, path: string}>}
 */
export async function uploadBuffer(fileBuffer, filename, mimetype, folder = "") {
  const name = uniqueName(filename);
  const dir = safeFolder(folder);
  const key = dir ? `${dir}/${name}` : name;
  const backend = storageBackend();

  if (backend === "gcs") {
    const bucket = await getGcsBucket();
    await bucket.file(key).save(fileBuffer, {
      metadata: { contentType: mimetype, cacheControl: "public, max-age=31536000" },
      resumable: false,
    });
    return { url: `https://storage.googleapis.com/${process.env.GCP_BUCKET_NAME}/${key}`, filename: name, path: key };
  }

  if (backend === "blob") {
    const { put } = await import("@vercel/blob");
    const blob = await put(key, fileBuffer, { access: "public", contentType: mimetype, addRandomSuffix: false });
    return { url: blob.url, filename: name, path: key };
  }

  if (process.env.NODE_ENV === "production" && !process.env.ALLOW_LOCAL_UPLOADS) {
    throw new Error("File uploads need storage. Set BLOB_READ_WRITE_TOKEN (Vercel Blob) or the GCP_* variables.");
  }
  const targetDir = path.join(LOCAL_ROOT, dir);
  fs.mkdirSync(targetDir, { recursive: true });
  fs.writeFileSync(path.join(targetDir, name), fileBuffer);
  return { url: `/uploads/${key}`, filename: name, path: key };
}

/** Delete a stored file by its public URL (or its storage path). Never throws for a missing file. */
export async function deleteStoredFile(urlOrPath) {
  if (!urlOrPath) return true;
  try {
    if (urlOrPath.startsWith("/uploads/")) {
      const localPath = path.join(LOCAL_ROOT, urlOrPath.slice("/uploads/".length));
      if (localPath.startsWith(LOCAL_ROOT) && fs.existsSync(localPath)) fs.unlinkSync(localPath);
      return true;
    }
    if (urlOrPath.includes(".blob.vercel-storage.com/")) {
      const { del } = await import("@vercel/blob");
      await del(urlOrPath);
      return true;
    }
    const gcsPath = extractPathFromUrl(urlOrPath) ?? urlOrPath;
    if (hasGcsConfig()) {
      const bucket = await getGcsBucket();
      await bucket.file(gcsPath).delete({ ignoreNotFound: true });
    }
    return true;
  } catch (error) {
    console.warn("Could not delete stored file:", error.message);
    return false;
  }
}

const IMAGE_TYPES = ["image/jpeg", "image/png", "image/jpg", "image/webp", "image/gif"];

/** Avatar upload: images only, max 5 MB. */
export async function uploadAvatar(fileBuffer, filename, mimetype, userId) {
  if (!IMAGE_TYPES.includes(mimetype)) {
    throw new Error("Invalid image type. Only JPEG, PNG, WebP, and GIF are allowed.");
  }
  if (fileBuffer.length > 5 * 1024 * 1024) throw new Error("File size exceeds 5MB limit.");
  return uploadBuffer(fileBuffer, filename, mimetype, `avatars/${userId}`);
}

/** Generic upload (receipts, attachments): max 10 MB. */
export async function uploadFile(fileBuffer, filename, mimetype, category, userId) {
  if (fileBuffer.length > 10 * 1024 * 1024) throw new Error("File size exceeds 10MB limit.");
  return uploadBuffer(fileBuffer, filename, mimetype, `${category}/${userId}`);
}

/** Storage path from a public URL, or null when the URL isn't one of ours. */
export function extractPathFromUrl(url) {
  if (!url) return null;
  if (url.startsWith("/uploads/")) return url.slice("/uploads/".length);
  const bucket = process.env.GCP_BUCKET_NAME;
  if (bucket && url.startsWith(`https://storage.googleapis.com/${bucket}/`)) {
    return url.slice(`https://storage.googleapis.com/${bucket}/`.length);
  }
  const blob = url.match(/\.blob\.vercel-storage\.com\/(.+)$/);
  return blob ? blob[1] : null;
}

// Older names kept so existing routes keep working.
export const uploadToGCS = uploadBuffer;
export const deleteFromGCS = deleteStoredFile;

const storage = {
  uploadBuffer,
  deleteStoredFile,
  uploadToGCS,
  deleteFromGCS,
  uploadAvatar,
  uploadFile,
  extractPathFromUrl,
  storageBackend,
};

export default storage;
