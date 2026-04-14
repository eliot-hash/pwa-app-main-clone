import { getPWAData } from "../../../helpers/getPWAData";
import { GOOGLE_PLAY } from "../constants/colors";

const About = () => {
  const description = getPWAData("description");
  const lastUpdated = getPWAData("lastUpdated");

  return (
    <div className="flex flex-col gap-[30px]">
      <div className="flex flex-col gap-[14px]">
        {description.split("\n").map((line, index) => (
          <p
            key={index}
            style={{ fontSize: "14px", color: GOOGLE_PLAY.textMuted, fontWeight: 300 }}
            className="leading-relaxed"
          >
            {line}
          </p>
        ))}
      </div>

      {lastUpdated && (
        <div className="flex flex-col" style={{ gap: "6px" }}>
          <span style={{ fontSize: "14px" }} className="font-medium text-zinc-700">
            Updated on
          </span>
          <span style={{ fontSize: "14px" }} className="font-light text-zinc-500">
            {lastUpdated}
          </span>
        </div>
      )}
    </div>
  );
};

export default About;
