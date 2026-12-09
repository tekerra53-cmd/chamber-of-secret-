import Link from "next/link";
import { AuthForm } from "@/components/auth-form";

export default function LoginPage() {
  return (
    <main className="auth-wrap"><section className="auth-card">
      <div className="auth-brand">♛ CHAMBER OF SECRETS</div>
      <h1>Enter the Chamber</h1>
      <p className="muted centered">Sign in to continue to your player dashboard.</p>
      <AuthForm mode="login" />
      <p className="muted auth-bottom"><Link href="/forgot-password">Forgot your password?</Link></p>
      <p className="muted auth-bottom">New to the Chamber? <Link href="/register">Request membership</Link></p>
    </section></main>
  );
}
