import Link from "next/link";
import { RecoveryForm } from "@/components/recovery-form";

export default function ForgotPasswordPage() {
  return <main className="auth-wrap"><section className="auth-card">
    <div className="auth-brand">♛ CHAMBER OF SECRETS</div><h1>Recover access</h1>
    <p className="muted centered">We will send a recovery link if an account is registered for that address.</p>
    <RecoveryForm />
    <p className="muted auth-bottom"><Link href="/login">Return to sign in</Link></p>
  </section></main>;
}
