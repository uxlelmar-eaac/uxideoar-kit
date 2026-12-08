"use client";
import React, { useCallback, useState, useRef, useMemo } from "react";
import { Notification } from "./notification.types";
import { NotificationContainer } from "./NotificationContainer";
import { NotificationContext } from "./NotificationContext";

interface Props {
  children: React.ReactNode;
}

export const NotificationProvider: React.FC<Props> = ({ children }) => {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const idCounter = useRef(0);

  const addNotification = useCallback(
    (notification: Omit<Notification, "id">) => {
      const id = `notification-${++idCounter.current}`;
      setNotifications((prev) => [...prev, { ...notification, id }]);
    },
    []
  );

  const removeNotification = useCallback((id: string) => {
    setNotifications((prev) => prev.filter((n) => n.id !== id));
  }, []);

  // Memoizar el value para evitar re-renders innecesarios
  const contextValue = useMemo(
    () => ({ notifications, addNotification, removeNotification }),
    [notifications, addNotification, removeNotification]
  );

  return (
    <NotificationContext.Provider value={contextValue}>
      {children}
      <NotificationContainer />
    </NotificationContext.Provider>
  );
};
