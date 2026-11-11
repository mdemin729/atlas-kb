import { Activity, Boxes, GitBranch, Library, MessagesSquare, Moon, Settings2, Sun } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { NavLink, Route, Routes, useLocation } from "react-router";
import type { Kb } from "@shared/types";
import { Spinner, Tooltip } from "./components/ui";
import { useJobs, useKbs } from "./lib/queries";
import { useTheme } from "./lib/theme";
import { cn } from "./lib/utils";
import { ChatPage } from "./pages/ChatPage";
import { HomePage } from "./pages/HomePage";
import { JobsPage } from "./pages/JobsPage";
import { KbPage } from "./pages/KbPage";
import { SettingsPage } from "./pages/SettingsPage";

const NAV = [
  { to: "/", label: "Knowledge bases", icon: Library, end: true },
  { to: "/chat", label: "Ask", icon: MessagesSquare, end: false },
  { to: "/jobs", label: "Jobs", icon: Activity, end: false },
  { to: "/settings", label: "Settings", icon: Settings2, end: false },
];

function Logo() {
  return (
    <div className="flex items-center gap-2.5 px-2">
      <svg viewBox="0 0 32 32" className="size-8" aria-hidden>
        <rect width="32" height="32" rx="9" className="fill-primary" />
        <g fill="none" stroke="var(--primary-foreground)" strokeWidth="1.7" strokeLinecap="round">
          <path d="M6 21c4-5 7-5 10-2s6 3 10-3" />
          <path d="M6 15c4-5 7-5 10-2s6 3 10-3" opacity=".65" />
          <path d="M6 27c4-5 7-5 10-2s6 3 10-3" opacity=".35" />
        </g>
      </svg>
      <div className="leading-tight">
        <div className="font-display text-[17px] font-semibold">Atlas</div>
        <div className="text-[11px] text-muted-foreground">Knowledge for agents</div>
      </div>
    </div>
  );
}

function KbDot({ kb }: { kb: Kb }) {
  if (kb.activeJobId) return <Spinner className="size-3 text-primary" />;
  return (
    <span
      className={cn(
        "size-1.5 rounded-full",
        kb.status === "failed" ? "bg-destructive" : kb.kind === "system" ? "bg-system" : "bg-primary/70",
      )}
    />
  );
}

function Sidebar() {
  const { data: kbs = [] } = useKbs();
  const { data: jobs = [] } = useJobs();
  const { theme, toggle } = useTheme();
  const active = jobs.filter((j) => j.status === "running" || j.status === "queued").length;
  const systems = kbs.filter((kb) => kb.kind === "system");
  const repos = kbs.filter((kb) => kb.kind === "repo");

  const group = (title: string, icon: typeof Boxes, items: Kb[]) =>
    items.length > 0 && (
      <div>
        <div className="mb-1 flex items-center gap-1.5 px-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground/80">
          {(() => {
            const Icon = icon;
            return <Icon className="size-3" />;
          })()}
          {title}
        </div>
        {items.map((kb) => (
          <NavLink
            key={kb.id}
            to={`/kb/${kb.id}`}
            className={({ isActive }) =>
              cn(
                "flex items-center gap-2 rounded-md px-2 py-1.5 text-[13px] transition-colors",
                isActive ? "bg-accent font-medium text-foreground" : "text-muted-foreground hover:bg-accent/60 hover:text-foreground",
              )
            }
          >
            <span className="grid w-3 place-items-center">
              <KbDot kb={kb} />
            </span>
            <span className="truncate">{kb.title}</span>
          </NavLink>
        ))}
      </div>
    );

  return (
    <aside className="flex w-[244px] shrink-0 flex-col border-r bg-sidebar">
      <div className="px-3 pt-4 pb-3">
        <Logo />
      </div>
      <nav className="grid gap-0.5 px-3">
        {NAV.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            className={({ isActive }) =>
              cn(
                "relative flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors",
                isActive ? "text-foreground" : "text-muted-foreground hover:text-foreground",
              )
            }
          >
            {({ isActive }) => (
              <>
                {isActive && (
                  <motion.span
                    layoutId="nav-active"
                    className="absolute inset-0 rounded-lg border bg-card shadow-soft"
                    transition={{ type: "spring", stiffness: 480, damping: 36 }}
                  />
                )}
                <item.icon className={cn("relative size-4", isActive && "text-primary")} />
                <span className="relative">{item.label}</span>
                {item.to === "/jobs" && active > 0 && (
                  <span className="relative ml-auto flex items-center gap-1 rounded-full bg-primary/12 px-1.5 py-0.5 text-[11px] font-semibold text-primary">
                    <span className="size-1.5 animate-pulse rounded-full bg-primary" />
                    {active}
                  </span>
                )}
              </>
            )}
          </NavLink>
        ))}
      </nav>
      <div className="mt-4 min-h-0 flex-1 space-y-4 overflow-y-auto px-3 pb-3">
        {group("Systems", Boxes, systems)}
        {group("Repositories", GitBranch, repos)}
      </div>
      <div className="flex items-center justify-between border-t px-4 py-2.5">
        <span className="text-[11px] text-muted-foreground">Local proof of concept</span>
        <Tooltip label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}>
          <button
            onClick={(e) => toggle(e)}
            aria-label="Toggle theme"
            className="relative grid size-8 place-items-center overflow-hidden rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          >
            <AnimatePresence mode="wait" initial={false}>
              <motion.span
                key={theme}
                initial={{ y: 12, opacity: 0, rotate: -40 }}
                animate={{ y: 0, opacity: 1, rotate: 0 }}
                exit={{ y: -12, opacity: 0, rotate: 40 }}
                transition={{ duration: 0.18 }}
              >
                {theme === "dark" ? <Moon className="size-4" /> : <Sun className="size-4" />}
              </motion.span>
            </AnimatePresence>
          </button>
        </Tooltip>
      </div>
    </aside>
  );
}

export function App() {
  const location = useLocation();
  // Animate between sections, but not between pages of the same knowledge base or chat.
  const parts = location.pathname.split("/");
  const section = parts[1] === "kb" ? `/kb/${parts[2]}` : `/${parts[1] ?? ""}`;
  return (
    <div className="flex h-full">
      <Sidebar />
      <main className="relative min-w-0 flex-1 overflow-hidden">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={section}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16, ease: "easeOut" }}
            className="h-full"
          >
            <Routes location={location}>
              <Route path="/" element={<HomePage />} />
              <Route path="/kb/:kbId/*" element={<KbPage />} />
              <Route path="/chat" element={<ChatPage />} />
              <Route path="/chat/:chatId" element={<ChatPage />} />
              <Route path="/jobs" element={<JobsPage />} />
              <Route path="/settings" element={<SettingsPage />} />
            </Routes>
          </motion.div>
        </AnimatePresence>
      </main>
    </div>
  );
}
