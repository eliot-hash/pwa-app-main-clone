import { useState, useRef, useEffect } from "react";

import { getPWAData } from "../../../../helpers/getPWAData";
import { GOOGLE_PLAY } from "../../constants/colors";
import Modal from "../ui/Modal";
import SmartImage from "../SmartImage";
import CircleBtn from "../ui/CircleBtn";
import { CloseIcon } from "../MaterialIcons";
import CommentItem from "./CommentItem";
import ReviewFilterDropdown from "./ReviewFilterDropdown";
import { DEVICE_OPTIONS, SORT_OPTIONS, STAR_OPTIONS } from "../../constants/reviewFilters";
import type { DeviceValue, SortValue, StarValue } from "../../types/comments";

interface AllReviewsModalProps {
  onClose: () => void;
  helpfulCounts: number[];
  onVote: (index: number, delta: number) => void;
}

const AllReviewsModal = ({ onClose, helpfulCounts, onVote }: AllReviewsModalProps) => {
  const [device, setDevice] = useState<DeviceValue>("phone");
  const [sort, setSort] = useState<SortValue>("relevant");
  const [starFilter, setStarFilter] = useState<StarValue>("all");
  const [scrolled, setScrolled] = useState(false);

  const scrollRef = useRef<HTMLDivElement>(null);
  const name = getPWAData("name");
  const iconUrl = getPWAData("iconUrl") ?? "";

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const rawComments: any[] = getPWAData("comments").map((c: any, i: number) => ({
    ...c,
    type: "user",
    _idx: i,
  }));

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let filtered: any[] =
    starFilter === "all"
      ? rawComments
      : rawComments.filter((c) => Math.floor(c.rating) === Number(starFilter));

  // Sort
  if (sort === "newest") {
    filtered = [...filtered].sort(
      (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
    );
  } else if (sort === "rating") {
    filtered = [...filtered].sort((a, b) => b.rating - a.rating);
  }

  const handleScroll = (e: React.UIEvent<HTMLDivElement>) => {
    setScrolled(e.currentTarget.scrollTop > 0);
  };

  useEffect(() => {
    const orig = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = orig || "";
    };
  }, []);

  return (
    <Modal onClose={onClose} className="w-[398px] md:w-[720px] h-[720px] overflow-hidden">
      <div ref={scrollRef} onScroll={handleScroll} className="h-full overflow-y-auto">
        <div
          className={`sticky top-0 z-10 bg-white transition-shadow duration-200 ${
            scrolled ? "shadow-[0_1px_4px_rgba(0,0,0,0.12)]" : ""
          }`}
        >
          <div className="flex items-center gap-3 px-8 py-6">
            <div className="w-12 h-12 rounded-lg overflow-hidden bg-zinc-100 shrink-0">
              <SmartImage
                src={iconUrl}
                alt={name}
                width={48}
                height={48}
                className="w-full h-full object-cover"
              />
            </div>
            <div className="flex-1 min-w-0">
              <p
                style={{ fontSize: "22px", color: GOOGLE_PLAY.textDark }}
                className="font-medium truncate"
              >
                {name}
              </p>
              <p style={{ fontSize: "14px", color: GOOGLE_PLAY.textMuted, fontWeight: 300 }}>
                Ratings and reviews
              </p>
            </div>
            <CircleBtn onClick={onClose}>
              <CloseIcon size={20} className="text-zinc-700" />
            </CircleBtn>
          </div>
        </div>

        <div className="px-8 pb-5">
          <div className="flex flex-wrap gap-3">
            <ReviewFilterDropdown
              options={DEVICE_OPTIONS}
              value={device}
              onChange={(v) => setDevice(v as DeviceValue)}
              showIcon
              alwaysActive
              scrollContainerRef={scrollRef}
            />
            <ReviewFilterDropdown
              options={SORT_OPTIONS}
              value={sort}
              onChange={(v) => setSort(v as SortValue)}
              alwaysActive
              scrollContainerRef={scrollRef}
            />
            <div className="w-full md:w-auto">
              <ReviewFilterDropdown
                options={STAR_OPTIONS}
                value={starFilter}
                onChange={(v) => setStarFilter(v as StarValue)}
                scrollContainerRef={scrollRef}
              />
            </div>
          </div>
          {filtered.length > 0 ? (
            <div className="flex flex-col mt-3">
              {filtered.map((comment, i) => (
                <div
                  key={comment.id ?? comment._idx}
                  className={i === 0 ? "pb-[15px]" : "py-[15px]"}
                  style={i === 0 ? undefined : { borderTop: "1px solid rgb(232, 234, 237)" }}
                >
                  <CommentItem
                    index={comment._idx}
                    {...comment}
                    helpfulCount={helpfulCounts[comment._idx]}
                    onVote={(delta: number) => onVote(comment._idx, delta)}
                  />
                </div>
              ))}
            </div>
          ) : (
            <p style={{ fontSize: "14px", color: GOOGLE_PLAY.textMuted }}>
              No reviews match the selected filter.
            </p>
          )}
        </div>
      </div>
    </Modal>
  );
};

export default AllReviewsModal;
