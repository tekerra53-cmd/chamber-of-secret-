import { getProfileAvatar } from "@/lib/profile-avatars";

export function ProfileAvatar({
  avatarId,
  className = "",
  decorative = false,
}: {
  avatarId: string | null | undefined;
  className?: string;
  decorative?: boolean;
}) {
  const avatar = getProfileAvatar(avatarId);

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      alt={decorative ? "" : `${avatar.name} avatar`}
      className={`profile-avatar ${className}`.trim()}
      height={128}
      src={avatar.src}
      width={128}
    />
  );
}
