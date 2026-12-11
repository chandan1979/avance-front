import { useEffect, useRef, useState } from "react";
import { useToast } from "../../shared/components/Toast/toastHooks";
import { propertyProjectApi } from "../../shared/services/api";
import "./PropertyProjectsPage.css";

const PAGE_SIZE = 20;
const EMPTY_PROJECT = { project_code: "", project_name: "", locality: "" };
const PROJECT_FIELDS = [
  ["project_code", "Project Code"],
  ["project_name", "Project Name"],
  ["locality", "Locality"],
];
const ACTION_LABELS = {
  add: "Add Project",
  edit: "Edit Project",
  deactivate: "Deactivate Project",
  reactivate: "Reactivate Project",
};

function ProjectDialog({ mode, project, onClose, onSaved }) {
  const dialogRef = useRef(null);
  const [fields, setFields] = useState(project ?? EMPTY_PROJECT);
  const [loading, setLoading] = useState(mode === "edit");
  const [loadFailed, setLoadFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const isForm = mode === "add" || mode === "edit";
  const projectId = project?.property_project_id;

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  useEffect(() => {
    if (mode !== "edit") return undefined;
    const controller = new AbortController();

    propertyProjectApi.getById(projectId, controller.signal).then((response) => {
      if (controller.signal.aborted) return;
      const details = response?.data?.property_project ?? response?.data?.item ?? response?.data;
      if (!details?.project_name) throw new Error("The project details are unavailable.");
      setFields((current) => ({ ...current, ...details }));
    }).catch((loadError) => {
      if (controller.signal.aborted) return;
      setError(loadError.message || "Unable to load the project.");
      setLoadFailed(true);
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [mode, projectId]);

  const submit = async (event) => {
    event.preventDefault();
    if (loading || loadFailed || saving) return;
    const projectCode = fields.project_code?.trim();
    const projectName = fields.project_name?.trim();
    const locality = fields.locality?.trim();
    if (isForm && (!projectName || !locality || (mode === "add" && !projectCode))) {
      setError("Enter a project code, project name, and locality.");
      return;
    }
    setError("");
    setSaving(true);
    try {
      switch (mode) {
        case "add":
          await propertyProjectApi.create({ project_code: projectCode, project_name: projectName, locality });
          onSaved("Project added.");
          break;
        case "edit":
          await propertyProjectApi.update(projectId, { project_name: projectName, locality });
          onSaved("Project updated.");
          break;
        case "deactivate":
          await propertyProjectApi.deactivate(projectId);
          onSaved("Project deactivated.");
          break;
        case "reactivate":
          await propertyProjectApi.update(projectId, { is_active: true });
          onSaved("Project reactivated.");
          break;
      }
    } catch (saveError) {
      setError(saveError.message || "Unable to save the project.");
      setSaving(false);
    }
  };

  return <dialog ref={dialogRef} className="property-project-dialog" aria-labelledby="project-dialog-title"
    onCancel={(event) => { event.preventDefault(); if (!saving) onClose(); }}>
    <form onSubmit={submit}>
      <h2 id="project-dialog-title">{ACTION_LABELS[mode]}</h2>
      {loading && <p role="status">Loading project details…</p>}
      {isForm && !loading && !loadFailed && PROJECT_FIELDS.map(([name, label]) => (
        <label key={name} className="property-project-field">
          {label}
          <input value={fields[name] ?? ""} required disabled={saving}
            readOnly={mode === "edit" && name === "project_code"}
            onChange={(event) => setFields((current) => ({ ...current, [name]: event.target.value }))} />
        </label>
      ))}
      {mode === "deactivate" && <p><strong>{project.project_name}</strong> will be removed from new-upload choices. Historical batches and leads keep their project.</p>}
      {mode === "reactivate" && <p><strong>{project.project_name}</strong> will be available for new uploads.</p>}
      {error && <p className="property-project-error" role="alert">{error}</p>}
      <footer>
        <button type="button" disabled={saving} onClick={onClose}>Cancel</button>
        {!loadFailed && <button type="submit" className="property-project-primary" disabled={loading || saving}>
          {saving ? "Saving…" : mode === "edit" ? "Save Changes" : ACTION_LABELS[mode]}
        </button>}
      </footer>
    </form>
  </dialog>;
}

export default function PropertyProjectsPage({ openAddProject = false }) {
  const toast = useToast();
  const [projects, setProjects] = useState([]);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const [dialog, setDialog] = useState(openAddProject ? { mode: "add" } : null);
  const totalPages = pagination.total_pages ?? Math.ceil((pagination.total_count ?? projects.length) / PAGE_SIZE);
  const hasNext = pagination.has_next ?? page < totalPages;

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const response = await propertyProjectApi.list({
          page, limit: PAGE_SIZE, search: search.trim() || undefined, include_inactive: true,
        }, controller.signal);
        if (controller.signal.aborted) return;
        setProjects(response?.data?.items ?? []);
        setPagination(response?.data?.pagination ?? {});
      } catch (loadError) {
        if (!controller.signal.aborted) setError(loadError.message || "Unable to load property projects.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, search ? 300 : 0);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [page, search, revision]);

  const loadPage = (nextPage) => {
    setLoading(true);
    setError("");
    setPage(nextPage);
  };

  const reload = () => {
    setLoading(true);
    setError("");
    setRevision((current) => current + 1);
  };

  const onSaved = (message) => {
    const added = dialog.mode === "add";
    setDialog(null);
    toast.success(message);
    if (added) {
      setSearch("");
      setPage(1);
    }
    reload();
  };

  return <div className="property-projects-page">
    <header className="property-projects-header">
      <h1>Property Projects</h1>
      <button className="property-project-primary" type="button" onClick={() => setDialog({ mode: "add" })}>Add Project</button>
    </header>

    <section className="property-projects-card" aria-label="Property project list">
      <div className="property-projects-toolbar">
        <input type="search" aria-label="Search property projects" placeholder="Search code, name, or locality"
          value={search} onChange={(event) => { setSearch(event.target.value); loadPage(1); }} />
      </div>
      <div className="property-projects-table-wrap">
        <table>
          <thead><tr><th scope="col">Project Code</th><th scope="col">Project Name</th><th scope="col">Locality</th><th scope="col">Status</th><th scope="col">Actions</th></tr></thead>
          <tbody>
            {loading && <tr><td colSpan={5}><span role="status">Loading property projects…</span></td></tr>}
            {!loading && error && <tr><td colSpan={5} className="property-project-error">
              <span role="alert">{error}</span> <button type="button" onClick={reload}>Retry</button>
            </td></tr>}
            {!loading && !error && !projects.length && <tr><td colSpan={5}>{search.trim() ? "No matching projects." : "No property projects yet."}</td></tr>}
            {!loading && !error && projects.map((project) => <tr key={project.property_project_id}>
              <td>{project.project_code}</td>
              <td>{project.project_name}</td>
              <td>{project.locality}</td>
              <td><span className="property-project-status" data-active={Boolean(project.is_active)}>
                {project.is_active ? "Active" : "Inactive"}
              </span></td>
              <td><div className="property-project-actions">
                <button type="button" onClick={() => setDialog({ mode: "edit", project })}>Edit</button>
                <button type="button" onClick={() => setDialog({ mode: project.is_active ? "deactivate" : "reactivate", project })}>
                  {project.is_active ? "Deactivate" : "Reactivate"}
                </button>
              </div></td>
            </tr>)}
          </tbody>
        </table>
      </div>
      <nav className="property-project-pagination" aria-label="Property project pages">
        <span>Page {page}{totalPages > 0 ? ` of ${totalPages}` : ""}</span>
        <button type="button" disabled={loading || page === 1} onClick={() => loadPage(page - 1)}>Previous</button>
        <button type="button" disabled={loading || Boolean(error) || !hasNext} onClick={() => loadPage(page + 1)}>Next</button>
      </nav>
    </section>
    {dialog && <ProjectDialog {...dialog} onClose={() => setDialog(null)} onSaved={onSaved} />}
  </div>;
}
