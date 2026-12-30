// Small process-local fixed-window limiter for public write endpoints.
// A bounded map prevents untrusted client addresses from growing memory forever.
function createRateLimiter({ limit, windowMs, message, maxClients = 10000 }) {
    const buckets = new Map();

    return function rateLimit(req, res, next) {
        const now = Date.now();
        const key = req.ip || req.socket?.remoteAddress || 'unknown';
        let bucket = buckets.get(key);

        if (!bucket || now >= bucket.resetAt) {
            if (!bucket && buckets.size >= maxClients) {
                for (const [client, entry] of buckets) {
                    if (now >= entry.resetAt) buckets.delete(client);
                }
                if (buckets.size >= maxClients) {
                    buckets.delete(buckets.keys().next().value);
                }
            }
            bucket = { count: 1, resetAt: now + windowMs };
            buckets.set(key, bucket);
            return next();
        }

        if (bucket.count >= limit) {
            const retryAfter = Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));
            res.setHeader('Retry-After', String(retryAfter));
            return res.status(429).json({
                success: false,
                code: 'RATE_LIMITED',
                message
            });
        }

        bucket.count++;
        return next();
    };
}

module.exports = { createRateLimiter };
