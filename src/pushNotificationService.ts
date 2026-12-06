// Unified Cross-Platform Push Notification Service
// Supports Native Android (Capacitor LocalPushPlugin + POST_NOTIFICATIONS)
// and Web / PWA (ServiceWorkerRegistration.showNotification + Notification API)

import { Capacitor, registerPlugin } from "@capacitor/core";

export type PushPermissionStatus = "granted" | "denied" | "prompt" | "unsupported";

interface LocalPushPluginInterface {
  checkPermission(): Promise<{ status: PushPermissionStatus }>;
  requestPermission(): Promise<{ status: PushPermissionStatus }>;
  notify(options: { title: string; body: string; tag?: string }): Promise<{ sent: boolean }>;
  scheduleReminder?(options: {
    id: string;
    title: string;
    body: string;
    hour: number;
    minute: number;
    triggerAtMs: number;
    recurrence: string;
    oneTimeDate?: string;
    days?: number[];
  }): Promise<{ scheduled: boolean }>;
  cancelReminder?(options: { id: string }): Promise<{ cancelled: boolean }>;
}

const LocalPush = registerPlugin<LocalPushPluginInterface>("LocalPush");
const STORAGE_KEY_PUSH_ENABLED = "weekly_chores_push_enabled_v1";

export function isPushPreferenceEnabled(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY_PUSH_ENABLED) !== "false";
  } catch {
    return true;
  }
}

export async function getPushPermissionStatus(): Promise<PushPermissionStatus> {
  if (typeof window === "undefined") return "unsupported";
  if (Capacitor.isNativePlatform()) {
    try {
      const res = await LocalPush.checkPermission();
      return res?.status || "prompt";
    } catch {
      return "prompt";
    }
  }
  if (!("Notification" in window)) return "unsupported";
  const perm = Notification.permission;
  if (perm === "granted") return "granted";
  if (perm === "denied") return "denied";
  return "prompt";
}

export async function requestPushNotifications(): Promise<PushPermissionStatus> {
  if (typeof window === "undefined") return "unsupported";

  if (Capacitor.isNativePlatform()) {
    try {
      const res = await LocalPush.requestPermission();
      const status = res?.status || "denied";
      if (status === "granted") {
        try {
          localStorage.setItem(STORAGE_KEY_PUSH_ENABLED, "true");
        } catch {}
        await sendDeviceNotification({
          title: "Household Hub",
          body: "Push notifications are active! You'll get chore alerts, praises & nudges here.",
          tag: "push_enabled"
        });
      }
      return status;
    } catch (err) {
      console.warn("Native push permission request failed:", err);
      return "denied";
    }
  }

  if (!("Notification" in window)) return "unsupported";

  try {
    const perm = await Notification.requestPermission();
    const status: PushPermissionStatus =
      perm === "granted" ? "granted" : perm === "denied" ? "denied" : "prompt";
    if (status === "granted") {
      try {
        localStorage.setItem(STORAGE_KEY_PUSH_ENABLED, "true");
      } catch {}
      await sendDeviceNotification({
        title: "Household Hub",
        body: "Push notifications are active! You'll get chore alerts, praises & nudges here.",
        tag: "push_enabled"
      });
    }
    return status;
  } catch (err) {
    console.warn("Web Notification permission request failed:", err);
    return "denied";
  }
}

export async function sendDeviceNotification(options: {
  title: string;
  body: string;
  tag?: string;
}): Promise<boolean> {
  if (typeof window === "undefined" || !isPushPreferenceEnabled()) return false;

  const title = options.title || "Household Hub";
  const body = options.body || "";
  const tag = options.tag || "household_hub";

  if (Capacitor.isNativePlatform()) {
    try {
      const res = await LocalPush.notify({ title, body, tag });
      return Boolean(res?.sent);
    } catch {
      return false;
    }
  }

  if (!("Notification" in window) || Notification.permission !== "granted") {
    return false;
  }

  try {
    if ("serviceWorker" in navigator) {
      const reg = await navigator.serviceWorker.ready;
      if (reg && typeof reg.showNotification === "function") {
        await reg.showNotification(title, {
          body,
          icon: "/icon.svg",
          badge: "/icon.svg",
          tag
        });
        return true;
      }
    }
  } catch {
    // Fallback to window Notification constructor
  }

  try {
    new Notification(title, {
      body,
      icon: "/icon.svg",
      tag
    });
    return true;
  } catch {
    return false;
  }
}

export interface NativeReminderSchedulePayload {
  id: string;
  title: string;
  body: string;
  time: string; // "HH:mm"
  recurrence: "once" | "daily" | "weekdays" | "weekly" | "custom_days";
  oneTimeDate?: string; // "YYYY-MM-DD"
  days?: number[]; // 0=Mon..6=Sun
}

function computeNextReminderTriggerMs(payload: NativeReminderSchedulePayload): number {
  const [hStr, mStr] = (payload.time || "16:30").split(":");
  const hour = parseInt(hStr, 10);
  const minute = parseInt(mStr, 10);
  const now = new Date();

  if (payload.recurrence === "once" && payload.oneTimeDate) {
    const parts = payload.oneTimeDate.split("-").map(Number);
    if (parts.length === 3) {
      const target = new Date(parts[0], parts[1] - 1, parts[2], isNaN(hour) ? 16 : hour, isNaN(minute) ? 30 : minute, 0, 0);
      return target.getTime();
    }
  }

  // Search up to 8 days ahead for the next matching day & time
  for (let offset = 0; offset <= 8; offset++) {
    const cand = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() + offset,
      isNaN(hour) ? 16 : hour,
      isNaN(minute) ? 30 : minute,
      0,
      0
    );
    if (cand.getTime() <= now.getTime() + 5000) continue;
    const jsDay = cand.getDay();
    const monIdx = jsDay === 0 ? 6 : jsDay - 1;
    if (payload.recurrence === "weekdays" && monIdx > 4) continue;
    if (
      (payload.recurrence === "weekly" || payload.recurrence === "custom_days") &&
      Array.isArray(payload.days) &&
      payload.days.length > 0 &&
      !payload.days.includes(monIdx)
    ) {
      continue;
    }
    return cand.getTime();
  }
  return now.getTime() + 3600000;
}

export async function syncNativeScheduledReminder(payload: NativeReminderSchedulePayload): Promise<boolean> {
  if (typeof window === "undefined" || !Capacitor.isNativePlatform()) return false;
  try {
    const [hStr, mStr] = (payload.time || "16:30").split(":");
    const hour = parseInt(hStr, 10);
    const minute = parseInt(mStr, 10);
    if (isNaN(hour) || isNaN(minute)) return false;

    const triggerAtMs = computeNextReminderTriggerMs(payload);
    if (triggerAtMs <= Date.now()) return false;

    if (typeof LocalPush.scheduleReminder === "function") {
      const res = await LocalPush.scheduleReminder({
        id: payload.id,
        title: payload.title,
        body: payload.body,
        hour,
        minute,
        triggerAtMs,
        recurrence: payload.recurrence,
        oneTimeDate: payload.oneTimeDate,
        days: payload.days
      });
      return Boolean(res?.scheduled);
    }
  } catch (err) {
    console.warn("syncNativeScheduledReminder skipped:", err);
  }
  return false;
}

export async function cancelNativeScheduledReminder(id: string): Promise<boolean> {
  if (typeof window === "undefined" || !Capacitor.isNativePlatform()) return false;
  try {
    if (typeof LocalPush.cancelReminder === "function") {
      const res = await LocalPush.cancelReminder({ id });
      return Boolean(res?.cancelled);
    }
  } catch {}
  return false;
}
