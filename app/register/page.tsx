import Link from "next/link";
import { AuthForm } from "@/components/auth-form";

export default function RegisterPage() {
  return (
    <main className="auth-wrap"><section className="auth-card">
      <div className="auth-brand">♛ CHAMBER OF SECRETS</div>
      <h1>Request membership</h1>
      <p className="muted centered">The Council must approve your request before you can enter the arena.</p>
      <AuthForm mode="register" />
      <p className="muted auth-bottom">Already a member? <Link href="/login">Sign in</Link></p>
    </section></main>
  );
}
