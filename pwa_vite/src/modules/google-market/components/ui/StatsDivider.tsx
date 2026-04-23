import { GOOGLE_PLAY } from "../../constants";

const StatsDivider = () => (
  <div className="relative self-stretch w-px shrink-0">
    <div
      className="absolute left-0 w-px h-6 top-1/2 -translate-y-1/2"
      style={{ background: GOOGLE_PLAY.divider }}
    />
  </div>
);

export default StatsDivider;
