import { classNames } from "../../../utils/classNames";
import { GOOGLE_PLAY } from "../constants/colors";

interface InstallButtonProps {
  label: string;
  onClick?: VoidFunction;
  disabled?: boolean;
  className?: string;
}

const InstallButton = ({ label, onClick, disabled, className }: InstallButtonProps) => {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={classNames(
        "h-9 xl:h-11 sm:max-w-[160px] xl:max-w-[200px] w-full",
        "rounded-lg bg-[rgb(0,135,95)] hover:bg-[rgb(0,115,80)] transition-colors", /* GP.installBg / GP.installHover */
        "text-base xl:text-lg text-white font-medium",
        className
      )}
    >
      {label}
    </button>
  );
};

export default InstallButton;
