import { GOOGLE_PLAY, FOOTER_COLUMNS, FOOTER_BOTTOM_LINKS } from "../../constants";

import { memo } from "react";

import { OutlinedFlagIcon, SectionDivider } from "../ui";
import FooterLinkColumn from "./FooterLinkColumn";
import FooterBottomBar from "./FooterBottomBar";

const Footer = memo(() => {
  return (
    <footer className="mt-16 w-full pb-8">
      <button
        style={{ fontSize: "14px" }}
        className="flex items-center gap-2 text-zinc-900 font-normal cursor-pointer hover:text-emerald-700 transition-colors mb-8 md:mb-16 group outline-none"
      >
        <OutlinedFlagIcon
          size={18}
          className="opacity-60 group-hover:opacity-100 transition-opacity"
          style={{ color: GOOGLE_PLAY.textMuted }}
        />

        <span>Flag as inappropriate</span>
      </button>

      <SectionDivider />

      <div className="grid grid-cols-1 sm:grid-cols-2 md:flex md:flex-row gap-10 md:gap-32 lg:gap-48 mt-6 md:mt-12">
        {FOOTER_COLUMNS.map((column) => (
          <FooterLinkColumn key={column.title} title={column.title} links={column.links} />
        ))}
      </div>

      <FooterBottomBar links={FOOTER_BOTTOM_LINKS} />
    </footer>
  );
});

Footer.displayName = "Footer";

export default Footer;
