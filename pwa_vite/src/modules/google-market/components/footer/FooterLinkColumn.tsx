import { GOOGLE_PLAY } from "../../constants/colors";
import type { FooterLinkColumnProps } from "../../types/components";

const FooterLinkColumn = ({ title, links }: FooterLinkColumnProps) => (
  <div className="flex flex-col gap-4">
    <span style={{ fontSize: "14px", fontWeight: 500, color: GOOGLE_PLAY.textMuted }}>
      {title}
    </span>
    <ul className="flex flex-col gap-2">
      {links.map((link) => (
        <li key={link.label}>
          <button
            style={{ fontSize: "14px", fontWeight: 300, lineHeight: 1 }}
            className="text-[#5f6368] cursor-pointer hover:text-[rgb(1,135,95)] transition-colors text-left"
          >
            {link.label}
          </button>
        </li>
      ))}
    </ul>
  </div>
);

export default FooterLinkColumn;
