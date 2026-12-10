import Link from "next/link";
import { GoogleSignInButton } from "@/components/google-sign-in-button";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const params = await searchParams;
  return (
    <main className="auth-wrap"><section className="auth-card">
      <div className="auth-brand">♛ CHAMBER OF SECRETS</div>
      <h1>Enter the Chamber</h1>
      <p className="muted centered">Sign in securely with your Google account.</p>
      {params.error === "google" && <div className="form-error" role="alert">Google sign-in could not be completed. Check that Google is enabled in Supabase, then try again.</div>}
      <GoogleSignInButton destination="dashboard" label="Continue with Google" />
      <p className="muted auth-bottom">New to the Chamber? <Link href="/register">Request membership</Link></p>
    </section></main>
  );
}
