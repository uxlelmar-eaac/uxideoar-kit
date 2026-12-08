import { createContext } from "react";
import { Notification } from "./notification.types";

export const NotificationContext = createContext<{
  notifications: Notification[];
  addNotification: (notification: Omit<Notification, "id">) => void;
  removeNotification: (id: string) => void;
} | null>(null);
