import { useEffect } from "react";
import { useLocation } from "react-router";
import { withBase } from "./base";

// While the page is in front of someone, it tells the server so, and where they are: the server
// counts visits and the time spent per knowledge base from it (server/telemetry.ts). An
// installation that collects nothing answers so once, and the page stays silent from then on.

/** False once the server has said that it counts nothing. */
let wanted = true;

const AREAS: Record<string, string> = { kb: "wiki", chat: "ask", jobs: "jobs", settings: "settings" };

/**
 * What a browser calls itself: a random id it keeps, which tells one guest from another. It says
 * nothing about who they are, and the server keeps only a hash of it.
 */
function visitor(): string | undefined {
  try {
    let id = localStorage.getItem("atlas-visitor");
    if (!id) localStorage.setItem("atlas-visitor", (id = crypto.randomUUID()));
    return id;
  } catch {
    return undefined; // storage is closed to the page: an account is still counted, a guest is not
  }
}

/** Reports the visitor as present: at once on every page they open, and then as long as the page is visible. */
export function usePresence(): void {
  const { pathname } = useLocation();
  const [, section, kb] = pathname.split("/");
  const area = AREAS[section ?? ""] ?? "home";

  useEffect(() => {
    if (!wanted) return;
    let timer: ReturnType<typeof setInterval> | undefined;
    let gone = false;
    const stop = () => clearInterval(timer);
    const send = (view: boolean) => {
      if (!wanted) return stop();
      if (document.visibilityState !== "visible") return;
      fetch(withBase("/api/activity"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ visitor: visitor(), area, kb: area === "wiki" ? kb : undefined, view }),
      })
        .then(async (res) => {
          if (!res.ok) return;
          const { beat } = (await res.json()) as { beat: number };
          if (beat === 0) wanted = false;
          else if (!timer && !gone) timer = setInterval(() => send(false), beat * 1000);
        })
        .catch(() => {}); // nothing depends on it
    };
    // Coming back to the tab counts from now on; the time it was hidden is not the visitor's.
    const onVisible = () => send(false);
    send(true);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      gone = true;
      stop();
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [pathname, area, kb]);
}
