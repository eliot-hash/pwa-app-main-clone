import { memo, useState } from "react";

import Stars from "./Stars";
import UserAvatar from "./UserAvatar";
import DeveloperResponse from "./DeveloperResponse";
import VoteButton from "./VoteButton";
import { MoreVertIcon } from "../MaterialIcons";
import { classNames } from "../../../../utils/classNames";
import { formatDate } from "../../../../helpers/dateFormatter";
import { GOOGLE_PLAY } from "../../constants/colors";
import { CLAMP_LINES } from "../../constants/comments";
import type { CommentItemProps } from "../../types/components";
import type { Vote } from "../../types/comments";

const CommentItem = memo(
  ({ type, author, text, rating, date, index, helpfulCount, onVote }: CommentItemProps) => {
    const [expanded, setExpanded] = useState(false);
    const [vote, setVote] = useState<Vote>(null);

    if (type !== "user") {
      return <DeveloperResponse date={date} description={text} />;
    }

    const isLong = text.split(" ").length > 30;

    const handleVote = (next: "yes" | "no") => {
      if (vote === next) return;
      if (next === "yes") {
        setVote("yes");
        onVote?.(1);
      } else {
        if (vote === "yes") onVote?.(-1);
        setVote("no");
      }
    };

    return (
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <UserAvatar name={author} index={index} />
            <span style={{ fontSize: "14px", color: GOOGLE_PLAY.textMuted }}>{author}</span>
          </div>
          <button
            aria-label="More options"
            className="w-12 h-12 flex items-center justify-center rounded-full transition-colors shrink-0 cursor-pointer hover:bg-[rgb(245,245,245)]"
          >
            <MoreVertIcon size={24} className="text-zinc-500" />
          </button>
        </div>

        <div className="flex items-center gap-2">
          <Stars size={12} className="gap-0.5" rating={rating} />
          <span style={{ fontSize: "12px", color: GOOGLE_PLAY.textMuted }}>
            {formatDate(date) || "2 days ago"}
          </span>
        </div>

        <p
          className={classNames(!expanded && isLong ? `line-clamp-${CLAMP_LINES}` : "")}
          style={{
            fontSize: "14px",
            color: GOOGLE_PLAY.textMuted,
            lineHeight: 1.5,
            marginBottom: "4px",
            fontWeight: 300,
          }}
        >
          {text}
        </p>

        {isLong && (
          <button
            onClick={() => setExpanded((v) => !v)}
            className="text-sm font-medium text-zinc-500 hover:text-zinc-700 text-left cursor-pointer w-fit"
          >
            {expanded ? "Less" : "More"}
          </button>
        )}

        {helpfulCount !== undefined && helpfulCount > 0 && (
          <p style={{ fontSize: "12px", color: GOOGLE_PLAY.textMuted, marginBottom: "8px" }}>
            {helpfulCount} {helpfulCount === 1 ? "person" : "people"} found this review helpful
          </p>
        )}

        <div className="flex items-center gap-8">
          <span style={{ fontSize: "12px", color: GOOGLE_PLAY.textMuted }}>
            Did you find this helpful?
          </span>
          <div className="flex gap-2">
            <VoteButton
              label="Yes"
              width={54}
              selected={vote === "yes"}
              onClick={() => handleVote("yes")}
            />
            <VoteButton
              label="No"
              width={50}
              selected={vote === "no"}
              onClick={() => handleVote("no")}
            />
          </div>
        </div>
      </div>
    );
  }
);

export default CommentItem;
