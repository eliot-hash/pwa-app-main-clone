import { GOOGLE_PLAY } from "../constants";

import { lazy, Suspense, useState, useCallback } from "react";

import { useIsPWA } from "@/hooks/useIsPWA";
import { useMarketData } from "../hooks";

import { Loader } from "@/ui";
import {
  Description,
  SectionContainer,
  About,
  TagsList,
  DataSafetyList,
  AboutModal,
  RatingsVerifiedBadge,
  Footer,
} from "../components";

const ImageSlider = lazy(() => import("../components/gallery/ImageSlider"));
const ExpandedGallery = lazy(() => import("../components/gallery/ExpandedGallery"));
const Reviews = lazy(() => import("../components/sections/Reviews"));
const CommentsList = lazy(() => import("../components/comments/CommentsList"));

const GoogleMarketPage = () => {
  const { galleryUrls } = useMarketData();
  const { isPWA } = useIsPWA();

  const [selectedGalleryImage, setSelectedGalleryImage] = useState<string | null>(null);
  const [isAboutModalOpen, setIsAboutModalOpen] = useState(false);

  const handleOpenExpandedGallery = useCallback((image: string) => {
    setSelectedGalleryImage(image);
  }, []);

  const handleCloseExpandedGallery = useCallback(() => {
    setSelectedGalleryImage(null);
  }, []);

  const toggleAboutModal = useCallback((isOpen: boolean) => {
    setIsAboutModalOpen(isOpen);
  }, []);

  if (isPWA) return <Loader />;

  return (
    <main className="max-w-[1296px] w-full mx-auto p-6 md:p-10 2xl:p-0 2xl:pt-10 relative">
      <div className="md:min-h-[380px] pb-[70px] md:pb-[80px] 2xl:pb-0">
        <Description />
      </div>

      <div className="max-w-[860px]">
        <Suspense
          fallback={
            <div className="w-full h-[204px] md:h-[296px] bg-zinc-50 animate-pulse rounded-lg" />
          }
        >
          <ImageSlider images={galleryUrls} onSelectImage={handleOpenExpandedGallery} />
        </Suspense>

        {selectedGalleryImage && (
          <Suspense fallback={null}>
            <ExpandedGallery
              images={galleryUrls}
              selectedImage={selectedGalleryImage}
              onClose={handleCloseExpandedGallery}
            />
          </Suspense>
        )}

        {isAboutModalOpen && <AboutModal onClose={() => toggleAboutModal(false)} />}

        <SectionContainer
          title="About this app"
          showArrow
          onArrowClick={() => toggleAboutModal(true)}
          paddingBottom={24}
          className="md:!pb-[26px]"
        >
          <div className="flex flex-col gap-[30px]">
            <About />
            <TagsList />
          </div>
        </SectionContainer>

        <SectionContainer title="Data safety" showArrow>
          <div className="flex flex-col gap-4">
            <p className="font-light" style={{ fontSize: "14px", color: GOOGLE_PLAY.textMuted }}>
              Safety starts with understanding how developers collect and share your data. Data
              privacy and security practices may vary based on your use, region, and age. The
              developer provided this information and may update it over time.
            </p>
            <DataSafetyList />
          </div>
        </SectionContainer>

        <SectionContainer
          title="Ratings and reviews"
          showArrow
          headerRight={<RatingsVerifiedBadge />}
          contentGap={32}
          paddingBottom={36}
        >
          <Suspense
            fallback={
              <div className="h-40 flex items-center justify-center">
                <Loader />
              </div>
            }
          >
            <Reviews />
          </Suspense>
        </SectionContainer>

        <Suspense fallback={null}>
          <CommentsList />
        </Suspense>

        <Footer />
      </div>
    </main>
  );
};

export default GoogleMarketPage;
