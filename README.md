# Vogue 摄影作品站（React + Express + 火山引擎）

一个面向摄影爱好者的个人作品集站点：
- 前台：Vogue 风格公开照片集
- 后台：登录后管理专辑、上传照片、分组、控制是否对外展示
- 云服务：火山引擎对象存储上传签名（可对接 veImageX 分发域名）

## 1. 安装与启动

```bash
npm install
cp .env.example .env
npm run dev
```

- React 前端：`http://localhost:5173`
- API 后端：`http://localhost:3000`
- 默认后台账号：`admin / admin123`（可在 `.env` 覆盖）

## 2. 生产构建

```bash
npm run build
npm start
```

`npm start` 会托管 `dist` 静态文件并提供 API。

## 3. 火山引擎配置建议

1. 开通 veImageX 并配置 AK/SK。
2. 配置 `VOLCENGINE_IMAGE_PUBLIC_BASE_URL` 为图片分发域名。
3. 配置 ImageX 上传参数：`VOLCENGINE_IMAGEX_APP_ID`、`VOLCENGINE_IMAGEX_SERVICE_ID`。
4. 后台上传优先走：
   - Node SDK：`@volcengine/openapi` 生成 `uploadAuthToken`
   - JS SDK：`tt-uploader` 直传图片
5. 若本地开发未开通 ImageX，会自动回退到本地上传：`public/uploads`。
6. 数据库只存图片 URL，前台通过 URL 展示公开专辑与公开照片。

## 6. ImageX 接口

- `GET /api/admin/imagex/upload-config`
  - 返回 `appId/serviceId/publicBase/uploadHost`
- `POST /api/admin/imagex/upload-token`
  - 基于 Node SDK 生成短期上传凭证 `uploadAuthToken`
- `POST /api/admin/local-upload`
  - 本地调试上传接口（`multipart/form-data`，字段名 `file`）

## 7. EXIF 自动填充

后台上传“原图”时会读取照片 EXIF（前端 `exifr`）并自动填充：
- 标题（文件名推断）
- 拍摄日期（`DateTimeOriginal/CreateDate`）
- 拍摄设备（`Make/Model/LensModel`）
- 拍摄地点（`City/Location` 或 GPS 坐标）

## 8. 精选照片轮播

- `photos` 新增字段：`is_featured`（是否精选照片）
- 管理后台可勾选“精选照片”
- 首页轮播优先展示 `GET /api/featured-photos?limit=10` 结果
- 轮播点击进入该照片所属专辑（`album_slug`）
- 精选池采用“每日固定随机”策略，默认时区 `Asia/Shanghai`（可通过 `FEATURED_POOL_TIMEZONE` 调整）

## 4. 数据模型

- `albums`: 专辑分组，`is_public` 决定是否对外展示。
- `photos`: 照片，`album_id` 关联专辑，`published` 决定是否发布。

## 5. 专辑首图接口定义

公共接口 `GET /api/albums` 会额外返回：
- `first_photo_url`: 专辑内首张已发布照片（按 `sort_order ASC, created_at DESC`）。
- `hero_image_url`: 首页展示图，优先 `albums.cover_url`，否则回退 `first_photo_url`。
