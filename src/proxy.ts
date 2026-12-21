import { NextResponse, type NextRequest } from "next/server";

// First gate only: no session cookie → login. The session itself is validated
// against the database in the (app) layout and in every server action.
const SESSION_COOKIE = "dos_session";

export function proxy(request: NextRequest) {
  const hasSession = request.cookies.has(SESSION_COOKIE);
  const { pathname } = request.nextUrl;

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
