import { useEffect, useState } from "react";
import { leadsApi, lookupApi } from "../../shared/services/api";
import ProjectSelect from "../../shared/components/ProjectSelect";
import useActivePropertyProjects from "../../shared/hooks/useActivePropertyProjects";
import "./LeadsPage.css";
import { useToastState } from "../../shared/components/Toast/toastHooks";

const OUTCOME_LABELS = new Map([
  ["INTERESTED", "Interested"],
  ["NOT_INTERESTED", "Not interested"],
  ["NO_RESPONSE", "No response"],
]);
const FOLLOW_UP_CODES = new Set(["FOLLOWUP", "FOLLOWUPS", "AGENTFOLLOWUP", "AGENTFALLOWUP"]);

const getLookupOptions = (response) => {
  const options = [];
  const seen = new Set();
  const visit = (value) => {
    if (Array.isArray(value)) return value.forEach(visit);
    if (!value || typeof value !== "object") return;
    const id = Number(value.lookup_id ?? value.status_id ?? value.lookup_value_id ?? value.value_id ?? value.id);
    const code = String(value.lookup_code ?? value.code ?? value.status_code ?? value.lookup_value ?? value.value ?? "")
      .trim().toUpperCase().replace(/[\s-]+/g, "_");
    const label = OUTCOME_LABELS.get(code) ??
      String(value.lookup_name ?? value.lookup_value_name ?? value.display_value ?? value.label ?? value.name ?? value.description ?? code).trim();
    if (Number.isSafeInteger(id) && id > 0 && code && label && !seen.has(id)) {
      seen.add(id);
      options.push({ code, label, id });
    }
    Object.values(value).forEach(visit);
  };
  visit(response?.data ?? response);
  return options;
};

const getLeadRows = (response) => {
  const payload = response?.data ?? response;
  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload?.leads)) return payload.leads;
  if (payload?.leads && Array.isArray(payload.leads.items)) return payload.leads.items;
  return payload?.leads?.items ?? payload?.items ?? payload?.results ?? payload?.data ?? [];
};

const getLeadCounts = (response) => {
  const payload = response?.data ?? response;
  const counts = payload?.counts ?? {};
  return {
    all_leads: Number(counts.all_leads ?? payload?.all_leads ?? payload?.leads?.all_leads ?? payload?.items?.all_leads ?? payload?.total_leads ?? 0),
    not_yet_called: Number(counts.not_yet_called ?? payload?.not_yet_called ?? payload?.leads?.not_yet_called ?? payload?.items?.not_yet_called ?? 0),
    interested: Number(counts.interested ?? payload?.interested ?? payload?.leads?.interested ?? payload?.items?.interested ?? 0),
    no_response: counts.no_response != null || counts.no_responses != null ? Number(counts.no_response ?? counts.no_responses) : null,
    follow_ups: Number(counts.follow_ups ?? payload?.follow_ups ?? payload?.leads?.follow_ups ?? payload?.items?.follow_ups ?? 0),
  };
};

export default function LeadsPage({ Icon }) {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [statusOptions, setStatusOptions] = useState([]);
  const [statusesLoading, setStatusesLoading] = useState(true);
  const [, setStatusesError] = useToastState("error");
  const [leads, setLeads] = useState([]);
  const [searchError, setSearchError] = useToastState("error");
  const [totalLeadCount, setTotalLeadCount] = useState(0);
  const [apiLeadCounts, setApiLeadCounts] = useState({ all_leads: 0, not_yet_called: 0, interested: 0, follow_ups: 0, no_response: null });
  const [page, setPage] = useState(1);
  const { projects, error: projectsError } = useActivePropertyProjects();
  const [projectId, setProjectId] = useState("");
  const pageSize = 20;
  const totalPages = Math.ceil(totalLeadCount / pageSize);
  const safePage = Math.min(page, Math.max(totalPages, 1));
  const start = leads.length ? (safePage - 1) * pageSize + 1 : 0;
  const end = Math.min(safePage * pageSize, totalLeadCount);
  // Counts always come from the unfiltered "All" response so they do not change when a tab is selected.
  const leadCounts = {
    total: apiLeadCounts.all_leads,
    notCalled: apiLeadCounts.not_yet_called,
    interested: apiLeadCounts.interested,
    followUps: apiLeadCounts.follow_ups,
    noResponse: apiLeadCounts.no_response,
  };
  const statusById = new Map(statusOptions.map((option) => [option.id, option]));
  const statusId = statusOptions.find((option) => option.code === status)?.id;
  const noResponseCode = statusOptions.find((option) => option.code === "NO_RESPONSE")?.code;
  const followUpCode = statusOptions.find((option) => FOLLOW_UP_CODES.has(option.code.replaceAll("_", "")))?.code;
  const tabs = [
    ["", "All leads", leadCounts.total],
    [noResponseCode, "No response", leadCounts.noResponse],
    [followUpCode, "Follow-ups", leadCounts.followUps],
  ];
  const setStatusFilter = (code) => {
    setStatus(code);
    setPage(1);
  };

  useEffect(() => {
    const search = query.trim();
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setSearchError("");
      try {
        const filters = { search, limit: pageSize, page, status_id: statusId };
        const response = projectId
          ? await leadsApi.searchLeads({ ...filters, property_project_id: projectId }, controller.signal)
          : await leadsApi.listAllLeads(filters, controller.signal);
        if (controller.signal.aborted) return;
        const rows = getLeadRows(response);
        setLeads(Array.isArray(rows) ? rows : []);
        const payload = response?.data ?? response;
        const leadsPayload = payload?.leads ?? payload;
        setTotalLeadCount(Number(leadsPayload?.pagination?.total_count ?? payload?.pagination?.total_count ?? payload?.total_count ?? payload?.count ?? (Array.isArray(rows) ? rows.length : 0)));
        // Only the unfiltered list (All tab, no search) carries the real totals; other responses reflect the filter.
        if (!search && !statusId && !projectId) setApiLeadCounts(getLeadCounts(response));
      } catch (error) {
        if (!controller.signal.aborted) {
          setLeads([]);
          setSearchError(error.message || "Unable to search leads.");
        }
      }
    }, search ? 350 : 0);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query, page, statusId, projectId, setSearchError]);

  useEffect(() => {
    const controller = new AbortController();
    setStatusesError("");
    lookupApi.fetchValues("LEAD_STATUS", controller.signal).then((response) => {
      if (!controller.signal.aborted) setStatusOptions(getLookupOptions(response));
    }).catch((error) => {
      if (error.name !== "AbortError") setStatusesError(error.message || "Unable to load lead statuses.");
    }).finally(() => {
      if (!controller.signal.aborted) setStatusesLoading(false);
    });
    return () => controller.abort();
  }, [setStatusesError]);

  return <div className="leads-page">
    <header className="leads-heading"><div><h1>Leads</h1><p>Manage prospects and plan your next conversation.</p></div></header>
    <section className="lead-metrics">
      <article className="lead-summary-card total"><span className="lead-summary-icon"><Icon name="users" size={21}/></span><div><span>Total leads</span><strong>{leadCounts.total.toLocaleString()}</strong><small>Unique leads in your database.</small></div></article>
      <article className="lead-summary-card uncalled"><span className="lead-summary-icon"><Icon name="phone" size={21}/></span><div><span>Not yet called</span><strong>{leadCounts.notCalled.toLocaleString()}</strong><small>Leads with no call attempt yet.</small></div></article>
      <article className="lead-summary-card interested"><span className="lead-summary-icon"><Icon name="chart" size={21}/></span><div><span>Interested</span><strong>{leadCounts.interested.toLocaleString()}</strong><small>Leads with latest outcome: Interested.</small></div></article>
      <article className="lead-summary-card followups"><span className="lead-summary-icon">□</span><div><span>Follow-ups Count</span><strong>{leadCounts.followUps.toLocaleString()}</strong><small>Leads with a follow-up scheduled today or overdue.</small></div></article>
    </section>
    <section className="leads-card">
      <div className="lead-tabs">
        {tabs.map(([code, label, count]) => <button key={label} type="button" className={status === code ? "active" : ""}
          aria-pressed={status === code} disabled={code == null} onClick={() => setStatusFilter(code)}>
          {label}{count != null && <> <span>({count})</span></>}
        </button>)}
      </div>
      <div className="leads-toolbar reference-toolbar"><div className="lead-tools"><label><Icon name="search" size={15}/><input value={query} onChange={(event) => { setQuery(event.target.value); setPage(1); }} placeholder="Search name or phone..."/></label>
        <select value={status} onChange={(event) => setStatusFilter(event.target.value)}
          aria-label="Lead status" disabled={!statusOptions.length}>
          <option value="">{statusesLoading ? "Loading statuses…" : statusOptions.length ? "All statuses" : "No statuses available"}</option>
          {statusOptions.map((option) => <option key={option.id} value={option.code}>{option.label}</option>)}
        </select>
        <ProjectSelect label="Property Project filter" value={projectId} projects={projects} error={projectsError}
          onChange={(id) => { setProjectId(id); setPage(1); }} />
        {(projectId || query || status) && <button className="clear-lead-filters" type="button" onClick={() => {
          setQuery("");
          setProjectId("");
          setStatusFilter("");
        }}>Clear filters</button>}</div></div>
      <div className="leads-table-wrap">
        <table className="leads-table">
          <colgroup>
            <col className="lead-col-batch" />
            <col className="lead-col-customer" />
            <col className="lead-col-project" />
            <col className="lead-col-amount" />
            <col className="lead-col-status" />
            <col className="lead-col-handoff" />
            <col className="lead-col-agent" />
            <col className="lead-col-notes" />
          </colgroup>
          <thead><tr>
            <th>Batch</th><th>Customer Details</th><th className="lead-centered">Property Project</th>
            <th className="lead-centered">Requested Amount</th><th className="lead-centered">Lead Status</th><th className="lead-centered">CRM Handoff</th>
            <th className="lead-centered">Assigned Agent</th><th>Notes</th>
          </tr></thead>
          <tbody>
            {!searchError && leads.map((lead) => {
              const leadStatus = statusById.get(Number(lead.status_id));
              const statusLabel = lead.status_code ?? leadStatus?.label ?? lead.status_name ?? lead.status ?? "—";
              const outcomeCode = OUTCOME_LABELS.has(leadStatus?.code) ? leadStatus.code : null;
              return <tr key={lead.lead_id}>
                <td>{lead.batch_name ?? lead.batch ?? "—"}</td>
                <td>
                  <div className="lead-customer-details">
                    <div>
                      <strong>{lead.customer_code ?? lead.customer_id ?? lead.customer_number ?? "—"}</strong>
                      <b>{lead.customer_name ?? lead.full_name ?? lead.name ?? "—"}</b>
                    </div>
                    <small>
                      <span>PhNo: {lead.primary_phone ?? lead.phone ?? lead.phone_number ?? "—"}</span>
                      <i></i>
                      <span>Attempt No: {lead.attempt_no ?? lead.attempt_number ?? lead.attempt_count ?? lead.call_attempts ?? 0}</span>
                    </small>
                  </div>
                </td>
                <td className="lead-centered">{lead.property_project_name || "—"}</td>
                <td className="lead-num lead-centered">{lead.requested_amount ?? lead.loan_amount ?? "—"}</td>
                <td className="lead-centered">{outcomeCode ? <span className="lead-outcome-badge" data-outcome={outcomeCode}>{statusLabel}</span> : statusLabel}</td>
                <td className="lead-centered">{lead.crm_handoff_status ?? "—"}</td>
                <td className="lead-centered">{lead.assigned_agent_name ?? lead.assigned_agent ?? lead.agent_name ?? "—"}</td>
                <td>{lead.notes ?? "—"}</td>
              </tr>;
            })}
            {!searchError && !leads.length && <tr><td colSpan="8" className="empty-calls">
              {query.trim() || projectId || status ? "No matching leads found." : "No leads found."}
            </td></tr>}
          </tbody>
        </table>
      </div>
      <div className="leads-footer"><span>Showing {start}–{end} of {totalLeadCount} leads</span><div className="pagination">
          <button type="button" disabled={safePage === 1} onClick={() => setPage((value) => Math.max(1, value - 1))}>
            ‹
          </button>
          {Array.from({ length: totalPages }, (_, index) => index + 1).map((value) => (
            <button
              type="button"
              key={value}
              className={value === safePage ? "current" : ""}
              onClick={() => setPage(value)}
            >
              {value}
            </button>
          ))}
          <button
            type="button"
            disabled={safePage === totalPages}
            onClick={() => setPage((value) => Math.min(totalPages, value + 1))}
          >
            ›
          </button>
        </div>
      </div>
    </section>
  </div>;
}
