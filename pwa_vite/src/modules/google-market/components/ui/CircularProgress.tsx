import { GOOGLE_PLAY } from "../../constants";

import { memo } from "react";

interface CircularProgressProps {
  strokeWidth?: number;
  strokeColor?: string;
  trackColor?: string;
}

const CircularProgress = memo(
  ({
    strokeWidth = 4,
    strokeColor = GOOGLE_PLAY.greenDark,
    trackColor = GOOGLE_PLAY.progressTrack,
  }: CircularProgressProps) => {
    const radius = 50 - strokeWidth / 2;
    const circumference = 2 * Math.PI * radius;
    const strokeOffset = circumference * 0.75;

    return (
      <div className="absolute inset-0 inline-flex items-center justify-center z-[20]">
        <svg className="w-full h-full transform animate-spin" viewBox="0 0 100 100">
          <defs>
            <linearGradient id="circular-progress-gradient" x1="0%" x2="100%">
              <stop offset="0%" stopColor={strokeColor} />
              <stop offset="100%" stopColor={strokeColor} />
            </linearGradient>
          </defs>

          {/* Track circle */}
          <circle
            cx={50}
            cy={50}
            r={radius}
            stroke={trackColor}
            strokeWidth={strokeWidth}
            fill="none"
          />

          {/* Active progress circle */}
          <circle
            cx={50}
            cy={50}
            r={radius}
            stroke="url(#circular-progress-gradient)"
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            fill="none"
            strokeDasharray={circumference}
            strokeDashoffset={strokeOffset}
          />
        </svg>
      </div>
    );
  }
);

CircularProgress.displayName = "CircularProgress";

export default CircularProgress;
