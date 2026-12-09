import Link from "next/link";
import { createServerSupabase } from "@/lib/supabase/server";
import { redirect } from "next/navigation";

export default async function PendingPage() {
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: profile } = await supabase.from("profiles").select("status").eq("id", user.id).single();
  if (profile?.status === "approved") redirect("/dashboard");

  return <main className="auth-wrap"><section className="auth-card">
    <div className="auth-brand">♛ CHAMBER OF SECRETS</div><h1>Request received</h1>
    <p className="muted centered">Your membership is <strong className="status">{profile?.status ?? "pending"}</strong>. The Council must approve your request before you can enter gameplay.</p>
    <p className="muted auth-bottom"><Link href="/login">Return to sign in</Link></p>
  </section></main>;
}
