import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { ArrowRight, Eye, EyeOff, Lock, User } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext';
import { errMsg } from '../api/client';
import { Button } from '../components/ui';
import { Logo } from '../components/Brand';
import { canRender3D } from '../three/webgl';
import still from '../assets/login-scene.webp';

const BlockField = lazy(() => import('../three/BlockField'));

export default function Login() {
  const { user, login } = useAuth();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const navigate = useNavigate();
  const location = useLocation();
  const stage = useRef(null);

  const [scene, setScene] = useState(false);

  useEffect(() => {
    // Wake the server and fetch the first screen while the person types.
    fetch('/api/auth/me').catch(() => {});
    import('./Dashboard').catch(() => {});
    const t = setTimeout(() => setScene(true), 1500); // the still picture shows until then
    return () => clearTimeout(t);
  }, []);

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
    <main className="app-canvas grid min-h-screen gap-5 p-4 lg:grid-cols-[1.15fr_1fr] lg:gap-8 lg:p-7">
      <section ref={stage} className="deck relative flex flex-col justify-between gap-10 overflow-hidden rounded-xl p-6 sm:p-10 lg:p-12">
        <div className="absolute inset-0 -z-10 bg-cover bg-center" style={{ backgroundImage: `url(${still})` }}>
          {scene && canRender3D() && (
            <Suspense fallback={null}>
              <div className="size-full animate-fade-in"><BlockField eventSource={stage} /></div>
            </Suspense>
          )}
        </div>
        <div className="pointer-events-none absolute inset-0 -z-10 bg-[linear-gradient(115deg,rgb(2_94_151/.96)_0%,rgb(2_94_151/.72)_48%,rgb(2_94_151/.1)_90%)]" />
        <Logo className="w-[170px] sm:w-[240px]" />
        <div className="hidden lg:block">
          <p className="display max-w-[8.2em] text-[clamp(40px,4.4vw,70px)] leading-[1] text-balance">Your whole company, in one place.</p>
          <p className="mt-6 max-w-[40ch] text-[16px] leading-relaxed text-brand-50">Attendance, tasks, projects, daily reports and client work, updated the moment they change.</p>
        </div>
        <p className="hidden text-[12.5px] text-brand-50 lg:block">© {new Date().getFullYear()} Logic Minds by Parii. Internal use only.</p>
      </section>

      <section className="flex items-center justify-center max-lg:items-start">
        <div className="card w-full max-w-[480px] px-6 py-9 sm:px-11 sm:py-12">
          <form onSubmit={submit} className="w-full">
            <h1 className="display text-[38px] leading-none">Sign in</h1>
            <p className="mt-3 text-[14.5px] text-muted">Use your work email or employee ID.</p>

            <label className="mt-9 block">
              <span className="label">Email or employee ID</span>
              <span className="relative block">
                <User className="pointer-events-none absolute top-1/2 left-3.5 size-[18px] -translate-y-1/2 text-gray-400" />
                <input className="input h-[52px] pl-11 " value={identifier} onChange={(e) => setIdentifier(e.target.value)} placeholder="name@company.local or EMP001" autoComplete="username" autoFocus required />
              </span>
            </label>
            <label className="mt-5 block">
              <span className="label">Password</span>
              <span className="relative block">
                <Lock className="pointer-events-none absolute top-1/2 left-3.5 size-[18px] -translate-y-1/2 text-gray-400" />
                <input className="input h-[52px] pr-12 pl-11 " type={show ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" autoComplete="current-password" required />
                <button type="button" onClick={() => setShow((s) => !s)} className="absolute top-1/2 right-2 flex size-9 -translate-y-1/2 items-center justify-center rounded-md text-gray-500 hover:bg-gray-100 hover:text-ink" aria-label={show ? 'Hide password' : 'Show password'}>
                  {show ? <EyeOff className="size-[18px]" /> : <Eye className="size-[18px]" />}
                </button>
              </span>
            </label>
            {error && <p role="alert" className="mt-4 rounded-md bg-red-50 px-3.5 py-2.5 text-[13.5px] font-semibold text-red-700">{error}</p>}
            <Button type="submit" size="lg" className="mt-7 h-[52px] w-full text-[15.5px]" loading={busy}>
              Sign in <ArrowRight className="size-[18px]" />
            </Button>
            <p className="mt-7 text-[13px] text-muted">Forgot your password? Ask your administrator to reset it.</p>
          </form>
        </div>
      </section>
    </main>
  );
}
