import { useState } from "react";
import { useToast } from "../../shared/components/Toast/toastHooks";
import Icon from "../../shared/components/Icon";

function ConfigureAgentPage() {
  const toast = useToast();
  const [form, setForm] = useState({
    name: "Aira",
    voice: "female-indian",
    tone: "professional",
    greeting:
      "Hello, I am calling from Call.ai regarding our financial services.",
    instructions: "Be polite, concise, and ask one question at a time.",
  });
  const update = (event) => {
    setForm((current) => ({
      ...current,
      [event.target.name]: event.target.value,
    }));
  };
  return (
    <div className="config-page">
      <header className="leads-heading">
        <div>
          <h1>Configure AI Agent</h1>
          <p>Customize your AI calling assistant’s voice and behavior.</p>
        </div>
        <button type="button" onClick={() => toast.success("AI agent configuration saved.")}>
          Save Configuration
        </button>
      </header>
      <div className="config-grid">
        <section className="settings-card">
          <div className="section-title">
            <span>
              <Icon name="bot" size={18} />
            </span>
            <div>
              <h2>Agent identity</h2>
              <p>Set how your AI agent introduces itself.</p>
            </div>
          </div>
          <div className="agent-form">
            <label>
              Agent Name
              <input
                name="name"
                value={form.name}
                onChange={update}
                maxLength="30"
              />
            </label>
            <label>
              Greeting Message
              <textarea
                name="greeting"
                value={form.greeting}
                onChange={update}
                maxLength="250"
              />
            </label>
          </div>
        </section>
        <section className="settings-card">
          <div className="section-title">
            <span>
              <Icon name="language" size={18} />
            </span>
            <div>
              <h2>Voice & tone</h2>
              <p>Choose the voice personality for calls.</p>
            </div>
          </div>
          <div className="agent-form two-column">
            <label>
              Voice
              <select name="voice" value={form.voice} onChange={update}>
                <option value="female-indian">Female · Indian English</option>
                <option value="male-indian">Male · Indian English</option>
                <option value="female-us">Female · US English</option>
              </select>
            </label>
            <label>
              Conversation Tone
              <select name="tone" value={form.tone} onChange={update}>
                <option value="professional">Professional</option>
                <option value="friendly">Friendly</option>
                <option value="formal">Formal</option>
              </select>
            </label>
          </div>
          <button className="voice-preview">▶ Preview Voice</button>
        </section>
      </div>
      <section className="settings-card">
        <div className="section-title">
          <span>
            <Icon name="sliders" size={18} />
          </span>
          <div>
            <h2>Agent instructions</h2>
            <p>Guide the agent’s conversation and responses.</p>
          </div>
        </div>
        <div className="agent-form">
          <label>
            Calling Instructions
            <textarea
              className="large-textarea"
              name="instructions"
              value={form.instructions}
              onChange={update}
              maxLength="1000"
            />
            <small>{form.instructions.length}/1000</small>
          </label>
        </div>
      </section>
    </div>
  );
}

export default ConfigureAgentPage;
