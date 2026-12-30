import assert from "node:assert/strict";
import test from "node:test";
import { findCandidates, applySelections } from "../lib/manual-edit.ts";

test("料理名の変更は選んだ既出の料理名だけに反映する", () => {
  const original = {
    title: "親子丼",
    details: "  親子丼の作り方\n\n① 卵を溶く。\n② 親子丼を盛る。\n※親子丼と違う料理にも合います。\n",
  };
  const edited = { ...original, title: "ふわとろ親子丼" };
  const candidates = findCandidates(original, edited);
  assert.equal(candidates.length, 3);
  assert.deepEqual(applySelections(edited, candidates, [0, 1, 1]), {
    title: edited.title,
    details: "  ふわとろ親子丼の作り方\n\n① 卵を溶く。\n② ふわとろ親子丼を盛る。\n※親子丼と違う料理にも合います。\n",
    count: 2,
  });
});

test("隣接する材料が同じ分量でも、選択用の文脈は材料ごとに分ける", () => {
  const before = {
    title: "鶏の炒め物",
    details: "鶏肉200g\n玉ねぎ200g\n① 鶏肉200gを切る。\n② 玉ねぎ200gを炒める。",
  };
  const after = { ...before, details: before.details.replace("200g", "300g") };
  const candidates = findCandidates(before, after);
  assert.deepEqual(candidates.map(({ context }) => context), [
    "玉ねぎ【200】g", "① 鶏肉【200】gを切る。", "② 玉ねぎ【200】gを炒める。",
  ]);
  assert.ok(candidates.every(({ source }) => source === "鶏肉【300】g"));
  assert.equal(applySelections(after, candidates, [1]).details, before.details.replaceAll("鶏肉200g", "鶏肉300g"));
});

test("手で書いた新しい料理名に旧名が含まれても二重に置き換えない", () => {
  const original = { title: "カレー", details: "カレーの手順\nカレーを盛る。" };
  const edited = { title: "野菜カレー", details: "野菜カレーの手順\nカレーを盛る。" };
  const candidates = findCandidates(original, edited);
  assert.equal(candidates.length, 1);
  assert.equal(applySelections(edited, candidates, [0]).details, "野菜カレーの手順\n野菜カレーを盛る。");
});

test("材料と分量を同時に変更し、同量の別の材料は保持できる", () => {
  const original = {
    title: "炒めもの",
    details: "豚肉200g\n玉ねぎ200g\n豚肉200gを焼く。",
  };
  const edited = { ...original, details: "鶏肉300g\n玉ねぎ200g\n豚肉200gを焼く。" };
  const candidates = findCandidates(original, edited);
  const selected = candidates.flatMap((item, id) =>
    item.start >= edited.details.lastIndexOf("豚肉") ? [id] : []
  );
  assert.equal(applySelections(edited, candidates, selected).details,
    "鶏肉300g\n玉ねぎ200g\n鶏肉300gを焼く。");
});

test("数字の一部、変更済みの表現や追記には適用しない", () => {
  const original = { title: "スープ", details: "塩 1g\n水 10ml\n砂糖 1/2g" };
  const edited = { title: "スープ", details: "塩 2g\n水 10ml\n砂糖 1/2g\nこしょう 1g" };
  assert.deepEqual(findCandidates(original, edited), []);
  assert.deepEqual(findCandidates(edited, edited), []);
});

test("AIが候補外の番号や本文を返したら破棄する", () => {
  const edited = { title: "うどん", details: "そばを茹でる。" };
  const candidates = findCandidates({ ...edited, title: "そば" }, edited);
  for (const ids of [[-1], [1], ["0"], [0, 5], { details: "全体を書き換える" }]) {
    assert.throws(() => applySelections(edited, candidates, ids));
  }
  assert.deepEqual(applySelections(edited, candidates, []), { ...edited, count: 0 });
});

test("利用者がタイトルと本文で別々に直した箇所を保持する", () => {
  const before = { title: "親子丼", details: "親子丼を作る。\n親子丼を盛る。" };
  const after = { title: "鶏そぼろ丼", details: "好みの料理を作る。\n親子丼を盛る。" };
  const candidates = findCandidates(before, after);
  // 同じ旧名に異なる変更がある。本人が書いた箇所は両方とも選べない。
  assert.equal(candidates.length, 2);
  assert.ok(candidates.every((item) => item.start === after.details.lastIndexOf("親子丼")));
  assert.throws(() => applySelections(after, candidates, [0, 1]));
  assert.deepEqual(applySelections(after, candidates, [0]), {
    ...after, details: "好みの料理を作る。\n鶏そぼろ丼を盛る。", count: 1,
  });
});

test("本文だけで材料名を変えた場合はタイトル内の同じ材料も候補になる", () => {
  const before = { title: "豚肉の生姜焼き", details: "材料：豚肉200g" };
  const after = { ...before, details: "材料：鶏肉200g" };
  const candidates = findCandidates(before, after);
  assert.equal(candidates.length, 1);
  assert.deepEqual(applySelections(after, candidates, [0]), {
    ...after, title: "鶏肉の生姜焼き", count: 1,
  });
});
