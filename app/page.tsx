import Link from "next/link";
import { ResponsiveNav } from "@/components/responsive-nav";

export default function Home() {
  return (
    <main className="landing">
      <header className="landing-header">
        <Link className="brand" href="/">
          <img src="/logo.png" alt="" width="32" height="32" />
          <span>CHAMBER<br />OF SECRETS</span>
        </Link>
        <ResponsiveNav className="landing-nav" id="landing-navigation" label="Main navigation">
          <Link href="/login">Sign in</Link>
          <Link className="button button-outline" href="/register">Join the Chamber</Link>
        </ResponsiveNav>
      </header>
      <section className="landing-hero">
        <div className="eyebrow">A private gaming community</div>
        <h1>Play. Connect.<br /><span>Compete together.</span></h1>
        <p>
          Play Ludo with friends, vote in Smash or Pass, and race for the Death by Speed
          leaderboard.
        </p>
        <div className="landing-actions"><Link className="button" href="/register">Join the Chamber</Link><Link className="text-link" href="/login">Already a member? Sign in →</Link></div>
      </section>
      <footer>PRIVATE BY DESIGN <span>·</span> BUILT FOR THE CHAMBER</footer>
    </main>
  );
}
