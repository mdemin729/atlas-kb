/**
 * Where the app is served from: "/" by default, "/atlas/" when built with `VITE_BASE=/atlas/` for a
 * reverse proxy that serves it under a prefix. Every absolute URL the page requests goes through here.
 */
export const withBase = (path: string): string => import.meta.env.BASE_URL.replace(/\/$/, "") + path;
