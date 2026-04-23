import { GOOGLE_PLAY } from "../../constants";

import { memo } from "react";
import { useMarketData } from "../../hooks";

import { classNames } from "@/utils/classNames";

const TagsList = memo(() => {
  const { tags } = useMarketData();

  if (!tags || tags.length === 0) return null;

  return (
    <div className="flex flex-wrap gap-2.5">
      {tags.map(({ text }, index) => (
        <span
          key={`tag-${text}-${index}`}
          style={{
            height: "32px",
            color: GOOGLE_PLAY.textMuted,
          }}
          className={classNames(
            "inline-flex items-center justify-center",
            "px-5 border border-zinc-200 rounded-full",
            "text-sm font-medium capitalize",
            "cursor-pointer hover:bg-zinc-50 active:bg-zinc-100 transition-colors"
          )}
        >
          {text}
        </span>
      ))}
    </div>
  );
});

TagsList.displayName = "TagsList";

export default TagsList;
