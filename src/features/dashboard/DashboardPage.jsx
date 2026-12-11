import { canAccessPage } from "../../shared/utils/permissions";
import { Fragment, useEffect, useId, useRef, useState } from "react";
import { dashboardApi, userApi } from "../../shared/services/api";
import { currentUserId, getUser, saveUser, userInitial } from "../../shared/utils/session";
import { useToastState } from "../../shared/components/Toast/toastHooks";
import LogoutDialog from "../../shared/components/LogoutDialog/LogoutDialog";
import "./DashboardPage.css";

const formatDate = (value) => {
  if (!value) return "";
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(new Date(`${value}T00:00:00`));
};

const formatChartDate = (value) => {
  if (!value) return "";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return String(value);
  return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" }).format(parsed);
};

const numberValue = (...values) => {
  for (const value of values) {
    if (value === undefined || value === null || value === "") continue;
    const candidate = value && typeof value === "object" && !Array.isArray(value)
      ? value.count ?? value.value ?? value.total
      : value;
    if (candidate === undefined || candidate === null || candidate === "") continue;
    const number = Number(candidate);
    if (Number.isFinite(number)) return number;
  }
  return 0;
};

const listValue = (...values) => values.find(Array.isArray) || [];
const displayNumber = (value) => new Intl.NumberFormat("en-IN").format(numberValue(value));
const percentage = (value) => `${numberValue(value).toFixed(1)}%`;

const defaultDateRange = () => {
  const end = new Date();
  const start = new Date(end);
  start.setDate(start.getDate() - 7);
  const localDate = (date) => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  };
  return {
    start: localDate(start),
    startTime: "00:00:00",
    end: localDate(end),
    endTime: "23:59:59",
  };
};

const unwrapSummary = (response) => response?.data?.summary ?? response?.data ?? response?.summary ?? response ?? {};

const normalizeDailyRows = (value, countKeys = []) => {
  if (Array.isArray(value)) {
    return value.map((item, index) => ({
      raw: item,
      label: formatChartDate(item?.date ?? item?.day ?? item?.label ?? item?.call_date ?? index + 1),
      count: numberValue(...countKeys.map((key) => item?.[key]), item?.count, item?.value, item?.total),
    }));
  }
  if (value && typeof value === "object") {
    return Object.entries(value).map(([date, count]) => ({ raw: { date, count }, label: formatChartDate(date), count: numberValue(count) }));
  }
  return [];
};

const mergeDailySeries = (series) => {
  const rowsByDate = new Map();
  series.forEach(({ values, key }) => {
    if (!Array.isArray(values)) return;
    values.forEach((item) => {
      const date = String(item?.date ?? item?.day ?? item?.call_date ?? "").slice(0, 10);
      if (!date) return;
      const row = rowsByDate.get(date) ?? { date };
      row[key] = numberValue(item?.count, item?.value, item?.total);
      rowsByDate.set(date, row);
    });
  });
  return Array.from(rowsByDate.values()).sort((first, second) => first.date.localeCompare(second.date));
};

const buildPoints = (values, maximum) => values.map((value, index) => {
  const x = values.length === 1 ? 500 : (index / Math.max(values.length - 1, 1)) * 1000;
  const y = 100 - (numberValue(value) / Math.max(maximum, 1)) * 92;
  return `${x.toFixed(1)},${Math.max(4, Math.min(96, y)).toFixed(1)}`;
}).join(" ");

const prefersReducedMotion = () => typeof window !== "undefined" && Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);

// Animates a number from 0 up to `target` (ease-out). Restarts whenever the target changes or data (re)loads.
function useCountUp(target, { active = true, duration = 1400, delay = 0 } = {}) {
  const [value, setValue] = useState(0);
  const animate = active && target !== 0 && !prefersReducedMotion();
  useEffect(() => {
    if (!animate) return undefined;
    let frame = 0;
    let startedAt = null;
    const tick = (now) => {
      if (startedAt === null) startedAt = now;
      const progress = Math.min(1, (now - startedAt) / duration);
      setValue(target * (1 - Math.pow(1 - progress, 3)));
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    const timer = setTimeout(() => { frame = requestAnimationFrame(tick); }, delay);
    return () => { clearTimeout(timer); cancelAnimationFrame(frame); };
  }, [target, animate, duration, delay]);
  return active ? (animate ? value : target) : 0;
}

function CountUp({ value, active = true, duration, delay, percent = false }) {
  const animated = useCountUp(numberValue(value), { active, duration, delay });
  return percent ? percentage(animated) : displayNumber(Math.round(animated));
}

const iconProps = { width: 18, height: 18, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.9, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true };
const PlusIcon = () => <svg {...iconProps} strokeWidth={2.4}><path d="M12 5v14M5 12h14"/></svg>;
const CalendarIcon = () => <svg {...iconProps}><rect x="3" y="4.5" width="18" height="16.5" rx="3"/><path d="M8 2.5v4M16 2.5v4M3 10h18"/></svg>;
const ChevronIcon = ({ className }) => <svg {...iconProps} width={16} height={16} strokeWidth={2.4} className={className}><path d="m6 9 6 6 6-6"/></svg>;

const localDateString = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

export default function DashboardPage({ Icon, onNavigate, onLogout }) {
  const [initialRange] = useState(defaultDateRange);
  const today = initialRange.end;
  const [dateRangeOpen, setDateRangeOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [logoutOpen, setLogoutOpen] = useState(false);
  const [currentUser, setCurrentUser] = useState(getUser);
  useEffect(() => {
    // Sessions that started before user data was stored: load it once so the avatar and menu show the real user.
    const userId = currentUserId();
    if (currentUser || !userId) return undefined;
    const controller = new AbortController();
    userApi.getById(userId, controller.signal)
      .then((response) => {
        const user = response?.data ?? response;
        if (user && typeof user === "object") { saveUser(user); setCurrentUser(user); }
      })
      .catch(() => {});
    return () => controller.abort();
  }, [currentUser]);
  const [appliedRange, setAppliedRange] = useState(initialRange);
  const [draftRange, setDraftRange] = useState(initialRange);
  const [, setDateError] = useToastState("error");
  const [summary, setSummary] = useState({});
  const [summaryError, setSummaryError] = useToastState("error");
  const [loadingSummary, setLoadingSummary] = useState(true);
  const [hoveredOutcomeIndex, setHoveredOutcomeIndex] = useState(null);
  const [hoveredOutcomeNames, setHoveredOutcomeNames] = useState([]);
  const dateRangeRef = useRef(null);
  const outcomeChartRef = useRef(null);

  useEffect(() => {
    const controller = new AbortController();

    dashboardApi.getSummary(
      {
        startDate: appliedRange.start,
        startTime: appliedRange.startTime,
        endDate: appliedRange.end,
        endTime: appliedRange.endTime,
      },
      controller.signal,
    ).then((response) => {
      if (response?.success === false) throw new Error(response.message || "Unable to load dashboard summary.");
      setSummary(unwrapSummary(response));
    }).catch((error) => {
      if (error.name !== "AbortError") setSummaryError(error.message || "Unable to load dashboard summary.");
    }).finally(() => {
      if (!controller.signal.aborted) setLoadingSummary(false);
    });

    return () => controller.abort();
  }, [appliedRange, setSummaryError]);

  useEffect(() => {
    if (!dateRangeOpen) return undefined;

    const closeDateRangeOnOutsideClick = (event) => {
      if (dateRangeRef.current && !dateRangeRef.current.contains(event.target)) {
        setDraftRange(appliedRange);
        setDateError("");
        setDateRangeOpen(false);
      }
    };

    document.addEventListener("pointerdown", closeDateRangeOnOutsideClick);
    return () => document.removeEventListener("pointerdown", closeDateRangeOnOutsideClick);
  }, [dateRangeOpen, appliedRange, setDateError]);

  const togglePanel = (panel) => {
    setDateRangeOpen(panel === "date" ? !dateRangeOpen : false);
    setProfileOpen(panel === "profile" ? !profileOpen : false);
    setDateError("");
  };

  const applyPreset = (days) => {
    const end = new Date();
    const start = new Date(end);
    start.setDate(start.getDate() - days);
    const range = { start: localDateString(start), startTime: "00:00:00", end: localDateString(end), endTime: "23:59:59" };
    setDraftRange(range);
    setLoadingSummary(true);
    setSummaryError("");
    setAppliedRange(range);
    setDateError("");
    setDateRangeOpen(false);
  };

  const applyDateRange = () => {
    if (!draftRange.start || !draftRange.startTime || !draftRange.end || !draftRange.endTime) {
      setDateError("Select the start date, start time, end date, and end time.");
      return;
    }
    if (`${draftRange.start}T${draftRange.startTime}` > `${draftRange.end}T${draftRange.endTime}`) {
      setDateError("Start date and time cannot be after the end date and time.");
      return;
    }
    if (draftRange.end > today) {
      setDateError("End date cannot be in the future.");
      return;
    }
    setLoadingSummary(true);
    setSummaryError("");
    setAppliedRange(draftRange);
    setDateError("");
    setDateRangeOpen(false);
  };

  const leadCoverage = summary.all_time_lead_coverage ?? summary.lead_coverage ?? summary.leads ?? {};
  const callAttempts = summary.call_attempts ?? summary.attempts ?? {};
  const callOutcomes = summary.call_outcomes ?? summary.outcomes ?? {};

  const totalLeads = numberValue(leadCoverage.total_leads, summary.total_leads);
  const attemptedLeads = numberValue(leadCoverage.call_attempted?.count, leadCoverage.call_attempted, leadCoverage.called_leads, leadCoverage.attempted_leads, summary.call_attempted);
  const notCalledLeads = numberValue(leadCoverage.not_yet_called?.count, leadCoverage.not_yet_called, leadCoverage.not_called_leads, leadCoverage.uncalled_leads, summary.not_yet_called, totalLeads - attemptedLeads);
  const coveragePercent = numberValue(leadCoverage.call_attempted?.percentage, leadCoverage.call_attempted_percentage, leadCoverage.coverage_percentage, leadCoverage.attempted_percentage, totalLeads ? (attemptedLeads / totalLeads) * 100 : 0);
  const notCalledPercent = numberValue(leadCoverage.not_yet_called?.percentage, leadCoverage.not_yet_called_percentage, leadCoverage.not_called_percentage, totalLeads ? (notCalledLeads / totalLeads) * 100 : 0);

  const totalAttempts = numberValue(callAttempts.total_call_attempts_count, callAttempts.total_call_attempts, callAttempts.total_attempts, callAttempts.total, summary.total_call_attempts);
  const answered = numberValue(callAttempts.answered?.count, callAttempts.answered, callAttempts.answered_calls, summary.answered_calls);
  const attemptNoAnswer = numberValue(callAttempts.no_answer?.count, callAttempts.no_answer, callAttempts.no_answer_calls, summary.no_answer_calls);
  const attemptBusyFailed = numberValue(callAttempts.busy_failed?.count, callAttempts.busy_failed, callAttempts.busy_or_failed, callAttempts.failed_calls, summary.busy_failed_calls);
  const attemptOther = numberValue(callAttempts.other?.count, callAttempts.other, summary.other_call_attempts);
  const answeredPercent = numberValue(callAttempts.answered?.percentage, totalAttempts ? (answered / totalAttempts) * 100 : 0);
  const attemptNoAnswerPercent = numberValue(callAttempts.no_answer?.percentage, totalAttempts ? (attemptNoAnswer / totalAttempts) * 100 : 0);
  const attemptBusyFailedPercent = numberValue(callAttempts.busy_failed?.percentage, totalAttempts ? (attemptBusyFailed / totalAttempts) * 100 : 0);
  const attemptOtherPercent = numberValue(callAttempts.other?.percentage, totalAttempts ? (attemptOther / totalAttempts) * 100 : 0);

  const interested = numberValue(callOutcomes.interested?.count, callOutcomes.interested, callOutcomes.interested_count, summary.interested);
  const notInterested = numberValue(callOutcomes.not_interested?.count, callOutcomes.not_interested, callOutcomes.not_interested_count, summary.not_interested);
  const outcomeNoAnswer = numberValue(callOutcomes.no_answer?.count, callOutcomes.no_answer, callOutcomes.no_answer_count);
  const outcomeBusyFailed = numberValue(callOutcomes.busy_failed?.count, callOutcomes.busy_failed, callOutcomes.busy_or_failed, callOutcomes.failed);
  const outcomeOther = numberValue(callOutcomes.other?.count, callOutcomes.other);

  const attemptRows = normalizeDailyRows(
    callAttempts.daily_attempts ?? callAttempts.daily ?? callAttempts.by_date ?? callAttempts.chart_data ?? summary.daily_call_attempts ?? summary.call_attempts_by_date,
    ["call_attempts", "attempts", "total_attempts", "total_call_attempts"],
  );
  const combinedOutcomeRows = mergeDailySeries([
    { values: callOutcomes.daily_interested, key: "interested" },
    { values: callOutcomes.daily_not_interested, key: "not_interested" },
    { values: callOutcomes.daily_no_answer, key: "no_answer" },
    { values: callOutcomes.daily_busy_failed, key: "busy_failed" },
    { values: callOutcomes.daily_other, key: "other" },
  ]);
  const legacyOutcomeRows = listValue(
    callOutcomes.daily,
    callOutcomes.by_date,
    callOutcomes.chart_data,
    summary.daily_call_outcomes,
    summary.call_outcomes_by_date,
  );
  const apiOutcomeRows = combinedOutcomeRows.length ? combinedOutcomeRows : legacyOutcomeRows;
  const attemptSeries = [
    { name: "Answered", value: answered, percentage: answeredPercent, className: "answered", symbol: "☎", color: "#08a77a" },
    { name: "No answer", value: attemptNoAnswer, percentage: attemptNoAnswerPercent, className: "no-answer", symbol: "↗", color: "#e99000" },
    { name: "Busy / Failed", value: attemptBusyFailed, percentage: attemptBusyFailedPercent, className: "failed", symbol: "⌁", color: "#f02f51" },
    { name: "Other", value: attemptOther, percentage: attemptOtherPercent, className: "other", symbol: "…", color: "#7c6f9f" },
  ];
  const visibleAttemptSeries = attemptSeries.filter((item) => item.name !== "Other" || item.value > 0);
  const chartAttemptRows = attemptRows;
  const bars = chartAttemptRows.map((row) => row.count);
  const barLabels = chartAttemptRows.map((row) => row.label);
  const outcomeSeries = [
    { name: "Interested", value: interested, percentage: numberValue(callOutcomes.interested?.percentage), color: "#08a77a", keys: ["interested", "interested_count"] },
    { name: "Not interested", value: notInterested, percentage: numberValue(callOutcomes.not_interested?.percentage), color: "#6f7890", keys: ["not_interested", "not_interested_count"] },
    { name: "No answer", value: outcomeNoAnswer, percentage: numberValue(callOutcomes.no_answer?.percentage), color: "#e99000", keys: ["no_answer", "no_answer_count"] },
    { name: "Busy / Failed", value: outcomeBusyFailed, percentage: numberValue(callOutcomes.busy_failed?.percentage), color: "#f02f51", keys: ["busy_failed", "busy_or_failed", "failed"] },
    { name: "Other", value: outcomeOther, percentage: numberValue(callOutcomes.other?.percentage), color: "#7c6f9f", keys: ["other", "other_count"] },
  ];
  const visibleOutcomeSeries = outcomeSeries.filter((item) => item.name !== "Other" || item.value > 0);
  const outcomeRows = apiOutcomeRows;
  const chartLabels = outcomeRows.map((row) => formatChartDate(row.date ?? row.day ?? row.label));
  const trendValues = visibleOutcomeSeries.flatMap((line) => outcomeRows.map((row) => numberValue(...line.keys.map((key) => row?.[key]))));
  const trendMaximum = Math.max(1, ...trendValues);
  const hasOutcomeData = trendValues.some((value) => value > 0);
  const axisMaximum = Math.max(4, Math.ceil(trendMaximum / 4) * 4);
  const lines = visibleOutcomeSeries.map((line) => ({
    ...line,
    values: outcomeRows.map((row) => numberValue(...line.keys.map((key) => row?.[key]))),
    points: buildPoints(outcomeRows.map((row) => numberValue(...line.keys.map((key) => row?.[key]))), axisMaximum),
  }));
  const hoveredOutcomeValues = hoveredOutcomeIndex === null ? [] : lines
    .map((line) => ({ name: line.name, color: line.color, value: line.values[hoveredOutcomeIndex] }))
    .filter((item) => hoveredOutcomeNames.includes(item.name));
  const hoveredOutcomePosition = hoveredOutcomeIndex === null || outcomeRows.length < 2
    ? 50
    : 6 + (hoveredOutcomeIndex / (outcomeRows.length - 1)) * 92;
  const hoveredOutcomeSvgX = hoveredOutcomeIndex === null || outcomeRows.length < 2
    ? 500
    : (hoveredOutcomeIndex / (outcomeRows.length - 1)) * 1000;
  const barMaximum = Math.max(1, ...bars);
  const barTickCount = Math.min(4, barMaximum + 1);
  const barAxisLabels = Array.from({ length: barTickCount }, (_, index) => {
    if (index === barTickCount - 1) return 0;
    return Math.round(barMaximum * (1 - index / (barTickCount - 1)));
  });
  const responseStartDate = String(summary.start_date || "").slice(0, 10);
  const responseEndDate = String(summary.end_date || "").slice(0, 10);
  const displayedStartDate = responseStartDate || appliedRange.start;
  const displayedEndDate = responseEndDate || appliedRange.end;
  const dataAvailable = !loadingSummary && !summaryError;
  const chartId = useId().replace(/:/g, "");
  const donutPercent = useCountUp(Math.min(100, coveragePercent), { active: dataAvailable, duration: 1800, delay: 250 });
  const rangeDays = Math.max(0, Math.round((new Date(`${displayedEndDate}T00:00:00`) - new Date(`${displayedStartDate}T00:00:00`)) / 86400000));
  const rangeCaption = displayedEndDate === today
    ? (rangeDays === 0 ? "Call metrics: today" : `Call metrics: last ${rangeDays} days`)
    : `Call metrics: ${rangeDays + 1} days selected`;

  const updateOutcomeHover = (event) => {
    const svg = outcomeChartRef.current?.querySelector("svg");
    if (!hasOutcomeData) {
      setHoveredOutcomeIndex(null);
      setHoveredOutcomeNames([]);
      return;
    }
    if (!svg || !outcomeRows.length) return;
    const bounds = svg.getBoundingClientRect();
    const relativeX = Math.max(0, Math.min(bounds.width, event.clientX - bounds.left));
    const index = outcomeRows.length === 1
      ? 0
      : Math.round((relativeX / Math.max(bounds.width, 1)) * (outcomeRows.length - 1));
    const pointerY = Math.max(0, Math.min(100, ((event.clientY - bounds.top) / Math.max(bounds.height, 1)) * 100));
    const distances = lines.map((line) => {
      const value = line.values[index];
      const pointY = Math.max(4, Math.min(96, 100 - (value / Math.max(axisMaximum, 1)) * 92));
      return { name: line.name, distance: Math.abs(pointerY - pointY), pointY };
    });
    const nearestDistance = Math.min(...distances.map((item) => item.distance));
    if (nearestDistance > 13) {
      setHoveredOutcomeIndex(null);
      setHoveredOutcomeNames([]);
      return;
    }
    const nearestPointY = distances.find((item) => item.distance === nearestDistance)?.pointY;
    setHoveredOutcomeIndex(index);
    setHoveredOutcomeNames(distances.filter((item) => Math.abs(item.pointY - nearestPointY) < 0.5).map((item) => item.name));
  };

  return <div className="overview-page">
    <header className="overview-header">
      <div className="overview-title"><h1>Dashboard</h1><p>Welcome back. Here's what's happening with your AI calling.</p></div>
      <div className="overview-actions">
        {canAccessPage("batch-details") && <button className="start-batch" type="button" onClick={() => onNavigate("batch-details")}><PlusIcon/><span>Start a call batch</span></button>}
        <div className="overview-action-wrap date-range-wrap" ref={dateRangeRef}>
          <button className={`date-range${dateRangeOpen ? " open" : ""}`} type="button" aria-haspopup="dialog" aria-expanded={dateRangeOpen} onClick={() => togglePanel("date")}>
            <CalendarIcon/>
            <span className="date-range-text">{formatDate(displayedStartDate)} – {formatDate(displayedEndDate)}</span>
            <ChevronIcon className="date-range-chevron"/>
          </button>
          <small className="date-range-caption">{rangeCaption}</small>
          {dateRangeOpen && <div className="dashboard-popover date-popover" role="dialog" aria-label="Select dashboard date range">
            <div className="date-presets" role="group" aria-label="Quick ranges">
              {[["Today", 0], ["Last 7 days", 7], ["Last 30 days", 30], ["Last 60 days", 60]].map(([label, days]) => <button key={label} type="button" className="date-preset" onClick={() => applyPreset(days)}>{label}</button>)}
            </div>
            <strong>Custom range</strong>
            <div className="dashboard-date-time-grid">
              <label>Start date<input type="date" value={draftRange.start} max={today} onChange={(event) => { setDraftRange((range) => ({ ...range, start: event.target.value })); setDateError(""); }}/></label>
              <label>Start time<input type="time" step="1" value={draftRange.startTime} onChange={(event) => { setDraftRange((range) => ({ ...range, startTime: event.target.value })); setDateError(""); }}/></label>
              <label>End date<input type="date" value={draftRange.end} min={draftRange.start || undefined} max={today} onChange={(event) => { setDraftRange((range) => ({ ...range, end: event.target.value })); setDateError(""); }}/></label>
              <label>End time<input type="time" step="1" value={draftRange.endTime} onChange={(event) => { setDraftRange((range) => ({ ...range, endTime: event.target.value })); setDateError(""); }}/></label>
            </div>
            <div className="dashboard-popover-actions"><button type="button" onClick={() => { setDraftRange(appliedRange); setDateRangeOpen(false); setDateError(""); }}>Cancel</button><button className="apply" type="button" onClick={applyDateRange}>Apply</button></div>
          </div>}
        </div>
        <div className="overview-action-wrap icon-action-wrap">
          <button className="overview-avatar" type="button" aria-label="Open profile menu" aria-expanded={profileOpen} onClick={() => togglePanel("profile")}>{userInitial(currentUser)}</button>
          {profileOpen && <div className="dashboard-popover compact-popover profile-popover"><strong>{currentUser?.user_name || "User"}</strong><span>{currentUser?.role_name || ""}</span><button type="button" onClick={() => { setProfileOpen(false); onNavigate("profile"); }}>Profile</button><button type="button" onClick={() => { setProfileOpen(false); onNavigate("settings"); }}>Change password</button><button type="button" className="profile-logout" onClick={() => { setProfileOpen(false); setLogoutOpen(true); }}>Logout</button></div>}
        </div>
      </div>
    </header>
    {loadingSummary && <p className="dashboard-data-message" role="status">Loading dashboard summary...</p>}
    <div className="overview-top-grid">
      <section className="overview-card lc-card"><header className="lc-head"><span className="lc-head-icon"><Icon name="users" size={26}/></span><i className="lc-head-divider"/><div><h2>All-time lead coverage</h2><p>Unique leads and call coverage across your database.</p></div><svg className="lc-head-chart" viewBox="0 0 48 48" aria-hidden="true"><path pathLength="1" d="M5 24C16 22 26 15 38 6" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round"/><path pathLength="1" d="M29 5h10v10" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round"/><rect x="5" y="31" width="9" height="13" rx="2" fill="currentColor"/><rect x="19" y="25" width="9" height="19" rx="2" fill="currentColor"/><rect x="33" y="19" width="9" height="25" rx="2" fill="currentColor"/></svg></header><div className="lc-body"><div className="lc-left"><div className="lc-total-row"><span className="lc-total-icon"><Icon name="phone" size={22}/></span><span className="lc-total-label">Total leads</span></div><strong className="lc-total-value"><CountUp value={totalLeads} active={dataAvailable} delay={150}/></strong><div className="lc-info"><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="#93602f"/><path d="m7 12.5 3.2 3.2L17 9" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"/></svg><span><strong>Call attempted</strong><small>Unique leads with at least one call attempt</small></span></div></div><div className="lc-donut" style={{ background: `conic-gradient(#93602f 0 ${donutPercent}%, #ead8c8 ${donutPercent}% 100%)` }}><div><strong>{percentage(donutPercent)}</strong><small>Call attempted</small><svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="#93602f"/><path d="m7 12.5 3.2 3.2L17 9" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"/></svg></div></div></div><div className="lc-tiles"><div className="lc-tile attempted"><span className="lc-tile-icon"><Icon name="phone" size={18}/></span><span className="lc-tile-label">Call attempted</span><p><strong><CountUp value={attemptedLeads} active={dataAvailable} delay={900}/></strong><small>(<CountUp percent value={coveragePercent} active={dataAvailable} delay={900}/>)</small></p></div><div className="lc-tile pending"><span className="lc-tile-icon"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.8 19.8 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.12 4.18 2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.12.9.33 1.78.62 2.63"/><path d="m16 2 6 6M22 2l-6 6"/></svg></span><span className="lc-tile-label">Not yet called</span><p><strong><CountUp value={notCalledLeads} active={dataAvailable} delay={1050}/></strong><small>(<CountUp percent value={notCalledPercent} active={dataAvailable} delay={1050}/>)</small></p></div></div></section>
      <section className="overview-card attempts-card"><div className="overview-card-title attempts-title"><span className="title-icon"><Icon name="phone" size={19}/></span><div><h2>Call attempts</h2><p>Total AI call attempts, including retries.</p></div><div className="total-attempts"><small>Total call attempts</small><strong><CountUp value={totalAttempts} active={dataAvailable} delay={300}/></strong><span>Includes retries</span></div></div><div className={`bar-visual${bars.length > 10 ? " bars-many" : ""}${bars.length > 20 ? " bars-dense" : ""}`}><div className="bar-y-labels" aria-hidden="true">{barAxisLabels.map((label, index)=><span key={`${label}-${index}`}>{displayNumber(label)}</span>)}</div>{dataAvailable && bars.length ? bars.map((bar,index)=><div className="bar-column" key={`${barLabels[index]}-${index}`}><b style={{"--i":index}}><CountUp value={bar} active={dataAvailable} duration={900} delay={250 + index * 45}/></b><i style={{height:`${bar ? Math.max(8,(bar/barMaximum)*100) : 0}%`,"--i":index}} className={index >= Math.max(0, bars.length - 2) ? "light" : ""}/><span>{barLabels[index]}</span></div>) : <span className="dashboard-empty-chart">{loadingSummary ? "Loading call attempts…" : summaryError ? "Call attempts are unavailable." : "No daily call attempts for this period."}</span>}</div><div className="attempt-summary" style={{"--summary-count":visibleAttemptSeries.length}}>{visibleAttemptSeries.map((item,index)=><div className={item.className} key={item.name} style={{"--i":index}}><span>{item.symbol}</span><p><strong><CountUp value={item.value} active={dataAvailable} delay={900 + index * 110}/></strong><small>{item.name}</small></p></div>)}</div></section>
    </div>
    <section className="overview-card outcomes-card"><div className="overview-card-title outcomes-title"><span className="title-icon"><Icon name="chart" size={19}/></span><div><h2>Call outcomes</h2><p>Selected period &middot; all call attempts</p></div><span>Answered = Interested + Not interested</span></div>{dataAvailable ? <div className="line-chart" ref={outcomeChartRef} onPointerMove={updateOutcomeHover} onPointerLeave={() => { setHoveredOutcomeIndex(null); setHoveredOutcomeNames([]); }}><div className="y-labels" aria-hidden="true">{[axisMaximum, axisMaximum * .75, axisMaximum * .5, axisMaximum * .25, 0].map((label, index) => <span key={`${label}-${index}`} style={{ top: `${index * 25}%` }}>{displayNumber(label)}</span>)}</div><svg viewBox="0 0 1000 100" preserveAspectRatio="none">{[0,25,50,75,100].map(y=><line key={y} x1="0" y1={y} x2="1000" y2={y} stroke="#dfe7f1"/>)}{hasOutcomeData && lines.map((line, lineIndex)=>{const clipId=`${chartId}-clip-${lineIndex}`;const duration=1.5+lineIndex*0.25;const delay=0.35+lineIndex*0.2;const pts=line.points.split(" ").filter(Boolean);return <Fragment key={line.name}><defs><clipPath id={clipId} clipPathUnits="userSpaceOnUse"><rect className="line-reveal" x="-10" y="-10" width="1020" height="120" style={{animationDuration:`${duration}s`,animationDelay:`${delay}s`}}/></clipPath></defs><polyline points={line.points} fill="none" stroke={line.color} strokeWidth="2" vectorEffect="non-scaling-stroke" clipPath={`url(#${clipId})`}/>{pts.map((point,pointIndex)=>{const [cx,cy]=point.split(",");const reach=(Number(cx)+10)/1020;return <circle className="line-dot" key={`${line.name}-${point}-${pointIndex}`} cx={cx} cy={cy} r="3" fill={line.color} style={{animationDelay:`${delay+reach*duration}s`}}/>;})}</Fragment>;})}{hasOutcomeData && hoveredOutcomeIndex !== null && <Fragment><line className="outcome-hover-guide" x1={hoveredOutcomeSvgX} y1="0" x2={hoveredOutcomeSvgX} y2="100"/>{lines.filter(line=>hoveredOutcomeNames.includes(line.name)).map(line=>{const value=line.values[hoveredOutcomeIndex];const cy=Math.max(4,Math.min(96,100-(value/Math.max(axisMaximum,1))*92));return <circle className="outcome-active-point" key={`active-${line.name}`} cx={hoveredOutcomeSvgX} cy={cy} r="5" fill={line.color}/>;})}</Fragment>}</svg>{!hasOutcomeData && <div className="outcome-empty">No call outcomes for this period</div>}{hasOutcomeData && hoveredOutcomeIndex !== null && <div className={`outcome-tooltip${hoveredOutcomeIndex > (outcomeRows.length - 1) / 2 ? " place-left" : " place-right"}`} style={{left:`${hoveredOutcomePosition}%`}} role="tooltip"><strong>{chartLabels[hoveredOutcomeIndex]}</strong>{hoveredOutcomeValues.map(item=><span key={item.name}><i style={{background:item.color}}/>{item.name}<b>{displayNumber(item.value)}</b></span>)}</div>}<div className="x-labels">{chartLabels.map((day, index)=><span key={`${day}-${index}`} style={{ left: chartLabels.length < 2 ? "50%" : `${(index / (chartLabels.length - 1)) * 100}%` }}>{day}</span>)}</div></div> : <div className="dashboard-empty-line-chart">{loadingSummary ? "Loading call outcomes…" : "Call outcomes are unavailable."}</div>}<div className="outcome-summary" style={{"--summary-count":visibleOutcomeSeries.length}}>{visibleOutcomeSeries.map((line,index)=><div key={line.name} style={{"--outcome-color":line.color,"--i":index}}><span/><p><small>{line.name}</small><strong><CountUp value={line.value} active={dataAvailable} delay={1100 + index * 110}/></strong></p></div>)}</div></section>
    <LogoutDialog open={logoutOpen} onClose={() => setLogoutOpen(false)} onConfirm={onLogout} />
  </div>;
}
