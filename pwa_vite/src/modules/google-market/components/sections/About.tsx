import { GOOGLE_PLAY } from "../../constants";

import { memo } from "react";
import { useMarketData } from "../../hooks";

const About = memo(() => {
  const { description, lastUpdated } = useMarketData();

  const descriptionLines = description ? description.split("\n") : [];

  return (
    <div className="flex flex-col gap-[30px]">
      <div className="flex flex-col gap-[14px]">
        {descriptionLines.length > 0 ? (
          descriptionLines.map((line: string, index: number) => (
            <p
              key={`description-line-${index}`}
              style={{ fontSize: "14px", color: GOOGLE_PLAY.textMuted }}
              className="leading-relaxed font-light"
            >
              {line}
            </p>
          ))
        ) : (
          <p className="text-sm font-light italic" style={{ color: GOOGLE_PLAY.textMuted }}>
            No description available.
          </p>
        )}
      </div>

      {lastUpdated && (
        <div className="flex flex-col gap-1.5">
          <span className="text-sm font-medium text-zinc-800">Updated on</span>
          <span className="text-sm font-light text-zinc-500">{lastUpdated}</span>
        </div>
      )}
    </div>
  );
});

About.displayName = "About";

export default About;
