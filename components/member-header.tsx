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
                <linearGradient id="controller-shell" x1="0" x2="1" y1="0" y2="1">
                  <stop offset="0" stopColor="#38312b" />
                  <stop offset=".48" stopColor="#100f0e" />
                  <stop offset="1" stopColor="#29231e" />
                </linearGradient>
                <linearGradient id="controller-edge" x1="0" x2="1">
                  <stop stopColor="#ffd65a" />
                  <stop offset=".52" stopColor="#8b5a16" />
                  <stop offset="1" stopColor="#ffd65a" />
                </linearGradient>
                <filter id="controller-glow" height="180%" width="180%" x="-40%" y="-40%">
                  <feGaussianBlur result="blur" stdDeviation="7" />
                  <feMerge>
                    <feMergeNode in="blur" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>
              </defs>
              <ellipse className="controller-ring controller-ring-back" cx="210" cy="164" rx="177" ry="73" />
              <ellipse className="controller-ring controller-ring-front" cx="210" cy="164" rx="154" ry="53" />
              <path
                d="M91 125c10-21 27-31 50-31h139c23 0 40 10 50 31l28 66c11 27-9 49-33 38l-48-24H144l-48 24c-24 11-44-11-33-38z"
                fill="url(#controller-shell)"
                filter="url(#controller-glow)"
                stroke="url(#controller-edge)"
                strokeWidth="2"
              />
              <path d="M110 128c12-12 26-18 43-18h114c17 0 31 6 43 18" fill="none" stroke="#ffd65a" strokeOpacity=".56" strokeWidth="2" />
              <path d="M124 145v40m-20-20h40" fill="none" stroke="#c7beb2" strokeLinecap="round" strokeWidth="8" />
              <circle cx="276" cy="148" r="10" fill="#171310" stroke="#d4c6b4" strokeWidth="3" />
              <circle cx="300" cy="168" r="10" fill="#8b1d1d" stroke="#e07352" strokeWidth="3" />
              <circle cx="252" cy="168" r="10" fill="#171310" stroke="#d4c6b4" strokeWidth="3" />
              <circle cx="276" cy="188" r="10" fill="#171310" stroke="#d4c6b4" strokeWidth="3" />
              <circle cx="174" cy="169" r="22" fill="#0b0a09" stroke="#75685b" strokeWidth="3" />
              <circle cx="225" cy="169" r="22" fill="#0b0a09" stroke="#75685b" strokeWidth="3" />
              <circle cx="174" cy="169" r="8" fill="#2f2a24" />
              <circle cx="225" cy="169" r="8" fill="#2f2a24" />
              <circle cx="145" cy="134" r="4" fill="#ffd65a" />
              <circle cx="275" cy="124" r="3" fill="#ffd65a" />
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
