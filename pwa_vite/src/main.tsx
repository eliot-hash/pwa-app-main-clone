import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router";

import type { BeforeInstallPromptEvent } from "@/types/global";
import { redirectOnLaunch } from "@/modules/event-tracking";
import { initPushInStandaloneMode } from "@/modules/notifications/helpers/initPushInStandaloneMode";

import { EventTrackerContextProvider } from "@/modules/event-tracking";
import { PWAInstallContextProvider } from "@/modules/pwa-installation";
import { PushNotificationsContextProvider } from "./modules/notifications";

import { registerSW } from "virtual:pwa-register";

import App from "@/App";
import "@/index.css";
import "react-toastify/dist/ReactToastify.css";

registerSW({ immediate: true });

window.deferredPrompt = null;

window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();

  window.deferredPrompt = event as BeforeInstallPromptEvent;
  const readyEvent = new CustomEvent("pwa-prompt-ready");

  window.dispatchEvent(readyEvent);
  console.log("PWA Install Event captured globally");
});

const rootElement = document.getElementById("root");

if (rootElement) {
  const root = createRoot(rootElement);

  root.render(
    <StrictMode>
      <BrowserRouter>
        <EventTrackerContextProvider>
          <PWAInstallContextProvider>
            <PushNotificationsContextProvider>
              <App />
            </PushNotificationsContextProvider>
          </PWAInstallContextProvider>
        </EventTrackerContextProvider>
      </BrowserRouter>
    </StrictMode>
  );
}

redirectOnLaunch();
initPushInStandaloneMode();
