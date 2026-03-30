import { memo } from "react";
import { getPWAData } from "../../../../helpers/getPWAData";

import CommentItem from "./CommentItem";

const CommentsList = memo(() => {
  const commentsList = getPWAData("comments").map((comment) => ({ ...comment, type: "user" }));

  return (
    <div className="w-full flex flex-col gap-10 mt-16 pb-10 px-1">
      {commentsList.map((comment, index) => (
        <CommentItem key={index} index={index} {...comment} />
      ))}
    </div>
  );
});

export default CommentsList;
