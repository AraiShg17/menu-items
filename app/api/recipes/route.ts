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

export async function PUT(req: NextRequest) {
  const body = await req.json();
  const { id, title, details, imageUrl } = body;

  if (!id || !validText(title, 300) || !validText(details, 20000) || (imageUrl && !isUpload(imageUrl))) {
    return NextResponse.json(
      { error: "id, title and details are required" },
      { status: 400 }
    );
  }

  const recipe = await readRecipe(id);

    if (!recipe) {
    return NextResponse.json({ error: "Recipe not found" }, { status: 404 });
  }

  // レシピを更新
  const updatedRecipe = {
    ...recipe,
    title: title.trim(),
    details: details.trim(),
  };

  // 画像URLが提供されている場合は更新
  if (imageUrl) {
    updatedRecipe.thumbnailPath = imageUrl;
  }

  await updateRecipe(id, {
    title: updatedRecipe.title,
    details: updatedRecipe.details,
    ...(imageUrl ? { thumbnailPath: imageUrl } : {}),
  });

  return NextResponse.json({ recipe: updatedRecipe }, { status: 200 });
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
