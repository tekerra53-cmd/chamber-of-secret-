export const profileAvatars = [
  { id: "avatar-01", name: "The Crown", src: "/avatars/avatar-01.svg" },
  { id: "avatar-02", name: "Raven Keeper", src: "/avatars/avatar-02.svg" },
  { id: "avatar-03", name: "Moon Oracle", src: "/avatars/avatar-03.svg" },
  { id: "avatar-04", name: "Rose Knight", src: "/avatars/avatar-04.svg" },
  { id: "avatar-05", name: "Frost Warden", src: "/avatars/avatar-05.svg" },
  { id: "avatar-06", name: "Serpent Sage", src: "/avatars/avatar-06.svg" },
  { id: "avatar-07", name: "Veiled Phantom", src: "/avatars/avatar-07.svg" },
  { id: "avatar-08", name: "Nightblade", src: "/avatars/avatar-08.svg" },
  { id: "avatar-09", name: "Blood Mage", src: "/avatars/avatar-09.svg" },
  { id: "avatar-10", name: "Sun Heir", src: "/avatars/avatar-10.svg" },
] as const;

export function getProfileAvatar(avatarId: string | null | undefined) {
  return profileAvatars.find((avatar) => avatar.id === avatarId) ?? profileAvatars[0];
}
