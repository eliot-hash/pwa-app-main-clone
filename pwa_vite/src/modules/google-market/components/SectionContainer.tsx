import { type ReactNode } from "react";
import { ArrowForwardIcon } from "./MaterialIcons";
import CircleBtn from "./ui/CircleBtn";

interface SectionContainerProps {
  title: string;
  showArrow?: boolean;
  onArrowClick?: () => void;
  headerRight?: ReactNode;
  children: ReactNode;
}

const SectionContainer = ({ title, showArrow, onArrowClick, headerRight, children }: SectionContainerProps) => {
  return (
    <section className="pt-6 pb-6 space-y-4">
      <div className="flex items-center justify-between md:justify-start">
        <h2 className="text-xl font-medium text-zinc-900">{title}</h2>
        {showArrow && (
          <CircleBtn onClick={onArrowClick ?? (() => {})}>
            <ArrowForwardIcon size={20} className="text-zinc-700" />
          </CircleBtn>
        )}
        {headerRight && (
          <div className="hidden md:flex items-center md:ml-auto">{headerRight}</div>
        )}
      </div>
      {headerRight && <div className="md:hidden">{headerRight}</div>}
      {children}
    </section>
  );
};

export default SectionContainer;
