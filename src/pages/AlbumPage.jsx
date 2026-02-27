import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api } from "../api";

export default function AlbumPage() {
  const { slug } = useParams();
  const [album, setAlbum] = useState(null);
  const [photos, setPhotos] = useState([]);
  const [error, setError] = useState("");
  const restoreAttemptsRef = useRef(0);

  useEffect(() => {
    api(`/api/albums/${slug}`)
      .then((res) => {
        setAlbum(res.album);
        setPhotos(res.photos || []);
      })
      .catch((err) => setError(err.message));
  }, [slug]);

  useEffect(() => {
    restoreAttemptsRef.current = 0;
  }, [slug]);

  useEffect(() => {
    const key = `album-scroll:${slug}`;
    const restoreFlagKey = `album-scroll-restore:${slug}`;
    const shouldRestore = sessionStorage.getItem(restoreFlagKey) === "1";
    if (!shouldRestore) return;
    const saved = sessionStorage.getItem(key);
    if (!saved) {
      sessionStorage.removeItem(restoreFlagKey);
      return;
    }
    const y = Number(saved);
    if (Number.isNaN(y)) {
      sessionStorage.removeItem(restoreFlagKey);
      sessionStorage.removeItem(key);
      return;
    }

    // Wait for layout/render to settle, and retry if page isn't tall enough yet.
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        const maxScrollable = Math.max(
          0,
          document.documentElement.scrollHeight - window.innerHeight
        );
        const attempts = restoreAttemptsRef.current;
        if (maxScrollable + 4 < y && attempts < 10) {
          restoreAttemptsRef.current = attempts + 1;
          return;
        }

        window.scrollTo({ top: Math.min(y, maxScrollable), behavior: "auto" });
        sessionStorage.removeItem(restoreFlagKey);
        sessionStorage.removeItem(key);
        restoreAttemptsRef.current = 0;
      });
    });
  }, [slug, album?.id, photos.length]);

  if (error) return <div className="center">{error}</div>;
  if (!album) return <div className="center">加载中...</div>;
  const cover = album.cover_url || photos[0]?.cover_url || photos[0]?.image_url;

  return (
    <div className="editorial-page">
      <header className="album-hero">
        {cover ? <img src={cover} alt={album.name} /> : null}
        <div className="album-hero-overlay">
          <Link to="/" className="back-link">
            返回首页
          </Link>
          <p className="eyebrow">专辑档案</p>
          <h1>{album.name}</h1>
          <p>{album.description || "以章节化叙事编排该组影像。"} </p>
        </div>
      </header>

      <main className="album-editorial">
        <aside className="album-side" role="note" aria-label="章节信息">
          <div>
            <p className="eyebrow">章节信息</p>
            <h3>{String(photos.length).padStart(2, "0")} 张作品</h3>
          </div>
          <p>滚动浏览整组照片，点击进入单图详情页。</p>
        </aside>
        <section className="album-art-grid">
          {photos.map((photo, idx) => (
            <Link
              key={photo.id}
              to={`/photo/${photo.slug}`}
              className={`album-art-card ${photos.length >= 6 && idx % 7 === 0 ? "tall" : ""}`}
              onClick={() => {
                sessionStorage.setItem(`album-scroll:${slug}`, String(window.scrollY));
                sessionStorage.setItem(`album-scroll-restore:${slug}`, "1");
              }}
            >
              <img src={photo.cover_url || photo.image_url} alt={photo.title} />
              <div className="album-art-meta">
                <span>{String(idx + 1).padStart(2, "0")}</span>
                <h4>{photo.title}</h4>
              </div>
            </Link>
          ))}
        </section>
      </main>
    </div>
  );
}
