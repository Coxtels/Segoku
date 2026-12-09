/**
 * Rate limiter ringan berbasis sliding window di memori
 * untuk melindungi endpoint publik (POST /api/orders & POST /api/admin/login).
 */
function createRateLimiter({ windowMs, maxRequests, message }) {
  const buckets = new Map();

  // Bersihkan entry lama tiap 5 menit agar memori tetap hemat
  const timer = setInterval(() => {
    const cutoff = Date.now() - windowMs;
    for (const [key, timestamps] of buckets.entries()) {
      const fresh = timestamps.filter((t) => t > cutoff);
      if (fresh.length === 0) buckets.delete(key);
      else buckets.set(key, fresh);
    }
  }, 5 * 60 * 1000);
  if (timer.unref) timer.unref();

  return function rateLimitMiddleware(req, res, next) {
    const ip =
      req.headers['x-forwarded-for']?.split(',')[0]?.trim() ||
      req.socket?.remoteAddress ||
      'unknown';
    const now = Date.now();
    const cutoff = now - windowMs;
    const timestamps = (buckets.get(ip) || []).filter((t) => t > cutoff);

    if (timestamps.length >= maxRequests) {
      return res.status(429).json({
        error:
          message ||
          'Terlalu banyak permintaan dalam waktu singkat. Silakan coba lagi sebentar lagi.',
      });
    }

    timestamps.push(now);
    buckets.set(ip, timestamps);
    return next();
  };
}

module.exports = { createRateLimiter };
