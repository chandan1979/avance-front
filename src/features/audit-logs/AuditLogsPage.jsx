import { useEffect, useMemo, useState } from "react";
import { auditApi } from "../../shared/services/api";
import { isAdminRole } from "../../shared/utils/permissions";
import { useToastState } from "../../shared/components/Toast/toastHooks";
import "./AuditLogsPage.css";

const PAGE_SIZES = [10, 25, 50, 100];

const pretty = (value) => String(value ?? "").replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
const pick = (row, keys) => {
  for (const key of keys) {
    const value = row?.[key];
    if (value !== undefined && value !== null && value !== "") return value;
  }
  return "";
};

function formatTime(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleString(undefined, { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

// The list API may return slightly different field names; normalise them once here.
function normalizeLog(row, index) {
  const statusRaw = pick(row, ["status", "result", "outcome"]);
  const statusCode = pick(row, ["status_code"]);
  const success = row?.success ?? row?.is_success;
  let status = statusRaw ? String(statusRaw) : "";
  if (!status && success !== undefined && success !== "") status = success ? "success" : "failed";
  if (!status && statusCode) status = Number(statusCode) >= 400 ? "failed" : "success";
  const user = pick(row, ["actor_user_name", "actor_name", "user_name", "username", "actor_user_email", "actor_email", "user_email", "email", "user"]);
  const userId = pick(row, ["actor_user_id", "user_id", "actor_id"]);
  return {
    id: pick(row, ["audit_log_id", "audit_id", "log_id", "id"]) || index,
    time: pick(row, ["created_at", "timestamp", "datetime", "created_on", "time"]),
    user: typeof user === "object" ? pick(user, ["name", "email"]) : user,
    userId,
    action: pick(row, ["action"]),
    targetType: pick(row, ["target_type", "entity_type", "module"]),
    targetId: pick(row, ["target_id", "entity_id"]),
    ip: pick(row, ["ip_address", "ip", "client_ip"]),
    description: pick(row, ["description", "message", "details", "detail", "remarks"]),
    status,
    raw: row,
  };
}

function statusClass(status) {
  const value = String(status).toLowerCase();
  if (!value) return "neutral";
  if (/(fail|error|denied|invalid|reject)/.test(value)) return "failed";
  return "success";
}

function pageWindow(current, total) {
  const pages = new Set([1, total, current - 1, current, current + 1]);
  const list = [...pages].filter((p) => p >= 1 && p <= total).sort((a, b) => a - b);
  const out = [];
  list.forEach((p, i) => {
    if (i && p - list[i - 1] > 1) out.push("gap-" + p);
    out.push(p);
  });
  return out;
}

export default function AuditLogsPage({ Icon }) {
  // Audit logs are admin-only; the route guard already blocks others, this is a second safety net.
  const isAdmin = isAdminRole();

  const [options, setOptions] = useState({ targetTypes: [], actionsByType: {} });
  const [loadingOptions, setLoadingOptions] = useState(true);

  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [targetType, setTargetType] = useState("");
  const [action, setAction] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [limit, setLimit] = useState(25);
  const [page, setPage] = useState(1);

  const [logs, setLogs] = useState([]);
  const [pagination, setPagination] = useState({ total_count: 0, total_pages: 1, has_next: false, has_prev: false });
  const [loading, setLoading] = useState(true);
  const [, setError] = useToastState("error");
  const [loadFailed, setLoadFailed] = useState(false);
  const [expanded, setExpanded] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);

  // 1) Filter options API -> dependent dropdowns (Target type -> Action).
  useEffect(() => {
    if (!isAdmin) return undefined;
    const controller = new AbortController();
    (async () => {
      try {
        const response = await auditApi.getFilterOptions(controller.signal);
        const data = response?.data ?? response ?? {};
        setOptions({
          targetTypes: Array.isArray(data.target_types) ? data.target_types : [],
          actionsByType: data.actions_by_target_type && typeof data.actions_by_target_type === "object" ? data.actions_by_target_type : {},
        });
      } catch (loadError) {
        if (loadError.name !== "AbortError") setError(loadError.message || "Unable to load audit filter options.");
      } finally {
        if (!controller.signal.aborted) setLoadingOptions(false);
      }
    })();
    return () => controller.abort();
  }, [isAdmin, setError]);

  // Debounce the search box so we don't call the API on every keystroke.
  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch((current) => {
        const next = searchInput.trim();
        if (next !== current) setPage(1);
        return next;
      });
    }, 400);
    return () => clearTimeout(timer);
  }, [searchInput]);

  // 2) List API -> table rows + total count / pagination.
  useEffect(() => {
    if (!isAdmin) return undefined;
    const controller = new AbortController();
    (async () => {
      setLoading(true);
      setLoadFailed(false);
      setExpanded(null);
      try {
        const response = await auditApi.listLogs({
          limit, offset: (page - 1) * limit, search, startDate, endDate, targetType, action,
        }, controller.signal);
        const data = response?.data ?? response ?? {};
        const items = Array.isArray(data) ? data : data.items ?? data.logs ?? data.results ?? [];
        const rows = (Array.isArray(items) ? items : []).map(normalizeLog);
        const info = data.pagination ?? {};
        const total = Number(info.total_count ?? data.total_count ?? data.total ?? rows.length) || 0;
        setLogs(rows);
        setPagination({
          total_count: total,
          total_pages: Number(info.total_pages) || Math.max(1, Math.ceil(total / limit)),
          has_next: info.has_next ?? page * limit < total,
          has_prev: info.has_prev ?? page > 1,
        });
      } catch (loadError) {
        if (loadError.name !== "AbortError") {
          setLogs([]);
          setLoadFailed(true);
          setError(loadError.message || "Unable to load audit logs.");
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    })();
    return () => controller.abort();
  }, [isAdmin, limit, page, search, startDate, endDate, targetType, action, reloadKey, setError]);

  const actionChoices = useMemo(() => {
    if (targetType) return options.actionsByType[targetType] ?? [];
    return [...new Set(Object.values(options.actionsByType).flat())].sort();
  }, [options, targetType]);

  const hasFilters = Boolean(search || targetType || action || startDate || endDate);
  const clearFilters = () => {
    setSearchInput(""); setSearch(""); setTargetType(""); setAction(""); setStartDate(""); setEndDate(""); setPage(1);
  };
  const changeTargetType = (value) => { setTargetType(value); setAction(""); setPage(1); };
  const changeFilter = (setter) => (event) => { setter(event.target.value); setPage(1); };

  if (!isAdmin) {
    return <div className="audit-page"><div className="audit-card"><p className="audit-empty">Audit logs are available to administrators only.</p></div></div>;
  }

  const total = pagination.total_count;
  const from = total ? (page - 1) * limit + 1 : 0;
  const to = Math.min(page * limit, total);

  return (
    <div className="audit-page">
      <header className="audit-heading">
        <div><h1>Audit Logs</h1><p>Track every action performed across the platform.</p></div>
        <button type="button" className="audit-refresh" onClick={() => setReloadKey((k) => k + 1)} disabled={loading}>{loading ? "Refreshing..." : "Refresh"}</button>
      </header>

      <section className="audit-metrics" aria-label="Audit summary">
        <article><span><Icon name="file" size={19} /></span><div><small>Total matching logs</small><strong>{total.toLocaleString()}</strong></div></article>
        <article><span><Icon name="dashboard" size={19} /></span><div><small>Target types</small><strong>{options.targetTypes.length}</strong></div></article>
      </section>

      <section className="audit-card">
        <div className="audit-filters">
          <label className="audit-search"><Icon name="search" size={15} /><input value={searchInput} onChange={(event) => setSearchInput(event.target.value)} placeholder="Search by name & email..." aria-label="Search audit logs" /></label>
          <label className="audit-field"><span>Target type</span>
            <select value={targetType} onChange={(event) => changeTargetType(event.target.value)} disabled={loadingOptions} aria-label="Target type">
              <option value="">All target types</option>
              {options.targetTypes.map((type) => <option key={type} value={type}>{pretty(type)}</option>)}
            </select>
          </label>
          <label className="audit-field"><span>Action</span>
            <select value={action} onChange={changeFilter(setAction)} disabled={loadingOptions} aria-label="Action">
              <option value="">{targetType ? "All actions" : "All actions"}</option>
              {actionChoices.map((item) => <option key={item} value={item}>{pretty(item)}</option>)}
            </select>
          </label>
          <label className="audit-field"><span>From</span><input type="date" value={startDate} max={endDate || undefined} onChange={changeFilter(setStartDate)} aria-label="Start date" /></label>
          <label className="audit-field"><span>To</span><input type="date" value={endDate} min={startDate || undefined} onChange={changeFilter(setEndDate)} aria-label="End date" /></label>
          {hasFilters && <button type="button" className="audit-clear" onClick={clearFilters}>Clear</button>}
        </div>

        <div className="audit-table-wrap">
          <table className="audit-table">
            <thead><tr><th>Time</th><th>User</th><th>Target</th><th>Action</th><th>Status</th><th>Details</th><th aria-label="Expand" /></tr></thead>
            <tbody>
              {loading && <tr><td colSpan={7} className="audit-empty">Loading audit logs...</td></tr>}
              {!loading && loadFailed && <tr><td colSpan={7} className="audit-empty">Unable to load audit logs. <button type="button" className="audit-link" onClick={() => setReloadKey((k) => k + 1)}>Try again</button></td></tr>}
              {!loading && !loadFailed && !logs.length && <tr><td colSpan={7} className="audit-empty">{hasFilters ? "No audit logs match these filters." : "No audit logs recorded yet."}</td></tr>}
              {!loading && !loadFailed && logs.map((log) => {
                const open = expanded === log.id;
                return [
                  <tr key={log.id} className={open ? "open" : ""}>
                    <td className="audit-time">{formatTime(log.time)}</td>
                    <td>{log.user ? <strong>{String(log.user)}</strong> : log.userId ? <strong>User #{log.userId}</strong> : <span className="audit-muted">System</span>}{log.ip && <small>{log.ip}</small>}</td>
                    <td>{log.targetType ? <span className="audit-chip">{pretty(log.targetType)}</span> : "—"}{log.targetId !== "" && <small>ID: {String(log.targetId)}</small>}</td>
                    <td>{log.action ? pretty(log.action) : "—"}</td>
                    <td>{log.status ? <span className={`audit-status ${statusClass(log.status)}`}>● {pretty(log.status)}</span> : <span className="audit-muted">—</span>}</td>
                    <td className="audit-desc">{log.description ? String(log.description) : <span className="audit-muted">—</span>}</td>
                    <td><button type="button" className="audit-expand" aria-expanded={open} aria-label={open ? "Hide raw log" : "Show raw log"} onClick={() => setExpanded(open ? null : log.id)}>{open ? "−" : "+"}</button></td>
                  </tr>,
                  open && <tr key={`${log.id}-raw`} className="audit-raw-row"><td colSpan={7}><pre>{JSON.stringify(log.raw, null, 2)}</pre></td></tr>,
                ];
              })}
            </tbody>
          </table>
        </div>

        <footer className="audit-footer">
          <span>{total ? `Showing ${from}–${to} of ${total.toLocaleString()} logs` : "Showing 0 logs"}</span>
          <div className="audit-pager">
            <label>Rows <select value={limit} onChange={(event) => { setLimit(Number(event.target.value)); setPage(1); }} aria-label="Rows per page">{PAGE_SIZES.map((size) => <option key={size} value={size}>{size}</option>)}</select></label>
            <button type="button" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={!pagination.has_prev || loading}>Prev</button>
            {pageWindow(page, pagination.total_pages).map((item) => typeof item === "number"
              ? <button key={item} type="button" className={item === page ? "current" : ""} aria-current={item === page ? "page" : undefined} onClick={() => setPage(item)} disabled={loading}>{item}</button>
              : <span key={item} className="audit-gap">…</span>)}
            <button type="button" onClick={() => setPage((p) => p + 1)} disabled={!pagination.has_next || loading}>Next</button>
          </div>
        </footer>
      </section>
    </div>
  );
}
