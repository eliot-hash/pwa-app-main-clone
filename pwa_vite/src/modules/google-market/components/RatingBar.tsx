import { GOOGLE_PLAY } from "../constants/colors";

interface RatingBarProps {
  value: number;
  percent: number;
}

const RatingBar = ({ value, percent }: RatingBarProps) => (
  <div className="flex items-center gap-2">
    <span style={{ fontSize: "12px", color: GOOGLE_PLAY.textMuted, lineHeight: 1.4 }} className="w-3 text-right shrink-0 font-light">
      {value}
    </span>
    <div className="relative flex-1 h-[10px] rounded-full" style={{ background: GOOGLE_PLAY.barBg }}>
      <div
        className="h-full rounded-full"
        style={{ width: `${percent}%`, background: GOOGLE_PLAY.green }}
      />
    </div>
  </div>
);

export default RatingBar;
