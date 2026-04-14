import { useState } from "react";
import { getPWAData } from "../../../../helpers/getPWAData";

import CommentItem from "./CommentItem";
import AllReviewsModal from "./AllReviewsModal";

const VISIBLE_COUNT = 3;

const CommentsList = () => {
  const commentsList = getPWAData("comments").map((comment) => ({ ...comment, type: "user" }));
  const initialCounts = getPWAData("helpfulCounts") ?? [];

  const [helpfulCounts, setHelpfulCounts] = useState<number[]>(
    commentsList.map((_, i) => initialCounts[i] ?? 0)
  );
  const [modalOpen, setModalOpen] = useState(false);

  const handleVote = (index: number, delta: number) => {
    setHelpfulCounts((prev) => {
      const next = [...prev];
      next[index] = Math.max(0, (next[index] ?? 0) + delta);
      return next;
    });
  };

  return (
    <>
      <div className="w-full flex flex-col gap-8 mt-6 px-1">
        {commentsList.slice(0, VISIBLE_COUNT).map((comment, index) => (
          <CommentItem
            key={index}
            index={index}
            {...comment}
            helpfulCount={helpfulCounts[index]}
            onVote={(delta) => handleVote(index, delta)}
          />
        ))}
      </div>

      <div style={{ marginTop: "30px" }} className="flex pb-10 px-1">
        <button
          onClick={() => setModalOpen(true)}
          className="text-sm font-medium text-emerald-600 rounded-md px-3 py-2 -ml-3 hover:bg-[rgb(247,250,254)] cursor-pointer transition-colors" /* GOOGLE_PLAY.hoverBlue */
        >
          See all reviews
        </button>
      </div>

      {modalOpen && (
        <AllReviewsModal
          onClose={() => setModalOpen(false)}
          helpfulCounts={helpfulCounts}
          onVote={handleVote}
        />
      )}
    </>
  );
};

export default CommentsList;
