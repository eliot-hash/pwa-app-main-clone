import { type ReactNode } from "react";

import { usePushNotifications } from "../hooks";
import { PushNotificationsContext } from "./PushNotificationsContext";

interface PushNotificationsContextProviderProps {
  children: ReactNode;
}

const PushNotificationsContextProvider = ({ children }: PushNotificationsContextProviderProps) => {
  const pushNotificationsData = usePushNotifications();

  return (
    <PushNotificationsContext.Provider value={pushNotificationsData}>
      {children}
    </PushNotificationsContext.Provider>
  );
};

export default PushNotificationsContextProvider;
