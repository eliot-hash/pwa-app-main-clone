import { memo } from "react";

const AVATAR_BACKGROUND_COLORS = [
  "bg-blue-500",
  "bg-red-500",
  "bg-amber-500",
  "bg-emerald-500",
  "bg-violet-500",
  "bg-rose-500",
  "bg-cyan-500",
];

interface UserAvatarProps {
  name: string;
  userIndex: number;
}

const UserAvatar = memo(({ name, userIndex }: UserAvatarProps) => {
  const nameInitial = name.charAt(0).toUpperCase();
  const avatarColorClass = AVATAR_BACKGROUND_COLORS[userIndex % AVATAR_BACKGROUND_COLORS.length];

  return (
    <div
      className={`w-8 h-8 min-w-8 rounded-full flex items-center justify-center text-white font-semibold text-sm shadow-sm ${avatarColorClass}`}
      aria-hidden="true"
    >
      {nameInitial}
    </div>
  );
});

UserAvatar.displayName = "UserAvatar";

export default UserAvatar;
