import { useEffect, useState } from "react";
import { userApi } from "../../shared/services/api";
import { useToast, useToastState } from "../../shared/components/Toast/toastHooks";
import { currentUserId, getUser, saveUser, userInitial } from "../../shared/utils/session";
import "./ProfilePage.css";

const formatDate = (value) => (value ? new Date(value).toLocaleString() : "—");

const validate = (values) => {
  const name = values.user_name.trim();
  const email = values.email.trim();
  const phone = values.phone.trim();
  if (!name || !email || !phone) return "Complete all required fields.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return "Enter a valid email address.";
  if (!/^\+?[0-9\s()-]{7,15}$/.test(phone)) return "Enter a valid phone number.";
  return "";
};

export default function ProfilePage({ onNavigate }) {
  const [userId] = useState(currentUserId);
  const [profile, setProfile] = useState(getUser);
  const [loading, setLoading] = useState(Boolean(userId));
  const [loadError, setLoadError] = useToastState("error", userId ? "" : "Unable to find the signed-in user. Please sign in again.");
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState({ user_name: "", email: "", phone: "" });
  const [saving, setSaving] = useState(false);
  const [, setFormError] = useToastState("error");
  const toast = useToast();

  useEffect(() => {
    if (!userId) return undefined;
    const controller = new AbortController();
    userApi.getById(userId, controller.signal)
      .then((response) => {
        const user = response?.data ?? response;
        setProfile(user);
        saveUser({ ...getUser(), ...user });
      })
      .catch((error) => {
        if (error.name !== "AbortError") setLoadError(error.message || "Unable to load your profile.");
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [userId, setLoadError]);

  const startEditing = () => {
    setDraft({ user_name: profile?.user_name ?? "", email: profile?.email ?? "", phone: profile?.phone ?? "" });
    setFormError("");
    setEditing(true);
  };
  const updateDraft = (event) => {
    const { name, value } = event.target;
    setFormError("");
    setDraft((current) => ({ ...current, [name]: value }));
  };
  const submit = async (event) => {
    event.preventDefault();
    const error = validate(draft);
    if (error) { setFormError(error); return; }
    setSaving(true);
    setFormError("");
    try {
      const response = await userApi.updateUser({
        user_id: Number(profile?.user_id ?? currentUserId()),
        user_name: draft.user_name.trim(),
        email: draft.email.trim().toLowerCase(),
        phone: draft.phone.trim(),
      });
      const updated = response?.data ?? response;
      const next = { ...profile, ...updated };
      setProfile(next);
      saveUser({ ...getUser(), ...next });
      setEditing(false);
      toast.success("Profile updated successfully.");
    } catch (saveError) {
      setFormError(saveError.message || "Unable to update your profile.");
    } finally {
      setSaving(false);
    }
  };

  const fields = [
    ["Name", profile?.user_name, "user_name", "text"],
    ["Email", profile?.email, "email", "email"],
    ["Phone", profile?.phone, "phone", "tel"],
  ];

  return <div className="profile-page">
    <header className="profile-heading">
      <div><h1>Profile</h1><p>View and update your account details.</p></div>
      <button type="button" className="profile-back" onClick={() => onNavigate("dashboard")}>← Back to dashboard</button>
    </header>
    <section className="profile-card">
      {loading && !profile ? <p className="profile-message">Loading profile...</p> : null}
      {loadError && !profile ? <p className="profile-message">Profile details are unavailable right now.</p> : null}
      {profile && <>
        <div className="profile-summary">
          <span className="profile-avatar">{userInitial(profile)}</span>
          <div><strong>{profile.user_name}</strong><small>{profile.role_name}</small></div>
          {profile.is_active !== undefined && <b className={`profile-status ${profile.is_active ? "active" : "inactive"}`}>{profile.is_active ? "Active" : "Inactive"}</b>}
          {!editing && <button type="button" className="profile-edit" onClick={startEditing}>✎ Edit</button>}
        </div>
        {editing
          ? <form onSubmit={submit}>
            <div className="profile-grid">
              {fields.map(([label, , name, type]) => <label className="profile-field editable" key={name}><small>{label}</small><input type={type} name={name} value={draft[name]} onChange={updateDraft} maxLength={name === "email" ? 254 : 100}/></label>)}
              <div className="profile-field"><small>Role</small><strong>{profile.role_name || "—"}</strong></div>
            </div>
            <div className="profile-actions">
              <button type="button" className="profile-cancel" disabled={saving} onClick={() => { setEditing(false); setFormError(""); }}>Cancel</button>
              <button type="submit" className="profile-submit" disabled={saving}>{saving ? "Submitting..." : "Submit"}</button>
            </div>
          </form>
          : <div className="profile-grid">
            {fields.map(([label, value]) => <div className="profile-field" key={label}><small>{label}</small><strong>{value || "—"}</strong></div>)}
            <div className="profile-field"><small>Role</small><strong>{profile.role_name || "—"}</strong></div>
            <div className="profile-field"><small>Created at</small><strong>{formatDate(profile.created_at)}</strong></div>
            <div className="profile-field"><small>Last updated</small><strong>{formatDate(profile.updated_at)}</strong></div>
          </div>}
      </>}
    </section>
  </div>;
}
