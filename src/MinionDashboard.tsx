// Dedicated Mobile-First Minion Mode (Kid Interface)

import React, { useState, useEffect, useRef } from "react";
import confetti from "canvas-confetti";
import {
  Sparkles,
  Trophy,
  CheckCircle2,
  Circle,
  Lock,
  Gift,
  Flame,
  Calendar,
  Clock,
  Shirt,
  BedDouble,
  ChevronLeft,
  ChevronRight,
  LogOut,
  RefreshCw,
  Volume2,
  VolumeX,
  Crown,
  Target,
  Medal,
  Award,
  Users,
  Smartphone,
  Download,
  ShieldCheck,
  Bell,
  Wallet,
  Settings,
  QrCode,
  Camera,
  X,
  MessageSquare
} from "lucide-react";
import { isStandalone, subscribeInstallable } from "./pwaManager";
import { InstallPwaModal } from "./InstallPwaModal";
import { SiblingChoreDetailModal } from "./SiblingChoreDetailModal";
import { ChorePhotoUploadModal } from "./ChorePhotoUploadModal";
import { ParentPhotoReviewModal } from "./ParentPhotoReviewModal";
import {
  getPhotoProofForChore,
  saveChorePhotoProof,
  hasPendingPhotoRequest,
  markPhotoRequestFulfilled,
  getStoredPhotoRequests,
  savePhotoRequest,
  type ChorePhotoProof,
  type ChorePhotoRequest
} from "./chorePhotoTypes";
import { HouseholdSettingsModal, type SettingsTab } from "./HouseholdSettingsModal";
import { ParentInspectionModal } from "./ParentInspectionModal";
import { GifCelebrationModal, type GifModalVariant } from "./GifCelebrationModal";
import {
  getRandomGoodJobGif,
  getRandomAlmostGif,
  preloadNextGoodJobGifs,
  preloadNextAlmostGifs,
  preloadNextMehGifs
} from "./gifCelebrations";
import { getRandomGiphyOrFallbackGif } from "./giphyService";
import { getStoredParentNudges, markNudgeAcknowledged, type ParentNudgeEvent } from "./nudgeSystem";
import { HouseholdActivityDrawer } from "./HouseholdActivityDrawer";
import { ActivityToast } from "./ActivityToast";
import { getStoredAllowanceLedger } from "./allowanceLedger";
import {
  type HouseholdActivityEvent,
  getStoredActivityLog,
  saveActivityEvent,
  clearActivityLog,
  playHouseholdRemoteChime
} from "./activityFeed";
import {
  playChoreCompletionSound,
  saveDeviceSession,
  getStoredDeviceSession,
  broadcastLocalUpdate,
  subscribeToRealtimeSync,
  unpairKid,
  type DeviceSession
} from "./firebaseSync";
import { getChoreCanonicalKey, normalizeTaskName } from "./choreUtils";
import { getChoreNudgeRule, formatTime24To12 } from "./choreNudgeRules";
import {
  speakKidDailySummary,
  speakSingleChore,
  speakChoreCelebration,
  stopSpeaking,
  isSpeaking,
  subscribeSpeechState,
  isSpeechSupported
} from "./voiceSpeech";
import { KidRewardAccountsModal } from "./KidRewardAccountsModal";
import {
  getKidRewardProfile,
  REWARD_PLATFORMS,
  type KidRewardProfile
} from "./rewardAccounts";
import { ThemeToggle } from "./ThemeToggle";
import { applyTheme } from "./themeManager";
import { useBackToExit } from "./useBackToExit";
import { BackToExitToast } from "./BackToExitToast";
import { UserProfileModal } from "./UserProfileModal";
import {
  getUserProfile,
  saveUserProfile,
  calculateAge,
  getAgeTier,
  getDaysUntilBirthday,
  getPreferredName,
  type UserProfile
} from "./userProfiles";
import { FamilyChatDrawer } from "./FamilyChatDrawer";
import { getUnreadChatCount, subscribeToFamilyChat } from "./familyChat";
import { KidWelcomeOnboardingModal } from "./KidWelcomeOnboardingModal";
import { getHouseholdSetupConfig } from "./householdOnboardingConfig";

interface MinionDashboardProps {
  kidName: string;
  familyMembers: any[];
  monthSchedule: Record<string, Record<string | number, { who?: string; done?: boolean; kidsDone?: Record<string, boolean> }>>;
  hubMasterChores: any[];
  monthlyIncentive: string;
  monthlyGoalTarget?: number;
  rankedMembers?: any[];
  topPerformer?: any;
  selectedYear: number;
  selectedMonth: number;
  onUpdateChore: (dateKey: string, choreIndex: number, updates: { done?: boolean; who?: string; photoProof?: any; [key: string]: any }, taskTitle?: string) => void;
  onToggleWeeklyKidChore: (choreIndex: number, kidName: string, taskTitle: string) => void;
  getWeeklyKidsStatus: (choreIndex: number, taskTitle: string) => Record<string, boolean>;
  onExitMinionMode: () => void;
  onUnpairKidDevice?: () => void;
  onKidSwitched?: (kidName: string) => void;
  formatDateKey: (year: number, month: number, day: number) => string;
  activeSyncWeek?: string;
  getChoreStatus?: (dateKey: string, choreIndex: number, taskTitle?: string) => { who: string; done: boolean; kidsDone?: Record<string, boolean>; hasExplicitRecord?: boolean };
  signOffStatus?: { done: boolean; who?: string };
  onToggleWeeklySignOff?: () => void;
  activeWeekDays?: Array<{
    year: number;
    month: number;
    day: number;
    dateKey: string;
    dayOfWeekIndex: number;
  }>;
  allKidsList?: string[];
  onToggleKidChore?: (dateKey: string, choreIndex: number, kidName: string, taskTitle: string, dayIdx: number) => void;
  viewingAsParent?: "Thom" | "Meghan";
}

export const MinionDashboard: React.FC<MinionDashboardProps> = ({
  kidName,
  familyMembers,
  monthSchedule,
  hubMasterChores,
  monthlyIncentive,
  monthlyGoalTarget = 25,
  rankedMembers,
  topPerformer,
  selectedYear,
  selectedMonth,
  onUpdateChore,
  onToggleWeeklyKidChore,
  getWeeklyKidsStatus,
  onExitMinionMode,
  onUnpairKidDevice,
  onKidSwitched,
  formatDateKey,
  activeSyncWeek,
  getChoreStatus,
  signOffStatus = { done: false, who: "Parents" },
  onToggleWeeklySignOff,
  activeWeekDays = [],
  allKidsList = ["Sydney", "Cadence", "Mason"],
  onToggleKidChore,
  viewingAsParent
}) => {
  const kidMembers = React.useMemo(() => {
    return familyMembers.filter(
      m => m.active !== false &&
           !/parent|overlord|overseer/i.test(String(m.role || ""))
    );
  }, [familyMembers]);

  const currentKid = familyMembers.find(
    m => m.name.toLowerCase() === kidName.toLowerCase()
  ) || {
    name: kidName,
    role: "Kid",
    color: "#6366F1",
    bg: "#EEF2FF",
    text: "#4338CA"
  };

  // Date selection (default to today if within activeSyncWeek, or activeSyncWeek Monday)
  const [activeDate, setActiveDate] = useState(() => {
    const now = new Date();
    if (activeSyncWeek) {
      const parts = activeSyncWeek.split("-").map(Number);
      if (parts.length === 3) {
        const mon = new Date(parts[0], parts[1] - 1, parts[2], 12, 0, 0);
        const sun = new Date(parts[0], parts[1] - 1, parts[2] + 6, 23, 59, 59);
        if (now >= mon && now <= sun) {
          return new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12, 0, 0);
        }
        return mon;
      }
    }
    return new Date(selectedYear, selectedMonth, now.getDate() <= 31 ? now.getDate() : 19, 12, 0, 0);
  });

  const [showInstallModal, setShowInstallModal] = useState(false);
  const [showInspectionModal, setShowInspectionModal] = useState(false);
  const [canInstallPwa, setCanInstallPwa] = useState(false);
  const [isSpeakingAudio, setIsSpeakingAudio] = useState(false);
  const [activeNavTab, setActiveNavTab] = useState<"chores" | "leaderboard" | "rewards">("chores");
  const [showKidRewardModal, setShowKidRewardModal] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [settingsInitialTab, setSettingsInitialTab] = useState<SettingsTab>("appearance");
  const [rewardProfile, setRewardProfile] = useState<KidRewardProfile>(() => getKidRewardProfile(kidName));
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [showKidWelcomeModal, setShowKidWelcomeModal] = useState(false);
  const [profileVersion, setProfileVersion] = useState(0);

  // Kid user profile with Age, Age Tier, Birthday, and Autonomy permissions
  const kidProfile = React.useMemo(() => {
    return getUserProfile(currentKid.name, currentKid);
  }, [currentKid.name, currentKid, profileVersion]);

  const kidAge = calculateAge(kidProfile.birthday);
  const kidAgeTier = getAgeTier(kidAge, currentKid.role);
  const kidBdayDays = getDaysUntilBirthday(kidProfile.birthday);
  const kidDisplayName = getPreferredName(kidProfile, currentKid.name);

  // When a kid first accepts an invite or enters after Clean Slate setup, automatically open the age-tiered Kid Welcome customizer
  useEffect(() => {
    try {
      const justPaired = sessionStorage.getItem("household_just_paired_kid");
      if (justPaired && justPaired.toLowerCase() === currentKid.name.toLowerCase()) {
        sessionStorage.removeItem("household_just_paired_kid");
        setShowKidWelcomeModal(true);
        return;
      }
      const cfg = getHouseholdSetupConfig();
      if (cfg.isCleanSlateActive && !cfg.kidWelcomeCompleted?.[currentKid.name.toLowerCase()]) {
        setShowKidWelcomeModal(true);
      }
    } catch {}
  }, [currentKid.name]);
  const [inspectingSibling, setInspectingSibling] = useState<{
    name: string;
    color?: string;
    id?: string;
  } | null>(null);
  const [photoUploadTarget, setPhotoUploadTarget] = useState<{
    choreIndex: number;
    taskTitle: string;
    existingProof?: ChorePhotoProof | null;
  } | null>(null);
  const [viewingProof, setViewingProof] = useState<ChorePhotoProof | null>(null);
  const [photoRequestsVersion, setPhotoRequestsVersion] = useState(0);
  const [incomingPhotoRequest, setIncomingPhotoRequest] = useState<ChorePhotoRequest | null>(null);
  const dismissedPhotoRequestsRef = useRef<Set<string>>(new Set());

  const isPhotoRequestForThisKid = (targetName?: string, kidName?: string): boolean => {
    if (!targetName || !kidName) return false;
    const t = targetName.toLowerCase().trim();
    const k = kidName.toLowerCase().trim();
    if (t === k) return true;
    if (t === "all" || t === "all kids" || t === "each child" || t === "all non-casual" || t === "all non casual" || t === "kid") {
      return true;
    }
    return false;
  };

  // Interactive Chore Celebration, Goal "Almost", and Parent Nudge/Praise State
  const [activeCelebration, setActiveCelebration] = useState<{
    gifUrl: string;
    taskTitle: string;
    variant?: GifModalVariant;
    headline?: string;
    message?: string;
    fromSender?: string;
    nudgeId?: string;
  } | null>(null);

  useEffect(() => {
    applyTheme();
    preloadNextGoodJobGifs(3);
    preloadNextAlmostGifs(3);
    preloadNextMehGifs(3);
  }, []);

  const triggerCelebration = (task: string, isNearGoal: boolean = false, goalDescription?: string) => {
    if (isNearGoal) {
      const gif = getRandomGiphyOrFallbackGif("almost");
      setActiveCelebration({
        gifUrl: gif,
        taskTitle: task,
        variant: "almost",
        headline: "So Close! 90% Goal Reached!",
        message: goalDescription || "You're in the final stretch! Almost at 100%!"
      });
      preloadNextAlmostGifs(3);
    } else {
      const gif = getRandomGiphyOrFallbackGif("goodJob");
      setActiveCelebration({
        gifUrl: gif,
        taskTitle: task,
        variant: "good_job"
      });
      preloadNextGoodJobGifs(3);
    }
  };

  const handleCloseCelebration = () => {
    if (activeCelebration?.nudgeId) {
      markNudgeAcknowledged(activeCelebration.nudgeId);
    }
    setActiveCelebration(null);
  };

  // Household Real-Time Activity State
  const [activities, setActivities] = useState<HouseholdActivityEvent[]>(() => getStoredActivityLog());
  const [showActivityDrawer, setShowActivityDrawer] = useState(false);
  const [activeToastEvent, setActiveToastEvent] = useState<HouseholdActivityEvent | null>(null);

  // Household Real-Time Family Chat State
  const [showChatDrawer, setShowChatDrawer] = useState(false);
  const [unreadChatCount, setUnreadChatCount] = useState(() => getUnreadChatCount(currentKid.name));

  useEffect(() => {
    const unsub = subscribeToFamilyChat((msgs) => {
      setUnreadChatCount(getUnreadChatCount(currentKid.name, msgs));
    }, currentKid.name);
    return () => unsub();
  }, [currentKid.name]);

  // Mobile Web App "Press Back Again to Exit" & Modal Dismiss Handler
  const handleDismissAnyModal = React.useCallback((): boolean => {
    if (showChatDrawer) {
      setShowChatDrawer(false);
      return true;
    }
    if (showActivityDrawer) {
      setShowActivityDrawer(false);
      return true;
    }
    if (showSettingsModal) {
      setShowSettingsModal(false);
      return true;
    }
    if (showKidRewardModal) {
      setShowKidRewardModal(false);
      return true;
    }
    if (showKidWelcomeModal) {
      setShowKidWelcomeModal(false);
      return true;
    }
    if (showProfileModal) {
      setShowProfileModal(false);
      return true;
    }
    if (showInstallModal) {
      setShowInstallModal(false);
      return true;
    }
    if (showInspectionModal) {
      setShowInspectionModal(false);
      return true;
    }
    if (inspectingSibling) {
      setInspectingSibling(null);
      return true;
    }
    if (photoUploadTarget) {
      setPhotoUploadTarget(null);
      return true;
    }
    if (viewingProof) {
      setViewingProof(null);
      return true;
    }
    if (incomingPhotoRequest) {
      setIncomingPhotoRequest(null);
      return true;
    }
    if (activeCelebration) {
      setActiveCelebration(null);
      return true;
    }
    if (activeNavTab !== "chores") {
      setActiveNavTab("chores");
      return true;
    }
    return false;
  }, [
    showChatDrawer,
    showActivityDrawer,
    showSettingsModal,
    showKidRewardModal,
    showProfileModal,
    showInstallModal,
    showInspectionModal,
    inspectingSibling,
    photoUploadTarget,
    viewingProof,
    incomingPhotoRequest,
    activeCelebration,
    activeNavTab
  ]);

  const { showExitToast, message: exitToastMsg } = useBackToExit({
    onCloseOpenModals: handleDismissAnyModal
  });

  const logHouseholdActivity = (event: Omit<HouseholdActivityEvent, "id" | "timestamp" | "deviceId">) => {
    const fullEvent: HouseholdActivityEvent = {
      ...event,
      id: `${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      timestamp: Date.now(),
      deviceId: currentKid.name
    };
    const updated = saveActivityEvent(fullEvent);
    setActivities(updated);
    broadcastLocalUpdate({
      type: "ACTIVITY_LOGGED",
      event: fullEvent
    });
  };

  useEffect(() => {
    return subscribeToRealtimeSync((msg: any) => {
      if (!msg) return;
      if (msg.type === "ACTIVITY_LOGGED" && msg.event) {
        setActivities(prev => {
          const updated = [msg.event, ...prev.filter(e => e.id !== msg.event.id)].slice(0, 100);
          try {
            localStorage.setItem("weekly_chores_activity_log_v1", JSON.stringify(updated));
          } catch {}
          return updated;
        });

        // Remote activity event from another family member
        if (msg.event.kidName?.toLowerCase() !== currentKid.name.toLowerCase() && msg.event.action !== "uncompleted") {
          playHouseholdRemoteChime();
          setActiveToastEvent(msg.event);
        }
      }

      // Live Parent Feedback & Nudge Event
      if (msg.type === "PARENT_NUDGE_SENT" && msg.nudge) {
        const nudge: ParentNudgeEvent = msg.nudge;
        if (nudge.targetKid?.toLowerCase() === currentKid.name.toLowerCase() && !nudge.acknowledged) {
          if (nudge.type === "praise") {
            playChoreCompletionSound();
            try {
              confetti({ particleCount: 70, spread: 75, origin: { y: 0.6 } });
            } catch {}
          } else {
            playHouseholdRemoteChime();
          }
          setActiveCelebration({
            gifUrl: nudge.gifUrl,
            taskTitle: nudge.headline,
            variant: nudge.type,
            headline: nudge.headline,
            message: nudge.message,
            fromSender: nudge.fromParent,
            nudgeId: nudge.id
          });
        }
      }

      // Live Photo Request from Parents
      if (msg.type === "PHOTO_REQUESTED" && msg.request) {
        const req: ChorePhotoRequest = msg.request;
        savePhotoRequest(req);
        setPhotoRequestsVersion(v => v + 1);

        if (isPhotoRequestForThisKid(req.kidName, currentKid.name)) {
          playHouseholdRemoteChime();
          setIncomingPhotoRequest(req);
          setActiveToastEvent({
            id: `toast-${Date.now()}`,
            timestamp: Date.now(),
            kidName: currentKid.name,
            taskTitle: `📸 Parents requested a live photo proof for "${req.taskTitle}"!`,
            action: "photo_requested",
            dateKey: req.dateKey
          });
        }
      }

      if (msg.type === "PHOTO_PROOF_SUBMITTED" || msg.type === "PHOTO_PROOF_VERIFIED") {
        if (msg.proof) {
          saveChorePhotoProof(msg.proof);
        }
        setPhotoRequestsVersion(v => v + 1);
      }

      // Realtime Reward Profile Updates
      if (msg.type === "REWARD_PROFILE_UPDATED" && msg.profile) {
        if (String(msg.profile.kidName || "").toLowerCase().trim() === (currentKid.name || kidName).toLowerCase().trim()) {
          setRewardProfile(msg.profile);
        }
      } else if (msg.type === "STORAGE_SYNC" && msg.key === "weekly_chores_kid_reward_profiles_v1") {
        setRewardProfile(getKidRewardProfile(currentKid.name || kidName));
      }
    });
  }, [currentKid.name, kidName]);

  // Keep rewardProfile in sync when currentKid changes or when profile is updated
  useEffect(() => {
    setRewardProfile(getKidRewardProfile(currentKid.name || kidName));
  }, [currentKid.name, kidName]);

  useEffect(() => {
    const handleRewardUpdate = (e: any) => {
      const detail = e.detail;
      if (!detail) return;
      if (detail.kidName) {
        if (String(detail.kidName).toLowerCase().trim() === (currentKid.name || kidName).toLowerCase().trim()) {
          setRewardProfile(detail);
        }
      } else {
        setRewardProfile(getKidRewardProfile(currentKid.name || kidName));
      }
    };
    window.addEventListener("household_reward_profile_updated", handleRewardUpdate);
    return () => window.removeEventListener("household_reward_profile_updated", handleRewardUpdate);
  }, [currentKid.name, kidName]);

  const activeDateKey = formatDateKey(
    activeDate.getFullYear(),
    activeDate.getMonth(),
    activeDate.getDate()
  );

  useEffect(() => {
    return subscribeSpeechState(speaking => setIsSpeakingAudio(speaking));
  }, []);

  // One-time Clean Rollout Reset (clears old test data on fresh device install)
  useEffect(() => {
    if (typeof window === "undefined") return;
    const CLEAN_ROLLOUT_KEY = "weekly_chores_clean_rollout_v1";
    if (!localStorage.getItem(CLEAN_ROLLOUT_KEY)) {
      localStorage.setItem(CLEAN_ROLLOUT_KEY, "true");
      try {
        localStorage.removeItem("weekly_chores_activity_log_v1");
        localStorage.removeItem("weekly_chores_allowance_ledger_v1");
        localStorage.removeItem("weekly_chores_photo_proofs_v1");
        localStorage.removeItem("weekly_chores_photo_requests_v1");
        localStorage.removeItem("weekly_chores_parent_nudges_v1");
      } catch {}
      setActivities([]);
    }
  }, []);

  useEffect(() => {
    return subscribeInstallable(can => setCanInstallPwa(can));
  }, []);

  useEffect(() => {
    const handleProfileSync = () => {
      setProfileVersion(v => v + 1);
    };
    window.addEventListener("household_profile_updated", handleProfileSync);
    window.addEventListener("storage", handleProfileSync);
    return () => {
      window.removeEventListener("household_profile_updated", handleProfileSync);
      window.removeEventListener("storage", handleProfileSync);
    };
  }, []);

  const formattedDayName = activeDate.toLocaleDateString("en-US", { weekday: "long" });
  const formattedDateStr = activeDate.toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric"
  });

  const MONTH_NAMES = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December"
  ];

  // Calculate monthly stats for this kid
  const kidMonthlyCompletions = React.useMemo(() => {
    let count = 0;
    Object.keys(monthSchedule).forEach(dKey => {
      const dayChores = monthSchedule[dKey] || {};
      Object.keys(dayChores).forEach(cIdx => {
        const item = dayChores[cIdx];
        if (item) {
          if (item.who === currentKid.name && item.done) count++;
          if (item.kidsDone && item.kidsDone[currentKid.name]) count++;
        }
      });
    });
    return count;
  }, [monthSchedule, currentKid.name]);

  // Pro-rated monthly target for fairness across Full-Time, Bi-Weekly, and Casual kids
  const myMonthlyTarget = React.useMemo(() => {
    const base = monthlyGoalTarget || 25;
    if (currentKid.type === "biweekly") return Math.max(1, Math.round(base * 0.5));
    if (currentKid.type === "casual") return Math.max(1, Math.round(base * 0.32));
    return base;
  }, [currentKid.type, monthlyGoalTarget]);

  // Ranked kids for the leaderboard with pro-rated targets and % completion fairness
  const rankedKidsList = React.useMemo(() => {
    if (rankedMembers && rankedMembers.length > 0) {
      return rankedMembers;
    }
    // Fallback: compute dynamically from monthSchedule
    return kidMembers.map(m => {
      let done = 0;
      Object.keys(monthSchedule).forEach(dKey => {
        const dayChores = monthSchedule[dKey] || {};
        Object.keys(dayChores).forEach(cIdx => {
          const item = dayChores[cIdx];
          if (item) {
            if (item.who && item.who.toLowerCase() === m.name.toLowerCase() && item.done) done++;
            if (item.kidsDone && item.kidsDone[m.name]) done++;
          }
        });
      });
      const target = m.type === "biweekly"
        ? Math.max(1, Math.round(monthlyGoalTarget * 0.5))
        : m.type === "casual"
        ? Math.max(1, Math.round(monthlyGoalTarget * 0.32))
        : monthlyGoalTarget;

      return {
        id: m.id || m.name,
        name: m.name,
        color: m.color || "#6366F1",
        role: m.role || "Kid",
        residency: m.type === "biweekly" ? "Bi-Weekly" : m.type === "casual" ? "Casual" : "Full-Time",
        type: m.type,
        done,
        target,
        total: target,
        pct: Math.min(100, Math.round((done / Math.max(1, target)) * 100))
      };
    }).sort((a, b) => {
      if (b.pct !== a.pct) return b.pct - a.pct;
      return b.done - a.done;
    });
  }, [rankedMembers, kidMembers, monthSchedule, monthlyGoalTarget]);

  // Allowance and Earnings Summary for this kid
  const kidAllowanceSummary = React.useMemo(() => {
    const records = getStoredAllowanceLedger();
    let totalEarned = 0;
    let totalPaid = 0;
    let latestPayout: {
      weekLabel: string;
      finalAmount: number;
      paid: boolean;
      paymentMethod?: string;
      completionPct: number;
    } | null = null;

    records.forEach(rec => {
      const item = rec.items.find(i => i.kidName.toLowerCase() === currentKid.name.toLowerCase());
      if (item) {
        totalEarned += item.finalAmount;
        if (item.paid) totalPaid += item.finalAmount;
        if (!latestPayout) {
          latestPayout = {
            weekLabel: rec.weekLabel,
            finalAmount: item.finalAmount,
            paid: item.paid,
            paymentMethod: item.paymentMethod,
            completionPct: item.completionPct
          };
        }
      }
    });

    return {
      totalEarned,
      totalPaid,
      pending: Math.max(0, totalEarned - totalPaid),
      latestPayout: latestPayout as {
        weekLabel: string;
        finalAmount: number;
        paid: boolean;
        paymentMethod?: string;
        completionPct: number;
      } | null
    };
  }, [currentKid.name]);

  const leaderKid = topPerformer || rankedKidsList[0] || null;
  const isMyKidLeading = leaderKid && leaderKid.name.toLowerCase() === currentKid.name.toLowerCase() && leaderKid.done > 0;
  const myRank = rankedKidsList.findIndex(k => k.name.toLowerCase() === currentKid.name.toLowerCase()) + 1 || 1;
  const choresBehind = leaderKid ? Math.max(0, leaderKid.done - kidMonthlyCompletions) : 0;
  const topScore = leaderKid ? leaderKid.done : 0;

  // Daily chores assigned to this kid for activeDateKey
  const dailyChoresForKid = React.useMemo(() => {
    const dayChores = monthSchedule[activeDateKey] || {};
    const list: Array<{ chore: any; choreIndex: number; done: boolean; isAssignedToMe: boolean; canonicalKey: string }> = [];

    hubMasterChores.forEach((chore, idx) => {
      const f = String(chore.frequency || "").toLowerCase();
      const isDaily = f.includes("daily") || (!f.includes("bi") && !f.includes("once") && !f.includes("week"));
      if (!isDaily) return;

      const cKey = getChoreCanonicalKey(chore.task);
      const norm = normalizeTaskName(chore.task);

      // Safe multi-key lookup: NEVER use idx!
      const statusFromProp = getChoreStatus ? getChoreStatus(activeDateKey, chore.index_, chore.task) : null;
      const choreStatus = (statusFromProp && (statusFromProp.hasExplicitRecord || statusFromProp.who || statusFromProp.done))
        ? statusFromProp
        : (cKey ? dayChores[cKey] : null) ||
          dayChores[chore.index_] ||
          (chore.task ? dayChores[chore.task] : null) ||
          (chore.task ? dayChores[chore.task.toLowerCase().trim()] : null) ||
          (norm ? dayChores[norm] : null) || {};

      const who = choreStatus.who || "";
      const isDone = !!choreStatus.done;

      const isDirectlyAssigned = who.toLowerCase() === currentKid.name.toLowerCase();
      const isGroupAssigned =
        who === "All Kids" ||
        who === "Each Child" ||
        (who === "Non-Casual" && currentKid.type !== "casual") ||
        (who === "All Non-Casual" && currentKid.type !== "casual");

      const isWalkDogs = norm.includes("walk dog") || (chore.task && chore.task.toLowerCase().includes("walk dog"));

      // Walk Dogs is purely a bonus task: only include in daily required routines if explicitly assigned or completed
      if (isWalkDogs && !isDirectlyAssigned && !isDone) {
        return;
      }

      // Stable list inclusion:
      if (isDirectlyAssigned || isGroupAssigned || (!who && !isWalkDogs) || isDone) {
        list.push({
          chore,
          choreIndex: chore.index_ !== undefined ? chore.index_ : idx,
          done: isDone,
          isAssignedToMe: isDirectlyAssigned || isGroupAssigned,
          canonicalKey: cKey
        });
      }
    });

    // Deterministic sorting by chore index so chores never jump or swap places!
    list.sort((a, b) => {
      const idxA = a.chore.index_ !== undefined ? a.chore.index_ : 0;
      const idxB = b.chore.index_ !== undefined ? b.chore.index_ : 0;
      return idxA - idxB;
    });

    return list;
  }, [hubMasterChores, monthSchedule, activeDateKey, currentKid, getChoreStatus]);

  // Weekly Checklist chores for this kid
  const weeklyChores = React.useMemo(() => {
    return hubMasterChores.filter(c => {
      const t = (c.task || "").toLowerCase();
      return t.includes("laundry") || t.includes("bedroom");
    });
  }, [hubMasterChores]);

  const DAY_SHORT_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const today = new Date();
  const todayDateKey = formatDateKey(today.getFullYear(), today.getMonth(), today.getDate());

  const weekDaysToRender = React.useMemo(() => {
    if (activeWeekDays && activeWeekDays.length === 7) {
      return activeWeekDays;
    }
    const curr = new Date(activeDate);
    const day = curr.getDay();
    const diff = curr.getDate() - day + (day === 0 ? -6 : 1);
    const monday = new Date(curr.setDate(diff));
    const list = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(monday);
      d.setDate(monday.getDate() + i);
      list.push({
        year: d.getFullYear(),
        month: d.getMonth(),
        day: d.getDate(),
        dateKey: formatDateKey(d.getFullYear(), d.getMonth(), d.getDate()),
        dayOfWeekIndex: d.getDay()
      });
    }
    return list;
  }, [activeWeekDays, activeDate, formatDateKey]);

  const getMemberCompletionForDay = (memberName: string, dateKey: string) => {
    const dayChores = monthSchedule[dateKey] || {};
    let done = 0;
    let total = 0;

    hubMasterChores.forEach((chore, idx) => {
      const cKey = getChoreCanonicalKey(chore.task);
      const norm = normalizeTaskName(chore.task);

      const statusFromProp = getChoreStatus ? getChoreStatus(dateKey, chore.index_, chore.task) : null;
      const choreStatus = (statusFromProp && (statusFromProp.hasExplicitRecord || statusFromProp.who || statusFromProp.done))
        ? statusFromProp
        : (cKey ? dayChores[cKey] : null) ||
          dayChores[chore.index_] ||
          (chore.task ? dayChores[chore.task] : null) ||
          (chore.task ? dayChores[chore.task.toLowerCase().trim()] : null) ||
          (norm ? dayChores[norm] : null) || {};

      const who = choreStatus.who || "";
      const isShared = (chore.assignedTo || []).includes("All") || (chore.assignedTo || []).length > 1;
      const isDone = isShared && choreStatus.kidsDone ? !!choreStatus.kidsDone[memberName] : !!choreStatus.done;

      const mem = familyMembers.find(f => f.name.toLowerCase() === memberName.toLowerCase());
      const memType = mem?.type;

      const isDirectlyAssigned = who.toLowerCase() === memberName.toLowerCase();
      const isGroupAssigned =
        who === "All Kids" ||
        who === "Each Child" ||
        (who === "Non-Casual" && memType !== "casual") ||
        (who === "All Non-Casual" && memType !== "casual") ||
        (isShared && ((chore.assignedTo || []).includes("All") || (chore.assignedTo || []).includes(memberName)));

      if (isDirectlyAssigned || isGroupAssigned || isDone) {
        total++;
        if (isDone) done++;
      }
    });

    return { done, total, allDone: total > 0 && done === total };
  };

  const getMemberChoresForDay = (memberName: string, dateKey: string) => {
    const dayChores = monthSchedule[dateKey] || {};
    const list: Array<{
      task: string;
      choreIndex: number;
      done: boolean;
      timeOfDay: string;
      category?: string;
      points?: number;
    }> = [];

    hubMasterChores.forEach((chore, idx) => {
      const f = String(chore.frequency || "").toLowerCase();
      const isDaily = f.includes("daily") || (!f.includes("bi") && !f.includes("once") && !f.includes("week"));
      if (!isDaily) return;

      const cKey = getChoreCanonicalKey(chore.task);
      const norm = normalizeTaskName(chore.task);

      const statusFromProp = getChoreStatus ? getChoreStatus(dateKey, chore.index_, chore.task) : null;
      const choreStatus = (statusFromProp && (statusFromProp.hasExplicitRecord || statusFromProp.who || statusFromProp.done))
        ? statusFromProp
        : (cKey ? dayChores[cKey] : null) ||
          dayChores[chore.index_] ||
          (chore.task ? dayChores[chore.task] : null) ||
          (chore.task ? dayChores[chore.task.toLowerCase().trim()] : null) ||
          (norm ? dayChores[norm] : null) || {};

      const who = choreStatus.who || "";
      const isShared = (chore.assignedTo || []).includes("All") || (chore.assignedTo || []).length > 1;
      const isDone = isShared && choreStatus.kidsDone ? !!choreStatus.kidsDone[memberName] : !!choreStatus.done;

      const mem = familyMembers.find(f => f.name.toLowerCase() === memberName.toLowerCase());
      const memType = mem?.type;

      const isDirectlyAssigned = who.toLowerCase() === memberName.toLowerCase();
      const isGroupAssigned =
        who === "All Kids" ||
        who === "Each Child" ||
        (who === "Non-Casual" && memType !== "casual") ||
        (who === "All Non-Casual" && memType !== "casual") ||
        (isShared && ((chore.assignedTo || []).includes("All") || (chore.assignedTo || []).includes(memberName)));

      if (isDirectlyAssigned || isGroupAssigned || isDone) {
        list.push({
          task: chore.task || "Chore",
          choreIndex: chore.index_ !== undefined ? chore.index_ : idx,
          done: isDone,
          timeOfDay: chore.timeOfDay || "Anytime",
          category: chore.category,
          points: chore.points || 1
        });
      }
    });

    list.sort((a, b) => {
      if (a.done !== b.done) return a.done ? 1 : -1;
      return a.choreIndex - b.choreIndex;
    });

    return list;
  };

  const getKidCompletionForDay = (dateKey: string) => {
    return getMemberCompletionForDay(currentKid.name, dateKey);
  };

  const handleToggleDailyChore = (choreIndex: number, currentDone: boolean, taskTitle?: string) => {
    const nextDone = !currentDone;
    onUpdateChore(
      activeDateKey,
      choreIndex,
      {
        done: nextDone,
        who: currentKid.name
      },
      taskTitle
    );

    if (nextDone) {
      // Check if approaching 90% goal milestone
      const totalDaily = dailyChoresForKid.length;
      const nextDoneCount = completedTodayCount + 1;
      const dailyPct = totalDaily > 0 ? (nextDoneCount / totalDaily) * 100 : 0;

      const totalMonthlyTarget = Math.max(1, myMonthlyTarget);
      const nextMonthlyCount = kidMonthlyCompletions + 1;
      const monthlyPct = (nextMonthlyCount / totalMonthlyTarget) * 100;

      const isNearDailyGoal = totalDaily >= 4 && ((dailyPct >= 85 && dailyPct < 100) || (totalDaily - nextDoneCount === 1));
      const isNearMonthlyGoal = monthlyPct >= 88 && monthlyPct < 100;

      const isNearGoal = isNearDailyGoal || isNearMonthlyGoal;
      const goalNote = isNearMonthlyGoal
        ? `90% Monthly Goal! ${nextMonthlyCount}/${myMonthlyTarget} chores towards ${monthlyIncentive}!`
        : isNearDailyGoal
        ? `90% of today's chores done (${nextDoneCount}/${totalDaily})! Only 1 chore left!`
        : undefined;

      // Confetti burst & cheerful melodic chime!
      playChoreCompletionSound();
      try {
        confetti({
          particleCount: 65,
          spread: 70,
          origin: { y: 0.65 }
        });
      } catch {
        // Confetti fallback
      }
      speakChoreCelebration(currentKid.name, taskTitle || "Chore");
      triggerCelebration(taskTitle || "Chore", isNearGoal, goalNote);
      logHouseholdActivity({
        kidName: currentKid.name,
        taskTitle: taskTitle || "Chore",
        action: "completed",
        dateKey: activeDateKey
      });
    } else {
      logHouseholdActivity({
        kidName: currentKid.name,
        taskTitle: taskTitle || "Chore",
        action: "uncompleted",
        dateKey: activeDateKey
      });
    }
  };

  const handleToggleWeekly = (choreIndex: number, taskTitle: string, currentDone: boolean) => {
    onToggleWeeklyKidChore(choreIndex, currentKid.name, taskTitle);
    if (!currentDone) {
      const totalMonthlyTarget = Math.max(1, myMonthlyTarget);
      const nextMonthlyCount = kidMonthlyCompletions + 1;
      const monthlyPct = (nextMonthlyCount / totalMonthlyTarget) * 100;
      const isNearMonthlyGoal = monthlyPct >= 88 && monthlyPct < 100;

      const goalNote = isNearMonthlyGoal
        ? `90% Monthly Goal! ${nextMonthlyCount}/${myMonthlyTarget} chores towards ${monthlyIncentive}!`
        : "90% of weekly goal reached! Final push!";

      playChoreCompletionSound();
      try {
        confetti({
          particleCount: 80,
          spread: 80,
          origin: { y: 0.6 }
        });
      } catch {
        // Confetti fallback
      }
      speakChoreCelebration(currentKid.name, taskTitle);
      triggerCelebration(taskTitle, isNearMonthlyGoal, goalNote);
      logHouseholdActivity({
        kidName: currentKid.name,
        taskTitle,
        action: "completed"
      });
    } else {
      logHouseholdActivity({
        kidName: currentKid.name,
        taskTitle,
        action: "uncompleted"
      });
    }
  };

  // Parent Chore Bounties & Bonus Tasks available on activeDateKey (Thom/Meghan chores & Walk Dogs)
  const parentBountyChores = React.useMemo(() => {
    const dayChores = monthSchedule[activeDateKey] || {};
    const list: Array<{
      chore: any;
      choreIndex: number;
      done: boolean;
      who: string;
      originalAssignee: string;
      canonicalKey: string;
      claimedByMe: boolean;
      claimedByOther?: string;
      isBonus?: boolean;
    }> = [];

    hubMasterChores.forEach((chore, idx) => {
      const f = String(chore.frequency || "").toLowerCase();
      const isDaily = f.includes("daily") || (!f.includes("bi") && !f.includes("once") && !f.includes("week"));
      if (!isDaily) return;

      const cKey = getChoreCanonicalKey(chore.task);
      const norm = normalizeTaskName(chore.task);

      const statusFromProp = getChoreStatus ? getChoreStatus(activeDateKey, chore.index_, chore.task) : null;
      const choreStatus = (statusFromProp && (statusFromProp.hasExplicitRecord || statusFromProp.who || statusFromProp.done))
        ? statusFromProp
        : (cKey ? dayChores[cKey] : null) ||
          dayChores[chore.index_] ||
          (chore.task ? dayChores[chore.task] : null) ||
          (chore.task ? dayChores[chore.task.toLowerCase().trim()] : null) ||
          (norm ? dayChores[norm] : null) || {};

      const who = (choreStatus.who || chore.who || "").trim();
      const isDone = !!choreStatus.done;
      const isBounty = !!choreStatus.isBounty;
      const originalAssignee = choreStatus.originalAssignee || (isBounty ? "Parents" : who);

      const isWalkDogs = norm.includes("walk dog") || (chore.task && chore.task.toLowerCase().includes("walk dog"));
      const isBonus = isWalkDogs || String(chore.rotationGroup || "").toLowerCase().includes("bonus");

      const isParentAssigned =
        who.toLowerCase() === "thom" ||
        who.toLowerCase() === "meghan" ||
        who.toLowerCase().includes("thom") ||
        who.toLowerCase().includes("megh") ||
        who.toLowerCase().includes("parent");

      const claimedByMe = (isBounty || isBonus) && who.toLowerCase() === currentKid.name.toLowerCase() && isDone;
      const claimedByOther = (isBounty || isBonus) && !claimedByMe && who && isDone ? who : undefined;

      if (isParentAssigned || isBounty || isBonus) {
        list.push({
          chore,
          choreIndex: chore.index_ !== undefined ? chore.index_ : idx,
          done: isDone,
          who: isBonus && !who ? "Bonus" : who,
          originalAssignee: isBonus ? "Bonus Task" : (isBounty ? originalAssignee : who),
          canonicalKey: cKey,
          claimedByMe,
          claimedByOther,
          isBonus
        });
      }
    });

    list.sort((a, b) => {
      if (a.claimedByMe !== b.claimedByMe) return a.claimedByMe ? 1 : -1;
      if (a.done !== b.done) return a.done ? 1 : -1;
      return a.choreIndex - b.choreIndex;
    });

    return list;
  }, [hubMasterChores, monthSchedule, activeDateKey, currentKid.name, getChoreStatus]);

  const handleClaimParentBounty = (bounty: {
    choreIndex: number;
    chore: any;
    who: string;
    originalAssignee: string;
    done: boolean;
    claimedByMe: boolean;
    isBonus?: boolean;
  }) => {
    if (bounty.claimedByMe && bounty.done) {
      // Revert bounty/bonus back
      onUpdateChore(
        activeDateKey,
        bounty.choreIndex,
        {
          who: bounty.isBonus ? "" : (bounty.originalAssignee || "Thom"),
          done: false,
          isBounty: false,
          originalAssignee: undefined
        },
        bounty.chore.task
      );
      logHouseholdActivity({
        kidName: currentKid.name,
        taskTitle: bounty.isBonus ? `⭐ Reverted Bonus: ${bounty.chore.task}` : `⭐ Reverted Parent Bounty: ${bounty.chore.task}`,
        action: "uncompleted",
        dateKey: activeDateKey
      });
      return;
    }

    const targetParent = bounty.isBonus ? "Bonus Task" : (bounty.originalAssignee || bounty.who || "Parents");
    onUpdateChore(
      activeDateKey,
      bounty.choreIndex,
      {
        who: currentKid.name,
        done: true,
        isBounty: true,
        originalAssignee: targetParent
      },
      bounty.chore.task
    );

    playChoreCompletionSound();
    try {
      confetti({
        particleCount: 85,
        spread: 80,
        origin: { y: 0.6 }
      });
    } catch {}

    speakChoreCelebration(currentKid.name, bounty.isBonus ? `Bonus: ${bounty.chore.task}` : `Parent Bounty: ${bounty.chore.task}`);
    triggerCelebration(
      bounty.isBonus ? `⭐ Bonus: ${bounty.chore.task}` : `⭐ Parent Bounty: ${bounty.chore.task}`,
      false,
      bounty.isBonus
        ? `Awesome job completing the bonus task "${bounty.chore.task}"! +1 Extra Credit earned toward your goal!`
        : `Awesome job stepping up to help ${targetParent}! +1 Extra Credit earned toward your goal!`
    );

    logHouseholdActivity({
      kidName: currentKid.name,
      taskTitle: bounty.isBonus ? `⭐ Bonus Task Completed: ${bounty.chore.task} (+1 Credit!)` : `⭐ Stepped up for ${targetParent}: ${bounty.chore.task} (+1 Credit!)`,
      action: "completed",
      dateKey: activeDateKey
    });
  };


  const completedTodayCount = dailyChoresForKid.filter(c => c.done).length;

  return (
    <div
      className="min-h-screen w-full max-w-full overflow-x-hidden bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 pb-16 font-sans transition-colors"
      style={{ paddingBottom: "calc(4rem + max(env(safe-area-inset-bottom, 0px), var(--safe-area-inset-bottom, 0px)))" }}
    >
      {/* Parent Preview Banner (When a parent is inspecting their child's page layout) */}
      {viewingAsParent && (
        <aside
          aria-label="Parent Preview Banner"
          className="sticky top-0 z-40 w-full bg-gradient-to-r from-amber-500 via-indigo-600 to-purple-600 text-white shadow-md border-b border-white/20 px-3.5 sm:px-4 py-2 transition-colors"
          style={{ paddingTop: "calc(0.5rem + max(env(safe-area-inset-top, 0px), var(--safe-area-inset-top, 0px)))" }}
        >
          <div className="max-w-xl mx-auto flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="text-sm shrink-0">👑</span>
              <div className="text-xs truncate">
                <span className="font-extrabold text-amber-200">{viewingAsParent}'s View</span>
                <span className="text-white/90 hidden xs:inline"> • {currentKid.name}&apos;s page</span>
              </div>
            </div>
            <button
              type="button"
              onClick={onExitMinionMode}
              className="shrink-0 px-2.5 py-1 rounded-xl bg-white text-indigo-950 font-black text-xs hover:bg-amber-100 hover:text-amber-950 transition-all shadow-xs flex items-center gap-1 cursor-pointer active:scale-95"
              title={`Return to ${viewingAsParent}'s Parent View (No PIN required)`}
            >
              <span className="text-sm leading-none">←</span>
              <span>Back to Parent View</span>
            </button>
          </div>
        </aside>
      )}

      {/* Top Mobile Bar */}
      <header
        className="sticky top-0 z-30 w-full max-w-full overflow-hidden bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 px-3.5 sm:px-4 py-2.5 shadow-xs dark:shadow-md transition-colors"
        style={{
          paddingTop: viewingAsParent
            ? "0.625rem"
            : "calc(0.625rem + max(env(safe-area-inset-top, 0px), var(--safe-area-inset-top, 0px)))"
        }}
      >
        <div className="max-w-xl mx-auto flex items-center justify-between gap-2">
          {/* Avatar and Kid Name */}
          <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setShowProfileModal(true)}
              className="relative group cursor-pointer shrink-0"
              title="Click to view & customize your user profile"
            >
              <div
                className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl flex items-center justify-center font-black text-white text-lg sm:text-xl shadow-sm ring-2 ring-white dark:ring-slate-700 transition-transform group-hover:scale-105"
                style={{ backgroundColor: kidProfile.favoriteColor || currentKid.color || "#6366F1" }}
              >
                {kidProfile.avatarEmoji || currentKid.name.slice(0, 1).toUpperCase()}
              </div>
              <span className="absolute -bottom-1 -right-1 px-1 py-0.2 rounded-md bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-mono font-black text-[9px] shadow-xs border border-slate-200 dark:border-slate-700">
                {kidProfile.initials || currentKid.name.slice(0, 2).toUpperCase()}
              </span>
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <button
                  type="button"
                  onClick={() => setShowProfileModal(true)}
                  className="font-black text-sm sm:text-base text-slate-900 dark:text-white leading-tight truncate hover:text-indigo-600 transition flex items-center gap-1 cursor-pointer text-left"
                >
                  <span>{kidDisplayName}</span>
                  {kidProfile.nickname ? (
                    <span className="text-slate-400 font-semibold text-xs hidden sm:inline">({kidProfile.firstName || currentKid.name})</span>
                  ) : kidProfile.lastName ? (
                    <span className="text-slate-400 font-semibold text-xs hidden sm:inline">{kidProfile.lastName}</span>
                  ) : null}
                </button>
                {!kidProfile.nickname && (
                  <button
                    type="button"
                    onClick={() => setShowProfileModal(true)}
                    className="text-[10px] font-bold px-1.5 py-0.2 rounded-full bg-pink-50 dark:bg-pink-950/50 text-pink-700 dark:text-pink-300 border border-pink-200 dark:border-pink-800 shrink-0 hover:bg-pink-100 transition cursor-pointer"
                    title="Personalize your nickname, emoji & color"
                  >
                    + Nickname
                  </button>
                )}
                {kidAgeTier === "teen" ? (
                  <button
                    type="button"
                    onClick={() => setShowKidWelcomeModal(true)}
                    className="text-[10px] font-extrabold px-1.5 py-0.2 rounded-full bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 shrink-0 hover:bg-indigo-100 transition cursor-pointer"
                    title="Teen Autonomy Mode (12+) • Tap for 3-Step Profile, Wallet, Wishlist & Social Setup"
                  >
                    ⚡ Teen 12+ Setup
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowKidWelcomeModal(true)}
                    className="text-[10px] font-extrabold px-1.5 py-0.2 rounded-full bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800 shrink-0 hover:bg-amber-100 transition cursor-pointer"
                    title="Junior Explorer Mode (≤11) • Tap for Kid-Safe Basic Setup"
                  >
                    🌟 Junior Setup
                  </button>
                )}
              </div>
              <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-medium truncate">
                <span className="flex items-center gap-0.5 text-amber-600 dark:text-amber-400 font-bold shrink-0">
                  <Flame className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
                  <span>3 Day Streak</span>
                </span>
                <span>•</span>
                <span className="text-emerald-700 dark:text-emerald-400 font-bold truncate">
                  {kidMonthlyCompletions} finished
                </span>
              </div>
            </div>
          </div>

          {/* Header Action Controls */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {!isStandalone() && (
              <button
                type="button"
                onClick={() => setShowInstallModal(true)}
                className="py-1.5 px-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-700 hover:to-purple-700 text-white transition flex items-center gap-1 text-xs font-black cursor-pointer shadow-xs"
                title="Install app to your home screen"
              >
                <Smartphone className="w-3.5 h-3.5 text-indigo-100" />
                <span className="hidden xs:inline">Install</span>
              </button>
            )}

            {/* Live Household Activity Feed Button */}
            <button
              type="button"
              onClick={() => setShowActivityDrawer(true)}
              className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-slate-700 transition flex items-center justify-center cursor-pointer shadow-2xs relative"
              title="Live Household Activity Feed"
            >
              <Bell className="w-4 h-4 text-slate-600 dark:text-slate-300" />
              {activities.length > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[16px] h-4 rounded-full bg-indigo-600 text-white text-[9px] font-mono font-black flex items-center justify-center px-1 shadow-xs">
                  {activities.length > 9 ? "9+" : activities.length}
                </span>
              )}
            </button>

            {/* Family Hub Chat Button */}
            <button
              type="button"
              onClick={() => setShowChatDrawer(true)}
              className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-slate-700 transition flex items-center justify-center cursor-pointer shadow-2xs relative"
              title="Open Family Hub Chat"
            >
              <MessageSquare className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              {unreadChatCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[16px] h-4 rounded-full bg-rose-500 text-white text-[9px] font-mono font-black flex items-center justify-center px-1 shadow-xs animate-bounce">
                  {unreadChatCount > 9 ? "9+" : unreadChatCount}
                </span>
              )}
            </button>

            {/* Quick 1-Click Theme Toggle */}
            <ThemeToggle variant="compact" />

            {/* Household Settings Menu Button */}
            <button
              type="button"
              onClick={() => {
                setSettingsInitialTab("appearance");
                setShowSettingsModal(true);
              }}
              className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-slate-700 transition flex items-center justify-center cursor-pointer shadow-2xs"
              title="Household Settings & Preferences"
            >
              <Settings className="w-4 h-4 text-slate-600 dark:text-slate-300" />
            </button>
          </div>
        </div>
      </header>

      {/* Sibling Chore Status Pill Bar (Informational Check-In Only - Does NOT Switch Minion Mode) */}
      {kidMembers.length > 1 && (
        <div className="w-full max-w-xl mx-auto px-3 sm:px-4 pt-3 pb-0.5 overflow-hidden">
          <div className="flex items-center gap-1.5 p-1 bg-slate-200/80 dark:bg-slate-900 rounded-2xl border border-slate-300/80 dark:border-slate-800 shadow-2xs overflow-x-auto no-scrollbar">
            {kidMembers.map(m => {
              const isCurrent = m.name.toLowerCase() === currentKid.name.toLowerCase();
              const mStats = getMemberCompletionForDay(m.name, activeDateKey);
              const mProfile = getUserProfile(m.name, m);

              return (
                <button
                  key={m.id || m.name}
                  type="button"
                  onClick={() => setInspectingSibling(m)}
                  className={`shrink-0 py-1.5 px-2.5 rounded-xl transition-all cursor-pointer flex items-center gap-1.5 select-none ${
                    isCurrent
                      ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs font-black ring-1.5 ring-indigo-500/60 dark:ring-indigo-400/60"
                      : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-white/60 dark:hover:bg-slate-800/60 font-semibold"
                  }`}
                  title={`Check ${m.name}'s chore status (${mStats.done} completed)`}
                >
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0 ring-1 ring-white/50"
                    style={{ backgroundColor: m.color || "#6366F1" }}
                  />
                  <span className="text-xs font-bold whitespace-nowrap">
                    {m.name}
                    {isCurrent && (
                      <span className="ml-0.5 text-[9px] font-normal text-indigo-600 dark:text-indigo-400">
                        (You)
                      </span>
                    )}
                  </span>
                  <span
                    className={`text-[10px] font-mono font-bold px-1.5 py-0.2 rounded-full shrink-0 ${
                      mStats.allDone
                        ? "bg-emerald-100 dark:bg-emerald-950/80 text-emerald-700 dark:text-emerald-300 font-black border border-emerald-300/60 dark:border-emerald-700/60"
                        : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                    }`}
                  >
                    {mStats.done} done
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Navigation Tab Bar */}
      <div className="w-full max-w-xl mx-auto px-3 sm:px-4 pt-2.5 pb-1 overflow-hidden">
        <div className="flex bg-slate-100 dark:bg-slate-800/80 p-1 rounded-2xl border border-slate-200 dark:border-slate-700 text-xs font-black shadow-2xs gap-1">
          <button
            type="button"
            onClick={() => setActiveNavTab("chores")}
            className={`flex-1 py-2 px-2.5 rounded-xl transition cursor-pointer flex items-center justify-center gap-1.5 ${
              activeNavTab === "chores"
                ? "bg-white dark:bg-slate-900 text-indigo-700 dark:text-indigo-400 shadow-xs"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
            }`}
          >
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span className="truncate">Chores</span>
            <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-mono">
              {completedTodayCount}/{dailyChoresForKid.length}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setActiveNavTab("leaderboard")}
            className={`flex-1 py-2 px-2.5 rounded-xl transition cursor-pointer flex items-center justify-center gap-1.5 ${
              activeNavTab === "leaderboard"
                ? "bg-gradient-to-r from-amber-500 to-orange-500 text-white shadow-xs"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
            }`}
          >
            <Trophy className="w-4 h-4 text-amber-200 shrink-0" />
            <span className="truncate">Prize Race</span>
            {isMyKidLeading ? (
              <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-amber-600 text-white font-black shadow-2xs">
                #1
              </span>
            ) : (
              <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold">
                #{myRank}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setActiveNavTab("rewards")}
            className={`flex-1 py-2 px-2.5 rounded-xl transition cursor-pointer flex items-center justify-center gap-1.5 ${
              activeNavTab === "rewards"
                ? "bg-gradient-to-r from-purple-600 to-indigo-600 text-white shadow-xs"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
            }`}
          >
            <Gift className="w-4 h-4 text-purple-200 shrink-0" />
            <span className="truncate">Rewards</span>
          </button>
        </div>
      </div>

      <main className="max-w-xl mx-auto px-4 py-4 space-y-4">
        {activeNavTab === "leaderboard" ? (
          /* LEADERBOARD & MONTHLY RACE VIEW */
          <div className="space-y-4">
            {/* Hero Monthly Prize Card */}
            <div className="bg-gradient-to-r from-amber-500 via-amber-600 to-orange-500 rounded-3xl p-5 text-white shadow-md space-y-4">
              <div className="flex items-center justify-between text-xs font-black uppercase tracking-wider text-amber-100">
                <span className="flex items-center gap-1.5 bg-black/20 px-3 py-1 rounded-full">
                  <Trophy className="w-4 h-4 text-amber-200" />
                  <span>Monthly Incentive Race</span>
                </span>
                <span className="bg-white/20 px-2.5 py-1 rounded-full text-[11px] font-extrabold">
                  {MONTH_NAMES[selectedMonth]} {selectedYear}
                </span>
              </div>

              <div className="flex items-center gap-3.5 pt-1">
                <div className="w-14 h-14 rounded-2xl bg-white/25 flex items-center justify-center shrink-0 shadow-inner">
                  <Gift className="w-8 h-8 text-amber-100" />
                </div>
                <div className="space-y-0.5">
                  <div className="text-xs text-amber-100 font-bold uppercase tracking-wider">Top Performer Reward</div>
                  <div className="text-lg font-black text-white leading-tight">
                    {monthlyIncentive}
                  </div>
                </div>
              </div>

              {/* Monthly Target Progress for this Kid */}
              <div className="bg-black/20 p-3.5 rounded-2xl space-y-2 border border-white/10">
                <div className="flex items-center justify-between text-xs font-bold">
                  <span className="text-amber-100 flex items-center gap-1.5 flex-wrap">
                    <Target className="w-3.5 h-3.5 text-amber-300" />
                    <span>Your Target: {myMonthlyTarget} Chores</span>
                    {currentKid.type && currentKid.type !== "regular" && (
                      <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-md bg-white/20 text-white shadow-2xs">
                        {currentKid.type === "biweekly" ? "Bi-Weekly (50%)" : "Casual (32%)"}
                      </span>
                    )}
                  </span>
                  <span className="text-white font-black text-xs">
                    {kidMonthlyCompletions} / {myMonthlyTarget} ({Math.min(100, Math.round((kidMonthlyCompletions / myMonthlyTarget) * 100))}%)
                  </span>
                </div>
                <div className="w-full bg-black/30 rounded-full h-3 overflow-hidden p-0.5">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-amber-300 to-yellow-200 transition-all duration-700 shadow-xs"
                    style={{ width: `${Math.min(100, Math.max(5, (kidMonthlyCompletions / myMonthlyTarget) * 100))}%` }}
                  />
                </div>
              </div>
            </div>

            {/* Current Minion's Status & Motivation Callout */}
            <div className={`p-4 rounded-2xl border transition-all ${
              isMyKidLeading
                ? "bg-gradient-to-r from-amber-50 to-orange-50 dark:from-amber-950/40 dark:to-orange-950/40 border-amber-300 dark:border-amber-800 shadow-sm"
                : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 shadow-2xs"
            }`}>
              <div className="flex items-center gap-3">
                <div className={`w-11 h-11 rounded-2xl flex items-center justify-center font-black text-base shrink-0 shadow-xs ${
                  isMyKidLeading
                    ? "bg-amber-500 text-white"
                    : myRank === 2
                    ? "bg-slate-300 dark:bg-slate-700 text-slate-800 dark:text-slate-100"
                    : myRank === 3
                    ? "bg-amber-700 text-white"
                    : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                }`}>
                  {isMyKidLeading ? <Crown className="w-5 h-5" /> : `#${myRank}`}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="font-extrabold text-sm text-slate-900 dark:text-white flex items-center gap-1.5">
                    <span>{isMyKidLeading ? "👑 You are currently in 1st Place!" : `You are ranked #${myRank}`}</span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5 leading-snug">
                    {isMyKidLeading
                      ? `Amazing job, ${kidDisplayName}! You're on track to win "${monthlyIncentive}"!`
                      : leaderKid
                      ? `You have ${kidMonthlyCompletions} chores done — only ${choresBehind} behind ${leaderKid.name} for 1st place!`
                      : `Keep completing your daily chores to climb the leaderboard!`}
                  </p>
                </div>
              </div>
            </div>

            {/* Minion Piggy Bank / Allowance Card */}
            <div className="bg-gradient-to-br from-emerald-600 to-teal-700 rounded-3xl p-4 text-white shadow-md space-y-3">
              <div className="flex items-center justify-between text-xs font-black uppercase tracking-wider text-emerald-100">
                <span className="flex items-center gap-1.5 bg-black/20 px-2.5 py-0.5 rounded-full">
                  <Wallet className="w-3.5 h-3.5 text-emerald-200" />
                  <span>My Chore Allowance</span>
                </span>
                <span className="font-extrabold text-white text-xs">
                  ${kidAllowanceSummary.totalEarned}.00 Total Earned
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="bg-black/15 p-2.5 rounded-2xl border border-white/10">
                  <div className="text-[10px] uppercase font-bold text-emerald-200">Received</div>
                  <div className="text-xl font-black text-white mt-0.5">${kidAllowanceSummary.totalPaid}.00</div>
                  <div className="text-[10px] text-emerald-200/80">Paid in cash / bank</div>
                </div>

                <div className="bg-black/15 p-2.5 rounded-2xl border border-white/10">
                  <div className="text-[10px] uppercase font-bold text-amber-200">Pending Payout</div>
                  <div className="text-xl font-black text-amber-300 mt-0.5">${kidAllowanceSummary.pending}.00</div>
                  <div className="text-[10px] text-amber-200/80">
                    {kidAllowanceSummary.latestPayout?.paid ? "All clear!" : "Awaiting parent payout"}
                  </div>
                </div>
              </div>

              {kidAllowanceSummary.latestPayout && (
                <div className="text-[11px] bg-black/20 px-3 py-1.5 rounded-xl border border-white/10 flex items-center justify-between">
                  <span className="truncate">Latest: {kidAllowanceSummary.latestPayout.weekLabel}</span>
                  <span className="font-bold shrink-0 ml-2">
                    ${kidAllowanceSummary.latestPayout.finalAmount}.00 ({kidAllowanceSummary.latestPayout.paid ? "Paid ✓" : "Pending"})
                  </span>
                </div>
              )}
            </div>

            {/* Minions Leaderboard Standings */}
            <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-5 shadow-2xs space-y-3.5">
              <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
                <div>
                  <h3 className="font-extrabold text-sm text-slate-900 dark:text-white flex items-center gap-1.5">
                    <Trophy className="w-4 h-4 text-amber-500" />
                    <span>Family Leaderboard</span>
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">Live rankings for {MONTH_NAMES[selectedMonth]} {selectedYear}</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (isSpeechSupported()) {
                      const msg = isMyKidLeading
                        ? `${currentKid.name} is in first place with ${kidMonthlyCompletions} chores completed! Keep rocking it!`
                        : leaderKid
                        ? `${leaderKid.name} leads the race with ${leaderKid.done} chores. ${currentKid.name} is in rank ${myRank} with ${kidMonthlyCompletions} chores!`
                        : `Check out the family leaderboard for this month!`;
                      window.speechSynthesis.cancel();
                      const u = new SpeechSynthesisUtterance(msg);
                      u.rate = 1.0;
                      window.speechSynthesis.speak(u);
                    }
                  }}
                  className="p-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/60 transition cursor-pointer flex items-center gap-1 text-[11px] font-bold"
                  title="Announce leaderboard"
                >
                  <Volume2 className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                  <span>Announce</span>
                </button>
              </div>

              <div className="space-y-2.5">
                {rankedKidsList.map((k, idx) => {
                  const isLeader = idx === 0 && k.done > 0;
                  const isMe = k.name.toLowerCase() === currentKid.name.toLowerCase();
                  const rankBadge = idx === 0 ? "🥇" : idx === 1 ? "🥈" : idx === 2 ? "🥉" : `#${idx + 1}`;

                  return (
                    <div
                      key={k.id || k.name}
                      className={`p-3.5 rounded-2xl border transition-all ${
                        isMe
                          ? "border-indigo-400 dark:border-indigo-600 bg-indigo-50/60 dark:bg-indigo-950/40 ring-2 ring-indigo-200 dark:ring-indigo-800/60 shadow-xs"
                          : isLeader
                          ? "border-amber-300 dark:border-amber-700/80 bg-amber-50/40 dark:bg-amber-950/30"
                          : "border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-3 mb-2">
                        <div className="flex items-center gap-2.5">
                          <span className="text-base font-black w-6 text-center">{rankBadge}</span>
                          <span
                            className="w-4 h-4 rounded-full shadow-2xs shrink-0"
                            style={{ backgroundColor: k.color }}
                          />
                          <span className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-1.5 flex-wrap">
                            <span>{k.name}</span>
                            {isMe && (
                              <span className="text-[9px] font-extrabold px-1.5 py-0.2 rounded-full bg-indigo-600 text-white uppercase tracking-wider">
                                YOU
                              </span>
                            )}
                            {isLeader && (
                              <span className="text-[9px] font-extrabold px-1.5 py-0.2 rounded-full bg-amber-200 dark:bg-amber-900 text-amber-900 dark:text-amber-100 border border-amber-300 dark:border-amber-700 flex items-center gap-0.5">
                                <Crown className="w-2.5 h-2.5" />
                                <span>#1 Leader</span>
                              </span>
                            )}
                            {k.residency && (
                              <span className="text-[9px] font-bold px-1.5 py-0.2 rounded-md bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300">
                                {k.residency}
                              </span>
                            )}
                          </span>
                        </div>
                        <div className="text-right">
                          <span className="font-black text-sm text-slate-900 dark:text-white">{k.done}</span>
                          <span className="text-xs text-slate-500 dark:text-slate-400"> / {k.target || monthlyGoalTarget}</span>
                          <span className="ml-1.5 text-xs font-black text-amber-600 dark:text-amber-400">({k.pct}%)</span>
                        </div>
                      </div>

                      {/* Progress Bar */}
                      <div className="w-full bg-slate-200 dark:bg-slate-700 rounded-full h-2 overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-700"
                          style={{
                            width: `${Math.min(100, Math.max(6, k.pct))}%`,
                            backgroundColor: isLeader ? "#D97706" : k.color
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => setActiveNavTab("chores")}
                  className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold rounded-xl shadow-xs transition flex items-center justify-center gap-2 text-xs cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4 text-indigo-200" />
                  <span>Back to My Daily Chores</span>
                </button>
              </div>
            </div>
          </div>
        ) : activeNavTab === "rewards" ? (
          /* REWARDS & WISHLIST VIEW */
          <div className="space-y-4">
            {/* Hero Top Wish Card */}
            <div className="bg-gradient-to-r from-purple-600 via-indigo-600 to-amber-500 rounded-3xl p-5 text-white shadow-md space-y-4">
              <div className="flex items-center justify-between text-xs font-black uppercase tracking-wider text-purple-100">
                <span className="flex items-center gap-1.5 bg-black/20 px-3 py-1 rounded-full">
                  <Gift className="w-4 h-4 text-amber-200" />
                  <span>My Reward Wishlist</span>
                </span>
                <span className="bg-white/20 px-2 py-0.5 rounded-full text-[10px] font-black font-mono">
                  {kidName}
                </span>
              </div>

              <div>
                <div className="text-xs text-purple-100 font-medium">Your Current Top Wish:</div>
                <div className="text-lg font-black text-white leading-snug mt-0.5">
                  {rewardProfile.topWish || "No specific wish added yet!"}
                </div>
                <div className="flex items-center gap-2 mt-2">
                  <span className="text-xs bg-amber-400 text-slate-950 font-black px-2.5 py-0.5 rounded-lg shadow-xs">
                    Target Goal: ${rewardProfile.targetGoalAmount || 15}
                  </span>
                  <span className="text-xs text-purple-100 font-medium">
                    Seen by Parents Thom &amp; Meghan
                  </span>
                </div>
              </div>

              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => setShowKidRewardModal(true)}
                  className="w-full py-2.5 bg-white text-indigo-900 font-black rounded-2xl shadow-sm hover:bg-purple-50 transition flex items-center justify-center gap-2 text-xs cursor-pointer"
                >
                  <Sparkles className="w-4 h-4 text-purple-600" />
                  <span>Edit Wish &amp; Connected Accounts</span>
                </button>
              </div>
            </div>

            {/* Connected Accounts & Gaming Tags List */}
            <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 border border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
              <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
                <div>
                  <h3 className="font-black text-sm text-slate-900 dark:text-white">
                    Connected Accounts &amp; Tags
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                    Parents use these to send digital gift cards &amp; Robux
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowKidRewardModal(true)}
                  className="text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:text-indigo-800 dark:hover:text-indigo-300 underline cursor-pointer"
                >
                  + Add / Edit
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                {REWARD_PLATFORMS.map((platform) => {
                  const val = rewardProfile.platforms?.[platform.id];
                  return (
                    <div
                      key={platform.id}
                      className={`p-3 rounded-2xl border transition flex items-center justify-between gap-2 ${
                        val
                          ? "bg-slate-50 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700"
                          : "bg-slate-50/50 dark:bg-slate-800/40 border-dashed border-slate-200 dark:border-slate-700"
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="text-xl shrink-0">{platform.iconEmoji}</span>
                        <div className="min-w-0">
                          <div className="text-xs font-black text-slate-800 dark:text-slate-200 truncate">
                            {platform.name}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono truncate">
                            {val || "Not linked yet"}
                          </div>
                        </div>
                      </div>

                      {val ? (
                        <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-400 bg-emerald-100 dark:bg-emerald-950/60 px-2 py-0.5 rounded-full shrink-0">
                          ✓ Linked
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setShowKidRewardModal(true)}
                          className="text-[10px] font-bold text-indigo-600 dark:text-indigo-400 hover:text-indigo-800 dark:hover:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/60 px-2 py-0.5 rounded-lg shrink-0 cursor-pointer"
                        >
                          + Link
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Back to Chores button */}
            <div className="pt-2">
              <button
                type="button"
                onClick={() => setActiveNavTab("chores")}
                className="w-full py-2.5 bg-slate-900 dark:bg-indigo-600 hover:bg-slate-800 dark:hover:bg-indigo-700 text-white font-extrabold rounded-2xl shadow-xs transition flex items-center justify-center gap-2 text-xs cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                <span>Back to My Daily Chores</span>
              </button>
            </div>
          </div>
        ) : (
          /* CHORES VIEW (Default) */
          <>
            {/* Age Split: Junior Visual Stimulation Card (Age <= 11) */}
            {kidAgeTier === "junior" && (
              <div className="bg-gradient-to-r from-amber-400 via-pink-400 to-purple-500 rounded-2xl p-0.5 shadow-md shadow-amber-500/10">
                <div className="bg-white/95 dark:bg-slate-900/95 backdrop-blur-md rounded-[14px] p-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <button
                      type="button"
                      onClick={() => {
                        try {
                          confetti({ particleCount: 35, spread: 60, origin: { y: 0.5 } });
                        } catch {}
                      }}
                      className="w-10 h-10 rounded-xl bg-gradient-to-br from-amber-300 via-pink-300 to-purple-400 flex items-center justify-center text-xl shrink-0 shadow-sm cursor-pointer hover:scale-110 active:scale-95 transition-transform"
                      title="Tap for celebration confetti!"
                    >
                      {kidProfile.avatarEmoji || "🌟"}
                    </button>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-[11px] font-black uppercase tracking-wider bg-gradient-to-r from-amber-600 via-pink-600 to-purple-600 bg-clip-text text-transparent">
                          My Chore HQ
                        </span>
                        <span className="text-[10px] font-black px-1.5 py-0.2 rounded-md bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-700">
                          ⭐ {kidMonthlyCompletions} Stars
                        </span>
                        {kidBdayDays !== null && kidBdayDays <= 60 && (
                          <span className="text-[10px] font-black px-1.5 py-0.2 rounded-md bg-pink-100 dark:bg-pink-950/60 text-pink-700 dark:text-pink-300 border border-pink-300 dark:border-pink-800">
                            🎂 {kidBdayDays === 0 ? "Birthday Today! 🎉" : `${kidBdayDays}d to Birthday!`}
                          </span>
                        )}
                      </div>
                      <p className="text-xs font-bold text-slate-700 dark:text-slate-200 truncate mt-0.5">
                        {kidProfile.bio || "Crushing daily missions one chore at a time! 🚀"}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowProfileModal(true)}
                    className="px-2.5 py-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-pink-500 hover:from-amber-600 hover:to-pink-600 text-white font-extrabold text-[11px] shrink-0 shadow-xs cursor-pointer flex items-center gap-1 active:scale-95 transition-all"
                    title="Customize your avatar and theme"
                  >
                    <span>My Badge</span>
                    <span>🎨</span>
                  </button>
                </div>
              </div>
            )}

            {/* Age Split: Teen Autonomy Status Strip (Age 12+) */}
            {kidAgeTier === "teen" && (
              <div className="bg-slate-900/90 dark:bg-slate-900/95 border border-indigo-500/30 rounded-2xl p-2.5 px-3 flex items-center justify-between gap-2 shadow-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-[11px] px-2 py-0.5 rounded-lg bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 font-black shrink-0">
                    ⚡ Teen Autonomy
                  </span>
                  <span className="text-xs text-slate-300 truncate">
                    {kidProfile.email ? (
                      <span className="font-mono text-[11px] text-indigo-200">📧 {kidProfile.email}</span>
                    ) : (
                      <span className="text-slate-400 italic">No email linked yet</span>
                    )}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowProfileModal(true)}
                  className="text-[11px] font-bold text-indigo-300 hover:text-white bg-indigo-600/30 hover:bg-indigo-600/50 px-2.5 py-1 rounded-lg border border-indigo-400/30 shrink-0 cursor-pointer transition"
                >
                  {kidProfile.email ? "Edit" : "+ Add Email"}
                </button>
              </div>
            )}

            {/* Unified Motivational Goal & Wish Strip */}
            <div
              onClick={() => setActiveNavTab(rewardProfile.topWish ? "rewards" : "leaderboard")}
              className="bg-gradient-to-r from-slate-900 via-indigo-950 to-purple-950 dark:from-slate-900 dark:via-indigo-950/80 dark:to-purple-950/80 rounded-2xl p-3 text-white shadow-sm border border-indigo-500/30 cursor-pointer hover:border-indigo-400 transition"
              title="Click to view rewards, wish list and leaderboard"
            >
              <div className="flex items-center justify-between gap-2.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-xl bg-purple-500/20 border border-purple-400/30 text-white flex items-center justify-center text-sm shrink-0 shadow-xs">
                    {rewardProfile.topWish ? "🎁" : "🏆"}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-[10px] uppercase font-black tracking-wider text-purple-300">
                        {rewardProfile.topWish ? "Reward Wish" : "Monthly Prize"}
                      </span>
                      <span className="text-[10px] font-black px-1.5 py-0.2 rounded-md bg-amber-400/20 text-amber-300 border border-amber-400/30">
                        {isMyKidLeading ? "👑 #1" : `#${myRank}`}
                      </span>
                    </div>
                    <div className="text-xs font-black text-white truncate leading-tight mt-0.5">
                      {rewardProfile.topWish || monthlyIncentive}
                    </div>
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <div className="text-[10px] text-indigo-200 font-semibold">
                    {kidMonthlyCompletions} / {monthlyGoalTarget} done
                  </div>
                  <div className="text-xs font-black text-amber-300">
                    {Math.min(100, Math.round((kidMonthlyCompletions / Math.max(1, monthlyGoalTarget)) * 100))}%
                  </div>
                </div>
              </div>

              {/* Progress Bar */}
              <div className="w-full bg-black/40 rounded-full h-1.5 overflow-hidden mt-2">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-amber-400 to-emerald-400 transition-all duration-500"
                  style={{ width: `${Math.min(100, Math.max(5, (kidMonthlyCompletions / Math.max(1, monthlyGoalTarget)) * 100))}%` }}
                />
              </div>
            </div>

            {/* Horizontal 7-Day Switcher */}
            <div className="space-y-2">
              <div className="flex items-center justify-between px-1">
                <div className="flex items-center gap-1.5">
                  <Calendar className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                  <span className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-slate-200">
                    {formattedDayName}, {formattedDateStr}
                  </span>
                  {activeDateKey === todayDateKey && (
                    <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800">
                      Today
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      const prev = new Date(activeDate);
                      prev.setDate(prev.getDate() - 1);
                      setActiveDate(prev);
                    }}
                    className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                    title="Previous Day"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const next = new Date(activeDate);
                      next.setDate(next.getDate() + 1);
                      setActiveDate(next);
                    }}
                    className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                    title="Next Day"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* 7-Day Pills */}
              <div className="grid grid-cols-7 gap-1.5 bg-slate-100 dark:bg-slate-800/80 p-1.5 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-2xs">
                {weekDaysToRender.map(day => {
                  const isSelected = day.dateKey === activeDateKey;
                  const isToday = day.dateKey === todayDateKey;
                  const dayStats = getKidCompletionForDay(day.dateKey);

                  return (
                    <button
                      key={day.dateKey}
                      type="button"
                      onClick={() => setActiveDate(new Date(day.year, day.month, day.day, 12, 0, 0))}
                      className={`py-2 rounded-xl flex flex-col items-center justify-center transition cursor-pointer relative ${
                        isSelected
                          ? "bg-indigo-600 dark:bg-indigo-500 text-white shadow-sm font-black"
                          : "hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold"
                      }`}
                    >
                      <span className="text-[10px] uppercase tracking-wider">
                        {DAY_SHORT_NAMES[day.dayOfWeekIndex]}
                      </span>
                      <span className="text-xs font-black mt-0.5">{day.day}</span>
                      {isToday ? (
                        <span
                          className={`w-1.5 h-1.5 rounded-full mt-0.5 ${
                            isSelected ? "bg-white" : "bg-emerald-500"
                          }`}
                        />
                      ) : dayStats.allDone ? (
                        <span
                          className={`text-[9px] leading-none mt-0.5 ${
                            isSelected ? "text-white" : "text-emerald-500 font-black"
                          }`}
                        >
                          ✓
                        </span>
                      ) : (
                        <span className="w-1.5 h-1.5 mt-0.5" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Today's Daily Chores Section */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between px-1">
                <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                  <span>Daily Routines</span>
                  <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                    {completedTodayCount} / {dailyChoresForKid.length}
                  </span>
                </h2>
                <div className="flex items-center gap-2">
                  {isSpeechSupported() && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (isSpeakingAudio) {
                          stopSpeaking();
                        } else {
                          speakKidDailySummary(
                            currentKid.name,
                            formattedDayName,
                            dailyChoresForKid.map(c => ({
                              task: c.chore.task,
                              done: c.done,
                              notes: c.chore.notes
                            }))
                          );
                        }
                      }}
                      className={`text-xs font-bold px-2.5 py-1 rounded-full flex items-center gap-1.5 transition-all shadow-2xs cursor-pointer ${
                        isSpeakingAudio
                          ? "bg-rose-100 text-rose-700 border border-rose-300 animate-pulse"
                          : "bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900 border border-indigo-200 dark:border-indigo-800"
                      }`}
                      title={isSpeakingAudio ? "Stop reading" : "Read today's chores aloud"}
                    >
                      {isSpeakingAudio ? (
                        <>
                          <VolumeX className="w-3.5 h-3.5 text-rose-600" />
                          <span>Stop</span>
                        </>
                      ) : (
                        <>
                          <Volume2 className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                          <span>Read Aloud</span>
                        </>
                      )}
                    </button>
                  )}
                  {completedTodayCount === dailyChoresForKid.length && dailyChoresForKid.length > 0 && (
                    <span className="text-[11px] font-extrabold text-emerald-700 dark:text-emerald-400 flex items-center gap-1">
                      <span>🌟 All Done!</span>
                    </span>
                  )}
                </div>
              </div>

              {dailyChoresForKid.length === 0 ? (
                <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-8 text-center space-y-2 shadow-2xs">
                  <Sparkles className="w-8 h-8 text-indigo-400 mx-auto" />
                  <div className="font-extrabold text-slate-800 dark:text-slate-200 text-sm">No Chores Scheduled Today!</div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Take a breather, play outside, or get ahead on your weekly tasks below!
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {dailyChoresForKid.map(({ chore, choreIndex, done, isAssignedToMe, canonicalKey }) => {
                    const titleLines = String(chore.task || "Chore").split(/\r?\n/).map(s => s.trim()).filter(Boolean);
                    const mainTitle = titleLines[0] || chore.task;
                    const subTitle = titleLines.slice(1).join(" ") || chore.notes;
                    const photoProof = getPhotoProofForChore(activeDateKey, choreIndex, currentKid.name);
                    const isPhotoRequested = hasPendingPhotoRequest(activeDateKey, choreIndex, currentKid.name);

                    return (
                      <div
                        key={`kid-chore-${canonicalKey || choreIndex}`}
                        onClick={() => handleToggleDailyChore(choreIndex, done, chore.task)}
                        className={`p-4 rounded-2xl border transition-all cursor-pointer select-none flex items-center justify-between gap-3 shadow-2xs ${
                          done
                            ? "bg-emerald-50/80 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-800/80 ring-1 ring-emerald-300/60 dark:ring-emerald-800/50"
                            : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-indigo-300 dark:hover:border-indigo-700 hover:shadow-xs active:scale-[0.99]"
                        }`}
                      >
                        <div className="flex items-start gap-3 min-w-0 flex-1">
                          <div className="pt-0.5">
                            {done ? (
                              <CheckCircle2 className="w-6 h-6 text-emerald-600 dark:text-emerald-400 fill-emerald-100 dark:fill-emerald-950 shrink-0" />
                            ) : (
                              <Circle className="w-6 h-6 text-slate-300 dark:text-slate-600 hover:text-indigo-400 shrink-0" />
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span
                                className={`font-bold text-sm leading-snug ${
                                  done ? "line-through text-slate-400 dark:text-slate-500 font-medium" : "text-slate-900 dark:text-white"
                                }`}
                              >
                                {mainTitle}
                              </span>
                              {chore.category && (
                                <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                                  {chore.category}
                                </span>
                              )}
                              {(() => {
                                const nudgeRule = getChoreNudgeRule(chore.task);
                                if (!nudgeRule?.enabled) return null;
                                return (
                                  <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                                    <Clock className="w-3 h-3 text-amber-500 shrink-0" />
                                    <span>Target: By {formatTime24To12(nudgeRule.time)}</span>
                                    {nudgeRule.targetWindow && <span className="opacity-80 hidden xs:inline">({nudgeRule.targetWindow})</span>}
                                  </span>
                                );
                              })()}
                            </div>
                            {subTitle && (
                              <p className={`text-xs mt-1 leading-snug line-clamp-2 ${
                                done ? "line-through text-slate-400 dark:text-slate-600" : "text-slate-500 dark:text-slate-400"
                              }`}>
                                {subTitle}
                              </p>
                            )}
                            {isPhotoRequested && !photoProof && (
                              <div
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setPhotoUploadTarget({
                                    choreIndex,
                                    taskTitle: chore.task,
                                    existingProof: null
                                  });
                                }}
                                className="mt-2 px-2.5 py-1.5 rounded-xl bg-amber-500/15 border border-amber-400 dark:border-amber-600/70 flex items-center justify-between gap-2 text-amber-900 dark:text-amber-200 animate-pulse hover:bg-amber-500/25 transition cursor-pointer"
                              >
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <Camera className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                                  <span className="text-xs font-bold truncate">📸 Parents asked for a PIC! Tap to take pic</span>
                                </div>
                                <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-lg bg-amber-500 text-white shrink-0 shadow-2xs">Pic 📷</span>
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="shrink-0 flex items-center gap-1.5">
                          {/* Photo Proof Button / Status Badge */}
                          {photoProof ? (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setViewingProof(photoProof);
                              }}
                              className={`flex items-center gap-1 px-2 py-1 rounded-xl border text-[11px] font-bold shadow-2xs transition cursor-pointer ${
                                photoProof.verified
                                  ? "bg-emerald-50 dark:bg-emerald-950/60 border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300"
                                  : photoProof.redoRequested
                                  ? "bg-rose-50 dark:bg-rose-950/60 border-rose-300 dark:border-rose-700 text-rose-700 dark:text-rose-300"
                                  : "bg-indigo-50 dark:bg-indigo-950/60 border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900"
                              }`}
                              title="Click to view photo proof sent to parents"
                            >
                              <Camera className="w-3.5 h-3.5" />
                              <span>{photoProof.verified ? "Photo ⭐" : photoProof.redoRequested ? "Redo 🔄" : "Photo 📸"}</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setPhotoUploadTarget({
                                  choreIndex,
                                  taskTitle: chore.task,
                                  existingProof: null
                                });
                              }}
                              className="p-1.5 rounded-xl text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700/60 transition cursor-pointer"
                              title="Attach photo proof of completed chore"
                            >
                              <Camera className="w-4 h-4" />
                            </button>
                          )}

                          {isSpeechSupported() && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                speakSingleChore(chore.task, chore.notes, done);
                              }}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                              title="Listen to this chore"
                            >
                              <Volume2 className="w-4 h-4" />
                            </button>
                          )}
                          <span
                            className={`text-xs font-bold px-3 py-1.5 rounded-xl border transition ${
                              done
                                ? "bg-emerald-600 text-white border-emerald-600 shadow-2xs"
                                : "bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800 hover:bg-indigo-100 dark:hover:bg-indigo-900"
                            }`}
                          >
                            {done ? "Done ✓" : "Mark Done"}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Parent Chore Bounties & Extra Credit Section */}
            {parentBountyChores.length > 0 && (
              <div className="space-y-2.5 pt-2">
                <div className="flex items-center justify-between px-1">
                  <div className="flex items-center gap-2">
                    <span className="w-6 h-6 rounded-lg bg-amber-500/20 text-amber-600 dark:text-amber-400 flex items-center justify-center text-xs font-black shadow-2xs">
                      ⭐
                    </span>
                    <div>
                      <h2 className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                        <span>Parent Bounties & Extra Credit</span>
                        <span className="text-[10px] font-extrabold px-2 py-0.2 rounded-full bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800">
                          +1 Goal Credit
                        </span>
                      </h2>
                    </div>
                  </div>
                </div>

                <div className="bg-gradient-to-r from-amber-500/10 via-orange-500/10 to-indigo-500/10 border border-amber-300/80 dark:border-amber-800/80 rounded-2xl p-3.5 space-y-2.5">
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-snug">
                    {currentKid.type === "casual"
                      ? `Hey ${currentKid.name}! As a visiting family member, you can jump in and do parents' chores anytime to earn credits toward rewards!`
                      : `Step up and take over a parent's chore to give them a break and score an extra completion towards your monthly goal!`}
                  </p>

                  <div className="space-y-2">
                    {parentBountyChores.map((bounty) => {
                      const titleLines = String(bounty.chore.task || "Chore").split(/\r?\n/).map(s => s.trim()).filter(Boolean);
                      const mainTitle = titleLines[0] || bounty.chore.task;
                      const subTitle = titleLines.slice(1).join(" ") || bounty.chore.notes;
                      const isClaimedByMe = bounty.claimedByMe && bounty.done;
                      const isClaimedByOther = !!bounty.claimedByOther;
                      const targetParent = bounty.originalAssignee || "Parents";

                      return (
                        <div
                          key={`bounty-${bounty.canonicalKey || bounty.choreIndex}`}
                          onClick={() => {
                            if (!isClaimedByOther) {
                              handleClaimParentBounty(bounty);
                            }
                          }}
                          className={`p-3.5 rounded-2xl border transition-all select-none flex items-center justify-between gap-3 shadow-2xs ${
                            isClaimedByMe
                              ? "bg-emerald-50 dark:bg-emerald-950/40 border-emerald-400 dark:border-emerald-700 ring-1 ring-emerald-400/50 cursor-pointer"
                              : isClaimedByOther
                              ? "bg-slate-100/70 dark:bg-slate-800/50 border-slate-200 dark:border-slate-800 opacity-60 cursor-not-allowed"
                              : "bg-white dark:bg-slate-900 border-amber-200 dark:border-amber-900/60 hover:border-amber-400 dark:hover:border-amber-600 hover:shadow-xs cursor-pointer active:scale-[0.99]"
                          }`}
                        >
                          <div className="flex items-start gap-3 min-w-0 flex-1">
                            <div className="pt-0.5">
                              {isClaimedByMe ? (
                                <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 fill-emerald-100 dark:fill-emerald-950 shrink-0" />
                              ) : (
                                <Sparkles className="w-5 h-5 text-amber-500 shrink-0" />
                              )}
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className={`font-bold text-sm ${isClaimedByMe ? "line-through text-slate-400" : "text-slate-900 dark:text-white"}`}>
                                  {mainTitle}
                                </span>
                                <span className={`text-[10px] font-extrabold px-1.5 py-0.2 rounded-md border ${
                                  bounty.isBonus
                                    ? "bg-purple-100 dark:bg-purple-950/60 text-purple-800 dark:text-purple-300 border-purple-200 dark:border-purple-800"
                                    : "bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800"
                                }`}>
                                  {bounty.isBonus ? "Bonus Chore" : `For ${targetParent}`}
                                </span>
                                {bounty.chore.category && (
                                  <span className="text-[9px] font-bold px-1.5 py-0.2 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                                    {bounty.chore.category}
                                  </span>
                                )}
                              </div>
                              {subTitle && (
                                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-snug line-clamp-1">
                                  {subTitle}
                                </p>
                              )}
                            </div>
                          </div>

                          <div className="shrink-0">
                            {isClaimedByMe ? (
                              <span className="px-2.5 py-1 rounded-xl bg-emerald-100 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-200 text-xs font-black flex items-center gap-1 shadow-2xs">
                                <span>Done ✓</span>
                                <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-bold">(Tap to undo)</span>
                              </span>
                            ) : isClaimedByOther ? (
                              <span className="px-2.5 py-1 rounded-xl bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300 text-xs font-bold">
                                Done by {bounty.claimedByOther} ✓
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleClaimParentBounty(bounty);
                                }}
                                className={`px-3 py-1.5 rounded-xl text-white text-xs font-black shadow-xs hover:shadow-sm transition cursor-pointer flex items-center gap-1 active:scale-95 ${
                                  bounty.isBonus
                                    ? "bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700"
                                    : "bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600"
                                }`}
                              >
                                <Sparkles className="w-3.5 h-3.5 text-white/90" />
                                <span>{bounty.isBonus ? "Do Walk Dogs (+1 ⭐)" : `Do for ${targetParent} (+1 ⭐)`}</span>
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* Weekly Minion Tasks (Personal Laundry & Bedroom Checklist) */}
            <div className="space-y-2.5 pt-2">
              <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-300 px-1 flex items-center gap-1.5">
                <span>My Weekly Checklist</span>
                <span className="text-[10px] text-slate-400 dark:text-slate-500 font-normal">(Do Once a Week)</span>
              </h2>

              <div className="grid grid-cols-1 gap-2.5">
                {weeklyChores.map((wChore, wIdx) => {
                  const isLaundry = (wChore.task || "").toLowerCase().includes("laundry");
                  const isBedroom = (wChore.task || "").toLowerCase().includes("bedroom");
                  const wIndex = wChore.index_ !== undefined ? wChore.index_ : wIdx;
                  const statusMap = getWeeklyKidsStatus(wIndex, wChore.task);
                  const isDone = !!statusMap[currentKid.name];
                  const weeklyProof = getPhotoProofForChore(activeDateKey, wIndex, currentKid.name);
                  const isWeeklyPhotoRequested = hasPendingPhotoRequest(activeDateKey, wIndex, currentKid.name);

                  return (
                    <div
                      key={`weekly-kid-${wIndex}`}
                      onClick={() => handleToggleWeekly(wIndex, wChore.task, isDone)}
                      className={`p-4 rounded-2xl border transition-all cursor-pointer select-none flex items-center justify-between gap-3 shadow-2xs ${
                        isDone
                          ? "bg-purple-50/80 dark:bg-purple-950/30 border-purple-300 dark:border-purple-800/80 ring-1 ring-purple-300/60 dark:ring-purple-800/50"
                          : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-purple-300 dark:hover:border-purple-700 hover:shadow-xs active:scale-[0.99]"
                      }`}
                    >
                      <div className="flex items-start gap-3 min-w-0 flex-1">
                        <div
                          className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                            isDone
                              ? "bg-purple-200 dark:bg-purple-900/60 text-purple-800 dark:text-purple-200"
                              : "bg-purple-100 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300"
                          }`}
                        >
                          {isLaundry ? <Shirt className="w-5 h-5" /> : <BedDouble className="w-5 h-5" />}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-bold text-sm text-slate-900 dark:text-white leading-snug">
                              {wChore.task}
                            </span>
                            {(() => {
                              const nudgeRule = getChoreNudgeRule(wChore.task);
                              if (!nudgeRule?.enabled) return null;
                              return (
                                <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                                  <Clock className="w-3 h-3 text-amber-500 shrink-0" />
                                  <span>Target: By {formatTime24To12(nudgeRule.time)}</span>
                                  {nudgeRule.targetWindow && <span className="opacity-80 hidden xs:inline">({nudgeRule.targetWindow})</span>}
                                </span>
                              );
                            })()}
                          </div>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                            {isLaundry
                              ? "Wash, dry, fold & put away your clothes"
                              : "Pick up floor, dust, vacuum & organize room"}
                          </p>
                          {isWeeklyPhotoRequested && !weeklyProof && (
                            <div
                              onClick={(e) => {
                                e.stopPropagation();
                                setPhotoUploadTarget({
                                  choreIndex: wIndex,
                                  taskTitle: wChore.task,
                                  existingProof: null
                                });
                              }}
                              className="mt-2 px-2.5 py-1.5 rounded-xl bg-amber-500/15 border border-amber-400 dark:border-amber-600/70 flex items-center justify-between gap-2 text-amber-900 dark:text-amber-200 animate-pulse hover:bg-amber-500/25 transition cursor-pointer"
                            >
                              <div className="flex items-center gap-1.5 min-w-0">
                                <Camera className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                                <span className="text-xs font-bold truncate">📸 Parents asked for a PIC! Tap to take pic</span>
                              </div>
                              <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-lg bg-amber-500 text-white shrink-0 shadow-2xs">Pic 📷</span>
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="shrink-0 flex items-center gap-1.5">
                        {weeklyProof ? (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setViewingProof(weeklyProof);
                            }}
                            className={`flex items-center gap-1 px-2 py-1 rounded-xl border text-[11px] font-bold shadow-2xs transition cursor-pointer ${
                              weeklyProof.verified
                                ? "bg-emerald-50 dark:bg-emerald-950/60 border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300"
                                : weeklyProof.redoRequested
                                ? "bg-rose-50 dark:bg-rose-950/60 border-rose-300 dark:border-rose-700 text-rose-700 dark:text-rose-300"
                                : "bg-purple-50 dark:bg-purple-950/60 border-purple-200 dark:border-purple-800 text-purple-700 dark:text-purple-300 hover:bg-purple-100"
                            }`}
                            title="Click to view photo proof sent to parents"
                          >
                            <Camera className="w-3.5 h-3.5" />
                            <span>{weeklyProof.verified ? "Photo ⭐" : weeklyProof.redoRequested ? "Redo 🔄" : "Photo 📸"}</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setPhotoUploadTarget({
                                choreIndex: wIndex,
                                taskTitle: wChore.task,
                                existingProof: null
                              });
                            }}
                            className="p-1.5 rounded-xl text-slate-400 hover:text-purple-600 dark:hover:text-purple-400 hover:bg-purple-50 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700/60 transition cursor-pointer"
                            title="Attach photo proof of completed chore"
                          >
                            <Camera className="w-4 h-4" />
                          </button>
                        )}
                        {isSpeechSupported() && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              speakSingleChore(
                                wChore.task,
                                isLaundry
                                  ? "Wash, dry, fold and put away your clothes"
                                  : "Pick up floor, dust, vacuum and organize room",
                                isDone
                              );
                            }}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-purple-600 dark:hover:text-purple-400 hover:bg-purple-50 dark:hover:bg-purple-950/50 transition cursor-pointer"
                            title="Listen to this task"
                          >
                            <Volume2 className="w-4 h-4" />
                          </button>
                        )}
                        <span
                          className={`text-xs font-bold px-3 py-1.5 rounded-xl border transition ${
                            isDone
                              ? "bg-purple-700 text-white border-purple-700 shadow-2xs"
                              : "bg-white dark:bg-slate-800 text-purple-700 dark:text-purple-300 border-purple-200 dark:border-purple-800 hover:bg-purple-50 dark:hover:bg-purple-900/40"
                          }`}
                        >
                          {isDone ? "Completed ✓" : "Check Off"}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
      </>
    )}
  </main>


      {/* Parent Room Inspection & Weekly Sign-Off Modal */}
      {showInspectionModal && (
        <ParentInspectionModal
          isOpen={showInspectionModal}
          onClose={() => setShowInspectionModal(false)}
          activeSyncWeek={activeSyncWeek || "2026-10-12"}
          activeWeekDays={activeWeekDays}
          familyMembers={familyMembers}
          allKidsList={allKidsList}
          monthSchedule={monthSchedule}
          signOffStatus={signOffStatus}
          onToggleWeeklySignOff={onToggleWeeklySignOff || (() => {})}
          onToggleWeeklyKidChore={onToggleWeeklyKidChore}
          getWeeklyKidsStatus={getWeeklyKidsStatus}
          onToggleKidChore={onToggleKidChore}
          monthlyIncentive={monthlyIncentive}
          monthlyGoalTarget={monthlyGoalTarget}
          topPerformer={topPerformer}
        />
      )}

      {showInstallModal && (
        <InstallPwaModal onClose={() => setShowInstallModal(false)} />
      )}

      {/* Randomized Good Job / Almost 90% Goal / Parent Nudge & Praise GIF Modal */}
      {activeCelebration && (
        <GifCelebrationModal
          isOpen={!!activeCelebration}
          gifUrl={activeCelebration.gifUrl}
          kidName={currentKid.name}
          taskTitle={activeCelebration.taskTitle}
          variant={activeCelebration.variant}
          headline={activeCelebration.headline}
          message={activeCelebration.message}
          fromSender={activeCelebration.fromSender}
          onClose={handleCloseCelebration}
        />
      )}

      {/* Household Real-Time Activity Drawer */}
      <HouseholdActivityDrawer
        isOpen={showActivityDrawer}
        onClose={() => setShowActivityDrawer(false)}
        activities={activities}
        onClearActivities={() => {
          clearActivityLog();
          setActivities([]);
        }}
        familyMembers={familyMembers}
        allKidsList={allKidsList}
      />

      {/* Floating Real-Time Remote Activity Toast */}
      <ActivityToast
        event={activeToastEvent}
        familyMembers={familyMembers}
        onClose={() => setActiveToastEvent(null)}
        onOpenFeed={() => setShowActivityDrawer(true)}
      />
      {/* Kid Reward Accounts & Wishlist Modal */}
      {showKidRewardModal && (
        <KidRewardAccountsModal
          isOpen={showKidRewardModal}
          onClose={() => {
            setShowKidRewardModal(false);
            setRewardProfile(getKidRewardProfile(kidName));
          }}
          kidName={kidName}
          onProfileSaved={(p) => {
            setRewardProfile(p);
          }}
        />
      )}

      {/* Household Unified Settings Modal (Theme, Audio/Alerts, Rewards, Minion QR, Parent Access, Sync) */}
      {showSettingsModal && (
        <HouseholdSettingsModal
          isOpen={showSettingsModal}
          onClose={() => setShowSettingsModal(false)}
          viewMode="minion"
          currentKidName={currentKid.name}
          allKidsList={allKidsList}
          familyMembers={familyMembers}
          activeSyncWeek={activeSyncWeek}
          initialTab={settingsInitialTab}
          onUnlockParentMode={() => {
            setShowSettingsModal(false);
            onExitMinionMode();
          }}
          onOpenInspectionModal={() => {
            setShowSettingsModal(false);
            setShowInspectionModal(true);
          }}
          onUnpairDevice={(kName) => {
            setShowSettingsModal(false);
            unpairKid(kName || currentKid.name);
            if (onUnpairKidDevice) {
              onUnpairKidDevice();
            } else {
              onExitMinionMode();
            }
          }}
          onSwitchToKid={
            viewingAsParent
              ? (kName) => {
                  setShowSettingsModal(false);
                  onKidSwitched?.(kName);
                }
              : undefined
          }
          viewingAsParent={viewingAsParent}
        />
      )}

      {/* Sibling Chore Detail Check-In Modal */}
      {inspectingSibling && (
        <SiblingChoreDetailModal
          isOpen={!!inspectingSibling}
          onClose={() => setInspectingSibling(null)}
          sibling={inspectingSibling}
          currentKidName={currentKid.name}
          dateKey={activeDateKey}
          chores={getMemberChoresForDay(inspectingSibling.name, activeDateKey)}
        />
      )}

      {/* Minion Chore Photo Proof Upload Modal */}
      {photoUploadTarget && (
        <ChorePhotoUploadModal
          isOpen={!!photoUploadTarget}
          onClose={() => setPhotoUploadTarget(null)}
          kidName={currentKid.name}
          taskTitle={photoUploadTarget.taskTitle}
          choreIndex={photoUploadTarget.choreIndex}
          dateKey={activeDateKey}
          existingProof={photoUploadTarget.existingProof}
          onSubmitProof={(proof) => {
            saveChorePhotoProof(proof);
            markPhotoRequestFulfilled(activeDateKey, proof.choreIndex, currentKid.name);
            setPhotoRequestsVersion(v => v + 1);
            onUpdateChore(
              activeDateKey,
              proof.choreIndex,
              {
                done: true,
                who: currentKid.name,
                photoProof: proof
              },
              proof.taskTitle
            );
            logHouseholdActivity({
              kidName: currentKid.name,
              taskTitle: `Photo proof attached for "${proof.taskTitle}"! 📸`,
              action: "completed",
              dateKey: activeDateKey
            });
            broadcastLocalUpdate({
              type: "PHOTO_PROOF_SUBMITTED",
              proof
            });
            setPhotoUploadTarget(null);
          }}
        />
      )}

      {/* Real-time Parent Photo Request Modal for Kid */}
      {incomingPhotoRequest && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-sm w-full shadow-2xl border-2 border-amber-400 dark:border-amber-500 overflow-hidden transform animate-in zoom-in-95 duration-200">
            {/* Header */}
            <div className="p-4 bg-gradient-to-r from-amber-500 via-rose-500 to-amber-500 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-full bg-white/20 flex items-center justify-center">
                  <Camera className="w-5 h-5 text-white animate-bounce" />
                </div>
                <div>
                  <h3 className="font-extrabold text-sm uppercase tracking-wider">Live Photo Requested!</h3>
                  <p className="text-[11px] text-white/90">From {incomingPhotoRequest.requestedBy || "Thom & Meghan"}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  dismissedPhotoRequestsRef.current.add(incomingPhotoRequest.id);
                  setIncomingPhotoRequest(null);
                }}
                className="w-7 h-7 rounded-full bg-black/15 hover:bg-black/30 text-white flex items-center justify-center transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Content */}
            <div className="p-5 text-center space-y-3">
              <div className="w-16 h-16 rounded-2xl bg-amber-100 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-700/60 text-amber-600 dark:text-amber-400 mx-auto flex items-center justify-center shadow-inner">
                <Camera className="w-9 h-9" />
              </div>

              <div>
                <h4 className="text-base font-extrabold text-slate-900 dark:text-white">
                  Parents asked for a PIC! 📸
                </h4>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                  Please take a quick pic of your completed chore:
                </p>
                <div className="mt-2.5 p-3 rounded-2xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 font-bold text-sm text-indigo-700 dark:text-indigo-300">
                  {incomingPhotoRequest.taskTitle}
                </div>
              </div>

              <div className="pt-2 space-y-2">
                <button
                  type="button"
                  onClick={() => {
                    const req = incomingPhotoRequest;
                    setIncomingPhotoRequest(null);
                    setPhotoUploadTarget({
                      choreIndex: req.choreIndex,
                      taskTitle: req.taskTitle,
                      existingProof: null
                    });
                  }}
                  className="w-full py-3 px-4 rounded-2xl bg-gradient-to-r from-amber-500 to-rose-500 hover:from-amber-600 hover:to-rose-600 text-white font-extrabold text-sm shadow-lg shadow-amber-500/30 flex items-center justify-center gap-2 transform active:scale-[0.98] transition cursor-pointer animate-pulse"
                >
                  <Camera className="w-5 h-5" />
                  <span>Take Live Pic Now 📸</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    dismissedPhotoRequestsRef.current.add(incomingPhotoRequest.id);
                    setIncomingPhotoRequest(null);
                  }}
                  className="w-full py-2 text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 transition cursor-pointer"
                >
                  I'll take a pic in a minute
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Viewing Photo Proof Modal (for Kid) */}
      {viewingProof && (
        <ParentPhotoReviewModal
          isOpen={!!viewingProof}
          onClose={() => setViewingProof(null)}
          proof={viewingProof}
          parentName="Parents"
          onProofUpdated={(updated) => {
            saveChorePhotoProof(updated);
            setViewingProof(updated);
          }}
        />
      )}

      {/* User Profile Modal */}
      {showProfileModal && (
        <UserProfileModal
          isOpen={showProfileModal}
          onClose={() => setShowProfileModal(false)}
          profile={kidProfile}
          isParentEditor={false}
          onSaveProfile={(updated: UserProfile) => {
            saveUserProfile(updated);
            setProfileVersion(v => v + 1);
          }}
        />
      )}

      {/* Age-Tiered Kid First-Run Welcome & Profile Customization Modal (12+ vs 11 & Under) */}
      <KidWelcomeOnboardingModal
        isOpen={showKidWelcomeModal}
        kidName={currentKid.name}
        onClose={() => setShowKidWelcomeModal(false)}
        onComplete={(updatedProfile, updatedRewards) => {
          setProfileVersion(v => v + 1);
          setRewardProfile(updatedRewards);
        }}
      />

      {/* Household Real-Time Family Chat Drawer */}
      <FamilyChatDrawer
        isOpen={showChatDrawer}
        onClose={() => setShowChatDrawer(false)}
        currentUser={{
          name: currentKid.name,
          role: currentKid.role || "Kid",
          color: currentKid.color || "#6366F1"
        }}
        familyMembers={familyMembers}
      />
      {/* Mobile "Press back again to exit" Toast */}
      <BackToExitToast visible={showExitToast} message={exitToastMsg} />
    </div>
  );
};

