import { useState, type FormEvent } from "react";
import { useNavigate, Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { api } from "@/lib/api";
import { BriAuthLayout, BriAuthField, BriAuthError } from "@/components/BriAuthLayout";

interface LoginResponse { access_token: string; user: { username: string }; }

const Login = () => {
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
      const data = await api.login(email.trim(), password) as LoginResponse;
      localStorage.setItem("token", data.access_token);
      localStorage.setItem("username", data.user.username);
      toast({ title: "Login successful!", description: "Welcome back!" });
      navigate("/lobby");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Invalid credentials");
    } finally {
      setLoading(false);
    }
  }

  return <BriAuthLayout label="PLAYER ACCOUNT" title="Welcome back." description="Sign in and jump back into the game." footer={<span>New to BriWorld? <Link to="/register">Create an account</Link></span>}>
    <form className="bw-auth-form" onSubmit={handleSubmit} aria-busy={loading}>
      <BriAuthField label="Email" id="email" type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} required />
      <BriAuthField label="Password" id="password" type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} required revealPassword aside={<Link to="/forgot-password">Forgot password?</Link>} />
      <BriAuthError message={error} />
      <button type="submit" className="bw-primary bw-auth-submit" disabled={loading}>{loading ? "Signing in…" : <>Sign in <ArrowRight size={18} aria-hidden /></>}</button>
    </form>
  </BriAuthLayout>;
};

export default Login;
