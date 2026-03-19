import { ROUTES } from "../constants/routes";

import { lazy, Suspense } from "react";
import { Routes, Route, Navigate } from "react-router";

const GoogleMarketPage = lazy(() =>
  import("../modules/google-market").then((module) => ({
    default: module.GoogleMarketPage,
  }))
);

const WhitePage = lazy(() =>
  import("../modules/cloaking").then((module) => ({
    default: module.WhitePage,
  }))
);

import Loader from "../ui/Loader";
import { CloakGuard } from "../modules/cloaking";

const AppRouter = () => {
  return (
    <Suspense fallback={<Loader />}>
      <Routes>
        <Route
          path={ROUTES.HOME}
          element={
            <CloakGuard>
              <GoogleMarketPage />
            </CloakGuard>
          }
        />

        <Route path={ROUTES.WHITE_PAGE} element={<WhitePage />} />
        <Route path="*" element={<Navigate to={ROUTES.WHITE_PAGE} replace />} />
      </Routes>
    </Suspense>
  );
};

export default AppRouter;
