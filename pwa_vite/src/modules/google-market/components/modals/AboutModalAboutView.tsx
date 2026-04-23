import { memo } from "react";

import { formatCount } from "@/helpers/numbersHelper";
import { useMarketData } from "../../hooks";

import AboutModalDetailItem from "./AboutModalDetailItem";

interface AboutModalAboutViewProps {
  onShowPermissions: () => void;
}

const AboutModalAboutView = memo(({ onShowPermissions }: AboutModalAboutViewProps) => {
  const { description, lastUpdated, ageLimit, ageLimitLabel, author, installCount } =
    useMarketData();

  const descriptionLines = description ? description.split("\n") : [];

  return (
    <div className="flex flex-col gap-6 animate-in fade-in slide-in-from-bottom-2 duration-300">
      <div className="flex flex-col gap-4">
        {descriptionLines.map((line, index) => (
          <p
            key={`description-line-${index}`}
            className="text-sm text-zinc-600 leading-relaxed font-light"
          >
            {line}
          </p>
        ))}
      </div>

      <hr className="border-zinc-100" />

      <div className="grid grid-cols-2 gap-x-8 gap-y-6">
        <AboutModalDetailItem label="Version" value="1.0.0" />
        <AboutModalDetailItem label="Last updated" value={lastUpdated || "Recently"} />
        <AboutModalDetailItem label="Required Android" value="7.1 and above" />
        <AboutModalDetailItem label="Downloads" value={`${formatCount(installCount)}+`} />
        <AboutModalDetailItem label="In-app purchases" value="From $0.99 to $99.99 per item" />
        <AboutModalDetailItem
          label="Age rating"
          value={`${ageLimit}${ageLimitLabel} · Parental supervision recommended`}
        />

        <div className="flex flex-col gap-1">
          <span className="text-xs text-zinc-500 font-light">Permissions</span>

          <button
            onClick={onShowPermissions}
            className="text-sm text-emerald-700 hover:underline text-left cursor-pointer w-fit font-medium transition-all"
          >
            View details
          </button>
        </div>

        <AboutModalDetailItem label="Interactive elements" value="In-app purchases" />
        <AboutModalDetailItem label="Released" value="Jul 28, 2023" />
        <AboutModalDetailItem label="Developer" value={author || "—"} />
      </div>

      <hr className="border-zinc-100" />
    </div>
  );
});

AboutModalAboutView.displayName = "AboutModalAboutView";

export default AboutModalAboutView;
