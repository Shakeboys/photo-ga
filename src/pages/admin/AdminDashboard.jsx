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
  const [showAlbumEditor, setShowAlbumEditor] = useState(false);
  const [showPhotoEditor, setShowPhotoEditor] = useState(false);
  const [photoCreateMode, setPhotoCreateMode] = useState("single");
  const [albumQuery, setAlbumQuery] = useState("");
  const [albumVisibilityFilter, setAlbumVisibilityFilter] = useState("all");
  const [albumVisibleCount, setAlbumVisibleCount] = useState(12);
  const [photoQuery, setPhotoQuery] = useState("");
  const [photoAlbumFilter, setPhotoAlbumFilter] = useState("all");
  const [photoFeaturedFilter, setPhotoFeaturedFilter] = useState("all");
  const [photoVisibleCount, setPhotoVisibleCount] = useState(20);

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

  const albumRows = useMemo(
    () =>
      albums.map((album) => ({
        ...album,
        linkedPhotoCount: (albumPhotoMap.get(album.id) || []).length
      })),
    [albums, albumPhotoMap]
  );

  const filteredAlbums = useMemo(() => {
    const keyword = albumQuery.trim().toLowerCase();
    return albumRows.filter((album) => {
      const matchesKeyword =
        !keyword ||
        String(album.name || "").toLowerCase().includes(keyword) ||
        String(album.slug || "").toLowerCase().includes(keyword);
      const matchesVisibility =
        albumVisibilityFilter === "all" ||
        (albumVisibilityFilter === "public" && Boolean(album.is_public)) ||
        (albumVisibilityFilter === "private" && !album.is_public);
      return matchesKeyword && matchesVisibility;
    });
  }, [albumQuery, albumRows, albumVisibilityFilter]);

  const filteredPhotos = useMemo(() => {
    const keyword = photoQuery.trim().toLowerCase();
    return photos.filter((photo) => {
      const matchesKeyword =
        !keyword ||
        String(photo.title || "").toLowerCase().includes(keyword) ||
        String(photo.slug || "").toLowerCase().includes(keyword) ||
        String(photo.tags || "").toLowerCase().includes(keyword);
      const matchesAlbum =
        photoAlbumFilter === "all" ||
        String(photo.album_id || "") === String(photoAlbumFilter);
      const matchesFeatured =
        photoFeaturedFilter === "all" ||
        (photoFeaturedFilter === "featured" && Boolean(photo.is_featured)) ||
        (photoFeaturedFilter === "normal" && !photo.is_featured);
      return matchesKeyword && matchesAlbum && matchesFeatured;
    });
  }, [photoAlbumFilter, photoFeaturedFilter, photoQuery, photos]);

  const visibleAlbums = useMemo(
    () => filteredAlbums.slice(0, albumVisibleCount),
    [albumVisibleCount, filteredAlbums]
  );
  const visiblePhotos = useMemo(
    () => filteredPhotos.slice(0, photoVisibleCount),
    [filteredPhotos, photoVisibleCount]
  );

  useEffect(() => {
    setAlbumVisibleCount(12);
  }, [albumQuery, albumVisibilityFilter]);

  useEffect(() => {
    setPhotoVisibleCount(20);
  }, [photoQuery, photoAlbumFilter, photoFeaturedFilter]);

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

  function startNewAlbum() {
    setAlbumForm(emptyAlbum);
    setShowAlbumEditor(true);
  }

  function startNewPhoto() {
    setPhotoForm(emptyPhoto);
    setPhotoCreateMode("single");
    setMetaHint("");
    setShowPhotoEditor(true);
  }

  function closeAlbumEditor() {
    setAlbumForm(emptyAlbum);
    setShowAlbumEditor(false);
  }

  function closePhotoEditor() {
    setPhotoForm(emptyPhoto);
    setPhotoCreateMode("single");
    setMetaHint("");
    setShowPhotoEditor(false);
  }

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
      closeAlbumEditor();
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
      closePhotoEditor();
      await loadData();
    } catch (err) {
      setError(err.message);
    }
  }

  async function deleteAlbum(id) {
    if (!window.confirm("删除专辑后将取消相关照片分组，确认继续吗？")) return;
    await api(`/api/admin/albums/${id}`, { method: "DELETE" });
    if (albumForm.id === id) closeAlbumEditor();
    await loadData();
  }

  async function deletePhoto(id) {
    if (!window.confirm("确认删除这张照片吗？")) return;
    await api(`/api/admin/photos/${id}`, { method: "DELETE" });
    if (photoForm.id === id) closePhotoEditor();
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
    setShowAlbumEditor(true);
    setActiveSection("albums");
  }

  function editPhoto(item) {
    setPhotoForm({
      ...item,
      album_id: item.album_id || "",
      is_featured: Boolean(item.is_featured)
    });
    setPhotoCreateMode("single");
    setShowPhotoEditor(true);
    setActiveSection("photos");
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

  async function extractPhotoMeta(file) {
    const fallbackTitle = normalizeTitleFromFileName(file?.name);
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

      const title = fallbackTitle;
      const dateRaw = data?.DateTimeOriginal || data?.CreateDate || data?.ModifyDate;
      const shootDate = dateRaw ? toDateInput(dateRaw) : "";
      const camera = [data?.Make, data?.Model, data?.LensModel].filter(Boolean).join(" ");
      const gpsLocation =
        Number.isFinite(data?.latitude) && Number.isFinite(data?.longitude)
          ? `${data.latitude.toFixed(5)}, ${data.longitude.toFixed(5)}`
          : "";
      const location = data?.City || data?.SubLocation || data?.Location || data?.state || gpsLocation || "";

      const hits = [
        (title && "标题") || "",
        (shootDate && "拍摄日期") || "",
        (camera && "设备") || "",
        (location && "地点") || ""
      ].filter(Boolean);

      return {
        title,
        shoot_date: shootDate,
        camera,
        location,
        hint: hits.length ? `已自动识别：${hits.join("、")}` : "未识别到可用元数据，已保留手动填写"
      };
    } catch (_err) {
      return {
        title: fallbackTitle,
        shoot_date: "",
        camera: "",
        location: "",
        hint: "读取元数据失败，已保留手动填写"
      };
    }
  }

  async function autofillMetaFromFile(file) {
    setMetaHint("");
    const meta = await extractPhotoMeta(file);
    setPhotoForm((prev) => ({
      ...prev,
      title: prev.title || meta.title,
      shoot_date: prev.shoot_date || meta.shoot_date,
      camera: prev.camera || meta.camera,
      location: prev.location || meta.location
    }));
    setMetaHint(meta.hint);
  }

  async function handleOriginalUpload(file, mode) {
    if (!file) return;
    await autofillMetaFromFile(file);
    if (mode === "local") return uploadFileToLocal(file, "image_url");
    return uploadFile(file, "image_url");
  }

  async function handleBatchUpload(fileList, mode) {
    const files = Array.from(fileList || []);
    if (!files.length) return;
    if (!photoForm.album_id) {
      setError("请先选择目标专辑，再执行批量添加");
      return;
    }

    setUploading(true);
    setError("");
    setMetaHint("");

    try {
      const items = [];
      for (let index = 0; index < files.length; index += 1) {
        const file = files[index];
        setMetaHint(`批量处理中 ${index + 1}/${files.length}：${file.name}`);
        const meta = await extractPhotoMeta(file);
        const imageUrl = mode === "local" ? await uploadToLocalStorage(file) : await uploadPhoto(file);
        items.push({
          title: meta.title || normalizeTitleFromFileName(file.name) || `照片 ${index + 1}`,
          image_url: imageUrl,
          cover_url: imageUrl,
          shoot_date: meta.shoot_date,
          location: meta.location,
          camera: meta.camera,
          sort_order: Number(photoForm.sort_order || 0) + index
        });
      }

      const result = await api("/api/admin/photos/batch", {
        method: "POST",
        body: JSON.stringify({
          album_id: photoForm.album_id,
          description: photoForm.description || "",
          tags: photoForm.tags || "",
          is_featured: photoForm.is_featured,
          sort_order: Number(photoForm.sort_order || 0),
          items
        })
      });

      setMetaHint(`批量添加完成，共 ${result.createdCount || items.length} 张，已加入当前专辑`);
      await loadData();
    } catch (err) {
      setError(err.message);
    } finally {
      setUploading(false);
    }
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

  function renderAlbumEditorModal() {
    if (!showAlbumEditor) return null;

    return (
      <div className="admin-modal-backdrop" onClick={closeAlbumEditor}>
        <div
          className="admin-card admin-modal-panel"
          onClick={(e) => e.stopPropagation()}
          role="dialog"
          aria-modal="true"
          aria-label={albumForm.id ? "编辑专辑" : "新建专辑"}
        >
          <div className="admin-card-head">
            <h2>{albumForm.id ? "编辑专辑" : "新建专辑"}</h2>
            <button className="ghost" type="button" onClick={closeAlbumEditor}>
              关闭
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
              rows={5}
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
        </div>
      </div>
    );
  }

  function renderPhotoEditorModal() {
    if (!showPhotoEditor) return null;

    const isCreating = !photoForm.id;
    const isBatchMode = isCreating && photoCreateMode === "batch";

    return (
      <div className="admin-modal-backdrop" onClick={closePhotoEditor}>
        <div
          className="admin-card admin-modal-panel admin-photo-modal"
          onClick={(e) => e.stopPropagation()}
          role="dialog"
          aria-modal="true"
          aria-label={photoForm.id ? "编辑照片" : "新建照片"}
        >
          <div className="admin-card-head">
            <h2>{photoForm.id ? "编辑照片" : "新建照片"}</h2>
            <button className="ghost" type="button" onClick={closePhotoEditor}>
              关闭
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
            {isCreating ? (
              <div className="photo-create-mode-switch" role="radiogroup" aria-label="新建照片模式">
                <label className={`mode-option ${photoCreateMode === "single" ? "active" : ""}`}>
                  <input
                    type="radio"
                    name="photoCreateMode"
                    value="single"
                    checked={photoCreateMode === "single"}
                    onChange={() => setPhotoCreateMode("single")}
                  />
                  <span>单张上传</span>
                </label>
                <label className={`mode-option ${photoCreateMode === "batch" ? "active" : ""}`}>
                  <input
                    type="radio"
                    name="photoCreateMode"
                    value="batch"
                    checked={photoCreateMode === "batch"}
                    onChange={() => setPhotoCreateMode("batch")}
                  />
                  <span>批量导入</span>
                </label>
              </div>
            ) : null}
            {isBatchMode ? (
              <div className="batch-upload-panel">
                <p className="batch-upload-title">批量添加到当前专辑</p>
                <p className="muted">
                  以上方已选专辑为目标，一次选择多张图片后会自动上传并批量创建照片记录。
                </p>
                <div className="upload-row">
                  <label className="upload-btn">
                    批量上传原图
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      onChange={(e) => {
                        handleBatchUpload(e.target.files, "imagex");
                        e.target.value = "";
                      }}
                    />
                  </label>
                  <label className="upload-btn">
                    批量上传到本地
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      onChange={(e) => {
                        handleBatchUpload(e.target.files, "local");
                        e.target.value = "";
                      }}
                    />
                  </label>
                  <span className="muted">{uploading ? "批量处理中..." : "支持多选图片"}</span>
                </div>
              </div>
            ) : null}
            {!isBatchMode ? (
              <>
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
              </>
            ) : null}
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
            {isBatchMode ? (
              <p className="muted">批量导入会在选择文件后直接创建照片记录，无需再点击保存。</p>
            ) : (
              <button type="submit">{photoForm.id ? "更新照片" : "保存照片"}</button>
            )}
          </form>
        </div>
      </div>
    );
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
        <section className="admin-workspace">
          <div className="admin-main-pane">
            <article className="admin-card admin-toolbar-card">
              <div className="admin-toolbar">
                <div>
                  <p className="admin-panel-kicker">专辑目录</p>
                  <h2>管理已有专辑</h2>
                  <p className="muted">先查找，再编辑。默认收起表单，避免大量数据时页面混乱。</p>
                </div>
                <div className="admin-toolbar-actions">
                  <input
                    className="admin-search"
                    placeholder="搜索专辑名称或 slug"
                    value={albumQuery}
                    onChange={(e) => setAlbumQuery(e.target.value)}
                  />
                  <select
                    className="admin-filter"
                    value={albumVisibilityFilter}
                    onChange={(e) => setAlbumVisibilityFilter(e.target.value)}
                  >
                    <option value="all">全部状态</option>
                    <option value="public">仅公开</option>
                    <option value="private">仅私密</option>
                  </select>
                  <button type="button" onClick={startNewAlbum}>
                    新建专辑
                  </button>
                </div>
              </div>
              <div className="admin-toolbar-meta">
                <span>当前结果 {filteredAlbums.length}</span>
                <span>已展示 {visibleAlbums.length}</span>
              </div>
            </article>

            <div className="admin-list-stack">
              {visibleAlbums.map((album) => (
                <article key={album.id} className="admin-entity-card">
                  <img src={getAlbumThumb(album)} alt={album.name} />
                  <div className="admin-entity-copy">
                    <p className="admin-entity-kicker">{album.slug}</p>
                    <h3>{album.name}</h3>
                    <p>{album.description || "暂无描述"}</p>
                    <div className="admin-meta-chips">
                      <span>{album.linkedPhotoCount} 张照片</span>
                      <span>{album.is_public ? "公开" : "私密"}</span>
                      <span>排序 {album.sort_order}</span>
                    </div>
                  </div>
                  <div className="admin-entity-actions">
                    <button className="ghost" type="button" onClick={() => editAlbum(album)}>
                      编辑
                    </button>
                    <button className="ghost danger" type="button" onClick={() => deleteAlbum(album.id)}>
                      删除
                    </button>
                  </div>
                </article>
              ))}

              {!filteredAlbums.length ? (
                <div className="admin-empty-state">
                  <h3>没有匹配的专辑</h3>
                  <p>调整搜索词或筛选条件，或者直接新建一个专辑。</p>
                </div>
              ) : null}

              {filteredAlbums.length > visibleAlbums.length ? (
                <button
                  className="ghost admin-load-more"
                  type="button"
                  onClick={() => setAlbumVisibleCount((prev) => prev + 12)}
                >
                  加载更多专辑
                </button>
              ) : null}
            </div>
          </div>

        </section>
      ) : (
        <section className="admin-workspace">
          <div className="admin-main-pane">
            <article className="admin-card admin-toolbar-card">
              <div className="admin-toolbar">
                <div>
                  <p className="admin-panel-kicker">照片目录</p>
                  <h2>管理已有照片</h2>
                  <p className="muted">用搜索和筛选先缩小范围，再进入编辑，避免全量列表失控。</p>
                </div>
                <div className="admin-toolbar-actions">
                  <input
                    className="admin-search"
                    placeholder="搜索标题、slug 或标签"
                    value={photoQuery}
                    onChange={(e) => setPhotoQuery(e.target.value)}
                  />
                  <select
                    className="admin-filter"
                    value={photoAlbumFilter}
                    onChange={(e) => setPhotoAlbumFilter(e.target.value)}
                  >
                    <option value="all">全部专辑</option>
                    <option value="">未分组</option>
                    {albums.map((album) => (
                      <option key={album.id} value={album.id}>
                        {album.name}
                      </option>
                    ))}
                  </select>
                  <select
                    className="admin-filter"
                    value={photoFeaturedFilter}
                    onChange={(e) => setPhotoFeaturedFilter(e.target.value)}
                  >
                    <option value="all">全部状态</option>
                    <option value="featured">仅精选</option>
                    <option value="normal">仅普通</option>
                  </select>
                  <button type="button" onClick={startNewPhoto}>
                    新建照片
                  </button>
                </div>
              </div>
              <div className="admin-toolbar-meta">
                <span>当前结果 {filteredPhotos.length}</span>
                <span>已展示 {visiblePhotos.length}</span>
              </div>
            </article>

            <div className="admin-table">
              <div className="admin-table-head admin-photo-grid">
                <span>照片</span>
                <span>所属专辑</span>
                <span>拍摄日期</span>
                <span>状态</span>
                <span>操作</span>
              </div>
              {visiblePhotos.map((photo) => (
                <div key={photo.id} className="admin-table-row admin-photo-grid">
                  <span className="photo-name">
                    <img src={getPhotoThumb(photo)} alt={photo.title} />
                    <span className="admin-photo-title">
                      <strong>{photo.title}</strong>
                      <small>{photo.slug}</small>
                    </span>
                  </span>
                  <span className="muted">{photo.album_name || "未分组"}</span>
                  <span className="muted">{photo.shoot_date || "-"}</span>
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

              {!filteredPhotos.length ? (
                <div className="admin-empty-state">
                  <h3>没有匹配的照片</h3>
                  <p>调整搜索词或筛选条件，或者直接新建一张照片。</p>
                </div>
              ) : null}
            </div>

            {filteredPhotos.length > visiblePhotos.length ? (
              <button
                className="ghost admin-load-more"
                type="button"
                onClick={() => setPhotoVisibleCount((prev) => prev + 20)}
              >
                加载更多照片
              </button>
            ) : null}
          </div>

        </section>
      )}
      {renderAlbumEditorModal()}
      {renderPhotoEditorModal()}
    </div>
  );
}
