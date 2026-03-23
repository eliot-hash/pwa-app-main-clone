import type { CloackConfigData } from "../types";

export const validateGeo = async (config: CloackConfigData) => {
  if (!config.segments || config.segments.length === 0) return true;

  try {
    const response = await fetch("https://ipapi.co/json/");
    const data = (await response.json()) as { country_code: string };
    const userCountry = data.country_code;

    return config.segments.some((segment) => segment.geo === userCountry);
  } catch (event) {
    console.error("Geo check error:", event);
    return false;
  }
};
