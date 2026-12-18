import Image from "next/image";
import Link from "next/link";

const games = [
  { className: "ludo", href: "/games/ludo", icon: "◈", name: "Ludo", tag: "Classic · Strategic" },
  { className: "featured", href: "/games/smash-or-pass", icon: "?", name: "Smash or\nPass", tag: "Fun · Trending" },
  { className: "speed", href: "/games/death-by-speed", icon: "ϟ", name: "Death by\nSpeed", tag: "Fast · Intense" },
];

export default function Home() {
  return (
    <main className="landing-redesign" aria-labelledby="landing-title">
      <header className="landing-header landing-real-nav">
        <Link aria-label="OmoPlay home" className="brand-lockup landing-brand" href="/">
          <Image alt="OmoPlay" className="omoplay-wordmark" height={62} priority src="/omoplay-wordmark.png" width={190} />
        </Link>
        <nav aria-label="Primary navigation" className="landing-nav">
          <Link href="/games">Games</Link>
          <Link href="/leaderboard">Leaderboard</Link>
          <Link href="/login">Sign in</Link>
        </nav>
      </header>

      <section className="landing-hero-redesign">
        <div className="landing-copy">
          <p className="landing-kicker"><span /> A private gaming community <i /></p>
          <h1 id="landing-title">Play games.<br /><strong>Compete<br />together.</strong></h1>
          <p>Join OmoPlay — an exclusive gaming community where great minds play, compete and vibe.</p>
          <div className="landing-cta-row">
            <Link className="landing-join-button" href="/register"><span>♛</span> Join OmoPlay</Link>
            <span className="landing-cta-divider" />
            <Link className="landing-sign-in" href="/login">Already a member? <b>Sign in →</b></Link>
          </div>
        </div>

        <div aria-label="Featured games" className="landing-game-stage">
          <div className="landing-stage-ribbons" />
          <Image alt="" aria-hidden className="landing-controller" height={1024} src="/images/omoplay-controller.png" width={1536} />
          <div className="landing-game-stack">
            {games.map((game) => (
              <article className={`landing-game-card landing-game-${game.className}`} key={game.href}>
                <div aria-hidden className="landing-game-mark">{game.icon}</div>
                <h2>{game.name.split("\n").map((line) => <span key={line}>{line}</span>)}</h2>
                <small>{game.tag}</small>
                <Link className="landing-game-play" href={game.href}>Play now <b>→</b></Link>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section aria-label="OmoPlay benefits" className="landing-benefits">
        <article><div className="landing-benefit-icon">⌑</div><div><h2>Exclusive access</h2><p>A private community for true gaming enthusiasts.</p></div></article>
        <article><div className="landing-benefit-icon">♜</div><div><h2>Epic competitions</h2><p>Challenge others and climb the leaderboard.</p></div></article>
        <article><div className="landing-benefit-icon">◉</div><div><h2>Vibe together</h2><p>Play, socialize and be part of something special.</p></div></article>
      </section>
    </main>
  );
}
