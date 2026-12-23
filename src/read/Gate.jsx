import { useState } from 'react';
import { api } from './api.js';

export function Gate({ onOpen }) {
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await api('/enter', { name, password });
      await onOpen();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <main className="gate">
      <div className="gate-body">
        <h1>The Ripples</h1>
        <p className="gate-author">Drew Bermudez</p>
        <form onSubmit={submit}>
          <label>
            First name
            <input name="name" autoComplete="given-name" autoCapitalize="words" spellCheck="false" required maxLength={40}
              value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <label>
            Password
            <input name="password" type="password" autoComplete="current-password" autoCapitalize="none" required maxLength={100}
              value={password} onChange={(e) => setPassword(e.target.value)} />
          </label>
          <p className="gate-error" role="alert">{error}</p>
          <button className="solid" disabled={busy}>{busy ? 'Opening…' : 'Open'}</button>
        </form>
      </div>
    </main>
  );
}
