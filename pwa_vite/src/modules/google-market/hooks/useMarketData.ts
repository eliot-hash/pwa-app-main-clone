import { useMemo } from "react";
import { getPWAData } from "@/helpers/getPWAData";
import {
  reviews as mockReviews,
  comments as mockComments,
  tags as mockTags,
  DESCRIPTION as mockDescription,
  GALLERY_IMAGES as mockGallery,
} from "../constants";

export const useMarketData = () => {
  const pwaData = useMemo(() => getPWAData(), []);

  const marketData = useMemo(() => {
    const fallbackComments = mockComments.map((comment) => ({
      author: comment.fullName,
      text: comment.text,
      rating: 5,
      date: comment.date,
    }));

    const fallbackTags = mockTags.map((tag) => ({ text: tag }));

    return {
      name: pwaData.name || "App",
      author: pwaData.author || "Developer",
      description: pwaData.description || mockDescription,
      tags: pwaData.tags && pwaData.tags.length > 0 ? pwaData.tags : fallbackTags,

      iconUrl: pwaData.iconUrl || "/placeholder.webp",
      galleryUrls:
        pwaData.galleryUrls && pwaData.galleryUrls.length > 0 ? pwaData.galleryUrls : mockGallery,

      rating: pwaData.rating || mockReviews.rating.toString(),

      reviewsCount: pwaData.reviewsCount || parseInt(mockReviews.reviews) || 0,
      reviewsCountLabel: pwaData.reviewsCountLabel || "reviews",

      installCount: pwaData.installCount || 0,
      installCountLabel: pwaData.installCountLabel || "downloads",

      ageLimit: pwaData.ageLimit || 3,
      ageLimitLabel: pwaData.ageLimitLabel || "+",

      adsText: pwaData.adsText || "",
      category: pwaData.category || "Application",

      comments:
        pwaData.comments && pwaData.comments.length > 0 ? pwaData.comments : fallbackComments,
      helpfulCounts: pwaData.helpfulCounts || [],

      lastUpdated: pwaData.lastUpdated || new Date().toLocaleDateString(),
    };
  }, [pwaData]);

  return marketData;
};

export type MarketData = ReturnType<typeof useMarketData>;
