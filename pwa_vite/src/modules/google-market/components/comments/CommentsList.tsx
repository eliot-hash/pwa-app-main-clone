import { VISIBLE_COMMENTS_COUNT } from "../../constants";

import { useState, useCallback, memo } from "react";
import { useMarketData } from "../../hooks";

import CommentItem from "./CommentItem";
import AllReviewsModal from "./AllReviewsModal";

const CommentsList = memo(() => {
  const { comments, name: applicationName, helpfulCounts } = useMarketData();

  const [helpfulVotesCounts, setHelpfulVotesCounts] = useState<number[]>(() =>
    comments.map((_, index) => helpfulCounts[index] ?? 0)
  );

  const [isReviewsModalOpen, setIsReviewsModalOpen] = useState(false);

  const handleVoteOnReview = useCallback((reviewIndex: number, delta: number) => {
    setHelpfulVotesCounts((previousCounts) => {
      const nextCounts = [...previousCounts];

      if (reviewIndex >= 0 && reviewIndex < nextCounts.length) {
        nextCounts[reviewIndex] = Math.max(0, (nextCounts[reviewIndex] ?? 0) + delta);
      }

      return nextCounts;
    });
  }, []);

  const toggleReviewsModal = useCallback((isOpen: boolean) => {
    setIsReviewsModalOpen(isOpen);
  }, []);

  if (comments.length === 0) {
    return null;
  }

  return (
    <div className="w-full">
      <div className="flex flex-col gap-8 mt-6 px-1">
        {comments.slice(0, VISIBLE_COMMENTS_COUNT).map((comment, index) => (
          <CommentItem
            key={`review-${comment.author}-${index}`}
            index={index}
            author={comment.author}
            text={comment.text}
            rating={comment.rating}
            date={comment.date}
            type="user"
            helpfulCount={helpfulVotesCounts[index]}
            onVote={(delta) => handleVoteOnReview(index, delta)}
          />
        ))}
      </div>

      <div className="mt-[30px] flex px-1">
        <button
          onClick={() => toggleReviewsModal(true)}
          className="text-sm font-medium text-emerald-700 rounded-md px-3 py-2 -ml-3 hover:bg-emerald-50/50 active:bg-emerald-100/50 cursor-pointer transition-colors outline-none"
        >
          See all reviews
        </button>
      </div>

      {isReviewsModalOpen && (
        <AllReviewsModal
          onClose={() => toggleReviewsModal(false)}
          helpfulCounts={helpfulVotesCounts}
          onVote={handleVoteOnReview}
          appName={applicationName}
        />
      )}
    </div>
  );
});

CommentsList.displayName = "CommentsList";

export default CommentsList;
