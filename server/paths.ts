import path from "node:path";

// Containment of one path in another. This module imports nothing from the application, so that
// the path guard, which is built on it, can be loaded and tested without a data directory or a database.

/** Resolves a relative path inside a root and refuses anything that escapes it. */
export function resolveInside(root: string, rel: string): string | null {
  const full = path.resolve(root, rel);
  const relative = path.relative(root, full);
  if (relative.startsWith("..") || path.isAbsolute(relative)) return null;
  return full;
}

export function isInside(root: string, target: string): boolean {
  const relative = path.relative(path.resolve(root), path.resolve(target));
  return relative === "" || (!relative.startsWith("..") && !path.isAbsolute(relative));
}
