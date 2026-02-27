import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api } from "../api";

export default function PhotoPage() {
  const { slug } = useParams();
  const [photo, setPhoto] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api(`/api/photos/${slug}`)
      .then((res) => setPhoto(res.photo))
      .catch((err) => setError(err.message));
  }, [slug]);

  if (error) return <div className="center">{error}</div>;
  if (!photo) return <div className="center">加载中...</div>;

  return (
    <div className="photo-editorial-page">
      <main className="photo-editorial-layout">
        <section className="photo-stage">
          <Link className="back-link photo-back" to={`/album/${photo.album_slug}`}>
            返回专辑
          </Link>
          <img src={photo.image_url} alt={photo.title} />
        </section>

        <aside className="photo-side-panel">
          <p className="eyebrow">影像档案</p>
          <h1 className="photo-display-title">{photo.title}</h1>
          <p className="photo-desc">{photo.description || "暂无描述。"}</p>
          <dl>
            <dt>拍摄地点</dt>
            <dd>{photo.location || "-"}</dd>
            <dt>拍摄日期</dt>
            <dd>{photo.shoot_date || "-"}</dd>
            <dt>拍摄设备</dt>
            <dd>{photo.camera || "-"}</dd>
            <dt>标签</dt>
            <dd>{photo.tags || "-"}</dd>
          </dl>
        </aside>
      </main>
    </div>
  );
}
