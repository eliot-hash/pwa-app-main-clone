import { GOOGLE_PLAY } from "../../constants/colors";
import { FOOTER_COLUMNS, FOOTER_BOTTOM_LINKS } from "../../constants/footer";
import { OutlinedFlagIcon } from "../MaterialIcons";
import SectionDivider from "../ui/SectionDivider";
import FooterLinkColumn from "./FooterLinkColumn";
import FooterBottomBar from "./FooterBottomBar";

const Footer = () => (
  <footer className="mt-10">
    <button
      style={{ fontSize: "14px" }}
      className="flex items-center gap-2 text-[#202124] cursor-pointer hover:text-[rgb(1,135,95)] transition-colors mb-[30px] md:mb-[60px]" /* textDark → green */
    >
      <OutlinedFlagIcon size={18} style={{ color: GOOGLE_PLAY.textMuted }} />
      Flag as inappropriate
    </button>

    <SectionDivider />

    <div className="flex flex-col gap-10 md:flex-row md:gap-[210px] mt-[22px] md:mt-11">
      {FOOTER_COLUMNS.map((col) => (
        <FooterLinkColumn key={col.title} title={col.title} links={col.links} />
      ))}
    </div>

    <FooterBottomBar links={FOOTER_BOTTOM_LINKS} />
  </footer>
);

export default Footer;
