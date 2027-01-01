import {API_BASE} from "@/lib/apiBase";
import { useState, type InputHTMLAttributes, type ReactNode } from "react";
import { ArrowLeft, ArrowRight, Compass, Eye, EyeOff, Globe2, Moon, Sun } from "lucide-react";
import { Link } from "react-router-dom";
import { useTheme } from "@/contexts/ThemeContext";
import "./briAccount.css";

interface AuthLayoutProps {
  title: string;
  description: string;
  label: string;
  backTo?: string;
  backLabel?: string;
  children: ReactNode;
  footer?: ReactNode;
}

export function BriAuthLayout({ title, description, label, backTo = "/", backLabel = "Back to home", children, footer }: AuthLayoutProps) {
  const { theme, toggleTheme } = useTheme();
  return <div className="bw-app bw-auth-shell">
    <header className="bw-nav">
      <div className="bw-nav-inner">
        <Link to="/" className="bw-brand" aria-label="BriWorld home">
          <span className="bw-brand-icon"><Globe2 size={23} aria-hidden /></span>
          <span>Bri<span>World</span><small>PLAY THE WORLD</small></span>
        </Link>
        <div className="bw-auth-header-actions">
          <Link className="bw-auth-play-link" to="/lobby">Play as guest <ArrowRight size={15} aria-hidden /></Link>
          <button type="button" className="bw-icon-button" aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"} onClick={toggleTheme}>{theme === "dark" ? <Sun size={19} /> : <Moon size={19} />}</button>
        </div>
      </div>
    </header>
    <main className="bw-auth-main">
      <section className="bw-auth-atlas" aria-label="Discover BriWorld">
        <div className="bw-auth-atlas-head"><Globe2 size={17} aria-hidden /><span>THE BRIWORLD ATLAS</span></div>
        <img className="bw-auth-map-art" src="/art/world-hero.svg" alt="" width="720" height="565" />
        <div className="bw-auth-atlas-content">
          <span><Compass size={16} aria-hidden /> NEXT STOP: GAME NIGHT</span>
          <h2>One world.<br/>Endless discoveries.</h2>
          <p>Put your curiosity to the test and find your next favourite game.</p>
        </div>
      </section>
      <section className="bw-auth-panel" aria-labelledby="auth-title">
        <Link className="bw-auth-back" to={backTo}><ArrowLeft size={17} aria-hidden />{backLabel}</Link>
        <div className="bw-auth-form-head">
          <span className="bw-eyebrow">{label}</span>
          <h1 id="auth-title">{title}</h1>
          <p>{description}</p>
        </div>
        {children}
        {footer && <div className="bw-auth-footer">{footer}</div>}
      </section>
    </main>
  </div>;
}

interface AuthFieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  hint?: string;
  aside?: ReactNode;
  revealPassword?: boolean;
}

export function BriAuthField({ label, hint, aside, revealPassword, id, type, ...props }: AuthFieldProps) {
  const [show, setShow] = useState(false);
  return <div className="bw-auth-field">
    <div className="bw-auth-field-head"><label htmlFor={id}>{label}</label>{aside}</div>
    <div className="bw-auth-input-wrap">
      <input className={revealPassword ? "bw-auth-input has-reveal" : "bw-auth-input"} id={id} type={revealPassword && show ? "text" : type} aria-describedby={hint && id ? `${id}-hint` : undefined} {...props} />
      {revealPassword && <button type="button" onClick={() => setShow(value => !value)} className="bw-auth-reveal" aria-label={show ? "Hide password" : "Show password"} aria-pressed={show} title={show ? "Hide password" : "Show password"}>
        {show ? <EyeOff size={18} aria-hidden /> : <Eye size={18} aria-hidden />}
      </button>}
    </div>
    {hint && <p id={id ? `${id}-hint` : undefined} className="bw-auth-hint">{hint}</p>}
  </div>;
}

export function BriAuthError({ message }: { message: string }) {
  return message ? <p className="bw-auth-error" role="alert">{message}</p> : null;
}

// Keep recovery endpoints on the current v2 API whether the deployment
// supplies an origin alone, /api, or a complete /api/v2 URL.
export function recoveryEndpoint(path: "forgot-password" | "reset-password") {
  return `${API_BASE}/auth/${path}`;
}
