import { type ReactNode } from "react";

import { usePushNotifications } from "../hooks";
import { PushNotificationsContext } from "./PushNotificationsContext";

import SoftPrompt from "../components/SoftPrompt";

interface PushNotificationsContextProviderProps {
  children: ReactNode;
}

const PushNotificationsContextProvider = ({ children }: PushNotificationsContextProviderProps) => {
  const pushNotificationsData = usePushNotifications();
  const { showSoftPrompt, setShowSoftPrompt, confirmSubscribe } = pushNotificationsData;

  return (
    <PushNotificationsContext.Provider value={pushNotificationsData}>
      {children}
      {showSoftPrompt && (
        <SoftPrompt onAccept={confirmSubscribe} onDecline={() => setShowSoftPrompt(false)} />
      )}
    </PushNotificationsContext.Provider>
  );
};

export default PushNotificationsContextProvider;
