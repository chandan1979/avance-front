import { useState } from "react";
import "./SettingsPage.css";
import LogoutDialog from "../../shared/components/LogoutDialog/LogoutDialog";
import { PasswordResetFlow } from "../auth/components/ForgotPasswordView";
import { getUser } from "../../shared/utils/session";
function Row({Icon,icon,title,description,action,onClick}){return <button type="button" className="reference-setting-row" onClick={onClick}>{icon&&<span className="reference-setting-icon"><Icon name={icon} size={17}/></span>}<span className="reference-setting-copy"><strong>{title}</strong><small>{description}</small></span>{action||<span className="setting-chevron">›</span>}</button>}
export default function SettingsPage({Icon,onLogout}){
  const [logoutOpen,setLogoutOpen]=useState(false);
  const [passwordOpen,setPasswordOpen]=useState(false);
  const closePassword=()=>setPasswordOpen(false);
  return <div className="reference-settings-page">
    <header className="reference-settings-heading"><h1>Settings</h1><p>Manage your account preferences.</p></header>
    <section className="reference-settings-card"><h2>Security</h2>
      <Row Icon={Icon} icon="settings" title="Change password" description="Update your sign-in password" onClick={()=>setPasswordOpen(true)}/>
      <Row Icon={Icon} icon="logout" title="Logout" description="End your current Overt Voice session" onClick={()=>setLogoutOpen(true)}/>
    </section>
    {passwordOpen&&<div className="password-backdrop" role="presentation" onClick={closePassword}>
      <section className="auth-card forgot-card password-modal" role="dialog" aria-modal="true" aria-labelledby="forgot-title" onClick={event=>event.stopPropagation()}>
        <button type="button" className="password-modal-close" aria-label="Close" onClick={closePassword}>×</button>
        <PasswordResetFlow mode="change" initialEmail={getUser()?.email||""} onBack={closePassword} onDone={closePassword} backLabel="Cancel" doneLabel="Done"/>
      </section>
    </div>}
    <LogoutDialog open={logoutOpen} onClose={()=>setLogoutOpen(false)} onConfirm={onLogout}/>
  </div>
}
