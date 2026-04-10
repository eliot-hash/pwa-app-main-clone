import { GP } from "../../constants/colors";

const StatsDivider = () => (
  <div className="relative self-stretch w-px shrink-0">
    <div className="absolute left-0 w-px h-6 top-1/2 -translate-y-1/2" style={{ background: GP.divider }} />
  </div>
);

export default StatsDivider;
