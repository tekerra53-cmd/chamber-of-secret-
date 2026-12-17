import Link from "next/link";
import { ChamberBrand } from "@/components/chamber-brand";
import { GoogleSignInButton } from "@/components/google-sign-in-button";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const params = await searchParams;
  return (
    <main className="auth-wrap"><section className="auth-card">
      <ChamberBrand className="auth-brand" />
      <h1>Enter the Chamber</h1>
      <p className="muted centered">Use the Google account linked to your Chamber membership.</p>
      {params.error === "google" && <div className="form-error" role="alert">Google sign-in could not be completed. Check that Google is enabled in Supabase, then try again.</div>}
      <GoogleSignInButton label="Continue with Google" />
      <p className="muted auth-bottom">New to the Chamber? <Link href="/register">Join now</Link></p>
    </section></main>
  );
}
