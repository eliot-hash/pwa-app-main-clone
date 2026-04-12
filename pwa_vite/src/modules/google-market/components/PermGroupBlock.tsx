import { type ReactNode } from "react";
import { GOOGLE_PLAY } from "../constants/colors";

export interface PermGroup {
  icon: ReactNode;
  name: string;
  items: string[];
}

const PermGroupBlock = ({ group }: { group: PermGroup }) => (
  <div className="flex flex-col gap-2">
    <div className="flex items-center gap-3">
      <div className="shrink-0 text-zinc-500">{group.icon}</div>
      <span style={{ fontSize: "14px", color: GOOGLE_PLAY.textDark }} className="font-medium">{group.name}</span>
    </div>
    <ul className="pl-[30px] flex flex-col gap-1">
      {group.items.map((item, i) => (
        <li key={i} style={{ fontSize: "14px", color: GOOGLE_PLAY.textMuted }} className="list-disc">
          {item}
        </li>
      ))}
    </ul>
  </div>
);

export default PermGroupBlock;
