import { useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { ArrowRight, CalendarCheck2, ClipboardCheck, Eye, EyeOff, LineChart, Lock, User } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext';
import { errMsg } from '../api/client';
import { Button } from '../components/ui';

export default function Login() {
  const { user, login } = useAuth();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const navigate = useNavigate();
  const location = useLocation();

  if (user) return <Navigate to="/" replace />;

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const u = await login(identifier.trim(), password);
      toast.success(`Welcome back, ${u.name.split(' ')[0]}!`);
      navigate(location.state?.from?.pathname || '/', { replace: true });
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid min-h-screen lg:grid-cols-[1.05fr_1fr]">
      <div className="relative hidden overflow-hidden bg-navy-950 p-12 text-white lg:flex lg:flex-col">
        <div className="absolute -top-40 -right-40 size-[520px] rounded-full bg-[#257de0]/20 blur-3xl" />
        <div className="absolute -bottom-48 -left-24 size-[460px] rounded-full bg-navy-500/25 blur-3xl" />
        <div className="relative flex items-center gap-2.5">
          <span className="flex size-9 items-center justify-center rounded-lg bg-white/10 ring-1 ring-white/15">
            <svg viewBox="0 0 32 32" className="size-5"><path d="M21 11.5a7 7 0 1 0 0 9" stroke="#fff" strokeWidth="3" fill="none" strokeLinecap="round" /><circle cx="22" cy="16" r="2" fill="#5aa2f0" /></svg>
          </span>
          <span className="text-lg font-semibold">Compy · Work OS</span>
        </div>
        <div className="relative mt-auto max-w-md">
          <h1 className="text-[34px] leading-tight font-semibold tracking-tight">Run your whole company from one calm, clear workspace.</h1>
          <p className="mt-4 text-navy-200">Attendance, tasks, projects, daily reports and team dashboards — live, in one place.</p>
          <div className="mt-10 space-y-4">
            {[
              [CalendarCheck2, 'One-click check-in & real-time attendance'],
              [ClipboardCheck, 'Tasks, reviews and daily work reports'],
              [LineChart, 'Productivity analytics with Excel & PDF export'],
            ].map(([Icon, text]) => (
              <div key={text} className="flex items-center gap-3 text-[14px] text-navy-100">
                <span className="flex size-8 items-center justify-center rounded-lg bg-white/10"><Icon className="size-4" /></span>
                {text}
              </div>
            ))}
          </div>
        </div>
        <p className="relative mt-12 text-[12px] text-navy-400">© {new Date().getFullYear()} Compy. Internal use only.</p>
      </div>

      <div className="flex items-center justify-center p-6 sm:p-12">
        <form onSubmit={submit} className="w-full max-w-sm animate-slide-up">
          <h2 className="text-[24px] font-semibold tracking-tight">Sign in</h2>
          <p className="mt-1.5 text-[13.5px] text-muted">Use your work email or employee ID.</p>

          <label className="mt-8 block">
            <span className="label">Email or Employee ID</span>
            <div className="relative">
              <User className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-gray-400" />
              <input className="input h-11 pl-9" value={identifier} onChange={(e) => setIdentifier(e.target.value)} placeholder="name@company.local or EMP001" autoComplete="username" autoFocus required />
            </div>
          </label>
          <label className="mt-4 block">
            <span className="label">Password</span>
            <div className="relative">
              <Lock className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-gray-400" />
              <input className="input h-11 pr-10 pl-9" type={show ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" autoComplete="current-password" required />
              <button type="button" onClick={() => setShow((s) => !s)} className="absolute top-1/2 right-3 -translate-y-1/2 text-gray-400 hover:text-gray-600" aria-label={show ? 'Hide password' : 'Show password'}>
                {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
              </button>
            </div>
          </label>
          {error && <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-[13px] text-red-700">{error}</p>}
          <Button type="submit" size="lg" className="mt-6 w-full" loading={busy}>
            Sign in <ArrowRight className="size-4" />
          </Button>
          <p className="mt-6 text-center text-[12px] text-muted">Forgot your password? Ask your administrator to reset it.</p>
        </form>
      </div>
    </div>
  );
}
