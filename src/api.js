export async function api(path, options = {}) {
  const response = await fetch(path, {
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {})
    },
    ...options
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || "请求失败");
  }
  return data;
}

export async function uploadToImagexWithSdk(file) {
  const [{ uploadAuthToken }, config] = await Promise.all([
    api("/api/admin/imagex/upload-token", {
      method: "POST",
      body: JSON.stringify({})
    }),
    api("/api/admin/imagex/upload-config")
  ]);

  if (!uploadAuthToken) throw new Error("未获取到 ImageX 上传凭证");
  if (!config?.serviceId) throw new Error("未配置 VOLCENGINE_IMAGEX_SERVICE_ID");
  if (!config?.appId) throw new Error("未配置 VOLCENGINE_IMAGEX_APP_ID");

  const TTUploaderModule = await import("tt-uploader");
  const TTUploader = TTUploaderModule.default || TTUploaderModule;

  const uri = await new Promise((resolve, reject) => {
    const uploader = new TTUploader({
      appId: Number(config.appId),
      userId: "photo-admin-web",
      imageConfig: { serviceId: config.serviceId },
      uploadHost: config.uploadHost || undefined
    });

    const fileKey = uploader.addFile({
      file,
      type: "image",
      stsToken: uploadAuthToken
    });

    uploader.on("error", (error) => reject(new Error(error?.message || "ImageX SDK 上传失败")));
    uploader.on("complete", (result) => {
      const uploadResult = result?.uploadResult || result || {};
      const storeUri = uploadResult.StoreUri || uploadResult.storeUri || uploadResult.Uri || uploadResult.uri;
      if (!storeUri) return reject(new Error("上传成功但未返回 StoreUri"));
      resolve(storeUri);
    });

    uploader.start(fileKey);
  });

  if (/^https?:\/\//i.test(uri)) return uri;
  const publicBase = (config.publicBase || "").replace(/\/$/, "");
  if (!publicBase) return uri;
  return `${publicBase}/${String(uri).replace(/^\//, "")}`;
}

export async function uploadToLocalStorage(file) {
  const formData = new FormData();
  formData.append("file", file);
  const response = await fetch("/api/admin/local-upload", {
    method: "POST",
    credentials: "include",
    body: formData
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "本地上传失败");
  return data.url || data.relativeUrl;
}

export async function uploadPhoto(file) {
  try {
    return await uploadToImagexWithSdk(file);
  } catch (error) {
    return uploadToLocalStorage(file);
  }
}
