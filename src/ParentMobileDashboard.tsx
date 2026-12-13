// Dedicated Mobile Parent Command Hub
// Streamlines the parent experience on smartphones and tablets with a modern, touch-friendly interface
// for Sunday inspections, chore verification, real-time nudges/praise, and allowance tracking.

import React, { useState, useMemo, useEffect, useRef } from "react";
import {
  ShieldCheck,
  CheckCircle2,
  Circle,
  Calendar,
  Wallet,
  Bell,
  Sparkles,
  Trophy,
  ChevronDown,
  ChevronUp,
  RotateCcw,
  Users,
  Smartphone,
  LayoutGrid,
  Check,
  AlertCircle,
  Pizza,
  ArrowRight,
  UserCheck,
  Gift,
  Settings,
  Camera,
  Clock,
  SlidersHorizontal,
  MessageSquare,
  Printer,
  Plus
} from "lucide-react";
import { getChoreCanonicalKey, normalizeTaskName } from "./choreUtils";
import { getKidRewardProfile } from "./rewardAccounts";
import { HouseholdSettingsModal, type SettingsTab } from "./HouseholdSettingsModal";
import { HouseholdManageModal, type ManageTab } from "./HouseholdManageModal";
import { ParentMonthlyCalendarModal } from "./ParentMonthlyCalendarModal";
import { ChoreRemindersModal } from "./ChoreRemindersModal";
import { buildOnePageScheduleHtml, triggerOnePageSchedulePrint, type PrintableScheduleOptions } from "./printOnePageSchedule";
import { unpairKid, broadcastLocalUpdate, subscribeToRealtimeSync } from "./firebaseSync";
import { saveActivityEvent, playHouseholdRemoteChime } from "./activityFeed";
import { ParentPhotoReviewModal } from "./ParentPhotoReviewModal";
import { ParentPhotoInboxModal } from "./ParentPhotoInboxModal";
import {
  getChoreNudgeRule,
  formatTime24To12,
  evaluateAndDispatchAutoNudges
} from "./choreNudgeRules";
import {
  getPhotoProofForChore,
  getPendingPhotoProofsCount,
  hasPendingPhotoRequest,
  savePhotoRequest,
  saveChorePhotoProof,
  type ChorePhotoProof,
  type ChorePhotoRequest
} from "./chorePhotoTypes";
import { getStoredActiveParentAdmin, saveActiveParentAdmin, getUserProfile, saveUserProfile, getPreferredName, calculateAge, type ParentPaymentWallets } from "./userProfiles";
import { getPushPermissionStatus, requestPushNotifications, type PushPermissionStatus } from "./pushNotificationService";

interface FamilyMember {
  name: string;
  role?: string;
  age?: number;
  type?: string;
  color?: string;
  active?: boolean;
}

interface ParentMobileDashboardProps {
  familyMembers: FamilyMember[];
  allKidsList: string[];
  activeSyncWeek: string;
  activeWeekDays: Array<{
    year: number;
    month: number;
    day: number;
    dateKey: string;
    dayOfWeekIndex: number;
  }>;
  monthSchedule: Record<string, Record<string | number, { who?: string; done?: boolean; kidsDone?: Record<string, boolean> }>>;
  hubMasterChores: Array<any>;
  signOffStatus: { done: boolean; who?: string };
  onToggleWeeklySignOff: () => void;
  onToggleKidChore: (dateKey: string, choreIndex: number, kidName: string, taskTitle: string, dayIdx: number) => void;
  onToggleWeeklyKidChore: (choreIndex: number, kidName: string, taskTitle: string) => void;
  getChoreStatus: (dateKey: string, choreIndex: number, taskTitle?: string) => any;
  getWeeklyKidsStatus: (choreIndex: number, taskTitle?: string) => Record<string, boolean>;
  monthlyIncentive?: string;
  monthlyGoalTarget?: number;
  topPerformer?: { name: string; done: number; total: number; pct: number } | null;
  onOpenInspection: () => void;
  onOpenLedger: () => void;
  onOpenNudgeModal: (kidName?: string, type?: "praise" | "nudge") => void;
  onOpenRewardModal?: (kidName?: string) => void;
  onOpenActivityFeed: () => void;
  onSwitchToMinionMode: (kidName?: string) => void;
  onToggleDesktopView: () => void;
  activitiesCount?: number;
  activeParentAdmin?: string;
  onSwitchParentAdmin?: (admin: string) => void;
  isPrimaryAdmin?: boolean;
  onShiftWeek?: (deltaWeeks: number) => void;
  onJumpToThisWeek?: () => void;
  lastInspectedKid?: string | null;
  onClearCompletedTasks?: () => void;
  onOpenCleanSlateModal?: () => void;
  onLaunchSpotlightTour?: () => void;
  onRestoreThomPreset?: () => void;
  onOpenSwitchDeviceRole?: () => void;
  isBiWeeklyHereThisWeek?: boolean;
  onToggleKidsWeek?: () => void;
  onFactoryResetApp?: () => void;
  onDeleteAccount?: () => void;
  onRegisterDismissModal?: (fn: () => boolean) => void;
  rosterPets?: Array<any>;
  onAddChore?: (
    choreName: string,
    details: {
      frequency: "daily" | "weekly" | "biweekly";
      category: string;
      defaultWho: string;
      notes: string;
      dayOfWeek?: number;
    }
  ) => void;
  onEditChore?: (
    choreIndex: number,
    editData: {
      task: string;
      oldTask: string;
      category: string;
      frequency: string;
      targetDay: string;
      rotationGroup: string;
      notes: string;
    }
  ) => void;
  onDeleteChore?: (choreIndex: number, taskTitle: string) => void;
  onAddMember?: (data: {
    firstName: string;
    lastName?: string;
    nickname?: string;
    birthday?: string;
    email?: string;
    role: "Parent" | "Kid";
    residency: string;
    active: boolean;
  }) => void;
  onUpdateMember?: (
    rowIndex_: number,
    patch: { name?: string; role?: string; residency?: string; active?: boolean }
  ) => void;
  onDeleteMember?: (rowIndex_: number, name: string) => void;
  onOpenMemberProfile?: (memberName: string) => void;
  onAddPet?: (name: string, type: string, routine: string, care: string, active: boolean) => void;
  onUpdatePet?: (
    rowIndex_: number,
    patch: { name?: string; type?: string; routine?: string; care?: string; active?: boolean }
  ) => void;
  onDeletePet?: (rowIndex_: number, petName: string) => void;
  onOpenChat?: () => void;
  unreadChatCount?: number;
  selectedYear?: number;
  selectedMonth?: number;
  onChangeMonth?: (year: number, month: number) => void;
  choreRows?: Array<{ index_: number; task: string; frequency?: string; targetDay?: string; category?: string }>;
  onUpdateChore?: (
    dateKey: string,
    choreIndex: number,
    patch: { who?: string; done?: boolean },
    optionalTaskTitle?: string
  ) => void;
  onAutoAssignMonth?: (regularSelected: string[], biWeeklySelected: string[]) => void;
  onClearMonth?: (year: number, month: number, mode: "all" | "checks") => void;
  onJumpToDateWeek?: (dateKey: string) => void;
}

const DAY_NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const FULL_DAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export const ParentMobileDashboard: React.FC<ParentMobileDashboardProps> = ({
  familyMembers = [],
  allKidsList = ["Sydney", "Cadence", "Mason"],
  activeSyncWeek,
  activeWeekDays = [],
  monthSchedule = {},
  hubMasterChores = [],
  signOffStatus,
  onToggleWeeklySignOff,
  onToggleKidChore,
  onToggleWeeklyKidChore,
  getChoreStatus,
  getWeeklyKidsStatus,
  monthlyIncentive = "$15 Allowance Bonus & Pizza Night Pick",
  monthlyGoalTarget = 25,
  topPerformer,
  onOpenInspection,
  onOpenLedger,
  onOpenNudgeModal,
  onOpenRewardModal,
  onOpenActivityFeed,
  onSwitchToMinionMode,
  onToggleDesktopView,
  activitiesCount = 0,
  activeParentAdmin: activeParentAdminProp,
  onSwitchParentAdmin,
  isPrimaryAdmin = true,
  onShiftWeek,
  onJumpToThisWeek,
  lastInspectedKid,
  onClearCompletedTasks,
  onOpenCleanSlateModal,
  onLaunchSpotlightTour,
  onRestoreThomPreset,
  onOpenSwitchDeviceRole,
  isBiWeeklyHereThisWeek,
  onToggleKidsWeek,
  onFactoryResetApp,
  onDeleteAccount,
  onRegisterDismissModal,
  rosterPets = [],
  onAddChore,
  onEditChore,
  onDeleteChore,
  onAddMember,
  onUpdateMember,
  onDeleteMember,
  onOpenMemberProfile,
  onAddPet,
  onUpdatePet,
  onDeletePet,
  onOpenChat,
  unreadChatCount = 0,
  selectedYear: selectedYearProp,
  selectedMonth: selectedMonthProp,
  onChangeMonth,
  choreRows = [],
  onUpdateChore,
  onAutoAssignMonth,
  onClearMonth,
  onJumpToDateWeek
}) => {
  const [internalAdmin, setInternalAdmin] = useState<string>(() => getStoredActiveParentAdmin());
  const currentAdmin = activeParentAdminProp || internalAdmin;
  const [showMyWalletsCard, setShowMyWalletsCard] = useState(false);
  const [walletDraft, setWalletDraft] = useState<ParentPaymentWallets>(() => {
    const prof = getUserProfile(activeParentAdminProp || getStoredActiveParentAdmin());
    return prof?.paymentWallets || {};
  });
  const [walletSavedFlash, setWalletSavedFlash] = useState(false);
  const [pushBannerStatus, setPushBannerStatus] = useState<PushPermissionStatus>("granted");
  const [pushBannerDismissed, setPushBannerDismissed] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem("weekly_chores_push_banner_dismissed") === "true";
    } catch {
      return false;
    }
  });

  useEffect(() => {
    getPushPermissionStatus().then(setPushBannerStatus).catch(() => {});
  }, []);

  useEffect(() => {
    const prof = getUserProfile(currentAdmin);
    setWalletDraft(prof?.paymentWallets || {});
  }, [currentAdmin]);

  const handleSaveMyWallets = () => {
    const prof = getUserProfile(currentAdmin);
    saveUserProfile({
      ...prof,
      role: "Parent",
      paymentWallets: {
        gpayLinked: Boolean(walletDraft.gpayLinked),
        gpayHandle: (walletDraft.gpayHandle || "").trim(),
        applePayLinked: Boolean(walletDraft.applePayLinked),
        applePayHandle: (walletDraft.applePayHandle || "").trim(),
        interacLinked: Boolean(walletDraft.interacLinked),
        interacEmail: (walletDraft.interacEmail || "").trim(),
        cashAppLinked: Boolean(walletDraft.cashAppLinked),
        cashAppHandle: (walletDraft.cashAppHandle || "").trim()
      }
    });
    setWalletSavedFlash(true);
    setTimeout(() => {
      setWalletSavedFlash(false);
      setShowMyWalletsCard(false);
    }, 1200);
  };

  useEffect(() => {
    const handleSync = (e: any) => {
      if (typeof e?.detail === "string" && e.detail.trim()) {
        setInternalAdmin(e.detail.trim());
      } else {
        setInternalAdmin(getStoredActiveParentAdmin());
      }
    };
    window.addEventListener("household_active_admin_updated", handleSync);
    return () => window.removeEventListener("household_active_admin_updated", handleSync);
  }, []);

  const handleSwitchAdmin = (admin: string) => {
    if (!isPrimaryAdmin) return;
    setInternalAdmin(admin);
    saveActiveParentAdmin(admin);
    if (onSwitchParentAdmin) onSwitchParentAdmin(admin);
  };

  // Determine today's dateKey to default selection
  const today = useMemo(() => new Date(), []);
  const todayDateKey = useMemo(() => {
    const pad = (n: number) => (n < 10 ? `0${n}` : `${n}`);
    return `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`;
  }, [today]);

  // Selected day within the active week (defaults to today if present, or first day)
  const [selectedDayIdx, setSelectedDayIdx] = useState<number>(() => {
    const foundIdx = activeWeekDays.findIndex(d => d.dateKey === todayDateKey);
    return foundIdx >= 0 ? foundIdx : 0;
  });

  const activeDay = activeWeekDays[selectedDayIdx] || activeWeekDays[0];

  // Left/right swipe gesture with live finger-tracking & slide-in/out animation
  const daySwipeTouchRef = useRef<{ x: number; y: number; locked: "x" | "y" | null } | null>(null);
  const [daySwipeOffset, setDaySwipeOffset] = useState<number>(0);
  const [daySwipeOpacity, setDaySwipeOpacity] = useState<number>(1);
  const [daySwipeAnimate, setDaySwipeAnimate] = useState<boolean>(false);

  const handleDaySwipeStart = (e: React.TouchEvent) => {
    if (e.touches.length !== 1) return;
    const t = e.touches[0];
    daySwipeTouchRef.current = { x: t.clientX, y: t.clientY, locked: null };
    setDaySwipeAnimate(false);
  };

  const handleDaySwipeMove = (e: React.TouchEvent) => {
    const st = daySwipeTouchRef.current;
    if (!st || e.touches.length !== 1) return;
    const t = e.touches[0];
    const dx = t.clientX - st.x;
    const dy = t.clientY - st.y;

    if (!st.locked) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      st.locked = Math.abs(dx) > Math.abs(dy) * 1.1 ? "x" : "y";
    }
    if (st.locked !== "x") return;

    const clamped = Math.max(-160, Math.min(160, dx));
    setDaySwipeOffset(clamped);
    setDaySwipeOpacity(Math.max(0.45, 1 - Math.abs(clamped) / 300));
  };

  const handleDaySwipeEnd = (e: React.TouchEvent) => {
    const st = daySwipeTouchRef.current;
    daySwipeTouchRef.current = null;
    if (!st || st.locked !== "x" || e.changedTouches.length === 0) {
      setDaySwipeAnimate(true);
      setDaySwipeOffset(0);
      setDaySwipeOpacity(1);
      return;
    }

    const dx = e.changedTouches[0].clientX - st.x;
    if (Math.abs(dx) < 52) {
      // Spring back cleanly if swipe didn't pass threshold
      setDaySwipeAnimate(true);
      setDaySwipeOffset(0);
      setDaySwipeOpacity(1);
      return;
    }

    const swipedRight = dx > 0;
    const goingNext = !swipedRight; // Swipe Left -> Next Day, Swipe Right -> Previous Day (natural carousel physics)
    // 1. Slide current day card out in the direction of the swipe
    setDaySwipeAnimate(true);
    setDaySwipeOffset(swipedRight ? 220 : -220);
    setDaySwipeOpacity(0);

    setTimeout(() => {
      // 2. Switch day (with seamless week rollover)
      if (goingNext) {
        if (selectedDayIdx < activeWeekDays.length - 1) {
          setSelectedDayIdx(selectedDayIdx + 1);
        } else if (onShiftWeek) {
          onShiftWeek(1);
          setSelectedDayIdx(0);
        }
      } else {
        if (selectedDayIdx > 0) {
          setSelectedDayIdx(selectedDayIdx - 1);
        } else if (onShiftWeek) {
          onShiftWeek(-1);
          setSelectedDayIdx(Math.max(0, activeWeekDays.length - 1));
        }
      }

      // 3. Position incoming day card on opposite side and glide smoothly into center
      setDaySwipeAnimate(false);
      setDaySwipeOffset(swipedRight ? -72 : 72);
      setDaySwipeOpacity(0.25);

      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          setDaySwipeAnimate(true);
          setDaySwipeOffset(0);
          setDaySwipeOpacity(1);
        });
      });
    }, 130);
  };

  // Accordion state for kid chore cards:
  // - Minimized (all false) by default when first opening the Parent Command Hub
  // - Retains state memory to keep the currently inspected kid's card maximized when returning from their page
  const [expandedKids, setExpandedKids] = useState<Record<string, boolean>>(() => {
    const init: Record<string, boolean> = {};
    allKidsList.forEach(k => {
      init[k] = Boolean(lastInspectedKid && k.toLowerCase() === lastInspectedKid.toLowerCase());
    });
    return init;
  });

  useEffect(() => {
    if (lastInspectedKid) {
      setExpandedKids(prev => ({
        ...prev,
        [lastInspectedKid]: true
      }));
    }
  }, [lastInspectedKid]);

  // Weekly Checklist Routine Accordion State:
  // - Minimized (false) by default when first opening the Parent Command Hub
  // - Retains session state memory when toggled or returning from child views
  const [expandedWeeklyChecklist, setExpandedWeeklyChecklist] = useState<boolean>(() => {
    try {
      if (typeof sessionStorage !== "undefined") {
        const saved = sessionStorage.getItem("weekly_chores_expanded_weekly_checklist");
        if (saved !== null) return saved === "true";
      }
    } catch {}
    return false;
  });

  const toggleWeeklyChecklist = () => {
    setExpandedWeeklyChecklist(prev => {
      const next = !prev;
      try {
        if (typeof sessionStorage !== "undefined") {
          sessionStorage.setItem("weekly_chores_expanded_weekly_checklist", String(next));
        }
      } catch {}
      return next;
    });
  };
  const [showSettingsModal, setShowSettingsModal] = useState<boolean>(false);
  const [settingsInitialTab, setSettingsInitialTab] = useState<SettingsTab>("appearance");
  const [showManageModal, setShowManageModal] = useState<boolean>(false);
  const [manageInitialTab, setManageInitialTab] = useState<ManageTab>("chores");
  const [showKidsPickerModal, setShowKidsPickerModal] = useState<boolean>(false);
  const [showAddWeekKidPicker, setShowAddWeekKidPicker] = useState<boolean>(false);
  const [extraWeekKidsByWeek, setExtraWeekKidsByWeek] = useState<Record<string, string[]>>(() => {
    try {
      const raw = localStorage.getItem("weekly_chores_extra_week_kids_v1");
      if (raw) return JSON.parse(raw);
    } catch {}
    return {};
  });
  const [showMonthlyCalendarModal, setShowMonthlyCalendarModal] = useState<boolean>(false);
  const [monthlyCalendarInitialMode, setMonthlyCalendarInitialMode] = useState<"calendar" | "autoassign">("calendar");
  const [showRemindersModal, setShowRemindersModal] = useState<boolean>(false);
  const [reminderTargetChore, setReminderTargetChore] = useState<string | null>(null);
  const [remindersVersion, setRemindersVersion] = useState<number>(0);
  const [activeParentReminderPopup, setActiveParentReminderPopup] = useState<{
    headline: string;
    message: string;
    gifUrl?: string;
    taskTitle?: string;
    choreIndex?: number;
    dateKey?: string;
  } | null>(null);
  const [printPreviewOpts, setPrintPreviewOpts] = useState<PrintableScheduleOptions | null>(null);
  const [printWeeklyNotes, setPrintWeeklyNotes] = useState<string>("");
  const [printPreviewZoom, setPrintPreviewZoom] = useState<"fit" | "full">("fit");
  const [selectedChoreAction, setSelectedChoreAction] = useState<{
    kidName: string;
    taskTitle: string;
    choreIndex: number;
    dateKey: string;
    done: boolean;
  } | null>(null);
  const [selectedReviewProof, setSelectedReviewProof] = useState<ChorePhotoProof | null>(null);
  const [showPhotoInbox, setShowPhotoInbox] = useState<boolean>(false);

  useEffect(() => {
    if (onRegisterDismissModal) {
      onRegisterDismissModal(() => {
        if (showRemindersModal) {
          setShowRemindersModal(false);
          return true;
        }
        if (printPreviewOpts) {
          setPrintPreviewOpts(null);
          return true;
        }
        if (selectedChoreAction) {
          setSelectedChoreAction(null);
          return true;
        }
        if (showMonthlyCalendarModal) {
          setShowMonthlyCalendarModal(false);
          return true;
        }
        if (showKidsPickerModal) {
          setShowKidsPickerModal(false);
          return true;
        }
        if (showManageModal) {
          setShowManageModal(false);
          return true;
        }
        if (showSettingsModal) {
          setShowSettingsModal(false);
          return true;
        }
        if (showPhotoInbox) {
          setShowPhotoInbox(false);
          return true;
        }
        if (selectedReviewProof) {
          setSelectedReviewProof(null);
          return true;
        }
        return false;
      });
    }
  }, [showRemindersModal, printPreviewOpts, selectedChoreAction, showMonthlyCalendarModal, showKidsPickerModal, showManageModal, showSettingsModal, showPhotoInbox, selectedReviewProof, onRegisterDismissModal]);

  const [photoRequestsVersion, setPhotoRequestsVersion] = useState<number>(0);
  const pendingPhotoCount = getPendingPhotoProofsCount();

  const handleRequestPhoto = (kidName: string, taskTitle: string, choreIndex: number, dateKey: string) => {
    const req: ChorePhotoRequest = {
      id: `req-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      dateKey,
      choreIndex,
      kidName,
      taskTitle,
      requestedBy: currentAdmin,
      requestedAt: Date.now(),
      fulfilled: false
    };
    savePhotoRequest(req);
    broadcastLocalUpdate({
      type: "PHOTO_REQUESTED",
      request: req
    });
    saveActivityEvent({
      id: `act-req-${Date.now()}`,
      timestamp: Date.now(),
      kidName,
      taskTitle: `Requested live photo proof for "${taskTitle}"! 📸`,
      action: "photo_requested",
      dateKey
    });
    playHouseholdRemoteChime();
    setPhotoRequestsVersion(v => v + 1);
  };

  useEffect(() => {
    return subscribeToRealtimeSync((msg: any) => {
      if (!msg) return;
      if (msg.type === "PHOTO_REQUESTED" && msg.request) {
        savePhotoRequest(msg.request);
        setPhotoRequestsVersion(v => v + 1);
      } else if (msg.type === "PHOTO_PROOF_SUBMITTED" && msg.proof) {
        saveChorePhotoProof(msg.proof);
        setPhotoRequestsVersion(v => v + 1);
      } else if (msg.type === "PHOTO_PROOF_VERIFIED" && msg.proof) {
        saveChorePhotoProof(msg.proof);
        setPhotoRequestsVersion(v => v + 1);
      }
    });
  }, []);

  // Listen for incoming in-app Reminder Alert GIF popups targeted at this Parent device
  useEffect(() => {
    const onReminderFired = (e: any) => {
      const detail = e?.detail;
      if (!detail) return;
      setActiveParentReminderPopup({
        headline: detail.headline || "⏰ Chore Reminder",
        message: detail.message || "",
        gifUrl: detail.gifUrl,
        taskTitle: detail.taskTitle,
        choreIndex: detail.choreIndex,
        dateKey: detail.dateKey
      });
    };
    window.addEventListener("household_reminder_alert_fired", onReminderFired);
    return () => window.removeEventListener("household_reminder_alert_fired", onReminderFired);
  }, []);

  // Immediate + 15-second check for automated scheduled chore reminders (uses local phone system clock & DST)
  useEffect(() => {
    const runAutoNudgeCheck = () => {
      try {
        const d = new Date();
        const todayKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
        const todayDayChores: Array<{ choreIndex: number; taskTitle: string; who: string; done: boolean; kidsDone?: Record<string, boolean> }> = [];

        const sourceRows = choreRows.length > 0
          ? choreRows
          : hubMasterChores.map((cr: any, idx: number) => ({
              index_: cr.index_ !== undefined ? cr.index_ : idx,
              task: cr.task || (cr.row ? cr.row[0] : "") || ""
            }));

        sourceRows.forEach((cr: any, idx: number) => {
          const taskTitle = cr.task || "";
          const cIndex = cr.index_ !== undefined ? cr.index_ : idx;
          const status = getChoreStatus(todayKey, cIndex, taskTitle);
          todayDayChores.push({
            choreIndex: cIndex,
            taskTitle,
            who: String(status?.who || "").trim(),
            done: Boolean(status?.done),
            kidsDone: status?.kidsDone || {}
          });
        });

        if (todayDayChores.length > 0) {
          evaluateAndDispatchAutoNudges({
            dateKey: todayKey,
            dayChores: todayDayChores,
            familyMembers: (familyMembers || []).map(m => ({ id: m.name, name: m.name, role: m.role, type: m.type }))
          });
        }
      } catch (err) {
        console.error("ParentMobileDashboard auto-nudge check error:", err);
      }
    };

    // Run immediately on mount & whenever schedule or reminder rules change (also syncs native OS alarms!)
    runAutoNudgeCheck();
    const timer = setInterval(runAutoNudgeCheck, 15000);
    return () => {
      clearInterval(timer);
    };
  }, [monthSchedule, choreRows, hubMasterChores, familyMembers, getChoreStatus, remindersVersion]);

  const toggleKidExpanded = (kidName: string) => {
    setExpandedKids(prev => ({ ...prev, [kidName]: !prev[kidName] }));
  };

  // Human-readable week range label (e.g. "Oct 12 – Oct 18, 2026")
  const weekLabel = useMemo(() => {
    if (!activeWeekDays || activeWeekDays.length === 0) return activeSyncWeek;
    const first = activeWeekDays[0];
    const last = activeWeekDays[activeWeekDays.length - 1];
    return `${MONTH_NAMES[first.month]} ${first.day} – ${MONTH_NAMES[last.month]} ${last.day}, ${last.year}`;
  }, [activeWeekDays, activeSyncWeek]);

  // Daily chores for the selected day, grouped by family member
  const choresByKidForSelectedDay = useMemo(() => {
    if (!activeDay) return {};
    const dayData = monthSchedule[activeDay.dateKey] || {};
    const result: Record<string, Array<{ chore: any; choreIndex: number; done: boolean; taskTitle: string }>> = {};

    allKidsList.forEach(k => { result[k] = []; });

    hubMasterChores.forEach((chore, idx) => {
      const f = String(chore.frequency || "").toLowerCase();
      const isDaily = f.includes("daily") || (!f.includes("bi") && !f.includes("once") && !f.includes("week"));
      if (!isDaily) return;

      const cKey = getChoreCanonicalKey(chore.task);
      const choreIndex = chore.index_ !== undefined ? chore.index_ : idx;
      const statusFromProp = getChoreStatus ? getChoreStatus(activeDay.dateKey, choreIndex, chore.task) : null;
      const choreStatus = (statusFromProp && (statusFromProp.hasExplicitRecord || statusFromProp.who || statusFromProp.done || statusFromProp.kidsDone))
        ? statusFromProp
        : (cKey ? dayData[cKey] : null) || dayData[choreIndex] || {};

      const who = String(choreStatus.who || "").trim();
      const whoLower = who.toLowerCase();
      const hasKidsDone = choreStatus.kidsDone && Object.keys(choreStatus.kidsDone).length > 0;
      const isGroupChore = hasKidsDone || whoLower === "all kids" || whoLower === "each child" || whoLower === "all non-casual";

      allKidsList.forEach(kid => {
        const kidLower = kid.toLowerCase();
        let assigned = false;
        let isDone = false;

        if (isGroupChore) {
          assigned = true;
          isDone = !!(choreStatus.kidsDone && choreStatus.kidsDone[kid]);
        } else if (whoLower.includes(kidLower)) {
          assigned = true;
          isDone = !!choreStatus.done;
        } else if (!whoLower && chore.assignedTo && String(chore.assignedTo).toLowerCase().includes(kidLower)) {
          assigned = true;
          isDone = !!choreStatus.done;
        }

        if (assigned) {
          result[kid].push({
            chore,
            choreIndex,
            done: isDone,
            taskTitle: chore.task
          });
        }
      });
    });

    return result;
  }, [activeDay, monthSchedule, hubMasterChores, allKidsList, getChoreStatus]);

  // Kids present for the active week: Full-Time kids + Bi-Weekly kids (if here this week) + manually added guests
  const extraKidsForActiveWeek = useMemo(
    () => extraWeekKidsByWeek[activeSyncWeek] || [],
    [extraWeekKidsByWeek, activeSyncWeek]
  );

  const presentKidsForWeek = useMemo(() => {
    return allKidsList.filter(kidName => {
      const mem = familyMembers.find(m => m.name.toLowerCase() === kidName.toLowerCase());
      const mType = String(mem?.type || "regular").toLowerCase();
      if (mType === "regular") return true;
      if (mType === "biweekly" && isBiWeeklyHereThisWeek) return true;
      if (extraKidsForActiveWeek.some(ek => ek.toLowerCase() === kidName.toLowerCase())) return true;
      return false;
    });
  }, [allKidsList, familyMembers, isBiWeeklyHereThisWeek, extraKidsForActiveWeek]);

  const absentKidsForWeek = useMemo(() => {
    const presentSet = new Set(presentKidsForWeek.map(k => k.toLowerCase()));
    return allKidsList.filter(k => !presentSet.has(k.toLowerCase()));
  }, [allKidsList, presentKidsForWeek]);

  const handleAddExtraKidForWeek = (kidName: string) => {
    setExtraWeekKidsByWeek(prev => {
      const cur = prev[activeSyncWeek] || [];
      if (cur.some(k => k.toLowerCase() === kidName.toLowerCase())) return prev;
      const next = { ...prev, [activeSyncWeek]: [...cur, kidName] };
      try {
        localStorage.setItem("weekly_chores_extra_week_kids_v1", JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  const handleRemoveExtraKidForWeek = (kidName: string) => {
    setExtraWeekKidsByWeek(prev => {
      const cur = prev[activeSyncWeek] || [];
      const next = { ...prev, [activeSyncWeek]: cur.filter(k => k.toLowerCase() !== kidName.toLowerCase()) };
      try {
        localStorage.setItem("weekly_chores_extra_week_kids_v1", JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  // Weekly checklist items (e.g. Tidy Bedrooms, Personal Laundry)
  const weeklyChecklistItems = useMemo(() => {
    const items = [
      { choreIndex: 10, title: "Tidy Bedrooms & Morning Routine", category: "Bedrooms" },
      { choreIndex: 11, title: "Personal Laundry & Fold/Put Away", category: "Laundry" },
      { choreIndex: 12, title: "Feeding Station & Pet Care", category: "Pets" }
    ];
    return items.map(item => {
      const kidsStatus = getWeeklyKidsStatus ? getWeeklyKidsStatus(item.choreIndex, item.title) : {};
      return {
        ...item,
        kidsStatus
      };
    });
  }, [getWeeklyKidsStatus]);

  return (
    <div className="min-h-screen bg-slate-100 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col font-sans pb-24 transition-colors">
      {/* Sticky Mobile Parent App Bar */}
      <header
        className="sticky top-0 z-40 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 px-3.5 sm:px-4 py-3 shadow-xs dark:shadow-lg transition-colors"
        style={{ paddingTop: "calc(0.75rem + max(env(safe-area-inset-top, 0px), var(--safe-area-inset-top, 0px)))" }}
      >
        <div className="flex items-center justify-between gap-2 sm:gap-3">
          {/* Brand & Parent Persona (Dedicated to this parent) */}
          <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => onOpenMemberProfile?.(currentAdmin)}
              className="w-9 h-9 sm:w-10 sm:h-10 rounded-2xl bg-gradient-to-tr from-amber-500 to-orange-500 flex items-center justify-center shadow-md shadow-orange-500/20 text-white shrink-0 overflow-hidden cursor-pointer hover:brightness-110 transition"
              title="Tap to edit your profile & custom photo avatar"
            >
              {getUserProfile(currentAdmin)?.avatarUrl ? (
                <img
                  src={getUserProfile(currentAdmin).avatarUrl}
                  alt={currentAdmin}
                  className="w-full h-full object-cover"
                />
              ) : (
                <ShieldCheck className="w-5 h-5 sm:w-6 sm:h-6" />
              )}
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h1 className="text-xs sm:text-sm font-black text-slate-900 dark:text-white tracking-tight leading-tight truncate">
                  {getPreferredName(getUserProfile(currentAdmin), currentAdmin)}&apos;s Hub
                </h1>
                <span className="hidden sm:inline-flex text-[9px] font-extrabold px-1.5 py-0.2 rounded-md bg-amber-400/20 text-amber-700 dark:text-amber-400 border border-amber-400/30 whitespace-nowrap">
                  Parent
                </span>
              </div>
              <div className="text-[10px] sm:text-[11px] text-slate-500 dark:text-slate-400 font-medium truncate">
                {isPrimaryAdmin ? "Parent Command Page" : "Co-Parent Command Page"}
              </div>
            </div>
          </div>

          {/* Top Actions: Activity Feed, Camera & Settings Menu */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Live Family Hub Chat Button */}
            {onOpenChat && (
              <button
                type="button"
                onClick={onOpenChat}
                className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 flex items-center justify-center transition cursor-pointer relative"
                title="Open Family Hub Chat"
              >
                <MessageSquare className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                {unreadChatCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 bg-rose-500 text-white text-[9px] font-black rounded-full flex items-center justify-center border-2 border-white dark:border-slate-900 font-mono shadow-xs animate-bounce">
                    {unreadChatCount > 9 ? "9+" : unreadChatCount}
                  </span>
                )}
              </button>
            )}

            {/* Live Household Activity Feed Button */}
            <button
              type="button"
              onClick={onOpenActivityFeed}
              className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 flex items-center justify-center transition cursor-pointer relative"
              title="Open Household Activity Feed"
            >
              <Bell className="w-4 h-4 text-amber-500 dark:text-amber-400" />
              {activitiesCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 bg-indigo-500 text-white text-[9px] font-black rounded-full flex items-center justify-center border-2 border-white dark:border-slate-900 font-mono shadow-xs">
                  {activitiesCount > 99 ? "99+" : activitiesCount}
                </span>
              )}
            </button>

            {/* Chore Photo Proofs Inbox Button */}
            <button
              type="button"
              onClick={() => setShowPhotoInbox(true)}
              className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 flex items-center justify-center transition cursor-pointer relative"
              title="Chore Photo Proofs Inbox"
            >
              <Camera className="w-4 h-4 text-indigo-500 dark:text-indigo-400" />
              {pendingPhotoCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 bg-rose-500 text-white text-[9px] font-black rounded-full flex items-center justify-center border-2 border-white dark:border-slate-900 font-mono shadow-xs animate-pulse">
                  {pendingPhotoCount}
                </span>
              )}
            </button>

            {/* Household Settings Menu Button */}
            <button
              type="button"
              onClick={() => {
                setSettingsInitialTab("appearance");
                setShowSettingsModal(true);
              }}
              className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 flex items-center justify-center transition cursor-pointer"
              title="Household Settings & Preferences"
            >
              <Settings className="w-4 h-4 text-slate-600 dark:text-slate-300" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Streamlined Mobile Content */}
      <main
        className="p-4 space-y-4 max-w-lg mx-auto w-full pb-32"
        style={{ paddingBottom: "calc(7rem + max(env(safe-area-inset-bottom, 0px), var(--safe-area-inset-bottom, 0px)))" }}
      >
        {/* One-Tap Push Notifications Prompt Banner (shown until enabled or dismissed) */}
        {pushBannerStatus === "prompt" && !pushBannerDismissed && (
          <div className="p-3 rounded-2xl bg-indigo-950/80 border border-indigo-500/40 flex items-center justify-between gap-2.5 shadow-md">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-indigo-500/20 text-indigo-300 border border-indigo-400/30 flex items-center justify-center shrink-0">
                <Bell className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-extrabold text-white leading-tight">
                  Enable Push Notifications
                </div>
                <div className="text-[10px] text-indigo-200/80 truncate">
                  Get instant alerts for chore completions, nudges &amp; photo proofs
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={async () => {
                  const status = await requestPushNotifications();
                  setPushBannerStatus(status);
                }}
                className="px-2.5 py-1.5 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-white font-black text-[11px] transition cursor-pointer"
              >
                Enable
              </button>
              <button
                type="button"
                onClick={() => {
                  setPushBannerDismissed(true);
                  try {
                    sessionStorage.setItem("weekly_chores_push_banner_dismissed", "true");
                  } catch {}
                }}
                className="px-1.5 py-1 text-slate-400 hover:text-white text-xs font-bold cursor-pointer"
                title="Dismiss"
              >
                ✕
              </button>
            </div>
          </div>
        )}

        {/* Streamlined Sunday Inspection Action Bar */}
        <div
          onClick={onOpenInspection}
          className={`p-3 rounded-2xl border transition cursor-pointer relative overflow-hidden shadow-md flex items-center justify-between gap-3 group ${
            signOffStatus.done
              ? "bg-slate-800/90 border-emerald-500/30 hover:border-emerald-500/50"
              : "bg-slate-800/90 border-amber-500/30 hover:border-amber-500/50"
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            {/* Status Icon */}
            <div
              className={`w-9 h-9 rounded-xl flex items-center justify-center shadow-sm shrink-0 transition group-hover:scale-105 ${
                signOffStatus.done
                  ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30"
                  : "bg-gradient-to-tr from-amber-500 to-orange-500 text-slate-950 font-black shadow-orange-500/20"
              }`}
            >
              {signOffStatus.done ? (
                <CheckCircle2 className="w-5 h-5" />
              ) : (
                <ShieldCheck className="w-5 h-5 text-slate-950" />
              )}
            </div>

            {/* Title & Status */}
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-extrabold text-xs text-white tracking-tight">
                  Sunday Inspection
                </span>
                <span
                  className={`inline-flex items-center text-[10px] font-black uppercase tracking-wide px-2 py-0.5 rounded-lg border ${
                    signOffStatus.done
                      ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/30"
                      : "bg-amber-500/15 text-amber-300 border-amber-500/30"
                  }`}
                >
                  {signOffStatus.done ? "Verified ✓" : "Pending Sign-Off"}
                </span>
              </div>
              <div className="text-[10px] text-slate-400 font-medium truncate mt-0.5">
                {weekLabel}
              </div>
            </div>
          </div>

          {/* Action Trigger Button */}
          <div
            className={`py-1.5 px-3 rounded-xl text-xs font-black flex items-center gap-1.5 shrink-0 transition shadow-xs ${
              signOffStatus.done
                ? "bg-slate-700/70 text-emerald-300 border border-emerald-500/30 group-hover:bg-slate-700"
                : "bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 font-black shadow-orange-500/20 group-hover:brightness-105"
            }`}
          >
            <span>{signOffStatus.done ? "Review" : "Sign Off"}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </div>
        </div>

        {/* Quick Command Tiles (Nudge, Ledger, Rewards, Minions) */}
        <div className="grid grid-cols-4 gap-2">
          {/* Nudge */}
          <button
            type="button"
            onClick={() => onOpenNudgeModal()}
            className="py-3 px-2 bg-slate-800/80 hover:bg-slate-800 border border-slate-700/80 rounded-2xl flex flex-col items-center justify-center text-center transition cursor-pointer shadow-md group"
          >
            <div className="w-10 h-10 rounded-2xl bg-orange-500/15 text-orange-400 border border-orange-500/20 flex items-center justify-center mb-1.5 group-hover:scale-105 transition">
              <Sparkles className="w-5 h-5" />
            </div>
            <span className="text-xs font-black text-white leading-tight">Nudge</span>
          </button>

          {/* Allowance Ledger */}
          <button
            type="button"
            onClick={onOpenLedger}
            className="py-3 px-2 bg-slate-800/80 hover:bg-slate-800 border border-slate-700/80 rounded-2xl flex flex-col items-center justify-center text-center transition cursor-pointer shadow-md group"
          >
            <div className="w-10 h-10 rounded-2xl bg-emerald-500/15 text-emerald-400 border border-emerald-500/20 flex items-center justify-center mb-1.5 group-hover:scale-105 transition">
              <Wallet className="w-5 h-5" />
            </div>
            <span className="text-xs font-black text-white leading-tight">Ledger</span>
          </button>

          {/* Digital Rewards */}
          <button
            type="button"
            onClick={() => onOpenRewardModal?.()}
            className="py-3 px-2 bg-slate-800/80 hover:bg-slate-800 border border-slate-700/80 rounded-2xl flex flex-col items-center justify-center text-center transition cursor-pointer shadow-md group"
          >
            <div className="w-10 h-10 rounded-2xl bg-amber-500/15 text-amber-400 border border-amber-500/20 flex items-center justify-center mb-1.5 group-hover:scale-105 transition">
              <Gift className="w-5 h-5" />
            </div>
            <span className="text-xs font-black text-white leading-tight">Rewards</span>
          </button>

          {/* Switch to Kid Minions Mode (Primary Admin) or Manage Household (Co-Parent) */}
          {isPrimaryAdmin ? (
            <button
              type="button"
              onClick={() => setShowKidsPickerModal(true)}
              className="py-3 px-2 bg-slate-800/80 hover:bg-slate-800 border border-slate-700/80 rounded-2xl flex flex-col items-center justify-center text-center transition cursor-pointer shadow-md group"
            >
              <div className="w-10 h-10 rounded-2xl bg-indigo-500/15 text-indigo-400 border border-indigo-500/20 flex items-center justify-center mb-1.5 group-hover:scale-105 transition">
                <Users className="w-5 h-5" />
              </div>
              <span className="text-xs font-black text-white leading-tight">Kids</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                setManageInitialTab("chores");
                setShowManageModal(true);
              }}
              className="py-3 px-2 bg-slate-800/80 hover:bg-slate-800 border border-slate-700/80 rounded-2xl flex flex-col items-center justify-center text-center transition cursor-pointer shadow-md group"
            >
              <div className="w-10 h-10 rounded-2xl bg-indigo-500/15 text-indigo-400 border border-indigo-500/20 flex items-center justify-center mb-1.5 group-hover:scale-105 transition">
                <SlidersHorizontal className="w-5 h-5" />
              </div>
              <span className="text-xs font-black text-white leading-tight">Manage</span>
            </button>
          )}
        </div>

        {/* Manage Chores, Members & Pets Quick Bar (Primary Parent & Co-Parent) */}
        <div className="bg-slate-800/60 border border-slate-700/70 rounded-2xl p-2.5 flex items-center justify-between gap-2">
          <span className="text-[11px] font-extrabold text-slate-300 pl-1 shrink-0">
            Add / Edit:
          </span>
          <div className="grid grid-cols-4 gap-1.5 flex-1">
            <button
              type="button"
              onClick={() => {
                setManageInitialTab("chores");
                setShowManageModal(true);
              }}
              className="py-1.5 px-1.5 rounded-xl bg-slate-900/80 hover:bg-indigo-600/25 border border-slate-700 hover:border-indigo-400/50 text-indigo-200 font-bold text-[10px] sm:text-[11px] transition cursor-pointer text-center"
            >
              📋 Chores
            </button>
            <button
              type="button"
              onClick={() => {
                setManageInitialTab("members");
                setShowManageModal(true);
              }}
              className="py-1.5 px-1.5 rounded-xl bg-slate-900/80 hover:bg-indigo-600/25 border border-slate-700 hover:border-indigo-400/50 text-indigo-200 font-bold text-[10px] sm:text-[11px] transition cursor-pointer text-center"
            >
              👥 Members
            </button>
            <button
              type="button"
              onClick={() => {
                setManageInitialTab("pets");
                setShowManageModal(true);
              }}
              className="py-1.5 px-1.5 rounded-xl bg-slate-900/80 hover:bg-amber-600/25 border border-slate-700 hover:border-amber-400/50 text-amber-200 font-bold text-[10px] sm:text-[11px] transition cursor-pointer text-center"
            >
              🐾 Pets
            </button>
            <button
              type="button"
              onClick={() => {
                setReminderTargetChore(null);
                setShowRemindersModal(true);
              }}
              className="py-1.5 px-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/35 text-amber-200 font-bold text-[10px] sm:text-[11px] transition cursor-pointer text-center"
            >
              ⏰ Alerts
            </button>
          </div>
        </div>

        {/* Monthly Incentive Bar */}
        <div className="bg-slate-800/60 border border-slate-700/70 rounded-2xl p-3 flex items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-amber-500/15 text-amber-400 border border-amber-500/20 flex items-center justify-center shrink-0">
              <Trophy className="w-4 h-4" />
            </div>
            <div>
              <div className="font-extrabold text-white text-[11px] leading-tight">
                {monthlyIncentive}
              </div>
              <div className="text-[10px] text-slate-400 mt-0.5">
                Leader: <strong className="text-amber-300 font-bold">{topPerformer ? `${topPerformer.name} (${topPerformer.done}/${monthlyGoalTarget})` : "Tied"}</strong>
              </div>
            </div>
          </div>
          <span className="text-[10px] font-bold px-2 py-0.5 bg-amber-400/10 text-amber-300 border border-amber-400/20 rounded-lg shrink-0">
            Goal: {monthlyGoalTarget}
          </span>
        </div>

        {/* Parent / Co-Parent Payout Wallets (G-Pay, Apple Pay, Interac, Cash App) */}
        <div className="bg-slate-800/60 border border-slate-700/70 rounded-2xl overflow-hidden text-xs">
          <button
            type="button"
            onClick={() => setShowMyWalletsCard(v => !v)}
            className="w-full p-3 flex items-center justify-between gap-2 text-left hover:bg-slate-800/90 transition cursor-pointer"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-sky-500/15 text-sky-400 border border-sky-500/20 flex items-center justify-center shrink-0 text-sm">
                💳
              </div>
              <div className="min-w-0">
                <div className="font-extrabold text-white text-[11px] leading-tight flex items-center gap-1.5 flex-wrap">
                  <span>{getPreferredName(getUserProfile(currentAdmin), currentAdmin)}&apos;s Payout Wallets</span>
                  {walletSavedFlash && (
                    <span className="text-[10px] font-black text-emerald-400">Saved ✓</span>
                  )}
                </div>
                <div className="text-[10px] text-slate-400 mt-0.5 truncate">
                  {[
                    walletDraft.gpayLinked && "G-Pay",
                    walletDraft.applePayLinked && "Apple Pay",
                    walletDraft.interacLinked && "Interac",
                    walletDraft.cashAppLinked && "Cash App / Venmo"
                  ]
                    .filter(Boolean)
                    .join(" • ") || "Tap to link Google Pay, Apple Pay, Interac, or Cash App"}
                </div>
              </div>
            </div>
            <span className="text-[10px] font-bold text-indigo-300 shrink-0">
              {showMyWalletsCard ? "Hide ▲" : "Link ▾"}
            </span>
          </button>

          {showMyWalletsCard && (
            <div className="px-3 pb-3 pt-1 border-t border-slate-700/60 space-y-2.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {/* Google Pay */}
                <div className={`p-2.5 rounded-xl border space-y-1.5 ${walletDraft.gpayLinked ? "bg-sky-500/10 border-sky-400/50" : "bg-slate-900/70 border-slate-700"}`}>
                  <label className="flex items-center justify-between gap-2 cursor-pointer">
                    <span className="font-bold text-xs text-white">💳 Google Pay (G-Pay)</span>
                    <input
                      type="checkbox"
                      checked={Boolean(walletDraft.gpayLinked)}
                      onChange={e => setWalletDraft(prev => ({ ...prev, gpayLinked: e.target.checked }))}
                      className="w-4 h-4 accent-sky-500 rounded"
                    />
                  </label>
                  {walletDraft.gpayLinked && (
                    <input
                      type="text"
                      value={walletDraft.gpayHandle || ""}
                      onChange={e => setWalletDraft(prev => ({ ...prev, gpayHandle: e.target.value }))}
                      placeholder="G-Pay email or phone"
                      className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-white text-[11px]"
                    />
                  )}
                </div>

                {/* Apple Pay */}
                <div className={`p-2.5 rounded-xl border space-y-1.5 ${walletDraft.applePayLinked ? "bg-slate-200/10 border-slate-300/50" : "bg-slate-900/70 border-slate-700"}`}>
                  <label className="flex items-center justify-between gap-2 cursor-pointer">
                    <span className="font-bold text-xs text-white">🍎 Apple Pay / Apple Cash</span>
                    <input
                      type="checkbox"
                      checked={Boolean(walletDraft.applePayLinked)}
                      onChange={e => setWalletDraft(prev => ({ ...prev, applePayLinked: e.target.checked }))}
                      className="w-4 h-4 accent-slate-300 rounded"
                    />
                  </label>
                  {walletDraft.applePayLinked && (
                    <input
                      type="text"
                      value={walletDraft.applePayHandle || ""}
                      onChange={e => setWalletDraft(prev => ({ ...prev, applePayHandle: e.target.value }))}
                      placeholder="Apple ID email or phone"
                      className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-white text-[11px]"
                    />
                  )}
                </div>

                {/* Interac e-Transfer */}
                <div className={`p-2.5 rounded-xl border space-y-1.5 ${walletDraft.interacLinked ? "bg-amber-500/10 border-amber-400/50" : "bg-slate-900/70 border-slate-700"}`}>
                  <label className="flex items-center justify-between gap-2 cursor-pointer">
                    <span className="font-bold text-xs text-white">🏦 Interac e-Transfer</span>
                    <input
                      type="checkbox"
                      checked={Boolean(walletDraft.interacLinked)}
                      onChange={e => setWalletDraft(prev => ({ ...prev, interacLinked: e.target.checked }))}
                      className="w-4 h-4 accent-amber-500 rounded"
                    />
                  </label>
                  {walletDraft.interacLinked && (
                    <input
                      type="email"
                      value={walletDraft.interacEmail || ""}
                      onChange={e => setWalletDraft(prev => ({ ...prev, interacEmail: e.target.value }))}
                      placeholder="Bank e-Transfer email"
                      className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-white text-[11px]"
                    />
                  )}
                </div>

                {/* Cash App / Venmo */}
                <div className={`p-2.5 rounded-xl border space-y-1.5 ${walletDraft.cashAppLinked ? "bg-emerald-500/10 border-emerald-400/50" : "bg-slate-900/70 border-slate-700"}`}>
                  <label className="flex items-center justify-between gap-2 cursor-pointer">
                    <span className="font-bold text-xs text-white">🟢 Cash App / Venmo</span>
                    <input
                      type="checkbox"
                      checked={Boolean(walletDraft.cashAppLinked)}
                      onChange={e => setWalletDraft(prev => ({ ...prev, cashAppLinked: e.target.checked }))}
                      className="w-4 h-4 accent-emerald-500 rounded"
                    />
                  </label>
                  {walletDraft.cashAppLinked && (
                    <input
                      type="text"
                      value={walletDraft.cashAppHandle || ""}
                      onChange={e => setWalletDraft(prev => ({ ...prev, cashAppHandle: e.target.value }))}
                      placeholder="$cashtag or @venmo"
                      className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-white text-[11px]"
                    />
                  )}
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleSaveMyWallets}
                  className="px-4 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-black text-xs transition cursor-pointer shadow-sm"
                >
                  Save My Wallets
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Horizontal Day Selector Bar */}
        <div>
          <div className="flex items-center justify-between gap-2 mb-2 flex-wrap">
            <div className="flex items-center gap-1.5 min-w-0">
              <Calendar className="w-4 h-4 text-amber-400 shrink-0" />
              <h3 className="text-xs font-black uppercase tracking-wider text-slate-300 truncate">
                Chores for {FULL_DAY_NAMES[activeDay?.dayOfWeekIndex || 0]} ({MONTH_NAMES[activeDay?.month || 0]} {activeDay?.day})
              </h3>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              {onShiftWeek && (
                <button
                  type="button"
                  onClick={() => onShiftWeek(-1)}
                  className="px-2 py-0.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 text-[10px] font-bold transition cursor-pointer"
                  title="Previous Week"
                >
                  ‹ Prev
                </button>
              )}
              {activeDay?.dateKey === todayDateKey ? (
                <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                  Today
                </span>
              ) : onJumpToThisWeek ? (
                <button
                  type="button"
                  onClick={onJumpToThisWeek}
                  className="px-2 py-0.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/30 text-emerald-300 text-[10px] font-bold transition cursor-pointer"
                  title="Jump back to This Week"
                >
                  This Wk
                </button>
              ) : null}
              {onShiftWeek && (
                <button
                  type="button"
                  onClick={() => onShiftWeek(1)}
                  className="px-2 py-0.5 rounded-lg bg-indigo-500/20 hover:bg-indigo-500/30 border border-indigo-400/40 text-indigo-200 text-[10px] font-bold transition cursor-pointer"
                  title="Jump to Next Week"
                >
                  Next Wk ›
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-7 gap-1.5 bg-slate-800/60 p-1.5 rounded-2xl border border-slate-700/70">
            {activeWeekDays.map((day, idx) => {
              const isSelected = idx === selectedDayIdx;
              const isToday = day.dateKey === todayDateKey;
              return (
                <button
                  key={day.dateKey}
                  type="button"
                  onClick={() => setSelectedDayIdx(idx)}
                  className={`py-2 rounded-xl flex flex-col items-center justify-center transition cursor-pointer relative ${
                    isSelected
                      ? "bg-amber-500 text-slate-950 shadow-md font-black"
                      : "hover:bg-slate-700/60 text-slate-300 font-bold"
                  }`}
                >
                  <span className="text-[10px] uppercase">{DAY_NAMES[day.dayOfWeekIndex]}</span>
                  <span className="text-xs mt-0.5">{day.day}</span>
                  {isToday && (
                    <span
                      className={`w-1.5 h-1.5 rounded-full mt-0.5 ${
                        isSelected ? "bg-slate-950" : "bg-emerald-400"
                      }`}
                    />
                  )}
                </button>
              );
            })}
          </div>
          {/* Schedule Tools Bar: Month Calendar, Auto-Assign, Print 1-Page, Clear Month */}
          {onAutoAssignMonth && onClearMonth && onUpdateChore && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 mt-2">
              <button
                type="button"
                onClick={() => {
                  setMonthlyCalendarInitialMode("calendar");
                  setShowMonthlyCalendarModal(true);
                }}
                className="py-2 px-2 rounded-xl bg-slate-800/80 hover:bg-slate-800 border border-slate-700/80 text-indigo-200 font-extrabold text-[11px] flex items-center justify-center gap-1 transition cursor-pointer shadow-xs"
              >
                <Calendar className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                <span>Month View</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMonthlyCalendarInitialMode("autoassign");
                  setShowMonthlyCalendarModal(true);
                }}
                className="py-2 px-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/35 text-amber-200 font-extrabold text-[11px] flex items-center justify-center gap-1 transition cursor-pointer shadow-xs"
              >
                <Sparkles className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span>Auto-Assign</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const sourceRows = choreRows.length > 0 ? choreRows : hubMasterChores.map((c: any, i: number) => ({
                    index_: c.index_ !== undefined ? c.index_ : i,
                    task: c.task || "",
                    frequency: c.frequency,
                    targetDay: c.targetDay
                  }));
                  setPrintPreviewOpts({
                    householdName: `${getPreferredName(getUserProfile(currentAdmin), currentAdmin)}'s Hub`,
                    weekLabel,
                    activeWeekDays,
                    choreRows: sourceRows,
                    getChoreStatus,
                    presentKids: presentKidsForWeek,
                    weeklyChecklistItems,
                    getDisplayName: (rawName: string) => {
                      const mem = familyMembers.find(m => m.name.toLowerCase() === rawName.toLowerCase());
                      return getPreferredName(getUserProfile(rawName, mem), rawName);
                    }
                  });
                }}
                className="py-2 px-2 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/35 text-sky-200 font-extrabold text-[11px] flex items-center justify-center gap-1 transition cursor-pointer shadow-xs"
              >
                <Printer className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                <span>Print Week</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const y = selectedYearProp ?? new Date().getFullYear();
                  const m = selectedMonthProp ?? new Date().getMonth();
                  if (window.confirm(`Clear all chore assignments and completions for ${MONTH_NAMES[m]} ${y}?`)) {
                    onClearMonth(y, m, "all");
                  }
                }}
                className="py-2 px-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-300 font-extrabold text-[11px] flex items-center justify-center gap-1 transition cursor-pointer shadow-xs"
              >
                <RotateCcw className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                <span>Clear Month</span>
              </button>
            </div>
          )}
        </div>

        {/* Streamlined Daily Assigned Chores List (Shows ALL Assigned Chores for Selected Day — Kids & Parents, Daily & Weekly) */}
        {(() => {
          const sourceRows = choreRows.length > 0
            ? choreRows
            : hubMasterChores.map((c: any, idx: number) => ({
                index_: c.index_ !== undefined ? c.index_ : idx,
                task: c.task || ""
              }));

          const dayChoresFlat: Array<{
            assigneeName: string;
            preferredName: string;
            isKid: boolean;
            color: string;
            choreIndex: number;
            taskTitle: string;
            done: boolean;
          }> = [];

          if (activeDay) {
            sourceRows.forEach(chore => {
              const tLow = String(chore.task || "").toLowerCase();
              if (tLow.includes("tidy bedroom") || tLow.includes("personal laundry") || tLow.includes("kids laundry")) {
                return; // Multi-kid checklists live in Weekly Checklist Routines below
              }
              const st = getChoreStatus(activeDay.dateKey, chore.index_, chore.task);
              const rawWho = String(st?.who || "").trim();
              if (!rawWho) return;

              const mem = familyMembers.find(m => m.name.toLowerCase() === rawWho.toLowerCase());
              const isKidMember = allKidsList.some(k => k.toLowerCase() === rawWho.toLowerCase());
              const kp = getUserProfile(rawWho, mem);
              const preferredName = getPreferredName(kp, rawWho);
              const color = mem?.color || (isKidMember ? "#6366F1" : "#38BDF8");

              dayChoresFlat.push({
                assigneeName: rawWho,
                preferredName,
                isKid: isKidMember,
                color,
                choreIndex: chore.index_,
                taskTitle: chore.task,
                done: !!st?.done
              });
            });
          }

          const totalDayChores = dayChoresFlat.length;
          const completedDayChores = dayChoresFlat.filter(c => c.done).length;

          const swipeCardStyle: React.CSSProperties = {
            transform: `translate3d(${daySwipeOffset}px, 0, 0)`,
            opacity: daySwipeOpacity,
            transition: daySwipeAnimate
              ? "transform 220ms cubic-bezier(0.22, 1, 0.36, 1), opacity 180ms ease-out"
              : "none",
            willChange: "transform, opacity"
          };

          if (totalDayChores === 0) {
            return (
              <div className="overflow-hidden rounded-2xl">
                <div
                  onTouchStart={handleDaySwipeStart}
                  onTouchMove={handleDaySwipeMove}
                  onTouchEnd={handleDaySwipeEnd}
                  onTouchCancel={handleDaySwipeEnd}
                  style={swipeCardStyle}
                  className="touch-pan-y bg-slate-800/70 border border-slate-700/70 rounded-2xl p-5 text-center space-y-1 select-none"
                >
                  <div className="text-xs font-extrabold text-slate-300">
                    No chores assigned for {FULL_DAY_NAMES[activeDay?.dayOfWeekIndex || 0]} ({MONTH_NAMES[activeDay?.month || 0]} {activeDay?.day})
                  </div>
                  <div className="text-[11px] text-slate-400">
                    Swipe left/right for another day, or tap Auto-Assign above.
                  </div>
                </div>
              </div>
            );
          }

          return (
            <div className="overflow-hidden rounded-2xl">
              <div
                onTouchStart={handleDaySwipeStart}
                onTouchMove={handleDaySwipeMove}
                onTouchEnd={handleDaySwipeEnd}
                onTouchCancel={handleDaySwipeEnd}
                style={swipeCardStyle}
                className="touch-pan-y bg-slate-800/85 border border-slate-700/80 rounded-2xl overflow-hidden shadow-md"
              >
              {/* Compact Day Progress Header */}
              <div className="px-3.5 py-2.5 bg-slate-800/60 border-b border-slate-700/60 flex items-center justify-between text-[11px]">
                <span className="font-bold text-slate-300">
                  {totalDayChores} Assigned Chore{totalDayChores === 1 ? "" : "s"}
                </span>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-semibold text-slate-500">‹ Swipe ›</span>
                  <span className={`font-black ${completedDayChores === totalDayChores ? "text-emerald-400" : "text-amber-400"}`}>
                    {completedDayChores} / {totalDayChores} Done
                  </span>
                </div>
              </div>

              {/* Flat Assigned Chore Rows */}
              <div className="divide-y divide-slate-700/50">
                {dayChoresFlat.map(entry => {
                  const proof = activeDay && entry.isKid
                    ? getPhotoProofForChore(activeDay.dateKey, entry.choreIndex, entry.assigneeName)
                    : null;
                  const photoRequested = activeDay && entry.isKid
                    ? hasPendingPhotoRequest(activeDay.dateKey, entry.choreIndex, entry.assigneeName)
                    : false;

                  return (
                    <div
                      key={`${entry.assigneeName}_${entry.choreIndex}_${entry.taskTitle}`}
                      onClick={() => {
                        if (!activeDay) return;
                        setSelectedChoreAction({
                          kidName: entry.assigneeName,
                          taskTitle: entry.taskTitle,
                          choreIndex: entry.choreIndex,
                          dateKey: activeDay.dateKey,
                          done: entry.done
                        });
                      }}
                      className={`px-3.5 py-3 flex items-center justify-between gap-3 transition cursor-pointer ${
                        entry.done
                          ? "bg-emerald-950/15 hover:bg-emerald-950/25"
                          : "hover:bg-slate-800/90"
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        {/* Quick Complete Toggle Checkbox */}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (!activeDay) return;
                            if (entry.isKid) {
                              onToggleKidChore(
                                activeDay.dateKey,
                                entry.choreIndex,
                                entry.assigneeName,
                                entry.taskTitle,
                                selectedDayIdx
                              );
                            } else if (onUpdateChore) {
                              onUpdateChore(
                                activeDay.dateKey,
                                entry.choreIndex,
                                { done: !entry.done },
                                entry.taskTitle
                              );
                            }
                          }}
                          className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 transition cursor-pointer ${
                            entry.done
                              ? "bg-emerald-500 text-slate-950 font-black shadow-xs"
                              : "border-2 border-slate-500 hover:border-amber-400 bg-slate-900/50"
                          }`}
                          title={entry.done ? "Mark Pending" : "Mark Completed"}
                          aria-label={entry.done ? `Mark ${entry.taskTitle} pending` : `Mark ${entry.taskTitle} done`}
                        >
                          {entry.done && <Check className="w-4 h-4 stroke-[3]" />}
                        </button>

                        {/* Chore Title & Assigned Member Pill */}
                        <div className="min-w-0 flex-1">
                          <div
                            className={`text-xs font-extrabold truncate ${
                              entry.done ? "line-through text-slate-400" : "text-white"
                            }`}
                          >
                            {entry.taskTitle}
                          </div>
                          <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                            <span
                              className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full"
                              style={{
                                backgroundColor: `${entry.color}22`,
                                color: entry.color,
                                border: `1px solid ${entry.color}45`
                              }}
                            >
                              <span
                                className="w-1.5 h-1.5 rounded-full"
                                style={{ backgroundColor: entry.color }}
                              />
                              <span>{entry.preferredName}</span>
                            </span>
                            {proof && (
                              <span
                                className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md ${
                                  proof.verified
                                    ? "bg-emerald-500/20 text-emerald-300"
                                    : proof.redoRequested
                                    ? "bg-rose-500/20 text-rose-300"
                                    : "bg-indigo-500/20 text-indigo-300"
                                }`}
                              >
                                {proof.verified ? "Photo ⭐" : proof.redoRequested ? "Redo 🔄" : "Photo 📸"}
                              </span>
                            )}
                            {!proof && photoRequested && (
                              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-amber-500/20 text-amber-300">
                                Photo Asked ⏳
                              </span>
                            )}
                            {(() => {
                              const rem = getChoreNudgeRule(entry.taskTitle);
                              if (!rem?.enabled || !rem.time) return null;
                              return (
                                <span className="inline-flex items-center gap-0.5 text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-amber-500/15 text-amber-300 border border-amber-500/30">
                                  <Clock className="w-2.5 h-2.5" />
                                  <span>{formatTime24To12(rem.time)}</span>
                                </span>
                              );
                            })()}
                          </div>
                        </div>
                      </div>

                      {/* Completion Status Pill */}
                      <span
                        className={`text-[10px] font-black px-2.5 py-1 rounded-full shrink-0 ${
                          entry.done
                            ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/30"
                            : "bg-slate-700/60 text-slate-300 border border-slate-600/50"
                        }`}
                      >
                        {entry.done ? "Done ✓" : "Pending"}
                      </span>
                    </div>
                  );
                })}
              </div>
              </div>
            </div>
          );
        })()}

        {/* Weekly Household Checklists (Tidy Bedrooms, Laundry, Pets) */}
        <div className="bg-slate-800/90 border border-slate-700/80 rounded-2xl overflow-hidden shadow-md">
          <div
            onClick={toggleWeeklyChecklist}
            className="p-3.5 flex items-center justify-between cursor-pointer bg-slate-800/50"
          >
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-purple-500/15 text-purple-400 border border-purple-500/20 flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-4 h-4" />
              </div>
              <div>
                <h4 className="font-black text-white text-xs leading-tight">
                  Weekly Checklist Routines
                </h4>
                <div className="text-[10px] text-slate-400">
                  Bedrooms, Personal Laundry & Pet Station
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-[10px] font-bold text-slate-400 bg-slate-700/50 px-2 py-0.5 rounded-lg">
                Weekly
              </span>
              {expandedWeeklyChecklist ? (
                <ChevronUp className="w-4 h-4 text-slate-400" />
              ) : (
                <ChevronDown className="w-4 h-4 text-slate-400" />
              )}
            </div>
          </div>

          {expandedWeeklyChecklist && (
            <div className="p-3 border-t border-slate-700/50 space-y-3">
              {weeklyChecklistItems.map(item => (
                <div key={item.choreIndex} className="bg-slate-900/50 p-2.5 rounded-xl border border-slate-700/60">
                  <div className="text-xs font-bold text-slate-200 mb-2">
                    {item.title}
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {presentKidsForWeek.map(kidName => {
                      const isDone = !!item.kidsStatus[kidName];
                      const mem = familyMembers.find(m => m.name.toLowerCase() === kidName.toLowerCase());
                      const pref = getPreferredName(getUserProfile(kidName, mem), kidName);
                      return (
                        <button
                          key={kidName}
                          type="button"
                          onClick={() => onToggleWeeklyKidChore(item.choreIndex, kidName, item.title)}
                          className={`p-2 rounded-xl border text-left transition cursor-pointer flex items-center justify-between gap-1.5 ${
                            isDone
                              ? "bg-emerald-950/40 border-emerald-500/40 text-emerald-200"
                              : "bg-slate-800/60 border-slate-700 text-slate-300 hover:border-slate-500"
                          }`}
                        >
                          <span className="text-xs font-bold truncate">{pref}</span>
                          <span
                            className={`w-5 h-5 rounded-md flex items-center justify-center text-xs shrink-0 ${
                              isDone ? "bg-emerald-500 text-slate-950 font-black" : "border border-slate-600"
                            }`}
                          >
                            {isDone && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}

              {/* Extra Added Kids Pills (removable) + "+ Add Kid for This Week" Button */}
              <div className="pt-1 space-y-2">
                {extraKidsForActiveWeek.length > 0 && (
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-[10px] font-bold text-slate-400">Added this week:</span>
                    {extraKidsForActiveWeek.map(k => (
                      <button
                        key={k}
                        type="button"
                        onClick={() => handleRemoveExtraKidForWeek(k)}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-500/20 border border-indigo-400/40 text-indigo-200 text-[10px] font-bold hover:bg-rose-500/20 hover:border-rose-400/40 hover:text-rose-200 transition cursor-pointer"
                        title={`Remove ${k} from this week's checklist`}
                      >
                        <span>{k}</span>
                        <span>×</span>
                      </button>
                    ))}
                  </div>
                )}

                {absentKidsForWeek.length > 0 && (
                  <div className="space-y-2">
                    <button
                      type="button"
                      onClick={() => setShowAddWeekKidPicker(v => !v)}
                      className="w-full py-2 px-3 rounded-xl border border-dashed border-slate-600 hover:border-indigo-400 bg-slate-900/40 hover:bg-slate-800/70 text-slate-300 hover:text-white text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5 text-indigo-400" />
                      <span>Add Casual / Bi-Weekly Kid for This Week</span>
                    </button>

                    {showAddWeekKidPicker && (
                      <div className="p-2.5 rounded-xl bg-slate-900/80 border border-slate-700 flex flex-wrap gap-1.5">
                        {absentKidsForWeek.map(kidName => {
                          const mem = familyMembers.find(m => m.name.toLowerCase() === kidName.toLowerCase());
                          const pref = getPreferredName(getUserProfile(kidName, mem), kidName);
                          return (
                            <button
                              key={kidName}
                              type="button"
                              onClick={() => handleAddExtraKidForWeek(kidName)}
                              className="px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-indigo-600/30 border border-slate-600 hover:border-indigo-400 text-xs font-bold text-white flex items-center gap-1.5 transition cursor-pointer"
                            >
                              <Plus className="w-3 h-3 text-indigo-400" />
                              <span>{pref}</span>
                              {mem?.type && (
                                <span className="text-[9px] font-semibold text-slate-400 uppercase">
                                  ({mem.type === "biweekly" ? "Bi-Wk" : "Casual"})
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </main>

      {/* Floating Mobile Bottom Navigation Bar */}
      <nav
        className="fixed bottom-0 inset-x-0 z-40 bg-slate-900/95 backdrop-blur-md border-t border-slate-800 px-4 pt-2.5 shadow-2xl"
        style={{ paddingBottom: "max(0.625rem, calc(0.625rem + max(env(safe-area-inset-bottom, 0px), var(--safe-area-inset-bottom, 0px))))" }}
      >
        <div className="max-w-lg mx-auto flex items-center justify-around">
          {/* Sunday Inspection */}
          <button
            type="button"
            onClick={onOpenInspection}
            className="flex flex-col items-center gap-1 text-slate-400 hover:text-amber-400 transition cursor-pointer"
          >
            <ShieldCheck className="w-5 h-5" />
            <span className="text-[10px] font-bold">Inspect</span>
          </button>

          {/* Send Nudge / Praise */}
          <button
            type="button"
            onClick={() => onOpenNudgeModal()}
            className="flex flex-col items-center gap-1 text-slate-400 hover:text-orange-400 transition cursor-pointer"
          >
            <Sparkles className="w-5 h-5" />
            <span className="text-[10px] font-bold">Nudge</span>
          </button>

          {/* Allowance Ledger */}
          <button
            type="button"
            onClick={onOpenLedger}
            className="flex flex-col items-center gap-1 text-slate-400 hover:text-emerald-400 transition cursor-pointer"
          >
            <Wallet className="w-5 h-5" />
            <span className="text-[10px] font-bold">Ledger</span>
          </button>

          {/* Live Activity Feed */}
          <button
            type="button"
            onClick={onOpenActivityFeed}
            className="flex flex-col items-center gap-1 text-slate-400 hover:text-indigo-400 transition cursor-pointer relative"
          >
            <Bell className="w-5 h-5" />
            {activitiesCount > 0 && (
              <span className="absolute -top-1 right-2 w-2 h-2 rounded-full bg-indigo-500" />
            )}
            <span className="text-[10px] font-bold">Activity</span>
          </button>

          {/* Manage Household (Chores, Members & Pets) */}
          <button
            type="button"
            onClick={() => {
              setManageInitialTab("chores");
              setShowManageModal(true);
            }}
            className="flex flex-col items-center gap-1 text-slate-400 hover:text-white transition cursor-pointer"
          >
            <SlidersHorizontal className="w-5 h-5" />
            <span className="text-[10px] font-bold">Manage</span>
          </button>
        </div>
      </nav>

      {/* Household Unified Settings Modal */}
      {showSettingsModal && (
        <HouseholdSettingsModal
          isOpen={showSettingsModal}
          onClose={() => setShowSettingsModal(false)}
          viewMode="parent"
          allKidsList={allKidsList}
          familyMembers={familyMembers}
          activeSyncWeek={activeSyncWeek}
          initialTab={settingsInitialTab}
          onSwitchToKid={
            isPrimaryAdmin
              ? (kName) => {
                  setShowSettingsModal(false);
                  onSwitchToMinionMode(kName);
                }
              : undefined
          }
          onOpenRewardPayoutModal={(kName) => {
            setShowSettingsModal(false);
            onOpenRewardModal?.(kName);
          }}
          onUnpairDevice={(kName) => {
            unpairKid(kName);
          }}
          onClearCompletedTasks={onClearCompletedTasks}
          onOpenCleanSlateModal={onOpenCleanSlateModal}
          onLaunchSpotlightTour={onLaunchSpotlightTour}
          onRestoreThomPreset={onRestoreThomPreset}
          onOpenSwitchDeviceRole={onOpenSwitchDeviceRole}
          isBiWeeklyHereThisWeek={isBiWeeklyHereThisWeek}
          onToggleKidsWeek={onToggleKidsWeek}
          onFactoryResetApp={onFactoryResetApp}
          onDeleteAccount={onDeleteAccount}
        />
      )}

      {/* Kids Profiles Check-In Picker Modal */}
      {showKidsPickerModal && (
        <div
          className="modal-safe-area fixed inset-0 z-50 bg-slate-900/70 dark:bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4"
          onClick={() => setShowKidsPickerModal(false)}
        >
          <div
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 rounded-3xl max-w-md w-full max-h-full flex flex-col shadow-2xl overflow-hidden text-slate-900 dark:text-slate-100"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="p-4 bg-gradient-to-r from-indigo-600 via-indigo-700 to-purple-600 text-white flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-2xl bg-white/20 flex items-center justify-center shadow-inner">
                  <Users className="w-5 h-5 text-white" />
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-black tracking-tight leading-tight">
                    Kids Check-In
                  </h3>
                  <p className="text-[11px] text-indigo-100">
                    Choose a child to open their page or profile
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowKidsPickerModal(false)}
                className="w-8 h-8 rounded-xl bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition cursor-pointer font-bold text-sm"
                aria-label="Close"
              >
                ✕
              </button>
            </div>

            {/* Kids List */}
            <div className="p-4 space-y-2.5 overflow-y-auto flex-1">
              {allKidsList.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                  No kids registered yet. Tap <strong>Members</strong> to add a child.
                </div>
              ) : (
                allKidsList.map((kidName) => {
                  const mem = familyMembers.find(
                    (m) => m.name.toLowerCase() === kidName.toLowerCase()
                  );
                  const prof = getUserProfile(kidName, mem);
                  const pref = getPreferredName(prof, kidName);
                  const age = calculateAge(prof.birthday) ?? mem?.age;
                  const kidChores = choresByKidForSelectedDay[kidName] || [];
                  const doneCount = kidChores.filter((c) => c.done).length;
                  const totalCount = kidChores.length;
                  const pct = totalCount > 0 ? Math.round((doneCount / totalCount) * 100) : 0;

                  return (
                    <div
                      key={kidName}
                      className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/80 space-y-2.5 shadow-2xs"
                    >
                      <div className="flex items-center justify-between gap-2.5">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div
                            className="w-11 h-11 rounded-2xl font-black text-base flex items-center justify-center shrink-0 overflow-hidden shadow-xs"
                            style={{
                              backgroundColor: mem?.color ? `${mem.color}25` : "#E0E7FF",
                              color: mem?.color || "#4F46E5",
                              border: `1.5px solid ${mem?.color || "#C7D2FE"}`
                            }}
                          >
                            {prof.avatarUrl ? (
                              <img
                                src={prof.avatarUrl}
                                alt={kidName}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <span>{prof.avatarEmoji || kidName.substring(0, 2).toUpperCase()}</span>
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-extrabold text-sm text-slate-900 dark:text-white truncate">
                                {pref}
                              </span>
                              {prof.nickname && (
                                <span className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                                  ({kidName})
                                </span>
                              )}
                              {age !== null && age !== undefined && (
                                <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-slate-200/80 dark:bg-slate-700 text-slate-700 dark:text-slate-300">
                                  Age {age}
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5 mt-0.5">
                              <span>
                                Today: <strong className="text-slate-800 dark:text-slate-200">{doneCount}/{totalCount}</strong> ({pct}%)
                              </span>
                              <span>•</span>
                              <span className={mem?.type === "biweekly" ? "text-pink-600 dark:text-pink-300 font-semibold" : "text-indigo-600 dark:text-indigo-300 font-semibold"}>
                                {mem?.type === "biweekly" ? "Bi-Weekly" : "Full-Time"}
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Mini Progress Bar */}
                      <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all ${
                            pct === 100 ? "bg-emerald-500" : "bg-gradient-to-r from-amber-500 to-orange-500"
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>

                      {/* Action Buttons */}
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setShowKidsPickerModal(false);
                            onSwitchToMinionMode(kidName);
                          }}
                          className="py-2 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-extrabold text-xs transition flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
                        >
                          <span>Open Kid Page ↗</span>
                        </button>
                        {onOpenMemberProfile && (
                          <button
                            type="button"
                            onClick={() => {
                              setShowKidsPickerModal(false);
                              onOpenMemberProfile(kidName);
                            }}
                            className="py-2 px-3 rounded-xl bg-slate-200/80 dark:bg-slate-700 hover:bg-slate-300 dark:hover:bg-slate-600 text-slate-800 dark:text-slate-100 font-bold text-xs transition flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <span>Edit Profile</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Footer */}
            <div className="p-3 bg-slate-50 dark:bg-slate-950/70 border-t border-slate-200 dark:border-slate-800 flex justify-end shrink-0">
              <button
                type="button"
                onClick={() => setShowKidsPickerModal(false)}
                className="px-4 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-bold text-xs cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Chore & Kid Quick Action Modal (Nudge, Praise, Request Photo Proof, Toggle Complete, Kid Page) */}
      {selectedChoreAction && (() => {
        const mem = familyMembers.find(
          m => m.name.toLowerCase() === selectedChoreAction.kidName.toLowerCase()
        );
        const kp = getUserProfile(selectedChoreAction.kidName, mem);
        const prefName = getPreferredName(kp, selectedChoreAction.kidName);
        const accentColor = mem?.color || "#6366F1";
        const isKidAssignee = allKidsList.some(
          k => k.toLowerCase() === selectedChoreAction.kidName.toLowerCase()
        );
        const liveStatus = getChoreStatus(
          selectedChoreAction.dateKey,
          selectedChoreAction.choreIndex,
          selectedChoreAction.taskTitle
        );
        const isDoneNow = liveStatus ? !!liveStatus.done : selectedChoreAction.done;
        const proof = isKidAssignee
          ? getPhotoProofForChore(
              selectedChoreAction.dateKey,
              selectedChoreAction.choreIndex,
              selectedChoreAction.kidName
            )
          : null;
        const photoRequested = isKidAssignee
          ? hasPendingPhotoRequest(
              selectedChoreAction.dateKey,
              selectedChoreAction.choreIndex,
              selectedChoreAction.kidName
            )
          : false;

        return (
          <div
            className="fixed inset-0 z-50 modal-safe-area bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4"
            onClick={() => setSelectedChoreAction(null)}
          >
            <div
              className="max-w-sm w-full max-h-full overflow-y-auto bg-slate-900 border border-slate-700 rounded-3xl shadow-2xl flex flex-col"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Header */}
              <div className="p-4 border-b border-slate-800 flex items-start justify-between gap-3 bg-slate-900/95">
                <div className="flex items-start gap-3 min-w-0">
                  <div
                    className="w-10 h-10 rounded-2xl font-black text-sm flex items-center justify-center shrink-0 shadow-inner"
                    style={{
                      backgroundColor: `${accentColor}25`,
                      color: accentColor,
                      border: `1.5px solid ${accentColor}60`
                    }}
                  >
                    {selectedChoreAction.kidName.substring(0, 2).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm font-black text-white leading-snug">
                      {selectedChoreAction.taskTitle}
                    </h3>
                    <div className="flex items-center gap-1.5 mt-1 flex-wrap text-[11px]">
                      <span className="font-bold text-slate-300">
                        Assigned to <strong className="text-white">{prefName}</strong>
                      </span>
                      <span className="text-slate-600">•</span>
                      <span
                        className={`font-black ${
                          isDoneNow ? "text-emerald-400" : "text-amber-400"
                        }`}
                      >
                        {isDoneNow ? "Done ✓" : "Pending"}
                      </span>
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedChoreAction(null)}
                  className="w-8 h-8 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs flex items-center justify-center shrink-0 cursor-pointer"
                  aria-label="Close chore actions"
                >
                  ✕
                </button>
              </div>

              {/* Action Buttons */}
              <div className="p-4 space-y-2.5">
                {/* Toggle Completion */}
                <button
                  type="button"
                  onClick={() => {
                    if (isKidAssignee) {
                      onToggleKidChore(
                        selectedChoreAction.dateKey,
                        selectedChoreAction.choreIndex,
                        selectedChoreAction.kidName,
                        selectedChoreAction.taskTitle,
                        selectedDayIdx
                      );
                    } else if (onUpdateChore) {
                      onUpdateChore(
                        selectedChoreAction.dateKey,
                        selectedChoreAction.choreIndex,
                        { done: !isDoneNow },
                        selectedChoreAction.taskTitle
                      );
                    }
                    setSelectedChoreAction(prev => (prev ? { ...prev, done: !isDoneNow } : null));
                  }}
                  className={`w-full py-3 px-4 rounded-2xl font-black text-xs flex items-center justify-between transition cursor-pointer border ${
                    isDoneNow
                      ? "bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700"
                      : "bg-emerald-600 hover:bg-emerald-500 text-white border-emerald-500 shadow-sm"
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>{isDoneNow ? "Mark as Pending" : "Mark Chore Completed"}</span>
                  </span>
                  <span className="text-[10px] opacity-80">{isDoneNow ? "Undo" : "✓"}</span>
                </button>

                {/* Set / Edit Reminder Alert for this Chore */}
                <button
                  type="button"
                  onClick={() => {
                    const title = selectedChoreAction.taskTitle;
                    setSelectedChoreAction(null);
                    setReminderTargetChore(title);
                    setShowRemindersModal(true);
                  }}
                  className="w-full py-2.5 px-4 rounded-2xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/35 text-amber-200 font-extrabold text-xs flex items-center justify-between transition cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <Clock className="w-4 h-4 text-amber-400" />
                    <span>
                      {getChoreNudgeRule(selectedChoreAction.taskTitle)?.enabled
                        ? `Reminder: ${formatTime24To12(getChoreNudgeRule(selectedChoreAction.taskTitle)?.time || "")}`
                        : "Set Reminder Alert"}
                    </span>
                  </span>
                  <span className="text-[10px] font-black">⏰</span>
                </button>

                {/* Quick Reassign Dropdown */}
                {onUpdateChore && (
                  <div className="p-2.5 rounded-2xl bg-slate-800/70 border border-slate-700/80 flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-slate-300">Reassign To:</span>
                    <select
                      value={selectedChoreAction.kidName}
                      onChange={(e) => {
                        const newWho = e.target.value;
                        onUpdateChore(
                          selectedChoreAction.dateKey,
                          selectedChoreAction.choreIndex,
                          { who: newWho },
                          selectedChoreAction.taskTitle
                        );
                        if (!newWho) {
                          setSelectedChoreAction(null);
                        } else {
                          setSelectedChoreAction(prev => (prev ? { ...prev, kidName: newWho } : null));
                        }
                      }}
                      className="px-2.5 py-1.5 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs font-bold focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    >
                      <option value="">Unassign</option>
                      {familyMembers
                        .filter(m => m.active !== false)
                        .map(m => {
                          const pName = getPreferredName(getUserProfile(m.name, m), m.name);
                          return (
                            <option key={m.id} value={m.name}>
                              {pName}
                            </option>
                          );
                        })}
                    </select>
                  </div>
                )}

                {/* Request or Review Photo Proof (Kids) */}
                {isKidAssignee && (proof ? (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedChoreAction(null);
                      setSelectedReviewProof(proof);
                    }}
                    className="w-full py-3 px-4 rounded-2xl bg-indigo-600/20 hover:bg-indigo-600/30 border border-indigo-500/40 text-indigo-200 font-extrabold text-xs flex items-center justify-between transition cursor-pointer"
                  >
                    <span className="flex items-center gap-2">
                      <Camera className="w-4 h-4 text-indigo-400" />
                      <span>View &amp; Review Photo Proof</span>
                    </span>
                    <span className="text-[10px] font-black">
                      {proof.verified ? "Verified ⭐" : proof.redoRequested ? "Redo 🔄" : "Inspect →"}
                    </span>
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={photoRequested}
                    onClick={() => {
                      handleRequestPhoto(
                        selectedChoreAction.kidName,
                        selectedChoreAction.taskTitle,
                        selectedChoreAction.choreIndex,
                        selectedChoreAction.dateKey
                      );
                    }}
                    className={`w-full py-3 px-4 rounded-2xl border font-extrabold text-xs flex items-center justify-between transition ${
                      photoRequested
                        ? "bg-amber-500/15 border-amber-500/30 text-amber-300 cursor-default"
                        : "bg-amber-500/15 hover:bg-amber-500/25 border-amber-500/40 text-amber-200 cursor-pointer"
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <Camera className="w-4 h-4 text-amber-400" />
                      <span>{photoRequested ? "Photo Proof Requested" : "Ask for Photo Proof"}</span>
                    </span>
                    <span className="text-[10px] font-black">{photoRequested ? "Pending ⏳" : "📸"}</span>
                  </button>
                ))}

                {/* Nudge & Praise Row (Kids) */}
                {isKidAssignee && (
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const k = selectedChoreAction.kidName;
                        setSelectedChoreAction(null);
                        onOpenNudgeModal(k, "nudge");
                      }}
                      className="py-2.5 px-3 rounded-2xl bg-orange-500/15 hover:bg-orange-500/25 border border-orange-500/40 text-orange-200 font-extrabold text-xs flex items-center justify-center gap-1.5 transition cursor-pointer"
                    >
                      <Bell className="w-3.5 h-3.5 text-orange-400" />
                      <span>Send Nudge</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const k = selectedChoreAction.kidName;
                        setSelectedChoreAction(null);
                        onOpenNudgeModal(k, "praise");
                      }}
                      className="py-2.5 px-3 rounded-2xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-200 font-extrabold text-xs flex items-center justify-center gap-1.5 transition cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
                      <span>Send Praise</span>
                    </button>
                  </div>
                )}

                {/* Secondary Links: Kid Page & Digital Cards */}
                {isKidAssignee && (isPrimaryAdmin || onOpenRewardModal) && (
                  <div className="grid grid-cols-2 gap-2 pt-1 border-t border-slate-800">
                    {isPrimaryAdmin && (
                      <button
                        type="button"
                        onClick={() => {
                          const k = selectedChoreAction.kidName;
                          setSelectedChoreAction(null);
                          onSwitchToMinionMode(k);
                        }}
                        className="py-2 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-indigo-300 font-bold text-[11px] flex items-center justify-center gap-1.5 transition cursor-pointer"
                      >
                        <Users className="w-3.5 h-3.5" />
                        <span>{prefName}&apos;s Page ↗</span>
                      </button>
                    )}
                    {onOpenRewardModal && (
                      <button
                        type="button"
                        onClick={() => {
                          const k = selectedChoreAction.kidName;
                          setSelectedChoreAction(null);
                          onOpenRewardModal(k);
                        }}
                        className="py-2 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-amber-300 font-bold text-[11px] flex items-center justify-center gap-1.5 transition cursor-pointer"
                      >
                        <Gift className="w-3.5 h-3.5" />
                        <span>Rewards / Card</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* Parent In-App Reminder Alert GIF Popup */}
      {activeParentReminderPopup && (
        <div
          className="fixed inset-0 z-50 modal-safe-area bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setActiveParentReminderPopup(null)}
        >
          <div
            className="max-w-sm w-full max-h-full overflow-y-auto bg-slate-900 border border-amber-500/50 rounded-3xl shadow-2xl overflow-hidden flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-4 bg-gradient-to-r from-amber-600 via-orange-600 to-rose-600 text-white flex items-center justify-between gap-2">
              <div className="font-black text-sm leading-tight">
                {activeParentReminderPopup.headline}
              </div>
              <button
                type="button"
                onClick={() => setActiveParentReminderPopup(null)}
                className="w-7 h-7 rounded-xl bg-white/20 hover:bg-white/30 text-white font-bold text-xs flex items-center justify-center cursor-pointer shrink-0"
              >
                ✕
              </button>
            </div>
            {activeParentReminderPopup.gifUrl && (
              <div className="bg-slate-950 flex items-center justify-center max-h-56 overflow-hidden">
                <img
                  src={activeParentReminderPopup.gifUrl}
                  alt="Chore reminder"
                  className="w-full max-h-56 object-contain"
                />
              </div>
            )}
            <div className="p-4 space-y-3">
              <p className="text-xs font-semibold text-slate-200 leading-relaxed">
                {activeParentReminderPopup.message}
              </p>
              <div className="flex items-center gap-2">
                {activeParentReminderPopup.dateKey &&
                  activeParentReminderPopup.choreIndex !== undefined &&
                  onUpdateChore && (
                    <button
                      type="button"
                      onClick={() => {
                        onUpdateChore(
                          activeParentReminderPopup.dateKey!,
                          activeParentReminderPopup.choreIndex!,
                          { done: true },
                          activeParentReminderPopup.taskTitle
                        );
                        setActiveParentReminderPopup(null);
                      }}
                      className="flex-1 py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs transition cursor-pointer"
                    >
                      Mark Done ✓
                    </button>
                  )}
                <button
                  type="button"
                  onClick={() => setActiveParentReminderPopup(null)}
                  className="flex-1 py-2.5 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-bold text-xs transition cursor-pointer"
                >
                  Got It
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Chore Reminder Alerts Modal (Specific Times, One-Time or Recurring) */}
      {showRemindersModal && (
        <ChoreRemindersModal
          isOpen={showRemindersModal}
          onClose={() => setShowRemindersModal(false)}
          chores={
            choreRows.length > 0
              ? choreRows
              : hubMasterChores.map((c: any, idx: number) => ({
                  index_: c.index_ !== undefined ? c.index_ : idx,
                  task: c.task || "",
                  frequency: c.frequency
                }))
          }
          initialChoreTitle={reminderTargetChore}
          defaultDateKey={activeDay?.dateKey}
          onRemindersUpdated={() => setRemindersVersion(v => v + 1)}
        />
      )}

      {/* Safe-Area In-App Print Week Preview Modal */}
      {printPreviewOpts && (() => {
        const optsWithNotes: PrintableScheduleOptions = {
          ...printPreviewOpts,
          weeklyNotes: printWeeklyNotes
        };
        const previewHtml = buildOnePageScheduleHtml(optsWithNotes);
        // Scale 1020x720 Letter Landscape sheet proportionally to fit narrow phone screens cleanly
        const vw = typeof window !== "undefined" ? Math.min(window.innerWidth - 44, 720) : 340;
        const fitScale = Math.min(1, Math.max(0.28, vw / 1020));
        const activeScale = printPreviewZoom === "fit" ? fitScale : 0.72;

        return (
          <div
            className="fixed inset-0 z-50 modal-safe-area bg-slate-950/85 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
            onClick={() => setPrintPreviewOpts(null)}
          >
            <div
              className="max-w-3xl w-full max-h-full bg-slate-900 border border-slate-700 rounded-3xl shadow-2xl overflow-hidden flex flex-col"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Safe Header (clear of status bar) */}
              <div className="p-3.5 bg-slate-900 border-b border-slate-700/80 flex items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="w-8 h-8 rounded-xl bg-sky-500/20 border border-sky-400/40 text-sky-300 flex items-center justify-center shrink-0">
                    <Printer className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm font-black text-white leading-tight truncate">
                      Print Week Preview
                    </h3>
                    <p className="text-[11px] text-slate-400 truncate">
                      Week of {printPreviewOpts.weekLabel}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setPrintPreviewZoom(z => (z === "fit" ? "full" : "fit"))}
                    className="px-2.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-bold text-[11px] transition cursor-pointer"
                    title="Toggle Fit Page vs Zoomed Preview"
                  >
                    {printPreviewZoom === "fit" ? "Zoom +" : "Fit Page"}
                  </button>
                  <button
                    type="button"
                    onClick={() => triggerOnePageSchedulePrint(optsWithNotes)}
                    className="px-3.5 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-black text-xs flex items-center gap-1.5 shadow-sm transition cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>Print / PDF</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPrintPreviewOpts(null)}
                    className="w-8 h-8 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs flex items-center justify-center cursor-pointer"
                    aria-label="Close Print Preview"
                  >
                    ✕
                  </button>
                </div>
              </div>

              {/* Proportionate Letter Landscape Paper Preview */}
              <div className="flex-1 overflow-auto bg-slate-950/80 p-3">
                <div
                  className="mx-auto bg-white rounded-xl shadow-2xl border border-slate-700/60 overflow-hidden"
                  style={{
                    width: `${Math.round(1020 * activeScale)}px`,
                    height: `${Math.round(740 * activeScale)}px`
                  }}
                >
                  <iframe
                    title="Weekly Schedule Print Preview"
                    srcDoc={previewHtml}
                    className="border-0 bg-white block"
                    style={{
                      width: "1020px",
                      height: "740px",
                      transform: `scale(${activeScale})`,
                      transformOrigin: "top left"
                    }}
                  />
                </div>
              </div>

              {/* Optional Weekly Notes Input (printed at bottom of the 1-page sheet) */}
              <div className="p-3 bg-slate-900 border-t border-slate-800 space-y-1.5 shrink-0">
                <label className="block text-[11px] font-extrabold text-slate-300">
                  Weekly Notes &amp; Reminders <span className="text-slate-500 font-semibold">(optional — prints at bottom with blank lines)</span>
                </label>
                <textarea
                  rows={2}
                  value={printWeeklyNotes}
                  onChange={(e) => setPrintWeeklyNotes(e.target.value)}
                  placeholder="e.g. Pizza night Friday! Soccer practice Thursday at 6 PM..."
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs resize-none focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>
            </div>
          </div>
        );
      })()}

      {/* Monthly Calendar, Auto-Assign & Clear Schedule Modal */}
      {showMonthlyCalendarModal && onChangeMonth && onUpdateChore && onAutoAssignMonth && onClearMonth && (
        <ParentMonthlyCalendarModal
          isOpen={showMonthlyCalendarModal}
          onClose={() => setShowMonthlyCalendarModal(false)}
          initialMode={monthlyCalendarInitialMode}
          selectedYear={selectedYearProp ?? new Date().getFullYear()}
          selectedMonth={selectedMonthProp ?? new Date().getMonth()}
          onChangeMonth={onChangeMonth}
          monthSchedule={monthSchedule}
          choreRows={choreRows}
          familyMembers={familyMembers}
          getChoreStatus={getChoreStatus}
          onUpdateChore={onUpdateChore}
          onAutoAssignMonth={onAutoAssignMonth}
          onClearMonth={onClearMonth}
          onJumpToDateWeek={onJumpToDateWeek}
        />
      )}

      {/* Household Manage Modal (Add & Edit Chores, Members & Pets) */}
      {showManageModal && (
        <HouseholdManageModal
          isOpen={showManageModal}
          onClose={() => setShowManageModal(false)}
          initialTab={manageInitialTab}
          hubMasterChores={hubMasterChores}
          familyMembers={familyMembers}
          rosterPets={rosterPets}
          onAddChore={onAddChore}
          onEditChore={onEditChore}
          onDeleteChore={onDeleteChore}
          onAddMember={onAddMember}
          onUpdateMember={onUpdateMember}
          onDeleteMember={onDeleteMember}
          onOpenMemberProfile={onOpenMemberProfile}
          onAddPet={onAddPet}
          onUpdatePet={onUpdatePet}
          onDeletePet={onDeletePet}
        />
      )}

      {/* Parent Photo Proofs Review Modal (Detail View) */}
      {selectedReviewProof && (
        <ParentPhotoReviewModal
          isOpen={!!selectedReviewProof}
          onClose={() => setSelectedReviewProof(null)}
          proof={selectedReviewProof}
          parentName={currentAdmin}
          onProofUpdated={(updated) => setSelectedReviewProof(updated)}
        />
      )}

      {/* Parent Photo Proofs Inbox Modal (Batch Review) */}
      {showPhotoInbox && (
        <ParentPhotoInboxModal
          isOpen={showPhotoInbox}
          onClose={() => setShowPhotoInbox(false)}
          allKidsList={allKidsList}
          familyMembers={familyMembers}
          onSelectProofForDetail={(p) => {
            setSelectedReviewProof(p);
          }}
        />
      )}
    </div>
  );
};

