import { memo, useState } from "react";

import Stars from "./Stars";
import UserAvatar from "./UserAvatar";
import DeveloperResponse from "./DeveloperResponse";
import { MoreVertIcon } from "../MaterialIcons";
import { classNames } from "../../../../utils/classNames";
import { formatDate } from "../../../../helpers/dateFormatter";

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

const CLAMP_LINES = 4;

type Vote = "yes" | "no" | null;

const VoteButton = ({
  label,
  width,
  selected,
  onClick,
}: {
  label: string;
  width: number;
  selected: boolean;
  onClick: () => void;
}) => (
  <button
    onClick={onClick}
    style={{ width }}
    className={classNames(
      "h-[22px] rounded-full border text-sm font-light text-center transition-colors outline-none cursor-pointer",
      selected
        ? "border-transparent bg-[rgb(230,243,239)] text-emerald-700 focus:bg-[rgb(189,199,196)]"
        : "border-zinc-300 text-zinc-700 hover:bg-[rgb(245,245,245)]"
    )}
  >
    {label}
  </button>
);

const CommentItem = memo(({ type, author, text, rating, date, index, helpfulCount, onVote }: CommentItemProps) => {
  const [expanded, setExpanded] = useState(false);
  const [vote, setVote] = useState<Vote>(null);

  if (type !== "user") {
    return <DeveloperResponse date={date} description={text} />;
  }

  const isLong = text.split(" ").length > 30;

  const handleVote = (next: "yes" | "no") => {
    if (vote === next) return; // repeated click — no change
    if (next === "yes") {
      setVote("yes");
      onVote?.(1);
    } else {
      // next === "no"
      if (vote === "yes") onVote?.(-1); // cancel the +1
      setVote("no");
    }
  };

  return (
    <div className="flex flex-col gap-2">
      {/* Author row */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <UserAvatar name={author} index={index} />
          <span className="font-light text-zinc-800 text-sm">{author}</span>
        </div>
        <button
          aria-label="More options"
          className="w-12 h-12 flex items-center justify-center rounded-full hover:bg-[rgb(245,245,245)] transition-colors shrink-0 cursor-pointer"
        >
          <MoreVertIcon size={20} className="text-zinc-500" />
        </button>
      </div>

      {/* Stars + date row */}
      <div className="flex items-center gap-2">
        <Stars size={12} className="gap-0.5" rating={rating} />
        <span className="font-light text-xs text-zinc-500">{formatDate(date) || "2 days ago"}</span>
      </div>

      {/* Comment text */}
      <p
        className={classNames(
          "font-light text-zinc-700 text-sm leading-relaxed",
          !expanded && isLong ? `line-clamp-${CLAMP_LINES}` : ""
        )}
      >
        {text}
      </p>

      {/* More / Less */}
      {isLong && (
        <button
          onClick={() => setExpanded((v) => !v)}
          className="text-sm font-medium text-zinc-500 hover:text-zinc-700 text-left cursor-pointer w-fit"
        >
          {expanded ? "Less" : "More"}
        </button>
      )}

      {/* Helpful count */}
      {helpfulCount !== undefined && helpfulCount > 0 && (
        <p className="font-light text-sm text-zinc-500">
          {helpfulCount} {helpfulCount === 1 ? "person" : "people"} found this review helpful
        </p>
      )}

      {/* Did you find this helpful? */}
      <div className="flex items-center gap-4">
        <span className="font-light text-sm text-zinc-500">Did you find this helpful?</span>
        <div className="flex gap-2">
          <VoteButton label="Yes" width={54} selected={vote === "yes"} onClick={() => handleVote("yes")} />
          <VoteButton label="No" width={50} selected={vote === "no"} onClick={() => handleVote("no")} />
        </div>
      </div>
    </div>
  );
});

export default CommentItem;
