import type { CloakValidationStatus } from "../types";
import { ROUTES } from "../../../constants/routes";

import { type ReactNode, useState, useEffect, Fragment } from "react";
import { Navigate } from "react-router";

import { cloakValidation } from "../utils";
import { getPWAData } from "../../../helpers/getPWAData";

import Loader from "../../../ui/Loader";

interface CloakGuardProps {
  children: ReactNode;
}

const CloakGuard = ({ children }: CloakGuardProps) => {
  const [status, setStatus] = useState<CloakValidationStatus>("loading");
  const config = getPWAData("cloak");

  useEffect(() => {
    const checkAccess = async () => {
      const isAllowed = await cloakValidation(config);
      setStatus(isAllowed ? "allowed" : "blocked");
    };

    checkAccess();
  }, [config]);

  if (status === "loading") {
    return <Loader />;
  }

  if (status === "blocked") {
    return <Navigate to={ROUTES.WHITE_PAGE} replace />;
  }

  return <Fragment>{children}</Fragment>;
};

export default CloakGuard;
