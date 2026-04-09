import { type ReactNode } from "react";
import { ArrowForwardIcon } from "./MaterialIcons";

interface SectionContainerProps {
  title: string;
  showArrow?: boolean;
  onArrowClick?: () => void;
  children: ReactNode;
}

const SectionContainer = ({ title, showArrow, onArrowClick, children }: SectionContainerProps) => {
  return (
    <section className="pt-6 pb-6 space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-medium text-zinc-900">{title}</h2>
        {showArrow && (
          <button onClick={onArrowClick} className="w-12 h-12 flex items-center justify-center rounded-full transition-colors hover:bg-[rgb(245,245,245)] cursor-pointer shrink-0">
            <ArrowForwardIcon size={20} className="text-zinc-700" />
          </button>
        )}
      </div>
      {children}
    </section>
  );
};

export default SectionContainer;
