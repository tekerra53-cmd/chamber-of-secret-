import Image from "next/image";
import Link from "next/link";
import { OmoPlayBrand } from "@/components/omoplay-brand";

const games = [
  { className: "landing-game-ludo", mark: "◇", name: "Ludo", detail: "Classic · Strategic", href: "/games/ludo" },
  { className: "landing-game-smash featured", mark: "?", name: "Smash or Pass", detail: "Fun · Trending", href: "/games/smash-or-pass" },
  { className: "landing-game-speed", mark: "↯", name: "Death by Speed", detail: "Fast · Intense", href: "/games/death-by-speed" },
];

export default function Home() {
  return (
    <main className="landing landing-redesign">
      <header className="landing-header">
        <Link aria-label="OmoPlay home" className="brand" href="/"><OmoPlayBrand /></Link>
      </header>
      <section className="landing-hero-redesign" aria-labelledby="landing-title">
        <div className="landing-copy">
          <div className="landing-kicker"><span /> A private gaming community <i /></div>
          <h1 id="landing-title">Play games.<br /><strong>Compete<br />together.</strong></h1>
          <p>Join OmoPlay — an exclusive gaming community where great minds play, compete and vibe.</p>
          <div className="landing-cta-row">
            <Link className="landing-join-button" href="/register"><span aria-hidden="true">♛</span> Join OmoPlay</Link>
            <span className="landing-cta-divider" aria-hidden="true" />
            <Link className="landing-sign-in" href="/login">Already a member? <b>Sign in →</b></Link>
          </div>
        </div>
        <div className="landing-game-stage" aria-label="Featured OmoPlay games">
          <div className="landing-stage-glow" />
          <Image alt="Black, red, and gold game controller" className="landing-controller" height={1024} priority sizes="(max-width: 760px) 96vw, 52vw" src="/images/omoplay-controller.png" width={1536} />
          <div className="landing-game-stack">
            {games.map((game) => (
              <Link className={`landing-game-card ${game.className}`} href={game.href} key={game.name}>
                <span className="landing-game-mark" aria-hidden="true">{game.mark}</span>
                <h2>{game.name}</h2><small>{game.detail}</small><span className="landing-game-play">Play now <b>→</b></span>
              </Link>
            ))}
          </div>
        </div>
      </section>
      <section className="landing-benefits" aria-label="Why join OmoPlay">
        <article><span className="landing-benefit-icon" aria-hidden="true">⌾</span><div><h2>Exclusive access</h2><p>A private community for true gaming enthusiasts.</p></div></article>
        <article><span className="landing-benefit-icon" aria-hidden="true">♜</span><div><h2>Epic competitions</h2><p>Challenge others and climb the leaderboard.</p></div></article>
        <article><span className="landing-benefit-icon" aria-hidden="true">◉</span><div><h2>Vibe together</h2><p>Play, socialize and be part of something special.</p></div></article>
      </section>
      <footer>PRIVATE BY DESIGN <span>·</span> BUILT FOR OmoPlay</footer>
    </main>
  );
}
