import { HOST } from "./config.ts";

// Who may reach the server from a browser. Everything the server answers, the API and the MCP
// endpoint alike, is for its own page and for programs on the machine, never for another web page.

const hostnameOf = (host: string) => {
  try {
    return new URL(`http://${host}`).hostname;
  } catch {
    return "";
  }
};

/** Whether the server listens on this machine only. */
export const isLoopbackOnly = (listenHost: string) => ["127.0.0.1", "localhost", "::1"].includes(listenHost);

/**
 * Why a request is not served because of the page it comes from, or null when it is.
 *
 * Browsers always send Origin on cross-site requests, and on every request that changes something;
 * other programs do not. So a request whose Origin is not the address it was sent to comes from
 * another web page. And while the server listens on loopback only, a Host header naming anything
 * else means the request was aimed here by DNS rebinding.
 *
 * These two checks keep a browser out, not a program on the network.
 */
export function pageRefusal(request: Request, listenHost: string = HOST): { status: 403; message: string } | null {
  // A request made without a server in between (a test) has no Host header; its address says the same.
  const host = request.headers.get("host") ?? URL.parse(request.url)?.host ?? "";
  const origin = request.headers.get("origin");
  if (origin && URL.parse(origin)?.host !== host) return { status: 403, message: "Cross-origin requests are not allowed." };
  if (isLoopbackOnly(listenHost) && !["127.0.0.1", "localhost", "[::1]"].includes(hostnameOf(host))) {
    return { status: 403, message: "Unexpected Host header." };
  }
  return null;
}
