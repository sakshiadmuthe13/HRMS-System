import Notification from "../models/Notification.js";

const removeDuplicateProfileUploadNotifications = (notifications) => {
  const uniqueNotifications = [];
  const seenUploads = new Map();

  notifications.forEach((notification) => {
    if (!notification.message?.startsWith("New profile document uploaded and waiting for verification:")) {
      uniqueNotifications.push(notification);
      return;
    }

    const timestamp = new Date(notification.timestamp).getTime();
    const key = [
      notification.role,
      notification.relatedUser?.toString() || "",
      [...(notification.documentTypes || [])].sort().join(","),
      notification.message,
      Number.isFinite(timestamp) ? Math.floor(timestamp / 1000) : notification._id?.toString(),
    ].join("|");
    const existingIndex = seenUploads.get(key);

    if (existingIndex === undefined) {
      seenUploads.set(key, uniqueNotifications.length);
      uniqueNotifications.push(notification);
    } else if (uniqueNotifications[existingIndex].readStatus && !notification.readStatus) {
      uniqueNotifications[existingIndex] = notification;
    }
  });

  return uniqueNotifications;
};

const getNotificationRoles = (role) => role === "manager"
  ? ["admin", "manager"]
  : ["team_lead", "tech_lead"].includes(role)
    ? ["leader", role]
    : [role];

const getNotificationAccessQuery = (user) => ({
  $or: [
    { recipient: user._id },
    { role: { $in: getNotificationRoles(user.role) }, recipient: { $exists: false } },
  ],
});

const isRequestingOwnNotifications = (userId, user) =>
  String(userId) === String(user._id);

// Get notifications for a user
export const getNotifications = async (req, res) => {
  try {
    const { userId } = req.params;
    if (!isRequestingOwnNotifications(userId, req.user)) {
      return res.status(403).json({ message: "You can only view your own notifications" });
    }
    const notifications = await Notification.find(getNotificationAccessQuery(req.user)).sort({ timestamp: -1 });
    res.status(200).json(removeDuplicateProfileUploadNotifications(notifications));
  } catch (error) {
    res.status(500).json({ message: "Error fetching notifications", error: error.message });
  }
};

// Mark notification as read
export const markAsRead = async (req, res) => {
  try {
    const { id } = req.params;
    const notification = await Notification.findOneAndUpdate(
      { _id: id, ...getNotificationAccessQuery(req.user) },
      { $set: { readStatus: true } },
      { new: true }
    );
    if (!notification) return res.status(404).json({ message: "Notification not found" });
    res.status(200).json(notification);
  } catch (error) {
    res.status(500).json({ message: "Error marking notification as read", error: error.message });
  }
};

// Mark ALL notifications as read for a user
export const markAllAsRead = async (req, res) => {
  try {
    const { userId } = req.params;
    if (!isRequestingOwnNotifications(userId, req.user)) {
      return res.status(403).json({ message: "You can only update your own notifications" });
    }
    await Notification.updateMany(
      {
        readStatus: false,
        ...getNotificationAccessQuery(req.user),
      },
      { readStatus: true }
    );
    res.status(200).json({ message: "All notifications marked as read" });
  } catch (error) {
    res.status(500).json({ message: "Error marking all notifications as read", error: error.message });
  }
};

// Create a new notification
export const createNotification = async ({ message, role, triggeredBy, recipient, relatedUser, documentTypes, uploadEventKey }) => {
  try {
    const notification = new Notification({
      message,
      role,
      triggeredBy,
      recipient,
      relatedUser,
      documentTypes,
      uploadEventKey,
    });
    await notification.save();

    // Emit real-time notification to targeted rooms only
    if (global.io) {
      if (recipient) {
        // Emit only to the specific user's room
        global.io.to(`user:${recipient.toString()}`).emit("new-notification", notification.toObject());
      } else if (role) {
        // Emit to all users in the role room
        global.io.to(`role:${role}`).emit("new-notification", notification.toObject());
      }
    }
    return notification;
  } catch (error) {
    if (error.code === 11000 && uploadEventKey) {
      const existingNotification = await Notification.findOne({ uploadEventKey });
      if (existingNotification) return existingNotification;
    }
    console.error("Error creating notification:", error);
    throw error;
  }
};
