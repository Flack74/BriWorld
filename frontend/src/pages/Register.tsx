import { useState, type FormEvent } from "react";
import { useNavigate, Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { api } from "@/lib/api";
import { BriAuthLayout, BriAuthField, BriAuthError } from "@/components/BriAuthLayout";

const Register = () => {
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const navigate = useNavigate();
  const { toast } = useToast();

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (loading) return;
    setLoading(true);
    setError("");
    try {
      await api.register(username.trim(), email.trim(), password);
      toast({ title: "Account created!", description: "Please sign in with your credentials." });
      navigate("/login");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Registration failed");
    } finally {
      setLoading(false);
    }
  }

  return <BriAuthLayout label="JOIN THE COMMUNITY" title="Find your place." description="Create a free account to keep your profile and game progress." footer={<span>Already a player? <Link to="/login">Sign in</Link></span>}>
    <form className="bw-auth-form" onSubmit={handleSubmit} aria-busy={loading}>
      <BriAuthField label="Username" id="username" type="text" autoComplete="username" minLength={3} maxLength={32} value={username} onChange={e => setUsername(e.target.value)} required hint="Choose a name for your profile and multiplayer rooms." />
      <BriAuthField label="Email" id="email" type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} required />
      <BriAuthField label="Password" id="password" type="password" autoComplete="new-password" minLength={8} value={password} onChange={e => setPassword(e.target.value)} required revealPassword hint="At least 8 characters, including an uppercase letter, number and special character." />
      <BriAuthError message={error} />
      <button type="submit" className="bw-primary bw-auth-submit" disabled={loading}>{loading ? "Creating account…" : <>Create account <ArrowRight size={18} aria-hidden /></>}</button>
    </form>
  </BriAuthLayout>;
};

export default Register;
