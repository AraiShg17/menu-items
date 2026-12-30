"use client";
import { useEffect, useLayoutEffect, useMemo, useState } from "react";
import BackButton from "../../components/BackButton";
import styles from "./page.module.css";

type Recipe = {
  id: string;
  title: string;
  details: string;
  thumbnailPath: string;
  referenceImages?: string[];
  createdAt: string;
};

export default function GalleryPage() {
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");

  useEffect(() => {
    const saved = window.history.state?.gallery;
    fetch("/api/recipes")
      .then((r) => r.json())
      .then((data) => {
        if (saved) setQuery(saved.query);
        setRecipes(data.recipes || []);
      })
      .catch(() => setRecipes([]))
      .finally(() => setLoading(false));
  }, []);

  useLayoutEffect(() => {
    // 読み込み中はページの高さが足りないため、カードの描画後に復元する
    const saved = window.history.state?.gallery;
    if (!loading && saved) {
      window.scrollTo({ top: saved.scrollY, behavior: "instant" });
    }
  }, [loading]);

  function savePosition() {
    window.history.replaceState(
      { ...window.history.state, gallery: { query, scrollY: window.scrollY } },
      ""
    );
  }

  const filtered = useMemo(() => {
    const q = query.toLowerCase();
    return recipes.filter(
      (r) =>
        r.title.toLowerCase().includes(q) || r.details.toLowerCase().includes(q)
    );
  }, [recipes, query]);

  return (
    <div className="container">
      <section className="section">
        <div className="sectionInner">
          <BackButton />
          <div className={styles.filters}>
            <input
              className={styles.input}
              placeholder="レシピを検索..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>

          <div className={styles.grid}>
            {loading ? (
              <div className={styles.loading}>
                <div className={styles.loadingSpinner}></div>
                <p className={styles.loadingText}>レシピを読み込み中...</p>
              </div>
            ) : filtered.length === 0 ? (
              <div className={styles.empty}>
                <div className={styles.emptyIcon}>空</div>
                <h3 className={styles.emptyTitle}>
                  {query
                    ? "検索結果が見つかりません"
                    : "まだレシピがありません"}
                </h3>
                <p className={styles.emptyDesc}>
                  {query
                    ? "別のキーワードで検索してみてください"
                    : "新しいレシピを登録してみましょう"}
                </p>
              </div>
            ) : (
              filtered.map((r) => (
                <a
                  href={`/recipe/${r.id}`}
                  className={styles.card}
                  key={r.id}
                  onClick={savePosition}
                >
                  <div className={styles.imageContainer}>
                    <img
                      className={styles.thumb}
                      src={r.thumbnailPath}
                      alt={r.title}
                      width={800}
                      height={450}
                    />
                  </div>
                  <div className={styles.meta}>
                    <h3 className={styles.name}>{r.title}</h3>
                    <div className={styles.date}>
                      {new Date(r.createdAt).toLocaleString("ja-JP")}
                    </div>
                    {r.referenceImages && r.referenceImages.length > 0 && (
                      <div className={styles.referenceCount}>
                        📷 参考画像 {r.referenceImages.length}枚
                      </div>
                    )}
                  </div>
                </a>
              ))
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
