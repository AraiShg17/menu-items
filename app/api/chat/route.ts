import { checkQuota, validText } from "@/lib/limits";
import { NextRequest, NextResponse } from "next/server";
import { tryGenerateRecipeDraft, tryProposeDishTitles } from "@/lib/ai";
import { generateThumbnailSvg } from "@/lib/thumbnail";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  const { prompt, action, dish } = (await req.json().catch(() => ({}))) as {
    prompt?: string;
    action?: "propose" | "draft";
    dish?: string;
  };

  const effectivePrompt = action === "draft" && dish ? dish : prompt;
  if (!validText(effectivePrompt, 2000) || (dish && !validText(dish, 2000))) {
    return NextResponse.json({ error: "2000文字以内で入力してください" }, { status: 400 });
  }
  const limited = await checkQuota("ai");
  if (limited) return limited;
  const hasKey = Boolean(process.env.OPEN_AI_API_KEY);
  if (action === "propose") {
    const dishes = await tryProposeDishTitles(effectivePrompt);

    // SVGサムネイルを生成（高速レスポンス、後でAI画像に差し替え）
    const thumbs = dishes.map((title) => {
      const { svgDataUrl } = generateThumbnailSvg(title, effectivePrompt);
      return { title, thumbnailPath: svgDataUrl };
    });

    return NextResponse.json({
      dishes: thumbs,
      source: hasKey ? "openai" : "fallback",
    });
  }
  const target = dish && dish.trim() ? `${dish} のレシピ` : effectivePrompt;

  try {
    const draft = await tryGenerateRecipeDraft(target);
    if (!draft) {
      return NextResponse.json(
        { error: "failed to generate" },
        { status: 500 }
      );
    }
    return NextResponse.json({ draft, source: hasKey ? "openai" : "fallback" });
  } catch (error) {
    console.error(`[chat] Error generating draft:`, error);
    return NextResponse.json({ error: "failed to generate" }, { status: 500 });
  }
}
