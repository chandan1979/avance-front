import { useEffect, useRef, useState } from "react";
import { dashboardApi } from "../../shared/services/api";
import { downloadCsv } from "../../shared/utils/downloadCsv";
import "./ReportsPage.css";

const REPORT_PAGE_SIZE = 10;

const DAILY_COLUMNS = [
  { label: "Attempts", series: "daily_attempts", group: "call_attempts" },
  { label: "Answered", series: "daily_answered", group: "call_attempts" },
  { label: "No answer", series: "daily_no_answer", group: "call_attempts" },
  { label: "Busy / failed", series: "daily_busy_failed", group: "call_attempts" },
  { label: "Interested", series: "daily_interested", group: "call_outcomes" },
  { label: "Not interested", series: "daily_not_interested", group: "call_outcomes" },
];

const displayCount = (count) => Number.isFinite(count) ? count.toLocaleString() : "—";

function dailyReportRows(report) {
  const seriesByDate = DAILY_COLUMNS.map(({ group, series }) =>
    new Map((report?.[group]?.[series] ?? []).map(({ date, count }) => [date, count])),
  );
  return [...seriesByDate[0].keys()].sort().map((date) => ({
    date,
    counts: seriesByDate.map((series) => series.get(date)),
  }));
}

function reportRange(days) {
  if (days === 7) return {};
  const end = new Date();
  const start = new Date(end);
  start.setUTCDate(start.getUTCDate() - days + 1);
  return { startDate: start.toISOString().slice(0, 10), endDate: end.toISOString().slice(0, 10) };
}

export default function ReportsPage() {
  const [days, setDays] = useState(7);
  const [report, setReport] = useState(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [page, setPage] = useState(1);
  const tableScroll = useRef(null);

  useEffect(() => {
    const controller = new AbortController();
    dashboardApi.getSummary(reportRange(days), controller.signal).then((response) => {
      if (!controller.signal.aborted) setReport(response.data ?? response);
    }).catch((failure) => {
      if (!controller.signal.aborted) setError(failure.message || "Unable to load the report.");
    });
    return () => controller.abort();
  }, [days, attempt]);

  const attempts = report?.call_attempts;
  const outcomes = report?.call_outcomes;
  const total = attempts?.total_call_attempts_count;
  const answered = attempts?.answered?.count;
  const answerRate = total > 0 && Number.isFinite(answered)
    ? `${((answered / total) * 100).toFixed(1)}%`
    : "—";
  const daily = dailyReportRows(report);
  const pageCount = Math.max(1, Math.ceil(daily.length / REPORT_PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const firstRow = (currentPage - 1) * REPORT_PAGE_SIZE;
  const visibleRows = daily.slice(firstRow, firstRow + REPORT_PAGE_SIZE);
  const metrics = [
    ["Total attempts", displayCount(total)],
    ["Answered", displayCount(answered)],
    ["Answer rate", answerRate],
    ["No answer", displayCount(attempts?.no_answer?.count)],
    ["Busy / failed", displayCount(attempts?.busy_failed?.count)],
    ["Interested", displayCount(outcomes?.interested?.count)],
    ["Not interested", displayCount(outcomes?.not_interested?.count)],
  ];

  function changePeriod(event) {
    setReport(null);
    setError("");
    setPage(1);
    setDays(Number(event.target.value));
  }

  function changePage(nextPage) {
    setPage(nextPage);
    if (tableScroll.current) tableScroll.current.scrollTop = 0;
  }

  function exportReport() {
    downloadCsv(
      "daily-call-attempts.csv",
      ["Date", ...DAILY_COLUMNS.map(({ label }) => label)],
      daily.map(({ date, counts }) => [date, ...counts]),
    );
  }

  return (
    <div className="reports-page">
      <header className="leads-heading">
        <div><h1>Reports</h1><p>Call attempts and outcomes for the selected period.</p></div>
        <div className="report-actions">
          <select aria-label="Report period" value={days} onChange={changePeriod}>
            <option value={7}>Last 7 days</option>
            <option value={30}>Last 30 days</option>
            <option value={60}>Last 60 days</option>
          </select>
          <button type="button" onClick={exportReport} disabled={!daily.length}>Export daily calls</button>
        </div>
      </header>
      {error && <p role="alert">{error} <button type="button" onClick={() => { setError(""); setAttempt((value) => value + 1); }}>Retry</button></p>}
      {!report && !error && <p role="status">Loading report…</p>}
      {report && (
        <>
          <section className="report-metrics" aria-label="Call report summary">
            {metrics.map(([name, value]) => (
              <article key={name}><span>{name}</span><strong>{value}</strong></article>
            ))}
          </section>
          <section className="report-card report-daily" aria-labelledby="daily-call-report-title">
            <h2 id="daily-call-report-title">Daily call breakdown</h2>
            <div className="report-daily-scroll" ref={tableScroll} tabIndex={0} role="region" aria-label="Daily call data">
              <table>
                <thead>
                  <tr><th scope="col">Date</th>{DAILY_COLUMNS.map(({ label }) => <th scope="col" key={label}>{label}</th>)}</tr>
                </thead>
                <tbody>
                  {visibleRows.map(({ date, counts }) => (
                    <tr key={date}>
                      <th scope="row"><time dateTime={date}>{date}</time></th>
                      {DAILY_COLUMNS.map(({ series }, index) => <td key={series}>{displayCount(counts[index])}</td>)}
                    </tr>
                  ))}
                  {!daily.length && <tr><td colSpan={DAILY_COLUMNS.length + 1}>No daily call attempt data for this period.</td></tr>}
                </tbody>
              </table>
            </div>
            <nav className="report-pagination" aria-label="Daily report pagination">
              <p role="status">
                {daily.length
                  ? `${firstRow + 1}–${firstRow + visibleRows.length} of ${daily.length} days`
                  : "0 days"}
              </p>
              <div className="report-pagination-controls">
                <button type="button" disabled={currentPage === 1} onClick={() => changePage(currentPage - 1)}>
                  Previous
                </button>
                <button type="button" disabled={currentPage === pageCount} onClick={() => changePage(currentPage + 1)}>
                  Next
                </button>
              </div>
            </nav>
          </section>
        </>
      )}
    </div>
  );
}
