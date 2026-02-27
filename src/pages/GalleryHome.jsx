import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";

export default function GalleryHome() {
  const STRIP_MAX = 6;
  const STORY_MAX = 6;
  const [albums, setAlbums] = useState([]);
  const [featuredPhotos, setFeaturedPhotos] = useState([]);
  const [heroIndex, setHeroIndex] = useState(0);
  const [activeStoryIndex, setActiveStoryIndex] = useState(0);
  const [activeAnchor, setActiveAnchor] = useState("hero");
  const [entered, setEntered] = useState(false);
  const [scrollY, setScrollY] = useState(0);
  const [activeAlbumPhotos, setActiveAlbumPhotos] = useState([]);
  const [reduceMotion, setReduceMotion] = useState(false);
  const storyRefs = useRef([]);
  const heroSectionRef = useRef(null);
  const storySectionRef = useRef(null);
  const curatedSectionRef = useRef(null);
  const [storyScrollProgress, setStoryScrollProgress] = useState(0);
  const albumPhotosReqIdRef = useRef(0);
  const albumPhotosCacheRef = useRef(new Map());
  const pointerRef = useRef({ x: 0, y: 0 });
  const pointerRafRef = useRef(null);
  const scrollRafRef = useRef(null);

  const safeImage = (url) => url || "https://dummyimage.com/1600x2200/e9e2d7/1c1c1c&text=%E5%BD%B1%E5%83%8F%E9%9B%86";
  const getAlbumHeroImage = (album) => safeImage(album?.hero_image_url || album?.first_photo_url || album?.cover_url);

  useEffect(() => {
    api("/api/albums").then((res) => setAlbums(res.albums || []));
    api("/api/featured-photos?limit=10")
      .then((res) => setFeaturedPhotos(res.photos || []))
      .catch(() => setFeaturedPhotos([]));
    const t = setTimeout(() => setEntered(true), 80);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduceMotion(Boolean(mq.matches));
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    const sections = [
      { id: "hero", el: heroSectionRef.current },
      { id: "stories", el: storySectionRef.current },
      { id: "curated", el: curatedSectionRef.current }
    ].filter((item) => item.el);

    const update = () => {
      scrollRafRef.current = null;
      const y = window.scrollY || 0;
      setScrollY((prev) => (prev === y ? prev : y));

      const storyEl = storySectionRef.current;
      if (storyEl) {
        const rect = storyEl.getBoundingClientRect();
        const vh = window.innerHeight || 1;
        const total = storyEl.offsetHeight + vh;
        const passed = vh - rect.top;
        const p = Math.max(0, Math.min(1, passed / total));
        setStoryScrollProgress((prev) => (Math.abs(prev - p) < 0.001 ? prev : p));
      }

      if (sections.length) {
        const viewportAnchor = window.innerHeight * 0.38;
        let current = sections[0].id;

        sections.forEach((section) => {
          const rect = section.el.getBoundingClientRect();
          if (rect.top <= viewportAnchor && rect.bottom > viewportAnchor) {
            current = section.id;
          }
        });

        setActiveAnchor((prev) => (prev === current ? prev : current));
      }
    };

    const onScrollOrResize = () => {
      if (scrollRafRef.current) return;
      scrollRafRef.current = requestAnimationFrame(update);
    };

    update();
    window.addEventListener("scroll", onScrollOrResize, { passive: true });
    window.addEventListener("resize", onScrollOrResize);
    return () => {
      window.removeEventListener("scroll", onScrollOrResize);
      window.removeEventListener("resize", onScrollOrResize);
      if (scrollRafRef.current) cancelAnimationFrame(scrollRafRef.current);
      scrollRafRef.current = null;
    };
  }, [albums.length]);

  const heroItems = useMemo(() => {
    if (featuredPhotos.length) {
      return featuredPhotos.map((photo) => ({
        id: `photo-${photo.id}`,
        title: photo.title,
        image: photo.cover_url || photo.image_url,
        caption: `${photo.album_name || ""} · 精选照片`,
        albumSlug: photo.album_slug
      }));
    }
    return albums.map((album) => ({
      id: `album-${album.id}`,
      title: album.name,
      image: getAlbumHeroImage(album),
      caption: `${album.photo_count} 张作品`,
      albumSlug: album.slug
    }));
  }, [featuredPhotos, albums]);
  const storyAlbums = useMemo(() => albums.slice(0, STORY_MAX), [albums]);
  const currentHeroItem = heroItems[heroIndex] || heroItems[0];
  const activeAlbum = storyAlbums[activeStoryIndex] || storyAlbums[0];
  const storyProgress = storyAlbums.length ? Math.round(((activeStoryIndex + 1) / storyAlbums.length) * 100) : 0;
  const totalPhotos = useMemo(
    () => albums.reduce((sum, album) => sum + Number(album.photo_count || 0), 0),
    [albums]
  );
  const stripPhotos = useMemo(() => {
    if (activeAlbumPhotos.length) return activeAlbumPhotos;
    if (!activeAlbum) return [];
    return [
      {
        id: "fallback",
        cover_url: getAlbumHeroImage(activeAlbum),
        image_url: getAlbumHeroImage(activeAlbum),
        title: activeAlbum.name
      }
    ];
  }, [activeAlbumPhotos, activeAlbum]);
  const heroParallax = Math.min(scrollY * 0.14, 80);
  const copyParallax = Math.min(scrollY * 0.09, 48);

  function handleStageMouseMove(e) {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    pointerRef.current = { x: nx, y: ny };
    if (pointerRafRef.current) return;
    pointerRafRef.current = requestAnimationFrame(() => {
      pointerRafRef.current = null;
      const stage = heroSectionRef.current;
      if (!stage) return;
      stage.style.setProperty("--mouse-x", String(pointerRef.current.x));
      stage.style.setProperty("--mouse-y", String(pointerRef.current.y));
    });
  }

  function handleStageMouseLeave() {
    pointerRef.current = { x: 0, y: 0 };
    if (pointerRafRef.current) return;
    pointerRafRef.current = requestAnimationFrame(() => {
      pointerRafRef.current = null;
      const stage = heroSectionRef.current;
      if (!stage) return;
      stage.style.setProperty("--mouse-x", "0");
      stage.style.setProperty("--mouse-y", "0");
    });
  }

  useEffect(() => {
    if (!heroItems.length || reduceMotion) return undefined;
    const timer = setInterval(() => {
      setHeroIndex((prev) => (prev + 1) % heroItems.length);
    }, 3800);
    return () => clearInterval(timer);
  }, [heroItems, reduceMotion]);

  useEffect(() => {
    if (!heroItems.length) return;
    if (heroIndex >= heroItems.length) setHeroIndex(0);
  }, [heroItems, heroIndex]);

  useEffect(() => {
    if (!storyAlbums.length) return undefined;
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            const idx = Number(entry.target.getAttribute("data-index"));
            setActiveStoryIndex(idx);
          }
        });
      },
      { rootMargin: "-40% 0px -40% 0px", threshold: 0.2 }
    );

    storyRefs.current.forEach((el) => el && observer.observe(el));
    return () => observer.disconnect();
  }, [storyAlbums]);

  useEffect(() => {
    if (!activeAlbum?.slug) {
      setActiveAlbumPhotos([]);
      return;
    }
    const cached = albumPhotosCacheRef.current.get(activeAlbum.slug);
    if (cached) {
      setActiveAlbumPhotos(cached);
      return;
    }
    const reqId = ++albumPhotosReqIdRef.current;
    api(`/api/albums/${activeAlbum.slug}`)
      .then((res) => {
        if (reqId !== albumPhotosReqIdRef.current) return;
        const photos = Array.isArray(res?.photos) ? res.photos : [];
        const deduped = [];
        const seen = new Set();
        photos.forEach((photo) => {
          const url = photo.cover_url || photo.image_url;
          if (!url || seen.has(url)) return;
          seen.add(url);
          deduped.push(photo);
        });
        const sliced = deduped.slice(0, STRIP_MAX);
        albumPhotosCacheRef.current.set(activeAlbum.slug, sliced);
        setActiveAlbumPhotos(sliced);
      })
      .catch(() => {
        if (reqId !== albumPhotosReqIdRef.current) return;
        setActiveAlbumPhotos([]);
      });
  }, [activeAlbum?.slug]);

  useEffect(() => {
    return () => {
      if (pointerRafRef.current) cancelAnimationFrame(pointerRafRef.current);
      pointerRafRef.current = null;
    };
  }, []);

  return (
    <div className={`vogue-home ${entered ? "entered" : ""}`}>
      <header className="editorial-nav">
        <div className="nav-left">
          <Link className="albums-nav-button" to="/albums">
            专辑列表
          </Link>
        </div>
        <nav>
          <a
            href="#hero"
            className={activeAnchor === "hero" ? "active" : ""}
            aria-current={activeAnchor === "hero" ? "page" : undefined}
          >
            序章
          </a>
          <a
            href="#stories"
            className={activeAnchor === "stories" ? "active" : ""}
            aria-current={activeAnchor === "stories" ? "page" : undefined}
          >
            章节
          </a>
          <a
            href="#curated"
            className={activeAnchor === "curated" ? "active" : ""}
            aria-current={activeAnchor === "curated" ? "page" : undefined}
          >
            档案
          </a>
        </nav>
      </header>

      <section
        className="split-stage"
        id="hero"
        ref={heroSectionRef}
        style={{
          "--copy-shift": `${copyParallax}px`,
          "--hero-shift": `${heroParallax}px`,
          "--mouse-x": "0",
          "--mouse-y": "0"
        }}
        onMouseMove={handleStageMouseMove}
        onMouseLeave={handleStageMouseLeave}
      >
        <div className="split-copy">
          <p className="eyebrow">橘猫摄影</p>
          <h1>
            <span className="title-primary">DRACO 金</span>
            <span className="title-secondary">作品集</span>
          </h1>
          <p>
          世界存在，不是因为它客观，而是因为我仍在感知它
          </p>
          <div className="hero-dots">
            {heroItems.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                className={idx === heroIndex ? "active" : ""}
                onClick={() => setHeroIndex(idx)}
                aria-label={`轮播-${idx + 1}`}
              />
            ))}
          </div>
          <Link className="hero-action" to={currentHeroItem?.albumSlug ? `/album/${currentHeroItem.albumSlug}` : "/"}>
            进入所属专辑
          </Link>
        </div>

        <div className="split-carousel">
          <div className="carousel-track" style={{ transform: `translateX(-${heroIndex * 100}%)` }}>
            {heroItems.map((item, idx) => (
              <div key={item.id} className={`carousel-slide ${idx === heroIndex ? "active" : ""}`}>
                <img
                  src={item.image}
                  alt={item.title}
                  loading={idx === 0 ? "eager" : "lazy"}
                  decoding="async"
                  fetchPriority={idx === 0 ? "high" : "auto"}
                  style={{
                    transform: `translate3d(calc(var(--mouse-x, 0) * 14px), calc(${(-heroParallax).toFixed(3)}px + (var(--mouse-y, 0) * 10px)), 0) scale(${1.08 + heroParallax / 1800})`
                  }}
                />
                <div className="carousel-meta">
                  <h2>{item.title}</h2>
                  <p>{item.caption}</p>
                </div>
                <div className="carousel-edge-tag">Issue {String(heroIndex + 1).padStart(2, "0")}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section
        className="scroll-story"
        id="stories"
        ref={storySectionRef}
        style={{ "--story-scroll": storyScrollProgress }}
      >
        <div className="story-sticky">
          {activeAlbum ? (
            <>
              <img
                src={getAlbumHeroImage(activeAlbum)}
                alt={activeAlbum.name}
                loading="lazy"
                decoding="async"
                style={{
                  transform: `translate3d(0, ${-30 * storyScrollProgress}px, 0) scale(${1.04 + storyScrollProgress * 0.06})`
                }}
              />
              <div className="story-orb" />
              <div className="story-fx-grid" />
              <div className="sticky-meta">
                <p className="eyebrow">当前展示</p>
                <h2>{activeAlbum.name}</h2>
                <p>{activeAlbum.description || "本专辑以连贯叙事呈现影像气质。"} </p>
                <div className="story-strip">
                  <div className="story-strip-track" style={{ "--strip-duration": `${Math.max(12, stripPhotos.length * 3)}s` }}>
                    {stripPhotos.concat(stripPhotos).map((photo, i) => (
                      <img
                        key={`strip-photo-${photo.id}-${i}`}
                        src={photo.cover_url || photo.image_url}
                        alt={photo.title || activeAlbum.name}
                        loading="lazy"
                        decoding="async"
                      />
                    ))}
                  </div>
                </div>
                <Link to={`/album/${activeAlbum.slug}`}>进入专辑</Link>
              </div>
            </>
          ) : null}
        </div>

        <div className="story-list">
          <div className={`story-rail ${activeAnchor === "stories" ? "visible" : ""}`}>
            <div className="story-rail-bar" style={{ width: `${storyProgress}%` }} />
          </div>
          {storyAlbums.map((album, idx) => (
            <article
              key={album.id}
              data-index={idx}
              ref={(el) => {
                storyRefs.current[idx] = el;
              }}
              className={`story-item ${idx === activeStoryIndex ? "active" : ""}`}
            >
              <p>{String(idx + 1).padStart(2, "0")}</p>
              <h3>{album.name}</h3>
              <span>{album.photo_count} 张作品 · 章节 {String(idx + 1).padStart(2, "0")}</span>
            </article>
          ))}
          {albums.length > storyAlbums.length ? (
            <article className="story-more">
              <p className="eyebrow">更多内容</p>
              <h3>查看更多专辑</h3>
              <p>章节区已展示前 {STORY_MAX} 个专辑，完整内容请进入专辑列表页浏览。</p>
              <Link to="/albums">前往专辑列表</Link>
            </article>
          ) : null}
        </div>
      </section>

      <section className="curated-block" id="curated" ref={curatedSectionRef}>
        <article className="pic-day">
          <div className="pic-copy">
            <p className="eyebrow">今日精选</p>
            <h2>{albums[0]?.name || "精选故事"}</h2>
            <p>让光线、色彩与留白在同一帧里相遇，照片的美不靠喧哗，而靠节制。</p>
            {albums[0] ? <Link to={`/album/${albums[0].slug}`}>查看故事</Link> : null}
          </div>
          <div className="pic-media">
            <img src={getAlbumHeroImage(albums[0])} alt={albums[0]?.name || "精选"} loading="lazy" decoding="async" />
          </div>
        </article>
        <article className="archive-note" id="numbers">
          <p className="eyebrow">档案注记</p>
          <h3>影像，是光影在一瞬间的秩序。</h3>
          <p>每一帧都应被当作时间的剪影：在明暗交错的刹那，为记忆留下可被反复凝视的证词。</p>
          <div className="number-grid">
            <article>
              <h4>{totalPhotos.toLocaleString("zh-CN")}</h4>
              <p>已发布照片</p>
            </article>
            <article>
              <h4>{albums.length.toLocaleString("zh-CN")}</h4>
              <p>公开专辑</p>
            </article>
            <article>
              <h4>1</h4>
              <p>摄影师</p>
            </article>
          </div>
        </article>
      </section>
    </div>
  );
}
