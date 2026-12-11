import { useState } from 'react'
import './LogoutDialog.css'

// Shared "Are you sure you want to logout?" confirmation. Yes -> calls onConfirm (logout API), No -> closes.
export default function LogoutDialog({ open, onClose, onConfirm }) {
  const [busy, setBusy] = useState(false)
  if (!open) return null

  const handleYes = async () => {
    setBusy(true)
    try { await onConfirm?.() } finally { setBusy(false); onClose?.() }
  }

  return (
    <div className="logout-backdrop" role="presentation" onClick={() => !busy && onClose?.()}>
      <section className="logout-dialog" role="alertdialog" aria-modal="true" aria-labelledby="logout-title" aria-describedby="logout-desc" onClick={(event) => event.stopPropagation()}>
        <h2 id="logout-title">Logout</h2>
        <p id="logout-desc">Are you sure you want to logout?</p>
        <footer>
          <button type="button" className="logout-no" onClick={onClose} disabled={busy} autoFocus>No</button>
          <button type="button" className="logout-yes" onClick={handleYes} disabled={busy}>{busy ? 'Logging out...' : 'Yes'}</button>
        </footer>
      </section>
    </div>
  )
}
