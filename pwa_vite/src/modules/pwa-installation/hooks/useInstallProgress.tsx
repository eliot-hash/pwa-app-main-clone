import { useState } from "react";

const useInstallProgress = () => {
  const [isInstalling, setIsInstalling] = useState<boolean>(false);

  const startProgress = () => {
    setIsInstalling(true);
  };

  const stopProgress = () => {
    setIsInstalling(false);
  };

  return {
    isInstalling,
    startProgress,
    stopProgress,
  };
};

export default useInstallProgress;
