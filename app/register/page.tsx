import Link from "next/link";
import { GoogleSignInButton } from "@/components/google-sign-in-button";

export default async function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const params = await searchParams;
  return (
    <main className="auth-wrap"><section className="auth-card">
      <div className="auth-brand">♛ CHAMBER OF SECRETS</div>
      <h1>Request membership</h1>
      <p className="muted centered">The Council must approve your request before you can enter the arena.</p>
      {params.error === "google" && <div className="form-error" role="alert">Google sign-in could not be completed. Check that Google is enabled in Supabase, then try again.</div>}
      <GoogleSignInButton destination="pending" label="Continue with Google to request access" />
      <p className="muted auth-bottom">Already a member? <Link href="/login">Sign in</Link></p>
    </section></main>
  );
}
