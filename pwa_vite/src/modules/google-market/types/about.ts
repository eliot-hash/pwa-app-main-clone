import type { ReactNode } from "react";

export interface PermissionGroup {
  icon: ReactNode;
  name: string;
  items: string[];
}
