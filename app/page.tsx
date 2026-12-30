import Image from "next/image";
import styles from "./page.module.css";

const links = [
  { href: "/gallery", label: "レシピ一覧", image: "book" },
  { href: "/new", label: "レシピを登録", image: "notes" },
  { href: "/extract", label: "画像から抽出", image: "camera" },
];

function Arrow() {
  return (
    <svg
      className={styles.arrow}
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M4 12h16m-7-7 7 7-7 7" />
    </svg>
  );
}

export default function Page() {
  return (
    <main className={styles.home}>
      <div className={styles.inner}>
        <header className={styles.brand}>
          <svg
            width="40"
            height="40"
            viewBox="0 0 40 40"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.6"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M6 21h28v8q0 7-7 7H13q-7 0-7-7z" fill="currentColor" />
            <path d="M2 23h4m28 0h4M5 16q15-6 30 0ZM18 11h4" />
            <path d="M12 10c2-3-2-4 0-7m8 4c2-3-2-4 0-6m8 9c2-3-2-4 0-7" strokeWidth="2" />
            <path d="M11 26q0 5 4 5" stroke="white" />
          </svg>
          レシピブック
        </header>

        <div className={styles.intro}>
          <Image
            src="/images/home-stew.webp"
            alt=""
            width={1420}
            height={587}
            preload
            className={styles.stew}
          />
          <div className={styles.prompt}>
            <h1 className={styles.title}>
              今日は<span>何を作る</span>？
            </h1>
            <a className={styles.suggest} href="/chat">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d="M9.5 2C11 9 12 11 19 12.5 12 14 11 16 9.5 23 8 16 7 14 0 12.5 7 11 8 9 9.5 2ZM19 0c.7 3.6 1.4 4.3 5 5-3.6.7-4.3 1.4-5 5-.7-3.6-1.4-4.3-5-5 3.6-.7 4.3-1.4 5-5Z" />
              </svg>
              AIとレシピを考える
              <Arrow />
            </a>
          </div>
        </div>

        <nav className={styles.menu} aria-label="レシピの一覧と登録">
          {links.map(({ href, label, image }) => (
            <a className={styles.item} key={href} href={href}>
              <Image
                className={styles.illustration}
                src={`/images/home-${image}.webp`}
                width={144}
                height={108}
                alt=""
                loading="eager"
              />
              <span>{label}</span>
              <Arrow />
            </a>
          ))}
        </nav>
      </div>
    </main>
  );
}
