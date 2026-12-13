import React, { useState, useEffect, useMemo } from "react";
import {
  Clock,
  Bell,
  Calendar,
  Check,
  X,
  ArrowLeft,
  Sparkles,
  Repeat
} from "lucide-react";
import {
  getChoreNudgeRule,
  saveChoreNudgeRule,
  formatTime24To12,
  formatRecurrenceSummary,
  QUICK_NUDGE_TIME_PRESETS,
  type ChoreNudgeConfig,
  type ReminderRecurrence
} from "./choreNudgeRules";
import { getPushPermissionStatus, requestPushNotifications, sendDeviceNotification } from "./pushNotificationService";
import { getRandomReminderGif } from "./giphyService";

export interface ChoreRemindersModalProps {
  isOpen: boolean;
  onClose: () => void;
  chores: Array<{ index_?: number; task: string; frequency?: string }>;
  initialChoreTitle?: string | null;
  defaultDateKey?: string;
  onRemindersUpdated?: () => void;
}

const DAY_PILLS = [
  { idx: 0, short: "Mon", letter: "M" },
  { idx: 1, short: "Tue", letter: "T" },
  { idx: 2, short: "Wed", letter: "W" },
  { idx: 3, short: "Thu", letter: "T" },
  { idx: 4, short: "Fri", letter: "F" },
  { idx: 5, short: "Sat", letter: "S" },
  { idx: 6, short: "Sun", letter: "S" }
];

function getTodayDateKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export const ChoreRemindersModal: React.FC<ChoreRemindersModalProps> = ({
  isOpen,
  onClose,
  chores = [],
  initialChoreTitle = null,
  defaultDateKey,
  onRemindersUpdated
}) => {
  const [editingChore, setEditingChore] = useState<string | null>(initialChoreTitle || null);
  const [enabled, setEnabled] = useState<boolean>(true);
  const [time, setTime] = useState<string>("16:30");
  const [recurrence, setRecurrence] = useState<ReminderRecurrence>("daily");
  const [oneTimeDate, setOneTimeDate] = useState<string>(defaultDateKey || getTodayDateKey());
  const [customDays, setCustomDays] = useState<number[]>([0, 1, 2, 3, 4]);
  const [nagMode, setNagMode] = useState<boolean>(false);
  const [requirePhotoProofForNag, setRequirePhotoProofForNag] = useState<boolean>(false);
  const [message, setMessage] = useState<string>("");
  const [savedFlash, setSavedFlash] = useState<boolean>(false);
  const [version, setVersion] = useState<number>(0);

  const uniqueChoreTitles = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    chores.forEach(c => {
      const t = String(c?.task || "").trim();
      if (t && !seen.has(t.toLowerCase())) {
        seen.add(t.toLowerCase());
        list.push(t);
      }
    });
    if (initialChoreTitle && !seen.has(initialChoreTitle.toLowerCase().trim())) {
      list.unshift(initialChoreTitle.trim());
    }
    return list;
  }, [chores, initialChoreTitle]);

  const loadChoreIntoEditor = (title: string) => {
    const existing = getChoreNudgeRule(title);
    setEditingChore(title);
    // Sync strictly with the main screen's current enabled switch state
    setEnabled(Boolean(existing?.enabled));
    setTime(existing?.time || "16:30");
    setRecurrence(existing?.recurrence || "daily");
    setOneTimeDate(existing?.oneTimeDate || defaultDateKey || getTodayDateKey());
    setCustomDays(
      Array.isArray(existing?.days) && existing.days.length > 0
        ? existing.days
        : [0, 1, 2, 3, 4]
    );
    setNagMode(Boolean(existing?.nagMode || existing?.nagUntilPhotoProof));
    setRequirePhotoProofForNag(
      Boolean(
        existing?.requirePhotoProofForNag !== undefined
          ? existing.requirePhotoProofForNag
          : existing?.nagUntilPhotoProof
      )
    );
    setMessage(existing?.message || "");
    setSavedFlash(false);
  };

  useEffect(() => {
    if (isOpen) {
      if (initialChoreTitle) {
        loadChoreIntoEditor(initialChoreTitle);
      } else {
        setEditingChore(null);
      }
    }
  }, [isOpen, initialChoreTitle]);

  if (!isOpen) return null;

  const toggleDay = (dayIdx: number) => {
    setCustomDays(prev => {
      if (prev.includes(dayIdx)) {
        return prev.length > 1 ? prev.filter(d => d !== dayIdx) : prev;
      }
      return [...prev, dayIdx].sort((a, b) => a - b);
    });
  };

  const handleSaveReminder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingChore) return;

    // Prompt for OS notification permission if enabling a reminder and not yet granted
    if (enabled) {
      try {
        const perm = await getPushPermissionStatus();
        if (perm === "prompt") {
          await requestPushNotifications();
        }
      } catch {}
    }

    const config: ChoreNudgeConfig = {
      enabled,
      time: time || "16:30",
      recurrence,
      oneTimeDate: recurrence === "once" ? (oneTimeDate || getTodayDateKey()) : undefined,
      days: recurrence === "custom_days" || recurrence === "weekly" ? customDays : undefined,
      nagMode,
      requirePhotoProofForNag: nagMode ? requirePhotoProofForNag : false,
      nagUntilPhotoProof: nagMode && requirePhotoProofForNag,
      nagIntervalMinutes: 10,
      message: message.trim() || undefined,
      choreTitle: editingChore,
      updatedAt: Date.now()
    };

    saveChoreNudgeRule(editingChore, config);
    setVersion(v => v + 1);
    setSavedFlash(true);
    onRemindersUpdated?.();
    setTimeout(() => setSavedFlash(false), 2200);
  };

  const handleEditorEnabledToggle = async (nextEnabled: boolean) => {
    setEnabled(nextEnabled);
    if (!editingChore) return;

    if (nextEnabled) {
      try {
        const perm = await getPushPermissionStatus();
        if (perm === "prompt") {
          await requestPushNotifications();
        }
      } catch {}
    }

    saveChoreNudgeRule(editingChore, {
      enabled: nextEnabled,
      time: time || "16:30",
      recurrence,
      oneTimeDate: recurrence === "once" ? (oneTimeDate || getTodayDateKey()) : undefined,
      days: recurrence === "custom_days" || recurrence === "weekly" ? customDays : undefined,
      nagMode,
      requirePhotoProofForNag: nagMode ? requirePhotoProofForNag : false,
      nagUntilPhotoProof: nagMode && requirePhotoProofForNag,
      nagIntervalMinutes: 10,
      message: message.trim() || undefined,
      choreTitle: editingChore,
      updatedAt: Date.now()
    });
    setVersion(v => v + 1);
    onRemindersUpdated?.();
  };

  const handleQuickToggle = (title: string) => {
    const existing = getChoreNudgeRule(title);
    const nextEnabled = !(existing?.enabled);
    saveChoreNudgeRule(title, {
      enabled: nextEnabled,
      time: existing?.time || "16:30",
      recurrence: existing?.recurrence || "daily",
      oneTimeDate: existing?.oneTimeDate,
      days: existing?.days,
      message: existing?.message,
      choreTitle: title,
      updatedAt: Date.now()
    });
    setVersion(v => v + 1);
    onRemindersUpdated?.();
  };

  return (
    <div
      className="fixed inset-0 z-50 modal-safe-area bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        className="max-w-md w-full max-h-full bg-slate-900 border border-slate-700 rounded-3xl shadow-2xl overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-4 bg-gradient-to-r from-amber-600/90 via-orange-600/85 to-rose-600/85 text-white flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            {editingChore ? (
              <button
                type="button"
                onClick={() => setEditingChore(null)}
                className="w-8 h-8 rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer shrink-0"
                aria-label="Back to all chores"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            ) : (
              <div className="w-9 h-9 rounded-2xl bg-white/20 flex items-center justify-center shrink-0">
                <Bell className="w-5 h-5 text-amber-100" />
              </div>
            )}
            <div className="min-w-0">
              <h2 className="text-sm font-black leading-tight truncate">
                {editingChore ? "Edit Chore Reminder" : "Chore Reminder Alerts"}
              </h2>
              <p className="text-[11px] text-white/85 truncate">
                {editingChore ? editingChore : "Schedule recurring or one-time alerts for any chore"}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer shrink-0"
            aria-label="Close Reminders"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4">
          {!editingChore ? (
            <div className="space-y-2" key={version}>
              {uniqueChoreTitles.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-400">
                  No chores found yet. Add chores in Manage → Chores first.
                </div>
              ) : (
                uniqueChoreTitles.map(title => {
                  const rule = getChoreNudgeRule(title);
                  const isActive = Boolean(rule?.enabled);
                  return (
                    <div
                      key={title}
                      onClick={() => loadChoreIntoEditor(title)}
                      className={`p-3 rounded-2xl border flex items-center justify-between gap-3 transition cursor-pointer ${
                        isActive
                          ? "bg-amber-500/10 border-amber-500/40 hover:bg-amber-500/15"
                          : "bg-slate-800/70 border-slate-700/70 hover:bg-slate-800"
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-extrabold text-white truncate">
                          {title}
                        </div>
                        <div className="text-[10px] mt-0.5 flex items-center gap-1.5 flex-wrap">
                          {isActive && rule ? (
                            <>
                              <span className="inline-flex items-center gap-1 font-bold text-amber-300">
                                <Clock className="w-3 h-3" />
                                <span>{formatTime24To12(rule.time)}</span>
                              </span>
                              <span className="text-slate-500">•</span>
                              <span className="text-slate-300 font-semibold">
                                {formatRecurrenceSummary(rule)}
                              </span>
                              {(rule.nagMode || rule.nagUntilPhotoProof) && (
                                <span className="px-1.5 py-0.5 rounded-md bg-rose-500/20 border border-rose-500/40 text-rose-300 font-black text-[9px]">
                                  🔁 10m{(rule.requirePhotoProofForNag ?? rule.nagUntilPhotoProof) ? " 📸" : ""}
                                </span>
                              )}
                            </>
                          ) : (
                            <span className="text-slate-400">Tap to set a reminder time</span>
                          )}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleQuickToggle(title);
                        }}
                        className={`w-11 h-6 rounded-full p-0.5 transition cursor-pointer shrink-0 flex items-center ${
                          isActive ? "bg-amber-500 justify-end" : "bg-slate-700 justify-start"
                        }`}
                        aria-label={`Toggle reminder for ${title}`}
                      >
                        <span className="w-5 h-5 rounded-full bg-white shadow-xs" />
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          ) : (
            <form onSubmit={handleSaveReminder} className="space-y-4">
              {/* Master Enable Toggle */}
              <label className="p-3 rounded-2xl bg-slate-800/80 border border-slate-700 flex items-center justify-between cursor-pointer">
                <div className="flex items-center gap-2.5">
                  <Bell className={`w-4 h-4 ${enabled ? "text-amber-400" : "text-slate-500"}`} />
                  <div>
                    <div className="text-xs font-black text-white">Alert Enabled</div>
                    <div className="text-[10px] text-slate-400">
                      Notifies assigned member if chore isn&apos;t done yet
                    </div>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={enabled}
                  onChange={(e) => handleEditorEnabledToggle(e.target.checked)}
                  className="w-5 h-5 accent-amber-500 rounded cursor-pointer"
                />
              </label>

              {/* Specific Time Picker + Quick Presets */}
              <div className="space-y-2">
                <label className="text-[11px] font-extrabold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-amber-400" />
                  <span>Alert Time</span>
                </label>
                <input
                  type="time"
                  value={time}
                  onChange={(e) => setTime(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white text-sm font-black focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
                <div className="grid grid-cols-3 gap-1.5">
                  {QUICK_NUDGE_TIME_PRESETS.map(p => (
                    <button
                      key={p.time}
                      type="button"
                      onClick={() => setTime(p.time)}
                      className={`py-1.5 px-2 rounded-xl border text-[10px] font-bold transition cursor-pointer text-center ${
                        time === p.time
                          ? "bg-amber-500/20 border-amber-400 text-amber-200"
                          : "bg-slate-800/70 border-slate-700 text-slate-300 hover:bg-slate-800"
                      }`}
                    >
                      <div>{p.display}</div>
                      <div className="text-[9px] opacity-75 truncate">{p.label}</div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Recurrence vs One-Time */}
              <div className="space-y-2">
                <label className="text-[11px] font-extrabold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                  <Repeat className="w-3.5 h-3.5 text-indigo-400" />
                  <span>Frequency / Recurrence</span>
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  {[
                    { id: "once", label: "One-Time", sub: "Specific date" },
                    { id: "daily", label: "Daily", sub: "Every day" },
                    { id: "weekdays", label: "Weekdays", sub: "Mon – Fri" },
                    { id: "custom_days", label: "Custom Days", sub: "Pick days of week" }
                  ].map(opt => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setRecurrence(opt.id as ReminderRecurrence)}
                      className={`p-2.5 rounded-xl border text-left transition cursor-pointer ${
                        recurrence === opt.id
                          ? "bg-indigo-600/25 border-indigo-400 text-white"
                          : "bg-slate-800/70 border-slate-700 text-slate-300 hover:bg-slate-800"
                      }`}
                    >
                      <div className="text-xs font-extrabold">{opt.label}</div>
                      <div className="text-[10px] text-slate-400">{opt.sub}</div>
                    </button>
                  ))}
                </div>

                {/* Date Picker for One-Time */}
                {recurrence === "once" && (
                  <div className="p-3 rounded-xl bg-slate-800/60 border border-slate-700 space-y-1.5">
                    <label className="text-[11px] font-bold text-slate-300 flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-amber-400" />
                      <span>Alert Date</span>
                    </label>
                    <input
                      type="date"
                      value={oneTimeDate}
                      onChange={(e) => setOneTimeDate(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs font-bold focus:outline-none focus:ring-2 focus:ring-amber-500"
                    />
                  </div>
                )}

                {/* Day-of-Week Pills for Custom Days / Weekly */}
                {(recurrence === "custom_days" || recurrence === "weekly") && (
                  <div className="p-3 rounded-xl bg-slate-800/60 border border-slate-700 space-y-2">
                    <div className="text-[11px] font-bold text-slate-300">
                      Select Days of the Week:
                    </div>
                    <div className="grid grid-cols-7 gap-1">
                      {DAY_PILLS.map(d => {
                        const active = customDays.includes(d.idx);
                        return (
                          <button
                            key={d.idx}
                            type="button"
                            onClick={() => toggleDay(d.idx)}
                            className={`py-2 rounded-xl border text-[11px] font-black transition cursor-pointer ${
                              active
                                ? "bg-indigo-500 text-white border-indigo-400 shadow-xs"
                                : "bg-slate-900 text-slate-400 border-slate-700 hover:bg-slate-800"
                            }`}
                          >
                            {d.short}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* Persistent Nag Mode (Repeat every 10 min until Done, with optional Photo Proof requirement) */}
              <div
                className={`p-3 rounded-2xl border space-y-2.5 transition ${
                  nagMode
                    ? "bg-rose-500/15 border-rose-500/50"
                    : "bg-slate-800/70 border-slate-700 hover:bg-slate-800"
                }`}
              >
                <label className="flex items-start justify-between gap-3 cursor-pointer">
                  <div className="space-y-0.5">
                    <div className="text-xs font-black text-white flex items-center gap-1.5">
                      <span>🔁 Parent Nag Mode (Every 10 Min Until Done)</span>
                    </div>
                    <div className="text-[10px] text-slate-300 leading-relaxed">
                      Keeps sending a fresh Reminder GIF alert every 10 minutes until the chore is checked off (auto-pauses at 10:30 PM).
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={nagMode}
                    onChange={(e) => setNagMode(e.target.checked)}
                    className="w-5 h-5 accent-rose-500 rounded cursor-pointer mt-0.5 shrink-0"
                  />
                </label>

                {nagMode && (
                  <label className="pt-2 border-t border-rose-500/30 flex items-center justify-between gap-3 cursor-pointer">
                    <div className="space-y-0.5">
                      <div className="text-[11px] font-extrabold text-amber-200 flex items-center gap-1.5">
                        <span>📸 Require Photo Proof to Stop Nag Mode</span>
                      </div>
                      <div className="text-[10px] text-slate-300">
                        Keep reminding every 10 min until photo proof is also uploaded.
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={requirePhotoProofForNag}
                      onChange={(e) => setRequirePhotoProofForNag(e.target.checked)}
                      className="w-4 h-4 accent-amber-500 rounded cursor-pointer shrink-0"
                    />
                  </label>
                )}
              </div>

              {/* Optional Custom Message */}
              <div className="space-y-1.5">
                <label className="text-[11px] font-extrabold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                  <span>Custom Alert Message (Optional)</span>
                </label>
                <input
                  type="text"
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder={`Friendly reminder to ${editingChore}!`}
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>

              {/* Save + Test Alert Buttons */}
              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  className="flex-1 py-3 px-4 rounded-2xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs shadow-md transition cursor-pointer flex items-center justify-center gap-2"
                >
                  {savedFlash ? (
                    <>
                      <Check className="w-4 h-4 stroke-[3]" />
                      <span>Saved &amp; Synced!</span>
                    </>
                  ) : (
                    <>
                      <Bell className="w-4 h-4" />
                      <span>Save Alert</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    if (!editingChore) return;
                    const perm = await getPushPermissionStatus();
                    if (perm === "prompt") {
                      await requestPushNotifications();
                    }
                    const headline = `⏰ Test Alert: ${editingChore}`;
                    const body = message.trim() || `Friendly reminder to ${editingChore} (${formatTime24To12(time)})!`;
                    sendDeviceNotification({ title: headline, body, tag: `test_reminder_${Date.now()}` }).catch(() => {});
                    const gifUrl = await getRandomReminderGif();
                    window.dispatchEvent(
                      new CustomEvent("household_reminder_alert_fired", {
                        detail: { headline, message: body, gifUrl, taskTitle: editingChore }
                      })
                    );
                  }}
                  className="py-3 px-3.5 rounded-2xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-amber-300 font-extrabold text-xs transition cursor-pointer shrink-0"
                  title="Send a test alert with a random Reminder GIF right now"
                >
                  Test Now
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
