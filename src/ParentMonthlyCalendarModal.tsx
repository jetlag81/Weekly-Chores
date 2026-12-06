import React, { useState, useMemo } from "react";
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  Trash2,
  RotateCcw,
  Check,
  X,
  ArrowLeft,
  ArrowRight
} from "lucide-react";
import { getUserProfile, getPreferredName } from "./userProfiles";

interface FamilyMember {
  id: string;
  name: string;
  role: string;
  type: "regular" | "biweekly" | "casual" | string;
  color: string;
  active?: boolean;
}

interface ChoreRow {
  index_: number;
  task: string;
  frequency?: string;
  targetDay?: string;
  category?: string;
}

export interface ParentMonthlyCalendarModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialMode?: "calendar" | "autoassign";
  selectedYear: number;
  selectedMonth: number;
  onChangeMonth: (year: number, month: number) => void;
  monthSchedule: Record<string, Record<string | number, any>>;
  choreRows: ChoreRow[];
  familyMembers: FamilyMember[];
  getChoreStatus: (
    dateKey: string,
    choreIndex: number,
    taskTitle?: string
  ) => { who: string; done: boolean; kidsDone?: Record<string, boolean> };
  onUpdateChore: (
    dateKey: string,
    choreIndex: number,
    patch: { who?: string; done?: boolean },
    optionalTaskTitle?: string
  ) => void;
  onAutoAssignMonth: (regularSelected: string[], biWeeklySelected: string[]) => void;
  onClearMonth: (year: number, month: number, mode: "all" | "checks") => void;
  onJumpToDateWeek?: (dateKey: string) => void;
}

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December"
];
const WEEKDAY_HEADERS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function formatDateKey(y: number, m: number, d: number): string {
  return `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

export const ParentMonthlyCalendarModal: React.FC<ParentMonthlyCalendarModalProps> = ({
  isOpen,
  onClose,
  initialMode = "calendar",
  selectedYear,
  selectedMonth,
  onChangeMonth,
  choreRows = [],
  familyMembers = [],
  getChoreStatus,
  onUpdateChore,
  onAutoAssignMonth,
  onClearMonth,
  onJumpToDateWeek
}) => {
  const [selectedDayKey, setSelectedDayKey] = useState<string | null>(null);
  const [showAutoAssignPanel, setShowAutoAssignPanel] = useState<boolean>(initialMode === "autoassign");

  const activeMembers = useMemo(
    () => familyMembers.filter(m => m.active !== false),
    [familyMembers]
  );

  const regularMembers = useMemo(
    () => activeMembers.filter(m => m.type === "regular"),
    [activeMembers]
  );

  const biWeeklyMembers = useMemo(
    () => activeMembers.filter(m => m.type === "biweekly"),
    [activeMembers]
  );

  const [selectedRegular, setSelectedRegular] = useState<Record<string, boolean>>(() => {
    const map: Record<string, boolean> = {};
    regularMembers.forEach(m => { map[m.name] = true; });
    return map;
  });

  const [selectedBiWeekly, setSelectedBiWeekly] = useState<Record<string, boolean>>(() => {
    const map: Record<string, boolean> = {};
    biWeeklyMembers.forEach(m => { map[m.name] = true; });
    return map;
  });

  const today = new Date();
  const todayKey = formatDateKey(today.getFullYear(), today.getMonth(), today.getDate());

  // Build Monday-first calendar cells for selectedYear / selectedMonth
  const calendarCells = useMemo(() => {
    const firstOfMonth = new Date(selectedYear, selectedMonth, 1);
    const daysInMonth = new Date(selectedYear, selectedMonth + 1, 0).getDate();
    // Monday = 0 ... Sunday = 6
    const jsDay = firstOfMonth.getDay();
    const startOffset = jsDay === 0 ? 6 : jsDay - 1;

    const cells: Array<{
      dateKey: string | null;
      dayNum: number | null;
      assignedCount: number;
      doneCount: number;
      memberColors: string[];
    }> = [];

    for (let i = 0; i < startOffset; i++) {
      cells.push({ dateKey: null, dayNum: null, assignedCount: 0, doneCount: 0, memberColors: [] });
    }

    for (let d = 1; d <= daysInMonth; d++) {
      const dateKey = formatDateKey(selectedYear, selectedMonth, d);
      let assignedCount = 0;
      let doneCount = 0;
      const colorSet = new Set<string>();

      choreRows.forEach(chore => {
        const st = getChoreStatus(dateKey, chore.index_, chore.task);
        if (st && st.who && st.who.trim()) {
          assignedCount++;
          if (st.done) doneCount++;
          const mem = familyMembers.find(
            m => m.name.toLowerCase() === st.who.trim().toLowerCase()
          );
          if (mem?.color) colorSet.add(mem.color);
        }
      });

      cells.push({
        dateKey,
        dayNum: d,
        assignedCount,
        doneCount,
        memberColors: Array.from(colorSet).slice(0, 4)
      });
    }

    return cells;
  }, [selectedYear, selectedMonth, choreRows, familyMembers, getChoreStatus]);

  if (!isOpen) return null;

  const handleShiftMonth = (delta: number) => {
    const dt = new Date(selectedYear, selectedMonth + delta, 1);
    setSelectedDayKey(null);
    onChangeMonth(dt.getFullYear(), dt.getMonth());
  };

  const handleJumpToday = () => {
    setSelectedDayKey(null);
    onChangeMonth(today.getFullYear(), today.getMonth());
  };

  const handleRunAutoAssign = () => {
    const regNames = regularMembers
      .filter(m => selectedRegular[m.name] !== false)
      .map(m => m.name);
    const bwNames = biWeeklyMembers
      .filter(m => selectedBiWeekly[m.name] !== false)
      .map(m => m.name);
    onAutoAssignMonth(regNames, bwNames);
    setShowAutoAssignPanel(false);
  };

  const selectedDayDisplay = (() => {
    if (!selectedDayKey) return "";
    const parts = selectedDayKey.split("-").map(Number);
    if (parts.length !== 3) return selectedDayKey;
    const dt = new Date(parts[0], parts[1] - 1, parts[2]);
    return dt.toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" });
  })();

  return (
    <div
      className="fixed inset-0 z-50 modal-safe-area bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        className="max-w-lg w-full max-h-full bg-slate-900 border border-slate-700 rounded-3xl shadow-2xl overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Header */}
        <div className="p-4 bg-gradient-to-r from-indigo-900/90 via-slate-900 to-slate-900 border-b border-slate-700/80 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-2xl bg-indigo-500/20 border border-indigo-400/40 text-indigo-300 flex items-center justify-center shrink-0">
              <Calendar className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-black text-white leading-tight truncate">
                Monthly Schedule &amp; Auto-Assign
              </h2>
              <p className="text-[11px] text-slate-400 truncate">
                Tap any day to view or reassign chores
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 flex items-center justify-center cursor-pointer shrink-0"
            aria-label="Close Monthly Calendar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Month Selector & Quick Tools */}
        <div className="px-4 py-3 bg-slate-900/95 border-b border-slate-800 space-y-2.5 shrink-0">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => handleShiftMonth(-1)}
              className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 cursor-pointer"
              aria-label="Previous Month"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-2">
              <span className="text-sm font-black text-white">
                {MONTH_NAMES[selectedMonth]} {selectedYear}
              </span>
              <button
                type="button"
                onClick={handleJumpToday}
                className="px-2 py-0.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-300 text-[10px] font-bold cursor-pointer"
              >
                Today
              </button>
            </div>
            <button
              type="button"
              onClick={() => handleShiftMonth(1)}
              className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 cursor-pointer"
              aria-label="Next Month"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* Action Buttons: Auto-Assign, Clear Checks, Clear Month */}
          <div className="grid grid-cols-3 gap-1.5">
            <button
              type="button"
              onClick={() => setShowAutoAssignPanel(v => !v)}
              className={`py-2 px-2 rounded-xl border text-[11px] font-extrabold flex items-center justify-center gap-1 transition cursor-pointer ${
                showAutoAssignPanel
                  ? "bg-amber-500 text-slate-950 border-amber-400 shadow-xs"
                  : "bg-amber-500/15 hover:bg-amber-500/25 border-amber-500/40 text-amber-300"
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span>Auto-Assign</span>
            </button>
            <button
              type="button"
              onClick={() => {
                if (
                  window.confirm(
                    `Clear all completed checkmarks for ${MONTH_NAMES[selectedMonth]} ${selectedYear}? (Chore assignments will be kept.)`
                  )
                ) {
                  onClearMonth(selectedYear, selectedMonth, "checks");
                }
              }}
              className="py-2 px-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-[11px] font-extrabold flex items-center justify-center gap-1 transition cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5 text-sky-400 shrink-0" />
              <span>Clear Checks</span>
            </button>
            <button
              type="button"
              onClick={() => {
                if (
                  window.confirm(
                    `Clear ALL chore assignments and completions for ${MONTH_NAMES[selectedMonth]} ${selectedYear}?`
                  )
                ) {
                  onClearMonth(selectedYear, selectedMonth, "all");
                }
              }}
              className="py-2 px-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/40 text-rose-300 text-[11px] font-extrabold flex items-center justify-center gap-1 transition cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5 shrink-0" />
              <span>Clear Month</span>
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {/* Inline Auto-Assign Configuration Panel */}
          {showAutoAssignPanel && (
            <div className="p-3.5 rounded-2xl bg-slate-800/90 border border-amber-500/40 space-y-3">
              <div className="flex items-center justify-between">
                <div className="text-xs font-black text-amber-300 flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4" />
                  <span>Auto-Assign {MONTH_NAMES[selectedMonth]} {selectedYear}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAutoAssignPanel(false)}
                  className="text-[11px] font-bold text-slate-400 hover:text-white cursor-pointer"
                >
                  Hide
                </button>
              </div>

              <div className="space-y-2 text-xs">
                <div>
                  <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 mb-1.5">
                    Full-Time Members
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {regularMembers.map(m => {
                      const checked = selectedRegular[m.name] !== false;
                      const pref = getPreferredName(getUserProfile(m.name, m), m.name);
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() =>
                            setSelectedRegular(prev => ({ ...prev, [m.name]: !checked }))
                          }
                          className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-bold flex items-center gap-1.5 transition cursor-pointer ${
                            checked
                              ? "bg-indigo-500/20 border-indigo-400 text-white"
                              : "bg-slate-900 border-slate-700 text-slate-500"
                          }`}
                        >
                          <span
                            className="w-2.5 h-2.5 rounded-full"
                            style={{ backgroundColor: m.color }}
                          />
                          <span>{pref}</span>
                          {checked && <Check className="w-3 h-3 text-indigo-300" />}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {biWeeklyMembers.length > 0 && (
                  <div>
                    <div className="text-[10px] font-extrabold uppercase tracking-wider text-pink-300 mb-1.5">
                      Bi-Weekly Members (Stay Weeks Only)
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {biWeeklyMembers.map(m => {
                        const checked = selectedBiWeekly[m.name] !== false;
                        const pref = getPreferredName(getUserProfile(m.name, m), m.name);
                        return (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() =>
                              setSelectedBiWeekly(prev => ({ ...prev, [m.name]: !checked }))
                            }
                            className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-bold flex items-center gap-1.5 transition cursor-pointer ${
                              checked
                                ? "bg-pink-500/20 border-pink-400 text-white"
                                : "bg-slate-900 border-slate-700 text-slate-500"
                            }`}
                          >
                            <span
                              className="w-2.5 h-2.5 rounded-full"
                              style={{ backgroundColor: m.color }}
                            />
                            <span>{pref}</span>
                            {checked && <Check className="w-3 h-3 text-pink-300" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={handleRunAutoAssign}
                className="w-full py-2.5 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs shadow-md transition cursor-pointer flex items-center justify-center gap-1.5"
              >
                <Sparkles className="w-4 h-4" />
                <span>Distribute Daily &amp; Weekly Chores</span>
              </button>
            </div>
          )}

          {/* Either Month Grid OR Selected Day Editor */}
          {!selectedDayKey ? (
            <div className="space-y-2">
              <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-black uppercase text-slate-400">
                {WEEKDAY_HEADERS.map(h => (
                  <div key={h} className="py-1">{h}</div>
                ))}
              </div>

              <div className="grid grid-cols-7 gap-1.5">
                {calendarCells.map((cell, idx) => {
                  if (!cell.dateKey || !cell.dayNum) {
                    return <div key={`empty-${idx}`} className="aspect-square rounded-xl bg-slate-950/30" />;
                  }
                  const isToday = cell.dateKey === todayKey;
                  const allDone = cell.assignedCount > 0 && cell.doneCount === cell.assignedCount;

                  return (
                    <button
                      key={cell.dateKey}
                      type="button"
                      onClick={() => setSelectedDayKey(cell.dateKey)}
                      className={`aspect-square p-1 rounded-xl border flex flex-col items-center justify-between transition cursor-pointer ${
                        isToday
                          ? "bg-emerald-500/15 border-emerald-400 text-white shadow-xs"
                          : cell.assignedCount > 0
                          ? "bg-slate-800/80 hover:bg-slate-800 border-slate-700 text-slate-100"
                          : "bg-slate-900/60 hover:bg-slate-800/60 border-slate-800 text-slate-400"
                      }`}
                    >
                      <span className={`text-[11px] font-black leading-none ${isToday ? "text-emerald-300" : ""}`}>
                        {cell.dayNum}
                      </span>

                      {cell.assignedCount > 0 ? (
                        <div className="flex flex-col items-center gap-0.5 w-full">
                          <div className="flex items-center justify-center gap-0.5 flex-wrap">
                            {cell.memberColors.map((col, cIdx) => (
                              <span
                                key={cIdx}
                                className="w-1.5 h-1.5 rounded-full"
                                style={{ backgroundColor: col }}
                              />
                            ))}
                          </div>
                          <span
                            className={`text-[9px] font-black leading-none ${
                              allDone ? "text-emerald-400" : "text-amber-300"
                            }`}
                          >
                            {cell.doneCount}/{cell.assignedCount}
                          </span>
                        </div>
                      ) : (
                        <span className="text-[9px] text-slate-600">—</span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {/* Day Detail Header */}
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-800">
                <button
                  type="button"
                  onClick={() => setSelectedDayKey(null)}
                  className="px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold flex items-center gap-1 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Month</span>
                </button>
                <div className="text-xs font-black text-white text-center truncate">
                  {selectedDayDisplay}
                </div>
                {onJumpToDateWeek && (
                  <button
                    type="button"
                    onClick={() => {
                      onJumpToDateWeek(selectedDayKey);
                      onClose();
                    }}
                    className="px-2.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-extrabold flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    <span>Open Wk</span>
                    <ArrowRight className="w-3 h-3" />
                  </button>
                )}
              </div>

              {/* Chores Editor for Selected Day */}
              <div className="space-y-2">
                {choreRows.map(chore => {
                  const st = getChoreStatus(selectedDayKey, chore.index_, chore.task);
                  const assignedWho = st?.who || "";
                  const isDone = !!st?.done;

                  return (
                    <div
                      key={`${chore.index_}_${chore.task}`}
                      className={`p-2.5 rounded-2xl border flex items-center justify-between gap-2 ${
                        isDone
                          ? "bg-emerald-950/20 border-emerald-500/30"
                          : "bg-slate-800/70 border-slate-700/70"
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateChore(
                              selectedDayKey,
                              chore.index_,
                              { done: !isDone },
                              chore.task
                            )
                          }
                          className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 transition cursor-pointer ${
                            isDone
                              ? "bg-emerald-500 text-slate-950 font-black"
                              : "border-2 border-slate-500 hover:border-amber-400"
                          }`}
                        >
                          {isDone && <Check className="w-4 h-4 stroke-[3]" />}
                        </button>
                        <div className="min-w-0 flex-1">
                          <div
                            className={`text-xs font-bold truncate ${
                              isDone ? "line-through text-slate-400" : "text-white"
                            }`}
                          >
                            {chore.task}
                          </div>
                          {chore.frequency && (
                            <div className="text-[10px] text-slate-400">
                              {chore.frequency}{chore.targetDay ? ` • ${chore.targetDay}` : ""}
                            </div>
                          )}
                        </div>
                      </div>

                      <select
                        value={assignedWho}
                        onChange={(e) =>
                          onUpdateChore(
                            selectedDayKey,
                            chore.index_,
                            { who: e.target.value },
                            chore.task
                          )
                        }
                        className="px-2 py-1.5 rounded-xl bg-slate-900 border border-slate-700 text-white text-[11px] font-bold max-w-[115px] focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        aria-label={`Assign ${chore.task}`}
                      >
                        <option value="">Unassigned</option>
                        {activeMembers.map(m => {
                          const pref = getPreferredName(getUserProfile(m.name, m), m.name);
                          return (
                            <option key={m.id} value={m.name}>
                              {pref}
                            </option>
                          );
                        })}
                      </select>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
