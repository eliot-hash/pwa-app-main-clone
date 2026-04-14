import { GOOGLE_PLAY } from "../constants/colors";
import { LEFT_PERMS, RIGHT_PERMS } from "../constants/permissions";
import { ArrowBackIcon } from "./MaterialIcons";
import CircleBtn from "./ui/CircleBtn";
import PermGroupBlock from "./PermGroupBlock";

interface AboutModalPermissionsViewProps {
  onBack: () => void;
}

const AboutModalPermissionsView = ({ onBack }: AboutModalPermissionsViewProps) => (
  <div className="flex flex-col gap-6">
    <div className="flex items-center gap-1 -ml-3">
      <CircleBtn onClick={onBack}>
        <ArrowBackIcon size={20} className="text-zinc-700" />
      </CircleBtn>
      <span style={{ color: GOOGLE_PLAY.textDark }} className="text-lg font-medium">
        App permissions
      </span>
    </div>

    <p className="text-sm text-zinc-500">Showing permissions for all versions of this app</p>
    <p className="text-sm text-zinc-700">This app has access to:</p>

    <div className="flex flex-col md:grid md:grid-cols-2 gap-6 md:gap-x-8">
      <div className="flex flex-col gap-6">
        {LEFT_PERMS.map((g, i) => (
          <PermGroupBlock key={i} group={g} />
        ))}
      </div>
      <div className="flex flex-col gap-6">
        {RIGHT_PERMS.map((g, i) => (
          <PermGroupBlock key={i} group={g} />
        ))}
      </div>
    </div>
  </div>
);

export default AboutModalPermissionsView;
