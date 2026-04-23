import { GOOGLE_PLAY, FILTER_BUTTON_STYLE } from "../../constants";
import type { FilterOption } from "../../types";

import { useState, useRef, useEffect, memo, useCallback, type RefObject } from "react";
import ReactDOM from "react-dom";
import { classNames } from "@/utils/classNames";

import { ArrowDropDownIcon, CheckIcon } from "../ui";

interface ReviewFilterDropdownProps {
  options: FilterOption[];
  value: string;
  onChange: (value: string) => void;
  showIcon?: boolean;
  alwaysActive?: boolean;
  scrollContainerRef?: RefObject<HTMLDivElement | null>;
}

const ReviewFilterDropdown = memo(
  ({
    options,
    value,
    onChange,
    showIcon = false,
    alwaysActive = false,
    scrollContainerRef,
  }: ReviewFilterDropdownProps) => {
    const [isOpen, setIsOpen] = useState(false);
    const [position, setPosition] = useState({ top: 0, left: 0 });

    const buttonReference = useRef<HTMLButtonElement>(null);
    const dropdownReference = useRef<HTMLDivElement>(null);

    const selectedOption = options.find((option) => option.value === value);
    const isActive = alwaysActive || (options.length > 0 && value !== options[0].value);

    const handleToggleDropdown = useCallback(() => {
      if (buttonReference.current) {
        const buttonRectangle = buttonReference.current.getBoundingClientRect();
        setPosition({ top: buttonRectangle.bottom + 4, left: buttonRectangle.left });
      }

      setIsOpen((previousState) => !previousState);
    }, []);

    useEffect(() => {
      if (!isOpen) return;

      const handleClickOutside = (event: MouseEvent) => {
        const target = event.target as Node;

        if (
          buttonReference.current &&
          !buttonReference.current.contains(target) &&
          dropdownReference.current &&
          !dropdownReference.current.contains(target)
        ) {
          setIsOpen(false);
        }
      };

      document.addEventListener("mousedown", handleClickOutside);
      return () => document.removeEventListener("mousedown", handleClickOutside);
    }, [isOpen]);

    useEffect(() => {
      if (!isOpen || !scrollContainerRef?.current) return;

      const containerElement = scrollContainerRef.current;
      const handleParentScroll = () => setIsOpen(false);

      containerElement.addEventListener("scroll", handleParentScroll);
      return () => containerElement.removeEventListener("scroll", handleParentScroll);
    }, [isOpen, scrollContainerRef]);

    const handleSelectOption = useCallback(
      (optionValue: string) => {
        onChange(optionValue);
        setIsOpen(false);
      },
      [onChange]
    );

    return (
      <div className="relative inline-block">
        <button
          ref={buttonReference}
          onClick={handleToggleDropdown}
          style={FILTER_BUTTON_STYLE}
          className={classNames(
            "flex items-center gap-1 px-6 py-0 rounded-full border transition-all outline-none cursor-pointer whitespace-nowrap h-8",
            isActive
              ? "border-transparent bg-emerald-50 text-emerald-700 font-medium"
              : "border-zinc-300 text-zinc-600 hover:bg-zinc-50 active:bg-zinc-100"
          )}
          aria-haspopup="listbox"
          aria-expanded={isOpen}
        >
          {showIcon && selectedOption?.icon && (
            <span
              className="shrink-0 opacity-80"
              style={{ color: isActive ? "currentColor" : GOOGLE_PLAY.textMuted }}
            >
              {selectedOption.icon}
            </span>
          )}

          <span className="text-sm">{selectedOption?.label}</span>

          <ArrowDropDownIcon
            size={20}
            className={classNames(
              "shrink-0 -mr-1 transition-transform",
              isOpen ? "rotate-180" : ""
            )}
            style={{ color: isActive ? "currentColor" : GOOGLE_PLAY.textMuted }}
          />
        </button>

        {isOpen &&
          ReactDOM.createPortal(
            <div
              ref={dropdownReference}
              style={{
                position: "fixed",
                top: position.top,
                left: position.left,
                zIndex: 99999,
                boxShadow: "0 4px 12px rgba(0,0,0,0.15)",
              }}
              className="bg-white rounded-lg min-w-[200px] py-2 animate-in fade-in slide-in-from-top-2 duration-150"
              role="listbox"
            >
              {options.map((option) => (
                <button
                  key={option.value}
                  onClick={() => handleSelectOption(option.value)}
                  style={{ color: GOOGLE_PLAY.textMuted }}
                  className={classNames(
                    "w-full flex items-center gap-3 px-4 py-3 text-sm hover:bg-zinc-50 active:bg-zinc-100 transition-colors cursor-pointer text-left",
                    option.value === value ? "bg-emerald-50/30 font-medium" : "font-light"
                  )}
                  role="option"
                  aria-selected={option.value === value}
                >
                  {showIcon && option.icon && (
                    <span className="text-zinc-400 shrink-0 opacity-70">{option.icon}</span>
                  )}

                  <span className="flex-1">{option.label}</span>

                  <span className="w-5 shrink-0 flex items-center justify-center">
                    {option.value === value && <CheckIcon size={18} className="text-emerald-600" />}
                  </span>
                </button>
              ))}
            </div>,
            document.body
          )}
      </div>
    );
  }
);

ReviewFilterDropdown.displayName = "ReviewFilterDropdown";

export default ReviewFilterDropdown;
