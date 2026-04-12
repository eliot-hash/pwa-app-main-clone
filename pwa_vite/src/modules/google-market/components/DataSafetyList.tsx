import { DATA_SAFETY_ICONS } from "../constants/dataSafetyIcons";
import { GOOGLE_PLAY } from "../constants/colors";

const ITEMS = [
  {
    icon: DATA_SAFETY_ICONS.share,
    text: "This app may share these data types with third parties",
    sub: "Device or other IDs",
  },
  {
    icon: DATA_SAFETY_ICONS.cloud,
    text: "This app may collect these data types",
    sub: "Location, Personal info and 3 others",
  },
  { icon: DATA_SAFETY_ICONS.lock, text: "Data is encrypted in transit" },
  { icon: DATA_SAFETY_ICONS.trash, text: "You can request that data be deleted" },
];

const DataSafetyList = () => {
  return (
    <div className="border border-zinc-300 rounded-lg">
      <div className="pt-5 px-5 pb-0">
        <ul className="flex flex-col gap-5">
          {ITEMS.map(({ icon, text, sub }, i) => (
            <li key={i} className="flex items-start gap-4">
              <img
                src={icon.src}
                srcSet={icon.srcSet}
                alt=""
                width={20}
                height={20}
                className="shrink-0 mt-[2px]"
              />
              <div>
                <p style={{ fontSize: "14px", color: GOOGLE_PLAY.textMuted }}>{text}</p>
                {sub && <p style={{ fontSize: "12px", color: GOOGLE_PLAY.textMuted }}>{sub}</p>}
              </div>
            </li>
          ))}
        </ul>
      </div>

      <button className="mt-5 text-[14px] font-medium text-emerald-700 rounded-lg px-3 py-2 ml-5 mb-2 hover:bg-[rgb(240,250,254)] cursor-pointer transition-colors block">
        {" "}
        See details
      </button>
    </div>
  );
};

export default DataSafetyList;
