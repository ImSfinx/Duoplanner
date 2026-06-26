export type AttendanceStatus = "going" | "maybe" | "cant" | "waiting";

export interface Profile {
  id: string;
  username: string;
  display_name: string;
  avatar_color: string;
  created_at: string;
}

export interface SessionRow {
  id: string;
  title: string;
  description: string | null;
  session_date: string;
  start_time: string;
  end_time: string;
  creator_id: string;
  notes: string;
  created_at: string;
  updated_at: string;
}

export interface SessionStatusRow {
  id: string;
  session_id: string;
  user_id: string;
  status: AttendanceStatus;
  updated_at: string;
}

export interface SessionWithMeta extends SessionRow {
  creator?: Profile;
  statuses: SessionStatusRow[];
}

