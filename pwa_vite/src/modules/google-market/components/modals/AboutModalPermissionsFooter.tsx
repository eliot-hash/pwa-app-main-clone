import { GOOGLE_PLAY } from "../../constants";

import { memo } from "react";
import { classNames } from "@/utils/classNames";

interface AboutModalPermissionsFooterProps {
  appName: string;
  hasScrollableContent: boolean;
}

const AboutModalPermissionsFooter = memo(
  ({ appName, hasScrollableContent }: AboutModalPermissionsFooterProps) => (
    <div
      className={classNames(
        "shrink-0 px-6 md:px-8 py-4 md:py-6 flex items-center justify-between gap-6 transition-shadow duration-300 bg-white",
        hasScrollableContent ? "shadow-[0_-4px_12px_rgba(0,0,0,0.05)]" : ""
      )}
    >
      <p
        style={{ fontSize: "12px", color: GOOGLE_PLAY.textMuted }}
        className="leading-snug flex items-center flex-1 font-light"
      >
        You can disable access for these permissions in your device settings. Updates to {appName}{" "}
        may automatically add additional capabilities within each group.
      </p>

      <button className="text-sm font-medium text-emerald-700 hover:underline cursor-pointer shrink-0 transition-all">
        Learn more
      </button>
    </div>
  )
);

AboutModalPermissionsFooter.displayName = "AboutModalPermissionsFooter";

export default AboutModalPermissionsFooter;
