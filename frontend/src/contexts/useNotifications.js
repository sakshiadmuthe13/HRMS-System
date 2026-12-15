import { useContext } from "react";
import NotificationContext from "./notificationContextInstance";

export const useNotifications = () => useContext(NotificationContext);
