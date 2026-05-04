import type { ModalView } from "../../types";

import { useState, useEffect, useRef, memo, useCallback } from "react";
import { useMarketData } from "../../hooks";

import { Modal } from "../ui";
import AboutModalHeader from "./AboutModalHeader";
import AboutModalAboutView from "./AboutModalAboutView";
import AboutModalPermissionsView from "./AboutModalPermissionsView";
import AboutModalPermissionsFooter from "./AboutModalPermissionsFooter";

interface AboutModalProps {
  onClose: () => void;
}

const AboutModal = memo(({ onClose }: AboutModalProps) => {
  const { name, iconUrl } = useMarketData();

  const [activeView, setActiveView] = useState<ModalView>("about");
  const [isScrolled, setIsScrolled] = useState(false);
  const [isNotAtBottom, setIsNotAtBottom] = useState(false);
  const scrollContainerReference = useRef<HTMLDivElement>(null);

  // Lock body scroll
  useEffect(() => {
    const originalOverflow = window.getComputedStyle(document.body).overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = originalOverflow;
    };
  }, []);

  // Reset scroll and check bottom state on view change
  useEffect(() => {
    const containerElement = scrollContainerReference.current;
    if (!containerElement) return;

    containerElement.scrollTop = 0;
    setIsScrolled(false);

    const animationFrameHandle = requestAnimationFrame(() => {
      setIsNotAtBottom(containerElement.scrollHeight > containerElement.clientHeight + 5);
    });

    return () => cancelAnimationFrame(animationFrameHandle);
  }, [activeView]);

  const handleScroll = useCallback((event: React.UIEvent<HTMLDivElement>) => {
    const targetElement = event.currentTarget;
    setIsScrolled(targetElement.scrollTop > 5);
    setIsNotAtBottom(
      targetElement.scrollTop + targetElement.clientHeight < targetElement.scrollHeight - 5
    );
  }, []);

  const handleSwitchToPermissions = useCallback(() => setActiveView("permissions"), []);
  const handleBackToAbout = useCallback(() => setActiveView("about"), []);

  return (
    <Modal
      onClose={onClose}
      className="w-full h-full md:w-[720px] md:h-[720px] max-w-none md:max-w-4xl flex flex-col overflow-hidden rounded-none md:rounded-lg"
    >
      <AboutModalHeader name={name} iconUrl={iconUrl} isScrolled={isScrolled} onClose={onClose} />

      <div
        ref={scrollContainerReference}
        onScroll={handleScroll}
        className="overflow-y-auto flex-1 min-h-0 px-6 py-5 bg-white"
      >
        {activeView === "about" ? (
          <AboutModalAboutView onShowPermissions={handleSwitchToPermissions} />
        ) : (
          <AboutModalPermissionsView onBack={handleBackToAbout} />
        )}
      </div>

      {activeView === "permissions" && (
        <AboutModalPermissionsFooter appName={name} hasScrollableContent={isNotAtBottom} />
      )}
    </Modal>
  );
});

AboutModal.displayName = "AboutModal";

export default AboutModal;
