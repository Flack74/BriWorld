import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { Mail, ArrowRight } from "lucide-react";
import { BriAuthLayout, BriAuthField, BriAuthError, recoveryEndpoint } from "@/components/BriAuthLayout";

const ForgotPassword = () => {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (loading) return;
    setLoading(true);
    setError("");
    try {
      const response = await fetch(recoveryEndpoint("forgot-password"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim() }),
      });
      if (!response.ok) throw new Error("Could not send the reset request. Please try again later.");
      setSent(true);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Could not send the reset request");
    } finally {
      setLoading(false);
    }
  }

  return <BriAuthLayout label="ACCOUNT RECOVERY" title={sent ? "Check your inbox." : "Forgot your password?"} description={sent ? "Your reset request has been received." : "Enter your account email to request a password reset link."} backTo="/login" backLabel="Back to sign in" footer={!sent && <>Remember your password? <Link to="/login">Sign in</Link></>}>
    {sent ? <div className="bw-auth-status" aria-live="polite">
      <span className="bw-auth-status-icon"><Mail size={25} aria-hidden /></span>
      <p>If an account exists with that email address, you'll receive a link. Check the spam folder if it doesn't appear.</p>
      <Link to="/login" className="bw-primary bw-auth-submit">Return to sign in <ArrowRight size={16} aria-hidden /></Link>
    </div> : <form className="bw-auth-form" onSubmit={handleSubmit} aria-busy={loading}>
      <BriAuthField label="Account email" id="email" type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} required />
      <BriAuthError message={error} />
      <button className="bw-primary bw-auth-submit" type="submit" disabled={loading}>{loading ? "Sending request…" : <>Send reset link <Mail size={18} aria-hidden /></>}</button>
    </form>}
  </BriAuthLayout>;
};

export default ForgotPassword;
