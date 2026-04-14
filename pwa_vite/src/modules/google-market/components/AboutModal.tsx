import { useState, useEffect, useRef } from "react";

import { getPWAData } from "../../../helpers/getPWAData";
import Modal from "./ui/Modal";
import AboutModalHeader from "./AboutModalHeader";
import AboutModalAboutView from "./AboutModalAboutView";
import AboutModalPermissionsView from "./AboutModalPermissionsView";
import AboutModalPermissionsFooter from "./AboutModalPermissionsFooter";
import type { AboutModalProps, ModalView } from "../types/components";

const AboutModal = ({ onClose }: AboutModalProps) => {
  const [view, setView] = useState<ModalView>("about");
  const [scrolled, setScrolled] = useState(false);
  const [notAtBottom, setNotAtBottom] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  const name = getPWAData("name");

  useEffect(() => {
    const orig = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = orig || "";
    };
  }, []);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTop = 0;
    setScrolled(false);
    requestAnimationFrame(() => {
      setNotAtBottom(el.scrollHeight > el.clientHeight + 1);
    });
  }, [view]);

  const handleScroll = (e: React.UIEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    setScrolled(el.scrollTop > 0);
    setNotAtBottom(el.scrollTop + el.clientHeight < el.scrollHeight - 1);
  };

  return (
    <Modal
      onClose={onClose}
      className="max-w-[400px] md:max-w-[720px] flex flex-col max-h-[90vh] md:h-[720px] overflow-hidden"
    >
      <AboutModalHeader
        name={name}
        iconUrl={getPWAData("iconUrl") ?? ""}
        scrolled={scrolled}
        onClose={onClose}
      />

      <div
        ref={scrollRef}
        onScroll={handleScroll}
        className="overflow-y-auto flex-1 min-h-0 px-6 py-5"
      >
        {view === "about" ? (
          <AboutModalAboutView onShowPermissions={() => setView("permissions")} />
        ) : (
          <AboutModalPermissionsView onBack={() => setView("about")} />
        )}
      </div>

      {view === "permissions" && (
        <AboutModalPermissionsFooter appName={name} hasScroll={notAtBottom} />
      )}
    </Modal>
  );
};

export default AboutModal;
