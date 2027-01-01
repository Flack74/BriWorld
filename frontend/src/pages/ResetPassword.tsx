import { useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { KeyRound, ArrowRight } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { BriAuthLayout, BriAuthField, BriAuthError, recoveryEndpoint } from "@/components/BriAuthLayout";

const ResetPassword = () => {
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token");
  const navigate = useNavigate();
  const { toast } = useToast();

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (loading || !token) return;
    setError("");
    if (password !== confirmPassword) { setError("Passwords don't match."); return; }
    if (password.length < 8) { setError("Use at least 8 characters."); return; }
    setLoading(true);
    try {
      const response = await fetch(recoveryEndpoint("reset-password"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, password }),
      });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || "Unable to reset your password. Request a fresh link if yours has expired.");
      }
      toast({ title: "Password reset", description: "You can now sign in with your new password." });
      navigate("/login", { replace: true });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to reset password");
    } finally {
      setLoading(false);
    }
  }

  return <BriAuthLayout label="ACCOUNT RECOVERY" title={token ? "Choose a new password." : "Reset link missing."} description={token ? "Set a password you can use the next time you sign in." : "You need a valid reset link from your account email."} backTo="/login" backLabel="Back to sign in">
    {token ? <form className="bw-auth-form" onSubmit={handleSubmit} aria-busy={loading}>
      <BriAuthField label="New password" id="password" type="password" autoComplete="new-password" minLength={8} required revealPassword value={password} onChange={e => setPassword(e.target.value)} hint="Use at least 8 characters." />
      <BriAuthField label="Confirm new password" id="confirmPassword" type="password" autoComplete="new-password" minLength={8} required revealPassword value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} />
      <BriAuthError message={error} />
      <button className="bw-primary bw-auth-submit" type="submit" disabled={loading}>{loading ? "Resetting password…" : <>Reset password <KeyRound size={18} aria-hidden /></>}</button>
    </form> : <div className="bw-auth-status"><span className="bw-auth-status-icon"><KeyRound size={25} aria-hidden /></span><p>Request a new link and open it from your email.</p><Link to="/forgot-password" className="bw-primary bw-auth-submit">Request reset link <ArrowRight size={16} aria-hidden /></Link></div>}
  </BriAuthLayout>;
};

export default ResetPassword;
