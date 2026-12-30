import { NextResponse } from "next/server";
import { db } from "./firebase-admin";

// Shared by all anonymous users and revisions. Reset at midnight in Japan.
const dailyLimits = { ai: 60, images: 30, upload: 80, create: 60 };

export async function checkQuota(key: keyof typeof dailyLimits, amount = 1) {
  const ref = db.collection("usage").doc(key);
  const day = new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10);
  const allowed = await db.runTransaction(async (tx) => {
    const data = (await tx.get(ref)).data();
    const count = data?.day === day ? data.count : 0;
    if (count + amount > dailyLimits[key]) return false;
    tx.set(ref, { day, count: count + amount });
    return true;
  });
  if (!allowed) {
    return NextResponse.json({ error: "本日の利用上限に達しました。明日またお試しください。" }, { status: 429 });
  }
}

export function validText(value: unknown, maxLength: number): value is string {
  return typeof value === "string" && value.length <= maxLength && value.trim().length > 0;
}
