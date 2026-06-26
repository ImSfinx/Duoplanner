export const APP_NAME = "DuoPlanner";

export const USER_EMAILS: Record<string, string> = {
  trae: "trae.james@gmail.com",
  kaspar: "kaspar.minumets@gmail.com",
};

export const ATTENDANCE_STATUSES = [
  "going",
  "maybe",
  "cant",
  "waiting",
] as const;

export const STATUS_LABELS: Record<(typeof ATTENDANCE_STATUSES)[number], string> = {
  going: "Going",
  maybe: "Maybe",
  cant: "Can't Make It",
  waiting: "Waiting",
};

