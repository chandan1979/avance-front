import { useCallback, useEffect, useMemo, useState } from "react";
import { leadsApi, userApi } from "../../shared/services/api";
import "./AssignLeadsPage.css";
import { useToast, useToastState } from "../../shared/components/Toast/toastHooks";

const PAGE_SIZE = 20;
const DRAG_TYPE = "application/x-lead-ids";

const getLeadRows = (response) => {
  const payload = response?.data ?? response;
  return payload?.leads?.items ?? payload?.items ?? (Array.isArray(payload) ? payload : []);
};
const getPagination = (response) => {
  const payload = response?.data ?? response;
  return payload?.leads?.pagination ?? payload?.pagination ?? {};
};
const getAgentRows = (response) => {
  const payload = response?.data ?? response;
  return Array.isArray(payload) ? payload : payload?.items ?? payload?.users ?? [];
};
const initialsOf = (name) => String(name ?? "?").trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase() || "?";
const prettyStatus = (code) => String(code ?? "").toLowerCase().split("_").filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join(" ") || "—";

export default function AssignLeadsPage() {
  const [leads, setLeads] = useState([]);
  const [agents, setAgents] = useState([]);
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ total_count: 0, total_pages: 1 });
  const [selected, setSelected] = useState([]); // lead ids
  const [leadsLoading, setLeadsLoading] = useState(true);
  const [agentsLoading, setAgentsLoading] = useState(true);
  const [leadsError, setLeadsError] = useToastState("error");
  const [, setAgentsError] = useToastState("error");
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const [dropAgentId, setDropAgentId] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);

  // API 1: active agents
  useEffect(() => {
    const controller = new AbortController();
    (async () => {
      setAgentsLoading(true); setAgentsError("");
      try {
        const response = await userApi.listActiveAgents(controller.signal);
        setAgents(getAgentRows(response));
      } catch (error) {
        if (error.name !== "AbortError") setAgentsError(error.message || "Unable to load agents.");
      } finally { if (!controller.signal.aborted) setAgentsLoading(false); }
    })();
    return () => controller.abort();
  }, [setAgentsError]);

  // API 2: leads
  useEffect(() => {
    const controller = new AbortController();
    (async () => {
      setLeadsLoading(true); setLeadsError("");
      try {
        const response = await leadsApi.listAllLeads({ limit: PAGE_SIZE, page }, controller.signal);
        setLeads(getLeadRows(response));
        setPagination(getPagination(response));
      } catch (error) {
        if (error.name !== "AbortError") setLeadsError(error.message || "Unable to load leads.");
      } finally { if (!controller.signal.aborted) setLeadsLoading(false); }
    })();
    return () => controller.abort();
  }, [page, reloadKey, setLeadsError]);

  const agentById = useMemo(() => new Map(agents.map((agent) => [String(agent.user_id), agent])), [agents]);
  const assignedCount = useMemo(() => {
    const counts = new Map();
    leads.forEach((lead) => { if (lead.assigned_agent_id != null) counts.set(String(lead.assigned_agent_id), (counts.get(String(lead.assigned_agent_id)) ?? 0) + 1); });
    return counts;
  }, [leads]);
  const allSelected = leads.length > 0 && leads.every((lead) => selected.includes(lead.lead_id));
  const selectedAssigned = leads.filter((lead) => selected.includes(lead.lead_id) && lead.assigned_agent_id != null);

  const agentLabel = (lead) => {
    if (lead.assigned_agent_id == null) return "";
    return agentById.get(String(lead.assigned_agent_id))?.user_name ?? lead.assigned_agent_name ?? `User #${lead.assigned_agent_id}`;
  };

  const toggleLead = (leadId) => setSelected((current) => current.includes(leadId) ? current.filter((id) => id !== leadId) : [...current, leadId]);
  const toggleAll = () => setSelected(allSelected ? [] : leads.map((lead) => lead.lead_id));

  const showNotice = useCallback((type, text) => toast[type](text), [toast]);

  // API 3: assign
  const assign = useCallback(async (agentId, leadIds) => {
    if (!agentId || !leadIds.length || busy) return;
    setBusy(true);
    try {
      const response = await leadsApi.assignLeads({ userId: agentId, leadIds });
      const count = response?.data?.assigned_count ?? leadIds.length;
      const agentName = agentById.get(String(agentId))?.user_name ?? "agent";
      showNotice("success", `${count} lead${count === 1 ? "" : "s"} assigned to ${agentName}.`);
      setSelected((current) => current.filter((id) => !leadIds.includes(id)));
      setReloadKey((key) => key + 1);
    } catch (error) {
      showNotice("error", error.message || "Unable to assign leads.");
    } finally { setBusy(false); }
  }, [agentById, busy, showNotice]);

  // API 4: unassign
  const unassign = useCallback(async (leadIds) => {
    if (!leadIds.length || busy) return;
    setBusy(true);
    try {
      const response = await leadsApi.unassignLeads({ leadIds });
      const count = response?.data?.unassigned_count ?? leadIds.length;
      showNotice("success", `${count} lead${count === 1 ? "" : "s"} unassigned.`);
      setSelected((current) => current.filter((id) => !leadIds.includes(id)));
      setReloadKey((key) => key + 1);
    } catch (error) {
      showNotice("error", error.message || "Unable to unassign leads.");
    } finally { setBusy(false); }
  }, [busy, showNotice]);

  // Drag: dragging a selected lead moves all selected leads; dragging an unselected lead moves only that one.
  const onDragStart = (event, lead) => {
    const ids = selected.includes(lead.lead_id) ? selected : [lead.lead_id];
    event.dataTransfer.setData(DRAG_TYPE, JSON.stringify(ids));
    event.dataTransfer.setData("text/plain", ids.join(","));
    event.dataTransfer.effectAllowed = "move";
  };
  const onDrop = (event, agentId) => {
    event.preventDefault();
    setDropAgentId(null);
    let ids = [];
    try { ids = JSON.parse(event.dataTransfer.getData(DRAG_TYPE) || "[]"); } catch { ids = []; }
    assign(agentId, ids);
  };

  const totalCount = pagination.total_count ?? leads.length;
  const totalPages = Math.max(1, pagination.total_pages ?? 1);
  const start = totalCount ? (page - 1) * PAGE_SIZE + 1 : 0;
  const end = Math.min(page * PAGE_SIZE, totalCount);

  return <div className="assign-page">
    <header className="assign-heading">
      <div><h1>Assign Leads</h1><p>Select leads and assign them to an agent, or drag them onto an agent.</p></div>
    </header>


    <div className="assign-layout">
      <section className="assign-card assign-leads">
        <div className="assign-card-head">
          <div><h2>Leads</h2><p>{totalCount} total · {selected.length} selected</p></div>
          <button type="button" className="assign-unassign-btn" disabled={busy || !selectedAssigned.length} onClick={() => unassign(selectedAssigned.map((lead) => lead.lead_id))}>
            Unassign{selectedAssigned.length ? ` (${selectedAssigned.length})` : ""}
          </button>
        </div>

        <div className="assign-list-wrap">
          <div className="assign-list-header">
            <label className="assign-check"><input type="checkbox" checked={allSelected} onChange={toggleAll} disabled={!leads.length || busy} aria-label="Select all leads"/><span>Select all</span></label>
            <span>Assign to</span>
          </div>
          {leadsLoading && <p className="assign-empty">Loading leads...</p>}
          {!leadsLoading && !leads.length && <p className="assign-empty">No leads found.</p>}
          {!leadsLoading && !leadsError && leads.map((lead) => {
            const isSelected = selected.includes(lead.lead_id);
            const assignedName = agentLabel(lead);
            return <div key={lead.lead_id} className={`assign-lead-row${isSelected ? " selected" : ""}`} draggable={!busy} onDragStart={(event) => onDragStart(event, lead)}>
              {lead.assigned_agent_id == null && (
  <label className="assign-check"><input type="checkbox" checked={isSelected} onChange={() => toggleLead(lead.lead_id)} disabled={busy} aria-label={`Select ${lead.customer_name ?? "lead"}`}/></label>
)}
              <div className="assign-lead-info">
                <strong>{lead.customer_name ?? "—"}</strong>
                <small>{lead.customer_id ?? "—"} · {lead.primary_phone ?? "—"}</small>
                <small>{lead.batch_name ?? "—"} · <span className="assign-status">{prettyStatus(lead.status_code)}</span></small>
              </div>
              <div className="assign-lead-agent">
                {assignedName && <span className="assign-current" title="Currently assigned">{assignedName}</span>}
                <select value="" disabled={busy || agentsLoading} aria-label={`Assign ${lead.customer_name ?? "lead"} to agent`} onChange={(event) => assign(event.target.value, [lead.lead_id])}>
                  <option value="">{agentsLoading ? "Loading agents..." : assignedName ? "Reassign..." : "Select agent"}</option>
                  {agents.map((agent) => <option key={agent.user_id} value={agent.user_id}>{agent.user_name}</option>)}
                </select>
              </div>
            </div>;
          })}
        </div>

        <div className="assign-footer">
          <span>Showing {start}–{end} of {totalCount} leads</span>
          <div className="assign-pager">
            <button type="button" disabled={page <= 1 || leadsLoading} onClick={() => { setPage((p) => p - 1); setSelected([]); }}>Previous</button>
            <span>Page {page} of {totalPages}</span>
            <button type="button" disabled={page >= totalPages || leadsLoading} onClick={() => { setPage((p) => p + 1); setSelected([]); }}>Next</button>
          </div>
        </div>
      </section>

      <aside className="assign-card assign-agents">
        <div className="assign-card-head"><div><h2>Agents</h2><p>{agents.length} active · drop leads on an agent</p></div></div>
        <div className="assign-agent-list">
          {agentsLoading && <p className="assign-empty">Loading agents...</p>}
          {!agentsLoading && !agents.length && <p className="assign-empty">No active agents.</p>}
          {agents.map((agent) => <div key={agent.user_id}
            className={`assign-agent${dropAgentId === agent.user_id ? " drop-over" : ""}`}
            onDragOver={(event) => { event.preventDefault(); event.dataTransfer.dropEffect = "move"; if (dropAgentId !== agent.user_id) setDropAgentId(agent.user_id); }}
            onDragLeave={() => setDropAgentId((current) => current === agent.user_id ? null : current)}
            onDrop={(event) => onDrop(event, agent.user_id)}>
            <span className="assign-avatar">{initialsOf(agent.user_name)}</span>
            <div><strong>{agent.user_name}</strong><small>{agent.email}</small></div>
            <button type="button" className="assign-agent-btn" disabled={busy || !selected.length} onClick={() => assign(agent.user_id, selected)} title="Assign selected leads to this agent">Assign{selected.length ? ` (${selected.length})` : ""}</button>
            <span className="assign-agent-count" title="Leads assigned on this page">{assignedCount.get(String(agent.user_id)) ?? 0}</span>
          </div>)}
        </div>
        <div className="assign-agents-footer">
          <button type="button" className="assign-unassign-btn wide" disabled={busy || !selectedAssigned.length} onClick={() => unassign(selectedAssigned.map((lead) => lead.lead_id))}>
            Unassign selected{selectedAssigned.length ? ` (${selectedAssigned.length})` : ""}
          </button>
        </div>
      </aside>
    </div>
  </div>;
}
