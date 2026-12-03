import { Mail } from 'lucide-react';
import { useState } from 'react';
import { InboxPage } from './pages/InboxPage';
import { SignInPage } from './pages/SignInPage';
import { useSession } from './features/account/useSession';

const params = new URLSearchParams(location.search);
const demo = params.get('demo') === '1';

export function App() {
  const [showSignIn, setShowSignIn] = useState(() => params.has('login'));
  const session = useSession(demo);

  function switchPage(signIn) {
    const url = new URL(location.href);
    if (signIn) url.searchParams.set('login', '1');
    else url.searchParams.delete('login');
    history.replaceState(null, '', url);
    setShowSignIn(signIn);
  }

  if (!demo) {
    if (session.loading) return <main className="splash" role="status">
      <div className="splash-inner">
        <div className="splash-logo"><Mail aria-hidden="true" /></div>
        <div className="splash-bar" aria-hidden="true" />
        <span>Opening your mailbox…</span>
      </div>
    </main>;
    if (!session.account) return <SignInPage onSignIn={session.signIn} sessionError={session.sessionError} />;
    return <InboxPage email={session.account.email} onSignIn={session.signOut} />;
  }

  return <>
    <div hidden={showSignIn}><InboxPage onSignIn={() => switchPage(true)} /></div>
    {showSignIn && <SignInPage onEnter={() => switchPage(false)} />}
  </>;
}
