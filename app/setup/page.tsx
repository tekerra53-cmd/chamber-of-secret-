import Link from "next/link";
import { ChamberBrand } from "@/components/chamber-brand";

export default function SetupPage() {
  return (
    <main className="auth-wrap">
      <section className="auth-card">
        <ChamberBrand className="auth-brand" />
        <h1>Backend setup required</h1>
        <p className="muted centered">
          Authentication is disabled until this app is connected to its Supabase
          backend. No account data is stored in this browser.
        </p>
        <div className="notice" style={{ marginTop: 20 }}>
          <strong>To enable membership:</strong>
          <ol style={{ paddingLeft: 18, lineHeight: 1.8 }}>
            <li>Copy <code>.env.example</code> to <code>.env.local</code>.</li>
            <li>Add your Supabase URL, public anon key, service-role key, and a random rate-limit secret.</li>
            <li>Apply the SQL migration in <code>supabase/migrations</code>.</li>
            <li>Restart the development server.</li>
          </ol>
          The service-role key and rate-limit secret must remain server-only. Never
          paste them into browser code or commit them.
        </div>
        <p className="muted auth-bottom">
          <Link href="/">Return to the Chamber</Link>
        </p>
      </section>
    </main>
  );
}
