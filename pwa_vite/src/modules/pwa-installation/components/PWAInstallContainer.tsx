import { useState, useEffect } from "react";
import { useIsWebView } from "../../../hooks/useIsWebView";
import { usePWAInstallContext } from "../context/PWAInstallContext";

import { getQueryTail } from "../../../modules/event-tracking";
import { redirectFromWebView } from "../../../helpers/redirectFromWebView";

import { InstallButton } from "../../../modules/google-market";

const PWAInstallContainer = () => {
  const { promptInstall, isInstalling, isInstalled } = usePWAInstallContext();
  const { isWebView } = useIsWebView();
  const [appUrl, setAppUrl] = useState<string>("");

  useEffect(() => {
    getQueryTail().then((query) => {
      setAppUrl(`${window.location.origin}/${query}&data=from-browser`);
    });
  }, []);

  const handleInstall = () => (isWebView ? redirectFromWebView() : promptInstall());

  const handleOpenPWA = () => appUrl && window.open(appUrl, "_blank", "noopener");

  const DebugInfo = () => (
    <div className="absolute bottom-0 text-[10px] opacity-30 mt-4 text-center break-all px-2 w-full pb-2">
      UA: {navigator.userAgent} | isWV: {isWebView ? "yes" : "no"}
    </div>
  );

  if (isInstalling) {
    return (
      <>
        <div className="h-9 xl:h-11 sm:max-w-[160px] xl:max-w-[200px] w-full mt-6 md:mt-10" />
        <DebugInfo />
      </>
    );
  }

  if (isInstalled) {
    return (
      <>
        <InstallButton label="Open" onClick={handleOpenPWA} />
        <DebugInfo />
      </>
    );
  }

  return (
    <>
      <InstallButton label="Install" onClick={handleInstall} />
      <DebugInfo />
    </>
  );
};

export default PWAInstallContainer;
