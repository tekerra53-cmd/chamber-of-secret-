import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { readLimitedJson } from "@/lib/http";
import { rateLimitKey } from "@/lib/rate-limit-key";
import { createServerSupabase } from "@/lib/supabase/server";

const schema = z.object({ email: z.string().trim().email().max(254) });

export async function POST(request: NextRequest) {
  if (!request.headers.get("origin") || request.headers.get("origin") !== request.nextUrl.origin) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }
  const body = await readLimitedJson(request);
  if (!body.ok) return NextResponse.json({ error: body.error }, { status: body.status });
  const parsed = schema.safeParse(body.data);
  if (!parsed.success) return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });

  const ip = request.headers.get("x-real-ip") ?? request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  const key = rateLimitKey(`recovery:${ip}:${parsed.data.email.toLowerCase()}`);
  const ipKey = rateLimitKey(`recovery-ip:${ip}`);
  const supabase = await createServerSupabase();
  const { data: ipAllowed, error: ipError } = await supabase.rpc("consume_rate_limit", {
    p_key: ipKey,
    p_limit: 20,
    p_window_seconds: 3600,
  });
  if (ipError) {
    console.error("Password recovery IP rate-limit check failed", ipError.message);
    return NextResponse.json({ error: "Password recovery is temporarily unavailable." }, { status: 503 });
  }
  if (ipAllowed !== true) return NextResponse.json({ error: "Too many requests. Try again later." }, { status: 429 });

  const { data: allowed, error: limitError } = await supabase.rpc("consume_rate_limit", {
    p_key: key,
    p_limit: 5,
    p_window_seconds: 3600,
  });
  if (limitError) {
    console.error("Password recovery rate-limit check failed", limitError.message);
    return NextResponse.json({ error: "Password recovery is temporarily unavailable." }, { status: 503 });
  }
  if (allowed !== true) return NextResponse.json({ error: "Too many requests. Try again later." }, { status: 429 });

  const appUrl = process.env.APP_URL ?? request.nextUrl.origin;
  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: new URL("/auth/callback?next=/reset-password", appUrl).toString(),
  });
  if (error) console.error("Password recovery email request failed", error.message);
  return NextResponse.json({ message: "If an account exists for that email, a recovery link has been sent." });
}
