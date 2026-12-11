import { useState } from "react";
import { useToast } from "../../shared/components/Toast/toastHooks";
import Icon from "../../shared/components/Icon";

function CallingRulesPage() {
  const toast = useToast();
  const [rules, setRules] = useState({
    start: "09:00",
    end: "18:00",
    attempts: "3",
    ring: "30",
    retry: "60",
    weekdays: true,
    weekends: false,
    record: true,
    voicemail: true,
  });
  const update = (event) => {
    const { name, value, type, checked } = event.target;
    setRules((current) => ({
      ...current,
      [name]: type === "checkbox" ? checked : value,
    }));
  };
  return (
    <div className="rules-page">
      <header className="leads-heading">
        <div>
          <h1>Calling Rules</h1>
          <p>Control when and how your AI agent contacts customers.</p>
        </div>
        <button type="button" onClick={() => toast.success("Calling rules saved successfully.")}>
          Save Rules
        </button>
      </header>
      <section className="settings-card">
        <div className="section-title">
          <span>
            <Icon name="phone" size={17} />
          </span>
          <div>
            <h2>Calling schedule</h2>
            <p>Define the permitted calling hours.</p>
          </div>
        </div>
        <div className="settings-grid">
          <label>
            Start Time
            <input
              type="time"
              name="start"
              value={rules.start}
              onChange={update}
            />
          </label>
          <label>
            End Time
            <input type="time" name="end" value={rules.end} onChange={update} />
          </label>
        </div>
        <div className="toggle-list rule-toggles">
          <label>
            <div>
              <strong>Weekdays</strong>
              <small>Allow calls from Monday to Friday.</small>
            </div>
            <input
              type="checkbox"
              name="weekdays"
              checked={rules.weekdays}
              onChange={update}
            />
          </label>
          <label>
            <div>
              <strong>Weekends</strong>
              <small>Allow calls on Saturday and Sunday.</small>
            </div>
            <input
              type="checkbox"
              name="weekends"
              checked={rules.weekends}
              onChange={update}
            />
          </label>
        </div>
      </section>
      <section className="settings-card">
        <div className="section-title">
          <span>
            <Icon name="sliders" size={17} />
          </span>
          <div>
            <h2>Call attempts</h2>
            <p>Set retry and ring limits for unanswered calls.</p>
          </div>
        </div>
        <div className="settings-grid three-fields">
          <label>
            Maximum Attempts
            <input
              type="number"
              min="1"
              max="10"
              name="attempts"
              value={rules.attempts}
              onChange={update}
            />
          </label>
          <label>
            Ring Duration (seconds)
            <input
              type="number"
              min="10"
              max="120"
              name="ring"
              value={rules.ring}
              onChange={update}
            />
          </label>
          <label>
            Retry After (minutes)
            <input
              type="number"
              min="15"
              max="1440"
              name="retry"
              value={rules.retry}
              onChange={update}
            />
          </label>
        </div>
      </section>
      <section className="settings-card">
        <div className="section-title">
          <span>
            <Icon name="settings" size={17} />
          </span>
          <div>
            <h2>Call handling</h2>
            <p>Manage recordings and voicemail detection.</p>
          </div>
        </div>
        <div className="toggle-list">
          <label>
            <div>
              <strong>Record calls</strong>
              <small>Store call recordings for quality review.</small>
            </div>
            <input
              type="checkbox"
              name="record"
              checked={rules.record}
              onChange={update}
            />
          </label>
          <label>
            <div>
              <strong>Detect voicemail</strong>
              <small>End or leave a message when voicemail is detected.</small>
            </div>
            <input
              type="checkbox"
              name="voicemail"
              checked={rules.voicemail}
              onChange={update}
            />
          </label>
        </div>
      </section>
    </div>
  );
}

export default CallingRulesPage;
