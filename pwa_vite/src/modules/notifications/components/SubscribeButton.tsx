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
      aria-label="Toggle notifications"
      className={classNames(
        "w-9 xl:w-11 h-9 xl:h-11 shrink-0",
        "flex items-center justify-center",
        "rounded-[10px] border transition-all duration-200 outline-none",
        loading ? "opacity-60 pointer-events-none" : "cursor-pointer active:scale-95",
        isSubscribed
          ? "border-[#01875f] bg-[#e6f4f0] text-[#01875f]"
          : "border-gray-300 bg-transparent text-gray-500 hover:bg-gray-50"
      )}
    >
      {loading ? (
        <div className="scale-75">
          <LoadingSpinner />
        </div>
      ) : isSubscribed ? (
        <LuBellRing size={20} className="stroke-[2px]" />
      ) : (
        <LuBellOff size={20} className="stroke-[2px]" />
      )}
    </button>
  );
};

export default SubscribeButton;
