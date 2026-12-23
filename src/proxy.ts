import { NextResponse, type NextRequest } from "next/server";
import { clientOrigin } from "@/lib/client-host";

// First gate only: no session cookie → login. The session itself is validated against the
// database in every page, server action and file route: a made-up cookie gets past this gate.
const SESSION_COOKIE = "dos_session";
const CLIENT_PAGE = /^\/c\/[^/]+(\/invoice\/[^/]+)?$/;

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const clientHost = clientOrigin()?.host;
  const onClientHost = !!clientHost && request.headers.get("host")?.toLowerCase() === clientHost;

  // Two addresses, two worlds (spec Phase 9): the clients' one serves their read-only pages and nothing
  // else, not even the login; the app's one never serves those pages.
  if (onClientHost || pathname === "/c" || pathname.startsWith("/c/")) {
    const read = request.method === "GET" || request.method === "HEAD";
    if (onClientHost && read && CLIENT_PAGE.test(pathname)) return NextResponse.next();
    return new NextResponse("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });
  }

  const hasSession = request.cookies.has(SESSION_COOKIE);

  // The daily-check endpoint checks its own bearer secret instead of a session.
  if (pathname === "/api/cron/daily") return NextResponse.next();

  if (!hasSession && pathname !== "/login") {
    return NextResponse.redirect(new URL("/login", request.url));
  }
  return NextResponse.next();
}

export const config = {
  // Everything except static assets and PWA files.
  matcher: [
    "/((?!_next/static|_next/image|icons/|brand/|divo/|fonts/|favicon|icon|apple-icon|manifest.webmanifest|robots.txt|sw.js|offline.html).*)",
  ],
};
