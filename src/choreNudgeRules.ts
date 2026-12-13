// Master Chore Auto-Nudge & Timing Rules Engine
// Allows parents to configure scheduled reminders per chore (e.g. Empty Dishwasher at 4:30 PM before supper)
// and automatically fires alerts to assigned kids if the task is still uncompleted.

import {
  broadcastLocalUpdate,
  getStoredDeviceSession,
  syncChoreReminderRuleToFirestore
} from "./firebaseSync";
import { sendParentNudge } from "./nudgeSystem";
import { saveActivityEvent, playHouseholdRemoteChime } from "./activityFeed";
import { getChoreCanonicalKey, normalizeTaskName } from "./choreUtils";
import { sendDeviceNotification, syncNativeScheduledReminder, cancelNativeScheduledReminder } from "./pushNotificationService";
import { getRandomReminderGif } from "./giphyService";
import { getStoredActiveParentAdmin, getUserProfile } from "./userProfiles";
import { getPhotoProofForChore } from "./chorePhotoTypes";

export type ReminderRecurrence = "once" | "daily" | "weekdays" | "weekly" | "custom_days";

export interface ChoreNudgeConfig {
  enabled: boolean;
  time: string; // 24-hour "HH:mm", e.g. "16:30"
  recurrence?: ReminderRecurrence; // defaults to "daily"
  oneTimeDate?: string; // "YYYY-MM-DD" when recurrence === "once"
  days?: number[]; // [0..6] (0=Monday..6=Sunday) for "weekly" / "custom_days"
  targetWindow?: string; // e.g. "After School (3:30 PM – 5:30 PM)"
  message?: string; // e.g. "Friendly reminder to empty the dishwasher before supper! 🍽️"
  nagMode?: boolean; // Repeat alert every 10 minutes until chore is marked done
  requirePhotoProofForNag?: boolean; // Optional: also require photo proof before Nag Mode stops
  nagUntilPhotoProof?: boolean; // Legacy alias (kept for backward compatibility)
  nagIntervalMinutes?: number; // Defaults to 10 when nagMode is enabled
  choreTitle?: string;
  updatedAt?: number;
}

export interface AutoNudgeLogEntry {
  id: string;
  dateKey: string;
  choreKey: string;
  kidName: string;
  timestamp: number;
  timeSent: string;
}

const STORAGE_KEY_NUDGE_RULES = "weekly_chores_nudge_rules_v1";
const STORAGE_KEY_NUDGE_LOG = "weekly_chores_nudge_sent_log_v1";

// Default sensible rules pre-configured for the household (opt-in by default to prevent unwanted popups on page reload)
export const DEFAULT_CHORE_NUDGE_RULES: Record<string, ChoreNudgeConfig> = {
  empty_dishwasher: {
    enabled: false,
    time: "16:30",
    targetWindow: "After School (3:30 PM – 5:30 PM)",
    message: "Friendly reminder to empty the dishwasher before supper! 🍽️"
  },
  empty_the_dishwasher: {
    enabled: false,
    time: "16:30",
    targetWindow: "After School (3:30 PM – 5:30 PM)",
    message: "Friendly reminder to empty the dishwasher before supper! 🍽️"
  },
  tidy_bedrooms: {
    enabled: false,
    time: "17:00",
    targetWindow: "Before Dinner (5:00 PM)",
    message: "Time for a quick bedroom check! Make sure floors and bed are tidy. 🛏️"
  },
  clean_basement: {
    enabled: false,
    time: "18:00",
    targetWindow: "Evening (6:00 PM)",
    message: "Don't forget to pick up the basement before settling in for the evening! 🧸"
  },
  curbside_waste_recycling: {
    enabled: false,
    time: "19:00",
    targetWindow: "Thursday Evening (7:00 PM)",
    message: "Time to bring the curbside bins out to the curb! 🗑️"
  },
  feed_the_herd: {
    enabled: false,
    time: "17:30",
    targetWindow: "Dinner Time (5:30 PM)",
    message: "Herd feeding station check: please feed pets and refresh water! 🐾"
  },
  feed_herd: {
    enabled: false,
    time: "17:30",
    targetWindow: "Dinner Time (5:30 PM)",
    message: "Herd feeding station check: please feed pets and refresh water! 🐾"
  }
};

// Preset quick times for easy one-click parent selection
export const QUICK_NUDGE_TIME_PRESETS = [
  { label: "Morning", time: "08:00", display: "8:00 AM", window: "Morning Routine" },
  { label: "After School", time: "15:45", display: "3:45 PM", window: "Right After School" },
  { label: "Before Supper", time: "16:30", display: "4:30 PM", window: "Before Supper (3:30 – 5:30 PM)" },
  { label: "Dinner Time", time: "17:30", display: "5:30 PM", window: "Dinner Time" },
  { label: "Evening", time: "18:30", display: "6:30 PM", window: "Evening Wind-Down" },
  { label: "Bedtime Check", time: "20:00", display: "8:00 PM", window: "Before Bedtime" }
];

// Helper: Format "16:30" to "4:30 PM"
export function formatTime24To12(time24: string): string {
  if (!time24 || !time24.includes(":")) return time24 || "";
  const [hStr, mStr] = time24.split(":");
  let h = parseInt(hStr, 10);
  const m = parseInt(mStr, 10);
  if (isNaN(h) || isNaN(m)) return time24;
  const ampm = h >= 12 ? "PM" : "AM";
  h = h % 12;
  if (h === 0) h = 12;
  const minFormatted = m < 10 ? `0${m}` : `${m}`;
  return `${h}:${minFormatted} ${ampm}`;
}

// 1. Get all stored rules (merged with defaults)
export function getAllChoreNudgeRules(): Record<string, ChoreNudgeConfig> {
  if (typeof window === "undefined") return { ...DEFAULT_CHORE_NUDGE_RULES };
  try {
    const raw = localStorage.getItem(STORAGE_KEY_NUDGE_RULES);
    const parsed = raw ? JSON.parse(raw) : {};
    return {
      ...DEFAULT_CHORE_NUDGE_RULES,
      ...parsed
    };
  } catch {
    return { ...DEFAULT_CHORE_NUDGE_RULES };
  }
}

// 2. Get rule for a specific chore (matches by canonical key, normalized name, or exact title)
export function getChoreNudgeRule(choreTitle: string): ChoreNudgeConfig | null {
  if (!choreTitle) return null;
  const all = getAllChoreNudgeRules();
  const cKey = getChoreCanonicalKey(choreTitle);
  const norm = normalizeTaskName(choreTitle);
  const clean = choreTitle.toLowerCase().trim();

  return (
    all[cKey] ||
    all[norm] ||
    all[clean] ||
    all[choreTitle] ||
    null
  );
}

const SHORT_DAY_LABELS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export function formatRecurrenceSummary(rule?: ChoreNudgeConfig | null): string {
  if (!rule) return "";
  const rec = rule.recurrence || "daily";
  if (rec === "once") {
    return rule.oneTimeDate ? `One-Time (${rule.oneTimeDate})` : "One-Time";
  }
  if (rec === "weekdays") return "Weekdays (Mon–Fri)";
  if (rec === "weekly" || rec === "custom_days") {
    const days = Array.isArray(rule.days) && rule.days.length > 0 ? rule.days : [0];
    return days.map(d => SHORT_DAY_LABELS[d] || "").filter(Boolean).join(", ");
  }
  return "Daily";
}

export function isReminderActiveOnDate(rule: ChoreNudgeConfig, dateKey: string): boolean {
  if (!rule || !rule.enabled) return false;
  const rec = rule.recurrence || "daily";
  if (rec === "once") {
    if (!rule.oneTimeDate) return true;
    return rule.oneTimeDate === dateKey;
  }
  const parts = String(dateKey || "").split("-").map(Number);
  if (parts.length !== 3) return true;
  const dt = new Date(parts[0], parts[1] - 1, parts[2]);
  const jsDay = dt.getDay(); // 0=Sun..6=Sat
  const monIdx = jsDay === 0 ? 6 : jsDay - 1; // 0=Mon..6=Sun

  if (rec === "weekdays") {
    return monIdx >= 0 && monIdx <= 4;
  }
  if (rec === "weekly" || rec === "custom_days") {
    if (!Array.isArray(rule.days) || rule.days.length === 0) return true;
    return rule.days.includes(monIdx);
  }
  return true;
}

// 3. Save rule for a chore (persists locally, syncs to Firestore, and schedules native OS alert)
export function saveChoreNudgeRule(
  choreTitle: string,
  config: ChoreNudgeConfig,
  options?: { skipCloudSync?: boolean }
): void {
  if (typeof window === "undefined" || !choreTitle) return;
  try {
    const all = getAllChoreNudgeRules();
    const cKey = getChoreCanonicalKey(choreTitle);
    const enriched: ChoreNudgeConfig = {
      ...config,
      recurrence: config.recurrence || "daily",
      choreTitle: config.choreTitle || choreTitle,
      updatedAt: options?.skipCloudSync ? (config.updatedAt || Date.now()) : Date.now()
    };
    all[cKey] = enriched;
    localStorage.setItem(STORAGE_KEY_NUDGE_RULES, JSON.stringify(all));

    window.dispatchEvent(
      new CustomEvent("household_reminder_rules_updated", { detail: { choreKey: cKey, config: enriched } })
    );

    // If disabled, immediately cancel any native OS alarm on this device
    // (Active alarms are scheduled per-device ONLY for chores assigned to that device's user via syncDeviceNativeRemindersForToday)
    if (!enriched.enabled) {
      cancelNativeScheduledReminder(cKey).catch(() => {});
    }

    if (!options?.skipCloudSync) {
      broadcastLocalUpdate({
        type: "CHORE_NUDGE_RULE_UPDATED",
        choreKey: cKey,
        choreTitle,
        config: enriched
      });
      const session = getStoredDeviceSession();
      syncChoreReminderRuleToFirestore(session.householdId || "household_family_hub", cKey, enriched).catch(() => {});
    }
  } catch (err) {
    console.error("Failed to save chore nudge rule:", err);
  }
}

// 4. Sent Nudge Log tracking (prevents duplicate nudges on the same day)
export function getStoredNudgeSentLog(): AutoNudgeLogEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY_NUDGE_LOG);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function recordNudgeSent(entry: AutoNudgeLogEntry): void {
  if (typeof window === "undefined") return;
  try {
    const current = getStoredNudgeSentLog();
    const updated = [entry, ...current.filter(e => e.id !== entry.id)].slice(0, 100);
    localStorage.setItem(STORAGE_KEY_NUDGE_LOG, JSON.stringify(updated));
  } catch {}
}

export function getNudgesSentTodayForChore(dateKey: string, choreKey: string, kidName: string): AutoNudgeLogEntry[] {
  const log = getStoredNudgeSentLog();
  const cKey = getChoreCanonicalKey(choreKey);
  const kClean = (kidName || "").toLowerCase().trim();

  return log
    .filter(
      e =>
        e.dateKey === dateKey &&
        (e.choreKey === cKey || e.choreKey === choreKey) &&
        (!kClean || e.kidName.toLowerCase().trim() === kClean)
    )
    .sort((a, b) => b.timestamp - a.timestamp);
}

export function hasNudgeBeenSentToday(dateKey: string, choreKey: string, kidName: string): boolean {
  return getNudgesSentTodayForChore(dateKey, choreKey, kidName).length > 0;
}

// 5. Automated Nudge Evaluator
// Call periodically (e.g. every 30-60 seconds in the active app)
export interface NudgeEvaluationParams {
  dateKey: string;
  dayChores: Array<{
    choreIndex: number;
    taskTitle: string;
    who: string;
    done: boolean;
    kidsDone?: Record<string, boolean>;
  }>;
  familyMembers: Array<{ id: string; name: string; role?: string; type?: string }>;
  now?: Date;
  onNudgeDispatched?: (kidName: string, choreTitle: string, time: string) => void;
}

function getCurrentDeviceOwnerAliases(): string[] {
  const session = getStoredDeviceSession();
  const raw =
    session.role === "kid" && session.kidName
      ? session.kidName
      : String(session.parentName || getStoredActiveParentAdmin() || "");
  const clean = raw.trim().toLowerCase();
  if (!clean) return [];
  const aliases = new Set<string>([clean]);
  try {
    const prof = getUserProfile(raw);
    if (prof?.id) aliases.add(prof.id.trim().toLowerCase());
    if (prof?.firstName) aliases.add(prof.firstName.trim().toLowerCase());
    if (prof?.nickname) aliases.add(prof.nickname.trim().toLowerCase());
  } catch {}
  return Array.from(aliases).filter(Boolean);
}

function doesTargetMatchDeviceOwner(targetName: string, ownerAliases: string[]): boolean {
  const t = String(targetName || "").trim().toLowerCase();
  if (!t || ownerAliases.length === 0) return false;
  if (ownerAliases.some(a => a === t || t.includes(a) || a.includes(t))) return true;
  try {
    const prof = getUserProfile(targetName);
    const tAliases = [prof?.id, prof?.firstName, prof?.nickname]
      .filter(Boolean)
      .map(s => String(s).trim().toLowerCase());
    return tAliases.some(ta => ownerAliases.includes(ta));
  } catch {
    return false;
  }
}

/**
 * Schedules native Android/iOS background reminder alerts ONLY for chores assigned
 * to THIS device's logged-in user for today, and cancels alerts for chores assigned to others.
 */
export function syncDeviceNativeRemindersForToday(
  dateKey: string,
  dayChores: Array<{
    choreIndex: number;
    taskTitle: string;
    who: string;
    done: boolean;
    kidsDone?: Record<string, boolean>;
  }>
): void {
  const ownerAliases = getCurrentDeviceOwnerAliases();
  if (ownerAliases.length === 0) return;

  dayChores.forEach(item => {
    const cKey = getChoreCanonicalKey(item.taskTitle);
    const rule = getChoreNudgeRule(item.taskTitle);
    const isAssignedToMe = doesTargetMatchDeviceOwner(item.who, ownerAliases);
    const isNagActive = Boolean(rule?.nagMode || rule?.nagUntilPhotoProof);
    const requirePhoto = Boolean(
      rule?.requirePhotoProofForNag !== undefined ? rule.requirePhotoProofForNag : rule?.nagUntilPhotoProof
    );
    const proof = isAssignedToMe && requirePhoto ? getPhotoProofForChore(dateKey, item.choreIndex, item.who) : null;
    const hasValidProof = Boolean(proof && !proof.redoRequested);
    const isSatisfied = isNagActive && requirePhoto ? (item.done && hasValidProof) : item.done;

    if (!rule || !rule.enabled || !rule.time || isSatisfied || !isAssignedToMe || !isReminderActiveOnDate(rule, dateKey)) {
      cancelNativeScheduledReminder(cKey).catch(() => {});
      return;
    }

    // If nag mode is active and we're already past the initial alert time today (before 10:30 PM),
    // schedule the next background OS alert for +10 minutes so it keeps nudging even if the app is closed!
    const now = new Date();
    const [rH, rM] = rule.time.split(":").map(Number);
    const ruleMins = (isNaN(rH) ? 16 : rH) * 60 + (isNaN(rM) ? 30 : rM);
    const nowMins = now.getHours() * 60 + now.getMinutes();
    let scheduleTime = rule.time;
    if (isNagActive && nowMins >= ruleMins && nowMins < 22 * 60 + 30) {
      const interval = Math.max(5, rule.nagIntervalMinutes || 10);
      const nextDt = new Date(now.getTime() + interval * 60 * 1000);
      scheduleTime = `${String(nextDt.getHours()).padStart(2, "0")}:${String(nextDt.getMinutes()).padStart(2, "0")}`;
    }

    syncNativeScheduledReminder({
      id: cKey,
      title: isNagActive && requirePhoto
        ? `⏰ Photo Proof Needed: ${item.taskTitle}`
        : `⏰ Chore Reminder: ${item.taskTitle}`,
      body:
        rule.message ||
        (isNagActive && requirePhoto
          ? `Reminder to finish "${item.taskTitle}" and upload photo proof 📸!`
          : `Friendly reminder to ${item.taskTitle} (${formatTime24To12(rule.time)})!`),
      time: scheduleTime,
      recurrence: "once",
      oneTimeDate: dateKey
    }).catch(() => {});
  });
}

export function evaluateAndDispatchAutoNudges(params: NudgeEvaluationParams): number {
  const now = params.now || new Date();
  const currentHours = now.getHours();
  const currentMinutes = now.getMinutes();
  const currentMinutesFromMidnight = currentHours * 60 + currentMinutes;
  const ownerAliases = getCurrentDeviceOwnerAliases();

  // Keep native OS background alarms synced strictly to this device's assigned chores for today
  syncDeviceNativeRemindersForToday(params.dateKey, params.dayChores);

  let dispatchedCount = 0;

  params.dayChores.forEach(item => {
    const rule = getChoreNudgeRule(item.taskTitle);
    if (!rule || !rule.enabled || !rule.time) return;
    if (!isReminderActiveOnDate(rule, params.dateKey)) return;

    const isNagActive = Boolean(rule.nagMode || rule.nagUntilPhotoProof);
    const requirePhoto = Boolean(
      rule.requirePhotoProofForNag !== undefined ? rule.requirePhotoProofForNag : rule.nagUntilPhotoProof
    );

    // Skip if chore is already done (unless Nag Mode also requires Photo Proof!)
    if (!(isNagActive && requirePhoto) && item.done) return;

    // Parse rule scheduled time
    const [ruleHStr, ruleMStr] = rule.time.split(":");
    const ruleH = parseInt(ruleHStr, 10);
    const ruleM = parseInt(ruleMStr, 10);
    if (isNaN(ruleH) || isNaN(ruleM)) return;

    const ruleMinutesFromMidnight = ruleH * 60 + ruleM;

    // Normal mode: fire within [ruleTime, ruleTime + 90 min]
    // Nag mode: fire from ruleTime until 10:30 PM (22:30) every N minutes until satisfied
    const diff = currentMinutesFromMidnight - ruleMinutesFromMidnight;
    if (diff < 0) return;
    if (!isNagActive && diff > 90) return;
    if (isNagActive && currentMinutesFromMidnight > 22 * 60 + 30) return;

    const cKey = getChoreCanonicalKey(item.taskTitle);

    // Strictly target ONLY the person explicitly assigned to this chore for that day
    const who = (item.who || "").trim();
    if (!who) return; // Unassigned chore -> do NOT alert anyone

    const whoLower = who.toLowerCase();
    let targetMembers: string[] = [];

    if (whoLower === "parents") {
      targetMembers = params.familyMembers
        .filter(m => {
          const r = String(m.role || "").toLowerCase();
          return r.includes("parent") || r.includes("overseer") || r.includes("supreme");
        })
        .map(m => m.name);
    } else if (whoLower === "all kids" || whoLower === "each child" || whoLower === "all non-casual") {
      targetMembers = params.familyMembers
        .filter(m => {
          const r = String(m.role || "").toLowerCase();
          return !r.includes("overseer") && !r.includes("supreme") && !r.includes("parent");
        })
        .map(m => m.name);
    } else {
      targetMembers = [who];
    }

    targetMembers.forEach(targetName => {
      const isMemberDone = Boolean(item.done || (item.kidsDone && item.kidsDone[targetName]));
      const existingProof = requirePhoto ? getPhotoProofForChore(params.dateKey, item.choreIndex, targetName) : null;
      const hasValidProof = Boolean(existingProof && !existingProof.redoRequested);

      // Stop if satisfied: done (and if requirePhoto is enabled, valid photo proof too!)
      if (isNagActive && requirePhoto) {
        if (isMemberDone && hasValidProof) return;
      } else {
        if (isMemberDone) return;
      }

      const sentToday = getNudgesSentTodayForChore(params.dateKey, cKey, targetName);
      if (isNagActive) {
        const intervalMs = Math.max(5, rule.nagIntervalMinutes || 10) * 60 * 1000;
        if (sentToday.length > 0 && now.getTime() - sentToday[0].timestamp < intervalMs) {
          return;
        }
      } else {
        if (sentToday.length > 0) return;
      }

      // Record sent log immediately to prevent duplicate concurrent dispatches
      const attemptNum = sentToday.length + 1;
      const time12 = formatTime24To12(rule.time);
      recordNudgeSent({
        id: `auto_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        dateKey: params.dateKey,
        choreKey: cKey,
        kidName: targetName,
        timestamp: now.getTime(),
        timeSent: time12
      });

      const customMsg =
        rule.message ||
        (isNagActive
          ? requirePhoto
            ? isMemberDone && !hasValidProof
              ? `Almost done! Please upload a photo proof 📸 for "${item.taskTitle}" to stop these 10-min reminders!`
              : `Friendly reminder #${attemptNum} to finish "${item.taskTitle}" and upload photo proof 📸!`
            : `Friendly reminder #${attemptNum} to finish "${item.taskTitle}"!`
          : `Friendly reminder to ${item.taskTitle} (${time12})!`);
      const headline = isNagActive
        ? `⏰ Reminder #${attemptNum}: ${item.taskTitle}${requirePhoto ? " 📸" : ""}`
        : `⏰ ${item.taskTitle} (${time12})`;
      const isThisDevicesAssignee = doesTargetMatchDeviceOwner(targetName, ownerAliases);

      // Fetch a random G-rated "reminder" GIF from Giphy and attach it to the alert!
      getRandomReminderGif()
        .then((gifUrl) => {
          const dispatched = sendParentNudge({
            targetKid: targetName,
            type: "nudge",
            headline,
            message: customMsg,
            fromParent: "Chore Reminder ⏰",
            gifUrl
          });
          if (isThisDevicesAssignee && typeof window !== "undefined") {
            window.dispatchEvent(
              new CustomEvent("household_reminder_alert_fired", {
                detail: { ...dispatched, choreIndex: item.choreIndex, taskTitle: item.taskTitle, dateKey: params.dateKey }
              })
            );
          }
        })
        .catch(() => {
          const dispatched = sendParentNudge({
            targetKid: targetName,
            type: "nudge",
            headline,
            message: customMsg,
            fromParent: "Chore Reminder ⏰"
          });
          if (isThisDevicesAssignee && typeof window !== "undefined") {
            window.dispatchEvent(
              new CustomEvent("household_reminder_alert_fired", {
                detail: { ...dispatched, choreIndex: item.choreIndex, taskTitle: item.taskTitle, dateKey: params.dateKey }
              })
            );
          }
        });

      // Only fire the local OS push notification on the assigned person's own device!
      if (isThisDevicesAssignee) {
        sendDeviceNotification({
          title: headline,
          body: customMsg,
          tag: `reminder_${cKey}_${params.dateKey}`
        }).catch(() => {});
        playHouseholdRemoteChime();
      }

      // Log activity event
      saveActivityEvent({
        id: `act-nudge-${Date.now()}`,
        timestamp: Date.now(),
        kidName: targetName,
        taskTitle: `⏰ Reminder sent to ${targetName} for "${item.taskTitle}" (${time12})`,
        action: "nudge",
        dateKey: params.dateKey
      });

      params.onNudgeDispatched?.(targetName, item.taskTitle, time12);
      dispatchedCount++;
    });

    // Auto-disable one-time reminders after firing so they don't re-trigger
    if (rule.recurrence === "once" && dispatchedCount > 0) {
      saveChoreNudgeRule(item.taskTitle, { ...rule, enabled: false });
    }
  });

  return dispatchedCount;
}

