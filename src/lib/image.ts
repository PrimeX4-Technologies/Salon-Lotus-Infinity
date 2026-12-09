const apiBase = (
  import.meta.env.VITE_API_BASE_URL || "http://localhost:5000/api/v1"
).replace(/\/$/, "");
const apiOrigin = (() => {
  try {
    return new URL(apiBase).origin;
  } catch {
    return "";
  }
})();

/**
 * Turns an image value from the API into something an <img> can load.
 * Absolute https/data URLs are used as they are; a server-relative path such as
 * "/uploads/abc.webp" is resolved against the API server.
 */
export const imageSrc = (url?: string | null): string => {
  const value = (url ?? "").trim();
  if (!value) return "";
  if (/^(https?:)?\/\//i.test(value) || value.startsWith("data:image/"))
    return value;
  if (value.startsWith("/")) return `${apiOrigin}${value}`;
  return value;
};
