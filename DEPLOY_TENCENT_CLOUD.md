# 腾讯云部署清单

这个项目当前的生产部署方案：

- 服务器：腾讯云 CVM
- Web 服务：Nginx
- 应用：Node.js + Express
- 进程管理：PM2
- 图片上传：腾讯云 COS + `qcloud-cos-sts` + `cos-js-sdk-v5`
- 数据库：SQLite（项目内 `data.sqlite`）

## 1. 提前准备

你需要先准备好：

1. 一台腾讯云 `CVM` Linux 服务器
2. 一个腾讯云 `COS` 存储桶
3. 一个域名
4. 如果要走图片加速，再开通腾讯云 `CDN`

建议：

- CVM 系统选 `Ubuntu 22.04 LTS`
- Node.js 用 `20.x LTS`

## 2. 腾讯云控制台待办

### 2.1 创建 CVM

创建 Linux 服务器，记下：

- 公网 IP
- 登录用户名
- 登录方式（密码 / SSH Key）

### 2.2 配置安全组

安全组至少放通：

- `TCP 22`
- `TCP 80`
- `TCP 443`

说明：

- `3000` 不建议直接对公网开放
- 生产环境由 `Nginx` 对外提供访问，Node 服务只监听本机

### 2.3 创建 COS 存储桶

记下这几个信息：

- `Bucket`
- `Region`

注意：

- `Bucket` 必须使用完整桶名，例如：`photo-1250000000`
- 项目当前会从桶名里解析 `AppId`

### 2.4 给 COS 配置 CORS

因为浏览器会直传到 COS，所以必须配置 CORS。

建议先配一条规则：

- `AllowedOrigin`
  - `https://你的站点域名`
  - 如果后台单独域名，也加上
  - 本地调试时可临时加 `http://localhost:5173`
- `AllowedMethod`
  - `GET`
  - `HEAD`
  - `PUT`
  - `POST`
- `AllowedHeader`
  - `*`
- `ExposeHeader`
  - `ETag`
  - `Content-Length`
- `MaxAgeSeconds`
  - `600`

### 2.5 图片访问域名方案

你有两种选择：

1. 先用 COS 源站域名
2. 后续切 CDN / 自定义域名

建议上线顺序：

1. 先用 COS 源站域名跑通
2. 再切 CDN

## 3. 项目环境变量

项目当前至少需要这些环境变量：

```env
PORT=3000
SESSION_SECRET=换成一串足够长的随机字符串

ADMIN_USERNAME=admin
ADMIN_PASSWORD=换成强密码

TENCENT_COS_SECRET_ID=你的SecretId
TENCENT_COS_SECRET_KEY=你的SecretKey
TENCENT_COS_BUCKET=你的bucket-1250000000
TENCENT_COS_REGION=ap-guangzhou
TENCENT_COS_PUBLIC_BASE_URL=https://你的图片访问域名

TENCENT_COS_KEY_PREFIX=uploads
TENCENT_COS_SIGN_EXPIRE_SECONDS=300

FEATURED_POOL_TIMEZONE=Asia/Shanghai
```

说明：

- `PORT`
  - 建议固定 `3000`
- `SESSION_SECRET`
  - 必填，必须换掉默认值
- `ADMIN_USERNAME`
  - 后台登录账号
- `ADMIN_PASSWORD`
  - 后台登录密码，必须改成强密码
- `TENCENT_COS_SECRET_ID`
  - 腾讯云 API 密钥 ID
- `TENCENT_COS_SECRET_KEY`
  - 腾讯云 API 密钥 Key
- `TENCENT_COS_BUCKET`
  - 完整桶名，例如 `photo-1250000000`
- `TENCENT_COS_REGION`
  - 存储桶地域，例如 `ap-guangzhou`
- `TENCENT_COS_PUBLIC_BASE_URL`
  - 图片最终访问域名
  - 如果先用源站，填 COS 默认访问域名
  - 如果后续切 CDN，改成 CDN 域名
- `TENCENT_COS_KEY_PREFIX`
  - 上传对象前缀，建议 `uploads`
- `TENCENT_COS_SIGN_EXPIRE_SECONDS`
  - 临时密钥有效期，建议 `300`
- `FEATURED_POOL_TIMEZONE`
  - 首页精选照片随机池使用的时区，建议 `Asia/Shanghai`

## 4. 服务器安装步骤

登录服务器：

```bash
ssh root@你的服务器公网IP
```

安装依赖：

```bash
apt update
apt install -y nginx git curl
curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
apt install -y nodejs
npm install -g pm2
node -v
npm -v
pm2 -v
```

## 5. 部署项目

如果你有 Git 仓库：

```bash
cd /var/www
git clone 你的仓库地址 photo-site
cd /var/www/photo-site
npm install
```

如果没有 Git 仓库：

- 把整个项目上传到 `/var/www/photo-site`

## 6. 配置 `.env`

进入项目目录：

```bash
cd /var/www/photo-site
cp .env.example .env
nano .env
```

把第 3 节里的环境变量填进去。

## 7. 构建并启动项目

```bash
cd /var/www/photo-site
npm run build
pm2 start server.js --name photo-site
pm2 save
pm2 startup
```

查看运行状态：

```bash
pm2 ls
pm2 logs photo-site
```

## 8. Nginx 配置

创建配置文件：

```bash
nano /etc/nginx/sites-available/photo-site
```

填入下面内容：

```nginx
server {
    listen 80;
    server_name 你的域名;

    client_max_body_size 100m;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Real-IP $remote_addr;
    }
}
```

启用站点：

```bash
ln -s /etc/nginx/sites-available/photo-site /etc/nginx/sites-enabled/photo-site
nginx -t
systemctl restart nginx
systemctl enable nginx
```

## 9. 域名解析

去你的 DNS 服务商控制台配置：

- `A` 记录：`@ -> 服务器公网 IP`
- 如果要 `www`
  - `A` 记录：`www -> 服务器公网 IP`

## 10. 图片域名配置方式

### 10.1 先用 COS 源站域名

如果先走源站，`TENCENT_COS_PUBLIC_BASE_URL` 填：

```env
TENCENT_COS_PUBLIC_BASE_URL=https://你的bucket-1250000000.cos.ap-guangzhou.myqcloud.com
```

### 10.2 后续切 CDN 域名

如果接入 CDN：

1. 在腾讯云 CDN 里添加加速域名，例如 `img.yourdomain.com`
2. 源站类型选择 `COS`
3. 绑定对应存储桶
4. 腾讯云会给你一个 `CNAME`
5. 去 DNS 做 `CNAME` 解析
6. 修改项目 `.env`

```env
TENCENT_COS_PUBLIC_BASE_URL=https://img.yourdomain.com
```

7. 重启项目

```bash
cd /var/www/photo-site
pm2 restart photo-site
```

## 11. 上线检查清单

按顺序检查：

1. 首页是否能打开
2. `/admin/login` 是否能打开
3. 后台是否能登录
4. 上传图片是否成功
5. COS 桶里是否出现上传对象
6. 页面图片是否能正常显示
7. 浏览器控制台是否有 CORS 报错
8. PM2 日志里是否有报错
9. Nginx 是否转发正常

## 12. 推荐上线顺序

建议按这个顺序做：

1. 开通 CVM
2. 开通 COS
3. 配 COS CORS
4. 服务器安装 Node / Nginx / PM2
5. 上传项目代码
6. 配 `.env`
7. `npm install`
8. `npm run build`
9. `pm2 start server.js`
10. 配 Nginx
11. 配域名解析
12. 本地测试上传与显示
13. 最后再接 CDN

## 13. 明天照着执行的命令清单

### 13.1 服务器初始化

```bash
ssh root@你的服务器公网IP
apt update
apt install -y nginx git curl
curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
apt install -y nodejs
npm install -g pm2
```

### 13.2 拉项目

```bash
cd /var/www
git clone 你的仓库地址 photo-site
cd /var/www/photo-site
npm install
```

### 13.3 配置环境变量

```bash
cd /var/www/photo-site
cp .env.example .env
nano .env
```

### 13.4 构建并启动

```bash
cd /var/www/photo-site
npm run build
pm2 start server.js --name photo-site
pm2 save
pm2 startup
pm2 ls
pm2 logs photo-site
```

### 13.5 配置 Nginx

```bash
nano /etc/nginx/sites-available/photo-site
ln -s /etc/nginx/sites-available/photo-site /etc/nginx/sites-enabled/photo-site
nginx -t
systemctl restart nginx
systemctl enable nginx
```

## 14. 当前项目里你需要重点关注的文件

- 环境变量模板：`./.env.example`
- 服务端上传逻辑：`./server.js`
- 前端上传逻辑：`./src/api.js`
- 本文档：`./DEPLOY_TENCENT_CLOUD.md`

