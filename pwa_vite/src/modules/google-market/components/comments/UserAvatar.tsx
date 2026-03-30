import { memo } from "react";

const AVATAR_COLORS = [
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
  index: number;
}

const UserAvatar = memo(({ name, index }: UserAvatarProps) => {
  const initial = name.charAt(0).toUpperCase();
  const colorClass = AVATAR_COLORS[index % AVATAR_COLORS.length];

  return (
    <div
      className={`w-10 h-10 min-w-10 rounded-full flex items-center justify-center text-white font-semibold text-lg shadow-sm ${colorClass}`}
    >
      {initial}
    </div>
  );
});

export default UserAvatar;
