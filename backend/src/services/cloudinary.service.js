const crypto = require('node:crypto');

function cloudinaryConfigured(env) {
  return Boolean(env.cloudinaryCloudName && env.cloudinaryApiKey && env.cloudinaryApiSecret);
}

function signUpload(params, apiSecret) {
  const toSign = Object.keys(params).sort().map((key) => `${key}=${params[key]}`).join('&');
  return crypto.createHash('sha1').update(toSign + apiSecret).digest('hex');
}

async function uploadDataUrl(env, dataUrl, folder = 'dhenora/products') {
  if (!cloudinaryConfigured(env)) {
    const error = new Error('Cloudinary is not configured');
    error.status = 503;
    throw error;
  }
  if (!/^data:image\/(png|jpeg|jpg|webp);base64,[a-z0-9+/=\r\n]+$/i.test(String(dataUrl || ''))) {
    const error = new Error('Send a PNG, JPEG, or WebP image');
    error.status = 400;
    throw error;
  }
  if (String(dataUrl).length > 7_000_000) {
    const error = new Error('Image is too large to upload');
    error.status = 413;
    throw error;
  }
  const timestamp = Math.floor(Date.now() / 1000);
  const params = { folder, timestamp };
  const body = new FormData();
  body.set('file', dataUrl);
  body.set('api_key', env.cloudinaryApiKey);
  body.set('timestamp', String(timestamp));
  body.set('signature', signUpload(params, env.cloudinaryApiSecret));
  body.set('folder', folder);
  const response = await fetch(`https://api.cloudinary.com/v1_1/${encodeURIComponent(env.cloudinaryCloudName)}/image/upload`, {
    method: 'POST',
    body,
    signal: AbortSignal.timeout(20000)
  });
  const json = await response.json().catch(() => ({}));
  if (!response.ok || !json.secure_url) {
    const error = new Error(json?.error?.message || 'Cloudinary upload failed');
    error.status = 502;
    throw error;
  }
  return { url: json.secure_url, publicId: json.public_id, width: json.width, height: json.height };
}

module.exports = { cloudinaryConfigured, signUpload, uploadDataUrl };
