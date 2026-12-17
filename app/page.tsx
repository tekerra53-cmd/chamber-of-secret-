import Link from "next/link";
import { OmoPlayBrand } from "@/components/omoplay-brand";
import { ResponsiveNav } from "@/components/responsive-nav";

export default function Home() {
  return (
    <main className="landing">
      <header className="landing-header">
        <Link aria-label="OmoPlay home" className="brand" href="/">
          <OmoPlayBrand />
        </Link>
        <ResponsiveNav className="landing-nav" id="landing-navigation" label="Main navigation">
          <Link href="/login">Sign in</Link>
          <Link className="button button-outline" href="/register">Join OmoPlay</Link>
        </ResponsiveNav>
      </header>
      <section className="landing-hero">
        <div className="eyebrow">A private gaming community</div>
        <h1>Play. Connect.<br /><span>Compete together.</span></h1>
        <p>
          Play Ludo with friends, vote in Smash or Pass, and race for the Death by Speed
          leaderboard.
        </p>
        <div className="landing-actions"><Link className="button" href="/register">Join OmoPlay</Link><Link className="text-link" href="/login">Already a member? Sign in →</Link></div>
      </section>
      <footer>PRIVATE BY DESIGN <span>·</span> BUILT FOR OmoPlay</footer>
    </main>
  );
}
