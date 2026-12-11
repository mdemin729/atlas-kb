import { FileSearch, ScanText } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import type { KbCoverage, KbDetail } from "@shared/types";
import { Popover, PopoverContent, PopoverTrigger } from "./ui";

// What the wiki of a repository covers, by the server's count of where the source is. It is shown
// as names of parts, never as a share: how much of a repository an architecture wiki needs to read
// depends on the repository, and a percentage would be taken for a grade.

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** What it costs to write a large repository at the thorough depth, in words a choice can be made from. */
export const THOROUGH_COST = "It takes about half an hour for a large repository and roughly 20 to 30 times the usage of an overview.";

function Part({ path, note }: { path: string; note?: string }) {
  return (
    <li className="flex items-baseline justify-between gap-3 py-0.5">
      <code className="min-w-0 truncate font-mono text-[12px]" title={path}>
        {path}
      </code>
      {note && <span className="shrink-0 text-[11px] text-muted-foreground">{note}</span>}
    </li>
  );
}

function Group({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="text-[12.5px] font-medium">{title}</div>
      {hint && <p className="text-[11.5px] leading-snug text-muted-foreground">{hint}</p>}
      <ul className="mt-1">{children}</ul>
    </div>
  );
}

/** The parts of the source a wiki describes, mentions and leaves out, behind a line in the header. */
export function CoverageSummary({ kb }: { kb: KbDetail }) {
  const [open, setOpen] = useState(false);
  const coverage: KbCoverage | null = kb.coverage;
  if (!coverage || coverage.units.length === 0) return null;
  const described = coverage.units.filter((unit) => unit.page);
  const listed = described.filter((unit) => unit.fromListing);
  const mentioned = coverage.units.filter((unit) => !unit.page && unit.mentioned);
  const left = coverage.units.filter((unit) => !unit.page && !unit.mentioned);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger render={<button className="flex items-center gap-1 hover:text-foreground" />}>
        <FileSearch className="size-3" />
        {left.length > 0 ? `${plural(left.length, "large part")} not described` : "every large part described"}
      </PopoverTrigger>
      <PopoverContent align="start" className="grid max-h-[70vh] w-96 gap-3 overflow-y-auto text-foreground">
        <div>
          <div className="text-sm font-semibold">What this wiki covers</div>
          <p className="mt-0.5 text-[11.5px] leading-snug text-muted-foreground">
            The {plural(coverage.units.length, "largest directory", "largest directories")} of the source, of {coverage.sourceFiles} source files. Written as{" "}
            {coverage.depth === "thorough" ? "a thorough wiki" : "an overview"}; the agent opened {plural(coverage.filesRead, "source file")}. This says what was
            looked at, not how accurate a page is.
          </p>
        </div>
        {left.length > 0 && (
          <Group title="Not described" hint="No page is about these parts, and the architecture page does not mention them.">
            {left.map((unit) => (
              <Part key={unit.path} path={unit.path} note={plural(unit.files, "file")} />
            ))}
          </Group>
        )}
        {listed.length > 0 && (
          <Group title="Described from file listings" hint="A page is about these parts, but little of their code was opened to write it.">
            {listed.map((unit) => (
              <li key={unit.path} className="flex items-baseline justify-between gap-3 py-0.5">
                <Link to={`/kb/${kb.id}/${unit.page}`} onClick={() => setOpen(false)} className="wiki-link min-w-0 truncate font-mono text-[12px]" title={unit.path}>
                  {unit.path}
                </Link>
                <span className="shrink-0 text-[11px] text-muted-foreground">
                  {unit.read} of {plural(unit.files, "file")} opened
                </span>
              </li>
            ))}
          </Group>
        )}
        {mentioned.length > 0 && (
          <Group title="Mentioned on the architecture page only">
            {mentioned.map((unit) => (
              <Part key={unit.path} path={unit.path} note={plural(unit.files, "file")} />
            ))}
          </Group>
        )}
        {described.length - listed.length > 0 && (
          <Group title="Described from the code">
            {described
              .filter((unit) => !unit.fromListing)
              .map((unit) => (
                <li key={unit.path} className="py-0.5">
                  <Link to={`/kb/${kb.id}/${unit.page}`} onClick={() => setOpen(false)} className="wiki-link block truncate font-mono text-[12px]" title={unit.path}>
                    {unit.path}
                  </Link>
                </li>
              ))}
          </Group>
        )}
      </PopoverContent>
    </Popover>
  );
}

/** Said on a page that was written with little of its subject's code opened: check the code before relying on it. */
export function ListingNotice({ kb, page }: { kb: KbDetail; page: string }) {
  const units = kb.coverage?.units.filter((unit) => unit.page === page && unit.fromListing) ?? [];
  if (units.length === 0) return null;
  return (
    <div className="mb-6 flex gap-2.5 rounded-xl border bg-muted/40 px-4 py-3 text-[13px] leading-relaxed">
      <ScanText className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
      <span>
        Written mostly from file listings. The agent opened{" "}
        {units.map((unit, i) => (
          <span key={unit.path}>
            {i > 0 && ", "}
            {unit.read} of {plural(unit.files, "source file")} in <code className="font-mono text-[12px]">{unit.path}</code>
          </span>
        ))}
        . Check the code before relying on a detail of this page.
      </span>
    </div>
  );
}
