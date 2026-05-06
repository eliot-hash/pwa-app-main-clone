import { classNames } from "../../../utils/classNames";
import { usePushNotificationsContext } from "../context";

import { LuBellOff, LuBellRing } from "react-icons/lu";
import LoadingSpinner from "../../../ui/LoadingSpinner";

const SubscribeButton = () => {
  const { loading, subscription, toggleSubscription } = usePushNotificationsContext();
  const isSubscribed = !!subscription;

  return (
    <button
      onClick={toggleSubscription}
      disabled={loading}
      className={classNames(
        "w-10 h-10",
        "flex items-center justify-center",
        "rounded-lg border-2 border-gray-500",
        loading ? "" : "cursor-pointer",
        isSubscribed ? "border-green-400 bg-green-200" : "bg-gray-200"
      )}
    >
      {loading ? (
        <LoadingSpinner />
      ) : isSubscribed ? (
        <LuBellRing size={20} />
      ) : (
        <LuBellOff size={20} />
      )}
    </button>
  );
};

export default SubscribeButton;
