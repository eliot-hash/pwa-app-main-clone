import type { VoteType } from "../../types";
import { GOOGLE_PLAY, CLAMP_LINES } from "../../constants";

import { memo, useState, useCallback } from "react";

import { classNames } from "@/utils/classNames";
import { formatDate } from "@/helpers/dateFormatter";

import { MoreVertIcon } from "../ui";
import Stars from "./Stars";
import UserAvatar from "./UserAvatar";
import DeveloperResponse from "./DeveloperResponse";
import VoteButton from "./VoteButton";

interface CommentItemProps {
  type: string;
  author: string;
  text: string;
  rating: number;
  date: string;
  index: number;
  helpfulCount?: number;
  onVote?: (delta: number) => void;
}

const CommentItem = memo(
  ({ type, author, text, rating, date, index, helpfulCount = 0, onVote }: CommentItemProps) => {
    const [isExpanded, setIsExpanded] = useState(false);
    const [currentUserVote, setCurrentUserVote] = useState<VoteType>(null);

    const handleVote = useCallback(
      (nextVote: "yes" | "no") => {
        if (currentUserVote === nextVote) return;

        if (nextVote === "yes") {
          setCurrentUserVote("yes");
          onVote?.(1);
        } else {
          if (currentUserVote === "yes") onVote?.(-1);
          setCurrentUserVote("no");
        }
      },
      [currentUserVote, onVote]
    );

    const toggleTextExpansion = useCallback(() => {
      setIsExpanded((previousState) => !previousState);
    }, []);

    if (type !== "user") {
      return <DeveloperResponse date={date} description={text} />;
    }

    const isLongComment = text.split(" ").length > 30;
    const formattedDate = formatDate(date) || "Recently";

    return (
      <div className="flex flex-col gap-2 w-full animate-in fade-in slide-in-from-bottom-2 duration-300">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <UserAvatar name={author} userIndex={index} />

            <span className="text-sm font-normal" style={{ color: GOOGLE_PLAY.textMuted }}>
              {author}
            </span>
          </div>

          <button
            aria-label="Review options"
            className="w-10 h-10 flex items-center justify-center rounded-full transition-colors shrink-0 cursor-pointer hover:bg-zinc-100 active:scale-90 outline-none"
          >
            <MoreVertIcon size={20} className="text-zinc-400" />
          </button>
        </div>

        <div className="flex items-center gap-2">
          <Stars size={12} className="gap-0.5" rating={rating} />

          <span className="text-xs font-light" style={{ color: GOOGLE_PLAY.textMuted }}>
            {formattedDate}
          </span>
        </div>

        <p
          className={classNames(
            "text-sm font-light leading-relaxed mb-1",
            !isExpanded && isLongComment ? `line-clamp-${CLAMP_LINES}` : ""
          )}
          style={{ color: GOOGLE_PLAY.textMuted }}
        >
          {text}
        </p>

        {isLongComment && (
          <button
            onClick={toggleTextExpansion}
            className="text-sm font-medium text-zinc-500 hover:text-zinc-800 text-left cursor-pointer w-fit transition-colors mb-2 outline-none"
          >
            {isExpanded ? "Show less" : "Show more"}
          </button>
        )}

        {helpfulCount > 0 && (
          <p className="text-xs font-light mb-2" style={{ color: GOOGLE_PLAY.textMuted }}>
            {helpfulCount} {helpfulCount === 1 ? "person" : "people"} found this helpful
          </p>
        )}

        <div className="flex items-center gap-8 mt-1">
          <span className="text-xs font-light" style={{ color: GOOGLE_PLAY.textMuted }}>
            Did you find this helpful?
          </span>

          <div className="flex gap-2">
            <VoteButton
              label="Yes"
              width={54}
              isSelected={currentUserVote === "yes"}
              onClick={() => handleVote("yes")}
            />

            <VoteButton
              label="No"
              width={50}
              isSelected={currentUserVote === "no"}
              onClick={() => handleVote("no")}
            />
          </div>
        </div>
      </div>
    );
  }
);

CommentItem.displayName = "CommentItem";

export default CommentItem;
