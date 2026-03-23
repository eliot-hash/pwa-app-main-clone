import { useState, useEffect } from "react";
import { useIsWebView } from "../../../hooks/useIsWebView";
import { usePWAInstallContext } from "../context/PWAInstallContext";

import { getQueryTail } from "../../../modules/event-tracking";
import { redirectFromWebView } from "../../../helpers/redirectFromWebView";
import { isAndroidDevice } from "../../../helpers/device";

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

  const handleInstall = async () => {
    if (isWebView) {
      redirectFromWebView();
      return;
    }

    const success = await promptInstall();

    // Fallback: if we couldn't show the install prompt
    // We check for Android explicitly, OR devices spoofing Linux desktop (like Xiaomi pads in desktop mode) with touch screens
    if (!success && isAndroidDevice()) {
      redirectFromWebView();
    }
  };

  const handleOpenPWA = () => appUrl && window.open(appUrl, "_blank", "noopener");

  if (isInstalling) {
    return <div className="h-9 xl:h-11 sm:max-w-[160px] xl:max-w-[200px] w-full mt-6 md:mt-10" />;
  }

  if (isInstalled) {
    return <InstallButton label="Open" onClick={handleOpenPWA} />;
  }

  return <InstallButton label="Install" onClick={handleInstall} />;
};

export default PWAInstallContainer;
