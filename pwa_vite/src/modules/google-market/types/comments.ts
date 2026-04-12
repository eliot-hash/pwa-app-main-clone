export interface CommentData {
  id: number;
  type: "user" | "support";
  fullName: string;
  date: string;
  text: string;
}

export type Vote = "yes" | "no" | null;
