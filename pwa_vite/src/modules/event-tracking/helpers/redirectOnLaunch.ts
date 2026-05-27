import { FIRST_VISITE_PWA_KEY, SESSION_ID_KEY } from "../constants/storage";
import { checkIfStandalone } from "../../../helpers/checkIfStandalone";
import { loadData, saveData } from "./idbStorage";
import { getQueryTail } from "./getQueryTail";
import { getPWAData } from "../../../helpers/getPWAData";
import { postFirstOpen } from "../api/events";
import { initPushInStandaloneMode } from "../../notifications/helpers/initPushInStandaloneMode";

const tryRedirect = async () => {
  try {
    if (checkIfStandalone()) await handleRedirect();
  } catch (error) {
    console.error("[Redirect] Error:", error);
  }
};

export const redirectOnLaunch = () => {
  if (typeof window === "undefined") return;

  const standalone = window.matchMedia("(display-mode: standalone)");

  const urlParams = new URLSearchParams(window.location.search);
  const deeplink = urlParams.get("deeplink");

  if (deeplink) {
    if (checkIfStandalone()) {
      handleRedirect(deeplink);
    } else {
      window.location.href = deeplink;
    }

    return;
  }

  window.addEventListener("pageshow", tryRedirect);

  standalone.addEventListener("change", async (event) => {
    if (event.matches) {
      console.log("[Redirect] Enter standalone (PWA)");
      await tryRedirect();
    }
  });
};

const handleRedirect = async (overrideUrl?: string) => {
  await initPushInStandaloneMode();

  const destinationUrl = getPWAData("destinationUrl");
  const productUrl = getPWAData("productUrl");

  const firstVisitRaw = await loadData(FIRST_VISITE_PWA_KEY);
  const firstVisit = !firstVisitRaw;

  if (firstVisit) {
    await saveData(FIRST_VISITE_PWA_KEY, "visited");
  }

  const baseURL = overrideUrl || (firstVisit ? destinationUrl : productUrl);
  const finalURL = new URL(baseURL, window.location.origin);

  const queryTail = await getQueryTail();

  if (firstVisit && queryTail && !overrideUrl) {
    const sessionID = await loadData(SESSION_ID_KEY);

    try {
      await postFirstOpen(sessionID);
    } catch (error) {
      console.error("[Redirect] postFirstOpen error:", error);
    }

    finalURL.search = queryTail;
  }

  let iframe = document.getElementById("pwa-app-iframe") as HTMLIFrameElement | null;

  if (!iframe) {
    iframe = document.createElement("iframe");
    iframe.id = "pwa-app-iframe";
    iframe.style.position = "fixed";
    iframe.style.top = "0";
    iframe.style.left = "0";
    iframe.style.width = "100%";
    iframe.style.height = "100%";
    iframe.style.border = "none";
    iframe.style.zIndex = "999999";
    iframe.style.backgroundColor = "#ffffff";
    iframe.allow = "camera; microphone; geolocation; autoplay; fullscreen";

    const rootElement = document.getElementById("root");
    if (rootElement) {
      rootElement.style.display = "none";
    }

    document.body.appendChild(iframe);
  }

  iframe.src = finalURL.toString();
};
