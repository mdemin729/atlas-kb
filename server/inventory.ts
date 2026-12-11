import { trackedFiles } from "./git.ts";

// Where the source code of a repository is: the directories that hold it, counted from git's list
// of tracked files. A large repository is given this table, so that the wiki is sized to what is
// there, and the pages are checked against it afterwards (coverage.ts). Nothing of the repository
// is read or evaluated here: the table is made of paths and numbers.

const SOURCE =
  /\.(java|kt|kts|groovy|scala|cs|fs|vb|go|rs|py|rb|php|ts|tsx|js|jsx|mjs|cjs|vue|svelte|c|cc|cpp|cxx|h|hpp|m|mm|swift|dart|ex|exs|erl|clj|lua|sql|proto|xaml|axaml)$/i;
/** Directory names that hold something other than the product: counted apart, and not listed. */
const NOT_PRODUCT =
  /^(tests?|testing|__tests__|specs?|testfixtures|testdata|test-?suite.*|.*[-_.]tests?|.*\.(unit|integration)tests|benchmarks?|samples?|examples?|docs?|documentation|vendor|third[-_]?party|node_modules|generated|gen)$/i;
const NOT_PRODUCT_PATH = /(^|\/)src\/(test|it|integrationTest|testFixtures|jmh)\//;

/**
 * Whether a file lies in a folder of tests, samples and the like. Only the folders near the root say
 * so: below the source root of a module a folder is a package, and a package named `test` or
 * `docs` is the product (the library of a test framework, a documentation generator).
 */
function notProduct(dirs: string[]): boolean {
  const main = dirs.indexOf("main");
  return dirs.slice(0, main < 0 ? 4 : Math.min(main, 4)).some((dir) => NOT_PRODUCT.test(dir));
}

/** Whether a tracked file is source code of the product: what the count is of, and what a read is counted as. */
export function isProductSource(file: string): boolean {
  return SOURCE.test(file) && !notProduct(file.split("/").slice(0, -1)) && !NOT_PRODUCT_PATH.test(file);
}

/** A directory a reader would call a module or an area: large enough to list, and not split further. */
export interface Unit {
  path: string;
  files: number;
}

export interface Inventory {
  /** Source files outside tests, samples, documentation and vendored code. */
  total: number;
  /** Source files in tests, samples and the like, which the units leave out. */
  excluded: number;
  /** Largest first. */
  units: Unit[];
  /** Source files in directories too small to be listed. */
  rest: number;
}

const MAX_DEPTH = 5;
const MAX_UNITS = 60;
/**
 * A path goes into a prompt: one that could be taken for anything but a path is not listed. A name
 * with a space in it is not, because words with spaces between them read as a sentence.
 */
const PLAIN_PATH = /^[\w.@+\-/]{1,120}$/;

export function inventoryOf(files: string[]): Inventory | null {
  const counts = new Map<string, number>();
  const children = new Map<string, Set<string>>();
  let total = 0;
  let excluded = 0;
  for (const file of files) {
    if (!SOURCE.test(file)) continue;
    const parts = file.split("/");
    parts.pop();
    if (notProduct(parts) || NOT_PRODUCT_PATH.test(file)) {
      excluded++;
      continue;
    }
    total++;
    let dir = "";
    counts.set(dir, (counts.get(dir) ?? 0) + 1);
    for (const part of parts) {
      const next = dir ? `${dir}/${part}` : part;
      if (!children.has(dir)) children.set(dir, new Set());
      children.get(dir)!.add(next);
      counts.set(next, (counts.get(next) ?? 0) + 1);
      dir = next;
    }
  }
  if (total === 0) return null;
  const size = (dir: string) => counts.get(dir) ?? 0;

  // A directory is split into its children while it is large and most of it lies in children that
  // are large themselves; what is left are the units.
  const unitsAbove = (floor: number): Unit[] => {
    const found: Unit[] = [];
    const visit = (dir: string, depth: number, label: string | null) => {
      const kids = [...(children.get(dir) ?? [])];
      // A chain of directories that each hold nearly all of their parent (src/main/java/org/…)
      // is one place, listed as the directory the chain starts at.
      const dominant = kids.find((kid) => size(kid) >= size(dir) * 0.9);
      if (dominant && dir !== "" && depth < MAX_DEPTH + 6) return visit(dominant, depth + 1, label ?? dir);
      const large = kids.filter((kid) => size(kid) >= floor);
      const covered = large.reduce((n, kid) => n + size(kid), 0);
      if (dir === "" || (depth < MAX_DEPTH && size(dir) >= total * 0.04 && large.length >= 2 && covered >= size(dir) * 0.6)) {
        for (const kid of kids) visit(kid, depth + 1, null);
        return;
      }
      if (size(dir) >= floor) found.push({ path: label ?? dir, files: size(label ?? dir) });
    };
    visit("", 0, null);
    return found;
  };
  let floor = Math.max(10, Math.ceil(total * 0.01));
  let units = unitsAbove(floor);
  while (units.length > MAX_UNITS) {
    floor = Math.ceil(floor * 1.3);
    units = unitsAbove(floor);
  }
  units = units.filter((unit) => PLAIN_PATH.test(unit.path)).sort((a, b) => b.files - a.files || a.path.localeCompare(b.path));
  return { total, excluded, units, rest: total - units.reduce((n, unit) => n + unit.files, 0) };
}

/** The inventory of the commit a clone is at; null when git cannot list it or it holds no source code. */
export async function inventory(repoDir: string): Promise<Inventory | null> {
  try {
    return inventoryOf(await trackedFiles(repoDir));
  } catch {
    return null;
  }
}

/**
 * Whether a repository is large enough for its wiki to be sized by the table. A small one keeps
 * the prompt it always had: a handful of pages covers it, and a table of two rows tells nothing.
 */
export const isLarge = (inv: Inventory | null): inv is Inventory => !!inv && inv.total >= 200 && inv.units.length >= 5;

/** The share of the source files from which a directory is expected to have a page of its own. */
export const OWN_PAGE_SHARE = 0.03;

export function inventoryTable(inv: Inventory): string {
  const share = (n: number) => `${((n / inv.total) * 100).toFixed(1)}%`;
  return [
    "| Directory | Source files | Share |",
    "| --- | --- | --- |",
    ...inv.units.map((unit) => `| ${unit.path} | ${unit.files} | ${share(unit.files)} |`),
    `| (directories too small to list) | ${inv.rest} | ${share(inv.rest)} |`,
  ].join("\n");
}
