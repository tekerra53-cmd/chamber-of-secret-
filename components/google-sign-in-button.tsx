export function GoogleSignInButton({
  label,
}: {
  label: string;
}) {
  return (
    <a
      className="google-signin-button"
      href="/api/auth/google"
    >
      <span aria-hidden="true" className="google-mark">G</span>
      {label}
    </a>
  );
}
