import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { callsApi } from "../../shared/services/api";
import Icon from "../../shared/components/Icon";
import { downloadCsv } from "../../shared/utils/downloadCsv";
import { useToastState } from "../../shared/components/Toast/toastHooks";

const normalizeCallItems = (response) => {
  const payload = response?.data ?? response;
  const flattenCallItems = (value, parent = {}) => {
    if (Array.isArray(value)) return value.flatMap((item) => flattenCallItems(item, parent));
    if (!value || typeof value !== "object") return [];

    const merged = { ...parent, ...value };
    const nestedCalls = value.calls ?? value.call_logs ?? value.call_details
      ?? value.call_history ?? value.call_records;
    const recentCall = value.recent_call ?? value.recentCall;
    if (recentCall && typeof recentCall === "object" && !Array.isArray(recentCall)) {
      const recentItems = flattenCallItems(recentCall, { ...merged, __is_recent: true });
      const historyItems = Array.isArray(nestedCalls)
        ? nestedCalls.flatMap((item) => flattenCallItems(item, { ...merged, __is_recent: false }))
        : [];
      return [...recentItems, ...historyItems];
    }
    if (Array.isArray(nestedCalls)) {
      return nestedCalls.flatMap((item) => flattenCallItems(item, merged));
    }

    const isCall = ["provider_call_id", "call_id", "call_status", "call_outcome", "call_type"]
      .some((key) => Object.hasOwn(value, key));
    if (isCall) return [merged];

    const collection = value.items ?? value.results ?? value.records ?? value.customers
      ?? value.call_list ?? value.list;
    if (collection) return flattenCallItems(collection, parent);
    return [];
  };
  const items = flattenCallItems(payload);
  const uniqueKeys = new Set();
  const calls = items.map((item, index) => ({
    id: item.call_id ?? item.id ?? item.provider_call_id ?? index,
    started_at: item.started_at ?? item.start_time ?? item.call_started_at ?? "—",
    queued_at: item.queued_at ?? item.call_queued_at ?? item.created_at ?? item.started_at ?? "—",
    call_date: item.call_date ?? item.date ?? item.created_at ?? item.started_at ?? "—",
    ended_at: item.ended_at ?? item.end_time ?? item.call_ended_at ?? "",
    call_duration: item.call_duration ?? item.duration ?? "—",
    call_cost: item.call_cost ?? item.callCost ?? item.billing?.call_cost ?? item.cost ?? "—",
    source_id: item.call_id ?? item.id ?? null,
    customer_name: item.customer_name ?? item.customer?.customer_name
      ?? item.customer?.name ?? item.name ?? "—",
    customer_code: item.customer_code ?? item.customer?.customer_code
      ?? item.customer?.code ?? item.customer_id ?? "—",
    primary_phone: item.primary_phone ?? item.customer?.primary_phone
      ?? item.customer?.phone ?? "—",
    attempt_no: item.attempt_no ?? item.attempt_number ?? item.attempt_count ?? item.call_attempts ?? null,
    batch_name: item.batch_name ?? item.batch?.batch_name ?? item.batch?.name ?? "—",
    call_type: item.call_type ?? "—",
    agent_name: item.agent_name ?? item.agent?.agent_name ?? item.agent?.name
      ?? item.agent?.full_name ?? "—",
    provider_call_id: item.provider_call_id || "—",
    call_status_code: item.call_status_code ?? "",
    call_status: item.call_status ?? "—",
    call_outcome: item.call_outcome ?? "—",
    ai_intent: item.ai_intent ?? "—",
    notes: item.notes ?? "—",
    is_recent: item.__is_recent === true,
    status_version: item.status_version ?? item.statusVersion ?? item.version ?? 0,
  }));
  return calls.filter((call) => {
    const key = call.source_id !== null
      ? `call:${call.source_id}`
      : call.provider_call_id !== "—"
        ? `provider:${call.provider_call_id}`
        : [call.customer_name, call.primary_phone, call.batch_name, call.call_type,
          call.agent_name, call.call_status, call.call_outcome, call.ai_intent, call.notes].join("|");
    if (uniqueKeys.has(key)) return false;
    uniqueKeys.add(key);
    return true;
  });
};

const hasCallEnded = (call) => {
  const endedAt = String(call.ended_at ?? "").trim();
  return Boolean(endedAt && !["—", "-", "null", "none", "n/a"].includes(endedAt.toLowerCase()));
};

const isCallActive = (call) => {
  const statusCode = String(call.call_status_code ?? "").trim().toUpperCase();
  if (statusCode && statusCode !== "—") {
    return statusCode === "IN_PROGRESS" && !hasCallEnded(call);
  }
  const status = String(call.call_status ?? "")
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "_")
    .replace(/^_|_$/g, "");
  const inProgressStatus = ["IN_PROGRESS", "INPROGRESS", "CALL_IN_PROGRESS"].includes(status);
  return !hasCallEnded(call) && (call.tracked_active || inProgressStatus);
};

const getCallKey = (call) => call.source_id !== null
  ? `call:${call.source_id}`
  : call.provider_call_id !== "—"
    ? `provider:${call.provider_call_id}`
    : `id:${call.id}`;

const CALL_STATUS_EVENT_FIELDS = {
  started_at: ["started_at", "start_time", "call_started_at"],
  queued_at: ["queued_at", "call_queued_at"],
  call_date: ["call_date", "date"],
  ended_at: ["ended_at", "end_time", "call_ended_at"],
  call_duration: ["call_duration", "duration"],
  call_cost: ["call_cost", "callCost", "cost"],
  customer_name: ["customer_name"],
  customer_code: ["customer_code", "customer_id"],
  primary_phone: ["primary_phone", "phone"],
  attempt_no: ["attempt_no", "attempt_number", "attempt_count"],
  batch_name: ["batch_name"],
  call_type: ["call_type"],
  agent_name: ["agent_name"],
  provider_call_id: ["provider_call_id"],
  call_status_code: ["call_status_code"],
  call_status: ["call_status"],
  call_outcome: ["call_outcome"],
  ai_intent: ["ai_intent"],
  notes: ["notes"],
};

const mergeCallUpdates = (currentCalls, updatedCalls) => {
  const updatedByKey = new Map(updatedCalls.map((call) => [getCallKey(call), call]));
  const merged = currentCalls.map((current) => {
    const updated = updatedByKey.get(getCallKey(current));
    if (!updated) return current;
    updatedByKey.delete(getCallKey(current));
    const currentVersion = Number(current.status_version ?? 0);
    const updatedVersion = Number(updated.status_version ?? 0);
    if (
      Number.isFinite(currentVersion)
      && Number.isFinite(updatedVersion)
      && currentVersion > 0
      && updatedVersion < currentVersion
    ) return current;
    if (hasCallEnded(current) && !hasCallEnded(updated)) return current;
    const mergedCall = Object.fromEntries(Object.entries({ ...current, ...updated }).map(([key, value]) => [
      key,
      value === "—" || value === "" ? current[key] ?? value : value,
    ]));
    mergedCall.tracked_active = !hasCallEnded(updated)
      && (current.tracked_active || isCallActive(updated));
    if (mergedCall.tracked_active) mergedCall.call_status = "IN_PROGRESS";
    if (hasCallEnded(updated) && updated.call_status === "—") mergedCall.call_status = "—";
    if (hasCallEnded(updated) && updated.call_outcome === "—") mergedCall.call_outcome = "—";
    mergedCall.status_version = Number.isFinite(updatedVersion) && updatedVersion >= currentVersion
      ? updatedVersion
      : currentVersion;
    return mergedCall;
  });
  merged.push(...Array.from(updatedByKey.values(), (call) => ({
    ...call,
    tracked_active: isCallActive(call),
  })));
  return merged;
};

const applyCallStatusEvent = (calls, event) => {
  const callId = String(event.call_id ?? "");
  const index = calls.findIndex((call) => call.source_id != null && String(call.source_id) === callId);
  if (!callId || index < 0) return { calls, updated: false };

  const current = calls[index];
  const currentVersion = Number(current.status_version ?? 0);
  const eventVersion = Number(event.status_version);
  if (!Number.isFinite(eventVersion) || !Number.isFinite(currentVersion) || eventVersion <= currentVersion) {
    return { calls, updated: false, stale: true };
  }
  const next = { ...current, status_version: eventVersion };
  Object.entries(CALL_STATUS_EVENT_FIELDS).forEach(([field, aliases]) => {
    const alias = aliases.find((key) => Object.hasOwn(event, key));
    if (!alias) return;
    const value = event[alias];
    if (value !== null && value !== undefined) next[field] = value;
    else if (field === "ended_at") next[field] = "";
  });
  next.tracked_active = isCallActive(next);
  const updatedCalls = [...calls];
  updatedCalls[index] = next;
  return { calls: updatedCalls, updated: true, previous: current, call: next };
};

const getCallGroupKey = (call) => call.primary_phone !== "—"
  ? `phone:${call.primary_phone}`
  : `name:${call.customer_name.toLowerCase()}`;

const isCallFilteredByStatus = (call, filter) => (
  call.call_status.toLowerCase() === filter || call.call_outcome.toLowerCase() === filter
);

const getCallTotals = (call) => {
  const normalize = (value) => String(value ?? "").trim().toLowerCase().replaceAll("_", " ").replaceAll("-", " ");
  const status = normalize(call.call_status);
  const outcome = normalize(call.call_outcome);
  return {
    completed: ["completed", "complete", "answered"].includes(status),
    interested: outcome === "interested",
    callbacks: outcome === "callback" || outcome === "call back" || outcome.includes("callback requested"),
  };
};

const getCallSearchMatch = (call, query) => {
  const searchableValues = [call.customer_name, call.primary_phone, call.batch_name,
    call.call_type, call.agent_name, call.provider_call_id, call.call_status,
    call.call_outcome, call.ai_intent, call.notes];
  return searchableValues.some((value) => String(value).toLowerCase().includes(query));
};

const readSseStream = async (response, onEvent) => {
  if (!response.body) throw new Error("The live calls stream has no response body.");
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let lineBuffer = "";
  let eventName = "";
  let dataLines = [];
  let skipLineFeed = false;

  const processLine = () => {
    if (!lineBuffer) {
      if (eventName || dataLines.length) onEvent({ type: eventName || "message", data: dataLines.join("\n") });
      eventName = "";
      dataLines = [];
      return;
    }

    if (lineBuffer[0] !== ":") {
      const separator = lineBuffer.indexOf(":");
      const field = separator < 0 ? lineBuffer : lineBuffer.slice(0, separator);
      let value = separator < 0 ? "" : lineBuffer.slice(separator + 1);
      if (value.startsWith(" ")) value = value.slice(1);
      if (field === "event") eventName = value;
      if (field === "data") dataLines.push(value);
    }
    lineBuffer = "";
  };

  const consume = (chunk) => {
    for (const character of chunk) {
      if (skipLineFeed) {
        skipLineFeed = false;
        if (character === "\n") continue;
      }
      if (character === "\r") {
        processLine();
        skipLineFeed = true;
      } else if (character === "\n") {
        processLine();
      } else {
        lineBuffer += character;
      }
    }
  };

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    consume(decoder.decode(value, { stream: true }));
  }
  consume(decoder.decode());
  if (lineBuffer) processLine();
  if (eventName || dataLines.length) processLine();
};

const formatCallStatus = (status) => String(status)
  .trim()
  .replaceAll("_", " ")
  .replaceAll("-", " ")
  .toLowerCase()
  .replace(/\b\w/g, (letter) => letter.toUpperCase());

export function CallHistoryRow({ call, expanded, onToggle }) {
  const attempts = [
    {
      attempt: "Attempt 1",
      date: "18 Sep 2026, 11:20 AM",
      status: "Call Declined",
      duration: "00:08",
      outcome: "Declined",
      summary: "Customer declined the call during the introduction.",
    },
    {
      attempt: "Attempt 2",
      date: "19 Sep 2026, 03:45 PM",
      status: "Busy",
      duration: "–",
      outcome: "Busy",
      summary: "Line was busy; automatic retry was scheduled.",
    },
    {
      attempt: "Attempt 3",
      date: `Today, ${call.time}`,
      status: call.status,
      duration: call.duration,
      outcome: call.outcome,
      summary: call.summary,
    },
  ];
  return (
    <>
      <tr className={expanded ? "call-main-row expanded" : "call-main-row"}>
        <td className="customer-name">{call.customer}</td>
        <td className="mono">{call.phone}</td>
        <td>
          <span
            className={`badge ${call.status.toLowerCase().replaceAll(" ", "-")}`}
          >
            {call.status}
          </span>
        </td>
        <td className="mono">{call.duration}</td>
        <td>
          <span
            className={`badge ${call.outcome.toLowerCase().replaceAll(" ", "-")}`}
          >
            {call.outcome}
          </span>
        </td>
        <td className="time-cell">
          <strong>{call.time}</strong>
          <small>Today</small>
        </td>
        <td className="summary-cell">{call.summary}</td>
        <td>
          <button
            type="button"
            className={`expand-call-button ${expanded ? "open" : ""}`}
            onClick={onToggle}
            aria-expanded={expanded}
            aria-label={`${expanded ? "Collapse" : "Expand"} ${call.customer} call history`}
          >
            <span>{expanded ? "Hide" : "Details"}</span>
            <svg viewBox="0 0 20 20" aria-hidden="true">
              <path d="m6 8 4 4 4-4" />
            </svg>
          </button>
        </td>
      </tr>
      {expanded && (
        <tr className="expanded-call-row">
          <td colSpan="8">
            <div className="attempt-history">
              <div className="attempt-history-head">
                <div className="attempt-customer">
                  <span className="history-avatar">
                    {call.customer
                      .split(" ")
                      .map((part) => part[0])
                      .join("")}
                  </span>
                  <div>
                    <strong>{call.customer}&apos;s Call Journey</strong>
                    <span>{call.phone} · Complete interaction history</span>
                  </div>
                </div>
                <div className="history-summary">
                  <span>
                    <b>{attempts.length}</b> Attempts
                  </span>
                  <span>
                    <b>1</b> Answered
                  </span>
                  <span>
                    <b>02:31</b> Talk Time
                  </span>
                </div>
              </div>
              <div className="attempt-grid">
                <div className="attempt-grid-header">
                  <span>Attempt</span>
                  <span>Date &amp; Time</span>
                  <span>Call Status</span>
                  <span>Duration</span>
                  <span>Outcome</span>
                  <span>Summary</span>
                </div>
                {attempts.map((item, index) => (
                  <div className="attempt-grid-row" key={item.attempt}>
                    <strong>
                      <i className="timeline-node">{index + 1}</i>
                      {item.attempt}
                    </strong>
                    <span>{item.date}</span>
                    <span>
                      <i
                        className={`attempt-dot ${item.status.toLowerCase().replaceAll(" ", "-")}`}
                      />
                      {item.status}
                    </span>
                    <span className="mono">{item.duration}</span>
                    <span>
                      <em
                        className={`attempt-outcome ${item.outcome.toLowerCase().replaceAll(" ", "-")}`}
                      >
                        {item.outcome}
                      </em>
                    </span>
                    <span>{item.summary}</span>
                  </div>
                ))}
              </div>
            </div>
          </td>
        </tr>
      )}
    </>
  );
}

void CallHistoryRow;

function CallsPage() {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [expandedCall, setExpandedCall] = useState(null);
  const [page, setPage] = useState(1);
  const [apiCalls, setApiCalls] = useState([]);
  const [callsLoading, setCallsLoading] = useState(true);
  const [, setCallsError] = useToastState("error");
  // Summary counts returned by the calls-list API (data.counts); null until loaded.
  const [apiCounts, setApiCounts] = useState(null);
  const pageSize = 5;
  const filterRef = useRef(filter);
  const queryRef = useRef(query);
  useEffect(() => {
    filterRef.current = filter;
  }, [filter]);
  useEffect(() => {
    queryRef.current = query;
  }, [query]);

  useEffect(() => {
    let disposed = false;
    let activeStreamController;
    let trackedCalls = [];
    let loadingCalls = false;
    let hasLoadedCalls = false;
    let refreshAgain = false;
    let pendingStatusEvents = [];
    const refreshedForMissingCallIds = new Set();
    const screenController = new AbortController();

    const handleCallStatus = (event) => {
      const previousCalls = trackedCalls;
      const result = applyCallStatusEvent(trackedCalls, event);
      if (result.updated) {
        trackedCalls = result.calls;
        setApiCalls(trackedCalls);
        const groupKey = getCallGroupKey(result.call);
        const previousGroup = previousCalls.filter((call) => getCallGroupKey(call) === groupKey);
        const nextGroup = result.calls.filter((call) => getCallGroupKey(call) === groupKey);
        const filter = filterRef.current;
        const query = queryRef.current.trim().toLowerCase();
        const previousRepresentative = previousGroup.find((call) => call.is_recent) ?? previousGroup[0];
        const nextRepresentative = nextGroup.find((call) => call.is_recent) ?? nextGroup[0];
        const filterMembershipChanged = filter !== "all"
          && previousGroup.some((call) => isCallFilteredByStatus(call, filter))
            !== nextGroup.some((call) => isCallFilteredByStatus(call, filter));
        const searchMembershipChanged = Boolean(query && previousRepresentative && nextRepresentative)
          && getCallSearchMatch(previousRepresentative, query) !== getCallSearchMatch(nextRepresentative, query);
        const previousTotals = getCallTotals(result.previous);
        const nextTotals = getCallTotals(result.call);
        const totalsChanged = Object.keys(previousTotals).some((key) => previousTotals[key] !== nextTotals[key]);
        const identityOrOrderChanged = ["customer_name", "primary_phone", "started_at"].some(
          (field) => result.previous[field] !== result.call[field],
        );
        if (
          event.affects_pagination
          || event.affects_filter
          || event.affects_totals
          || event.refresh_list
          || filterMembershipChanged
          || searchMembershipChanged
          || totalsChanged
          || identityOrOrderChanged
        ) {
          refreshAgain = true;
          if (!loadingCalls) void loadCalls();
        }
        return;
      }
      if (result.stale) return;

      const callId = String(event.call_id ?? "");
      if (!callId || refreshedForMissingCallIds.has(callId)) return;
      refreshedForMissingCallIds.add(callId);
      pendingStatusEvents = pendingStatusEvents.filter((pending) => String(pending.call_id) !== callId);
      pendingStatusEvents.push(event);
      refreshAgain = true;
      if (!loadingCalls) void loadCalls();
    };

    const loadCalls = async () => {
      if (loadingCalls) {
        refreshAgain = true;
        return;
      }
      loadingCalls = true;
      try {
        do {
          refreshAgain = false;
          const response = await callsApi.listCalls({ limit: 100, offset: 0 }, screenController.signal);
          if (disposed) return;
          const payload = response?.data ?? response;
          const counts = payload?.counts;
          setApiCounts(counts && typeof counts === "object" ? {
            total: Number(counts.total_calls_count ?? 0),
            completed: Number(counts.completed_calls_count ?? 0),
            interested: Number(counts.interested_calls ?? 0),
            callbacks: Number(counts.call_back_count ?? 0),
          } : null);
          trackedCalls = mergeCallUpdates(trackedCalls, normalizeCallItems(response));
          hasLoadedCalls = true;
          const bufferedEvents = pendingStatusEvents;
          pendingStatusEvents = [];
          bufferedEvents.forEach(handleCallStatus);
          setApiCalls(trackedCalls);
          setCallsError("");
        } while (refreshAgain && !disposed);
      } catch (error) {
        if (!disposed && error.name !== "AbortError") {
          setCallsError(error.message || "Unable to load calls.");
        }
      } finally {
        loadingCalls = false;
        if (!disposed) setCallsLoading(false);
        if (refreshAgain && !disposed) void loadCalls();
      }
    };

    const waitBeforeReconnect = (delay) => new Promise((resolve) => {
      const finish = () => {
        clearTimeout(timer);
        screenController.signal.removeEventListener("abort", finish);
        resolve();
      };
      const timer = setTimeout(finish, delay);
      screenController.signal.addEventListener("abort", finish, { once: true });
    });

    const connectToEvents = async () => {
      let reconnectDelay = 1000;
      while (!disposed) {
        const accessToken = callsApi.getAccessToken();
        if (!accessToken) {
          setCallsError("Live call updates require a signed-in access token.");
          setCallsLoading(false);
          break;
        }

        const streamController = new AbortController();
        activeStreamController = streamController;
        const abortStream = () => streamController.abort();
        screenController.signal.addEventListener("abort", abortStream, { once: true });
        try {
          const response = await fetch(callsApi.getEventsUrl(), {
            method: "GET",
            credentials: "include",
            headers: {
              Authorization: `Bearer ${accessToken}`,
              Accept: "text/event-stream",
            },
            signal: streamController.signal,
          });
          if (response.status === 401) {
            const refreshedToken = callsApi.getAccessToken();
            if (refreshedToken && refreshedToken !== accessToken) {
              reconnectDelay = 1000;
              continue;
            }
            callsApi.expireSession(accessToken);
            break;
          }
          if (!response.ok) throw new Error(`Live call updates returned HTTP ${response.status}.`);
          if (!response.headers.get("content-type")?.includes("text/event-stream")) {
            throw new Error("The calls events endpoint did not return an SSE stream.");
          }

          setCallsError("");
          await readSseStream(response, ({ type, data }) => {
            if (type === "ready") {
              void loadCalls();
            } else if (type === "call-status") {
              try {
                const event = JSON.parse(data);
                if (!event || typeof event !== "object" || event.call_id == null) {
                  throw new Error("The call-status event is missing call_id.");
                }
                if (loadingCalls || !hasLoadedCalls) pendingStatusEvents.push(event);
                else handleCallStatus(event);
              } catch (error) {
                setCallsError(`Unable to process a live call update: ${error.message}`);
              }
            }
          });
          if (!disposed) setCallsError("Live call updates disconnected. Reconnecting…");
        } catch (error) {
          if (disposed || error.name === "AbortError") break;
          setCallsError(error.message || "Live call updates disconnected. Reconnecting…");
          setCallsLoading(false);
        } finally {
          screenController.signal.removeEventListener("abort", abortStream);
          if (activeStreamController === streamController) activeStreamController = null;
        }

        if (disposed || streamController.signal.aborted) break;
        await waitBeforeReconnect(reconnectDelay);
        reconnectDelay = Math.min(reconnectDelay * 2, 30000);
      }
    };

    void connectToEvents();
    return () => {
      disposed = true;
      screenController.abort();
      activeStreamController?.abort();
    };
  }, [setCallsError]);

  const customerCalls = useMemo(() => {
    const groups = new Map();
    apiCalls.forEach((call) => {
      const key = getCallGroupKey(call);
      if (!groups.has(key)) groups.set(key, { ...call, id: key, attempts: [] });
      const group = groups.get(key);
      if (call.is_recent) Object.assign(group, { ...call, id: key, attempts: group.attempts });
      if (!call.is_recent) group.attempts.push(call);
    });
    return Array.from(groups.values()).sort((left, right) => {
      const leftTime = Date.parse(left.started_at);
      const rightTime = Date.parse(right.started_at);
      return (Number.isNaN(rightTime) ? 0 : rightTime) - (Number.isNaN(leftTime) ? 0 : leftTime);
    });
  }, [apiCalls]);
  const activeCalls = customerCalls.filter(isCallActive);
  const latestCall = customerCalls[0] ?? null;
  const statusCall = activeCalls.length === 1 ? activeCalls[0] : latestCall;
  const computedMetrics = useMemo(() => {
    const validCalls = apiCalls.filter((call) => call && typeof call === "object");
    const normalize = (value) => String(value ?? "").trim().toLowerCase().replaceAll("_", " ").replaceAll("-", " ");
    const completed = validCalls.filter((call) => ["completed", "complete", "answered"].includes(normalize(call.call_status))).length;
    const interested = validCalls.filter((call) => normalize(call.call_outcome) === "interested").length;
    const callbacks = validCalls.filter((call) => {
      const outcome = normalize(call.call_outcome);
      return outcome === "callback" || outcome === "call back" || outcome.includes("callback requested");
    }).length;
    return {
      total: Math.max(0, validCalls.length),
      completed: Math.min(Math.max(0, completed), validCalls.length),
      interested: Math.min(Math.max(0, interested), validCalls.length),
      callbacks: Math.min(Math.max(0, callbacks), validCalls.length),
    };
  }, [apiCalls]);
  // Prefer the counts from the API; fall back to counting the loaded rows if the API sends none.
  const callMetrics = apiCounts ?? computedMetrics;
  const rows = customerCalls.filter((call) => {
    const matchesQuery = !query.trim() || getCallSearchMatch(call, query.toLowerCase());
    const matchesFilter = filter === "all" || isCallFilteredByStatus(call, filter)
      || call.attempts.some((attempt) => isCallFilteredByStatus(attempt, filter));
    return matchesQuery && matchesFilter;
  });
  const totalPages = Math.max(1, Math.ceil(rows.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pageRows = rows.slice((safePage - 1) * pageSize, safePage * pageSize);
  const exportRows = () =>
    downloadCsv(
      "call-history.csv",
      ["Customer Name", "Primary Phone", "Batch Name", "Call Type", "Agent Name", "Provider Call ID", "Call Status", "Call Outcome", "AI Intent", "Notes"],
      rows.map((call) => [
        call.customer_name,
        call.primary_phone,
        call.batch_name,
        call.call_type,
        call.agent_name,
        call.provider_call_id,
        call.call_status,
        call.call_outcome,
        call.ai_intent,
        call.notes,
      ]),
    );
  const resetView = () => {
    setPage(1);
    setExpandedCall(null);
  };
  const formatDateTime = (value) => {
    const date = new Date(value);
    if (!value || value === "—" || Number.isNaN(date.getTime())) return value || "—";
    return new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: true }).format(date).replace(" at ", ", ");
  };
  const formatCallDate = (value) => {
    const date = new Date(value);
    if (!value || value === "—" || Number.isNaN(date.getTime())) return value || "—";
    const monthYear = new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric" }).format(date).replace(" ", "-");
    return `${monthYear} ${date.toLocaleTimeString("en-GB", { hour12: false })}`;
  };
  return (
    <div className="calls-page">
      <header className="leads-heading">
        <div>
          <h1>Calls</h1>
          <p>Track and manage all AI voice calling activity.</p>
        </div>
      </header>
      <section className="lead-metrics calls-metrics" aria-label="Call summary">
        <article className="call-metric total">
          <span className="call-metric-icon"><Icon name="phone" size={21} /></span>
          <div><small>Total Calls</small>
          <strong>{callsLoading ? "—" : callMetrics.total.toLocaleString()}</strong>
          </div>
        </article>
        <article className="call-metric completed">
          <span className="call-metric-icon">✓</span>
          <div><small>Completed</small>
          <strong>{callsLoading ? "—" : callMetrics.completed.toLocaleString()}</strong>
          </div>
        </article>
        <article className="call-metric interested">
          <span className="call-metric-icon"><Icon name="users" size={21} /></span>
          <div><small>Interested</small>
          <strong>{callsLoading ? "—" : callMetrics.interested.toLocaleString()}</strong>
          </div>
        </article>
        <article className="call-metric callbacks">
          <span className="call-metric-icon">↩</span>
          <div><small>Callbacks</small>
          <strong>{callsLoading ? "—" : callMetrics.callbacks.toLocaleString()}</strong>
          </div>
        </article>
      </section>
      <section className="leads-card">
        <div className="leads-toolbar">
          <div>
            <h2>Call History</h2>
            <span>{rows.length} records</span>
            {latestCall && statusCall && (
              <section className="calls-live-status" role="status" aria-label="Call activity">
                <span className={`calls-live-dot ${activeCalls.length ? "" : "inactive"}`} aria-hidden="true" />
                <strong className="calls-live-count">{activeCalls.length
                  ? `${activeCalls.length} ${activeCalls.length === 1 ? "call" : "calls"} in progress`
                  : "Last call made"}</strong>
                {activeCalls.length <= 1 && (
                  <>
                    <span className="calls-live-customer">{statusCall.customer_name}</span>
                    {isCallActive(statusCall)
                      ? <span className="badge in-progress">Call in progress</span>
                      : <>
                        {statusCall.call_status !== "—" && <span className={`badge ${formatCallStatus(statusCall.call_status).toLowerCase().replaceAll(" ", "-")}`}>
                          {formatCallStatus(statusCall.call_status)}
                        </span>}
                        {statusCall.call_outcome !== "—" && <span className={`badge ${statusCall.call_outcome.toLowerCase().replaceAll(" ", "-")}`}>
                          {statusCall.call_outcome}
                        </span>}
                      </>}
                  </>
                )}
              </section>
            )}
          </div>
          <div className="lead-tools">
            <label>
              <Icon name="search" size={15} />
              <input
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  resetView();
                }}
                maxLength="50"
                placeholder="Search calls..."
              />
            </label>
            <select
              value={filter}
              onChange={(event) => {
                setFilter(event.target.value);
                resetView();
              }}
            >
              <option value="all">All Calls</option>
              <option value="completed">Completed</option>
              <option value="no answer">No Answer</option>
              <option value="busy">Busy</option>
              <option value="interested">Interested</option>
            </select>
            <button type="button" onClick={exportRows} disabled={!rows.length}>
              ↥ Export
            </button>
          </div>
        </div>
        <div className="calls-history-wrap">
          <table className="calls-history-table">
            <thead>
              <tr>
                <th>Customer Details</th>
                <th>Date</th>
                <th>Queued At</th>
                <th>Ended At</th>
                <th>Call Duration</th>
                <th>Call Cost</th>
                <th>Call Status / Outcome</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {pageRows.map((call) => <Fragment key={call.id}>
                <tr className={expandedCall === call.id ? "call-main-row expanded" : "call-main-row"}>
                  <td className="customer-name"><strong>{call.customer_code} &nbsp; {call.customer_name}</strong><small className="customer-attempt-count">PhNo: {call.primary_phone} &nbsp; | &nbsp; Attempt No: {call.attempt_no ?? call.attempts.length + 1}</small></td>
                  <td>{formatCallDate(call.call_date)}</td>
                  <td>{formatDateTime(call.queued_at)}</td>
                  <td>{formatDateTime(call.ended_at)}</td>
                  <td>{call.call_duration}</td>
                  <td>{call.call_cost}</td>
                  <td>
                    {isCallActive(call) ? <span className="call-row-live-status">
                      <span className="calls-live-waveform" aria-hidden="true">
                        {Array.from({ length: 7 }, (_, index) => (
                          <span key={index} style={{ animationDelay: `${index * 90}ms` }} />
                        ))}
                      </span>
                      <span>Call in progress</span>
                    </span> : call.call_status !== "—" && <span className={`badge ${formatCallStatus(call.call_status).toLowerCase().replaceAll(" ", "-")}`}>
                      {formatCallStatus(call.call_status)}
                    </span>}
                    {call.call_outcome !== "—" && <span className={`badge ${call.call_outcome.toLowerCase().replaceAll(" ", "-")}`}>{call.call_outcome}</span>}
                  </td>
                  <td><button type="button" className={`expand-call-button ${expandedCall === call.id ? "open" : ""}`} onClick={() => setExpandedCall((current) => current === call.id ? null : call.id)} aria-expanded={expandedCall === call.id}><span>{expandedCall === call.id ? "Hide" : "Details"}</span><svg viewBox="0 0 20 20" aria-hidden="true"><path d="m6 8 4 4 4-4" /></svg></button></td>
                </tr>
                {expandedCall === call.id && <tr className="expanded-call-row"><td colSpan="8"><div className="customer-call-attempts">
                  <div className="customer-call-attempts-head"><div><strong>{call.customer_name}&apos;s Previous Calls</strong><span>{call.primary_phone} · {call.attempts.length} previous {call.attempts.length === 1 ? "call" : "calls"}</span></div></div>
                  <div className="customer-attempts-table-wrap"><table className="customer-attempts-table"><thead><tr><th>Customer Details</th><th>Date</th><th>Queued At</th><th>Ended At</th><th>Call Duration</th><th>Call Cost</th><th>Call Outcome</th><th>Action</th></tr></thead><tbody>
                    {call.attempts.map((attempt) => <tr key={attempt.id}><td className="customer-name"><strong>{attempt.customer_code} &nbsp; {attempt.customer_name}</strong><small className="customer-attempt-count">PhNo: {attempt.primary_phone} &nbsp; | &nbsp; Attempt No: {attempt.attempt_no ?? "—"}</small></td><td>{formatCallDate(attempt.call_date)}</td><td>{formatDateTime(attempt.queued_at)}</td><td>{formatDateTime(attempt.ended_at)}</td><td>{attempt.call_duration}</td><td>{attempt.call_cost}</td><td><span className={`badge ${attempt.call_outcome.toLowerCase().replaceAll(" ", "-")}`}>{attempt.call_outcome}</span></td><td>—</td></tr>)}
                  </tbody></table></div>
                </div></td></tr>}
              </Fragment>)}
              {callsLoading && (
                <tr>
                  <td colSpan="8" className="empty-calls">
                    Loading calls...
                  </td>
                </tr>
              )}
                            {!callsLoading && !rows.length && <tr><td colSpan="8" className="empty-calls">{apiCalls.length ? "No calls match the selected search or filter." : "No call records available."}</td></tr>}
            </tbody>
          </table>
        </div>
        <div className="leads-footer">
          <span>
            {rows.length
              ? `Showing ${(safePage - 1) * pageSize + 1} to ${Math.min(safePage * pageSize, rows.length)} of ${rows.length} call records`
              : "Showing 0 call records"}
          </span>
          {totalPages > 1 && <div className="pagination">
            <button
              type="button"
              disabled={safePage === 1}
              onClick={() => {
                setPage((value) => Math.max(1, value - 1));
                setExpandedCall(null);
              }}
            >
              ‹
            </button>
            {Array.from({ length: totalPages }, (_, index) => index + 1).map(
              (value) => (
                <button
                  type="button"
                  key={value}
                  className={value === safePage ? "current" : ""}
                  onClick={() => {
                    setPage(value);
                    setExpandedCall(null);
                  }}
                >
                  {value}
                </button>
              ),
            )}
            <button
              type="button"
              disabled={safePage === totalPages}
              onClick={() => {
                setPage((value) => Math.min(totalPages, value + 1));
                setExpandedCall(null);
              }}
            >
              ›
            </button>
          </div>}
        </div>
      </section>
    </div>
  );
}

export default CallsPage;
