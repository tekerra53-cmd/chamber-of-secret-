import Image from "next/image";

export function OmoPlayBrand({ className = "" }: { className?: string }) {
  return (
    <div className={`brand-lockup${className ? ` ${className}` : ""}`}>
      <Image
        alt="OmoPlay"
        className="omoplay-logo"
        height={1024}
        priority
        sizes="(max-width: 620px) 96px, 118px"
        src="/logo.png"
        width={1536}
      />
    </div>
  );
}
