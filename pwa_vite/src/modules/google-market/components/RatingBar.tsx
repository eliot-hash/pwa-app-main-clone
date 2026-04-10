import { GP } from "../constants/colors";

interface RatingBarProps {
  value: number;   // 1–5
  percent: number; // 0–100
}

const RatingBar = ({ value, percent }: RatingBarProps) => (
  <div className="flex items-center gap-2">
    <span style={{ fontSize: "12px", color: GP.textMuted, lineHeight: 1.4 }} className="w-3 text-right shrink-0 font-light">
      {value}
    </span>
    <div className="relative flex-1 h-[10px] rounded-full" style={{ background: GP.barBg }}>
      <div
        className="h-full rounded-full"
        style={{ width: `${percent}%`, background: GP.green }}
      />
    </div>
  </div>
);

export default RatingBar;
