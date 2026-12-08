export type NotificationType = "success" | "error" | "alert";

export interface NotificationAction {
  label: string;
  onClick: () => void;
}

export interface Notification {
  id: string;
  type: NotificationType;
  message: string;
  durationMs?: number;
  actions?: NotificationAction[];
}
