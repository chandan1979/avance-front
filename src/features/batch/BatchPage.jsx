import { useEffect, useRef, useState } from "react";
import { batchApi, lookupApi, uploadApi } from "../../shared/services/api";
import "./BatchPage.css";
import UploadProjectSelect from "./UploadProjectSelect";
import ProjectSelect from "../../shared/components/ProjectSelect";
import useActivePropertyProjects from "../../shared/hooks/useActivePropertyProjects";
import { useToastState } from "../../shared/components/Toast/toastHooks";

const findReadyStatusId = (response) => {
  let readyId = null;
  const visit = (value) => {
    if (readyId !== null) return;
    if (Array.isArray(value)) {
      value.forEach(visit);
      return;
    }
    if (!value || typeof value !== "object") return;
    const statusName = value.status_code ?? value.lookup_code ?? value.code
      ?? value.status_name ?? value.lookup_name ?? value.name ?? value.value;
    if (String(statusName ?? "").trim().toUpperCase() === "READY") {
      const id = value.status_id ?? value.lookup_id ?? value.lookup_value_id ?? value.value_id
        ?? value.lookup_detail_id ?? value.id;
      const numericId = Number(id);
      if (id !== null && id !== undefined && id !== "" && Number.isFinite(numericId)) readyId = numericId;
    }
    Object.values(value).forEach(visit);
  };
  visit(response?.data ?? response);
  return readyId;
};

const canEditProject = (batch) => batch?.status_code === "DRAFT" && batch.property_project_locked === false;
const batchProjectId = (batch) => String(batch?.property_project_id ?? "");

async function listBatches(propertyProjectId, signal) {
  const response = await batchApi.listCallingBatches({ limit: 100, offset: 0, property_project_id: propertyProjectId }, signal);
  const payload = response?.data ?? response;
  const rows = payload?.items ?? payload?.results ?? payload?.records ?? payload?.batches
    ?? payload?.calling_batches ?? payload;
  return Array.isArray(rows) ? rows : [];
}

function toTimeInput(value) {
  const match = String(value ?? "").trim().match(/^([01]?\d|2[0-3]):([0-5]\d)(?::[0-5]\d(?:\.\d+)?)?$/);
  return match ? `${match[1].padStart(2, "0")}:${match[2]}` : "";
}

const uploadRecordId = (record, index) => record.customer_error_detail_id ?? record.error_record_id ?? record.record_id ?? `row-${record.row_number ?? record.row_no ?? index}`;
const uploadRecordError = (record) => record.error_message ?? record.validation_error ?? record.error ?? "Unable to import this row.";

const correctedRecordFields = [
  "first_name", "middle_name", "last_name", "date_of_birth", "gender_id", "pan_number", "aadhaar_last4",
  "primary_phone", "secondary_phone", "email", "primary_address", "secondary_address", "occupation",
];

const correctedRecordForm = (record) => Object.fromEntries(correctedRecordFields.map((field) => [
  field,
  field === "date_of_birth" && record[field] ? String(record[field]).slice(0, 10) : record[field] ?? "",
]));
const optionalValue = (value) => String(value ?? "").trim() || null;

function ErrorRecordEditor({ record, onClose, onSaved }) {
  const [form, setForm] = useState(() => correctedRecordForm(record));
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const errorId = record.customer_error_detail_id ?? record.error_id ?? record.error_record_id;

  const updateField = (field) => (event) => setForm((current) => ({ ...current, [field]: event.target.value }));
  const saveCorrection = async (event) => {
    event.preventDefault();
    if (saving) return;
    if (errorId == null || record.batch_id == null) {
      setSaveError("This error record does not include its error ID and batch ID.");
      return;
    }
    const phoneWithCountryCode = /^\+?91\d{10}$/;
    if (optionalValue(form.primary_phone) && !phoneWithCountryCode.test(form.primary_phone.trim())) {
      setSaveError("Primary phone must include the country code, for example 919876543210 or +919876543210.");
      return;
    }
    if (optionalValue(form.secondary_phone) && !phoneWithCountryCode.test(form.secondary_phone.trim())) {
      setSaveError("Secondary phone must include the country code, for example 919876543210 or +919876543210.");
      return;
    }
    setSaving(true);
    setSaveError("");
    try {
      const response = await batchApi.reprocessErrorRecord({
        error_id: errorId,
        batch_id: record.batch_id,
        first_name: optionalValue(form.first_name),
        middle_name: optionalValue(form.middle_name),
        last_name: optionalValue(form.last_name),
        date_of_birth: optionalValue(form.date_of_birth),
        gender_id: optionalValue(form.gender_id) == null ? null : Number(form.gender_id),
        pan_number: optionalValue(form.pan_number),
        aadhaar_last4: optionalValue(form.aadhaar_last4),
        primary_phone: optionalValue(form.primary_phone),
        secondary_phone: optionalValue(form.secondary_phone),
        email: optionalValue(form.email),
        primary_address: optionalValue(form.primary_address),
        secondary_address: optionalValue(form.secondary_address),
        occupation: optionalValue(form.occupation),
      });
      const envelope = response?.data ?? response;
      const result = envelope?.data ?? envelope;
      if (response?.success === false || envelope?.success === false || result?.status !== "success") {
        throw new Error(result?.error_message ?? response?.message ?? envelope?.message ?? "Unable to save this corrected record.");
      }
      onSaved(result);
    } catch (correctionError) {
      setSaveError(correctionError.message || "Unable to save this corrected record.");
    } finally {
      setSaving(false);
    }
  };

  return <div className="batch-error-editor-backdrop">
    <form className="batch-error-editor" role="dialog" aria-modal="true" aria-labelledby="batch-error-editor-title" onSubmit={saveCorrection}>
      <header><div><span className="batch-editor-eyebrow">Row {record.row_number ?? "—"}</span><h2 id="batch-error-editor-title">Correct error record</h2><p>Review the complete customer record before creating the lead.</p></div><button type="button" aria-label="Close error record" disabled={saving} onClick={onClose}>×</button></header>
      <div className="batch-editor-problem"><strong>Why this row failed</strong><span>{uploadRecordError(record)}</span></div>
      <div className="batch-error-fields">
        <label>First name<input value={form.first_name} onChange={updateField("first_name")} /></label>
        <label>Middle name<input value={form.middle_name} onChange={updateField("middle_name")} /></label>
        <label>Last name<input value={form.last_name} onChange={updateField("last_name")} /></label>
        <label>Date of birth<input type="date" value={form.date_of_birth} onChange={updateField("date_of_birth")} /></label>
        <label>Gender ID<input type="number" min="1" value={form.gender_id} onChange={updateField("gender_id")} /></label>
        <label>Occupation<input value={form.occupation} onChange={updateField("occupation")} /></label>
        <label>Primary phone<input value={form.primary_phone} onChange={updateField("primary_phone")} placeholder="919876543210" /></label>
        <label>Secondary phone<input value={form.secondary_phone} onChange={updateField("secondary_phone")} placeholder="Include country code" /></label>
        <label>Pan number<input value={form.pan_number} onChange={updateField("pan_number")} /></label>
        <label>Aadhaar last 4<input inputMode="numeric" maxLength="4" value={form.aadhaar_last4} onChange={updateField("aadhaar_last4")} /></label>
        <label className="batch-error-email">Email address<input type="email" value={form.email} onChange={updateField("email")} /></label>
        <label className="batch-error-email">Primary address<textarea rows="2" value={form.primary_address} onChange={updateField("primary_address")} /></label>
        <label className="batch-error-email">Secondary address<textarea rows="2" value={form.secondary_address} onChange={updateField("secondary_address")} /></label>
      </div>
      {saveError && <p className="batch-update-error" role="alert">{saveError}</p>}
      <div className="batch-error-editor-actions"><button type="button" disabled={saving} onClick={onClose}>Cancel</button><button type="submit" disabled={saving}>{saving ? "Saving…" : "Save & create lead"}</button></div>
    </form>
  </div>;
}

function UploadResults({ data, onBatchChanged }) {
  const summary = data.summary ?? {};
  const initialErrors = Array.isArray(data.error_records) ? data.error_records : [];
  const initialStatus = data.batch?.status_code ?? data.batch?.status ?? data.batch_status_code ?? data.batch_status
    ?? data.status_code ?? (["DRAFT", "STOPPED"].includes(String(data.status).toUpperCase()) ? data.status : null)
    ?? (Number(summary.imported) > 0 ? "DRAFT" : initialErrors.length ? "STOPPED" : null);
  const [errors, setErrors] = useState(initialErrors);
  const [status, setStatus] = useState(initialStatus);
  const [editing, setEditing] = useState(null);
  const [resolvedLead, setResolvedLead] = useState(null);
  const [metrics, setMetrics] = useState({
    totalRecords: Number(data.batch?.total_records ?? summary.total_rows
      ?? Number(summary.imported ?? 0) + Number(summary.skipped_duplicates ?? summary.skipped ?? 0) + Number(summary.errors ?? initialErrors.length)),
    validRecords: Number(data.batch?.valid_records ?? summary.imported ?? 0),
    skippedRecords: Number(data.batch?.skipped_records ?? summary.skipped_duplicates ?? summary.skipped ?? 0),
    errorRecords: Number(data.batch?.error_records ?? summary.errors ?? initialErrors.length),
    leadsCreated: Number(summary.leads_created ?? summary.imported ?? 0),
  });

  const openEditor = (record, index) => {
    setEditing({ ...record, batch_id: record.batch_id ?? data.batch?.batch_id, _id: uploadRecordId(record, index) });
  };

  const saveCorrectedRecord = (result) => {
    setErrors((current) => current.filter((record, index) => uploadRecordId(record, index) !== editing._id));
    setMetrics((current) => ({
      totalRecords: Number(result.total_records ?? current.totalRecords),
      validRecords: Number(result.valid_records ?? current.validRecords),
      skippedRecords: Number(result.skipped_records ?? current.skippedRecords),
      errorRecords: Number(result.error_records ?? Math.max(0, current.errorRecords - 1)),
      leadsCreated: current.leadsCreated + (result.lead_id != null ? 1 : 0),
    }));
    setStatus(result.batch_status ?? status);
    setResolvedLead({ action: result.customer_action, leadCreated: result.lead_id != null });
    setEditing(null);
    onBatchChanged?.();
  };

  return <section className="batch-upload-results" aria-label="Upload results" aria-live="polite">
    <div className="batch-results-heading">
      <div><h3>Upload results</h3><p>Review and correct rows that could not be imported.</p></div>
      {status && <span className={`batch-table-status ${String(status).toLowerCase()}`}>{status}</span>}
    </div>
    <dl className="batch-results-summary">
      <div><dd>{metrics.totalRecords.toLocaleString()}</dd><dt>Total rows</dt></div>
      <div className="accepted"><dd>{metrics.validRecords.toLocaleString()}</dd><dt>Customers imported</dt></div>
      <div><dd>{metrics.leadsCreated.toLocaleString()}</dd><dt>Leads created</dt></div>
      <div><dd>{metrics.skippedRecords.toLocaleString()}</dd><dt>Existing customers skipped</dt></div>
      <div className={metrics.errorRecords ? "attention" : "resolved"}><dd>{metrics.errorRecords.toLocaleString()}</dd><dt>Errors requiring correction</dt></div>
    </dl>
    {resolvedLead && <div className="batch-record-resolved" role="status"><strong>{resolvedLead.action === "REUSED" ? "Existing customer reused" : resolvedLead.action === "CREATED" ? "New customer created" : "Customer correction saved"}</strong><span>{resolvedLead.leadCreated ? "Lead created successfully." : "Customer correction saved."} The batch is now {status}.</span></div>}
    {errors.length > 0 && <div className="batch-error-review">
      <div className="batch-error-review-title"><div><h4>Records needing attention</h4><p>Fix a record to validate it and create its lead.</p></div><strong>{errors.length} remaining</strong></div>
      <div className="batch-records-table-wrap"><table className="batch-error-table">
        <thead><tr><th>Row</th><th>Phone</th><th>Issue</th><th>Action</th></tr></thead>
        <tbody>{errors.map((record, index) => <tr key={uploadRecordId(record, index)}>
          <td>{record.row_number ?? record.row_no ?? "—"}</td>
          <td>{record.phone_number ?? record.primary_phone ?? record.phone ?? "—"}</td>
          <td><span className="batch-record-issue">{uploadRecordError(record)}</span></td>
          <td><button type="button" className="batch-record-edit" onClick={() => openEditor(record, index)}>Edit &amp; resolve</button></td>
        </tr>)}</tbody>
      </table>
    </div></div>}
    {!errors.length && <p className="batch-errors-cleared">All uploaded rows have been resolved.</p>}

    {editing && <ErrorRecordEditor record={editing} onClose={() => setEditing(null)} onSaved={saveCorrectedRecord} />}
  </section>;
}

export default function BatchPage({ Icon, onNavigate }) {
  const inputRef = useRef(null);
  const uploadInProgress = useRef(false);
  const [file, setFile] = useState(null);
  const { projects, error: projectsError } = useActivePropertyProjects();
  const [uploadProjectId, setUploadProjectId] = useState("");
  const [filterProjectId, setFilterProjectId] = useState("");
  const [batchListRevision, setBatchListRevision] = useState(0);
  const [batches, setBatches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [uploadResult, setUploadResult] = useState(null);
  const [, setMessage] = useToastState("success");
  const [error, setError] = useToastState("error");
  const [editingBatch, setEditingBatch] = useState(null);
  const [editProjectId, setEditProjectId] = useState("");
  const [batchEditError, setBatchEditError] = useState("");
  const [updateForm, setUpdateForm] = useState({ max_attempts: "", retry_after_minutes: "", calling_start_time: "", calling_end_time: "" });
  const [updating, setUpdating] = useState(false);
  const [loadingBatchId, setLoadingBatchId] = useState(null);
  const [batchToDelete, setBatchToDelete] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [batchNames, setBatchNames] = useState([]);
  const [selectedBatchName, setBatchName] = useState("");
  const [batchSearch, setBatchSearch] = useState("");
  const [batchRecords, setBatchRecords] = useState([]);
  const [batchRecordTotals, setBatchRecordTotals] = useState({ customers: 0, errors: 0 });
  const [editingErrorRecord, setEditingErrorRecord] = useState(null);
  const [recordsRevision, setRecordsRevision] = useState(0);
  const [loadingRecords, setLoadingRecords] = useState(false);
  const [recordsError, setRecordsError] = useToastState("error");
  const [reprocessingRecordId, setReprocessingRecordId] = useState(null);
  const projectChanged = canEditProject(editingBatch) && editProjectId !== "" && editProjectId !== batchProjectId(editingBatch);

  const setSelectedBatchName = (name) => {
    if (name === selectedBatchName) return;
    setBatchName(name);
    setBatchRecords([]);
    setBatchRecordTotals({ customers: 0, errors: 0 });
    setEditingErrorRecord(null);
    setRecordsError("");
    setLoadingRecords(Boolean(name));
  };

  useEffect(() => {
    const controller = new AbortController();
    listBatches(filterProjectId, controller.signal).then((rows) => {
      if (!controller.signal.aborted) setBatches(rows);
    }).catch((loadError) => {
      if (!controller.signal.aborted) setError(loadError.message || "Unable to load batches.");
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [filterProjectId, batchListRevision, setError]);
  useEffect(() => {
    const controller = new AbortController();
    const loadBatchNames = async () => {
      try {
        const response = await batchApi.listCallingBatchNames(controller.signal);
        const payload = response?.data ?? response;
        const rows = Array.isArray(payload) ? payload : payload?.items ?? payload?.names ?? payload?.batch_names ?? payload?.results ?? [];
        if (!controller.signal.aborted) setBatchNames((Array.isArray(rows) ? rows : []).map((item) => typeof item === "string" ? item : item.batch_name ?? item.name).filter(Boolean));
      } catch (namesError) {
        if (namesError.name !== "AbortError") setError(namesError.message || "Unable to load batch names.");
      }
    };
    loadBatchNames();
    return () => controller.abort();
  }, [batchListRevision, setError]);
  useEffect(() => {
    if (!selectedBatchName) return undefined;
    const controller = new AbortController();
    const loadRecords = async () => {
      setLoadingRecords(true);
      try {
        const response = await batchApi.getBatchRecordsByName(selectedBatchName, { page: 1, limit: 20 }, controller.signal);
        const payload = response?.data?.data ?? response?.data ?? response;
        const customers = Array.isArray(payload?.customers) ? payload.customers : [];
        const errors = Array.isArray(payload?.errors) ? payload.errors : [];
        const legacyRows = Array.isArray(payload) ? payload : payload?.items ?? payload?.records ?? payload?.leads ?? payload?.results ?? [];
        const rows = customers.length || errors.length
          ? [...customers.map((record) => ({ ...record, _recordType: "customer" })), ...errors.map((record) => ({ ...record, _recordType: "error" }))]
          : legacyRows;
        if (!controller.signal.aborted) {
          setBatchRecords(Array.isArray(rows) ? rows : []);
          setBatchRecordTotals({
            customers: Number(payload?.total_customers ?? customers.length),
            errors: Number(payload?.total_errors ?? errors.length),
          });
        }
      } catch (recordsLoadError) {
        if (!controller.signal.aborted) { setBatchRecords([]); setBatchRecordTotals({ customers: 0, errors: 0 }); setRecordsError(recordsLoadError.message || "Unable to load batch records."); }
      } finally { if (!controller.signal.aborted) setLoadingRecords(false); }
    };
    loadRecords();
    return () => controller.abort();
  }, [selectedBatchName, recordsRevision, setRecordsError]);
  const chooseFile = (selected) => {
    if (!selected || uploadInProgress.current) return;
    setError("");
    setFile(null);
    const extension = selected.name.split(".").pop()?.toLowerCase();
    if (!["csv", "xlsx", "xls"].includes(extension)) {
      setError("Select a CSV or Excel file.");
      return;
    }
    if (selected.size > 25 * 1024 * 1024) {
      setError("The file cannot exceed 25 MB.");
      return;
    }
    setFile(selected);
  };
  const upload = async () => {
    if (!file || !uploadProjectId || uploadInProgress.current) return;
    uploadInProgress.current = true;
    setUploading(true);
    setError("");
    setMessage("");
    setUploadResult(null);
    try {
      const response = await uploadApi.uploadCustomerFile(file, { property_project_id: uploadProjectId });
      const data = response?.data;
      if (data?.summary || Array.isArray(data?.error_records)) setUploadResult(data);
      else setMessage(response?.message || "Upload complete.");
      setFile(null);
      setUploadProjectId("");
      setFilterProjectId("");
      setBatchSearch("");
      setSelectedBatchName("");
      setBatchListRevision((revision) => revision + 1);
    } catch (uploadError) {
      setError(uploadError.message || "Unable to import file.");
    } finally {
      uploadInProgress.current = false;
      setUploading(false);
    }
  };
  const nameOf = (batch) => batch.batch_name ?? batch.name ?? batch.file_name ?? batch.filename ?? "Untitled batch";
  const fileNameOf = (batch) => {
    const directValue = batch.file_name
      ?? batch.filename
      ?? batch.fileName
      ?? batch.original_file_name
      ?? batch.original_filename
      ?? batch.uploaded_file_name
      ?? batch.upload_file_name
      ?? batch.source_file_name
      ?? batch.customer_file_name
      ?? batch.csv_file_name
      ?? batch.source_file
      ?? batch.file_path
      ?? batch.file?.name
      ?? batch.file?.file_name
      ?? batch.upload?.file_name
      ?? batch.metadata?.file_name;
    const discoveredValue = directValue ?? Object.entries(batch).find(([key, value]) =>
      typeof value === "string" && key.toLowerCase().includes("file") && (key.toLowerCase().includes("name") || key.toLowerCase().includes("path"))
    )?.[1];
    if (!discoveredValue) return "—";
    return String(discoveredValue).split(/[\\/]/).pop() || "—";
  };
  const countOf = (batch) => batch.total_users ?? batch.user_count ?? batch.leads_created ?? batch.total_records ?? 0;
  const idOf = (batch) => batch.batch_id ?? batch.id;
  const statusOf = (batch) => batch.status_code ?? batch.status ?? "—";
  const callingTimesOf = (batch) => {
    const [legacyStart, legacyEnd] = (batch.calling_hours ?? batch.call_window ?? "").split(/\s*[–-]\s*/);
    return {
      calling_start_time: toTimeInput(batch.calling_start_time ?? batch.calling_start ?? legacyStart),
      calling_end_time: toTimeInput(batch.calling_end_time ?? batch.calling_end ?? legacyEnd),
    };
  };
  const callingHoursOf = (batch) => {
    const { calling_start_time: start, calling_end_time: end } = callingTimesOf(batch);
    return start && end ? `${start} – ${end}` : "—";
  };
  const isBatchLocked = (batch) => ["completed", "stopped"].includes(String(statusOf(batch)).trim().toLowerCase());
  const normalizedBatchSearch = batchSearch.trim().toLowerCase();
  const availableBatchNames = [...new Set([...(filterProjectId ? [] : batchNames), ...batches.map(nameOf)].filter(Boolean))];
  const visibleBatches = batches.filter((batch) => {
    const matchesName = !selectedBatchName || nameOf(batch) === selectedBatchName;
    const matchesSearch = !normalizedBatchSearch || [nameOf(batch), fileNameOf(batch), statusOf(batch), batch.property_project_name]
      .some((value) => String(value).toLowerCase().includes(normalizedBatchSearch));
    return matchesName && matchesSearch;
  });
  const isDraftBatch = (batch) => String(statusOf(batch)).trim().toUpperCase() === "DRAFT";
  const confirmDeleteBatch = async () => {
    if (!batchToDelete || isDeleting) return;
    const deletingBatchId = idOf(batchToDelete);
    const deletingBatchName = nameOf(batchToDelete);
    if (deletingBatchId == null) {
      setError("This batch does not include a batch ID.");
      return;
    }
    setIsDeleting(true);
    setError("");
    try {
      const response = await batchApi.deleteCallingBatch(deletingBatchId);
      const result = response?.data ?? response;
      if (response?.success === false) throw new Error(response.message || "Unable to delete the batch.");
      setBatchToDelete(null);
      if (idOf(editingBatch ?? {}) === deletingBatchId) setEditingBatch(null);
      if (selectedBatchName === deletingBatchName) setSelectedBatchName("");
      setBatches((current) => current.filter((batch) => idOf(batch) !== deletingBatchId));
      setBatchListRevision((revision) => revision + 1);
      setMessage(`Batch deleted successfully. ${Number(result.deleted_leads ?? 0)} leads, ${Number(result.deleted_customers ?? 0)} exclusive customers, and ${Number(result.deleted_error_records ?? 0)} error records were removed. ${Number(result.preserved_shared_customers ?? 0)} shared customers were preserved.`);
    } catch (deleteError) {
      const status = deleteError.status;
      const backendMessage = deleteError.data?.message || deleteError.message;
      const fallback = status === 404 ? "The batch no longer exists."
        : [401, 403].includes(status) ? "You do not have permission to delete this batch."
        : status === 409 ? "This batch can no longer be deleted."
        : "Unable to delete the batch. Please try again.";
      setError(backendMessage || fallback);
      if ([404, 409].includes(status)) {
        setBatchToDelete(null);
        setBatchListRevision((revision) => revision + 1);
      }
    } finally {
      setIsDeleting(false);
    }
  };
  const loadBatchDetails = async (batch) => {
    const { data } = await batchApi.getCallingBatchById(idOf(batch));
    const payload = data?.calling_batch ?? data?.batch ?? data;
    const latestBatch = Array.isArray(payload?.items) ? payload.items[0] : payload;
    if (!latestBatch || typeof latestBatch !== "object" || Array.isArray(latestBatch)) {
      throw new Error("Batch details are unavailable.");
    }
    const resolvedBatch = {
      ...batch, ...latestBatch,
      status_code: latestBatch.status_code,
      property_project_locked: latestBatch.property_project_locked,
    };
    setEditingBatch(resolvedBatch);
    setEditProjectId(batchProjectId(resolvedBatch));
    setUpdateForm({
      max_attempts: resolvedBatch.max_attempts ?? resolvedBatch.max_retries ?? "",
      retry_after_minutes: resolvedBatch.retry_after_minutes ?? resolvedBatch.retry_after ?? resolvedBatch.retry_delay ?? "",
      ...callingTimesOf(resolvedBatch),
    });
  };
  const openUpdate = async (batch) => {
    if (loadingBatchId != null || idOf(batch) == null) return;
    setLoadingBatchId(idOf(batch));
    setError("");
    setBatchEditError("");
    try {
      await loadBatchDetails(batch);
    } catch (getError) {
      setError(getError.message || "Unable to load calling batch details.");
    } finally {
      setLoadingBatchId(null);
    }
  };
  const updateBatch = async (event) => {
    event.preventDefault();
    if (!editingBatch || updating) return;
    const action = event.nativeEvent.submitter?.value;
    const saveProject = action === "project";
    const startProcessing = action === "start";
    if (isBatchLocked(editingBatch) || (saveProject ? !projectChanged : projectChanged)) return;
    if (startProcessing && statusOf(editingBatch) !== "DRAFT") return;
    setUpdating(true);
    setBatchEditError("");
    try {
      if (saveProject) {
        await batchApi.updateCallingBatch({
          batch_id: idOf(editingBatch),
          property_project_id: Number(editProjectId),
        });
        setBatchListRevision((revision) => revision + 1);
        setMessage("Property project saved.");
        setEditingBatch(null);
        return;
      }
      const batchUpdate = {
        ...updateForm,
        batch_id: idOf(editingBatch),
        max_attempts: Number(updateForm.max_attempts),
        retry_after_minutes: Number(updateForm.retry_after_minutes),
      };
      if (startProcessing) {
        const readyStatusId = findReadyStatusId(await lookupApi.fetchValues("BATCH_STATUS"));
        if (readyStatusId === null) throw new Error("Unable to find the READY batch status.");
        batchUpdate.status_id = readyStatusId;
      }
      await batchApi.updateCallingBatch(batchUpdate);
      setBatchListRevision((revision) => revision + 1);
      setMessage(startProcessing ? "Batch is ready for processing." : "Calling window saved.");
      setEditingBatch(null);
    } catch (updateError) {
      const message = updateError.message || "Unable to update calling batch.";
      setBatchEditError(message);
      if (saveProject) {
        setBatchListRevision((revision) => revision + 1);
        try {
          await loadBatchDetails(editingBatch);
        } catch (refreshError) {
          setEditingBatch(null);
          setError(`${message} ${refreshError.message || "Unable to reload batch details."}`);
        }
      }
    }
    finally { setUpdating(false); }
  };
  const recordIdOf = (record) => record.customer_error_detail_id ?? record.record_id ?? record.batch_record_id ?? record.error_record_id ?? record.id;
  const recordNameOf = (record) => (record.customer_name ?? record.full_name ?? record.name
    ?? [record.first_name, record.middle_name, record.last_name].filter(Boolean).join(" ")) || "—";
  const canEditError = (record) => record._recordType === "error" || record.customer_error_detail_id != null
    || ["error", "failed", "invalid"].includes(String(record.status_code ?? record.status ?? "").trim().toLowerCase())
    || Boolean(record.error_message ?? record.validation_error);
  const reprocessLegacyRecord = async (record) => {
    const recordId = recordIdOf(record);
    if (reprocessingRecordId != null || recordId == null) return;
    setReprocessingRecordId(recordId);
    setRecordsError("");
    try {
      const response = await batchApi.reprocessErrorRecord({ record_id: recordId, batch_name: selectedBatchName });
      const envelope = response?.data ?? response;
      const result = envelope?.data ?? envelope;
      if (result?.status !== "success") throw new Error(result?.error_message || "Unable to reprocess this record.");
      setBatchListRevision((revision) => revision + 1);
      setRecordsRevision((revision) => revision + 1);
    } catch (reprocessError) {
      setRecordsError(reprocessError.message || "Unable to reprocess this record.");
    } finally {
      setReprocessingRecordId(null);
    }
  };
  const correctedBatchError = (result) => {
    const customerMessage = result.customer_action === "REUSED" ? "Existing customer reused."
      : result.customer_action === "CREATED" ? "New customer created." : "Customer correction saved.";
    setMessage(`${customerMessage}${result.lead_id != null ? " Lead created." : ""}`);
    setEditingErrorRecord(null);
    setBatchListRevision((revision) => revision + 1);
    setRecordsRevision((revision) => revision + 1);
  };

  return <div className="batch-reference-page">
    <header className="batch-reference-heading"><h1>Batches</h1><p>Import lead files and review completed batches.</p></header>
    <section className="batch-import-card"><div className="batch-section-title"><span><Icon name="upload" size={16} /></span><div><h2>Import Leads</h2><p>Upload customer files (.xlsx, .csv) for AI voice outreach.</p></div></div><div className="batch-dropzone" onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); chooseFile(event.dataTransfer.files[0]); }} onClick={() => { if (!uploadInProgress.current) inputRef.current?.click(); }}><input ref={inputRef} type="file" accept=".csv,.xlsx,.xls" hidden disabled={uploading} onChange={(event) => {
      chooseFile(event.target.files[0]);
      event.target.value = "";
    }} /><span><Icon name="upload" size={18} /></span><strong>Drag and drop your file here or <u>Browse Files</u></strong><small>Supports Excel and CSV up to 25 MB</small></div>
      <p className="batch-upload-hint">Keep phone numbers as text and include +91 as the country code. Filenames must be unique within the selected project.</p>
      {file && <div className="selected-batch-file"><span><Icon name="file" size={17} /></span><div><strong>{file.name}</strong><small>{(file.size / 1024 / 1024).toFixed(2)} MB · Ready to validate</small></div><button type="button" aria-label="Remove selected file" disabled={uploading} onClick={() => setFile(null)}>×</button></div>}
      {projects?.length > 0
        ? <UploadProjectSelect projects={projects} value={uploadProjectId} onChange={setUploadProjectId} disabled={uploading} />
        : <div className="batch-project-field">
          <span>Property Project (required)</span>
          {projectsError ? <span role="alert">{projectsError}</span>
            : projects === null ? <span role="status">Loading property projects…</span>
            : <div className="batch-project-empty">
              <span>No active projects available</span>
              <button type="button" onClick={() => onNavigate("property-projects", { addProject: true })}>Add Project</button>
            </div>}
        </div>}
      <footer><button type="button" disabled={!file || !uploadProjectId || uploading} onClick={upload}>{uploading ? "Importing..." : "Continue to Validate & Import"} <b>→</b></button></footer>
      {uploadResult && <UploadResults data={uploadResult} onBatchChanged={() => setBatchListRevision((revision) => revision + 1)} />}
    </section>
    <div className="previous-batches-heading"><div><h2>Previous Batches</h2><p>Review the lead files you have uploaded and the users added from each batch.</p></div>
      <div className="batch-list-filters">
        <ProjectSelect label="Property Project filter" value={filterProjectId} projects={projects} error={projectsError} onChange={(id) => {
          setFilterProjectId(id);
          setSelectedBatchName("");
          setBatchSearch("");
          setBatches([]);
          setError("");
          setLoading(true);
        }} />
        <label className="previous-batches-combobox"><Icon name="search" size={16}/><input list="batch-name-options" type="search" value={batchSearch} onMouseDown={() => { if (selectedBatchName && batchSearch === selectedBatchName) { setBatchSearch(""); setSelectedBatchName(""); } }} onChange={(event) => { const value = event.target.value; setBatchSearch(value); setSelectedBatchName(availableBatchNames.includes(value) ? value : ""); }} placeholder="All batch names" aria-label="Search batch names" title="Click again after selecting to show all batch names" maxLength="100"/><datalist id="batch-name-options">{availableBatchNames.map((batchName) => <option key={batchName} value={batchName}/>)}</datalist></label>
      </div>
    </div>
    <section className="previous-batches-table-card">
      <div className="previous-batches-table-wrap">
        <table className="previous-batches-table">
          <thead><tr>
            <th>Batch Name</th><th>File Name</th><th>Property Project</th><th>Max attempts</th>
            <th>Retry after (min)</th><th>Calling hours (IST)</th><th>Rows accepted</th>
            <th>Row errors</th><th>Status</th><th>Actions</th>
          </tr></thead>
          <tbody>{visibleBatches.map((batch, index) => <tr key={idOf(batch) ?? index}>
            <td><strong>{nameOf(batch)}</strong></td>
            <td><span className="batch-file-name" title={fileNameOf(batch)}>{fileNameOf(batch)}</span></td>
            <td>{batch.property_project_name || "—"}</td>
            <td>{batch.max_attempts ?? batch.max_retries ?? "—"}</td>
            <td>{batch.retry_after_minutes ?? batch.retry_after ?? batch.retry_delay ?? "—"}</td>
            <td>{callingHoursOf(batch)}</td>
            <td><strong>{Number(batch.valid_records ?? batch.imported ?? batch.imported_count ?? batch.leads_created ?? countOf(batch)).toLocaleString()}</strong>{Number(batch.skipped_records ?? batch.skipped_duplicates ?? 0) > 0 && <small className="batch-skipped-count">{Number(batch.skipped_records ?? batch.skipped_duplicates).toLocaleString()} skipped</small>}</td>
            <td>{Number((Array.isArray(batch.error_records) ? batch.error_records.length : batch.error_records)
              ?? batch.failed_records ?? 0).toLocaleString()}</td>
            <td><span className={`batch-table-status ${String(statusOf(batch)).toLowerCase().replaceAll(" ", "-")}`}>{statusOf(batch)}</span></td>
            <td><div className="batch-row-actions"><button type="button" className="batch-update-button" onClick={() => openUpdate(batch)}
              disabled={loadingBatchId != null || idOf(batch) == null}>
              {loadingBatchId === idOf(batch) ? "Loading…" : isBatchLocked(batch) ? "View details" : "Update"}
            </button>{isDraftBatch(batch) && <button type="button" className="batch-delete-button" onClick={() => setBatchToDelete(batch)}>Delete</button>}</div></td>
          </tr>)}</tbody>
        </table>
      </div>
      {loading && <p className="batch-empty">Loading batches...</p>}
      {!loading && !error && !visibleBatches.length && <p className="batch-empty">No batches found.</p>}
    </section>
    {selectedBatchName && <section className="batch-records-card">
      <header><div><h2>Batch Records</h2><p>{selectedBatchName}</p></div><strong>{batchRecordTotals.customers} customers · {batchRecordTotals.errors} errors</strong></header>
      {loadingRecords ? <p className="batch-records-message">Loading batch records...</p> : batchRecords.length ? <div className="batch-records-table-wrap"><table>
        <thead><tr><th>Customer Details</th><th>Phone</th><th>Status</th><th>Error</th><th>Actions</th></tr></thead>
        <tbody>{batchRecords.map((record, index) => <tr key={record.lead_id != null ? `lead-${record.lead_id}` : `record-${recordIdOf(record) ?? index}`}>
          <td><strong>{recordNameOf(record)}</strong><small>{record.customer_code ?? record.customer_id ?? record.lead_code ?? `Row ${record.row_number ?? "—"}`}</small></td>
          <td>{record.primary_phone ?? record.phone_number ?? record.phone ?? record.mobile_number ?? "—"}</td>
          <td><span className={`batch-table-status ${canEditError(record) ? "failed" : "draft"}`}>{canEditError(record) ? "ERROR" : record.status_code ?? record.status ?? "IMPORTED"}</span></td>
          <td>{canEditError(record) ? uploadRecordError(record) : "—"}</td>
          <td>{canEditError(record) ? (record.customer_error_detail_id != null && record.batch_id != null
            ? <button type="button" className="record-reprocess-button" onClick={() => setEditingErrorRecord(record)}>Edit &amp; resolve</button>
            : <button type="button" className="record-reprocess-button" disabled={reprocessingRecordId != null || recordIdOf(record) == null} onClick={() => reprocessLegacyRecord(record)}>{reprocessingRecordId === recordIdOf(record) ? "Reprocessing..." : "Reprocess"}</button>) : "—"}</td>
        </tr>)}</tbody>
      </table></div> : recordsError ? <p className="batch-records-message">Batch records are unavailable right now.</p> : <p className="batch-records-message">No records found for this batch.</p>}
    </section>}
    {editingErrorRecord && <ErrorRecordEditor record={editingErrorRecord} onClose={() => setEditingErrorRecord(null)} onSaved={correctedBatchError} />}
    {editingBatch && <div className="batch-update-backdrop">
      <form className="batch-update-dialog" role="dialog" aria-modal="true" aria-labelledby="batch-update-title" onSubmit={updateBatch}>
        <header>
          <h2 id="batch-update-title">{isBatchLocked(editingBatch) ? "Calling batch details" : "Update calling batch"}</h2>
          <button type="button" aria-label="Close" disabled={updating} onClick={() => setEditingBatch(null)}>×</button>
        </header>
        <p className="batch-dialog-context">{nameOf(editingBatch)} · {statusOf(editingBatch)}</p>
        <section className="batch-project-details" aria-labelledby="batch-project-details-title">
          <h3 id="batch-project-details-title">Assigned Property Project</h3>
          <p>{editingBatch.property_project_name || "—"}</p>
          {canEditProject(editingBatch) ? (
            <div className="batch-project-edit-controls">
              <label>Change Property Project
                <select value={editProjectId} disabled={updating || !projects?.length}
                  onChange={(event) => setEditProjectId(event.target.value)}>
                  {!batchProjectId(editingBatch) && <option value="">Select a property project</option>}
                  {batchProjectId(editingBatch) && !projects?.some((project) => String(project.property_project_id) === batchProjectId(editingBatch)) &&
                    <option value={batchProjectId(editingBatch)}>{editingBatch.property_project_name ?? "Current project"}</option>}
                  {projects?.map((project) => <option key={project.property_project_id} value={project.property_project_id}>
                    {project.project_name}{project.locality ? ` — ${project.locality}` : ""}
                  </option>)}
                </select>
              </label>
              <button type="submit" value="project" formNoValidate disabled={updating || !projectChanged}>Save project</button>
              {!projects?.length && <p>{projectsError || (projects === null ? "Loading property projects…" : "No active projects available")}</p>}
            </div>
          ) : <p className="batch-project-lock">The property project is locked for this batch.</p>}
        </section>
        <div className="batch-calling-fields">
          {[
            { name: "calling_start_time", label: "Calling start time (IST)", type: "time" },
            { name: "calling_end_time", label: "Calling end time (IST)", type: "time" },
            { name: "retry_after_minutes", label: "Retry after (minutes)", type: "number", min: 0 },
            { name: "max_attempts", label: "Max attempts", type: "number", min: 1 },
          ].map(({ name, label, type, min }) => <label key={name}>{label}
            <input type={type} min={min} value={updateForm[name]} required disabled={updating || isBatchLocked(editingBatch)}
              onChange={(event) => setUpdateForm((current) => ({ ...current, [name]: event.target.value }))} />
          </label>)}
        </div>
        {batchEditError && <p className="batch-update-error" role="alert">{batchEditError}</p>}
        {projectChanged && <p className="batch-project-lock">Save the project change before updating the calling window or starting processing.</p>}
        <footer>
          {isDraftBatch(editingBatch) && <button type="button" className="batch-dialog-delete" disabled={updating} onClick={() => setBatchToDelete(editingBatch)}>Delete batch</button>}
          <button type="button" disabled={updating} onClick={() => setEditingBatch(null)}>{isBatchLocked(editingBatch) ? "Done" : "Cancel"}</button>
          {!isBatchLocked(editingBatch) && <>
            <button type="submit" value="save" disabled={updating || projectChanged}>{updating ? "Updating…" : "Save calling window"}</button>
            {statusOf(editingBatch) === "DRAFT" &&
              <button type="submit" value="start" disabled={updating || projectChanged}>Start processing</button>}
          </>}
        </footer>
      </form>
    </div>}
    {batchToDelete && <div className="batch-delete-backdrop">
      <section className="batch-delete-dialog" role="dialog" aria-modal="true" aria-labelledby="batch-delete-title" aria-describedby="batch-delete-description">
        <div className="batch-delete-icon" aria-hidden="true">!</div>
        <h2 id="batch-delete-title">Delete this Draft batch?</h2>
        <p id="batch-delete-description">This will delete the batch, its leads, unresolved error records, and customers used only by this batch. Shared customers will be preserved.</p>
        <strong>This action cannot be undone.</strong>
        <div className="batch-delete-context">{nameOf(batchToDelete)}</div>
        <footer><button type="button" disabled={isDeleting} onClick={() => setBatchToDelete(null)}>Cancel</button><button type="button" className="confirm-delete" disabled={isDeleting} onClick={confirmDeleteBatch}>{isDeleting ? "Deleting..." : "Delete Batch"}</button></footer>
      </section>
    </div>}
  </div>;
}
