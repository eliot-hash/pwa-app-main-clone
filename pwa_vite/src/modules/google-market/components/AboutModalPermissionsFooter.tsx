import { GOOGLE_PLAY } from "../constants/colors";

interface AboutModalPermissionsFooterProps {
  appName: string;
  hasScroll: boolean;
}

const AboutModalPermissionsFooter = ({ appName, hasScroll }: AboutModalPermissionsFooterProps) => (
  <div
    className={`shrink-0 px-8 py-6 flex items-center justify-between gap-6 transition-shadow duration-200 ${hasScroll ? "shadow-[0_-1px_4px_rgba(0,0,0,0.12)]" : ""}`}
  >
    <p
      style={{ fontSize: "12px", color: GOOGLE_PLAY.textMuted }}
      className="leading-snug flex items-center flex-1"
    >
      You can disable access for these permissions in your device settings. Updates to {appName} may
      automatically add additional capabilities within each group.
    </p>
    <button className="text-sm font-medium text-emerald-600 hover:underline cursor-pointer shrink-0">
      Learn more
    </button>
  </div>
);

export default AboutModalPermissionsFooter;
