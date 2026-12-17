import { Activity, Library, Lock, MessagesSquare, Moon, Search, Settings2, Sun } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import type { Action } from "@shared/types";
import { Link, Navigate, NavLink, Route, Routes, useLocation } from "react-router";
import { AccountMenu } from "./components/AccountMenu";
import { SidebarKbs } from "./components/SidebarKbs";
import { Button, EmptyState, PanelToggle, Spinner, Tooltip } from "./components/ui";
import { useCan, useMe } from "./lib/access";
import { usePersistentFlag } from "./lib/hooks";
import { usePresence } from "./lib/presence";
import { useJobs } from "./lib/queries";
import { useTheme } from "./lib/theme";
import { cn } from "./lib/utils";
import { SetupPage, SignInPage, TemporaryPasswordPage } from "./pages/AccessPages";
import { ChatPage } from "./pages/ChatPage";
import { HomePage } from "./pages/HomePage";
import { JobsPage } from "./pages/JobsPage";
import { KbPage } from "./pages/KbPage";
import { SettingsPage } from "./pages/SettingsPage";

/** The sections of the app, each with what its page needs of the caller; one they may not open is not in the menu. */
const NAV: { to: string; label: string; icon: typeof Library; end: boolean; needs: Action }[] = [
  { to: "/", label: "Knowledge bases", icon: Library, end: true, needs: "kb.read" },
  { to: "/chat", label: "Ask", icon: MessagesSquare, end: false, needs: "ask" },
  { to: "/jobs", label: "Jobs", icon: Activity, end: false, needs: "jobs.read" },
  { to: "/settings", label: "Settings", icon: Settings2, end: false, needs: "settings.manage" },
];

function Logo({ compact }: { compact?: boolean }) {
  return (
    <div className={cn("flex items-center gap-2.5", !compact && "px-2")}>
      <svg viewBox="0 0 32 32" className="size-8 shrink-0" aria-hidden>
        <rect width="32" height="32" rx="9" className="fill-primary" />
        <g fill="none" stroke="var(--primary-foreground)" strokeWidth="1.7" strokeLinecap="round">
          <path d="M6 21c4-5 7-5 10-2s6 3 10-3" />
          <path d="M6 15c4-5 7-5 10-2s6 3 10-3" opacity=".65" />
          <path d="M6 27c4-5 7-5 10-2s6 3 10-3" opacity=".35" />
        </g>
      </svg>
      {!compact && (
        <div className="leading-tight">
          <div className="font-display text-[17px] font-semibold">Atlas</div>
          <div className="text-[11px] text-muted-foreground">Architecture wikis</div>
        </div>
      )}
    </div>
  );
}

/**
 * The app sidebar. It folds into a rail of icons to leave more room for content; the rail keeps
 * the navigation, and looking for a knowledge base (the button or Ctrl+K) opens it again.
 */
function Sidebar() {
  const { data: jobs = [] } = useJobs();
  const { data: me } = useMe();
  const { theme, toggle } = useTheme();
  const [collapsed, setCollapsed] = usePersistentFlag("atlas.sidebar.rail");
  const [focusRequest, setFocusRequest] = useState(0);
  const active = jobs.filter((j) => j.status === "running" || j.status === "queued").length;

  const find = useCallback(() => {
    setCollapsed(false);
    setFocusRequest((n) => n + 1);
  }, [setCollapsed]);

  // Ctrl+K (Cmd+K on a Mac) from anywhere in the app puts the cursor into the knowledge base filter.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "k") {
        e.preventDefault();
        find();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [find]);

  const railButton =
    "relative grid place-items-center overflow-hidden rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-foreground";
  const themeButton = (
    <Tooltip label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"} side={collapsed ? "right" : "top"}>
      <button onClick={(e) => toggle(e)} aria-label="Toggle theme" className={cn(railButton, collapsed ? "size-10" : "size-8")}>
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
  );

  return (
    // The outer element animates its width and clips; the inner one already has the final width,
    // so its content does not reflow on the way.
    <aside className={cn("shrink-0 overflow-hidden bg-sidebar transition-[width] duration-200 ease-out", collapsed ? "w-14" : "w-[244px]")}>
      <div className={cn("flex h-full flex-col border-r", collapsed ? "w-14 items-center" : "w-[244px]")}>
        <div className={cn("flex items-center pt-4 pb-3", collapsed ? "flex-col gap-3" : "justify-between px-3")}>
          <Logo compact={collapsed} />
          <PanelToggle collapsed={collapsed} onToggle={() => setCollapsed(!collapsed)} what="the sidebar" side="right" />
        </div>
        <nav className={cn("grid gap-0.5", !collapsed && "px-3")}>
          {NAV.filter((item) => me?.can.includes(item.needs)).map((item) => {
            const link = (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                aria-label={item.label}
                className={({ isActive }) =>
                  cn(
                    "relative flex items-center rounded-lg text-sm font-medium transition-colors",
                    collapsed ? "size-10 justify-center" : "gap-2.5 px-2.5 py-2",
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
                    {!collapsed && <span className="relative">{item.label}</span>}
                    {item.to === "/jobs" &&
                      active > 0 &&
                      (collapsed ? (
                        <span className="absolute right-1.5 top-1.5 size-2 animate-pulse rounded-full bg-primary" />
                      ) : (
                        <span className="relative ml-auto flex items-center gap-1 rounded-full bg-primary/12 px-1.5 py-0.5 text-[11px] font-semibold text-primary">
                          <span className="size-1.5 animate-pulse rounded-full bg-primary" />
                          {active}
                        </span>
                      ))}
                  </>
                )}
              </NavLink>
            );
            if (!collapsed) return link;
            return (
              <Tooltip key={item.to} label={item.to === "/jobs" && active > 0 ? `${item.label} (${active} running)` : item.label} side="right">
                {/* The tooltip merges props into its child, which would flatten NavLink's className function; give it a plain element. */}
                <div>{link}</div>
              </Tooltip>
            );
          })}
        </nav>
        {collapsed && (
          <Tooltip label="Find a knowledge base (Ctrl K)" side="right">
            <button onClick={find} aria-label="Find a knowledge base" className={cn(railButton, "mt-2 size-10")}>
              <Search className="size-4" />
            </button>
          </Tooltip>
        )}
        {/* Kept mounted while folded, so the filter text and the opened sections survive. */}
        <div className={cn("flex min-h-0 flex-1 flex-col", collapsed && "hidden")}>
          <SidebarKbs focusRequest={focusRequest} />
        </div>
        {collapsed ? (
          <div className="mt-auto grid justify-items-center gap-1 pb-2">
            <AccountMenu compact />
            {themeButton}
          </div>
        ) : (
          <div className="flex items-center justify-between gap-2 border-t py-2 pl-2 pr-4">
            <AccountMenu compact={false} />
            {themeButton}
          </div>
        )}
      </div>
    </aside>
  );
}

/** A page for those who may open it; for anyone else, what to do about it. */
function Only({ needs, children }: { needs: Action; children: ReactNode }) {
  const allowed = useCan(needs);
  const { data: me } = useMe();
  if (allowed) return children;
  return (
    <div className="grid h-full place-items-center px-6">
      <EmptyState
        icon={<Lock />}
        title={me?.user ? "This page is not for your role" : "Sign in to open this page"}
        action={
          me?.user ? undefined : (
            <Link to="/signin">
              <Button variant="primary">Sign in</Button>
            </Link>
          )
        }
      >
        {me?.user ? "An administrator of this installation can change what your account may do." : "It needs an account of this installation."}
      </EmptyState>
    </div>
  );
}

export function App() {
  const { data: me, error } = useMe();
  const location = useLocation();
  if (!me) {
    return (
      <div className="grid h-full place-items-center text-sm text-muted-foreground">
        {error ? `The Atlas server does not answer: ${error.message}` : <Spinner className="size-6" />}
      </div>
    );
  }
  // Before the caller is anyone to the server, there is one thing to do and no app around it.
  if (me.setup === "token") return <SetupPage />;
  if (me.user?.mustChangePassword) return <TemporaryPasswordPage />;
  const asksToSignIn = location.pathname === "/signin";
  if (me.accounts && !me.user && (asksToSignIn || !me.can.includes("kb.read"))) return <SignInPage canBrowse={me.can.includes("kb.read")} />;
  if (asksToSignIn) return <Navigate to="/" replace />;
  return <Shell />;
}

function Shell() {
  const location = useLocation();
  usePresence();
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
              <Route path="/chat" element={<Only needs="ask"><ChatPage /></Only>} />
              <Route path="/chat/:chatId" element={<Only needs="ask"><ChatPage /></Only>} />
              <Route path="/jobs" element={<Only needs="jobs.read"><JobsPage /></Only>} />
              <Route path="/settings" element={<Only needs="settings.manage"><SettingsPage /></Only>} />
            </Routes>
          </motion.div>
        </AnimatePresence>
      </main>
    </div>
  );
}
