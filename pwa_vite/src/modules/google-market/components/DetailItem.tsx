interface DetailItemProps {
  label: string;
  value: string;
}

const DetailItem = ({ label, value }: DetailItemProps) => (
  <div className="flex flex-col gap-1">
    <span className="text-xs text-zinc-500">{label}</span>
    <span className="text-sm text-zinc-800">{value}</span>
  </div>
);

export default DetailItem;
