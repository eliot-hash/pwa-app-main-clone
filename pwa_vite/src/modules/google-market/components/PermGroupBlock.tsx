import { type ReactNode } from "react";

export interface PermGroup {
  icon: ReactNode;
  name: string;
  items: string[];
}

const PermGroupBlock = ({ group }: { group: PermGroup }) => (
  <div className="flex flex-col gap-2">
    <div className="flex items-center gap-3">
      {group.icon}
      <span className="text-sm font-medium text-zinc-800">{group.name}</span>
    </div>
    <ul className="pl-[30px] flex flex-col gap-1">
      {group.items.map((item, i) => (
        <li key={i} className="text-sm text-zinc-600 list-disc">
          {item}
        </li>
      ))}
    </ul>
  </div>
);

export default PermGroupBlock;
