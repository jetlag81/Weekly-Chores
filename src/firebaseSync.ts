// Realtime Firebase & Multi-User Household Synchronization Module

import { initializeApp, getApps, deleteApp, type FirebaseApp } from "firebase/app";
import {
  getFirestore,
  doc,
  setDoc,
  getDoc,
  collection,
  onSnapshot,
  updateDoc,
  deleteDoc,
  type Firestore,
  type Unsubscribe
} from "firebase/firestore";

export type UserRole = "admin" | "kid";

export interface FirebaseConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket?: string;
  messagingSenderId?: string;
  appId?: string;
}

export interface DeviceSession {
  role: UserRole;
  householdId: string;
  kidName?: string;
  kidMemberId?: string;
  parentName?: string;
  isCoParent?: boolean;
  deviceId: string;
  parentPin?: string;
  viewingAsParent?: string;
}

export interface HouseholdInvite {
  code: string;
  householdId: string;
  kidName: string;
  role?: "Parent" | "Kid";
  createdAt: number;
  expiresAt: number;
  claimed: boolean;
  claimedByDeviceId?: string;
}

const STORAGE_KEY_FIREBASE_CONFIG = "household_hub_firebase_config";
const STORAGE_KEY_DEVICE_SESSION = "household_hub_device_session";
const STORAGE_KEY_LOCAL_INVITES = "household_hub_local_invites";

// BroadcastChannel for instant zero-latency multi-window & multi-tab sync
let broadcastChannel: BroadcastChannel | null = null;
try {
  if (typeof window !== "undefined" && "BroadcastChannel" in window) {
    broadcastChannel = new BroadcastChannel("household-hub-realtime");
  }
} catch {
  broadcastChannel = null;
}

let firebaseApp: FirebaseApp | null = null;
let firestoreDb: Firestore | null = null;

const STORAGE_KEY_CELEBRATION_SOUND = "weekly_chores_celebration_sound_v1";

export function isCelebrationSoundEnabled(): boolean {
  if (typeof window === "undefined") return true;
  try {
    const val = localStorage.getItem(STORAGE_KEY_CELEBRATION_SOUND);
    return val !== "false";
  } catch {
    return true;
  }
}

export function setCelebrationSoundEnabled(enabled: boolean): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(STORAGE_KEY_CELEBRATION_SOUND, String(enabled));
  } catch {}
}

// Audio Chime using Web Audio API for rewarding kid chore completion
export function playChoreCompletionSound() {
  if (!isCelebrationSoundEnabled()) return;
  try {
    const AudioContextClass = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextClass) return;
    const ctx = new AudioContextClass();
    
    // Play a happy 2-tone melodic chime (C5 -> G5)
    const now = ctx.currentTime;
    
    const osc1 = ctx.createOscillator();
    const gain1 = ctx.createGain();
    osc1.type = "sine";
    osc1.frequency.setValueAtTime(523.25, now); // C5
    gain1.gain.setValueAtTime(0.15, now);
    gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
    osc1.connect(gain1);
    gain1.connect(ctx.destination);
    osc1.start(now);
    osc1.stop(now + 0.35);

    const osc2 = ctx.createOscillator();
    const gain2 = ctx.createGain();
    osc2.type = "sine";
    osc2.frequency.setValueAtTime(783.99, now + 0.12); // G5
    gain2.gain.setValueAtTime(0.2, now + 0.12);
    gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.6);
    osc2.connect(gain2);
    gain2.connect(ctx.destination);
    osc2.start(now + 0.12);
    osc2.stop(now + 0.6);
  } catch (err) {
    console.warn("Audio chime not supported or muted:", err);
  }
}

// Generate an unambiguous random 6-character kid invite code (e.g. HERD-84)
export function generateKidInviteCode(prefix = "HERD"): string {
  const chars = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"; // exclude easily confused chars (0, O, 1, I)
  let code = "";
  for (let i = 0; i < 4; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return `${prefix}-${code}`;
}

export function getStoredDeviceSession(): DeviceSession {
  if (typeof window === "undefined") {
    return { role: "admin", householdId: "household_family_hub", deviceId: "node_device" };
  }
  // Check sessionStorage first to isolate tab/window roles during testing
  const sessionRaw = sessionStorage.getItem(STORAGE_KEY_DEVICE_SESSION);
  if (sessionRaw) {
    try {
      return JSON.parse(sessionRaw);
    } catch {
      // fallback
    }
  }
  const raw = localStorage.getItem(STORAGE_KEY_DEVICE_SESSION);
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      sessionStorage.setItem(STORAGE_KEY_DEVICE_SESSION, JSON.stringify(parsed));
      return parsed;
    } catch {
      // fallback
    }
  }
  const newDeviceId = "dev_" + Math.random().toString(36).substring(2, 9);
  // IMPORTANT: Do NOT persist a default "admin" session to localStorage on a fresh install!
  // Otherwise a kid's phone that closes/backgrounds during First-Launch Welcome would get
  // silently locked to Thom's Admin Hub on the next launch.
  return {
    role: "admin",
    householdId: "household_family_hub",
    deviceId: newDeviceId,
    parentPin: "1234"
  };
}

export function saveDeviceSession(session: DeviceSession) {
  if (typeof window === "undefined") return;
  // Save to both sessionStorage (tab-specific) and localStorage (device persistence)
  sessionStorage.setItem(STORAGE_KEY_DEVICE_SESSION, JSON.stringify(session));
  localStorage.setItem(STORAGE_KEY_DEVICE_SESSION, JSON.stringify(session));
  // Note: We intentionally do NOT broadcast SESSION_CHANGED to other windows,
  // allowing side-by-side Parent Hub & Kid Minion testing without window conflicts!
}

// Default production Firebase configuration for family-chores-hub
export const DEFAULT_FIREBASE_CONFIG: FirebaseConfig = {
  apiKey: "AIzaSyCSGATVhnWFxD0f6xjJeiB41HpLOgJvhe0",
  authDomain: "family-chores-hub.firebaseapp.com",
  projectId: "family-chores-hub",
  storageBucket: "family-chores-hub.firebasestorage.app",
  messagingSenderId: "992354326987",
  appId: "1:992354326987:web:f59e50b9bba3989db33e4e"
};

export function getStoredFirebaseConfig(): FirebaseConfig | null {
  if (typeof window === "undefined") return DEFAULT_FIREBASE_CONFIG;
  const raw = localStorage.getItem(STORAGE_KEY_FIREBASE_CONFIG);
  if (raw === "disabled") return null;
  if (!raw) return DEFAULT_FIREBASE_CONFIG;
  try {
    const parsed = JSON.parse(raw);
    return parsed && parsed.apiKey && parsed.projectId ? parsed : DEFAULT_FIREBASE_CONFIG;
  } catch {
    return DEFAULT_FIREBASE_CONFIG;
  }
}

export function saveFirebaseConfig(config: FirebaseConfig | null) {
  if (typeof window === "undefined") return;
  if (!config) {
    localStorage.setItem(STORAGE_KEY_FIREBASE_CONFIG, "disabled");
    firebaseApp = null;
    firestoreDb = null;
  } else {
    localStorage.setItem(STORAGE_KEY_FIREBASE_CONFIG, JSON.stringify(config));
    initFirebase(config);
  }
}

export function initFirebase(config?: FirebaseConfig | null): { app: FirebaseApp | null; db: Firestore | null } {
  const activeConfig = config || getStoredFirebaseConfig();
  if (!activeConfig || !activeConfig.apiKey || !activeConfig.projectId) {
    return { app: null, db: null };
  }

  try {
    if (!firebaseApp) {
      const existing = getApps();
      if (existing.length > 0) {
        firebaseApp = existing[0];
      } else {
        firebaseApp = initializeApp(activeConfig);
      }
      firestoreDb = getFirestore(firebaseApp);
    }
    return { app: firebaseApp, db: firestoreDb };
  } catch (err) {
    console.error("Firebase initialization failed:", err);
    return { app: null, db: null };
  }
}

// Parses string snippet from Firebase Console (JSON or JS object)
export function parseFirebaseConfigSnippet(text: string): FirebaseConfig | null {
  if (!text || !text.trim()) return null;
  const cleaned = text.trim();

  // Try direct JSON parse
  try {
    const parsed = JSON.parse(cleaned);
    if (parsed.apiKey && parsed.projectId) return parsed;
  } catch {}

  // Parse JavaScript object format e.g. apiKey: "AIza...", projectId: "my-app"
  const extract = (key: string): string => {
    const re = new RegExp(`['"]?${key}['"]?\\s*:\\s*['"\`]([^'"\`]+)['"\`]`, "i");
    const m = cleaned.match(re);
    return m ? m[1].trim() : "";
  };

  const apiKey = extract("apiKey");
  const projectId = extract("projectId");
  const authDomain = extract("authDomain") || (projectId ? `${projectId}.firebaseapp.com` : "");
  const storageBucket = extract("storageBucket");
  const messagingSenderId = extract("messagingSenderId");
  const appId = extract("appId");

  if (apiKey && projectId) {
    return {
      apiKey,
      projectId,
      authDomain,
      storageBucket,
      messagingSenderId,
      appId
    };
  }

  return null;
}

// Test Firebase connection by writing and deleting a test ping doc
export async function testFirebaseConnection(config: FirebaseConfig): Promise<{ success: boolean; error?: string }> {
  try {
    let testApp: FirebaseApp;
    const testAppName = "health_check_" + Date.now();
    testApp = initializeApp(config, testAppName);
    const db = getFirestore(testApp);

    const testDocRef = doc(db, "_health_check_", "ping");
    await setDoc(testDocRef, { timestamp: Date.now(), client: "household_hub_web" });
    await deleteDoc(testDocRef);

    await deleteApp(testApp);
    return { success: true };
  } catch (err: any) {
    console.error("Firebase connection test error:", err);
    return {
      success: false,
      error: err?.message || String(err) || "Failed to connect to Firebase. Check API key and project ID."
    };
  }
}

// Sync chore update to Firestore (called on each toggle)
export async function syncChoreToFirestore(
  householdId: string,
  dateKey: string,
  choreIndex: number | string,
  patch: Record<string, unknown>
): Promise<void> {
  const { db } = initFirebase();
  if (!db) return;

  try {
    const scheduleRef = doc(db, "households", householdId, "schedule", dateKey);
    await setDoc(
      scheduleRef,
      {
        [choreIndex]: patch,
        lastUpdated: Date.now()
      },
      { merge: true }
    );
  } catch (err) {
    console.warn("Firestore chore sync write failed (will use local):", err);
  }
}

// Sync an entire day or multi-day schedule map to Firestore (used by Auto-Assign)
export async function syncScheduleBatchToFirestore(
  householdId: string,
  daysPatch: Record<string, Record<string, unknown>>
): Promise<void> {
  const { db } = initFirebase();
  if (!db) return;

  const dateKeys = Object.keys(daysPatch || {});
  if (dateKeys.length === 0) return;

  const now = Date.now();
  try {
    await Promise.all(
      dateKeys.map(async dateKey => {
        const dayEntries = daysPatch[dateKey];
        if (!dayEntries || Object.keys(dayEntries).length === 0) return;
        const scheduleRef = doc(db, "households", householdId, "schedule", dateKey);
        await setDoc(
          scheduleRef,
          {
            ...dayEntries,
            lastUpdated: now
          },
          { merge: true }
        );
      })
    );
  } catch (err) {
    console.warn("Firestore batch schedule sync failed (will use local):", err);
  }
}

// Subscribe to real-time Firestore schedule changes for cloud multi-device sync
export function subscribeToFirestoreSchedule(
  householdId: string,
  onRemoteScheduleUpdate: (dateKey: string, chores: Record<string, any>) => void
): Unsubscribe | null {
  const { db } = initFirebase();
  if (!db) return null;

  try {
    const scheduleCol = collection(db, "households", householdId, "schedule");
    return onSnapshot(
      scheduleCol,
      snapshot => {
        snapshot.docChanges().forEach(change => {
          if (change.type === "added" || change.type === "modified") {
            const dateKey = change.doc.id;
            const data = change.doc.data() || {};
            onRemoteScheduleUpdate(dateKey, data);
          }
        });
      },
      err => {
        console.warn("Firestore schedule subscription error:", err);
      }
    );
  } catch (err) {
    console.warn("Could not attach Firestore schedule listener:", err);
    return null;
  }
}

// Sync Kid Reward & Digital Payout profile to Firestore
export async function syncKidRewardProfileToFirestore(
  householdId: string,
  profile: Record<string, any>
): Promise<void> {
  const { db } = initFirebase();
  if (!db || !profile || !profile.kidName) return;

  try {
    const cleanKid = String(profile.kidName).trim().toLowerCase();
    const rewardRef = doc(db, "households", householdId, "rewards", cleanKid);
    const sanitized: Record<string, any> = {};
    Object.keys(profile).forEach(k => {
      if (profile[k] !== undefined) sanitized[k] = profile[k];
    });
    sanitized.lastUpdated = profile.lastUpdated || Date.now();
    const timeoutPromise = new Promise((_, reject) => setTimeout(() => reject(new Error("Timeout")), 10000));
    await Promise.race([
      setDoc(rewardRef, sanitized, { merge: true }),
      timeoutPromise
    ]);
  } catch (err) {
    console.warn("Firestore reward profile sync write skipped or timed out:", err);
  }
}

// Subscribe to real-time Firestore reward profile updates
export function subscribeToFirestoreRewardProfiles(
  householdId: string,
  onRemoteRewardUpdate: (profile: Record<string, any>) => void
): Unsubscribe | null {
  const { db } = initFirebase();
  if (!db) return null;

  try {
    const rewardsCol = collection(db, "households", householdId, "rewards");
    return onSnapshot(
      rewardsCol,
      snapshot => {
        snapshot.docChanges().forEach(change => {
          if (change.type === "added" || change.type === "modified") {
            const data = change.doc.data() || {};
            if (data && data.kidName) {
              onRemoteRewardUpdate(data);
            }
          }
        });
      },
      err => {
        console.warn("Firestore rewards subscription error:", err);
      }
    );
  } catch (err) {
    console.warn("Could not attach Firestore rewards listener:", err);
    return null;
  }
}

// Sync a household member's UserProfile (birthday, nickname, email, tierOverride, avatar) to Firestore
export async function syncUserProfileToFirestore(
  householdId: string,
  profile: Record<string, any>
): Promise<void> {
  const { db } = initFirebase();
  if (!db || !profile || !profile.id) return;

  try {
    const cleanId = String(profile.id).trim().toLowerCase();
    const profileRef = doc(db, "households", householdId, "profiles", cleanId);
    // Strip undefined values so Firestore setDoc never throws
    const sanitized: Record<string, any> = {};
    Object.keys(profile).forEach(k => {
      if (profile[k] !== undefined) sanitized[k] = profile[k];
    });
    sanitized.updatedAt = profile.updatedAt || Date.now();
    const timeoutPromise = new Promise((_, reject) => setTimeout(() => reject(new Error("Timeout")), 10000));
    await Promise.race([
      setDoc(profileRef, sanitized, { merge: true }),
      timeoutPromise
    ]);
  } catch (err) {
    console.warn("Firestore user profile sync write skipped or timed out:", err);
  }
}

// Sync a chore reminder alert rule (time, recurrence, one-time date, days, message) to Firestore
export async function syncChoreReminderRuleToFirestore(
  householdId: string,
  choreKey: string,
  rule: Record<string, any>
): Promise<void> {
  const { db } = initFirebase();
  if (!db || !choreKey) return;

  try {
    const cleanKey = String(choreKey).trim().toLowerCase().replace(/[^a-z0-9_-]/g, "_");
    const reminderRef = doc(db, "households", householdId, "reminders", cleanKey);
    const sanitized: Record<string, any> = { choreKey: cleanKey };
    Object.keys(rule || {}).forEach(k => {
      if (rule[k] !== undefined) sanitized[k] = rule[k];
    });
    sanitized.updatedAt = rule?.updatedAt || Date.now();
    const timeoutPromise = new Promise((_, reject) => setTimeout(() => reject(new Error("Timeout")), 10000));
    await Promise.race([
      setDoc(reminderRef, sanitized, { merge: true }),
      timeoutPromise
    ]);
  } catch (err) {
    console.warn("Firestore chore reminder sync write skipped or timed out:", err);
  }
}

// Subscribe to real-time Firestore chore reminder alert rules across all family devices
export function subscribeToFirestoreReminderRules(
  householdId: string,
  onRemoteReminderUpdate: (choreKey: string, rule: Record<string, any>) => void
): Unsubscribe | null {
  const { db } = initFirebase();
  if (!db) return null;

  try {
    const remindersCol = collection(db, "households", householdId, "reminders");
    return onSnapshot(
      remindersCol,
      snapshot => {
        snapshot.docChanges().forEach(change => {
          if (change.type === "added" || change.type === "modified") {
            const data = change.doc.data() || {};
            const key = data.choreKey || change.doc.id;
            if (key) {
              onRemoteReminderUpdate(key, data);
            }
          }
        });
      },
      err => {
        console.warn("Firestore reminders subscription error:", err);
      }
    );
  } catch (err) {
    console.warn("Could not attach Firestore reminders listener:", err);
    return null;
  }
}

// Subscribe to real-time Firestore user profile updates across all family devices
export function subscribeToFirestoreUserProfiles(
  householdId: string,
  onRemoteProfileUpdate: (profile: Record<string, any>) => void
): Unsubscribe | null {
  const { db } = initFirebase();
  if (!db) return null;

  try {
    const profilesCol = collection(db, "households", householdId, "profiles");
    return onSnapshot(
      profilesCol,
      snapshot => {
        snapshot.docChanges().forEach(change => {
          if (change.type === "added" || change.type === "modified") {
            const data = change.doc.data() || {};
            if (data && (data.id || change.doc.id)) {
              onRemoteProfileUpdate({ ...data, id: data.id || change.doc.id });
            }
          }
        });
      },
      err => {
        console.warn("Firestore profiles subscription error:", err);
      }
    );
  } catch (err) {
    console.warn("Could not attach Firestore profiles listener:", err);
    return null;
  }
}

// Sync Clean Slate / Master Household Sheet (roster, pets, master chores) to Firestore
export async function syncHouseholdSheetToFirestore(
  householdId: string,
  sheetData: any[]
): Promise<void> {
  const { db } = initFirebase();
  if (!db || !Array.isArray(sheetData) || sheetData.length === 0) return;

  try {
    const sheetRef = doc(db, "households", householdId, "meta", "sheetData");
    const timeoutPromise = new Promise((_, reject) => setTimeout(() => reject(new Error("Timeout")), 3000));
    await Promise.race([
      setDoc(sheetRef, { payloadJson: JSON.stringify(sheetData), updatedAt: Date.now() }, { merge: true }),
      timeoutPromise
    ]);
  } catch (err) {
    console.warn("Firestore household sheet sync skipped or timed out:", err);
  }
}

// Subscribe to real-time Master Household Sheet updates for newly paired devices
export function subscribeToFirestoreHouseholdSheet(
  householdId: string,
  onRemoteSheetUpdate: (sheetData: any[], updatedAt: number) => void
): Unsubscribe | null {
  const { db } = initFirebase();
  if (!db) return null;

  try {
    const sheetRef = doc(db, "households", householdId, "meta", "sheetData");
    return onSnapshot(
      sheetRef,
      snap => {
        if (!snap.exists()) return;
        const data = snap.data();
        if (data?.payloadJson) {
          try {
            const parsed = JSON.parse(data.payloadJson);
            if (Array.isArray(parsed) && parsed.length > 0) {
              onRemoteSheetUpdate(parsed, Number(data.updatedAt || 0));
            }
          } catch {
            // ignore malformed JSON
          }
        }
      },
      err => {
        console.warn("Firestore household sheet subscription error:", err);
      }
    );
  } catch (err) {
    console.warn("Could not attach Firestore household sheet listener:", err);
    return null;
  }
}

// Manage Invites (Stored in Firestore when connected, fallback to localStorage)
export async function createKidInvite(kidName: string, householdId: string): Promise<HouseholdInvite> {
  const code = generateKidInviteCode();
  const invite: HouseholdInvite = {
    code,
    householdId,
    kidName,
    createdAt: Date.now(),
    expiresAt: Date.now() + 7 * 24 * 60 * 60 * 1000, // 7 days validity
    claimed: false
  };

  // 1. ALWAYS persist to localStorage FIRST for instant local pairing (0ms)
  try {
    const raw = localStorage.getItem(STORAGE_KEY_LOCAL_INVITES);
    const invites: HouseholdInvite[] = raw ? JSON.parse(raw) : [];
    invites.push(invite);
    localStorage.setItem(STORAGE_KEY_LOCAL_INVITES, JSON.stringify(invites));
    broadcastLocalUpdate({ type: "INVITE_CREATED", invite });
  } catch (err) {
    console.error("Local invite save error:", err);
  }

  // Sync to local server bridge (allows Chrome & Edge to talk without Firebase!)
  if (typeof window !== "undefined") {
    fetch("/__sync-invites", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "CREATE", invite })
    }).catch(() => {});
  }

  // 2. Background non-blocking sync to Firebase Firestore (with 2.5s timeout)
  const { db } = initFirebase();
  if (db) {
    const ref = doc(db, "households", householdId, "invites", code);
    const timeoutPromise = new Promise((_, reject) => setTimeout(() => reject(new Error("Timeout")), 2500));
    Promise.race([setDoc(ref, invite), timeoutPromise]).catch(e => {
      console.warn("Firestore invite background sync skipped or timed out:", e);
    });
  }

  return invite;
}

/**
 * Persists a specific invite code (for either a Kid or a Co-Parent) to localStorage + Firestore
 * so 6-character codes generated in Clean Slate Step 6 or Re-Send Invite work across Android & iOS.
 */
export async function saveInviteCodeToFirestore(params: {
  code: string;
  memberName: string;
  role: "Parent" | "Kid";
  householdId?: string;
}): Promise<HouseholdInvite> {
  const cleanCode = params.code.trim().toUpperCase();
  const hId = params.householdId || getStoredDeviceSession().householdId || "household_family_hub";
  const invite: HouseholdInvite = {
    code: cleanCode,
    householdId: hId,
    kidName: params.memberName.trim(),
    role: params.role,
    createdAt: Date.now(),
    expiresAt: Date.now() + 14 * 24 * 60 * 60 * 1000,
    claimed: false
  };

  try {
    const raw = localStorage.getItem(STORAGE_KEY_LOCAL_INVITES);
    const invites: HouseholdInvite[] = raw ? JSON.parse(raw) : [];
    const filtered = invites.filter(i => i.code.toUpperCase() !== cleanCode);
    filtered.push(invite);
    localStorage.setItem(STORAGE_KEY_LOCAL_INVITES, JSON.stringify(filtered));
  } catch {}

  const { db } = initFirebase();
  if (db) {
    try {
      const ref = doc(db, "households", hId, "invites", cleanCode);
      const timeoutPromise = new Promise((_, reject) => setTimeout(() => reject(new Error("Timeout")), 3000));
      await Promise.race([setDoc(ref, invite), timeoutPromise]);
    } catch (e) {
      console.warn("Firestore invite code sync warning:", e);
    }
  }
  return invite;
}

export async function redeemKidInvite(
  code: string,
  deviceId: string
): Promise<{ success: boolean; invite?: HouseholdInvite; error?: string }> {
  const cleanCode = code.trim().toUpperCase();

  // 1. Check local invites FIRST (instant, zero network latency)
  try {
    const raw = localStorage.getItem(STORAGE_KEY_LOCAL_INVITES);
    const invites: HouseholdInvite[] = raw ? JSON.parse(raw) : [];
    const found = invites.find(i => i.code.toUpperCase() === cleanCode);
    if (found) {
      if (found.claimed) {
        return { success: false, error: "This invite code has already been claimed." };
      }
      found.claimed = true;
      found.claimedByDeviceId = deviceId;
      localStorage.setItem(STORAGE_KEY_LOCAL_INVITES, JSON.stringify(invites));
      broadcastLocalUpdate({ type: "INVITE_CLAIMED", code: cleanCode, deviceId });
      return { success: true, invite: found };
    }
  } catch (err) {
    console.warn("Local invite lookup warning:", err);
  }

  // 2. Check local dev server bridge (allows Chrome & Edge to share invites instantly!)
  if (typeof window !== "undefined") {
    try {
      const res = await fetch("/__sync-invites");
      if (res.ok) {
        const json = await res.json();
        const serverInvites: HouseholdInvite[] = json.invites || [];
        const found = serverInvites.find(i => i.code.toUpperCase() === cleanCode);
        if (found) {
          if (found.claimed) {
            return { success: false, error: "This invite code has already been claimed." };
          }
          found.claimed = true;
          found.claimedByDeviceId = deviceId;
          localStorage.setItem(STORAGE_KEY_LOCAL_INVITES, JSON.stringify(serverInvites));
          fetch("/__sync-invites", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "CLAIM", code: cleanCode, deviceId })
          }).catch(() => {});
          broadcastLocalUpdate({ type: "INVITE_CLAIMED", code: cleanCode, deviceId });
          return { success: true, invite: found };
        }
      }
    } catch {
      // Local server bridge fallback
    }
  }

  // 3. Check Firestore with a 3-second timeout if not in local cache
  const { db } = initFirebase();
  if (db) {
    try {
      const session = getStoredDeviceSession();
      const ref = doc(db, "households", session.householdId, "invites", cleanCode);
      const timeoutPromise = new Promise<never>((_, reject) => setTimeout(() => reject(new Error("Timeout")), 3000));
      const snap = await Promise.race([getDoc(ref), timeoutPromise]);
      if (snap && snap.exists()) {
        const inv = snap.data() as HouseholdInvite;
        if (inv.claimed) {
          return { success: false, error: "This invite code has already been claimed." };
        }
        updateDoc(ref, { claimed: true, claimedByDeviceId: deviceId }).catch(() => {});
        return { success: true, invite: inv };
      }
    } catch (e) {
      console.warn("Firestore invite redeem fallback/timeout:", e);
    }
  }

  return { success: false, error: "Invalid invite code. Please check with your parents for a valid code." };
}

export function broadcastLocalUpdate(data: unknown) {
  if (broadcastChannel) {
    try {
      broadcastChannel.postMessage(data);
    } catch {
      // Ignore broadcast errors
    }
  }
  // Same-window dispatch so subscribers in the current tab receive it immediately
  if (typeof window !== "undefined") {
    try {
      window.dispatchEvent(new CustomEvent("household_local_sync", { detail: data }));
    } catch {}
  }
  // Bridge across different browsers (Chrome, Edge) and local network devices
  if (typeof window !== "undefined") {
    fetch("/__sync-chores", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data)
    }).catch(() => {});
  }
}

// Inspect all locally generated or claimed invites
export function getLocalInvites(): HouseholdInvite[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY_LOCAL_INVITES);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

// Unpair a single kid and remove their pairing tokens/invites
export function unpairKid(kidName: string) {
  if (typeof window === "undefined") return;
  const cleanName = kidName.trim().toLowerCase();

  // 1. Remove from local invites list
  try {
    const raw = localStorage.getItem(STORAGE_KEY_LOCAL_INVITES);
    if (raw) {
      let invites: HouseholdInvite[] = JSON.parse(raw);
      invites = invites.filter(i => i.kidName.trim().toLowerCase() !== cleanName);
      localStorage.setItem(STORAGE_KEY_LOCAL_INVITES, JSON.stringify(invites));
    }
  } catch (err) {
    console.error("Failed to unpair kid locally:", err);
  }

  // 2. If the current device session belongs to this kid, reset it back to admin
  try {
    const currentSession = getStoredDeviceSession();
    if (currentSession.role === "kid" && currentSession.kidName?.trim().toLowerCase() === cleanName) {
      // Clear this kid's device session so it returns to the Welcome / Invite screen (never Thom's Hub)
      sessionStorage.removeItem(STORAGE_KEY_DEVICE_SESSION);
      localStorage.removeItem(STORAGE_KEY_DEVICE_SESSION);
      localStorage.removeItem("household_device_onboarded_v1");
    }
  } catch {}

  // 3. Notify all listeners
  broadcastLocalUpdate({ type: "KID_UNPAIRED", kidName });
  if (typeof window !== "undefined") {
    fetch("/__sync-invites", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "UNPAIR", kidName })
    }).catch(() => {});
  }
}

// Reset all device pairings across the household
export function resetAllDevicePairings() {
  if (typeof window === "undefined") return;
  localStorage.removeItem(STORAGE_KEY_LOCAL_INVITES);
  const session = getStoredDeviceSession();
  saveDeviceSession({
    role: "admin",
    householdId: "household_family_hub",
    deviceId: session.deviceId,
    parentPin: "1234"
  });
  broadcastLocalUpdate({ type: "ALL_DEVICES_RESET" });
  if (typeof window !== "undefined") {
    fetch("/__sync-invites", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "RESET" })
    }).catch(() => {});
  }
}

// Reset all Firebase credentials and revert to pure local mode
export function clearAllFirebaseData() {
  if (typeof window === "undefined") return;
  localStorage.setItem(STORAGE_KEY_FIREBASE_CONFIG, "disabled");
  localStorage.removeItem(STORAGE_KEY_LOCAL_INVITES);
  if (firebaseApp) {
    try {
      deleteApp(firebaseApp);
    } catch {}
  }
  firebaseApp = null;
  firestoreDb = null;
  broadcastLocalUpdate({ type: "FIREBASE_DISCONNECTED" });
}

export function subscribeToRealtimeSync(
  onUpdate: (msg: unknown) => void
): () => void {
  const handler = (e: MessageEvent) => {
    onUpdate(e.data);
  };

  const localHandler = (e: Event) => {
    try {
      onUpdate((e as CustomEvent).detail);
    } catch {}
  };

  if (broadcastChannel) {
    broadcastChannel.addEventListener("message", handler);
  }

  if (typeof window !== "undefined") {
    window.addEventListener("household_local_sync", localHandler);
  }

  // Cross-browser bridge (syncs Chrome, Edge, and mobile via local dev server)
  // Initialize with null so initial poll captures current server sequence without replaying old historical messages on page reload!
  let lastSeq: number | null = null;
  const subscribedAt = Date.now();
  let intervalId: any = null;
  if (typeof window !== "undefined") {
    intervalId = setInterval(async () => {
      try {
        const url = lastSeq === null ? "/__sync-chores" : `/__sync-chores?sinceSeq=${lastSeq}`;
        const res = await fetch(url);
        if (res.ok) {
          const json = await res.json();
          if (lastSeq === null) {
            // First baseline poll on page load: sync to current sequence without replaying past history
            lastSeq = typeof json.lastSeq === "number" ? json.lastSeq : 0;
            return;
          }
          if (json.updates && json.updates.length > 0) {
            json.updates.forEach((u: any) => {
              // Ensure we only process truly live events dispatched after this page session began
              if (!u.timestamp || u.timestamp >= subscribedAt - 1500) {
                onUpdate(u);
              }
            });
          }
          if (typeof json.lastSeq === "number" && json.lastSeq > lastSeq) {
            lastSeq = json.lastSeq;
          }
        }
      } catch {}
    }, 350);
  }

  // Also hook window storage event for cross-tab localStorage changes
  const storageHandler = (e: StorageEvent) => {
    if (
      e.key === "weekly_chores_month_schedule" ||
      e.key === "weekly-chores-config" ||
      e.key === "weekly_chores_photo_requests_v1" ||
      e.key === "weekly_chores_photo_proofs_v1" ||
      e.key === "weekly_chores_kid_reward_profiles_v1"
    ) {
      onUpdate({ type: "STORAGE_SYNC", key: e.key });
    }
  };
  window.addEventListener("storage", storageHandler);

  return () => {
    if (broadcastChannel) {
      broadcastChannel.removeEventListener("message", handler);
    }
    if (typeof window !== "undefined") {
      window.removeEventListener("household_local_sync", localHandler);
    }
    window.removeEventListener("storage", storageHandler);
    if (intervalId) clearInterval(intervalId);
  };
}
