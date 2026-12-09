import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { readLimitedJson } from "@/lib/http";
import { rateLimitKey } from "@/lib/rate-limit-key";
import { createServerSupabase } from "@/lib/supabase/server";

const schema = z.object({
  username: z.string().trim().min(3).max(24).regex(/^[A-Za-z0-9_-]+$/),
  email: z.string().trim().email().max(254),
  password: z.string().min(12).max(128),
});

export async function POST(request: NextRequest) {
  if (!request.headers.get("origin") || request.headers.get("origin") !== request.nextUrl.origin) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }
  const body = await readLimitedJson(request);
  if (!body.ok) return NextResponse.json({ error: body.error }, { status: body.status });
  const ip = request.headers.get("x-real-ip") ?? request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  const key = rateLimitKey(`register:${ip}`);
  const supabase = await createServerSupabase();
  const { data: limited, error: limitError } = await supabase.rpc("consume_rate_limit", {
    p_key: key,
    p_limit: 5,
    p_window_seconds: 3600,
  });

  if (limitError) {
    console.error("Registration rate-limit check failed", limitError.message);
    return NextResponse.json({ error: "Registration is temporarily unavailable." }, { status: 503 });
  }
  if (limited !== true) return NextResponse.json({ error: "Too many registration attempts. Try again later." }, { status: 429 });

  const parsed = schema.safeParse(body.data);
  if (!parsed.success) return NextResponse.json({ error: "Check your username, email, and password requirements." }, { status: 400 });

  const appUrl = process.env.APP_URL ?? request.nextUrl.origin;
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      data: { username: parsed.data.username },
      emailRedirectTo: new URL("/auth/callback?next=/pending", appUrl).toString(),
    },
  });

  if (error) {
    console.error("Registration failed", error.message);
    return NextResponse.json({ error: "Could not submit registration. Check the details or try again later." }, { status: 400 });
  }

  return NextResponse.json({ redirect: data.session ? "/pending" : "/request-submitted" }, { status: 201 });
}
