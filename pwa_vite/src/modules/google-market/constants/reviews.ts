import type { ReviewsData } from "../types";

export const reviews: ReviewsData = {
  rating: 4.8,
  reviews: "499 reviews",
  percentA: 81,
  percentB: 14,
  percentC: 4,
  percentD: 1,
  percentE: 0,
};

export const SORT_OPTIONS = [
  { value: "relevant", label: "Most relevant" },
  { value: "newest", label: "Newest" },
  { value: "rating", label: "Rating" },
];

export const STAR_OPTIONS = [
  { value: "all", label: "Star rating" },
  { value: "1", label: "1-star" },
  { value: "2", label: "2-star" },
  { value: "3", label: "3-star" },
  { value: "4", label: "4-star" },
  { value: "5", label: "5-star" },
];
