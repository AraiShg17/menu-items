import { Storage } from "@google-cloud/storage";

const storage = new Storage();
export const bucket = storage.bucket("home-items-app-714015956955-images");

const prefix = "https://storage.googleapis.com/" + bucket.name + "/";

export function validImagePath(name: string) {
  return /^(uploads|recipes)\/(?:[\w-]+\/)?[\w.-]+\.(?:jpe?g|png|webp|gif|svg)$/i.test(name);
}

export function imageUrl(value: string) {
  return value.startsWith(prefix) ? "/api/images/" + value.slice(prefix.length) : value;
}

export function isUpload(value: unknown): value is string {
  if (typeof value !== "string" || value.length > 512) return false;
  const path = imageUrl(value);
  return path.startsWith("/api/images/uploads/") && validImagePath(path.slice(12)) && !/\.svg$/i.test(path);
}

export function imageType(data: Buffer) {
  if (data.subarray(0, 3).equals(Buffer.from([255, 216, 255]))) return "image/jpeg";
  if (data.subarray(0, 8).equals(Buffer.from("89504e470d0a1a0a", "hex"))) return "image/png";
  if (/^GIF8[79]a/.test(data.toString("ascii", 0, 6))) return "image/gif";
  if (data.toString("ascii", 0, 4) === "RIFF" && data.toString("ascii", 8, 12) === "WEBP") return "image/webp";
  return null;
}
