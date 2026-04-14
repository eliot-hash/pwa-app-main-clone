export interface CommentData {
  id: number;
  type: "user" | "support";
  fullName: string;
  date: string;
  text: string;
}

export type Vote = "yes" | "no" | null;

export type DeviceValue = "phone" | "chromebook" | "tablet";
export type SortValue   = "relevant" | "newest" | "rating";
export type StarValue   = "all" | "1" | "2" | "3" | "4" | "5";
