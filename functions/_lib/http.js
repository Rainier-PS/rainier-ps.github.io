// Shared HTTP request checks for state-changing API routes.

// Returns null when the request comes from the same origin, or an error code.
// Browsers always send Origin on POST, including same-origin POST.
export function checkSameOrigin(request) {
  const origin = request.headers.get('Origin');
  if (!origin) return 'origin_required';
  if (origin === 'null') return 'forbidden_origin';
  let originUrl;
  try {
    originUrl = new URL(origin);
  } catch (e) {
    return 'bad_origin';
  }
  let requestUrl;
  try {
    requestUrl = new URL(request.url);
  } catch (e) {
    return 'bad_origin';
  }
  if (originUrl.protocol !== requestUrl.protocol) return 'forbidden_origin';
  if (originUrl.host !== requestUrl.host) return 'forbidden_origin';
  return null;
}

// Uses the Cloudflare-provided client IP. Forwarding headers from the client
// are ignored on purpose.
export function getClientIp(request) {
  const ip = request.headers.get('CF-Connecting-IP');
  return ip && ip.trim() ? ip.trim() : 'unknown';
}

export function bodyTooLarge(request, maxBytes) {
  const raw = request.headers.get('Content-Length');
  if (!raw) return false;
  const length = Number(raw);
  return Number.isFinite(length) && length > maxBytes;
}
