import { lazy, Suspense, useState, useCallback, useMemo } from "react";

import { useIsPWA } from "../../../hooks/useIsPWA";
import { getPWAData } from "../../../helpers/getPWAData";
import { GOOGLE_PLAY } from "../constants/colors";

import Loader from "../../../ui/Loader";
import Description from "../components/Description";
import SectionContainer from "../components/SectionContainer";
import About from "../components/About";
import TagsList from "../components/TagsList";
import DataSafetyList from "../components/DataSafetyList";
import AboutModal from "../components/AboutModal";
import RatingsVerifiedBadge from "../components/RatingsVerifiedBadge";
import Footer from "../components/footer/Footer";

const ImageSlider = lazy(() => import("../components/ImageSlider"));
const ExpandedGallery = lazy(() => import("../components/ExpandedGallery"));
const Reviews = lazy(() => import("../components/Reviews"));
const CommentsList = lazy(() => import("../components/comments/CommentsList"));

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
      <div className="md:min-h-[380px] pb-[70px] md:pb-[80px]">
        <Description />
      </div>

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
          pb={6}
          className="md:!pb-[26px]"
        >
          <div className="flex flex-col gap-[30px]">
            <About />
            <TagsList />
          </div>
        </SectionContainer>

        <SectionContainer title="Data safety" showArrow>
          <div className="flex flex-col gap-4">
            <p style={{ fontSize: "14px", color: GOOGLE_PLAY.textMuted, fontWeight: 300 }}>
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
          pb={36}
        >
          <Suspense fallback={null}>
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
