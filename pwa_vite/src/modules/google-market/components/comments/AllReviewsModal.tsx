import { GOOGLE_PLAY, SORT_OPTIONS, STAR_OPTIONS } from "../../constants";
import type { DeviceValue, SortValue, StarValue } from "../../types";

import { useState, useRef, useEffect, memo, useMemo, useCallback } from "react";
import { useMarketData } from "../../hooks";
import { classNames } from "@/utils/classNames";

import {
  Modal,
  SmartImage,
  IconButton,
  CloseIcon,
  PhoneAndroidIcon,
  LaptopIcon,
  TabletAndroidIcon,
} from "../ui";
import CommentItem from "./CommentItem";
import ReviewFilterDropdown from "./ReviewFilterDropdown";

const DEVICE_OPTIONS = [
  { value: "phone", label: "Phone", icon: <PhoneAndroidIcon size={14} /> },
  { value: "chromebook", label: "Chromebook", icon: <LaptopIcon size={14} /> },
  { value: "tablet", label: "Tablet", icon: <TabletAndroidIcon size={14} /> },
];

interface AllReviewsModalProps {
  onClose: () => void;
  helpfulCounts: number[];
  onVote: (index: number, delta: number) => void;
  appName?: string;
}

const AllReviewsModal = memo(
  ({ onClose, helpfulCounts, onVote, appName: propAppName }: AllReviewsModalProps) => {
    const { name: dataAppName, iconUrl, comments } = useMarketData();
    const appName = propAppName || dataAppName;

    const [deviceFilter, setDeviceFilter] = useState<DeviceValue>("phone");
    const [sortFilter, setSortFilter] = useState<SortValue>("relevant");
    const [starFilter, setStarFilter] = useState<StarValue>("all");
    const [isScrolled, setIsScrolled] = useState(false);

    const scrollContainerRef = useRef<HTMLDivElement>(null);

    const preparedComments = useMemo(() => {
      return comments.map((comment, index) => ({
        ...comment,
        type: "user",
        _index: index,
      }));
    }, [comments]);

    const filteredComments = useMemo(() => {
      let result =
        starFilter === "all"
          ? preparedComments
          : preparedComments.filter((comment) => Math.floor(comment.rating) === Number(starFilter));

      if (sortFilter === "newest") {
        result = [...result].sort((a, b) => {
          return new Date(b.date).getTime() - new Date(a.date).getTime();
        });
      } else if (sortFilter === "rating") {
        result = [...result].sort((a, b) => b.rating - a.rating);
      }

      return result;
    }, [preparedComments, starFilter, sortFilter]);

    const handleScroll = useCallback((event: React.UIEvent<HTMLDivElement>) => {
      setIsScrolled(event.currentTarget.scrollTop > 5);
    }, []);

    useEffect(() => {
      const originalOverflow = window.getComputedStyle(document.body).overflow;
      document.body.style.overflow = "hidden";

      return () => {
        document.body.style.overflow = originalOverflow;
      };
    }, []);

    return (
      <Modal
        onClose={onClose}
        className="w-full h-full md:w-[720px] md:h-[720px] max-w-none md:max-w-4xl overflow-hidden rounded-none md:rounded-lg"
      >
        <div
          ref={scrollContainerRef}
          onScroll={handleScroll}
          className="h-full overflow-y-auto bg-white"
        >
          <div
            className={classNames(
              "sticky top-0 z-20 bg-white transition-shadow duration-300",
              isScrolled ? "shadow-md" : ""
            )}
          >
            <div className="flex items-center gap-3 px-6 md:px-8 py-4 md:py-6">
              <div className="w-10 h-10 md:w-12 md:h-12 rounded-lg overflow-hidden bg-zinc-100 shrink-0">
                <SmartImage
                  src={iconUrl}
                  alt={appName}
                  width={48}
                  height={48}
                  className="w-full h-full object-cover"
                />
              </div>

              <div className="flex-1 min-w-0">
                <h3
                  style={{ fontSize: "20px", color: GOOGLE_PLAY.textDark }}
                  className="font-medium truncate leading-tight"
                >
                  {appName}
                </h3>

                <p className="text-xs font-light" style={{ color: GOOGLE_PLAY.textMuted }}>
                  Ratings and reviews
                </p>
              </div>

              <IconButton onClick={onClose} ariaLabel="Close reviews">
                <CloseIcon size={20} className="text-zinc-600" />
              </IconButton>
            </div>
          </div>

          <div className="px-6 md:px-8 pb-10">
            <div className="flex flex-wrap gap-2 md:gap-3 py-4">
              <ReviewFilterDropdown
                options={DEVICE_OPTIONS}
                value={deviceFilter}
                onChange={(value) => setDeviceFilter(value as DeviceValue)}
                showIcon
                alwaysActive
                scrollContainerRef={scrollContainerRef}
              />

              <ReviewFilterDropdown
                options={SORT_OPTIONS}
                value={sortFilter}
                onChange={(value) => setSortFilter(value as SortValue)}
                alwaysActive
                scrollContainerRef={scrollContainerRef}
              />

              <div className="w-full md:w-auto">
                <ReviewFilterDropdown
                  options={STAR_OPTIONS}
                  value={starFilter}
                  onChange={(value) => setStarFilter(value as StarValue)}
                  scrollContainerRef={scrollContainerRef}
                />
              </div>
            </div>

            {filteredComments.length > 0 ? (
              <div className="flex flex-col mt-4">
                {filteredComments.map((comment) => (
                  <div
                    key={`${comment.author}-${comment._index}`}
                    className="py-6 border-t border-zinc-100 first:border-t-0 first:pt-0"
                  >
                    <CommentItem
                      index={comment._index}
                      author={comment.author}
                      text={comment.text}
                      rating={comment.rating}
                      date={comment.date}
                      type="user"
                      helpfulCount={helpfulCounts[comment._index]}
                      onVote={(delta: number) => onVote(comment._index, delta)}
                    />
                  </div>
                ))}
              </div>
            ) : (
              <div className="py-20 text-center">
                <p style={{ color: GOOGLE_PLAY.textMuted }} className="text-sm font-light">
                  No reviews match the selected filters.
                </p>
              </div>
            )}
          </div>
        </div>
      </Modal>
    );
  }
);

AllReviewsModal.displayName = "AllReviewsModal";

export default AllReviewsModal;
