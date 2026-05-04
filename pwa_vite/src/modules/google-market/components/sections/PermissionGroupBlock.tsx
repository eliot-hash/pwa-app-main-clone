import { GOOGLE_PLAY } from "../../constants";
import type { PermissionGroup } from "../../types";

import { memo } from "react";

interface PermissionGroupBlockProps {
  group: PermissionGroup;
}

const PermissionGroupBlock = memo(({ group }: PermissionGroupBlockProps) => (
  <div className="flex flex-col gap-2.5">
    <div className="flex items-center gap-4">
      <div className="shrink-0 text-zinc-400 opacity-80" aria-hidden="true">
        {group.icon}
      </div>

      <h5 style={{ fontSize: "14px", color: GOOGLE_PLAY.textDark }} className="font-medium">
        {group.name}
      </h5>
    </div>

    <ul className="pl-10 flex flex-col gap-1.5 list-disc marker:text-zinc-300">
      {group.items.map((item, index) => (
        <li
          key={`${group.name}-item-${index}`}
          style={{ fontSize: "14px", color: GOOGLE_PLAY.textMuted }}
          className="font-light leading-snug"
        >
          {item}
        </li>
      ))}
    </ul>
  </div>
));

PermissionGroupBlock.displayName = "PermissionGroupBlock";

export default PermissionGroupBlock;
