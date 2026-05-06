interface SoftPromptProps {
  onAccept: () => void;
  onDecline: () => void;
}

const SoftPrompt = ({ onAccept, onDecline }: SoftPromptProps) => {
  return (
    <div className="fixed top-4 right-4 z-[9999] w-[calc(100%-2rem)] md:w-[360px] animate-in fade-in slide-in-from-top-4 duration-300">
      <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-xl overflow-hidden flex flex-col p-5 gap-4">
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 rounded-xl bg-emerald-50 dark:bg-emerald-900/20 flex items-center justify-center flex-shrink-0 shadow-sm border border-emerald-100 dark:border-emerald-800">
            <svg
              className="w-6 h-6 text-[#01875f] dark:text-emerald-400"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9"
              />
            </svg>
          </div>
          <div className="flex-1 pt-0.5">
            <h3 className="text-[16px] font-medium text-zinc-900 dark:text-white leading-snug">
              Get the latest updates
            </h3>

            <p className="text-[14px] text-zinc-500 dark:text-zinc-400 mt-1 leading-normal">
              Stay updated with the latest news and features. You can change this in settings
              anytime.
            </p>
          </div>
        </div>

        <div className="flex gap-2 justify-end mt-1">
          <button
            onClick={onDecline}
            className="px-4 py-2 text-sm font-medium text-[#01875f] dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-900/30 rounded-lg transition-colors"
          >
            No thanks
          </button>

          <button
            onClick={onAccept}
            className="px-6 py-2 text-sm font-medium text-white bg-[#01875f] hover:bg-[#017654] rounded-lg transition-all shadow-sm active:scale-95"
          >
            Turn on
          </button>
        </div>
      </div>
    </div>
  );
};

export default SoftPrompt;
