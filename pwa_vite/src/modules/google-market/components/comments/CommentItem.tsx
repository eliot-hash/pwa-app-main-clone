import { memo } from "react";

import Stars from "./Stars";
import UserAvatar from "./UserAvatar";
import DeveloperResponse from "./DeveloperResponse";
import { classNames } from "../../../../utils/classNames";

interface CommentItemProps {
  type: string;
  full_name: string;
  description: string;
  rating: number;
  date: string;
  index: number;
}

const CommentItem = memo(
  ({ type, full_name, description, rating, date, index }: CommentItemProps) => {
    if (type !== "user") {
      return <DeveloperResponse date={date} description={description} />;
    }

    return (
      <div className="flex flex-col">
        <div className="flex gap-4">
          <UserAvatar name={full_name} index={index} />

          <div className="flex flex-col flex-1">
            <div className="flex items-center justify-between mb-0.5">
              <span className="font-medium text-zinc-800 text-sm">{full_name}</span>
              <span className="text-xs text-zinc-400 font-normal">{date || "2 days ago"}</span>
            </div>

            <div className="flex items-center gap-2 mb-2">
              <Stars size={10} className="gap-0.5" rating={rating} />
            </div>

            <p className="text-zinc-600 text-[13.5px] leading-relaxed line-clamp-4">
              {description}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-6 mt-4 ml-14">
          <span className="text-[11px] text-zinc-500 font-medium cursor-pointer hover:text-zinc-800 transition-colors">
            Was this helpful?
          </span>

          <div className="flex gap-3">
            <button
              className={classNames(
                "px-3 py-1 rounded-full border border-zinc-200",
                "text-[11px] text-zinc-600",
                "hover:bg-zinc-50 transition-colors",
                "cursor-pointer"
              )}
            >
              Yes
            </button>

            <button
              className={classNames(
                "px-3 py-1 rounded-full border border-zinc-200",
                "text-[11px] text-zinc-600",
                "hover:bg-zinc-50 transition-colors",
                "cursor-pointer"
              )}
            >
              No
            </button>
          </div>
        </div>
      </div>
    );
  }
);

export default CommentItem;
