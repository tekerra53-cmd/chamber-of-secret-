import Link from "next/link";
import { redirect } from "next/navigation";
import { RecoveryForm } from "@/components/recovery-form";
import { createServerSupabase } from "@/lib/supabase/server";

export default async function ResetPasswordPage() {
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login?error=recovery");
  return <main className="auth-wrap"><section className="auth-card">
    <div className="auth-brand">♛ CHAMBER OF SECRETS</div><h1>Choose a new password</h1>
    <p className="muted centered">Use at least 6 characters; a longer unique password is safer.</p>
    <RecoveryForm reset />
    <p className="muted auth-bottom"><Link href="/login">Return to sign in</Link></p>
  </section></main>;
}
