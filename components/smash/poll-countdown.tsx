"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

type PollPhase = "scheduled" | "open" | "closed";

function phaseAt(now: number, opensAt: number, closesAt: number): PollPhase {
  if (now < opensAt) return "scheduled";
  if (now < closesAt) return "open";
  return "closed";
}

function countdown(milliseconds: number) {
  const seconds = Math.max(0, Math.floor(milliseconds / 1000));
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const remainder = seconds % 60;
  const clock = [hours, minutes, remainder]
    .map((part) => String(part).padStart(2, "0"))
    .join(":");
  return days ? `${days}d ${clock}` : clock;
}

function nigeriaDate(value: string) {
  return new Intl.DateTimeFormat("en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Africa/Lagos",
  }).format(new Date(value));
}

export function PollCountdown({
  opensAt,
  closesAt,
  serverNow,
  initialPhase,
  winnerCount,
}: {
  opensAt: string;
  closesAt: string;
  serverNow: string;
  initialPhase: PollPhase;
  winnerCount: number;
}) {
  const router = useRouter();
  const opensAtMs = new Date(opensAt).getTime();
  const closesAtMs = new Date(closesAt).getTime();
  const [now, setNow] = useState(() => new Date(serverNow).getTime());
  const previousPhase = useRef(initialPhase);
  const phase = phaseAt(now, opensAtMs, closesAtMs);
  const remaining = phase === "scheduled" ? opensAtMs - now : closesAtMs - now;

  useEffect(() => {
    const tick = () => {
      const currentTime = Date.now();
      const nextPhase = phaseAt(currentTime, opensAtMs, closesAtMs);
      setNow(currentTime);
      if (nextPhase !== previousPhase.current) {
        previousPhase.current = nextPhase;
        router.refresh();
      }
    };
    tick();
    const intervalId = window.setInterval(tick, 1000);
    return () => window.clearInterval(intervalId);
  }, [closesAtMs, opensAtMs, router]);

  return (
    <div className={`poll-countdown poll-${phase}`}>
      <div className="poll-countdown-main">
        <strong>
          {phase === "scheduled"
            ? "Voting opens in"
            : phase === "open"
              ? "Voting closes in"
              : "Voting closed"}
        </strong>
        {phase !== "closed" && <span>{countdown(remaining)}</span>}
      </div>
      <p>
        Opens {nigeriaDate(opensAt)} WAT · closes {nigeriaDate(closesAt)} WAT
      </p>
      {phase === "closed" && (
        <p className="poll-result-note">
          {winnerCount
            ? `${winnerCount === 1 ? "Winner" : "Joint winners"} decided from the final Smash votes.`
            : "No winner: no Smash votes were cast."}
        </p>
      )}
    </div>
  );
}
