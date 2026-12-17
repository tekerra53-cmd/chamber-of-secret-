import Link from "next/link";
import { OmoPlayBrand } from "@/components/omoplay-brand";
import { GoogleSignInButton } from "@/components/google-sign-in-button";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const params = await searchParams;
  return (
    <main className="auth-wrap"><section className="auth-card">
      <OmoPlayBrand className="auth-brand" />
      <h1>Welcome to OmoPlay</h1>
      <p className="muted centered">Use the Google account linked to your OmoPlay account.</p>
      {params.error === "google" && <div className="form-error" role="alert">Google sign-in could not be completed. Check that Google is enabled in Supabase, then try again.</div>}
      <GoogleSignInButton label="Continue with Google" />
      <p className="muted auth-bottom">New to OmoPlay? <Link href="/register">Join now</Link></p>
    </section></main>
  );
}
