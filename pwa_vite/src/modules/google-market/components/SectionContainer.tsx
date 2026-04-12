import { type ReactNode } from "react";
import { ArrowForwardIcon } from "./MaterialIcons";
import CircleBtn from "./ui/CircleBtn";

interface SectionContainerProps {
  title: string;
  showArrow?: boolean;
  onArrowClick?: () => void;
  headerRight?: ReactNode;
  children: ReactNode;
  contentGap?: number;
  pt?: number;
  pb?: number;
  className?: string;
}

const SectionContainer = ({ title, showArrow, onArrowClick, headerRight, children, contentGap = 16, pt = 24, pb = 24, className }: SectionContainerProps) => {
  return (
    <section style={{ paddingTop: pt, paddingBottom: pb }} className={className}>
      <div className="flex items-center justify-between md:justify-start">
        <h2 style={{ fontSize: "22px" }} className="font-medium text-zinc-900">{title}</h2>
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
      <div style={{ marginTop: contentGap }}>{children}</div>
    </section>
  );
};

export default SectionContainer;
