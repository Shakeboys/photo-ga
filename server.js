require("dotenv").config();
const path = require("path");
const fs = require("fs");
const express = require("express");
const session = require("express-session");
const cookieParser = require("cookie-parser");
const cors = require("cors");
const bcrypt = require("bcryptjs");
const multer = require("multer");
const { randomUUID } = require("crypto");
const STS = require("qcloud-cos-sts");
const { db, initDb } = require("./db");

const app = express();
const PORT = Number(process.env.PORT || 3000);
const distPath = path.join(__dirname, "dist");
const localUploadDir = path.join(__dirname, "public", "uploads");

if (!fs.existsSync(localUploadDir)) {
  fs.mkdirSync(localUploadDir, { recursive: true });
}

const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, localUploadDir),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname || "").toLowerCase();
      const safeExt = [".jpg", ".jpeg", ".png", ".webp", ".gif", ".avif"].includes(ext) ? ext : ".jpg";
      cb(null, `${Date.now()}-${randomUUID()}${safeExt}`);
    }
  }),
  limits: { fileSize: 100 * 1024 * 1024 }
});

initDb();

app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(cookieParser());
app.use(
  cors({
    origin: ["http://localhost:5173", "http://127.0.0.1:5173"],
    credentials: true
  })
);
app.use(
  session({
    secret: process.env.SESSION_SECRET || "vogue-photo-site-secret",
    resave: false,
    saveUninitialized: false,
    cookie: { maxAge: 1000 * 60 * 60 * 24 * 7 }
  })
);

function slugify(input) {
  return String(input || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fa5]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function ensureUniquePhotoSlug(input, excludeId = null) {
  const baseSlug = slugify(input) || `photo-${Date.now()}`;
  let candidate = baseSlug;
  let suffix = 2;

  while (true) {
    const row = excludeId
      ? db.prepare("SELECT id FROM photos WHERE slug = ? AND id != ?").get(candidate, excludeId)
      : db.prepare("SELECT id FROM photos WHERE slug = ?").get(candidate);
    if (!row) return candidate;
    candidate = `${baseSlug}-${suffix}`;
    suffix += 1;
  }
}

function requireAuth(req, res, next) {
  if (!req.session.userId) return res.status(401).json({ error: "Unauthorized" });
  next();
}

function getCosConfig() {
  const secretId = process.env.TENCENT_COS_SECRET_ID || "";
  const secretKey = process.env.TENCENT_COS_SECRET_KEY || "";
  const bucket = process.env.TENCENT_COS_BUCKET || "";
  const region = process.env.TENCENT_COS_REGION || "";
  const keyPrefix = (process.env.TENCENT_COS_KEY_PREFIX || "uploads").replace(/^\/+|\/+$/g, "");
  const credentialExpireSeconds = Math.max(
    60,
    Math.min(7200, Number(process.env.TENCENT_COS_SIGN_EXPIRE_SECONDS || 300))
  );
  if (!secretId || !secretKey || !bucket || !region) return null;

  const publicBase =
    (process.env.TENCENT_COS_PUBLIC_BASE_URL || `https://${bucket}.cos.${region}.myqcloud.com`)
      .trim()
      .replace(/\/+$/, "") || `https://${bucket}.cos.${region}.myqcloud.com`;
  const appId = String(bucket).slice(String(bucket).lastIndexOf("-") + 1);
  if (!/^\d+$/.test(appId)) return null;

  return {
    secretId,
    secretKey,
    bucket,
    region,
    appId,
    publicBase,
    keyPrefix,
    credentialExpireSeconds
  };
}

function inferImageExtension(fileName, contentType) {
  const ext = path.extname(fileName || "").toLowerCase();
  if ([".jpg", ".jpeg", ".png", ".webp", ".gif", ".avif", ".heic"].includes(ext)) return ext;

  const map = {
    "image/jpeg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
    "image/gif": ".gif",
    "image/avif": ".avif",
    "image/heic": ".heic"
  };
  return map[String(contentType || "").toLowerCase()] || ".jpg";
}

function buildCosObjectKey(fileName, contentType) {
  const config = getCosConfig();
  const ext = inferImageExtension(fileName, contentType);
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  const prefix = config?.keyPrefix ? `${config.keyPrefix}/` : "";
  return `${prefix}${year}/${month}/${day}/${Date.now()}-${randomUUID()}${ext}`;
}

function getCosUploadActions() {
  return [
    "name/cos:PutObject",
    "name/cos:PostObject",
    "name/cos:InitiateMultipartUpload",
    "name/cos:ListMultipartUploads",
    "name/cos:ListParts",
    "name/cos:UploadPart",
    "name/cos:CompleteMultipartUpload"
  ];
}

async function getCosTemporaryCredentials(objectKey) {
  const config = getCosConfig();
  if (!config) return null;

  const startTime = Math.floor(Date.now() / 1000);
  const policy = {
    version: "2.0",
    statement: [
      {
        action: getCosUploadActions(),
        effect: "allow",
        principal: { qcs: ["*"] },
        resource: [`qcs::cos:${config.region}:uid/${config.appId}:${config.bucket}/${objectKey}`]
      }
    ]
  };

  return new Promise((resolve, reject) => {
    STS.getCredential(
      {
        secretId: config.secretId,
        secretKey: config.secretKey,
        durationSeconds: config.credentialExpireSeconds,
        policy
      },
      (err, data) => {
        if (err) return reject(err);
        if (!data?.credentials) return reject(new Error("腾讯云 STS 未返回临时密钥"));
        return resolve({
          ...data,
          startTime
        });
      }
    );
  });
}

function xmur3(str) {
  let h = 1779033703 ^ str.length;
  for (let i = 0; i < str.length; i += 1) {
    h = Math.imul(h ^ str.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  return function seedFactory() {
    h = Math.imul(h ^ (h >>> 16), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return (h ^= h >>> 16) >>> 0;
  };
}

function mulberry32(seed) {
  return function random() {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function getFeaturedDateKey() {
  const tz = process.env.FEATURED_POOL_TIMEZONE || "Asia/Shanghai";
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(new Date());
  const map = {};
  parts.forEach((p) => {
    if (p.type !== "literal") map[p.type] = p.value;
  });
  return `${map.year}-${map.month}-${map.day}`;
}

function deterministicShuffle(items, seedText) {
  const nextSeed = xmur3(seedText);
  const rand = mulberry32(nextSeed());
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

app.get("/api/auth/me", (req, res) => {
  res.json({ authenticated: Boolean(req.session.userId) });
});

app.post("/api/auth/login", (req, res) => {
  const { username, password } = req.body;
  const user = db.prepare("SELECT * FROM users WHERE username = ?").get(username);
  if (!user || !bcrypt.compareSync(password, user.password_hash)) {
    return res.status(401).json({ error: "用户名或密码错误" });
  }
  req.session.userId = user.id;
  res.json({ ok: true });
});

app.post("/api/auth/logout", requireAuth, (req, res) => {
  req.session.destroy(() => res.json({ ok: true }));
});

app.get("/api/albums", (req, res) => {
  const albums = db
    .prepare(
      `SELECT a.*,
      (
        SELECT COUNT(*) FROM photos p
        WHERE p.album_id = a.id AND p.published = 1
      ) AS photo_count,
      (
        SELECT COALESCE(NULLIF(p.cover_url, ''), p.image_url)
        FROM photos p
        WHERE p.album_id = a.id AND p.published = 1
        ORDER BY p.sort_order ASC, p.created_at DESC
        LIMIT 1
      ) AS first_photo_url,
      COALESCE(
        NULLIF(a.cover_url, ''),
        (
          SELECT COALESCE(NULLIF(p.cover_url, ''), p.image_url)
          FROM photos p
          WHERE p.album_id = a.id AND p.published = 1
          ORDER BY p.sort_order ASC, p.created_at DESC
          LIMIT 1
        )
      ) AS hero_image_url
      FROM albums a
      WHERE a.is_public = 1
      ORDER BY a.sort_order ASC, a.created_at DESC`
    )
    .all();
  res.json({ albums });
});

app.get("/api/albums/:slug", (req, res) => {
  const album = db
    .prepare(
      "SELECT * FROM albums WHERE slug = ? AND is_public = 1"
    )
    .get(req.params.slug);
  if (!album) return res.status(404).json({ error: "Album not found" });

  const photos = db
    .prepare(
      "SELECT * FROM photos WHERE album_id = ? AND published = 1 ORDER BY sort_order ASC, created_at DESC"
    )
    .all(album.id);
  res.json({ album, photos });
});

app.get("/api/photos/:slug", (req, res) => {
  const photo = db
    .prepare(
      `SELECT p.*, a.slug AS album_slug, a.is_public AS album_is_public
      FROM photos p LEFT JOIN albums a ON a.id = p.album_id
      WHERE p.slug = ? AND p.published = 1`
    )
    .get(req.params.slug);
  if (!photo || !photo.album_is_public) return res.status(404).json({ error: "Photo not found" });
  res.json({ photo });
});

app.get("/api/featured-photos", (req, res) => {
  const limit = Math.max(1, Math.min(24, Number(req.query.limit || 8)));
  const rows = db
    .prepare(
      `SELECT p.id, p.title, p.slug, p.image_url, p.cover_url, p.sort_order, p.created_at,
      a.id AS album_id, a.slug AS album_slug, a.name AS album_name
      FROM photos p
      INNER JOIN albums a ON a.id = p.album_id
      WHERE p.published = 1 AND p.is_featured = 1 AND a.is_public = 1`
    )
    .all();

  const dateKey = getFeaturedDateKey();
  const shuffled = deterministicShuffle(rows, `featured:${dateKey}`);
  res.json({
    dateKey,
    photos: shuffled.slice(0, limit)
  });
});

app.get("/api/admin/albums", requireAuth, (req, res) => {
  const albums = db.prepare("SELECT * FROM albums ORDER BY sort_order ASC, created_at DESC").all();
  res.json({ albums });
});

app.get("/api/admin/albums/:id", requireAuth, (req, res) => {
  const album = db.prepare("SELECT * FROM albums WHERE id = ?").get(req.params.id);
  if (!album) return res.status(404).json({ error: "Not found" });
  res.json({ album });
});

app.post("/api/admin/albums", requireAuth, (req, res) => {
  const data = req.body;
  const name = (data.name || "").trim();
  const slug = slugify(data.slug || name);
  if (!name || !slug) return res.status(400).json({ error: "专辑名称与 Slug 为必填" });
  try {
    const info = db
      .prepare(
        "INSERT INTO albums (name, slug, description, cover_url, sort_order, is_public) VALUES (?, ?, ?, ?, ?, ?)"
      )
      .run(
        name,
        slug,
        data.description || "",
        data.cover_url || "",
        Number(data.sort_order || 0),
        data.is_public ? 1 : 0
      );
    res.json({ ok: true, id: info.lastInsertRowid });
  } catch (err) {
    res.status(400).json({ error: err.message.includes("UNIQUE") ? "Slug 已存在，请更换" : "保存失败" });
  }
});

app.put("/api/admin/albums/:id", requireAuth, (req, res) => {
  const data = req.body;
  const id = Number(req.params.id);
  const name = (data.name || "").trim();
  const slug = slugify(data.slug || name);
  if (!name || !slug) return res.status(400).json({ error: "专辑名称与 Slug 为必填" });
  try {
    db.prepare(
      "UPDATE albums SET name = ?, slug = ?, description = ?, cover_url = ?, sort_order = ?, is_public = ? WHERE id = ?"
    ).run(
      name,
      slug,
      data.description || "",
      data.cover_url || "",
      Number(data.sort_order || 0),
      data.is_public ? 1 : 0,
      id
    );
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ error: err.message.includes("UNIQUE") ? "Slug 已存在，请更换" : "更新失败" });
  }
});

app.delete("/api/admin/albums/:id", requireAuth, (req, res) => {
  const id = Number(req.params.id);
  db.prepare("UPDATE photos SET album_id = NULL WHERE album_id = ?").run(id);
  db.prepare("DELETE FROM albums WHERE id = ?").run(id);
  res.json({ ok: true });
});

app.get("/api/admin/photos", requireAuth, (req, res) => {
  const photos = db
    .prepare(
      `SELECT p.*, a.name AS album_name FROM photos p
      LEFT JOIN albums a ON a.id = p.album_id
      ORDER BY p.sort_order ASC, p.created_at DESC`
    )
    .all();
  res.json({ photos });
});

app.get("/api/admin/photos/:id", requireAuth, (req, res) => {
  const photo = db.prepare("SELECT * FROM photos WHERE id = ?").get(req.params.id);
  if (!photo) return res.status(404).json({ error: "Not found" });
  res.json({ photo });
});

app.post("/api/admin/photos", requireAuth, (req, res) => {
  const data = req.body;
  const title = (data.title || "").trim();
  const slug = ensureUniquePhotoSlug(data.slug || title);
  const imageUrl = (data.image_url || "").trim();
  if (!title || !slug || !imageUrl) return res.status(400).json({ error: "标题、Slug、图片地址为必填" });
  try {
    const info = db
      .prepare(
        `INSERT INTO photos
        (album_id, title, slug, description, image_url, cover_url, tags, shoot_date, location, camera, sort_order, published, is_featured)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        data.album_id ? Number(data.album_id) : null,
        title,
        slug,
        data.description || "",
        imageUrl,
        data.cover_url || "",
        data.tags || "",
        data.shoot_date || "",
        data.location || "",
        data.camera || "",
        Number(data.sort_order || 0),
        1,
        data.is_featured ? 1 : 0
      );
    res.json({ ok: true, id: info.lastInsertRowid });
  } catch (err) {
    res.status(400).json({ error: err.message.includes("UNIQUE") ? "Slug 已存在，请更换" : "保存失败" });
  }
});

app.post("/api/admin/photos/batch", requireAuth, (req, res) => {
  const data = req.body || {};
  const items = Array.isArray(data.items) ? data.items : [];

  if (!items.length) {
    return res.status(400).json({ error: "请至少提供一张照片" });
  }

  const insertPhoto = db.prepare(
    `INSERT INTO photos
    (album_id, title, slug, description, image_url, cover_url, tags, shoot_date, location, camera, sort_order, published, is_featured)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  try {
    const inserted = db.transaction(() =>
      items.map((item, index) => {
        const title = String(item?.title || "").trim();
        const imageUrl = String(item?.image_url || "").trim();
        if (!title || !imageUrl) {
          throw new Error(`第 ${index + 1} 张缺少标题或图片地址`);
        }

        const slug = ensureUniquePhotoSlug(item.slug || title);
        const sortOrder = Number(
          item.sort_order ?? data.sort_order ?? index
        );
        const info = insertPhoto.run(
          item.album_id ?? (data.album_id ? Number(data.album_id) : null),
          title,
          slug,
          item.description ?? data.description ?? "",
          imageUrl,
          item.cover_url || imageUrl,
          item.tags ?? data.tags ?? "",
          item.shoot_date ?? data.shoot_date ?? "",
          item.location ?? data.location ?? "",
          item.camera ?? data.camera ?? "",
          sortOrder,
          1,
          item.is_featured ?? (data.is_featured ? 1 : 0)
        );

        return {
          id: info.lastInsertRowid,
          title,
          slug
        };
      })
    )();

    res.json({
      ok: true,
      createdCount: inserted.length,
      items: inserted
    });
  } catch (err) {
    res.status(400).json({ error: err.message || "批量保存失败" });
  }
});

app.put("/api/admin/photos/:id", requireAuth, (req, res) => {
  const data = req.body;
  const id = Number(req.params.id);
  const title = (data.title || "").trim();
  const slug = ensureUniquePhotoSlug(data.slug || title, id);
  const imageUrl = (data.image_url || "").trim();
  if (!title || !slug || !imageUrl) return res.status(400).json({ error: "标题、Slug、图片地址为必填" });
  try {
    db.prepare(
      `UPDATE photos SET
      album_id = ?, title = ?, slug = ?, description = ?, image_url = ?, cover_url = ?, tags = ?,
      shoot_date = ?, location = ?, camera = ?, sort_order = ?, published = ?, is_featured = ?
      WHERE id = ?`
    ).run(
      data.album_id ? Number(data.album_id) : null,
      title,
      slug,
      data.description || "",
      imageUrl,
      data.cover_url || "",
      data.tags || "",
      data.shoot_date || "",
      data.location || "",
      data.camera || "",
      Number(data.sort_order || 0),
      1,
      data.is_featured ? 1 : 0,
      id
    );
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ error: err.message.includes("UNIQUE") ? "Slug 已存在，请更换" : "更新失败" });
  }
});

app.delete("/api/admin/photos/:id", requireAuth, (req, res) => {
  db.prepare("DELETE FROM photos WHERE id = ?").run(req.params.id);
  res.json({ ok: true });
});

app.get("/api/admin/cos/upload-config", requireAuth, (_req, res) => {
  const config = getCosConfig();
  if (!config) {
    return res.json({
      enabled: false,
      publicBase: "",
      bucket: "",
      region: ""
    });
  }

  return res.json({
    enabled: true,
    publicBase: config.publicBase,
    bucket: config.bucket,
    region: config.region
  });
});

app.post("/api/admin/cos/sts", requireAuth, async (req, res) => {
  try {
    const config = getCosConfig();
    if (!config) return res.status(400).json({ error: "缺少腾讯云 COS 配置" });

    const fileName = String(req.body?.fileName || "");
    const contentType = String(req.body?.contentType || "");
    if (!fileName) return res.status(400).json({ error: "缺少文件名" });

    const objectKey = buildCosObjectKey(fileName, contentType);
    const tempKeys = await getCosTemporaryCredentials(objectKey);
    if (!tempKeys?.credentials) return res.status(400).json({ error: "生成 COS 临时密钥失败" });

    return res.json({
      ok: true,
      bucket: config.bucket,
      region: config.region,
      publicUrl: `${config.publicBase}/${String(objectKey).replace(/^\/+/, "")}`,
      key: objectKey,
      startTime: tempKeys.startTime,
      expiredTime: tempKeys.expiredTime,
      credentials: tempKeys.credentials
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || "生成 COS 临时密钥失败" });
  }
});

app.post("/api/admin/local-upload", requireAuth, (req, res) => {
  upload.single("file")(req, res, (err) => {
    if (err) {
      if (err instanceof multer.MulterError) {
        if (err.code === "LIMIT_FILE_SIZE") {
          return res.status(400).json({ error: "文件过大，当前限制 100MB" });
        }
        return res.status(400).json({ error: `上传失败: ${err.code}` });
      }
      return res.status(400).json({ error: err.message || "上传失败" });
    }

    if (!req.file) return res.status(400).json({ error: "未接收到文件（字段名应为 file）" });
    const relativeUrl = `/local-uploads/${req.file.filename}`;
    const origin = `${req.protocol}://${req.get("host")}`;
    return res.json({
      ok: true,
      url: `${origin}${relativeUrl}`,
      relativeUrl,
      filename: req.file.filename
    });
  });
});

app.use("/local-uploads", express.static(localUploadDir));
app.use(express.static(distPath));
app.get("*", (req, res) => {
  if (req.path.startsWith("/api")) return res.status(404).json({ error: "Not found" });
  return res.sendFile(path.join(distPath, "index.html"));
});

app.listen(PORT, "127.0.0.1", () => {
  console.log(`Server running at http://127.0.0.1:${PORT}`);
});
