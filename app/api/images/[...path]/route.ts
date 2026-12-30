import { NextRequest, NextResponse } from "next/server";
import { bucket, validImagePath } from "@/lib/images";
import { Readable } from "node:stream";

export const dynamic = "force-dynamic";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  const name = (await params).path.join("/");
  if (!validImagePath(name)) return new NextResponse(null, { status: 404 });
  const file = bucket.file(name);
  try {
    const [metadata] = await file.getMetadata();
    const type = metadata.contentType ?? "";
    if (!/^image\/(jpeg|png|webp|gif|svg\+xml)$/.test(type)) {
      return new NextResponse(null, { status: 415 });
    }
    const stream = Readable.toWeb(file.createReadStream()) as ReadableStream;
    return new NextResponse(stream, {
      headers: {
        "Content-Type": type,
        "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox",
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, max-age=86400",
      },
    });
  } catch (error) {
    if ((error as { code?: number }).code === 404) return new NextResponse(null, { status: 404 });
    throw error;
  }
}
