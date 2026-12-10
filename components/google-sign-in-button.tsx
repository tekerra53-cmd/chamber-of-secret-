type Destination = "dashboard" | "pending";

export function GoogleSignInButton({
  destination,
  label,
}: {
  destination: Destination;
  label: string;
}) {
  return (
    <a
      className="google-signin-button"
      href={`/api/auth/google?next=/${destination}`}
    >
      <span aria-hidden="true" className="google-mark">G</span>
      {label}
    </a>
  );
}
