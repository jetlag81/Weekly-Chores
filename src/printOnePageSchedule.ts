// Generates a clean 1-page Letter Landscape printable weekly chore schedule
// Uses native Android PrintManager / iOS AirPrint via Capacitor NativePrint plugin on phones,
// and standard browser print dialog on desktop web.
import { Capacitor, registerPlugin } from "@capacitor/core";

interface NativePrintPluginInterface {
  printHtml(options: { html: string; jobName?: string }): Promise<{ started: boolean }>;
}

const NativePrint = registerPlugin<NativePrintPluginInterface>("NativePrint");

export interface PrintableWeekDay {
  dateKey: string;
  dayOfWeekIndex: number;
  day: number;
  month: number;
  year: number;
}

export interface PrintableScheduleOptions {
  householdName: string;
  weekLabel: string;
  activeWeekDays: PrintableWeekDay[];
  choreRows: Array<{ index_: number; task: string; frequency?: string; targetDay?: string }>;
  getChoreStatus: (
    dateKey: string,
    choreIndex: number,
    taskTitle?: string
  ) => { who: string; done: boolean; kidsDone?: Record<string, boolean> };
  presentKids: string[];
  weeklyChecklistItems: Array<{
    choreIndex: number;
    title: string;
    kidsStatus: Record<string, boolean>;
  }>;
  getDisplayName: (rawName: string) => string;
  weeklyNotes?: string;
}

const SHORT_DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const SHORT_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function escapeHtml(str: string): string {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function buildOnePageScheduleHtml(opts: PrintableScheduleOptions): string {
  const {
    householdName,
    weekLabel,
    activeWeekDays,
    choreRows,
    getChoreStatus,
    presentKids,
    weeklyChecklistItems,
    getDisplayName,
    weeklyNotes = ""
  } = opts;

  // Exclude individual multi-kid checklist chores from the daily grid since they appear in Weekly Checklists below
  const gridChores = choreRows.filter(c => {
    const t = String(c.task || "").toLowerCase();
    return !t.includes("tidy bedroom") && !t.includes("personal laundry") && !t.includes("kids laundry");
  });

  const dayHeaders = activeWeekDays
    .map(d => `<th>${SHORT_DAYS[d.dayOfWeekIndex]}<br/><span class="sub">${SHORT_MONTHS[d.month]} ${d.day}</span></th>`)
    .join("");

  const bodyRows = gridChores
    .map(chore => {
      const cells = activeWeekDays
        .map(day => {
          const st = getChoreStatus(day.dateKey, chore.index_, chore.task);
          const who = st?.who ? getDisplayName(st.who) : "";
          const check = st?.done ? "☑" : "☐";
          if (!who) {
            return `<td class="empty"></td>`;
          }
          return `<td class="${st?.done ? "done" : ""}"><span class="box">${check}</span> <span class="who">${escapeHtml(who)}</span></td>`;
        })
        .join("");

      return `<tr><td class="task">${escapeHtml(chore.task)}</td>${cells}</tr>`;
    })
    .join("");

  const checklistRows = weeklyChecklistItems
    .map(item => {
      const kidBoxes = presentKids
        .map(k => {
          const checked = item.kidsStatus?.[k] ? "☑" : "☐";
          return `<span class="kid-pill">${checked} ${escapeHtml(getDisplayName(k))}</span>`;
        })
        .join(" ");
      return `<div class="weekly-row"><strong>${escapeHtml(item.title)}:</strong> ${kidBoxes || "<em>No kids listed</em>"}</div>`;
    })
    .join("");

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(householdName)} — ${escapeHtml(weekLabel)}</title>
<style>
  @page { size: letter landscape; margin: 0.35in; }
  * { box-sizing: border-box; }
  body {
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    color: #0f172a;
    background: #ffffff;
    margin: 0;
    padding: 12px;
  }
  .header {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    border-bottom: 2px solid #0f172a;
    padding-bottom: 6px;
    margin-bottom: 10px;
  }
  .header h1 { margin: 0; font-size: 18px; font-weight: 800; }
  .header .meta { font-size: 12px; font-weight: 700; color: #334155; }
  table {
    width: 100%;
    border-collapse: collapse;
    font-size: 11px;
    margin-bottom: 10px;
  }
  th, td {
    border: 1px solid #94a3b8;
    padding: 5px 6px;
    text-align: left;
    vertical-align: middle;
  }
  th {
    background: #f1f5f9;
    text-align: center;
    font-weight: 800;
    font-size: 11px;
  }
  th:first-child { text-align: left; width: 22%; }
  th .sub { font-weight: 600; font-size: 10px; color: #475569; }
  td.task { font-weight: 700; background: #f8fafc; }
  td.empty { background: #fafafa; }
  td.done { background: #ecfdf5; }
  .box { font-size: 13px; margin-right: 2px; }
  .who { font-weight: 700; }
  .footer-grid {
    display: grid;
    grid-template-columns: 2fr 1fr;
    gap: 10px;
    margin-top: 8px;
  }
  .panel {
    border: 1px solid #94a3b8;
    border-radius: 6px;
    padding: 8px 10px;
    background: #f8fafc;
  }
  .panel h3 {
    margin: 0 0 6px 0;
    font-size: 11px;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: #334155;
  }
  .weekly-row {
    font-size: 11px;
    margin-bottom: 4px;
    line-height: 1.5;
  }
  .kid-pill {
    display: inline-block;
    margin-right: 8px;
    font-weight: 600;
  }
  .signoff-line {
    margin-top: 18px;
    border-top: 1px solid #475569;
    padding-top: 4px;
    font-size: 10px;
    color: #475569;
  }
  .notes-panel {
    margin-top: 8px;
    border: 1px solid #94a3b8;
    border-radius: 6px;
    padding: 8px 10px;
    background: #ffffff;
  }
  .notes-panel h3 {
    margin: 0 0 6px 0;
    font-size: 11px;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: #334155;
  }
  .notes-text {
    font-size: 11px;
    color: #0f172a;
    white-space: pre-wrap;
    line-height: 1.5;
    margin-bottom: 6px;
  }
  .notes-line {
    border-bottom: 1px dashed #cbd5e1;
    height: 18px;
  }
  .print-btn-bar {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
    margin-bottom: 10px;
  }
  .print-btn-bar button {
    padding: 6px 14px;
    border-radius: 8px;
    border: 1px solid #0f172a;
    background: #0f172a;
    color: #fff;
    font-weight: 700;
    font-size: 12px;
    cursor: pointer;
  }
  @media print {
    .print-btn-bar { display: none !important; }
    body { padding: 0; }
  }
</style>
</head>
<body>
  <div class="header">
    <h1>${escapeHtml(householdName)} — Weekly Chore Schedule</h1>
    <div class="meta">Week of ${escapeHtml(weekLabel)}</div>
  </div>
  <table>
    <thead>
      <tr>
        <th>Chore / Task</th>
        ${dayHeaders}
      </tr>
    </thead>
    <tbody>
      ${bodyRows}
    </tbody>
  </table>
  <div class="footer-grid">
    <div class="panel">
      <h3>Weekly Personal Checklists (${presentKids.map(getDisplayName).map(escapeHtml).join(", ") || "Kids"})</h3>
      ${checklistRows}
    </div>
    <div class="panel">
      <h3>Sunday Parent Inspection &amp; Sign-Off</h3>
      <div style="font-size:11px;color:#334155;">Rooms inspected &amp; weekly chores verified:</div>
      <div class="signoff-line">Parent Signature &amp; Date</div>
    </div>
  </div>
  <div class="notes-panel">
    <h3>Weekly Notes &amp; Family Reminders</h3>
    ${weeklyNotes.trim() ? `<div class="notes-text">${escapeHtml(weeklyNotes.trim())}</div>` : ""}
    <div class="notes-line"></div>
    <div class="notes-line"></div>
    <div class="notes-line"></div>
  </div>
</body>
</html>`;
}

export async function triggerOnePageSchedulePrint(opts: PrintableScheduleOptions): Promise<boolean> {
  if (typeof window === "undefined") return false;
  const html = buildOnePageScheduleHtml(opts);
  const jobName = `${opts.householdName} - Week of ${opts.weekLabel}`;

  // 1. Native Android / iOS Capacitor: invoke native PrintManager / AirPrint directly (NEVER hijacks WebView or opens Chrome!)
  if (Capacitor.isNativePlatform()) {
    try {
      await NativePrint.printHtml({ html, jobName });
      return true;
    } catch (err) {
      console.warn("NativePrint failed:", err);
      return false;
    }
  }

  // 2. Desktop / Mobile Web Browser: open clean print popup or iframe
  const popup = window.open("", "_blank", "width=1100,height=780");
  if (popup) {
    popup.document.open();
    popup.document.write(html);
    popup.document.close();
    setTimeout(() => {
      try {
        popup.focus();
        popup.print();
      } catch {}
    }, 350);
    return true;
  }

  try {
    const existing = document.getElementById("chores-print-iframe");
    if (existing) existing.remove();
    const iframe = document.createElement("iframe");
    iframe.id = "chores-print-iframe";
    iframe.style.position = "fixed";
    iframe.style.right = "0";
    iframe.style.bottom = "0";
    iframe.style.width = "0";
    iframe.style.height = "0";
    iframe.style.border = "0";
    document.body.appendChild(iframe);
    const doc = iframe.contentWindow?.document;
    if (doc) {
      doc.open();
      doc.write(html);
      doc.close();
      setTimeout(() => {
        try {
          iframe.contentWindow?.focus();
          iframe.contentWindow?.print();
        } catch {
          window.print();
        }
      }, 350);
      return true;
    }
  } catch {}

  try {
    window.print();
    return true;
  } catch {
    return false;
  }
}
