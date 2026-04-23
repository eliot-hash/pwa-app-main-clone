import { memo } from "react";

interface AboutModalDetailItemProps {
  label: string;
  value: string;
}

/**
 * A simple label-value pair used in the About modal's detail grid.
 */
const AboutModalDetailItem = memo(({ label, value }: AboutModalDetailItemProps) => (
  <div className="flex flex-col gap-1">
    <span className="text-xs text-zinc-500 font-light">{label}</span>
    <span className="text-sm text-zinc-800 font-normal">{value}</span>
  </div>
));

AboutModalDetailItem.displayName = "AboutModalDetailItem";

export default AboutModalDetailItem;
