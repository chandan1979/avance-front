import { useState } from "react";
import Icon from "../../shared/components/Icon";
import { useToast } from "../../shared/components/Toast/toastHooks";

function LanguagesPage() {
  const [selected, setSelected] = useState(["English (India)", "Hindi"]);
  const [defaultLanguage, setDefaultLanguage] = useState("English (India)");
  const toast = useToast();
  const languages = [
    ["English (India)", "en-IN", "Recommended"],
    ["Hindi", "hi-IN", "Popular"],
    ["Telugu", "te-IN", "Available"],
    ["Tamil", "ta-IN", "Available"],
    ["Kannada", "kn-IN", "Available"],
    ["Marathi", "mr-IN", "Available"],
  ];
  const toggle = (name) => {
    setSelected((current) => {
      if (!current.includes(name)) return [...current, name];
      if (current.length === 1) {
        toast.error("At least one language must remain enabled.");
        return current;
      }
      const next = current.filter((item) => item !== name);
      if (defaultLanguage === name) {
        setDefaultLanguage("");
        toast.error("Select a new default language before saving.");
      }
      return next;
    });
  };
  const saveLanguages = () => {
    if (!selected.length)
      return toast.error("Enable at least one language.");
    if (!defaultLanguage)
      return toast.error("Default language is required.");
    if (!selected.includes(defaultLanguage))
      return toast.error("Default language must be enabled.");
    toast.success("Language preferences saved successfully.");
  };
  return (
    <div className="languages-page">
      <header className="leads-heading">
        <div>
          <h1>Languages</h1>
          <p>Select the languages your AI agent can use during calls.</p>
        </div>
        <button type="button" onClick={saveLanguages}>
          Save Languages
        </button>
      </header>
      <section className="language-summary">
        <div>
          <span className="import-head-icon">
            <Icon name="language" size={18} />
          </span>
          <div>
            <strong>
              {selected.length}{" "}
              {selected.length === 1 ? "language" : "languages"} enabled
            </strong>
            <p>The agent can automatically respond using enabled languages.</p>
          </div>
        </div>
        <label>
          Default Language <span className="required-mark">*</span>
          <select
            value={defaultLanguage}
            onChange={(event) => {
              setDefaultLanguage(event.target.value);
            }}
            className={!defaultLanguage ? "select-invalid" : ""}
          >
            <option value="">Select default language</option>
            {selected.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </label>
      </section>
      <section className="language-card">
        <div className="users-list-head">
          <div>
            <h2>Available Languages</h2>
            <p>Enable languages required for your campaigns.</p>
          </div>
          <span>{languages.length} Languages</span>
        </div>
        <div className="language-grid">
          {languages.map(([name, code, badge]) => (
            <button
              type="button"
              aria-pressed={selected.includes(name)}
              className={`language-option ${selected.includes(name) ? "selected" : ""}`}
              key={name}
              onClick={() => toggle(name)}
            >
              <span className="language-symbol">文</span>
              <div>
                <strong>{name}</strong>
                <small>{code}</small>
              </div>
              <em>{badge}</em>
              <i>{selected.includes(name) ? "✓" : "+"}</i>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}

export default LanguagesPage;
