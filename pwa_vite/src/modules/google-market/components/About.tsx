import { useMemo } from "react";
import { getPWAData } from "../../../helpers/getPWAData";

const About = () => {
  const description = getPWAData("description") || "";

  const sections = useMemo(() => {
    const parts = description.split(/\s\s+/).filter(Boolean);

    return parts.map((part) => {
      const splitMatch = part.match(/(\p{Ll})\s+(\p{Lu})/u);

      if (splitMatch && splitMatch.index !== undefined) {
        const splitIndex = splitMatch.index + 1;

        return {
          header: part.slice(0, splitIndex).trim(),
          body: part.slice(splitIndex).trim(),
        };
      }

      return {
        header: "",
        body: part.trim(),
      };
    });
  }, [description]);

  return (
    <div className="flex flex-col gap-4 mb-10">
      {sections.map((section, index) => (
        <p key={index} className="text-[15px] text-zinc-600 leading-relaxed whitespace-pre-wrap">
          {section.header + " " + section.body}
        </p>
      ))}
    </div>
  );
};

export default About;
