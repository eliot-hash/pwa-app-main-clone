import { GOOGLE_PLAY } from "../constants/colors";

interface CircularProgressProps {
  strokeWidth?: number;
  strokeColor?: string;
  trackColor?: string;
}

const CircularProgress = ({
  strokeWidth = 4,
  strokeColor = GOOGLE_PLAY.greenDark,
  trackColor = GOOGLE_PLAY.progressTrack,
}: CircularProgressProps) => {
  const radius = 50 - strokeWidth / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference * 0.75;

  return (
    <div className="absolute inset-0 inline-flex items-center justify-center z-[20]">
      <svg className="w-full h-full transform animate-spin" viewBox="0 0 100 100">
        <defs>
          <linearGradient id="grad" x1="0%" x2="100%">
            <stop offset="0%" stopColor={strokeColor} />
            <stop offset="100%" stopColor={strokeColor} />
          </linearGradient>
        </defs>

        {/* TRACK */}
        <circle
          cx={50}
          cy={50}
          r={radius}
          stroke={trackColor}
          strokeWidth={strokeWidth}
          fill="none"
        />

        {/* PROGRESS */}
        <circle
          cx={50}
          cy={50}
          r={radius}
          stroke="url(#grad)"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          fill="none"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
        />
      </svg>
    </div>
  );
};

export default CircularProgress;
