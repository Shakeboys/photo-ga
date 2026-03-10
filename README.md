# Vogue 摄影作品站（React + Express + 腾讯云 COS）

一个面向摄影爱好者的个人作品集站点：
- 前台：Vogue 风格公开照片集
- 后台：登录后管理专辑、上传照片、分组、控制是否对外展示
- 云服务：腾讯云 COS SDK 直传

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

## 3. 腾讯云 COS 配置建议

1. 在 COS 创建存储桶，并记录 `Bucket` 与 `Region`。
2. 配置 `.env` 中的 COS 参数：
   - `TENCENT_COS_SECRET_ID`
   - `TENCENT_COS_SECRET_KEY`
   - `TENCENT_COS_BUCKET`
   - `TENCENT_COS_REGION`
   - `TENCENT_COS_PUBLIC_BASE_URL`
3. 后台上传默认走：
   - 后端使用 `qcloud-cos-sts` 生成最小权限临时密钥
   - 前端使用 `cos-js-sdk-v5` 直传到 COS
4. 若未配置 COS，会自动回退到本地上传：`public/uploads`。
5. 数据库只存图片 URL，前台通过 URL 展示公开专辑与公开照片。
6. 需要在 COS 存储桶上配置 CORS，至少允许你的前台来源对对象地址执行 `PUT`、`HEAD`、`GET`，并放行 `Content-Type`。
7. 若前台要直接展示上传后的图片，`TENCENT_COS_PUBLIC_BASE_URL` 对应的域名必须能公开读到对象（例如公共读桶或已配置自定义 CDN/静态资源域名）。

## 6. COS 上传接口

- `GET /api/admin/cos/upload-config`
  - 返回 `enabled/publicBase/bucket/region`
- `POST /api/admin/cos/sts`
  - 返回 `bucket/region/key/publicUrl/startTime/expiredTime/credentials`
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
