import { getChoreCanonicalKey, normalizeTaskName } from "./choreUtils";

export interface AutoAssignDay {
  year: number;
  month: number;
  day: number;
  dateKey: string;
  dayOfWeekIndex: number; // 0 = Mon ... 6 = Sun
  isCurrentMonth?: boolean;
}

export interface AutoAssignMember {
  id?: string;
  name: string;
  role?: string;
  type?: string; // "regular" | "biweekly" | "casual"
  active?: boolean;
}

export interface AutoAssignChore {
  index_: number;
  task: string;
  row?: any[];
  frequency?: string;
  targetDay?: string;
  rotationGroup?: string;
}

export interface ChoreFreqInfo {
  frequency: "daily" | "weekly" | "biweekly" | string;
  dayOfWeek: number; // 0 = Mon ... 6 = Sun
}

export interface ChoreScheduleEntry {
  who: string;
  done: boolean;
  kidsDone: Record<string, boolean>;
  [key: string]: any;
}

export interface AutoAssignOptions {
  weeks: AutoAssignDay[][];
  choreRows: AutoAssignChore[];
  regularSelected: string[];
  biWeeklySelected: string[];
  familyMembers: AutoAssignMember[];
  existingSchedule: Record<string, Record<string | number, any>>;
  getChoreFreq: (cr: AutoAssignChore) => ChoreFreqInfo;
  isBiWeeklyPresentOnDate: (year: number, month: number, day: number) => boolean;
  isCurbsideActiveOnDate: (taskName: string, year: number, month: number, day: number) => boolean;
  getSundaySupperAssignee: (year: number, month: number, day: number, parents: string[]) => string;
  preserveCompletion?: boolean;
}

export interface AutoAssignResult {
  updatedSchedule: Record<string, Record<string | number, any>>;
  firestoreDaysPatch: Record<string, Record<string, ChoreScheduleEntry>>;
}

function isParentMember(m: AutoAssignMember | undefined): boolean {
  if (!m) return false;
  const roleLower = String(m.role || "").toLowerCase();
  return (
    roleLower.includes("parent") ||
    roleLower.includes("overseer") ||
    roleLower.includes("overlord")
  );
}

function isKidsChecklistTitle(title: string): boolean {
  const lower = String(title || "").toLowerCase();
  return lower.includes("bedroom") || lower.includes("personal spaces") || lower.includes("laundry");
}

function isBonusWalkDogsTitle(title: string): boolean {
  const lower = String(title || "").toLowerCase();
  return lower.includes("walk dog") || lower.includes("walk dogs");
}

function isSignOffTitle(title: string): boolean {
  const lower = String(title || "").toLowerCase();
  return lower.includes("sign-off") || lower.includes("sign off") || lower.includes("inspection");
}

function isDeepCleanTitle(title: string): boolean {
  const lower = String(title || "").toLowerCase();
  return lower.includes("deep clean") || lower.includes("feeding station");
}

function isBasementTitle(title: string): boolean {
  const lower = String(title || "").toLowerCase();
  return lower.includes("basement");
}

function isRecyclingTitle(title: string): boolean {
  return String(title || "").toLowerCase().includes("recycling");
}

function isWasteTitle(title: string): boolean {
  return String(title || "").toLowerCase().includes("waste");
}

/**
 * Look up an existing schedule entry across all possible key aliases
 * (matching the exact precedence order used by getChoreStatus).
 */
export function readExistingChoreEntry(
  dayMap: Record<string | number, any> | undefined,
  choreIndex: number,
  taskTitle: string
): ChoreScheduleEntry {
  const cKey = taskTitle ? getChoreCanonicalKey(taskTitle) : "";
  const tLower = taskTitle ? taskTitle.toLowerCase() : "";
  const tTrim = tLower.trim();
  const norm = taskTitle ? normalizeTaskName(taskTitle) : "";

  const found = dayMap
    ? (cKey ? dayMap[cKey] : null) ||
      dayMap[choreIndex] ||
      (taskTitle ? dayMap[taskTitle] : null) ||
      (tLower ? dayMap[tLower] : null) ||
      (tTrim ? dayMap[tTrim] : null) ||
      (norm ? dayMap[norm] : null)
    : null;

  return {
    who: typeof found?.who === "string" ? found.who : "",
    done: !!found?.done,
    kidsDone: found?.kidsDone && typeof found.kidsDone === "object" ? { ...found.kidsDone } : {}
  };
}

/**
 * Write a chore entry to ALL lookup keys on a cloned day object so getChoreStatus
 * never reads a stale/empty canonical key left over from a sheet import or Clear Month.
 */
export function writeChoreEntryAllKeys(
  dayMap: Record<string | number, any>,
  choreIndex: number,
  taskTitle: string,
  entry: ChoreScheduleEntry
): void {
  const cKey = taskTitle ? getChoreCanonicalKey(taskTitle) : "";
  const tLower = taskTitle ? taskTitle.toLowerCase() : "";
  const tTrim = tLower.trim();
  const norm = taskTitle ? normalizeTaskName(taskTitle) : "";

  dayMap[choreIndex] = entry;
  if (taskTitle) {
    dayMap[taskTitle] = entry;
    dayMap[tLower] = entry;
    dayMap[tTrim] = entry;
  }
  if (cKey) {
    dayMap[cKey] = entry;
  }
  if (norm) {
    dayMap[norm] = entry;
  }
}

/**
 * Determine whether a chore is scheduled on a given day.
 */
export function isChoreScheduledOnDay(
  cr: AutoAssignChore,
  dayObj: AutoAssignDay,
  getChoreFreq: (cr: AutoAssignChore) => ChoreFreqInfo,
  isCurbsideActiveOnDate: (taskName: string, year: number, month: number, day: number) => boolean
): boolean {
  const taskTitle = cr.task || (cr.row ? String(cr.row[0] || "") : "") || "";
  const tLow = taskTitle.toLowerCase();

  if (isDeepCleanTitle(tLow)) {
    return dayObj.dayOfWeekIndex === 6; // Sunday
  }
  if (isRecyclingTitle(tLow)) {
    return dayObj.dayOfWeekIndex === 3 && isCurbsideActiveOnDate("recycling", dayObj.year, dayObj.month, dayObj.day);
  }
  if (isWasteTitle(tLow)) {
    return dayObj.dayOfWeekIndex === 3 && isCurbsideActiveOnDate("waste", dayObj.year, dayObj.month, dayObj.day);
  }
  if (isBasementTitle(tLow)) {
    return dayObj.dayOfWeekIndex === 5; // Saturday
  }
  if (isSignOffTitle(tLow)) {
    return dayObj.dayOfWeekIndex === 6; // Sunday
  }

  const freq = getChoreFreq(cr);
  if (freq.frequency === "biweekly") {
    return (
      dayObj.dayOfWeekIndex === freq.dayOfWeek &&
      isCurbsideActiveOnDate(taskTitle, dayObj.year, dayObj.month, dayObj.day)
    );
  }
  if (freq.frequency === "weekly") {
    return dayObj.dayOfWeekIndex === freq.dayOfWeek;
  }
  return true; // daily
}

/**
 * Pick the fairest assignee from `pool`:
 *  1. Fewest chores already assigned TODAY (spread daily work across everyone first)
 *  2. Avoid repeating the exact same person who did this chore yesterday (when pool.length > 1)
 *  3. Fewest total chores assigned so far THIS WEEK (keep weekly workload balanced within +/-1)
 *  4. Rotating tie-breaker so the assignment order shifts cleanly every day
 */
function pickFairAssignee(
  pool: string[],
  assignedTodayCount: Record<string, number>,
  weeklyLoad: Record<string, number>,
  lastAssigneeForChore: string | undefined,
  tieBreakOffset: number
): string {
  if (pool.length === 0) return "";
  if (pool.length === 1) return pool[0];

  let bestName = pool[0];
  let bestScore: [number, number, number, number] | null = null;

  for (let i = 0; i < pool.length; i++) {
    const idx = (tieBreakOffset + i) % pool.length;
    const candidate = pool[idx];
    const todayCnt = assignedTodayCount[candidate] || 0;
    const repeatedYesterday = lastAssigneeForChore && candidate === lastAssigneeForChore ? 1 : 0;
    const weekCnt = weeklyLoad[candidate] || 0;
    const score: [number, number, number, number] = [todayCnt, repeatedYesterday, weekCnt, i];

    if (
      !bestScore ||
      score[0] < bestScore[0] ||
      (score[0] === bestScore[0] && score[1] < bestScore[1]) ||
      (score[0] === bestScore[0] && score[1] === bestScore[1] && score[2] < bestScore[2]) ||
      (score[0] === bestScore[0] &&
        score[1] === bestScore[1] &&
        score[2] === bestScore[2] &&
        score[3] < bestScore[3])
    ) {
      bestScore = score;
      bestName = candidate;
    }
  }

  return bestName;
}

/**
 * Unified, deterministic, fair Auto-Assign engine for both Monthly and Weekly scheduling.
 */
export function buildAutoAssignSchedule(options: AutoAssignOptions): AutoAssignResult {
  const {
    weeks,
    choreRows,
    regularSelected,
    biWeeklySelected,
    familyMembers,
    existingSchedule,
    getChoreFreq,
    isBiWeeklyPresentOnDate,
    isCurbsideActiveOnDate,
    getSundaySupperAssignee,
    preserveCompletion = true
  } = options;

  const updatedSchedule: Record<string, Record<string | number, any>> = {
    ...existingSchedule
  };
  const firestoreDaysPatch: Record<string, Record<string, ChoreScheduleEntry>> = {};

  if (regularSelected.length === 0 && biWeeklySelected.length === 0) {
    return { updatedSchedule, firestoreDaysPatch };
  }

  const findMember = (name: string): AutoAssignMember | undefined => {
    const clean = String(name || "").trim().toLowerCase();
    return familyMembers.find(m => m.name.toLowerCase() === clean);
  };

  // Deduplicate selected lists while preserving order
  const uniqueRegular = Array.from(new Set(regularSelected.filter(Boolean)));
  const uniqueBiWeekly = Array.from(
    new Set(biWeeklySelected.filter(n => n && !uniqueRegular.includes(n)))
  );

  // Track which member did each daily chore on the previous day (keyed by canonical key)
  const lastAssigneeByChore: Record<string, string> = {};
  // Track weekly task rotation counts across weeks so weekly chores rotate fairly too
  const weeklyTaskCountByPerson: Record<string, Record<string, number>> = {
    basement: {},
    deep_clean: {},
    curbside: {},
    custom_weekly: {}
  };

  let globalDayIndex = 0;

  weeks.forEach((week, weekIdx) => {
    // Reset per-week load counter every Monday so stay-week kids aren't overloaded to "catch up"
    const weeklyLoad: Record<string, number> = {};

    week.forEach(dayObj => {
      const dKey = dayObj.dateKey;
      const prevDayMap = updatedSchedule[dKey] || {};
      const nextDayMap: Record<string | number, any> = { ...prevDayMap };
      const firestoreDayEntries: Record<string, ChoreScheduleEntry> = {};

      const areBiWeeklyPresent = isBiWeeklyPresentOnDate(dayObj.year, dayObj.month, dayObj.day);

      // Build today's eligible member pool (strictly excluding bi-weekly members on away weeks)
      const dayMembers: string[] = [...uniqueRegular];
      if (areBiWeeklyPresent) {
        dayMembers.push(...uniqueBiWeekly);
      }

      // Filter out any casual members just in case
      const nonCasualMembers = dayMembers.filter(name => {
        const mem = findMember(name);
        return !mem || mem.type !== "casual";
      });
      const activeWorkers = nonCasualMembers.length > 0 ? nonCasualMembers : dayMembers;

      const selectedParents = activeWorkers.filter(name => isParentMember(findMember(name)));
      const allParents = familyMembers
        .filter(m => m.active !== false && isParentMember(m))
        .map(m => m.name);
      const parentPool =
        selectedParents.length > 0
          ? selectedParents
          : allParents.length > 0
          ? allParents
          : activeWorkers;

      const kidsWorkers = activeWorkers.filter(name => !isParentMember(findMember(name)));

      const assignedTodayCount: Record<string, number> = {};
      const recordAssignment = (person: string) => {
        if (!person) return;
        assignedTodayCount[person] = (assignedTodayCount[person] || 0) + 1;
        weeklyLoad[person] = (weeklyLoad[person] || 0) + 1;
      };

      // Helper to commit a chore's entry to both local schedule (all keys) & Firestore patch
      const commitEntry = (cr: AutoAssignChore, taskTitle: string, who: string) => {
        // Final bi-weekly safeguard: never assign a bi-weekly member on an off day
        let safeWho = who;
        if (safeWho && !areBiWeeklyPresent) {
          const mem = findMember(safeWho);
          if (mem && mem.type === "biweekly") {
            const fallback =
              activeWorkers.find(n => {
                const m = findMember(n);
                return !m || m.type !== "biweekly";
              }) || "";
            safeWho = fallback;
          }
        }

        const existing = readExistingChoreEntry(prevDayMap, cr.index_, taskTitle);
        const entry: ChoreScheduleEntry = {
          who: safeWho,
          done: preserveCompletion ? existing.done : false,
          kidsDone: preserveCompletion ? existing.kidsDone : {}
        };

        writeChoreEntryAllKeys(nextDayMap, cr.index_, taskTitle, entry);
        firestoreDayEntries[String(cr.index_)] = entry;
        const cKey = taskTitle ? getChoreCanonicalKey(taskTitle) : "";
        if (cKey) {
          firestoreDayEntries[cKey] = entry;
        }
      };

      // Pass 1: Handle excluded chores, unscheduled chores, and fixed-rule chores (Sunday Supper, Sign-Off)
      // so fixed-rule assignees have their load counted BEFORE general daily chores are distributed!
      const deferredDailyChores: Array<{ cr: AutoAssignChore; taskTitle: string; cKey: string; choreOrderIdx: number }> = [];
      const deferredWeeklyChores: Array<{ cr: AutoAssignChore; taskTitle: string; cKey: string; bucket: string; pool: string[] }> = [];

      choreRows.forEach((cr, choreOrderIdx) => {
        const taskTitle = cr.task || (cr.row ? String(cr.row[0] || "") : "") || "";
        const tLower = taskTitle.toLowerCase();
        const cKey = getChoreCanonicalKey(taskTitle) || `idx_${cr.index_}`;

        // 1. Excluded individual checklists & bonus chores
        if (isKidsChecklistTitle(taskTitle) || isBonusWalkDogsTitle(taskTitle)) {
          commitEntry(cr, taskTitle, "");
          return;
        }

        // 2. Check if scheduled today; if NOT scheduled today, explicitly clear stale `who`
        const scheduledToday = isChoreScheduledOnDay(cr, dayObj, getChoreFreq, isCurbsideActiveOnDate);
        if (!scheduledToday) {
          commitEntry(cr, taskTitle, "");
          return;
        }

        // 3. Weekly Sign-Off & Inspection (Sunday -> Parents)
        if (isSignOffTitle(taskTitle)) {
          commitEntry(cr, taskTitle, "Parents");
          return;
        }

        // 4. Sunday Supper (Sunday -> alternating Parent; match canonical key so "Feed the Herd (Breakfast & Supper)" / "Empty Dishwasher (Before Supper)" don't collide!)
        if (dayObj.dayOfWeekIndex === 6 && cKey === "make_supper") {
          const sundayCook = getSundaySupperAssignee(dayObj.year, dayObj.month, dayObj.day, parentPool);
          commitEntry(cr, taskTitle, sundayCook);
          recordAssignment(sundayCook);
          lastAssigneeByChore[cKey] = sundayCook;
          return;
        }

        // 5. Weekly / Bi-Weekly chores (deferred to Pass 2 so they balance with daily load)
        if (isBasementTitle(taskTitle)) {
          const pool = kidsWorkers.length > 0 ? kidsWorkers : activeWorkers;
          deferredWeeklyChores.push({ cr, taskTitle, cKey, bucket: "basement", pool });
          return;
        }
        if (isDeepCleanTitle(taskTitle)) {
          deferredWeeklyChores.push({ cr, taskTitle, cKey, bucket: "deep_clean", pool: activeWorkers });
          return;
        }
        if (isRecyclingTitle(taskTitle) || isWasteTitle(taskTitle)) {
          deferredWeeklyChores.push({ cr, taskTitle, cKey, bucket: "curbside", pool: activeWorkers });
          return;
        }

        const freq = getChoreFreq(cr);
        if (freq.frequency === "weekly" || freq.frequency === "biweekly") {
          const groupLower = String(cr.rotationGroup || "").toLowerCase();
          const isParentsOnly =
            groupLower === "parents" ||
            (groupLower.includes("parent") &&
              !groupLower.includes("kid") &&
              !groupLower.includes("non-casual") &&
              !groupLower.includes("all"));
          const pool = isParentsOnly ? parentPool : activeWorkers;
          deferredWeeklyChores.push({ cr, taskTitle, cKey, bucket: "custom_weekly", pool });
          return;
        }

        // 6. Regular daily chore (deferred to Pass 2)
        deferredDailyChores.push({ cr, taskTitle, cKey, choreOrderIdx });
      });

      // Pass 2A: Assign daily chores fairly across activeWorkers (or parentPool if explicitly Parents-only)
      const assignedDailyToday: Array<{
        cr: AutoAssignChore;
        taskTitle: string;
        cKey: string;
        pool: string[];
        assignee: string;
      }> = [];

      deferredDailyChores.forEach(({ cr, taskTitle, cKey, choreOrderIdx }) => {
        const groupLower = String(cr.rotationGroup || "").toLowerCase();
        const isParentsOnly =
          groupLower === "parents" ||
          (groupLower.includes("parent") &&
            !groupLower.includes("kid") &&
            !groupLower.includes("non-casual") &&
            !groupLower.includes("all"));

        // NOTE: Daily household chores (Litter Box, Feed the Herd, Empty Dishwasher, Make Supper, Dinner Dishes)
        // rotate across ALL selected active household members (never trapped in a 1-kid off-week pool).
        const pool = isParentsOnly ? parentPool : activeWorkers;
        // On Saturday, also avoid assigning Make Supper to the parent who is fixed to cook Sunday Supper tomorrow
        let avoidForChore = lastAssigneeByChore[cKey];
        let saturdayAvoidTomorrow: string | undefined;
        if (dayObj.dayOfWeekIndex === 5 && cKey === "make_supper" && pool.length > 1) {
          const sun = new Date(dayObj.year, dayObj.month, dayObj.day + 1);
          saturdayAvoidTomorrow = getSundaySupperAssignee(
            sun.getFullYear(),
            sun.getMonth(),
            sun.getDate(),
            parentPool
          );
        }
        const effectivePool =
          saturdayAvoidTomorrow && pool.length > 1
            ? pool.filter(n => n !== saturdayAvoidTomorrow)
            : pool;

        const tieBreakOffset = globalDayIndex + choreOrderIdx;
        const assignee = pickFairAssignee(
          effectivePool.length > 0 ? effectivePool : pool,
          assignedTodayCount,
          weeklyLoad,
          avoidForChore,
          tieBreakOffset
        );

        assignedDailyToday.push({ cr, taskTitle, cKey, pool: effectivePool.length > 0 ? effectivePool : pool, assignee });
        recordAssignment(assignee);
      });

      // Eliminate any forced last-chore consecutive-day repeat via a clean same-day swap
      for (let i = 0; i < assignedDailyToday.length; i++) {
        const item = assignedDailyToday[i];
        if (item.pool.length > 1 && lastAssigneeByChore[item.cKey] === item.assignee) {
          for (let j = 0; j < assignedDailyToday.length; j++) {
            if (i === j) continue;
            const other = assignedDailyToday[j];
            if (
              item.pool.includes(other.assignee) &&
              other.pool.includes(item.assignee) &&
              lastAssigneeByChore[item.cKey] !== other.assignee &&
              lastAssigneeByChore[other.cKey] !== item.assignee
            ) {
              const tmp = item.assignee;
              item.assignee = other.assignee;
              other.assignee = tmp;
              break;
            }
          }
        }
      }

      // Commit finalized daily assignments and update yesterday's tracker
      assignedDailyToday.forEach(({ cr, taskTitle, cKey, assignee }) => {
        commitEntry(cr, taskTitle, assignee);
        lastAssigneeByChore[cKey] = assignee;
      });

      // Pass 2B: Assign scheduled weekly/bi-weekly chores (preferring whoever has done that weekly task fewest times)
      deferredWeeklyChores.forEach(({ cr, taskTitle, bucket, pool }) => {
        const bucketCounts = weeklyTaskCountByPerson[bucket] || {};
        // Build a synthetic score using bucketCounts as primary fairness across weeks,
        // and assignedTodayCount / weeklyLoad as secondary tie-breakers
        const assignee = pickFairAssignee(
          pool,
          bucketCounts,
          weeklyLoad,
          undefined,
          weekIdx + globalDayIndex
        );
        bucketCounts[assignee] = (bucketCounts[assignee] || 0) + 1;
        weeklyTaskCountByPerson[bucket] = bucketCounts;

        commitEntry(cr, taskTitle, assignee);
        recordAssignment(assignee);
      });

      updatedSchedule[dKey] = nextDayMap;
      if (Object.keys(firestoreDayEntries).length > 0) {
        firestoreDaysPatch[dKey] = firestoreDayEntries;
      }

      globalDayIndex++;
    });
  });

  return { updatedSchedule, firestoreDaysPatch };
}
