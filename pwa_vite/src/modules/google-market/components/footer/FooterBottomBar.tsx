import { memo } from "react";

interface FooterBottomBarProps {
  links: string[];
}

const FooterBottomBar = memo(({ links }: FooterBottomBarProps) => (
  <div className="flex flex-wrap items-center gap-x-8 gap-y-2 mt-12 pt-8 border-t border-zinc-100">
    {links.map((label) => (
      <button
        key={label}
        className="text-[12px] font-light text-zinc-500 cursor-pointer hover:text-emerald-700 transition-colors text-left py-2 outline-none focus:text-emerald-700"
      >
        {label}
      </button>
    ))}

    <span className="text-[12px] font-light text-zinc-400 ml-auto md:ml-0">
      © {new Date().getFullYear()} Google Play Simulation
    </span>
  </div>
));

FooterBottomBar.displayName = "FooterBottomBar";

export default FooterBottomBar;
