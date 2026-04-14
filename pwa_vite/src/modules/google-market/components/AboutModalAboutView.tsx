import { getPWAData } from "../../../helpers/getPWAData";
import { formatCount } from "../../../helpers/numbersHelper";
import DetailItem from "./DetailItem";

interface AboutModalAboutViewProps {
  onShowPermissions: () => void;
}

const AboutModalAboutView = ({ onShowPermissions }: AboutModalAboutViewProps) => {
  const description = getPWAData("description");
  const lastUpdated = getPWAData("lastUpdated");
  const ageLimit = getPWAData("ageLimit");
  const ageLimitLabel = getPWAData("ageLimitLabel");
  const author = getPWAData("author");
  const installCount = getPWAData("installCount");

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-3">
        {description.split("\n").map((line, i) => (
          <p key={i} className="text-sm text-zinc-600 leading-relaxed">
            {line}
          </p>
        ))}
      </div>

      <hr className="border-zinc-200" />

      <div className="grid grid-cols-2 gap-x-8 gap-y-5">
        <DetailItem label="Version" value="1.0.0" />
        <DetailItem label="Last updated" value={lastUpdated ?? "—"} />
        <DetailItem label="Required Android" value="7.1 and above" />
        <DetailItem label="Downloads" value={`${formatCount(installCount)}`} />
        <DetailItem label="In-app purchases" value="From $0.99 to $99.99 per item" />
        <DetailItem
          label="Age rating"
          value={`${ageLimit}${ageLimitLabel} · Parental supervision required`}
        />
        <div className="flex flex-col gap-1">
          <span className="text-xs text-zinc-500">Permissions</span>
          <button
            onClick={onShowPermissions}
            className="text-sm text-emerald-600 hover:underline text-left cursor-pointer w-fit"
          >
            View details
          </button>
        </div>
        <DetailItem label="Interactive elements" value="In-app purchases" />
        <DetailItem label="Released" value="Jul 28, 2023" />
        <DetailItem label="Developer" value={author ?? "—"} />
      </div>

      <hr className="border-zinc-200" />
    </div>
  );
};

export default AboutModalAboutView;
