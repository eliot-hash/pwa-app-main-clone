import { type ReactNode, useCallback } from "react";

import { usePushNotifications } from "../hooks";
import { PushNotificationsContext } from "./PushNotificationsContext";

import SoftPrompt from "../components/SoftPrompt";

interface PushNotificationsContextProviderProps {
  children: ReactNode;
}

const PushNotificationsContextProvider = ({ children }: PushNotificationsContextProviderProps) => {
  const pushNotificationsData = usePushNotifications();
  const { showSoftPrompt, setShowSoftPrompt, confirmSubscribe } = pushNotificationsData;

  const handleDecline = useCallback(() => {
    setShowSoftPrompt(false);
  }, [setShowSoftPrompt]);

  return (
    <PushNotificationsContext.Provider value={pushNotificationsData}>
      {children}
      {showSoftPrompt && <SoftPrompt onAccept={confirmSubscribe} onDecline={handleDecline} />}
    </PushNotificationsContext.Provider>
  );
};

export default PushNotificationsContextProvider;
