import { useEffect, useState } from "react";
import { lookupApi, userApi } from "../../shared/services/api";
import "./UsersPage.css";
import { useToastState } from "../../shared/components/Toast/toastHooks";

const emptyForm = { name: "", email: "", phone: "", password: "", role_id: "", active: true };
const CURRENT_ROLE_VALUE = "__current_role__";

const mapRoleOptions = (response) => {
  const options = [];
  const seen = new Set();
  const visit = (value) => {
    if (Array.isArray(value)) return value.forEach(visit);
    if (!value || typeof value !== "object") return;
    const label = String(
      value.role_name ?? value.lookup_name ?? value.lookup_value_name ?? value.display_value
      ?? value.role_label ?? value.lookup_value_label ?? value.lookup_value
      ?? value.value ?? value.name ?? value.label ?? value.description
      ?? value.lookup_code ?? value.code ?? "",
    ).trim();
    const id = value.role_id ?? value.lookup_value_id ?? value.value_id
      ?? value.lookup_detail_id ?? value.lookup_value ?? value.id ?? value.lookup_id;
    if (id != null && label) {
      const option = { value: String(id), label };
      if (!seen.has(option.value)) {
        seen.add(option.value);
        options.push(option);
      }
    }
    Object.values(value).forEach(visit);
  };
  visit(response?.data ?? response);
  return options;
};

const normalizeRoleName = (value) => {
  const normalized = String(value ?? "").trim().toLowerCase().replace(/[^a-z0-9]/g, "");
  if (["admin", "administrator"].includes(normalized)) return "admin";
  if (["superadmin", "superadministrator"].includes(normalized)) return "superadmin";
  return normalized;
};
const isAdminUser = (user) => ["admin", "superadmin"].includes(normalizeRoleName(user.role_name));

export default function UsersPage({ Icon }) {
  const [users, setUsers] = useState([]);
  const [query, setQuery] = useState("");
  const [role, setRole] = useState("all");
  const [active, setActive] = useState("all");
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [, setFormError] = useToastState("error");
  const [roleOptions, setRoleOptions] = useState([]);
  const [rolesLoading, setRolesLoading] = useState(true);
  const [, setRolesError] = useToastState("error");
  const [usersLoading, setUsersLoading] = useState(true);
  const [usersError, setUsersError] = useToastState("error");
  const [savingUser, setSavingUser] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    const loadUsers = async () => {
      setUsersLoading(true); setUsersError("");
      try {
        const response = await userApi.listUsers({ limit: 100, offset: 0 }, controller.signal);
        const payload = response?.data ?? response;
        const rows = Array.isArray(payload) ? payload : payload?.items ?? payload?.users ?? payload?.results ?? payload?.records ?? payload?.data ?? [];
        setUsers((Array.isArray(rows) ? rows : []).map((user, index) => {
          const name = user.user_name ?? user.username ?? user.full_name ?? user.name ?? "—";
          return {
            id: user.user_id ?? user.id ?? index,
            name,
            initials: name === "—" ? "?" : name.split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase(),
            email: user.email ?? user.email_address ?? "—",
            phone: user.phone ?? user.phone_number ?? user.mobile_number ?? "—",
            password: "",
            role_id: user.role_id ?? user.role?.role_id ?? user.role?.id ?? "",
            role_name: user.role_name ?? user.role?.role_name ?? user.role?.name ?? user.role ?? "—",
            active: user.is_active ?? user.active ?? String(user.status ?? "").toLowerCase() === "active",
          };
        }));
      } catch (error) {
        if (error.name !== "AbortError") setUsersError(error.message || "Unable to load users.");
      } finally { if (!controller.signal.aborted) setUsersLoading(false); }
    };
    loadUsers();
    return () => controller.abort();
  }, [setUsersError]);

  useEffect(() => {
    const controller = new AbortController();
    const loadRoles = async () => {
      setRolesLoading(true); setRolesError("");
      try {
        const response = await lookupApi.fetchValues("USER_ROLE", controller.signal);
        setRoleOptions(mapRoleOptions(response));
      } catch (error) {
        if (error.name !== "AbortError") setRolesError(error.message || "Unable to load roles.");
      } finally { if (!controller.signal.aborted) setRolesLoading(false); }
    };
    loadRoles();
    return () => controller.abort();
  }, [setRolesError]);

  const visibleUsers = users.filter((user) => {
    const matchesQuery = !query.trim() || `${user.name} ${user.email} ${user.phone}`.toLowerCase().includes(query.toLowerCase());
    const matchesRole = role === "all" || user.role_name === role;
    const matchesActive = active === "all" || String(user.active) === active;
    return matchesQuery && matchesRole && matchesActive;
  });
  const availableRoleOptions = [...roleOptions];
  users.forEach((user) => {
    const value = String(user.role_id ?? "");
    const label = String(user.role_name ?? "").trim();
    if (value && label && !availableRoleOptions.some((option) => option.value === value)) availableRoleOptions.push({ value, label });
  });
  const roles = [...new Set([...availableRoleOptions.map((item) => item.label), ...users.map((user) => user.role_name)].filter(Boolean))];
  const updateField = (field) => (event) => setForm((current) => ({ ...current, [field]: field === "active" ? event.target.value === "true" : event.target.value }));
  const openAdd = () => {
    setEditingId(null);
    setForm(emptyForm);
    setFormError("");
    setShowPassword(false);
    setShowForm(true);
    if (!roleOptions.length) {
      setRolesLoading(true);
      lookupApi.fetchValues("USER_ROLE")
        .then((response) => setRoleOptions(mapRoleOptions(response)))
        .catch((error) => setRolesError(error.message || "Unable to load roles."))
        .finally(() => setRolesLoading(false));
    }
  };
  const openEdit = (user) => {
    const matchingRole = availableRoleOptions.find((option) => normalizeRoleName(option.label) === normalizeRoleName(user.role_name));
    setEditingId(user.id);
    setForm({
      name: user.name,
      email: user.email,
      phone: user.phone,
      password: "",
      role_id: String(user.role_id || matchingRole?.value || CURRENT_ROLE_VALUE),
      current_role_name: user.role_name,
      active: user.active,
    });
    setFormError(""); setShowPassword(false); setShowForm(true);
  };
  const saveUser = async () => {
    const cleaned = { ...form, name: form.name.trim(), email: form.email.trim().toLowerCase(), phone: form.phone.trim() };
    if (!cleaned.name || !cleaned.email || !cleaned.phone || (!editingId && (!cleaned.role_id || !cleaned.password))) { setFormError("Complete all required fields."); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleaned.email)) { setFormError("Enter a valid email address."); return; }
    if (!/^\+?[0-9\s()-]{7,15}$/.test(cleaned.phone)) { setFormError("Enter a valid phone number."); return; }
    if (cleaned.password && cleaned.password.length < 8) { setFormError("Password must contain at least 8 characters."); return; }
    if (users.some((user) => user.email.toLowerCase() === cleaned.email && user.id !== editingId)) { setFormError("A user with this email already exists."); return; }
    const selectedRole = availableRoleOptions.find((option) => option.value === String(cleaned.role_id));
    setSavingUser(true);
    if (editingId) {
      try {
        const payload = { user_id: Number(editingId), user_name: cleaned.name, email: cleaned.email, phone: cleaned.phone, is_active: cleaned.active };
        if (cleaned.role_id !== CURRENT_ROLE_VALUE) payload.role_id = Number(cleaned.role_id);
        if (cleaned.password) payload.password = cleaned.password;
        const response = await userApi.updateUser(payload);
        const updated = response?.data?.user ?? response?.data ?? response?.user ?? {};
        setUsers((current) => current.map((user) => user.id === editingId ? {
          ...user,
          name: updated.user_name ?? updated.username ?? updated.name ?? cleaned.name,
          email: updated.email ?? updated.email_address ?? cleaned.email,
          phone: updated.phone_number ?? updated.mobile_number ?? updated.phone ?? cleaned.phone,
          role_id: updated.role_id ?? (cleaned.role_id === CURRENT_ROLE_VALUE ? user.role_id : Number(cleaned.role_id)),
          role_name: updated.role_name ?? updated.role?.name ?? selectedRole?.label ?? cleaned.current_role_name ?? user.role_name,
          active: updated.is_active ?? updated.active ?? cleaned.active,
        } : user));
      } catch (error) {
        setFormError(error.message || "Unable to update user.");
        setSavingUser(false);
        return;
      }
    }
    else {
      try {
        const response = await userApi.createUser({
          user_name: cleaned.name,
          email: cleaned.email,
          phone: cleaned.phone,
          password: cleaned.password,
          role_id: Number(cleaned.role_id),
          is_active: cleaned.active,
        });
        const created = response?.data?.user ?? response?.data ?? response?.user ?? {};
        const name = created.user_name ?? created.username ?? created.name ?? cleaned.name;
        setUsers((current) => [...current, {
          id: created.user_id ?? created.id ?? Date.now(),
          name,
          email: created.email ?? created.email_address ?? cleaned.email,
          phone: created.phone ?? created.phone_number ?? created.mobile_number ?? cleaned.phone,
          password: "",
          role_id: created.role_id ?? Number(cleaned.role_id),
          role_name: created.role_name ?? created.role?.name ?? selectedRole?.label ?? "—",
          active: created.is_active ?? created.active ?? cleaned.active,
          initials: name.split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase(),
        }]);
      } catch (error) {
        setFormError(error.message || "Unable to add user.");
        setSavingUser(false);
        return;
      }
    }
    setSavingUser(false);
    setShowForm(false);
  };
  const deleteUser = (user) => {
    if (isAdminUser(user)) return;
    if (window.confirm(`Delete ${user.name}?`)) setUsers((current) => current.filter((item) => item.id !== user.id));
  };

  return <div className="users-reference-page">
    <header className="users-reference-heading"><div><h1>Users</h1><p>Manage workspace users, roles, and account access.</p></div><button type="button" onClick={openAdd}>+ &nbsp; Add user</button></header>
    <section className="users-reference-metrics"><article><span><Icon name="users" size={20}/></span><div><small>Total users</small><strong>{users.length}</strong></div></article><article className="active"><span><Icon name="users" size={20}/></span><div><small>Active users</small><strong>{users.filter((user) => user.active).length}</strong></div></article><article className="admins"><span><Icon name="settings" size={20}/></span><div><small>Administrators</small><strong>{users.filter((user) => normalizeRoleName(user.role_name) === "admin").length}</strong></div></article></section>
    <section className="users-reference-card"><div className="users-reference-toolbar"><div><span><Icon name="users" size={18}/></span><div><h2>Workspace users</h2><p>Account details, roles, and access status</p></div></div><div className="users-reference-filters"><label><Icon name="search" size={15}/><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search users..."/></label><select value={role} onChange={(event) => setRole(event.target.value)}><option value="all">All roles</option>{roles.map((roleName) => <option key={roleName}>{roleName}</option>)}</select><select value={active} onChange={(event) => setActive(event.target.value)}><option value="all">Status</option><option value="true">Active</option><option value="false">Inactive</option></select></div></div>
        <div className="users-reference-table-wrap"><table><thead><tr><th>User Name</th><th>Email</th><th>Phone</th><th>Role Name</th><th>Active</th><th>Actions</th></tr></thead><tbody>{!usersLoading && !usersError && visibleUsers.map((user) => <tr key={user.id}><td><div className="users-reference-identity"><span>{user.initials}</span><strong>{user.name}</strong></div></td><td>{user.email}</td><td>{user.phone}</td><td><span className="users-role">{user.role_name}</span></td><td><span className={`users-active ${user.active ? "yes" : "no"}`}>● {user.active ? "Active" : "Inactive"}</span></td><td><div className="user-row-actions"><button type="button" className="user-edit-button" onClick={() => openEdit(user)}>Edit</button>{!isAdminUser(user) && <button type="button" className="user-delete-button" onClick={() => deleteUser(user)}>Delete</button>}</div></td></tr>)}{usersLoading && <tr><td colSpan="6" className="users-reference-empty">Loading users...</td></tr>}{!usersLoading && !visibleUsers.length && <tr><td colSpan="6" className="users-reference-empty">No users available.</td></tr>}</tbody></table></div><footer><span>Showing {usersLoading ? 0 : visibleUsers.length} users</span></footer></section>
    {showForm && <div className="user-form-backdrop"><section className="user-form-dialog"><header><div><h2>{editingId ? "Edit user" : "Add user"}</h2><p>{editingId ? "Update workspace user details." : "Create a new workspace user."}</p></div><button type="button" onClick={() => setShowForm(false)}>×</button></header><div className="user-form-grid"><label>User Name<input value={form.name} onChange={updateField("name")} placeholder="Enter user name"/></label><label>Email<input type="email" value={form.email} onChange={updateField("email")} placeholder="user@company.com"/></label><label>Phone<input value={form.phone} onChange={updateField("phone")} placeholder="Enter phone number"/></label><label>Password<div className="user-password-field"><input type={showPassword ? "text" : "password"} value={form.password} onChange={updateField("password")} placeholder={editingId ? "Leave blank to keep current password" : "At least 8 characters"}/><button type="button" aria-label={showPassword ? "Hide password" : "Show password"} title={showPassword ? "Hide password" : "Show password"} onClick={() => setShowPassword((visible) => !visible)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6Z"/><circle cx="12" cy="12" r="2.5"/>{showPassword && <path d="M4 4l16 16"/>}</svg></button></div></label><label>Role Name<select value={form.role_id} onChange={updateField("role_id")} disabled={rolesLoading && !editingId && !availableRoleOptions.length}>{editingId && form.role_id === CURRENT_ROLE_VALUE && <option value={CURRENT_ROLE_VALUE}>{form.current_role_name || "Current role"}</option>}<option value="">{rolesLoading && !availableRoleOptions.length ? "Loading roles..." : "Select role name"}</option>{availableRoleOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select></label><label>Active<select value={String(form.active)} onChange={updateField("active")}><option value="true">Active</option><option value="false">Inactive</option></select></label></div><footer><button type="button" onClick={() => setShowForm(false)} disabled={savingUser}>Cancel</button><button type="button" onClick={saveUser} disabled={savingUser || (!editingId && !availableRoleOptions.length)}>{savingUser ? (editingId ? "Saving..." : "Adding...") : editingId ? "Save changes" : "Add user"}</button></footer></section></div>}
  </div>;
}
