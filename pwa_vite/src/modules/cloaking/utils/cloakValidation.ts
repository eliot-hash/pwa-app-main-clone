import type { CloackConfigData } from "../types";

// import { validateGeo } from "./validateGeo";

export const cloakValidation = async (config: CloackConfigData): Promise<boolean> => {
  if (!config) return true;

  // const isGeoValid = await validateGeo(config);
  // if (!isGeoValid) return false;

  return true;
};
