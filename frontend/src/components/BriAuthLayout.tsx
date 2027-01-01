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
        <svg className="bw-auth-compass" viewBox="0 0 400 280" aria-hidden="true" focusable="false">
          <g stroke="currentColor" fill="none" opacity=".28">
            {[40,70,100,130].map(r => <circle key={r} cx="200" cy="140" r={r} />)}
            <path d="M70 140h260M200 10v260M108 48l184 184M108 232L292 48" strokeDasharray="3 7" />
            <ellipse cx="200" cy="140" rx="70" ry="130" />
            <ellipse cx="200" cy="140" rx="130" ry="50" />
          </g>
          <g fill="#7ed6ca" fontSize="11" fontWeight="700" letterSpacing="1.5" textAnchor="middle">
            <text x="200" y="8">N</text><text x="200" y="279">S</text><text x="337" y="144">E</text><text x="63" y="144">W</text>
          </g>
          <path d="M200 33 233 140 200 247 167 140Z" fill="#163d45" stroke="#78d1ca" strokeWidth="1.5" />
          <path d="M200 33 233 140 200 140Z" fill="#77d4c8" />
          <path d="M200 247 167 140 200 140Z" fill="#eeab62" opacity=".9" />
          <circle cx="200" cy="140" r="9" fill="#e4fbf6" stroke="#112c36" strokeWidth="4" />
          <g fill="#79d4ca">
            <circle cx="108" cy="48" r="3.5"/><circle cx="292" cy="232" r="3.5"/>
            <circle cx="270" cy="140" r="3"/><circle cx="70" cy="140" r="3"/>
          </g>
        </svg>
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
