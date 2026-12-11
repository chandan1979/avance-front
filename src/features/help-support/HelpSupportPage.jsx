import { useRef, useState } from "react";
import "./HelpSupportPage.css";
import { supportApi } from "../../shared/services/api";
import { currentUserEmail } from "../../shared/utils/session";
import { useToastState } from "../../shared/components/Toast/toastHooks";

const SUPPORT_EMAIL = "support@overtideasandsolutions.in";
const MAX_FILE_SIZE = 10 * 1024 * 1024;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const fileSize = (bytes) => (bytes >= 1048576 ? `${(bytes / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);
const fileKey = (file) => `${file.name}-${file.size}-${file.lastModified}`;

export default function ContactSupport() {
  const [email, setEmail] = useState(currentUserEmail);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [files, setFiles] = useState([]);
  const [errors, setErrors] = useState({});
  const [sending, setSending] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [, setError] = useToastState("error");
  const [, setSuccess] = useToastState("success");
  const inputRef = useRef(null);

  const addFiles = (list) => {
    const incoming = Array.from(list || []);
    if (!incoming.length) return;
    const tooLarge = incoming.filter((file) => file.size > MAX_FILE_SIZE);
    if (tooLarge.length) setError(`${tooLarge.map((file) => file.name).join(", ")} exceeds the 10 MB limit.`);
    setFiles((current) => {
      const known = new Set(current.map(fileKey));
      const fresh = incoming.filter((file) => file.size <= MAX_FILE_SIZE && !known.has(fileKey(file)));
      return [...current, ...fresh];
    });
  };
  const removeFile = (key) => setFiles((current) => current.filter((file) => fileKey(file) !== key));

  const submit = async (event) => {
    event.preventDefault();
    const next = {};
    if (!email.trim()) next.email = "Mail ID is required.";
    else if (!EMAIL_PATTERN.test(email.trim())) next.email = "Enter a valid email address.";
    if (!title.trim()) next.title = "Title is required.";
    if (!description.trim()) next.description = "Description is required.";
    setErrors(next);
    if (Object.keys(next).length) return;
    setSending(true);
    try {
      const data = await supportApi.sendSupportRequest({ title: title.trim(), description: description.trim(), fromEmail: email.trim(), toEmail: SUPPORT_EMAIL, attachments: files });
      setSuccess(data?.message || "Your support request has been sent.");
      setTitle(""); setDescription(""); setFiles([]);
    } catch (error) {
      setError(error.message);
    } finally {
      setSending(false);
    }
  };

  return <div className="support-form-page">
    <header className="support-form-heading">
      <h1>Contact support</h1>
      <p>Need a hand? Reach the support team and we'll get back to you.</p>
    </header>
    <form className="support-card" onSubmit={submit} noValidate>
      <div className="support-card-head">
        <span className="support-card-icon"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="m3.5 7 8.5 6 8.5-6"/></svg></span>
        <div><h2>Mail Support</h2><p>Send a message to our team along with any relevant files.</p></div>
      </div>
      <div className="support-card-body">
        <div className="support-field"><label htmlFor="support-email">Mail ID <i>*</i></label><input id="support-email" type="email" value={email} onChange={(event) => { setEmail(event.target.value); setErrors((c) => ({ ...c, email: "" })); }} className={errors.email ? "invalid" : ""} autoComplete="email" />{errors.email && <span className="support-error">{errors.email}</span>}</div>
        <div className="support-field"><label htmlFor="support-title">Title <i>*</i></label><input id="support-title" type="text" value={title} maxLength={150} onChange={(event) => { setTitle(event.target.value); setErrors((c) => ({ ...c, title: "" })); }} placeholder="Briefly describe the issue" className={errors.title ? "invalid" : ""} />{errors.title && <span className="support-error">{errors.title}</span>}</div>
        <div className="support-field"><label htmlFor="support-description">Description <i>*</i></label><textarea id="support-description" rows={5} value={description} onChange={(event) => { setDescription(event.target.value); setErrors((c) => ({ ...c, description: "" })); }} placeholder="Give us the full details, steps to reproduce, etc." className={errors.description ? "invalid" : ""} />{errors.description && <span className="support-error">{errors.description}</span>}</div>
        <div className="support-field"><label>Attachments</label>
          <div className={`support-dropzone${dragging ? " dragging" : ""}`} role="button" tabIndex={0} onClick={() => inputRef.current?.click()} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); inputRef.current?.click(); } }} onDragOver={(event) => { event.preventDefault(); setDragging(true); }} onDragLeave={() => setDragging(false)} onDrop={(event) => { event.preventDefault(); setDragging(false); addFiles(event.dataTransfer.files); }}>
            <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M16 16l-4-4-4 4M12 12v9"/><path d="M20.4 18.1A5 5 0 0 0 18 9h-1.3A8 8 0 1 0 4 16.3"/></svg>
            <span>Drop files here, or <u>click to browse</u></span>
            <small>You can add multiple files, up to 10 MB each.</small>
            <input ref={inputRef} type="file" multiple hidden onChange={(event) => { addFiles(event.target.files); event.target.value = ""; }} />
          </div>
          {files.length > 0 && <ul className="support-files">{files.map((file) => <li key={fileKey(file)}><span className="support-file-name" title={file.name}>{file.name}</span><small>{fileSize(file.size)}</small><button type="button" aria-label={`Remove ${file.name}`} onClick={() => removeFile(fileKey(file))} disabled={sending}>×</button></li>)}</ul>}
        </div>
        <div className="support-actions"><button type="submit" className="support-send" disabled={sending}>{sending ? "Sending..." : "Send"}</button></div>
      </div>
    </form>
  </div>;
}
