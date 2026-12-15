import { NextResponse } from "next/server";
import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";

// The /design style guide and the e2e database probe are public outside production only; in production the page
// returns notFound() and the probe 404s (it also needs AI_MOCK_MODEL=1).
// /admin is "public" to the middleware on purpose: signed-out visitors must get the same 404 as everyone else (not a sign-in
// redirect that reveals the page exists); the admin layout and every admin action check the allow-list themselves.
// /api/cron is called by Vercel Cron with no session; the route itself requires `Authorization: Bearer $CRON_SECRET`.
// /api/health is the host's health check (no session): it answers only { ok } and a status.
// /api/mcp is called by AI assistants with no session; the route verifies the bearer token (a Clerk OAuth access token) itself and answers 401 with the
// resource-metadata challenge. /.well-known/* is the OAuth metadata assistants read before they have a token.
const publicRoutes = ["/sign-in(.*)", "/sign-up(.*)", "/welcome(.*)", "/privacy(.*)", "/terms(.*)", "/admin(.*)", "/api/cron(.*)", "/api/health", "/api/mcp", "/api/mcp/(.*)", "/.well-known/(.*)"];
if (process.env.NODE_ENV !== "production") publicRoutes.push("/design(.*)", "/api/dev/db-name");

const isPublicRoute = createRouteMatcher(publicRoutes);

export default clerkMiddleware(async (auth, req) => {
  // Signed out, "/" is the marketing page: a rewrite, so the URL stays "/". Signed in, "/" is the app home.
  if (req.nextUrl.pathname === "/") {
    const { userId } = await auth();
    if (!userId) return NextResponse.rewrite(new URL("/welcome", req.url));
    return;
  }
  if (!isPublicRoute(req)) {
    // The chat's own requests are answered, not redirected or hidden, so the page can say "signed out" and keep the draft.
    if (req.nextUrl.pathname.startsWith("/api/chat") && !(await auth()).userId) {
      const cause = "You've been signed out. Sign in again to send this.";
      return NextResponse.json({ code: "signed_out", cause, error: cause }, { status: 401 });
    }
    await auth.protect();
  }
});

export const config = {
  matcher: [
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    "/(api|trpc)(.*)",
  ],
};
