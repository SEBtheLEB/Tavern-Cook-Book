// Browser-only half of sending an icon to the game: read the image an entry points at and turn it
// into PNG bytes that fit the game's limits. The sizing and header maths live in gameChanges.ts.

import { extractGoogleDriveFileId, resolveImageSourceUrl } from "./imageFit";
import { isDriveConfigured } from "./driveSettings";
import { authenticateGoogleDrive, fetchDriveImageBlobUrl, getActiveDriveAccessToken } from "./googlePicker";
import { fitWithin, pngFitsLimits, sha256Hex, type IconLimits } from "./gameChanges";

export const ICON_UNREADABLE_MESSAGE = "Couldn't read that image. Choose the image file to send.";

export class IconReadError extends Error {
  constructor(message = ICON_UNREADABLE_MESSAGE) {
    super(message);
    this.name = "IconReadError";
  }
}

export interface PreparedIcon {
  bytes: Uint8Array;
  sha256: string;
  width: number;
  height: number;
  // False when the original PNG already fitted and was kept byte for byte.
  converted: boolean;
}

export function isDriveImageUrl(url: string) {
  return Boolean(extractGoogleDriveFileId(url || ""));
}

// A private Drive image can only be read with the person's own Drive sign-in.
export function canOfferDriveSignIn(url: string) {
  return isDriveImageUrl(url) && !getActiveDriveAccessToken() && isDriveConfigured();
}

export async function connectDriveForIcon() {
  await authenticateGoogleDrive();
}

const looksLikeImage = (blob: Blob) => {
  const type = (blob.type || "").toLowerCase();
  return !type || type.startsWith("image/") || type === "application/octet-stream";
};

async function fetchImageBlob(url: string, init?: RequestInit) {
  const response = await fetch(url, init);
  if (!response.ok) throw new IconReadError();
  const blob = await response.blob();
  if (!blob.size || !looksLikeImage(blob)) throw new IconReadError();
  return blob;
}

// Where the bytes come from, by kind of image address:
// - data: and blob: addresses are read directly;
// - Google Drive images are downloaded through the Drive API with the person's Drive sign-in;
// - anything else is tried as a cross-origin download, which only works when that site allows it.
export async function readIconSourceBlob(url: string): Promise<Blob> {
  const trimmed = (url || "").trim();
  if (!trimmed) throw new IconReadError();
  try {
    if (/^(data|blob):/i.test(trimmed)) return await fetchImageBlob(trimmed);

    const driveFileId = extractGoogleDriveFileId(trimmed);
    if (driveFileId && getActiveDriveAccessToken()) {
      // The same alt=media download the app's Drive previews use (cached per file).
      return await fetchImageBlob(await fetchDriveImageBlobUrl(driveFileId));
    }

    return await fetchImageBlob(resolveImageSourceUrl(trimmed), { mode: "cors", credentials: "omit", cache: "no-store" });
  } catch (error) {
    if (error instanceof IconReadError) throw error;
    throw new IconReadError();
  }
}

async function decodeImage(blob: Blob): Promise<{ source: CanvasImageSource; width: number; height: number; release: () => void }> {
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(blob);
      return { source: bitmap, width: bitmap.width, height: bitmap.height, release: () => bitmap.close() };
    } catch {
      // Fall through to an <img>, which decodes a few formats createImageBitmap refuses.
    }
  }
  const objectUrl = URL.createObjectURL(blob);
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () => reject(new IconReadError());
      element.src = objectUrl;
    });
    return {
      source: image,
      width: image.naturalWidth,
      height: image.naturalHeight,
      release: () => URL.revokeObjectURL(objectUrl)
    };
  } catch (error) {
    URL.revokeObjectURL(objectUrl);
    throw error;
  }
}

function drawPng(source: CanvasImageSource, width: number, height: number): Promise<Uint8Array> {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new IconReadError();
  // The canvas starts fully transparent, so the icon's transparency is kept.
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = "high";
  context.drawImage(source, 0, 0, width, height);
  return new Promise<Uint8Array>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new IconReadError());
        return;
      }
      blob.arrayBuffer().then((buffer) => resolve(new Uint8Array(buffer)), () => reject(new IconReadError()));
    }, "image/png");
  });
}

// PNG bytes that fit the game's size limits: aspect ratio and transparency kept, never upscaled.
export async function prepareIconPng(blob: Blob, limits: IconLimits): Promise<PreparedIcon> {
  const original = new Uint8Array(await blob.arrayBuffer());
  if (pngFitsLimits(original, limits)) {
    const view = new DataView(original.buffer, original.byteOffset, original.byteLength);
    return {
      bytes: original,
      sha256: await sha256Hex(original),
      width: view.getUint32(16),
      height: view.getUint32(20),
      converted: false
    };
  }

  const decoded = await decodeImage(blob);
  try {
    if (!decoded.width || !decoded.height) throw new IconReadError();
    let size = fitWithin(decoded.width, decoded.height, limits.maxWidth, limits.maxHeight);
    let bytes = await drawPng(decoded.source, size.width, size.height);
    // A very detailed image can still be too heavy at full size; step it down until it fits.
    for (let attempt = 0; bytes.length > limits.maxBytes && attempt < 6 && size.width > 16 && size.height > 16; attempt += 1) {
      size = fitWithin(size.width, size.height, Math.floor(size.width * 0.8), Math.floor(size.height * 0.8));
      bytes = await drawPng(decoded.source, size.width, size.height);
    }
    if (bytes.length > limits.maxBytes) {
      throw new IconReadError("That image is too large for the game even after shrinking. Choose a smaller image file.");
    }
    return { bytes, sha256: await sha256Hex(bytes), width: size.width, height: size.height, converted: true };
  } finally {
    decoded.release();
  }
}

export async function prepareIconFromUrl(url: string, limits: IconLimits) {
  return prepareIconPng(await readIconSourceBlob(url), limits);
}

export async function prepareIconFromFile(file: File, limits: IconLimits) {
  if (file.type && !file.type.toLowerCase().startsWith("image/")) {
    throw new IconReadError("Choose a PNG, JPG or WEBP image.");
  }
  return prepareIconPng(file, limits);
}
