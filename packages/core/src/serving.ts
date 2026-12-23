// What `golden-flows serve` and the gateway of a shared site have in common.

const types = new Map([
  ["html", "text/html; charset=utf-8"],
  ["js", "text/javascript; charset=utf-8"],
  ["css", "text/css; charset=utf-8"],
  ["json", "application/json; charset=utf-8"],
  ["svg", "image/svg+xml"],
  ["png", "image/png"],
  ["webp", "image/webp"],
]);

export const contentType = (path: string): string =>
  types.get(path.slice(path.lastIndexOf(".") + 1)) ?? "application/octet-stream";

/** With these a browser runs nothing but the viewer, and tells nobody where someone was. */
export const viewerHeaders = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "Content-Security-Policy":
    "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; " +
    "connect-src 'self'; worker-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
} as const;

const readable = /^(objects\/[0-9a-f]{64}\.(json|png|webp)|index\/[a-z0-9-]+\.json)$/;

/** What the viewer may read of a store. Builds and refs stay behind. */
export const isReadable = (path: string): boolean => readable.test(path);

/** Whether what is at this path of a store or the viewer never changes, so a browser may keep it. */
export const isForever = (path: string): boolean => /^(objects|assets)\//.test(path);
