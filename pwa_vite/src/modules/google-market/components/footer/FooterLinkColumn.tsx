import { GOOGLE_PLAY } from "../../constants";

import { memo } from "react";

interface FooterLinkColumnProps {
  title: string;
  links: { label: string }[];
}

const FooterLinkColumn = memo(({ title, links }: FooterLinkColumnProps) => (
  <div className="flex flex-col gap-6">
    <h4
      className="text-sm font-medium uppercase tracking-wider"
      style={{ color: GOOGLE_PLAY.textMuted }}
    >
      {title}
    </h4>

    <ul className="flex flex-col gap-4">
      {links.map((link) => (
        <li key={link.label}>
          <button className="text-sm font-light text-zinc-600 cursor-pointer hover:text-emerald-700 transition-colors text-left outline-none focus:text-emerald-700">
            {link.label}
          </button>
        </li>
      ))}
    </ul>
  </div>
));

FooterLinkColumn.displayName = "FooterLinkColumn";

export default FooterLinkColumn;
