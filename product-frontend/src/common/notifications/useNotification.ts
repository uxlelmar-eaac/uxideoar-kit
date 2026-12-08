import { useContext } from "react";
import { NotificationContext } from "./NotificationContext";
import { NotificationType, Notification } from "./notification.types";

export function useNotification() {
  const ctx = useContext(NotificationContext);
  if (!ctx)
    throw new Error(
      "useNotification debe usarse dentro de NotificationProvider"
    );

  const notify = (
    messageOrPayload: string | Omit<Notification, "id">,
    type?: NotificationType
  ) => {
    if (typeof messageOrPayload === "string") {
      ctx.addNotification({
        message: messageOrPayload,
        type: type ?? "alert",
      });
      return;
    }
    ctx.addNotification(messageOrPayload);
  };

  return {
    notify,
    removeNotification: ctx.removeNotification,
    notifications: ctx.notifications,
  };
}
