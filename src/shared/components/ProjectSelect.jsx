export default function ProjectSelect({ label, value, onChange, projects, error }) {
  const placeholder = error ? "Unable to load projects"
    : projects === null ? "Loading projects…"
    : projects.length === 0 ? "No projects to filter"
    : "All projects";

  return <select aria-label={label} value={value} disabled={!projects?.length} onChange={(event) => onChange(event.target.value)}>
    <option value="">{placeholder}</option>
    {projects?.map((project) => <option key={project.property_project_id} value={project.property_project_id}>
      {project.project_name}{project.locality ? ` — ${project.locality}` : ""}
    </option>)}
  </select>;
}
