import { useEffect, useId, useState } from "react";

const projectLabel = (project) => project.locality
  ? `${project.project_name} — ${project.locality}`
  : project.project_name;

export default function UploadProjectSelect({ projects, value, onChange, disabled }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(-1);
  const choices = projects.filter((project) => [project.project_name, project.locality, project.project_code]
    .some((field) => String(field ?? "").toLowerCase().includes(query.trim().toLowerCase())));
  const selected = projects.find((project) => String(project.property_project_id) === value);
  const activeOptionId = open && choices[activeIndex] ? `${id}-option-${activeIndex}` : undefined;
  useEffect(() => {
    if (activeOptionId) document.getElementById(activeOptionId)?.scrollIntoView({ block: "nearest" });
  }, [activeOptionId]);

  const close = () => {
    setQuery("");
    setOpen(false);
  };
  const choose = (project) => {
    onChange(String(project.property_project_id));
    close();
  };

  const handleKey = (event) => {
    switch (event.key) {
      case "ArrowDown":
      case "ArrowUp": {
        event.preventDefault();
        const next = event.key === "ArrowDown" ? activeIndex + 1 : activeIndex < 0 ? choices.length - 1 : activeIndex - 1;
        setOpen(true);
        setActiveIndex(choices.length ? Math.max(0, Math.min(choices.length - 1, next)) : -1);
        break;
      }
      case "Enter":
        if (open && choices[activeIndex]) {
          event.preventDefault();
          choose(choices[activeIndex]);
        }
        break;
      case "Escape":
        close();
        break;
    }
  };

  return <div className="batch-project-field">
    <label htmlFor={id}>Property Project (required)</label>
    <input id={id} role="combobox" type="text" autoComplete="off" aria-required="true" aria-autocomplete="list"
      aria-expanded={open} aria-controls={open ? `${id}-options` : undefined}
      aria-activedescendant={activeOptionId}
      placeholder="Search by project name, code, or locality" disabled={disabled}
      value={open ? query : selected ? projectLabel(selected) : query}
      onFocus={() => { setQuery(""); setActiveIndex(-1); setOpen(true); }}
      onClick={() => { if (!open) { setQuery(""); setActiveIndex(-1); setOpen(true); } }}
      onBlur={close}
      onChange={(event) => {
        onChange("");
        setQuery(event.target.value);
        setActiveIndex(0);
        setOpen(true);
      }}
      onKeyDown={handleKey} />
    {open && <>
      <ul id={`${id}-options`} role="listbox" aria-label="Property projects">
        {choices.map((project, index) => (
          <li key={project.property_project_id} id={`${id}-option-${index}`} role="option"
            aria-selected={String(project.property_project_id) === value} data-highlighted={index === activeIndex}
            onMouseDown={(event) => event.preventDefault()} onClick={() => choose(project)}>
            {projectLabel(project)}
          </li>
        ))}
      </ul>
      {!choices.length && <p role="status">No matching projects.</p>}
    </>}
  </div>;
}
