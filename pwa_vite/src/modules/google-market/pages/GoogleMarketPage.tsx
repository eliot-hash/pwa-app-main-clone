import { lazy, Suspense, useState, useCallback, useMemo } from "react";
import { Info } from "lucide-react";

import { useIsPWA } from "../../../hooks/useIsPWA";
import { getPWAData } from "../../../helpers/getPWAData";

import Loader from "../../../ui/Loader";
import Description from "../components/Description";
import SectionContainer from "../components/SectionContainer";
import About from "../components/About";
import TagsList from "../components/TagsList";
import DataSafetyList from "../components/DataSafetyList";
import AboutModal from "../components/AboutModal";

const ImageSlider = lazy(() => import("../components/ImageSlider"));
const ExpandedGallery = lazy(() => import("../components/ExpandedGallery"));
const Reviews = lazy(() => import("../components/Reviews"));
const CommentsList = lazy(() => import("../components/comments/CommentsList"));

const RatingsVerifiedBadge = () => {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="flex items-center gap-1 text-xs text-zinc-500 shrink-0 cursor-pointer hover:text-zinc-700 transition-colors"
      >
        Ratings and reviews are verified
        <Info size={14} className="text-zinc-400" />
      </button>

      {open && (
        <div
          className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/40"
          onClick={() => setOpen(false)}
        >
          <div
            className="bg-white rounded-lg shadow-2xl w-full max-w-md mx-4 px-8 py-7"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-lg font-semibold text-zinc-900 mb-4">About ratings and reviews</h3>
            <p className="text-sm text-zinc-600 leading-relaxed mb-8">
              Ratings are based on recent reviews from people in your region who use the same type
              of device that you use. Reviews are provided by people with a verified Google Account
              based on their experience with apps they have downloaded.
            </p>
            <div className="flex items-center justify-end gap-6">
              <span className="text-sm font-medium text-zinc-400 cursor-not-allowed select-none px-3 py-2">
                Learn more
              </span>
              <button
                onClick={() => setOpen(false)}
                className="text-sm font-medium text-emerald-600 rounded-lg px-3 py-2 -mr-3 hover:bg-[rgb(240,250,254)] cursor-pointer"
              >
                Got it
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

const Divider = () => <hr className="border-zinc-200" />;

const GoogleMarketPage = () => {
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [aboutModalOpen, setAboutModalOpen] = useState(false);
  const images = useMemo(() => getPWAData("galleryUrls") ?? [], []);

  const { isPWA } = useIsPWA();

  const handleOpenGallery = useCallback((image: string) => {
    setSelectedImage(image);
  }, []);

  const handleCloseGallery = useCallback(() => setSelectedImage(null), []);

  if (isPWA) return <Loader />;

  return (
    <main className="max-w-[1296px] w-full mx-auto px-6 py-6 md:px-10 md:py-10 relative">
      {/* Header: full width, 380px tall, logo positioned absolute top-right */}
      <div className="md:min-h-[380px] mb-20 md:mb-10">
        <Description />
      </div>

      {/* Content column: 860px wide */}
      <div className="max-w-[860px]">
        <Suspense fallback={<div className="w-full h-[204px] md:h-[296px]" />}>
          <ImageSlider images={images} onSelectImage={handleOpenGallery} />
        </Suspense>

        {selectedImage && (
          <Suspense fallback={null}>
            <ExpandedGallery
              images={images}
              selectedImage={selectedImage}
              onClose={handleCloseGallery}
            />
          </Suspense>
        )}

        {aboutModalOpen && <AboutModal onClose={() => setAboutModalOpen(false)} />}

        <SectionContainer
          title="About this app"
          showArrow
          onArrowClick={() => setAboutModalOpen(true)}
        >
          <About />
          <TagsList />
        </SectionContainer>

        <SectionContainer title="Data safety" showArrow>
          <p className="text-zinc-600 text-sm">
            Safety starts with understanding how developers collect and share your data. Data
            privacy and security practices may vary based on your use, region, and age. The
            developer provided this information and may update it over time.
          </p>
          <DataSafetyList />
        </SectionContainer>

        <Divider />

        <SectionContainer title="Ratings and reviews" showArrow>
          <RatingsVerifiedBadge />
          <Suspense fallback={null}>
            <Reviews />
          </Suspense>
        </SectionContainer>

        <Suspense fallback={null}>
          <CommentsList />
        </Suspense>
      </div>
    </main>
  );
};

export default GoogleMarketPage;
