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
      await signIn(email, password); // the router redirects once Firebase reports the user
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
    <AuthShell title="Sign in" subtitle="Welcome back. Your notes are waiting.">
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
          <p role="status" className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
            You are offline. Signing in needs Internet the first time. If you signed in before on this device, just open the app: your notes are available.
          </p>
        )}
        {error && (
          <p role="alert" className="text-sm text-red-600">
            {error}
          </p>
        )}
        {info && (
          <p role="status" className="text-sm text-emerald-700">
            {info}
          </p>
        )}
        <Button type="submit" variant="primary" className="w-full" disabled={busy || !online}>
          {busy ? 'Signing in…' : 'Sign in'}
        </Button>
        <div className="flex items-center justify-between text-sm">
          <button type="button" onClick={reset} className="text-blue-700 hover:underline">
            Forgot password
          </button>
          <Link to="/register" className="text-blue-700 hover:underline">
            Create an account
          </Link>
        </div>
      </form>
    </AuthShell>
  );
}
