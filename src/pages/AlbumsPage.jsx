import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";

export default function AlbumsPage() {
  const [albums, setAlbums] = useState([]);
  const [error, setError] = useState("");

  useEffect(() => {
    api("/api/albums")
      .then((res) => setAlbums(res.albums || []))
      .catch((err) => setError(err.message || "加载失败"));
  }, []);

  const safeImage = (url) => url || "https://dummyimage.com/1400x1800/e9e2d7/1c1c1c&text=Album";

  if (error) return <div className="center">{error}</div>;

  return (
    <div className="albums-page">
      <header className="editorial-nav albums-nav-simple">
        <div className="nav-left">
          <Link className="albums-nav-button" to="/">
            返回首页
          </Link>
        </div>
      </header>

      <section className="albums-hero" id="albums-top">
        <p className="eyebrow">Editorial Selection</p>
        <h1>专辑列表</h1>
        <p>按章节浏览所有公开专辑，点击任意卡片进入对应专辑。</p>
      </section>

      <section className="albums-grid-wrap" id="albums-list">
        {albums.map((album, idx) => (
          <Link key={album.id} className="albums-card" to={`/album/${album.slug}`}>
            <img
              src={safeImage(album.hero_image_url || album.first_photo_url || album.cover_url)}
              alt={album.name}
              loading="lazy"
              decoding="async"
            />
            <div className="albums-card-overlay">
              <p>{String(idx + 1).padStart(2, "0")}</p>
              <h3>{album.name}</h3>
              <span>{album.photo_count || 0} 张作品</span>
            </div>
          </Link>
        ))}
      </section>
    </div>
  );
}
