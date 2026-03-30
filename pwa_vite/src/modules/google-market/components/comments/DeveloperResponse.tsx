import { memo } from "react";

interface DeveloperResponseProps {
  date: string;
  description: string;
}

const DeveloperResponse = memo(({ date, description }: DeveloperResponseProps) => {
  return (
    <div className="w-full flex flex-col gap-3 p-5 -mt-4 ml-14 rounded-2xl bg-zinc-50 border border-zinc-100/50">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-bold text-zinc-400 uppercase tracking-widest">
          Developer Response
        </span>

        <p className="text-[10px] text-zinc-400">{date}</p>
      </div>

      <p className="text-zinc-700 text-sm leading-relaxed italic">{description}</p>
    </div>
  );
});

export default DeveloperResponse;
