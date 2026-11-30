import { useState } from 'react';
import type { FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { AuthShell } from './AuthShell';
import { authErrorMessage, requestPasswordReset, signIn } from './authService';

export default function LoginPage() {
  const online = useOnlineStatus();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setInfo('');
    setBusy(true);
    try {
      await signIn(email, password);
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const reset = async () => {
    setError('');
    setInfo('');
    if (!email.trim()) {
      setError('Enter your email above, then choose "Forgot password".');
      return;
    }
    try {
      await requestPasswordReset(email);
      setInfo('If an account exists for this email, a reset link is on its way.');
    } catch (err) {
      setError(authErrorMessage(err));
    }
  };

  return (
    <AuthShell title="Sign in" subtitle="Welcome back. Your courses and notes are waiting.">
      <form onSubmit={submit} className="space-y-4">
        <Input label="Email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        <Input
          label="Password"
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        {!online && (
          <p role="status" className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-500/30 dark:bg-amber-950/50 dark:text-amber-300">
            You are offline. Signing in needs Internet the first time. If you signed in before on this device, just open the app: your notes are available.
          </p>
        )}
        {error && (
          <p role="alert" className="text-xs font-medium text-red-600 dark:text-red-400">
            {error}
          </p>
        )}
        {info && (
          <p role="status" className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
            {info}
          </p>
        )}
        <Button type="submit" variant="primary" className="w-full" loading={busy} disabled={!online}>
          {busy ? 'Signing in…' : 'Sign in'}
        </Button>
        <div className="flex items-center justify-between text-xs">
          <button type="button" onClick={reset} className="font-medium text-indigo-600 hover:underline dark:text-indigo-400">
            Forgot password
          </button>
          <Link to="/register" className="font-medium text-indigo-600 hover:underline dark:text-indigo-400">
            Create an account
          </Link>
        </div>
      </form>
    </AuthShell>
  );
}
