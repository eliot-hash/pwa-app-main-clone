import { useState, useRef, useCallback } from "react";

export const ANIMATION_DURATION_IN_MS = 7 * 1000;

const useInstallProgress = () => {
  const [isInstalling, setIsInstalling] = useState<boolean>(false);
  const isInitiatedRef = useRef<boolean>(false);

  const startProgress = useCallback(() => {
    isInitiatedRef.current = true;
    setIsInstalling(true);
  }, []);

  const stopProgress = useCallback(async () => {
    const delay = isInitiatedRef.current ? ANIMATION_DURATION_IN_MS : 0;

    return new Promise<void>((resolve) => {
      setTimeout(() => {
        setIsInstalling(false);
        isInitiatedRef.current = false;
        resolve();
      }, delay);
    });
  }, []);

  return {
    isInstalling,
    startProgress,
    stopProgress,
  };
};

export default useInstallProgress;
