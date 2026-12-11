export function timeAgo(date) {
  const seconds = Math.floor((Date.now() - new Date(date).getTime()) / 1000);
  for (const [label, size] of [['y', 31536000], ['w', 604800], ['d', 86400], ['h', 3600], ['m', 60]]) {
    const value = Math.floor(seconds / size);
    if (value >= 1) return `${value}${label}`;
  }
  return 'now';
}

export function compactNumber(value = 0) {
  return new Intl.NumberFormat(undefined, { notation: 'compact', maximumFractionDigits: 1 }).format(value);
}

export function formatDistance(meters) {
  if (meters < 50) return 'Right here';
  if (meters < 1000) return `${Math.round(meters / 10) * 10} m`;
  return `${(meters / 1000).toFixed(meters < 10000 ? 1 : 0)} km`;
}

export const sameId = (a, b) => Boolean(a && b && String(a) === String(b));
export const userId = (user) => user?.id || user?._id;
export const errorMessage = (err, fallback) => err?.response?.data?.errors?.[0]?.message || err?.response?.data?.message || fallback;
