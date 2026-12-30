import { NextRequest, NextResponse } from "next/server";

// Short bursts are limited per process. Firestore holds the durable daily quotas.
let windowStart = Date.now();
let writes = 0;
let deletes = 0;

export function proxy(req: NextRequest) {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return NextResponse.next();
  const site = req.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") {
    return NextResponse.json({ error: "別サイトからの操作はできません。" }, { status: 403 });
  }
  const upload = req.nextUrl.pathname === "/api/upload";
  const media = req.headers.get("content-type")?.split(";")[0].toLowerCase();
  if (media !== (upload ? "multipart/form-data" : "application/json")) {
    return NextResponse.json({ error: "入力形式が不正です。" }, { status: 415 });
  }
  const maxBytes = upload ? 6 * 1024 * 1024 :
    req.nextUrl.pathname === "/api/recipes/extract-from-images" ? 17 * 1024 * 1024 : 128 * 1024;
  if (Number(req.headers.get("content-length")) > maxBytes) {
    return NextResponse.json({ error: "送信データが大きすぎます。" }, { status: 413 });
  }
  if (Date.now() - windowStart >= 60000) {
    windowStart = Date.now();
    writes = deletes = 0;
  }
  if (++writes > 60 || (req.method === "DELETE" && ++deletes > 10)) {
    return NextResponse.json({ error: "操作が集中しています。1分後にお試しください。" }, {
      status: 429, headers: { "Retry-After": "60" },
    });
  }
  return NextResponse.next();
}

export const config = { matcher: "/api/:path*" };
