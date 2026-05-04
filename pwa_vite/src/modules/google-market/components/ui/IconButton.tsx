import { memo, type ReactNode } from "react";

interface IconButtonProps {
  onClick?: (event: React.MouseEvent<HTMLButtonElement>) => void;
  children: ReactNode;
  className?: string;
  ariaLabel?: string;
}

const IconButton = memo(({ onClick, children, className = "", ariaLabel }: IconButtonProps) => (
  <button
    onClick={onClick}
    aria-label={ariaLabel}
    className={`w-12 h-12 flex items-center justify-center rounded-full hover:bg-zinc-100 active:bg-zinc-200 transition-colors cursor-pointer shrink-0 outline-none ${className}`}
  >
    {children}
  </button>
));

IconButton.displayName = "IconButton";

export default IconButton;
