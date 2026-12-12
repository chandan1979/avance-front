import { useEffect, useState } from "react";
import { propertyProjectApi } from "../services/api";

const PAGE_SIZE = 50;

export default function useActivePropertyProjects() {
  const [projects, setProjects] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    const load = async () => {
      const projectsById = new Map();
      let page = 1;
      let hasNext;
      do {
        const response = await propertyProjectApi.list({ page, limit: PAGE_SIZE }, controller.signal);
        const data = response?.data?.data ?? response?.data ?? response;
        const items = Array.isArray(data) ? data : data?.items ?? data?.projects ?? data?.results ?? [];
        for (const project of items) {
          if (project.property_project_id != null && project.is_active === true) {
            projectsById.set(String(project.property_project_id), project);
          }
        }
        const pagination = data?.pagination ?? {};
        const pageSize = pagination.limit ?? pagination.page_size ?? PAGE_SIZE;
        const totalPages = pagination.total_pages ?? Math.ceil((pagination.total_count ?? 0) / pageSize);
        hasNext = pagination.has_next ?? page < totalPages;
        page += 1;
      } while (hasNext && !controller.signal.aborted);
      if (!controller.signal.aborted) setProjects([...projectsById.values()]);
    };
    load().catch((loadError) => {
      if (!controller.signal.aborted) setError(loadError.message || "Unable to load property projects.");
    });
    return () => controller.abort();
  }, []);

  return { projects, error };
}
