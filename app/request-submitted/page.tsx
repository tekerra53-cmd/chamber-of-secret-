import Link from "next/link";

export default function RequestSubmittedPage() {
  return <main className="auth-wrap"><section className="auth-card">
    <div className="auth-brand">♛ CHAMBER OF SECRETS</div><h1>Check your email</h1>
    <p className="muted centered">If the address can be registered, Supabase will send a confirmation link. Confirm your email, then sign in to see your membership status. Council approval is required before gameplay.</p>
    <p className="muted auth-bottom"><Link href="/login">Return to sign in</Link></p>
  </section></main>;
}
