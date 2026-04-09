import { getPWAData } from "../../../helpers/getPWAData";

const About = () => {
  const description = getPWAData("description");
  const lastUpdated = getPWAData("lastUpdated");

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3">
        {description.split("\n").map((line, index) => (
          <p key={index} className="text-zinc-600 text-sm leading-relaxed">
            {line}
          </p>
        ))}
      </div>

      {lastUpdated && (
        <p className="text-sm text-zinc-500">
          <span className="font-medium text-zinc-700">Last updated</span>{" "}
          {lastUpdated}
        </p>
      )}
    </div>
  );
};

export default About;
