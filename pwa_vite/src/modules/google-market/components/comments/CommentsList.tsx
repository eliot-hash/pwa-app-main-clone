import { useState } from "react";
import { getPWAData } from "../../../../helpers/getPWAData";

import CommentItem from "./CommentItem";

const CommentsList = () => {
  const commentsList = getPWAData("comments").map((comment) => ({ ...comment, type: "user" }));
  const initialCounts = getPWAData("helpfulCounts") ?? [];

  const [helpfulCounts, setHelpfulCounts] = useState<number[]>(
    commentsList.map((_, i) => initialCounts[i] ?? 0)
  );

  const handleVote = (index: number, delta: number) => {
    setHelpfulCounts((prev) => {
      const next = [...prev];
      next[index] = Math.max(0, (next[index] ?? 0) + delta);
      return next;
    });
  };

  return (
    <div className="w-full flex flex-col gap-8 mt-6 pb-10 px-1">
      {commentsList.map((comment, index) => (
        <CommentItem
          key={index}
          index={index}
          {...comment}
          helpfulCount={helpfulCounts[index]}
          onVote={(delta) => handleVote(index, delta)}
        />
      ))}
    </div>
  );
};

export default CommentsList;
