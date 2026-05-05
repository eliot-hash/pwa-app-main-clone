import { createContext, useContext } from "react";
import { usePushNotifications } from "../hooks";

type PushNotificationsContextType = ReturnType<typeof usePushNotifications>;

export const PushNotificationsContext = createContext<PushNotificationsContextType | undefined>(
  undefined
);

export const usePushNotificationsContext = () => {
  const context = useContext(PushNotificationsContext);

  if (context === undefined) {
    throw new Error("usePushNotificationsContext must be used within a PushNotificationsProvider");
  }

  return context;
};
