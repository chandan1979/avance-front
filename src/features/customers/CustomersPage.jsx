import { useCallback, useEffect, useState } from "react";
import { customersApi } from "../../shared/services/api";
import "./CustomersPage.css";
import { useToastState } from "../../shared/components/Toast/toastHooks";

const extractInitials = (name) => {
  if (!name) return "?";
  return String(name)
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase())
    .slice(0, 2)
    .join("") || "?";
};

const formatDateOnly = (value) => {
  if (!value) return "—";
  try {
    const d = new Date(String(value));
    if (Number.isNaN(d.getTime())) return String(value);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const dd = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${dd}`;
  } catch {
    return String(value);
  }
};

const mapCustomer = (item) => {
  if (!item || typeof item !== "object") return null;
  const name =
    item.name ??
    item.customer_name ??
    item.full_name ??
    item.customer?.name ??
    item.customer?.customer_name ??
    item.customer?.full_name ??
    "—";
  const phone =
    item.primary_phone ??
    item.phone ??
    item.mobile ??
    item.contact_number ??
    item.customer?.primary_phone ??
    item.customer?.phone ??
    "—";
  const email =
    item.email ??
    item.customer?.email ??
    "—";
  const dob =
    formatDateOnly(item.date_of_birth ?? item.customer?.date_of_birth);
  const gender =
    item.gender_name ??
    item.gender ??
    item.customer?.gender_name ??
    item.customer?.gender ??
    "—";
  const contact =
    formatDateOnly(item.last_contact ??
    item.last_contacted_at ??
    item.contact_date ??
    item.updated_at ??
    item.created_at ??
    item.customer?.last_contact ??
    item.customer?.last_contacted_at);
  return {
    customerId: item.customer_id ??
    item.customer?.customer_id ??
    item.id ??
    "—",
    name,
    initials: item.initials ?? extractInitials(name),
    phone,
    email,
    dob,
    gender,
    contact,
  };
};

const getCustomerRows = (response) => {
  const payload = response?.data ?? response;
  if (Array.isArray(payload)) return payload;
  return payload?.items?.customers ?? payload?.customers ?? payload?.items ?? payload?.results ?? payload?.data ?? [];
};

const getCounts = (response) => {
  const payload = response?.data ?? response;
  return payload?.items?.counts ?? payload?.counts ?? {};
};

export default function CustomersPage({ Icon }) {
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const pageSize = 20;
  const [customers, setCustomers] = useState([]);
  const [totalCustomerCount, setTotalCustomerCount] = useState(0);
  const [counts, setCounts] = useState({ total_customers_count: 0, customers_added_this_month: 0, followup_count: 0 });
  const [initialLoading, setInitialLoading] = useState(true);
  const [, setError] = useToastState("error");
  const [tab, setTab] = useState("all");

  const loadCustomers = useCallback(async (search, limit, page, controller) => {
    const addedThisMonth = tab === "added";
    const followUps = tab === "follow-ups";
    const response = await customersApi.listAllCustomers({ search, limit, page, customers_added_this_month: addedThisMonth, followup_count: followUps }, controller.signal);
    if (controller.signal.aborted) return;
    const rows = getCustomerRows(response);
    setCustomers(Array.isArray(rows) ? rows.map(mapCustomer).filter(Boolean) : []);
    const payload = response?.data ?? response;
    setTotalCustomerCount(Number(payload?.pagination?.total_count ?? payload?.total_count ?? payload?.count ?? (Array.isArray(rows) ? rows.length : 0)));
    setCounts(getCounts(response));
  }, [tab]);

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setError("");
      try {
        await loadCustomers(query.trim(), pageSize, page, controller);
      } catch (err) {
        if (err.name !== "AbortError") {
          setError(err.message || "Unable to load customers.");
          setCustomers([]);
          setTotalCustomerCount(0);
          setCounts({ total_customers_count: 0, customers_added_this_month: 0, followup_count: 0 });
        }
      } finally {
        if (!controller.signal.aborted) setInitialLoading(false);
      }
    }, query ? 350 : 0);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query, page, loadCustomers, setError]);

  const totalPages = Math.ceil(totalCustomerCount / pageSize);
  const safePage = Math.min(page, Math.max(totalPages, 1));
  const pageRows = customers;
  const start = customers.length ? (safePage - 1) * pageSize + 1 : 0;
  const end = Math.min(safePage * pageSize, totalCustomerCount);
  const changeFilters = (callback) => (event) => {
    callback(event.target.value);
    setPage(1);
  };

  const customerCounts = {
    total: counts.total_customers_count || totalCustomerCount || customers.length,
    addedThisMonth: counts.customers_added_this_month || 0,
    followups: counts.followup_count || 0,
  };

  const tabs = [
    ["all", "All customers", customerCounts.total],
    ["added", "Added this month", customerCounts.addedThisMonth],
    ["follow-ups", "Follow-ups", customerCounts.followups],
  ];

  return (
    <div className="customers-page">
      <header className="customers-heading">
        <h1>Customers</h1>
        <p>Manage converted leads and ongoing relationships.</p>
      </header>
      {initialLoading && !query && <div className="customers-loading">Loading customers...</div>}
            <section className="customer-metrics">
        <article>
          <span className="customer-metric-icon"><Icon name="users" size={21} /></span>
          <div>
            <small>Total customers</small>
            <strong>{customerCounts.total}</strong>
          </div>
        </article>
        <article className="added">
          <span className="customer-metric-icon"><Icon name="users" size={21} /></span>
          <div>
            <small>Added this month</small>
            <strong>{customerCounts.addedThisMonth}</strong>
          </div>
        </article>
        <article className="due">
          <span className="customer-metric-icon"><Icon name="phone" size={21} /></span>
          <div>
            <small>Follow-ups Count</small>
            <strong>{customerCounts.followups}</strong>
          </div>
        </article>
      </section>
      <section className="customers-card">
        <div className="customer-tabs">
          {tabs.map(([value, label, count]) => (
            <button
              key={value}
              type="button"
              className={tab === value ? "active" : ""}
              onClick={() => { setTab(value); setPage(1); }}
            >
              {label} <span>({count})</span>
            </button>
          ))}
        </div>
        <div className="customers-toolbar">
          <h2>{tabs.find(([v]) => v === tab)?.[1] ?? "All customers"}</h2>
          <div>
            <label>
              <Icon name="search" size={15} />
              <input value={query} onChange={changeFilters(setQuery)} placeholder="Search name or phone" />
            </label>
          </div>
        </div>
        <div className="customers-table-wrap">
          <table className="customers-table">
            <thead>
              <tr>
                <th>Customer ID</th>
                <th>Customer Name</th>
                <th>Phone Number</th>
                <th>Email</th>
                <th>DOB</th>
                <th>Gender</th>
                <th>Last contact</th>
              </tr>
            </thead>
            <tbody>
              {!initialLoading && pageRows.length === 0 && (
                <tr>
                  <td colSpan="7" className="empty-customers">{query.trim() ? "No matching customers found." : "No customers found."}</td>
                </tr>
              )}
              {pageRows.map((customer) => (
                <tr key={customer.customerId}>
                  <td>{customer.customerId}</td>
                  <td>
                    <div className="customer-identity">
                      <span>{customer.initials}</span>
                      <strong>{customer.name}</strong>
                    </div>
                  </td>
                  <td>{customer.phone}</td>
                  <td>{customer.email}</td>
                  <td>{customer.dob}</td>
                  <td>{customer.gender}</td>
                  <td>{customer.contact}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <footer className="customers-footer">
          <span>Showing {start} – {end} of {totalCustomerCount} customers</span>
          {totalPages > 1 && (
            <div className="pagination">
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
          )}
        </footer>
      </section>
    </div>
  );
}
