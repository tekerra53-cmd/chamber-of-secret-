import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { readLimitedJson } from "@/lib/http";
import { rateLimitKey } from "@/lib/rate-limit-key";
import { createServerSupabase } from "@/lib/supabase/server";

const schema = z.object({ password: z.string().min(12).max(128) });

export async function POST(request: NextRequest) {
  if (!request.headers.get("origin") || request.headers.get("origin") !== request.nextUrl.origin) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }
  const body = await readLimitedJson(request);
  if (!body.ok) return NextResponse.json({ error: body.error }, { status: body.status });
  const parsed = schema.safeParse(body.data);
  if (!parsed.success) return NextResponse.json({ error: "Password must contain at least 12 characters." }, { status: 400 });

  const supabase = await createServerSupabase();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return NextResponse.json({ error: "The recovery link is invalid or expired." }, { status: 401 });

  const key = rateLimitKey(`password-update:${user.id}`);
  const { data: allowed, error: limitError } = await supabase.rpc("consume_rate_limit", {
    p_key: key,
    p_limit: 5,
    p_window_seconds: 3600,
  });
  if (limitError) {
    console.error("Password update rate-limit check failed", limitError.message);
    return NextResponse.json({ error: "Password update is temporarily unavailable." }, { status: 503 });
  }
  if (allowed !== true) return NextResponse.json({ error: "Too many attempts. Try again later." }, { status: 429 });

  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) {
    console.error("Password update failed", error.message);
    return NextResponse.json({ error: "Could not update your password. Request a new recovery link." }, { status: 400 });
  }
  return NextResponse.json({ message: "Password updated. You can now sign in." });
}
