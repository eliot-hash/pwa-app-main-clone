import { Fragment, useEffect } from "react";
import { ToastContainer } from "react-toastify";
import { useIsWebView } from "./hooks/useIsWebView";

import { redirectFromWebView } from "./helpers/redirectFromWebView";

import AppRouter from "./components/AppRouter";

const App = () => {
  const { isWebView } = useIsWebView();

  useEffect(() => {
    if (isWebView) redirectFromWebView();
  }, [isWebView]);

  return (
    <Fragment>
      <AppRouter />
      <ToastContainer position="top-right" autoClose={3000} />
    </Fragment>
  );
};

export default App;
