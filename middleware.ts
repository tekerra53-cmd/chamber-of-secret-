import { NextResponse, type NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/middleware";

export async function middleware(request: NextRequest) {
  const nonce = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16))));
  const supabaseOrigin = process.env.NEXT_PUBLIC_SUPABASE_URL
    ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).origin
    : "";
  const supabaseRealtimeOrigin = supabaseOrigin
    .replace(/^https:/i, "wss:")
    .replace(/^http:/i, "ws:");
  const liveKitMatch = process.env.LIVEKIT_URL?.match(/^(wss?):\/\/([^/?#]+)/i);
  const liveKitHost = liveKitMatch?.[2].toLowerCase();
  const liveKitOrigins = liveKitMatch
    ? [
        liveKitMatch[0],
        liveKitMatch[0].replace(/^wss:/i, "https:").replace(/^ws:/i, "http:"),
        ...(liveKitHost?.endsWith(".livekit.cloud")
          ? ["https://*.livekit.cloud", "wss://*.livekit.cloud"]
          : liveKitHost?.endsWith(".livekit.run")
            ? ["https://*.livekit.run", "wss://*.livekit.run"]
            : []),
      ]
    : [];
  const csp = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob: ${supabaseOrigin}`,
    "media-src 'self' blob: " + supabaseOrigin,
    "font-src 'self' data:",
    `connect-src 'self' ${[supabaseOrigin, supabaseRealtimeOrigin, ...liveKitOrigins].filter(Boolean).join(" ")}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);

  const missingConfiguration =
    !process.env.NEXT_PUBLIC_SUPABASE_URL ||
    !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    !process.env.SUPABASE_SERVICE_ROLE_KEY ||
    !process.env.RATE_LIMIT_SECRET;

  if (missingConfiguration) {
    const apiRoute = request.nextUrl.pathname.startsWith("/api/auth/");
    if (apiRoute) {
      const response = NextResponse.json(
        { error: "Authentication services are not configured." },
        { status: 503 },
      );
      response.headers.set("Content-Security-Policy", csp);
      return response;
    }

    const configurationRequired = [
      "/dashboard", "/games", "/leaderboard", "/admin", "/login", "/register",
      "/pending", "/choose-username", "/auth/callback",
    ];
    if (configurationRequired.some((route) => request.nextUrl.pathname.startsWith(route))) {
      const url = request.nextUrl.clone();
      url.pathname = "/setup";
      const response = NextResponse.redirect(url);
      response.headers.set("Content-Security-Policy", csp);
      return response;
    }
    const response = NextResponse.next({ request: { headers: requestHeaders } });
    response.headers.set("Content-Security-Policy", csp);
    return response;
  }

  const response = await updateSession(request, requestHeaders, csp);
  if (request.nextUrl.protocol === "https:") {
    response.headers.set("Strict-Transport-Security", "max-age=63072000; includeSubDomains; preload");
  }
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
};
