import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { readLimitedJson } from "@/lib/http";
import { rateLimitKey } from "@/lib/rate-limit-key";
import { createServerSupabase } from "@/lib/supabase/server";

const schema = z.object({ email: z.string().trim().email().max(254), password: z.string().min(1).max(128) });

export async function POST(request: NextRequest) {
  if (!request.headers.get("origin") || request.headers.get("origin") !== request.nextUrl.origin) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }
  const body = await readLimitedJson(request);
  if (!body.ok) return NextResponse.json({ error: body.error }, { status: body.status });
  const ip = request.headers.get("x-real-ip") ?? request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  const parsed = schema.safeParse(body.data);
  if (!parsed.success) return NextResponse.json({ error: "Enter a valid email and password." }, { status: 400 });

  const key = rateLimitKey(`login:${ip}:${parsed.data.email.toLowerCase()}`);
  const supabase = await createServerSupabase();
  const ipKey = rateLimitKey(`login-ip:${ip}`);
  const { data: ipAllowed, error: ipError } = await supabase.rpc("consume_rate_limit", {
    p_key: ipKey,
    p_limit: 60,
    p_window_seconds: 900,
  });
  if (ipError) {
    console.error("Login IP rate-limit check failed", ipError.message);
    return NextResponse.json({ error: "Sign in is temporarily unavailable." }, { status: 503 });
  }
  if (ipAllowed !== true) return NextResponse.json({ error: "Too many attempts from this network. Try again in 15 minutes." }, { status: 429 });

  const { data: limited, error: limitError } = await supabase.rpc("consume_rate_limit", {
    p_key: key,
    p_limit: 10,
    p_window_seconds: 900,
  });

  if (limitError) {
    console.error("Login rate-limit check failed", limitError.message);
    return NextResponse.json({ error: "Sign in is temporarily unavailable." }, { status: 503 });
  }
  if (limited !== true) return NextResponse.json({ error: "Too many attempts. Try again in 15 minutes." }, { status: 429 });

  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) return NextResponse.json({ error: "Invalid email or password." }, { status: 401 });

  const { data: { user } } = await supabase.auth.getUser();
  const { data: profile, error: profileError } = await supabase.from("profiles").select("status").eq("id", user!.id).single();
  if (profileError || !profile) {
    await supabase.auth.signOut();
    console.error("Profile missing after successful authentication", profileError?.message);
    return NextResponse.json({ error: "Your player profile is unavailable. Contact the Council." }, { status: 403 });
  }
  if (profile.status !== "approved") return NextResponse.json({ redirect: "/pending" });
  return NextResponse.json({ redirect: "/dashboard" });
}
