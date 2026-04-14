import type { FooterBottomBarProps } from "../../types/components";

const FooterBottomBar = ({ links }: FooterBottomBarProps) => (
  <div className="flex flex-wrap gap-y-3 mt-10 mb-10 md:mb-0">
    {links.map((label) => (
      <button
        key={label}
        style={{ fontSize: "12px", fontWeight: 300 }}
        className="h-12 mr-6 text-[#5f6368] cursor-pointer hover:text-[rgb(1,135,95)] transition-colors text-left"
      >
        {label}
      </button>
    ))}
  </div>
);

export default FooterBottomBar;
