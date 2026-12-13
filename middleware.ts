import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { rotaPausada } from "@/lib/modulos-pausados";

/**
 * Middleware runs on EVERY request, so it's the hottest path in the app.
 *
 * Key optimisations:
 *  1. Fast-path API routes with only security headers — no auth work, no cookie
 *     rewrites. Individual API routes already enforce auth via `supabase.auth.getUser()`.
 *  2. Fast-path public routes (login, join, partner-upload) with only security
 *     headers — no Supabase client at all.
 *  3. For protected routes, detect "has session cookie" locally via
 *     `request.cookies` in O(1). Only instantiate the Supabase client when
 *     cookies are present and we need to refresh them.
 *  4. Never call `supabase.auth.getUser()` here — that's a synchronous network
 *     round-trip to the Supabase Auth API (~100-400ms). `getSession()` reads the
 *     cookie locally; downstream RSCs still call `getUser()` when they actually
 *     need the verified user object.
 */
export async function middleware(request: NextRequest) {
  const pathname = request.nextUrl.pathname;

  // ─── Fast path 1: API routes ──────────────────────────────────────────────
  // API handlers enforce their own auth. Middleware only adds security headers.
  if (pathname.startsWith("/api")) {
    const res = NextResponse.next({ request });
    addSecurityHeaders(res, pathname);
    return res;
  }

  // ─── Módulos pausados: CRM e Inbox fora do OS desde 13/12/2026 ───────────
  // Link antigo ou favorito cai no Overview em vez de abrir a tela.
  if (rotaPausada(pathname)) {
    const url = request.nextUrl.clone();
    url.pathname = "/";
    url.search = "";
    const redirect = NextResponse.redirect(url);
    addSecurityHeaders(redirect, pathname);
    return redirect;
  }

  // ─── Fast path 2: public pages ────────────────────────────────────────────
  const isLoginPage    = pathname.startsWith("/login");
  const allowsAnonymous =
    isLoginPage ||
    pathname.startsWith("/partner-upload") ||
    pathname.startsWith("/join") ||
    pathname.startsWith("/p/") ||
    pathname.startsWith("/payment-success") ||
    pathname.startsWith("/pay/") ||          // public invoice pay link → Stripe Checkout

    pathname.startsWith("/quote/") ||
    pathname.startsWith("/job/report") ||   // partner work-report submission (rewrites to /quote/respond)
    pathname.startsWith("/r/") ||           // short-link resolver
    pathname.startsWith("/report/") ||      // web report for the client (signed link, read only)
    pathname.startsWith("/portal/login") ||
    pathname.startsWith("/portal/auth/") ||
    pathname.startsWith("/trade/login") ||
    pathname.startsWith("/trade/auth/") ||
    pathname.startsWith("/onboard") ||
    pathname.startsWith("/catalog");

  // ─── Detect session cookie without instantiating Supabase client ──────────
  // Supabase sets cookies named `sb-<project-ref>-auth-token*`. We only need to
  // know whether one exists to gate protected routes.
  const hasSessionCookie = request.cookies
    .getAll()
    .some((c) => c.name.startsWith("sb-") && c.name.includes("auth-token"));

  // Anonymous user hitting a protected page → redirect to the right login.
  // Portal pages get sent to /portal/login; everything else to /login.
  if (!hasSessionCookie && !allowsAnonymous) {
    const url = request.nextUrl.clone();
    url.pathname = pathname.startsWith("/portal") ? "/portal/login" : "/login";
    const redirect = NextResponse.redirect(url);
    addSecurityHeaders(redirect, pathname);
    return redirect;
  }

  // Already-logged-in user hitting /login → bounce to dashboard.
  if (hasSessionCookie && isLoginPage) {
    const url = request.nextUrl.clone();
    url.pathname = "/";
    const redirect = NextResponse.redirect(url);
    addSecurityHeaders(redirect, pathname);
    return redirect;
  }

  // ─── Slow path: refresh session cookies when they exist ───────────────────
  // `getSession()` reads the cookie locally (no network), but it may need to
  // rotate refresh tokens; we still need to forward the rotated cookies. If no
  // session cookie is present and the route is public, skip the client entirely.
  if (!hasSessionCookie) {
    const res = NextResponse.next({ request });
    addSecurityHeaders(res, pathname);
    return res;
  }

  let supabaseResponse = NextResponse.next({ request });
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  // Reads cookie only (no network). Cookie rotation still works via setAll.
  await supabase.auth.getSession();

  addSecurityHeaders(supabaseResponse, pathname);
  return supabaseResponse;
}

/**
 * Content Security Policy for HTML responses.
 *
 * Tight allowlist that still permits the third parties the app actually
 * uses: Supabase (data + storage), Stripe (payments), Mapbox (maps),
 * Expo push (notifications). `'unsafe-inline'` is required for Next.js
 * runtime scripts and Stripe.js — revisit later with a nonce-based CSP.
 *
 * Skipped on `/api/*` to avoid breaking JSON / webhook responses.
 */
const CSP_DIRECTIVES = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://js.stripe.com https://*.stripe.com",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "img-src 'self' data: blob: https: http:",
  "font-src 'self' data: https://fonts.gstatic.com",
  "connect-src 'self' https://*.supabase.co https://*.supabase.in https://*.up.railway.app wss://*.supabase.co wss://*.supabase.in wss://*.up.railway.app https://api.mapbox.com https://*.tiles.mapbox.com https://events.mapbox.com https://api.stripe.com https://exp.host https://*.openai.com",
  "frame-src 'self' https://js.stripe.com https://hooks.stripe.com https://*.stripe.com",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'self'",
  "worker-src 'self' blob:",
].join("; ");

/** Origens do portal do parceiro que podem embutir o formulário do report. */
function origensDoPortal(): string {
  const lista = new Set<string>(["https://partners.getfixfy.com"]);
  for (const v of [process.env.NEXT_PUBLIC_PARTNER_APP_URL, process.env.PARTNER_PORTAL_ORIGINS]) {
    for (const parte of String(v ?? "").split(",")) {
      try {
        if (parte.trim()) lista.add(new URL(parte.trim()).origin);
      } catch {
        /* valor inválido: ignora */
      }
    }
  }
  return [...lista].join(" ");
}

/**
 * `DENY` breaks same-origin iframes (e.g. quote drawer PDF preview loading `/api/quotes/send-pdf`).
 * `SAMEORIGIN` still blocks embedding on other sites.
 */
function addSecurityHeaders(res: NextResponse, pathname?: string) {
  res.headers.set("X-Content-Type-Options", "nosniff");
  const allowSameOriginFrame =
    pathname === "/api/quotes/send-pdf" || pathname === "/api/quotes/email-preview";
  /**
   * O formulário do report aparece DENTRO do portal do parceiro (15/10/2026: uma porta
   * só). Só esta tela pode ser embutida, e só pelo portal.
   */
  const embutivelNoPortal = pathname === "/job/report";
  if (!embutivelNoPortal) {
    res.headers.set("X-Frame-Options", allowSameOriginFrame ? "SAMEORIGIN" : "DENY");
  }
  res.headers.set("X-XSS-Protection", "1; mode=block");
  res.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  res.headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  // HSTS — force HTTPS for two years, including subdomains. Safe to set
  // unconditionally because Vercel always serves over HTTPS in production
  // and the header is ignored over HTTP.
  res.headers.set("Strict-Transport-Security", "max-age=63072000; includeSubDomains; preload");
  // Cross-origin isolation — opt out of cross-origin window references.
  res.headers.set("Cross-Origin-Opener-Policy", "same-origin");
  res.headers.set("Cross-Origin-Resource-Policy", embutivelNoPortal ? "cross-origin" : "same-origin");
  // Apply CSP only to HTML responses (skip API routes so JSON/webhook
  // payloads aren't penalised by frame/script restrictions).
  if (!pathname?.startsWith("/api")) {
    res.headers.set(
      "Content-Security-Policy",
      embutivelNoPortal ? CSP_DIRECTIVES.replace("frame-ancestors 'self'", `frame-ancestors 'self' ${origensDoPortal()}`) : CSP_DIRECTIVES,
    );
  }
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ttf|woff|woff2)$).*)",
  ],
};
