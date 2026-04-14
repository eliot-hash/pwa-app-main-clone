import { ArrowForwardIcon } from "./MaterialIcons";
import CircleBtn from "./ui/CircleBtn";
import type { SectionContainerProps } from "../types/components";
import { GOOGLE_PLAY } from "../constants/colors";

const SectionContainer = ({
  title,
  showArrow,
  onArrowClick,
  headerRight,
  children,
  contentGap = 16,
  pt = 24,
  pb = 24,
  className,
}: SectionContainerProps) => {
  return (
    <section style={{ paddingTop: pt, paddingBottom: pb }} className={className}>
      <div className="flex items-center justify-between md:justify-start">
        <h2
          style={{ color: GOOGLE_PLAY.textDark }}
          className="text-[18px] md:text-[22px] font-medium"
        >
          {title}
        </h2>
        {showArrow && (
          <CircleBtn onClick={onArrowClick ?? (() => {})}>
            <ArrowForwardIcon size={20} className="text-zinc-700" />
          </CircleBtn>
        )}
        {headerRight && <div className="hidden md:flex items-center md:ml-auto">{headerRight}</div>}
      </div>
      {headerRight && <div className="md:hidden">{headerRight}</div>}
      <div style={{ marginTop: contentGap }}>{children}</div>
    </section>
  );
};

export default SectionContainer;
