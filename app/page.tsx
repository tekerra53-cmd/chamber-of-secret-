import Link from "next/link";
import { ResponsiveNav } from "@/components/responsive-nav";

export default function Home() {
  return (
    <main className="landing">
      <header className="landing-header">
        <Link className="brand" href="/">♛ <span>CHAMBER<br />OF SECRETS</span></Link>
        <ResponsiveNav className="landing-nav" id="landing-navigation" label="Main navigation">
          <Link href="/login">Sign in</Link>
          <Link className="button button-outline" href="/register">Join the Chamber</Link>
        </ResponsiveNav>
      </header>
      <section className="landing-hero">
        <div className="eyebrow">A private competitive society</div>
        <h1>Every soul has a secret.<br /><span>Every secret has a price.</span></h1>
        <p>Enter the arena. Earn your place. Fight for the crown every fourteen days.</p>
        <div className="landing-actions"><Link className="button" href="/register">Join the Chamber</Link><Link className="text-link" href="/login">Already a member? Sign in →</Link></div>
      </section>
      <footer>PRIVATE BY DESIGN <span>·</span> BUILT FOR THE CHAMBER</footer>
    </main>
  );
}
