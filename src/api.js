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

export async function uploadToCos(file) {
  const { enabled } = await api("/api/admin/cos/upload-config");
  if (!enabled) throw new Error("未配置腾讯云 COS");

  const { bucket, region, key, publicUrl, startTime, expiredTime, credentials } = await api("/api/admin/cos/sts", {
    method: "POST",
    body: JSON.stringify({
      fileName: file?.name || "image.jpg",
      contentType: file?.type || "application/octet-stream"
    })
  });

  if (!credentials?.tmpSecretId || !credentials?.tmpSecretKey || !credentials?.sessionToken) {
    throw new Error("COS 临时密钥返回不完整");
  }

  const COSModule = await import("cos-js-sdk-v5");
  const COS = COSModule.default || COSModule;
  const cos = new COS({
    SecretId: credentials.tmpSecretId,
    SecretKey: credentials.tmpSecretKey,
    SecurityToken: credentials.sessionToken,
    StartTime: startTime,
    ExpiredTime: expiredTime
  });

  await cos.uploadFile({
    Bucket: bucket,
    Region: region,
    Key: key,
    Body: file,
    ContentType: file?.type || undefined,
    SliceSize: 1024 * 1024 * 5
  });

  return publicUrl;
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
    return await uploadToCos(file);
  } catch (error) {
    return uploadToLocalStorage(file);
  }
}
