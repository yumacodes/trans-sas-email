import { useEffect, useState } from 'react';
import { mailRequest } from './mailApi';

export function useSession() {
  const [account, setAccount] = useState(null);
  const [loading, setLoading] = useState(true);
  const [sessionError, setSessionError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    function expire() {
      setAccount(null);
      setSessionError('Your session ended. Sign in again.');
    }
    window.addEventListener('webmail-session-expired', expire);
    mailRequest('session', { signal: controller.signal })
      .then(setAccount)
      .catch((error) => {
        if (!controller.signal.aborted && error.status !== 401) setSessionError(error.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => {
      controller.abort();
      window.removeEventListener('webmail-session-expired', expire);
    };
  }, []);

  async function signIn(email, password) {
    setSessionError('');
    setAccount(await mailRequest('login', { data: { email, password } }));
  }

  async function signOut() {
    await mailRequest('logout', { data: {} });
    setSessionError('');
    setAccount(null);
  }

  return { account, loading, sessionError, signIn, signOut };
}
