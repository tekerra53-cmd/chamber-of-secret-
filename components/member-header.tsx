import Link from "next/link";
import { signOut } from "@/app/actions";
import { OmoPlayBrand } from "@/components/omoplay-brand";
import { MemberBottomNav } from "@/components/member-bottom-nav";
import { ProfileAvatar } from "@/components/profile-avatar";
import { ResponsiveNav } from "@/components/responsive-nav";

type ActiveNav = "home" | "games" | "leaderboard" | "profile";

export function MemberHeader({
  username,
  avatarId,
  eyebrow,
  title,
  subtitle,
  active,
  isAdmin,
}: {
  username: string;
  avatarId: string;
  eyebrow: string;
  title: string;
  subtitle: string;
  active: ActiveNav;
  isAdmin?: boolean;
}) {
  return (
    <>
      <header className="chamber-header">
        <Link aria-label="OmoPlay home" className="brand" href="/dashboard">
          <OmoPlayBrand />
        </Link>
        <Link
          aria-label="View OmoPlay announcements"
          className="member-notifications"
          href="/dashboard#omoplay-feed"
        >
          <svg aria-hidden="true" viewBox="0 0 24 24">
            <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" />
            <path d="M10 21h4" />
          </svg>
        </Link>
        <Link aria-label={`Open ${username}'s profile`} className="mobile-profile-link" href="/profile">
          <ProfileAvatar avatarId={avatarId} className="mobile-profile-avatar" decorative />
        </Link>
        <ResponsiveNav className="member-nav" id="member-navigation" label="OmoPlay">
          <div className="member-nav-links">
            <Link
              aria-current={active === "home" ? "page" : undefined}
              className={active === "home" ? "active" : ""}
              href="/dashboard"
            >
              Home
            </Link>
            <Link
              aria-current={active === "games" ? "page" : undefined}
              className={active === "games" ? "active" : ""}
              href="/games"
            >
              Games
            </Link>
            <Link
              aria-current={active === "leaderboard" ? "page" : undefined}
              className={active === "leaderboard" ? "active" : ""}
              href="/leaderboard"
            >
              Leaderboard
            </Link>
          </div>
          <div className="member-nav-account">
            <Link
              aria-label={`Open ${username}'s profile`}
              aria-current={active === "profile" ? "page" : undefined}
              className={`member-nav-profile${active === "profile" ? " active" : ""}`}
              href="/profile"
            >
              <ProfileAvatar avatarId={avatarId} />
              <span>Profile</span>
            </Link>
            {isAdmin && <Link className="member-nav-council" href="/admin">Council</Link>}
            <form action={signOut}><button className="button-secondary">Sign out</button></form>
          </div>
        </ResponsiveNav>
      </header>
      <div className={`game-hero${active === "home" ? " home-hero" : ""}`}>
        <div className="home-hero-copy">
          <div className="eyebrow">{eyebrow}</div>
          {active === "home" ? (
            <>
              <h1>Welcome back,<br /><span>{username}</span></h1>
              <p className="home-hero-subtitle">{subtitle}</p>
              <div className="home-hero-status">
                <span aria-hidden="true" className="home-hero-status-dot" />
                <span>3 games available</span>
              </div>
            </>
          ) : (
            <>
              <h1>{title}</h1>
              <p className="muted">{subtitle}</p>
            </>
          )}
        </div>
        {active === "home" && (
          <div aria-hidden="true" className="home-hero-art">
            <div className="home-audio-orb">
              <svg viewBox="0 0 32 32">
                <path d="M16 5v22M9 10v12m14-12v12M4 13v6m24-6v6" />
              </svg>
            </div>
            <svg className="home-controller" viewBox="0 0 420 300">
              <defs>
                <linearGradient id="controller-shell" x1=".12" y1="0" x2=".82" y2="1">
                  <stop offset="0" stopColor="#5a5149" />
                  <stop offset=".2" stopColor="#211e1b" />
                  <stop offset=".57" stopColor="#0d0c0b" />
                  <stop offset="1" stopColor="#332d27" />
                </linearGradient>
                <linearGradient id="controller-edge" x1="0" x2="1" y1="0" y2=".15">
                  <stop stopColor="#ffd65a" />
                  <stop offset=".52" stopColor="#8b5a16" />
                  <stop offset="1" stopColor="#ffd65a" />
                </linearGradient>
                <radialGradient id="stick-well" cx="35%" cy="25%">
                  <stop stopColor="#544b42" />
                  <stop offset=".4" stopColor="#171412" />
                  <stop offset="1" stopColor="#050505" />
                </radialGradient>
                <linearGradient id="trigger-metal" x1="0" y1="0" x2="0" y2="1">
                  <stop stopColor="#8b8175" /><stop offset=".35" stopColor="#27231f" /><stop offset="1" stopColor="#0b0a09" />
                </linearGradient>
                <pattern id="grip-texture" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                  <path d="M0 1h6" stroke="#f6d26c" strokeOpacity=".12" strokeWidth="1" />
                </pattern>
                <filter id="controller-glow" height="180%" width="180%" x="-40%" y="-40%">
                  <feGaussianBlur result="blur" stdDeviation="7" />
                  <feMerge>
                    <feMergeNode in="blur" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>
                <filter id="controller-shadow" x="-30%" y="-40%" width="160%" height="190%">
                  <feDropShadow dx="0" dy="13" stdDeviation="9" floodColor="#000000" floodOpacity=".75" />
                </filter>
              </defs>
              <ellipse className="controller-ring controller-ring-back" cx="210" cy="164" rx="177" ry="73" />
              <ellipse className="controller-ring controller-ring-front" cx="210" cy="164" rx="154" ry="53" />
              <g transform="rotate(-5 210 165)" filter="url(#controller-shadow)">
                <path d="M108 111c10-13 26-19 43-17l-8 22h-36zM270 94c18-2 33 4 43 17v5h-36z" fill="url(#trigger-metal)" stroke="#a77c28" strokeOpacity=".6" />
                <path d="M91 125c10-21 27-31 50-31h139c23 0 40 10 50 31l28 66c11 27-9 49-33 38l-48-24H144l-48 24c-24 11-44-11-33-38z" fill="url(#controller-shell)" filter="url(#controller-glow)" stroke="url(#controller-edge)" strokeWidth="2.4" />
                <path d="M98 152c9 28 17 53 32 67 10 9 21 4 28-11l-14-21-48-35zM322 152c-9 28-17 53-32 67-10 9-21 4-28-11l14-21 48-35z" fill="url(#grip-texture)" />
                <path d="M110 128c12-12 26-18 43-18h114c17 0 31 6 43 18" fill="none" stroke="#fff0af" strokeOpacity=".56" strokeWidth="2" />
                <path d="M148 116h122" stroke="#000" strokeOpacity=".45" strokeWidth="3" strokeLinecap="round" />
                <rect x="197" y="121" width="26" height="8" rx="4" fill="#080706" stroke="#806b4e" />
                <circle cx="210" cy="125" r="2" fill="#ffd65a" />
                <g stroke="#e9ded0" strokeLinecap="round" strokeWidth="7">
                  <path d="M124 145v40m-20-20h40" />
                </g>
                <path d="M124 146v38m-19-19h38" stroke="#322d28" strokeLinecap="round" strokeWidth="2" opacity=".75" />
                <g>
                  <circle cx="276" cy="148" r="12" fill="#171310" stroke="#d4c6b4" strokeWidth="2.5" /><text x="276" y="152" fill="#79bcff" fontSize="9" fontWeight="700" textAnchor="middle">Y</text>
                  <circle cx="300" cy="168" r="12" fill="#8b1d1d" stroke="#ed8b66" strokeWidth="2.5" /><text x="300" y="172" fill="#fff4de" fontSize="9" fontWeight="700" textAnchor="middle">B</text>
                  <circle cx="252" cy="168" r="12" fill="#174a78" stroke="#79bcff" strokeWidth="2.5" /><text x="252" y="172" fill="#fff4de" fontSize="9" fontWeight="700" textAnchor="middle">X</text>
                  <circle cx="276" cy="188" r="12" fill="#287041" stroke="#7cdd94" strokeWidth="2.5" /><text x="276" y="192" fill="#fff4de" fontSize="9" fontWeight="700" textAnchor="middle">A</text>
                </g>
                <g>
                  <circle cx="174" cy="169" r="25" fill="url(#stick-well)" stroke="#8e8171" strokeWidth="2.5" />
                  <circle cx="225" cy="169" r="25" fill="url(#stick-well)" stroke="#8e8171" strokeWidth="2.5" />
                  <circle cx="174" cy="169" r="16" fill="#25211e" stroke="#62594f" strokeWidth="2" />
                  <circle cx="225" cy="169" r="16" fill="#25211e" stroke="#62594f" strokeWidth="2" />
                  <circle cx="170" cy="165" r="6" fill="#4b433b" opacity=".7" /><circle cx="221" cy="165" r="6" fill="#4b433b" opacity=".7" />
                </g>
                <circle cx="145" cy="134" r="4" fill="#ffd65a" filter="url(#controller-glow)" />
                <circle cx="275" cy="124" r="3" fill="#ffd65a" filter="url(#controller-glow)" />
              </g>
            </svg>
            <span className="home-hero-spark home-hero-spark-one">✦</span>
            <span className="home-hero-spark home-hero-spark-two">✧</span>
          </div>
        )}
      </div>
      <MemberBottomNav
        active={active === "leaderboard" ? "rankings" : active === "profile" ? undefined : active}
      />
    </>
  );
}
