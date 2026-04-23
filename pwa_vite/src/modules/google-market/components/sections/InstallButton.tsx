import { memo } from "react";
import { classNames } from "@/utils/classNames";

interface InstallButtonProps {
  label: string;
  onClick?: () => void;
  isDisabled?: boolean;
  className?: string;
}

const InstallButton = memo(
  ({ label, onClick, isDisabled = false, className = "" }: InstallButtonProps) => {
    return (
      <button
        onClick={onClick}
        disabled={isDisabled}
        className={classNames(
          "h-9 xl:h-11 sm:max-w-[160px] xl:max-w-[200px] w-full",
          "rounded-lg bg-[rgb(0,135,95)] hover:bg-[rgb(0,115,80)] active:bg-[rgb(0,100,70)] transition-colors",
          "text-base xl:text-lg text-white font-medium",
          "disabled:opacity-50 disabled:cursor-not-allowed",
          className
        )}
      >
        {label}
      </button>
    );
  }
);

InstallButton.displayName = "InstallButton";

export default InstallButton;
