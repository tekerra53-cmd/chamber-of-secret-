import Image from "next/image";

export function OmoPlayBrand({ className = "" }: { className?: string }) {
  return (
    <div className={`brand-lockup${className ? ` ${className}` : ""}`}>
      <Image
        alt="OmoPlay"
        className="omoplay-wordmark"
        height={726}
        priority
        sizes="(max-width: 620px) 42vw, 190px"
        src="/omoplay-wordmark.png"
        width={2167}
      />
    </div>
  );
}
