import { useCallback, useEffect, useState } from 'react';
import { api } from './api.js';
import { flushLeftovers } from './track.js';
import { Gate } from './Gate.jsx';
import { Reader } from './Reader.jsx';

export function Read() {
  const [state, setState] = useState({ step: 'loading' });

  const load = useCallback(async () => {
    try {
      // Anything the last visit could not deliver goes first, so the server
      // knows the true last page before it says where to resume.
      await flushLeftovers();
      const data = await api('/book');
      setState({ step: 'reading', data });
    } catch (err) {
      setState(err.status === 401 ? { step: 'gate' } : { step: 'error', message: err.message });
    }
  }, []);

  // eslint-disable-next-line react-hooks/set-state-in-effect -- load() only sets state after its requests settle
  useEffect(() => { load(); }, [load]);

  if (state.step === 'gate') return <Gate onOpen={load} />;
  if (state.step === 'reading') {
    return <Reader {...state.data} onSignedOut={() => setState({ step: 'gate' })} />;
  }
  if (state.step === 'error') {
    return (
      <main className="notice">
        <p>{state.message}</p>
        <button className="solid" onClick={() => { setState({ step: 'loading' }); load(); }}>Try again</button>
      </main>
    );
  }
  return <main className="notice" aria-busy="true" />;
}
