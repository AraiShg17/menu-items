import { diffArrays } from "diff";
import type { Recipe } from "./types";

type Text = Pick<Recipe, "title" | "details">;
type Field = keyof Text;
export type Replacement = {
  field: Field;
  start: number;
  from: string;
  to: string;
  source: string;
  context: string;
};

const words = new Intl.Segmenter("ja", { granularity: "word" });

function tokens(text: string) {
  // 分数や小数をひとまとまりにし、「200g」の数値と単位は分けて扱う。
  const parts = text.split(/([0-9０-９]+(?:[./／．][0-9０-９]+)*)/u);
  return parts.flatMap((part, index) =>
    index % 2 ? [part] : Array.from(words.segment(part), (word) => word.segment)
  );
}

// 隣り合う材料の同じ数量を混同しないよう、対象の行だけを渡す。
function context(text: string, start: number, length: number) {
  const end = start + length;
  const left = Math.max(text.lastIndexOf("\n", start - 1) + 1, start - 55);
  const lineEnd = text.indexOf("\n", end);
  const right = Math.min(lineEnd === -1 ? text.length : lineEnd, end + 55);
  return text.slice(left, start) + "【" + text.slice(start, end) + "】" + text.slice(end, right);
}

// 手入力で置き換えた語句と、編集されずに残った範囲を別々に記録する。
export function findCandidates(original: Text, edited: Text): Replacement[] {
  const changes: Pick<Replacement, "from" | "to" | "source">[] = [];
  const unchanged: { field: Field; start: number; text: string }[] = [];

  if (original.title !== edited.title) {
    changes.push({ from: original.title, to: edited.title, source: "料理名" });
  } else {
    unchanged.push({ field: "title", start: 0, text: edited.title });
  }

  const diff = diffArrays(tokens(original.details), tokens(edited.details), {
    maxEditLength: 500,
  });
  if (!diff) return [];

  let offset = 0;
  let removed = "";
  for (const part of diff) {
    const text = part.value.join("");
    if (part.removed) {
      removed = text;
      continue;
    }
    if (!part.added) {
      unchanged.push({ field: "details", start: offset, text });
    } else if (removed.trim() && text.trim() && !/[\r\n]/.test(removed + text)) {
      const source = context(edited.details, offset, text.length);
      // 「豚肉200g → 鶏肉300g」のように、材料名と分量を続けて変えた場合。
      const before = removed.match(/^(\p{Letter}+)(\p{Number}+)$/u);
      const after = text.match(/^(\p{Letter}+)(\p{Number}+)$/u);
      if (before && after) {
        changes.push({ from: before[1], to: after[1], source });
        changes.push({ from: before[2], to: after[2], source });
      } else {
        changes.push({ from: removed, to: text, source });
      }
    }
    removed = "";
    offset += text.length;
  }

  const candidates: Replacement[] = [];
  for (const change of changes) {
    const { from, to } = change;
    if (
      from.length > 300 || to.length > 300 ||
      from.trim() === to.trim() ||
      !/[\p{L}\p{N}]/u.test(from) || !/[\p{L}\p{N}]/u.test(to)
    ) continue;
    for (const range of unchanged) {
      let index = range.text.indexOf(from);
      while (index !== -1) {
        const start = range.start + index;
        const target = edited[range.field];
        const end = start + from.length;
        index = range.text.indexOf(from, index + from.length);
        // 「1」を「10」の一部に適用したり、すでに新しい名称の箇所を二重に直したりしない。
        if (/\p{N}$/u.test(from) && /[\p{N}./／．]/u.test(target[end] ?? "")) continue;
        if (/^\p{N}/u.test(from) && /[\p{N}./／．]/u.test(target[start - 1] ?? "")) continue;
        const inner = to.indexOf(from);
        if (inner >= 0 && start >= inner && target.startsWith(to, start - inner)) continue;
        candidates.push({
          ...change,
          field: range.field,
          start,
          context: context(target, start, from.length),
        });
        if (candidates.length >= 40) return candidates;
      }
    }
  }
  return candidates;
}

// AIに許すのは候補番号の選択だけ。後ろから適用し、位置ずれと連鎖置換を防ぐ。
export function applySelections(edited: Text, candidates: Replacement[], ids: unknown) {
  if (!Array.isArray(ids) || !ids.every((id) => Number.isInteger(id) && candidates[id])) {
    throw new Error("Invalid consistency selection");
  }
  const result = { ...edited };
  const selected = [...new Set<number>(ids)].map((id) => candidates[id]);
  selected.sort((a, b) => b.start - a.start);
  const boundary = { title: edited.title.length, details: edited.details.length };
  for (const { field, start, from, to } of selected) {
    const end = start + from.length;
    if (end > boundary[field] || edited[field].slice(start, end) !== from) {
      throw new Error("Overlapping consistency selection");
    }
    result[field] = result[field].slice(0, start) + to + result[field].slice(end);
    boundary[field] = start;
  }
  if (result.title.length > 300 || result.details.length > 20000) {
    throw new Error("Recipe too long");
  }
  return { ...result, count: selected.length };
}
