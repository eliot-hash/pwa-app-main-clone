import ReactDOM from "react-dom";
import { type ReactNode } from "react";

interface ModalProps {
  onClose: () => void;
  children: ReactNode;
  className?: string;
}

const Modal = ({ onClose, children, className = "" }: ModalProps) =>
  ReactDOM.createPortal(
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center"
      style={{ backgroundColor: "rgba(32, 33, 36, 0.6)" }}
      onClick={onClose}
    >
      <div
        className={`bg-white rounded-lg shadow-2xl ${className}`}
        onClick={(e) => e.stopPropagation()}
      >
        {children}
      </div>
    </div>,
    document.body
  );

export default Modal;
