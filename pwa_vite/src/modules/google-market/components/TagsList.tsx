import { classNames } from "../../../utils/classNames";
import { getPWAData } from "../../../helpers/getPWAData";
import { GOOGLE_PLAY } from "../constants/colors";

const TagsList = () => {
  const tagsList = getPWAData("tags");

  return (
    <div className="flex flex-wrap gap-3">
      {tagsList?.map(({ text }, index) => (
        <p
          key={index}
          style={{
            height: "32px",
            borderRadius: "16px",
            fontWeight: 500,
            fontSize: "14px",
            color: GOOGLE_PLAY.textMuted,
          }}
          className={classNames(
            "flex items-center justify-between",
            "font-medium capitalize",
            "px-6 border border-zinc-300",
            "cursor-pointer hover:bg-[rgb(245,245,245)] transition-colors"
          )}
        >
          {text}
        </p>
      ))}
    </div>
  );
};

export default TagsList;
