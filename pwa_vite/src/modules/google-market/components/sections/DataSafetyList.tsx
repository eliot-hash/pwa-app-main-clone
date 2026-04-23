import { GOOGLE_PLAY, DATA_SAFETY_ITEMS } from "../../constants";

import { memo } from "react";

const DataSafetyList = memo(() => {
  return (
    <div className="border border-zinc-200 rounded-lg overflow-hidden bg-white">
      <div className="pt-5 px-5 pb-0">
        <ul className="flex flex-col gap-6" aria-label="Data safety items">
          {DATA_SAFETY_ITEMS.map(({ icon, text, sub }, index) => (
            <li key={`data-safety-${index}`} className="flex items-start gap-4">
              <img
                src={icon.src}
                srcSet={icon.srcSet}
                alt=""
                width={20}
                height={20}
                className="shrink-0 mt-0.5 opacity-80"
                aria-hidden="true"
              />
              <div className="flex flex-col gap-0.5">
                <p className="text-sm font-normal" style={{ color: GOOGLE_PLAY.textMuted }}>
                  {text}
                </p>

                {sub && (
                  <p className="text-xs font-light" style={{ color: GOOGLE_PLAY.textMuted }}>
                    {sub}
                  </p>
                )}
              </div>
            </li>
          ))}
        </ul>
      </div>

      <div className="px-3 pb-3 pt-4">
        <button
          className="text-sm font-medium text-emerald-700 rounded-md px-3 py-2 hover:bg-zinc-50 active:bg-zinc-100 cursor-pointer transition-all block w-fit ml-2"
          aria-label="See more data safety details"
        >
          See details
        </button>
      </div>
    </div>
  );
});

DataSafetyList.displayName = "DataSafetyList";

export default DataSafetyList;
