import Image from "next/image";
import Link from "next/link";

export default function Home() {
  return (
    <main className="landing-reference" aria-labelledby="landing-title">
      <h1 className="sr-only" id="landing-title">OmoPlay private gaming community</h1>
      <Image
        alt="OmoPlay gaming community with Ludo, Smash or Pass, and Death by Speed"
        className="landing-reference-art"
        fill
        priority
        sizes="100vw"
        src="/images/landing-gaming-community.png"
      />
      <nav aria-label="Landing page actions" className="landing-reference-actions">
        <Link className="landing-hotspot landing-hotspot-join" href="/register"><span>Join OmoPlay</span></Link>
        <Link className="landing-hotspot landing-hotspot-login" href="/login"><span>Sign in</span></Link>
        <Link className="landing-hotspot landing-hotspot-ludo" href="/games/ludo"><span>Play Ludo</span></Link>
        <Link className="landing-hotspot landing-hotspot-smash" href="/games/smash-or-pass"><span>Play Smash or Pass</span></Link>
        <Link className="landing-hotspot landing-hotspot-speed" href="/games/death-by-speed"><span>Play Death by Speed</span></Link>
      </nav>
    </main>
  );
}
