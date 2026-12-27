import { useState } from 'react';
import type { FormEvent } from 'react';
import { Brand, Art } from '../../shared/components/Visuals';
import { Eye, EyeOff, LockKeyhole, UserRound } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuthStore } from '../../app/store/auth.store';
import type { LoginResponse } from '../../common';
import { apiFetch, getApiErrorMessage } from '../../shared/api/api-client';

function LoginPage() {
  const navigate = useNavigate();
  const setAuth = useAuthStore((state) => state.setAuth);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [visible, setVisible] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setIsSubmitting(true);

    try {
      const response = await apiFetch('/login', {
        method: 'POST',
        body: JSON.stringify({ username, password }),
      });
      const data = (await response.json()) as LoginResponse | { message?: string };

      if (!response.ok) {
        setError(getApiErrorMessage(data, 'Invalid username or password'));
        return;
      }

      if (!('user' in data) || !data.user) {
        setError('Login succeeded, but user details were missing.');
        return;
      }

      if (!data.token) {
        setError('Login succeeded, but the API did not return a bearer token.');
        return;
      }

      setAuth(data.user, data.token);
      navigate('/home', { replace: true });
    } catch {
      setError('Unable to reach the API. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <main className="welcome">
      <div className="welcome-art">
        <Brand />
        <Art type="wallet" />
      </div>
      <section className="sign-in">
        <h1>Welcome back</h1>
        <form onSubmit={handleSubmit}>
          <label htmlFor="login-user">Username</label>
          <div className="search-box">
            <UserRound />
            <input
              id="login-user"
              autoComplete="username"
              placeholder="Enter username"
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
            />
          </div>
          <label htmlFor="login-pass">Password</label>
          <div className="search-box">
            <LockKeyhole />
            <input
              id="login-pass"
              autoComplete="current-password"
              placeholder="Enter password"
              type={visible ? 'text' : 'password'}
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <button
              className="p-2"
              type="button"
              aria-label={visible ? 'Hide password' : 'Show password'}
              onClick={() => setVisible(!visible)}
            >
              {visible ? <EyeOff /> : <Eye />}
            </button>
          </div>
          {error && (
            <p className="danger mt-4" role="alert">
              {error}
            </p>
          )}
          <button className="primary-btn" type="submit" disabled={isSubmitting}>
            {isSubmitting ? 'Signing in…' : 'Sign in'}
          </button>
        </form>
        <Link className="text-btn" to="/about">
          About SpendWise
        </Link>
      </section>
    </main>
  );
}
export default LoginPage;
