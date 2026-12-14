"use client";

export function LoungeShareButton() {
  async function shareLounge() {
    try {
      if (navigator.share) {
        await navigator.share({ title: "The Gist Room", url: window.location.href });
      } else {
        await navigator.clipboard.writeText(window.location.href);
      }
    } catch (error) {
      if (error instanceof Error && error.name !== "AbortError") {
        console.error("Could not share the live lounge", error);
      }
    }
  }

  return (
    <button aria-label="Share" className="lounge-share" onClick={() => void shareLounge()} type="button">
      <svg aria-hidden="true" viewBox="0 0 24 24">
        <circle cx="18" cy="5" r="3" />
        <circle cx="6" cy="12" r="3" />
        <circle cx="18" cy="19" r="3" />
        <path d="m8.7 10.7 6.6-4.4m-6.6 7 6.6 4.1" />
      </svg>
    </button>
  );
}
