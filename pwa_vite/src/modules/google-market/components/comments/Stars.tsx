import { classNames } from "../../../../utils/classNames";
import { FaStar } from "react-icons/fa";

interface StarsProps {
  className?: string;
  size: number;
  rating?: number;
}

const Stars = ({ className, size, rating = 5 }: StarsProps) => {
  return (
    <div className={classNames("flex items-center", className)}>
      {Array.from({ length: 5 }).map((_, index) => (
        <FaStar
          key={index}
          size={size}
          className={index < Math.floor(rating) ? "text-[#3B8562]" : "text-zinc-300"}
        />
      ))}
    </div>
  );
};

export default Stars;
