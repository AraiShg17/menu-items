import { selectLinkedEdits } from "@/lib/ai";
import { applySelections, findCandidates } from "@/lib/manual-edit";
import { checkQuota, validText } from "@/lib/limits";
import { isUpload } from "@/lib/images";
import { NextRequest, NextResponse } from "next/server";
import {
  CreateRecipeRequest,
  CreateRecipeResponse,
  ListRecipesResponse,
  Recipe,
} from "@/lib/types";
import {
  readRecipe,
  readAllRecipes,
  createRecipe,
  deleteRecipe,
  updateRecipe,
  saveManualEdit,
} from "@/lib/storage";
import { generateThumbnailSvg } from "@/lib/thumbnail";

export const runtime = "nodejs";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const id = req.nextUrl.searchParams.get("id");
  if (id !== null) {
    const recipe = await readRecipe(id);
    return recipe ? NextResponse.json({ recipe }) : NextResponse.json({ error: "Recipe not found" }, { status: 404 });
  }
  const recipes = await readAllRecipes();
  const res: ListRecipesResponse = { recipes };
  return NextResponse.json(res, { status: 200 });
}

async function alignManualEdit(
  recipe: Recipe,
  edited: Pick<Recipe, "title" | "details">
): Promise<Pick<Recipe, "title" | "details"> & { count: number; notice?: string }> {
  try {
    const candidates = findCandidates(recipe, edited);
    if (!candidates.length) return { ...edited, count: 0 };
    const limited = await checkQuota("ai");
    if (limited) {
      return { ...edited, count: 0, notice: "本日のAI利用上限に達したため、入力内容のみ保存しました。" };
    }
    const ids = await selectLinkedEdits(edited.title, candidates);
    return applySelections(edited, candidates, ids);
  } catch {
    return { ...edited, count: 0, notice: "AIで確認できなかったため、入力内容のみ保存しました。" };
  }
}

export async function PUT(req: NextRequest) {
  const { id, title, details, imageUrl, original } = await req.json();

  const hasText = title !== undefined || details !== undefined;
  const validRecipe = validText(title, 300) && validText(details, 20000);
  if (
    !id ||
    (imageUrl && !isUpload(imageUrl)) ||
    (hasText ? !validRecipe : !imageUrl)
  ) {
    return NextResponse.json(
      { error: "タイトルと詳細を確認してください" },
      { status: 400 }
    );
  }

  const recipe = await readRecipe(id);
  if (!recipe) {
    return NextResponse.json({ error: "Recipe not found" }, { status: 404 });
  }

  const sameText = recipe.title === title && recipe.details === details;
  if (imageUrl && (!hasText || sameText)) {
    await updateRecipe(id, { thumbnailPath: imageUrl });
    return NextResponse.json({ recipe: { ...recipe, thumbnailPath: imageUrl } });
  }

  const conflict = () => NextResponse.json(
    { error: "ほかの画面でレシピが更新されました。入力内容を控えてから再読み込みしてください。" },
    { status: 409 }
  );
  if (original && (original.title !== recipe.title || original.details !== recipe.details)) {
    return conflict();
  }
  if (sameText) {
    return NextResponse.json({ recipe, corrected: 0 });
  }

  const result = await alignManualEdit(recipe, { title, details });
  const changes: { title: string; details: string; thumbnailPath?: string } = {
    title: result.title,
    details: result.details,
  };
  if (imageUrl) {
    changes.thumbnailPath = imageUrl;
  } else if (
    recipe.title !== result.title &&
    recipe.thumbnailPath.startsWith("data:image/svg+xml;base64,")
  ) {
    changes.thumbnailPath = generateThumbnailSvg(result.title, result.details).svgDataUrl;
  }
  const saved = await saveManualEdit(recipe, changes);
  if (!saved) return conflict();

  return NextResponse.json({
    recipe: saved,
    corrected: result.count,
    notice: result.notice,
  });
}

export async function DELETE(req: NextRequest) {
  const body = await req.json();
  const { id } = body;

  if (!id) {
    return NextResponse.json({ error: "id is required" }, { status: 400 });
  }

  // レシピが存在するか確認
  const recipe = await readRecipe(id);

  if (!recipe) {
    return NextResponse.json({ error: "Recipe not found" }, { status: 404 });
  }

  // Firestoreからレシピを削除
  await deleteRecipe(id);

  return NextResponse.json({ recipe }, { status: 200 });
}

export async function POST(req: NextRequest) {
  const body = (await req.json()) as CreateRecipeRequest;
  const title = body.title;
  const details = body.details;
  const imageUrl = body.imageUrl;
  const referenceImages = body.referenceImages;

  if (!validText(title, 300) || !validText(details, 20000) ||
      (imageUrl && !isUpload(imageUrl)) ||
      (referenceImages != null && (!Array.isArray(referenceImages) ||
        referenceImages.length > 10 || !referenceImages.every(isUpload)))) {
    return NextResponse.json(
      { error: "title and details are required" },
      { status: 400 }
    );
  }

  const limited = await checkQuota("create");
  if (limited) return limited;

  const now = new Date().toISOString();
  const recipeId = crypto.randomUUID();

  // アップロードされた画像がある場合はそれを使用、なければSVGサムネイルを生成
  let thumbnailPath: string;
  if (imageUrl) {
    thumbnailPath = imageUrl;
  } else {
    const { svgDataUrl } = generateThumbnailSvg(title, details);
    thumbnailPath = svgDataUrl;
  }

  const newRecipe: Recipe = {
    id: recipeId,
    title: title.trim(),
    details: details.trim(),
    thumbnailPath,
    referenceImages: referenceImages || [],
    createdAt: now,
  };

  await createRecipe(newRecipe);

  const res: CreateRecipeResponse = { recipe: newRecipe };
  return NextResponse.json(res, { status: 201 });
}
