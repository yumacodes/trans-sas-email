import { lazy, Suspense } from 'react';
import { useSession } from './features/account/useSession';

const InboxPage = lazy(() => import('./pages/InboxPage').then((module) => ({ default: module.InboxPage })));
const SignInPage = lazy(() => import('./pages/SignInPage').then((module) => ({ default: module.SignInPage })));

function Splash() {
  return <main className="splash" role="status">
    <div className="splash-inner">
      <img className="splash-logo" src="/trans-logo.png" width="209" height="39" alt="Trans-SAS Trading & Mfg. Co. Ltd." />
      <div className="splash-bar" aria-hidden="true" />
      <span>Opening your mailbox…</span>
    </div>
  </main>;
}

export function App() {
  const session = useSession();
  if (session.loading) return <Splash />;
  return <Suspense fallback={<Splash />}>
    {session.account
      ? <InboxPage email={session.account.email} onSignOut={session.signOut} />
      : <SignInPage onSignIn={session.signIn} sessionError={session.sessionError} />}
  </Suspense>;
}
