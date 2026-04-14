import { useState, useRef, useEffect } from "react";
import ReactDOM from "react-dom";
import { GOOGLE_PLAY } from "../../constants/colors";
import { FILTER_BUTTON_STYLE } from "../../constants/styles";
import { ArrowDropDownIcon, CheckIcon } from "../MaterialIcons";
import { classNames } from "../../../../utils/classNames";
import type { ReviewFilterDropdownProps } from "../../types/components";

const ReviewFilterDropdown = ({
  options,
  value,
  onChange,
  showIcon,
  alwaysActive,
  scrollContainerRef,
}: ReviewFilterDropdownProps) => {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState({ top: 0, left: 0 });
  const buttonRef = useRef<HTMLButtonElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const selected = options.find((o) => o.value === value);
  const isActive = alwaysActive || value !== options[0]?.value;

  const handleToggle = () => {
    if (buttonRef.current) {
      const rect = buttonRef.current.getBoundingClientRect();
      setPos({ top: rect.bottom + 4, left: rect.left });
    }
    setOpen((v) => !v);
  };

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      const insideButton = buttonRef.current?.contains(target);
      const insideDropdown = dropdownRef.current?.contains(target);
      if (!insideButton && !insideDropdown) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [open]);

  useEffect(() => {
    if (!open || !scrollContainerRef?.current) return;
    const el = scrollContainerRef.current;
    const close = () => setOpen(false);
    el.addEventListener("scroll", close);
    return () => el.removeEventListener("scroll", close);
  }, [open, scrollContainerRef]);

  return (
    <div className="relative inline-block">
      <button
        ref={buttonRef}
        onClick={handleToggle}
        style={FILTER_BUTTON_STYLE}
        className={classNames(
          "flex items-center gap-1 px-6 py-0 rounded-full border transition-colors outline-none cursor-pointer whitespace-nowrap",
          isActive
            ? "border-transparent bg-[rgb(230,243,239)] text-emerald-700 focus:bg-[rgb(189,199,196)]"
            : "border-zinc-300 text-zinc-600 hover:bg-[rgb(245,245,245)]"
        )}
      >
        {showIcon && selected?.icon && (
          <span
            className="shrink-0"
            style={{ color: isActive ? "currentColor" : GOOGLE_PLAY.textMuted }}
          >
            {selected.icon}
          </span>
        )}
        {selected?.label}
        <ArrowDropDownIcon
          size={20}
          className="shrink-0 -mr-1"
          style={{ color: isActive ? "currentColor" : GOOGLE_PLAY.textMuted }}
        />
      </button>

      {open &&
        ReactDOM.createPortal(
          <div
            ref={dropdownRef}
            style={{
              position: "fixed",
              top: pos.top,
              left: pos.left,
              zIndex: 99999,
              boxShadow: "0 1px 2px 0 rgba(60,64,67,.3), 0 2px 6px 2px rgba(60,64,67,.15)",
            }}
            className="bg-white rounded-lg min-w-[180px] py-2"
          >
            {options.map((opt) => (
              <button
                key={opt.value}
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
                style={{ color: GOOGLE_PLAY.textMuted }}
                className="w-full flex items-center gap-3 px-4 py-3 text-[14px] hover:bg-[rgb(245,245,245)] transition-colors cursor-pointer text-left"
              >
                {showIcon && opt.icon && <span className="text-zinc-400 shrink-0">{opt.icon}</span>}
                <span className="flex-1">{opt.label}</span>
                <span className="w-4 shrink-0 flex items-center justify-center">
                  {opt.value === value && (
                    <CheckIcon size={16} style={{ color: GOOGLE_PLAY.textMuted }} />
                  )}
                </span>
              </button>
            ))}
          </div>,
          document.body
        )}
    </div>
  );
};

export default ReviewFilterDropdown;
