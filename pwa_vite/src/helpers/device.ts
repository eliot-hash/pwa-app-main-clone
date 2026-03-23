export const isAndroidDevice = (): boolean => {
  if (typeof window === "undefined" || typeof navigator === "undefined") return false;

  return (
    /Android/i.test(navigator.userAgent) ||
    (/Linux/i.test(navigator.userAgent) && (navigator.maxTouchPoints || 0) > 0)
  );
};

export const isIOSDevice = (): boolean => {
  if (typeof window === "undefined" || typeof navigator === "undefined") return false;

  return /iPad|iPhone|iPod/.test(navigator.userAgent);
};
