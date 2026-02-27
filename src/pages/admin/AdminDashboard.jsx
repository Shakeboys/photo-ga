import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api, uploadPhoto, uploadToLocalStorage } from "../../api";

const emptyAlbum = {
  id: null,
  name: "",
  slug: "",
  description: "",
  cover_url: "",
  sort_order: 0,
  is_public: true
};

const emptyPhoto = {
  id: null,
  album_id: "",
  title: "",
  slug: "",
  description: "",
  image_url: "",
  cover_url: "",
  tags: "",
  shoot_date: "",
  location: "",
  camera: "",
  sort_order: 0,
  is_featured: false
};

export default function AdminDashboard() {
  const navigate = useNavigate();
  const [albums, setAlbums] = useState([]);
  const [photos, setPhotos] = useState([]);
  const [albumForm, setAlbumForm] = useState(emptyAlbum);
  const [photoForm, setPhotoForm] = useState(emptyPhoto);
  const [error, setError] = useState("");
  const [uploading, setUploading] = useState(false);
  const [quickSavingId, setQuickSavingId] = useState(null);
  const [metaHint, setMetaHint] = useState("");
  const [activeSection, setActiveSection] = useState("albums");

  const stats = useMemo(() => {
    const publicAlbumCount = albums.filter((item) => item.is_public).length;
    const featuredPhotoCount = photos.filter((item) => item.is_featured).length;
    return {
      albumCount: albums.length,
      publicAlbumCount,
      photoCount: photos.length,
      featuredPhotoCount
    };
  }, [albums, photos]);

  const albumPhotoMap = useMemo(() => {
    const map = new Map();
    photos.forEach((photo) => {
      if (!photo.album_id) return;
      if (!map.has(photo.album_id)) map.set(photo.album_id, []);
      map.get(photo.album_id).push(photo);
    });
    return map;
  }, [photos]);

  function getPhotoThumb(photo) {
    return photo.cover_url || photo.image_url || "https://dummyimage.com/800x600/e6dfd3/6f6256&text=%E7%85%A7%E7%89%87";
  }

  function getAlbumThumb(album) {
    const photosInAlbum = albumPhotoMap.get(album.id) || [];
    const first = photosInAlbum.find((photo) => photo.cover_url || photo.image_url);
    return album.cover_url || first?.cover_url || first?.image_url || "https://dummyimage.com/800x600/efe6d8/6f6256&text=%E4%B8%93%E8%BE%91";
  }

  async function loadData() {
    const [albumRes, photoRes] = await Promise.all([api("/api/admin/albums"), api("/api/admin/photos")]);
    setAlbums(albumRes.albums || []);
    setPhotos(photoRes.photos || []);
  }

  useEffect(() => {
    loadData().catch((err) => setError(err.message));
  }, []);

  async function saveAlbum(e) {
    e.preventDefault();
    setError("");
    const body = JSON.stringify(albumForm);
    try {
      if (albumForm.id) {
        await api(`/api/admin/albums/${albumForm.id}`, { method: "PUT", body });
      } else {
        await api("/api/admin/albums", { method: "POST", body });
      }
      setAlbumForm(emptyAlbum);
      await loadData();
    } catch (err) {
      setError(err.message);
    }
  }

  async function savePhoto(e) {
    e.preventDefault();
    setError("");
    const body = JSON.stringify({ ...photoForm, album_id: photoForm.album_id || null, published: true });
    try {
      if (photoForm.id) {
        await api(`/api/admin/photos/${photoForm.id}`, { method: "PUT", body });
      } else {
        await api("/api/admin/photos", { method: "POST", body });
      }
      setPhotoForm(emptyPhoto);
      await loadData();
    } catch (err) {
      setError(err.message);
    }
  }

  async function deleteAlbum(id) {
    if (!window.confirm("删除专辑后将取消相关照片分组，确认继续吗？")) return;
    await api(`/api/admin/albums/${id}`, { method: "DELETE" });
    await loadData();
  }

  async function deletePhoto(id) {
    if (!window.confirm("确认删除这张照片吗？")) return;
    await api(`/api/admin/photos/${id}`, { method: "DELETE" });
    await loadData();
  }

  async function updatePhotoQuick(photo, patch) {
    setError("");
    setQuickSavingId(photo.id);
    try {
      const payload = {
        ...photo,
        album_id: photo.album_id || null,
        published: true,
        is_featured: Boolean(photo.is_featured),
        ...patch
      };
      await api(`/api/admin/photos/${photo.id}`, {
        method: "PUT",
        body: JSON.stringify(payload)
      });
      await loadData();
    } catch (err) {
      setError(err.message);
    } finally {
      setQuickSavingId(null);
    }
  }

  function editAlbum(item) {
    setAlbumForm({
      ...item,
      is_public: Boolean(item.is_public)
    });
    setActiveSection("albums");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function editPhoto(item) {
    setPhotoForm({
      ...item,
      album_id: item.album_id || "",
      is_featured: Boolean(item.is_featured)
    });
    setActiveSection("photos");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function uploadFile(file, field) {
    if (!file) return;
    setUploading(true);
    setError("");
    try {
      const url = await uploadPhoto(file);
      setPhotoForm((prev) => {
        const next = { ...prev, [field]: url };
        if (field === "image_url" && !prev.cover_url) next.cover_url = url;
        return next;
      });
    } catch (err) {
      setError(err.message);
    } finally {
      setUploading(false);
    }
  }

  function toDateInput(value) {
    const date = value instanceof Date ? value : new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, "0");
    const d = String(date.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  function normalizeTitleFromFileName(name) {
    return String(name || "")
      .replace(/\.[^.]+$/, "")
      .replace(/[_-]+/g, " ")
      .trim();
  }

  async function autofillMetaFromFile(file) {
    setMetaHint("");
    try {
      const exifr = await import("exifr");
      const parser = exifr.default || exifr;
      const data = await parser.parse(file, {
        tiff: true,
        ifd0: true,
        exif: true,
        gps: true,
        xmp: true,
        iptc: true
      });

      const title = normalizeTitleFromFileName(file.name);
      const dateRaw = data?.DateTimeOriginal || data?.CreateDate || data?.ModifyDate;
      const shootDate = dateRaw ? toDateInput(dateRaw) : "";
      const camera = [data?.Make, data?.Model, data?.LensModel].filter(Boolean).join(" ");
      const gpsLocation =
        Number.isFinite(data?.latitude) && Number.isFinite(data?.longitude)
          ? `${data.latitude.toFixed(5)}, ${data.longitude.toFixed(5)}`
          : "";
      const location = data?.City || data?.SubLocation || data?.Location || data?.state || gpsLocation || "";

      setPhotoForm((prev) => ({
        ...prev,
        title: prev.title || title,
        shoot_date: prev.shoot_date || shootDate,
        camera: prev.camera || camera,
        location: prev.location || location
      }));

      const hits = [
        (title && "标题") || "",
        (shootDate && "拍摄日期") || "",
        (camera && "设备") || "",
        (location && "地点") || ""
      ].filter(Boolean);
      if (hits.length) {
        setMetaHint(`已自动识别：${hits.join("、")}`);
      } else {
        setMetaHint("未识别到可用元数据，已保留手动填写");
      }
    } catch (_err) {
      setMetaHint("读取元数据失败，已保留手动填写");
    }
  }

  async function handleOriginalUpload(file, mode) {
    if (!file) return;
    await autofillMetaFromFile(file);
    if (mode === "local") return uploadFileToLocal(file, "image_url");
    return uploadFile(file, "image_url");
  }

  async function uploadFileToLocal(file, field) {
    if (!file) return;
    setUploading(true);
    setError("");
    try {
      const url = await uploadToLocalStorage(file);
      setPhotoForm((prev) => {
        const next = { ...prev, [field]: url };
        if (field === "image_url" && !prev.cover_url) next.cover_url = url;
        return next;
      });
    } catch (err) {
      setError(err.message);
    } finally {
      setUploading(false);
    }
  }

  async function logout() {
    await api("/api/auth/logout", { method: "POST" });
    navigate("/admin/login");
  }

  return (
    <div className="admin-console">
      <header className="admin-console-head">
        <div>
          <p className="admin-kicker">运营控制台</p>
          <h1>摄影作品管理后台</h1>
        </div>
        <div className="admin-head-actions">
          <button
            className="ghost"
            type="button"
            onClick={() => {
              setError("");
              loadData().catch((err) => setError(err.message));
            }}
          >
            刷新数据
          </button>
          <button className="ghost danger" type="button" onClick={logout}>
            退出登录
          </button>
        </div>
      </header>

      <section className="admin-stats">
        <article>
          <p>专辑总数</p>
          <h3>{stats.albumCount}</h3>
        </article>
        <article>
          <p>公开专辑</p>
          <h3>{stats.publicAlbumCount}</h3>
        </article>
        <article>
          <p>照片总数</p>
          <h3>{stats.photoCount}</h3>
        </article>
        <article>
          <p>精选照片</p>
          <h3>{stats.featuredPhotoCount}</h3>
        </article>
      </section>

      <section className="admin-switch">
        <button
          type="button"
          className={activeSection === "albums" ? "active" : ""}
          onClick={() => setActiveSection("albums")}
        >
          管理专辑
        </button>
        <button
          type="button"
          className={activeSection === "photos" ? "active" : ""}
          onClick={() => setActiveSection("photos")}
        >
          管理照片
        </button>
      </section>

      {error ? <p className="error admin-error">{error}</p> : null}

      {activeSection === "albums" ? (
      <section className="admin-grid">
        <article className="admin-card">
            <div className="admin-card-head">
              <h2>{albumForm.id ? "编辑专辑" : "新建专辑"}</h2>
              <button className="ghost" type="button" onClick={() => setAlbumForm(emptyAlbum)}>
                清空
              </button>
            </div>
            <form onSubmit={saveAlbum} className="admin-form">
              <input
                placeholder="专辑名称"
                value={albumForm.name}
                onChange={(e) => setAlbumForm({ ...albumForm, name: e.target.value })}
              />
              <input
                placeholder="别名（slug）"
                value={albumForm.slug}
                onChange={(e) => setAlbumForm({ ...albumForm, slug: e.target.value })}
              />
              <input
                placeholder="封面链接"
                value={albumForm.cover_url}
                onChange={(e) => setAlbumForm({ ...albumForm, cover_url: e.target.value })}
              />
              <input
                type="number"
                placeholder="排序（数字越小越靠前）"
                value={albumForm.sort_order}
                onChange={(e) => setAlbumForm({ ...albumForm, sort_order: Number(e.target.value || 0) })}
              />
              <textarea
                rows={4}
                placeholder="专辑描述"
                value={albumForm.description}
                onChange={(e) => setAlbumForm({ ...albumForm, description: e.target.value })}
              />
              <label className="check-row">
                <input
                  type="checkbox"
                  checked={albumForm.is_public}
                  onChange={(e) => setAlbumForm({ ...albumForm, is_public: e.target.checked })}
                />
                对外公开
              </label>
              <button type="submit">{albumForm.id ? "更新专辑" : "保存专辑"}</button>
            </form>
          </article>

          <article className="admin-card">
            <div className="admin-card-head">
              <h2>专辑列表</h2>
              <span>{albums.length} 条</span>
            </div>
            <div className="admin-file-grid">
              {albums.map((album) => (
                <button key={`album-preview-${album.id}`} type="button" className="admin-file-card" onClick={() => editAlbum(album)}>
                  <img src={getAlbumThumb(album)} alt={album.name} />
                  <div className="admin-file-meta">
                    <p>{album.name}</p>
                    <span>{album.is_public ? "公开" : "私密"}</span>
                  </div>
                </button>
              ))}
            </div>
            <div className="admin-table">
              <div className="admin-table-head">
                <span>专辑</span>
                <span>别名</span>
                <span>状态</span>
                <span>操作</span>
              </div>
              {albums.map((album) => (
                <div key={album.id} className="admin-table-row">
                  <span className="file-name">
                    <img src={getAlbumThumb(album)} alt={album.name} />
                    {album.name}
                  </span>
                  <span className="muted">{album.slug}</span>
                  <span>
                    <i className={`badge ${album.is_public ? "ok" : "off"}`}>
                      {album.is_public ? "公开" : "私密"}
                    </i>
                  </span>
                  <span className="row-actions">
                    <button className="ghost" type="button" onClick={() => editAlbum(album)}>
                      编辑
                    </button>
                    <button className="ghost danger" type="button" onClick={() => deleteAlbum(album.id)}>
                      删除
                    </button>
                  </span>
                </div>
              ))}
            </div>
          </article>
        </section>
      ) : (
        <section className="admin-grid">
          <article className="admin-card">
            <div className="admin-card-head">
              <h2>{photoForm.id ? "编辑照片" : "新建照片"}</h2>
              <button className="ghost" type="button" onClick={() => setPhotoForm(emptyPhoto)}>
                清空
              </button>
            </div>
            <form onSubmit={savePhoto} className="admin-form">
              <select
                value={photoForm.album_id || ""}
                onChange={(e) => setPhotoForm({ ...photoForm, album_id: e.target.value })}
              >
                <option value="">未分组</option>
                {albums.map((album) => (
                  <option key={album.id} value={album.id}>
                    {album.name}
                  </option>
                ))}
              </select>
              <input
                placeholder="照片标题"
                value={photoForm.title}
                onChange={(e) => setPhotoForm({ ...photoForm, title: e.target.value })}
              />
              <input
                placeholder="别名（slug）"
                value={photoForm.slug}
                onChange={(e) => setPhotoForm({ ...photoForm, slug: e.target.value })}
              />
              <input
                placeholder="原图链接"
                value={photoForm.image_url}
                onChange={(e) => setPhotoForm({ ...photoForm, image_url: e.target.value })}
              />
              <input
                placeholder="封面链接"
                value={photoForm.cover_url}
                onChange={(e) => setPhotoForm({ ...photoForm, cover_url: e.target.value })}
              />

              <div className="upload-row">
                <label className="upload-btn">
                  上传原图
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => handleOriginalUpload(e.target.files?.[0], "imagex")}
                  />
                </label>
                <label className="upload-btn">
                  上传到本地服务器
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => handleOriginalUpload(e.target.files?.[0], "local")}
                  />
                </label>
                <label className="upload-btn">
                  上传封面
                  <input type="file" accept="image/*" onChange={(e) => uploadFile(e.target.files?.[0], "cover_url")} />
                </label>
                <span className="muted">{uploading ? "上传中..." : "支持火山引擎直传"}</span>
              </div>
              {metaHint ? <p className="muted">{metaHint}</p> : null}

              <textarea
                rows={4}
                placeholder="照片描述"
                value={photoForm.description}
                onChange={(e) => setPhotoForm({ ...photoForm, description: e.target.value })}
              />
              <input
                placeholder="标签（逗号分隔）"
                value={photoForm.tags}
                onChange={(e) => setPhotoForm({ ...photoForm, tags: e.target.value })}
              />
              <div className="form-row-two">
                <input
                  placeholder="拍摄地点"
                  value={photoForm.location}
                  onChange={(e) => setPhotoForm({ ...photoForm, location: e.target.value })}
                />
                <input
                  placeholder="拍摄设备"
                  value={photoForm.camera}
                  onChange={(e) => setPhotoForm({ ...photoForm, camera: e.target.value })}
                />
              </div>
              <div className="form-row-two">
                <input
                  type="date"
                  value={photoForm.shoot_date}
                  onChange={(e) => setPhotoForm({ ...photoForm, shoot_date: e.target.value })}
                />
                <input
                  type="number"
                  placeholder="排序"
                  value={photoForm.sort_order}
                  onChange={(e) => setPhotoForm({ ...photoForm, sort_order: Number(e.target.value || 0) })}
                />
              </div>
              <label className="check-row">
                <input
                  type="checkbox"
                  checked={photoForm.is_featured}
                  onChange={(e) => setPhotoForm({ ...photoForm, is_featured: e.target.checked })}
                />
                精选照片
              </label>
              <button type="submit">{photoForm.id ? "更新照片" : "保存照片"}</button>
            </form>
          </article>

          <article className="admin-card">
            <div className="admin-card-head">
              <h2>照片列表</h2>
              <span>{photos.length} 条</span>
            </div>
            <div className="admin-file-grid photo-files">
              {photos.map((photo) => (
                <button key={`photo-preview-${photo.id}`} type="button" className="admin-file-card" onClick={() => editPhoto(photo)}>
                  <img src={getPhotoThumb(photo)} alt={photo.title} />
                  <div className="admin-file-meta">
                    <p>{photo.title}</p>
                    <span>{photo.album_name || "未分组"}</span>
                  </div>
                </button>
              ))}
            </div>
            <div className="admin-table">
              <div className="admin-table-head photo-cols">
                <span>照片</span>
                <span>所属专辑</span>
                <span>状态</span>
                <span>操作</span>
              </div>
              {photos.map((photo) => (
                <div key={photo.id} className="admin-table-row photo-cols">
                  <span className="photo-name">
                    <img src={getPhotoThumb(photo)} alt={photo.title} />
                    {photo.title}
                  </span>
                  <span className="muted">{photo.album_name || "未分组"}</span>
                  <span>
                    <div className="status-stack">
                      <button
                        type="button"
                        className={`badge badge-btn ${photo.is_featured ? "featured" : "off"}`}
                        disabled={quickSavingId === photo.id}
                        onClick={() =>
                          updatePhotoQuick(photo, {
                            is_featured: !Boolean(photo.is_featured)
                          })
                        }
                        title="点击切换精选状态"
                      >
                        {photo.is_featured ? "精选" : "普通"}
                      </button>
                    </div>
                  </span>
                  <span className="row-actions">
                    <button className="ghost" type="button" onClick={() => editPhoto(photo)}>
                      编辑
                    </button>
                    <button className="ghost danger" type="button" onClick={() => deletePhoto(photo.id)}>
                      删除
                    </button>
                  </span>
                </div>
              ))}
            </div>
          </article>
        </section>
      )}
    </div>
  );
}
