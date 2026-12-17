export function ChamberBrand({ className = "" }: { className?: string }) {
  return (
    <div className={`brand-lockup${className ? ` ${className}` : ""}`}>
      <img alt="" height="48" src="/logo.png" width="48" />
      <span>CHAMBER<br />OF SECRETS</span>
    </div>
  );
}
