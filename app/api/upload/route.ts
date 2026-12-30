import { NextRequest, NextResponse } from "next/server";
import { bucket, imageType } from "@/lib/images";
import { checkQuota } from "@/lib/limits";
import { randomUUID } from "node:crypto";

export const runtime = "nodejs";

// サポートする画像形式
const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];
const MAX_SIZE = 5 * 1024 * 1024; // 5MB (Cloud Storageはより大きなファイルをサポート)

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const file = formData.get("image") as File;

    if (!file || typeof file === "string") {
      return NextResponse.json(
        { error: "画像ファイルが必要です" },
        { status: 400 }
      );
    }

    // ファイル形式チェック
    if (!ALLOWED_TYPES.includes(file.type)) {
      return NextResponse.json(
        {
          error:
            "サポートされていないファイル形式です。JPEG、PNG、WebP、GIFのみ対応しています。",
        },
        { status: 400 }
      );
    }

    // ファイルサイズチェック
    if (file.size > MAX_SIZE) {
      return NextResponse.json(
        { error: "ファイルサイズが大きすぎます。5MB以下にしてください。" },
        { status: 400 }
      );
    }

    const data = Buffer.from(await file.arrayBuffer());
    if (imageType(data) !== file.type) {
      return NextResponse.json({ error: "画像形式が一致しません" }, { status: 400 });
    }
    const limited = await checkQuota("upload");
    if (limited) return limited;

    const fileName = "uploads/" + randomUUID() + "." + file.type.split("/")[1];
    await bucket.file(fileName).save(data, {
      metadata: { contentType: file.type, cacheControl: "private, max-age=86400" },
      preconditionOpts: { ifGenerationMatch: 0 },
    });

    return NextResponse.json({
      success: true,
      url: "/api/images/" + fileName,
      filename: file.name,
      size: file.size,
      type: file.type,
    });
  } catch (error) {
    console.error("[upload] Error:", error);
    return NextResponse.json(
      { error: "アップロードに失敗しました" },
      { status: 500 }
    );
  }
}
