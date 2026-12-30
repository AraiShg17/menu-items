import { db } from "./firebase-admin";
import { Recipe } from "./types";
import { Timestamp, FieldValue, QueryDocumentSnapshot } from "firebase-admin/firestore";

import { imageUrl } from "./images";

const recipes = db.collection("recipes");

function toRecipe(doc: QueryDocumentSnapshot): Recipe {
  const data = doc.data();
  return {
    id: doc.id,
    title: data.title,
    details: data.details,
    thumbnailPath: imageUrl(data.thumbnailPath || ""),
    referenceImages: (data.referenceImages || []).map(imageUrl),
    createdAt: data.createdAt.toDate().toISOString(),
  };
}

export async function readAllRecipes() {
  const snapshot = await recipes.orderBy("createdAt", "desc").get();
  return snapshot.docs.map(toRecipe);
}

export async function readRecipe(id: string) {
  if (typeof id !== "string" || !/^[\w-]{1,128}$/.test(id)) return null;
  const doc = await recipes.doc(id).get();
  return doc.exists ? toRecipe(doc as QueryDocumentSnapshot) : null;
}

export async function createRecipe(recipe: Recipe) {
  const { id, createdAt, ...data } = recipe;
  await recipes.doc(id).create({
    ...data,
    createdAt: Timestamp.fromDate(new Date(createdAt)),
    updatedAt: FieldValue.serverTimestamp(),
  });
}

export async function updateRecipe(id: string, changes: Partial<Omit<Recipe, "id" | "createdAt">>) {
  await recipes.doc(id).update({ ...changes, updatedAt: FieldValue.serverTimestamp() });
}

// AIの応答待ちに別の人が編集した本文を上書きしない。画像の変更はそのまま残す。
export async function saveManualEdit(
  original: Recipe,
  changes: Pick<Recipe, "title" | "details"> & { thumbnailPath?: string }
) {
  const ref = recipes.doc(original.id);
  return db.runTransaction(async (tx) => {
    const snapshot = await tx.get(ref);
    if (!snapshot.exists) return null;
    const current = toRecipe(snapshot as QueryDocumentSnapshot);
    if (current.title !== original.title || current.details !== original.details) {
      return null;
    }
    const patch = { ...changes };
    if (current.thumbnailPath !== original.thumbnailPath) delete patch.thumbnailPath;
    tx.update(ref, { ...patch, updatedAt: FieldValue.serverTimestamp() });
    return { ...current, ...patch };
  });
}

export async function deleteRecipe(id: string) {
  await recipes.doc(id).delete();
}
