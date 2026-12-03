import { ArrowRight, Eye, EyeOff, LockKeyhole, Paperclip, ShieldCheck, Star } from 'lucide-react';
import { useRef, useState } from 'react';
import { Brand } from '../components/ui/Brand';

const previews = [
  { sender: 'Procurement', subject: 'Tender schedule for Friday', time: '13:03', tone: 0, Icon: Paperclip },
  { sender: 'Ama Mensah', subject: 'Ridge Clinic equipment request', time: '14:29', tone: 2, Icon: Star },
  { sender: 'Accounts', subject: 'December payment reconciliation', time: '10:42', tone: 1, Icon: ShieldCheck },
];

function initials(name) {
  return name.split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase();
}

export function SignInPage({ onEnter, onSignIn, sessionError }) {
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [shake, setShake] = useState(false);
  const pending = useRef(false);
  const root = useRef(null);

  async function submit(event) {
    event.preventDefault();
    if (pending.current) return;
    const form = new FormData(event.currentTarget);
    pending.current = true;
    setBusy(true);
    setError('');
    try {
      await onSignIn(form.get('username'), form.get('password'));
    } catch (failure) {
      setError(failure.message);
      setShake(true);
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  function track(event) {
    const box = root.current.getBoundingClientRect();
    root.current.style.setProperty('--mx', `${event.clientX - box.left}px`);
    root.current.style.setProperty('--my', `${event.clientY - box.top}px`);
  }

  const message = error || sessionError;
  return <main className="login" ref={root} onPointerMove={track}>
    <div className="aurora" aria-hidden="true"><i /><i /><i /></div>
    <div className="login-grid">
      <section className="login-story">
        <Brand />
        <h1>Every message,<br /><span>right on time.</span></h1>
        <p>Trans-SAS staff mail: fast, focused and secure, wherever you work.</p>
        <div className="mail-stack" aria-hidden="true">
          {previews.map(({ sender, subject, time, tone, Icon }, index) => <div className="mail-card" key={sender} style={{ '--n': index }}>
            <span className={`sender-avatar tone-${tone}`}>{initials(sender)}</span>
            <div><strong>{sender}</strong><span>{subject}</span></div>
            <time>{time}</time>
            <Icon className="mail-card-icon" />
          </div>)}
        </div>
      </section>

      <section className={'login-card' + (shake ? ' shake' : '')} onAnimationEnd={(event) => { if (event.target === event.currentTarget) setShake(false); }}
        aria-labelledby="login-title">
        <div className="login-card-brand"><Brand /></div>
        <div className="login-badge" aria-hidden="true"><LockKeyhole /></div>
        <h2 id="login-title">{onEnter ? 'Welcome' : 'Sign in'}</h2>
        {onEnter ? <>
          <p className="login-sub">Explore the Trans-SAS inbox with sample messages.</p>
          <button className="primary login-button" onClick={onEnter}>
            Open demo inbox <ArrowRight className="icon arrow" aria-hidden="true" />
          </button>
        </> : <>
          <p className="login-sub">Use your Trans-SAS mailbox username and password.</p>
          <form className="login-form" onSubmit={submit}>
            <div className="float-field">
              <input id="mail-username" name="username" autoComplete="username" required placeholder=" "
                spellCheck={false} autoCapitalize="none" maxLength={254} readOnly={busy} />
              <label htmlFor="mail-username">Username or email</label>
            </div>
            <div className="float-field">
              <input id="mail-password" name="password" type={showPassword ? 'text' : 'password'} placeholder=" "
                autoComplete="current-password" required maxLength={512} readOnly={busy} />
              <label htmlFor="mail-password">Password</label>
              <button type="button" className="icon-button reveal" aria-label={showPassword ? 'Hide password' : 'Show password'}
                onClick={() => setShowPassword((value) => !value)}>
                {showPassword ? <EyeOff className="icon" aria-hidden="true" /> : <Eye className="icon" aria-hidden="true" />}
              </button>
            </div>
            {message && <p className="form-error" role="alert">{message}</p>}
            <button className={'primary login-button' + (busy ? ' busy' : '')} disabled={busy} type="submit">
              {busy ? <><span className="spinner" aria-hidden="true" /> Signing in…</> : <>Sign in <ArrowRight className="icon arrow" aria-hidden="true" /></>}
            </button>
          </form>
        </>}
        <p className="login-foot"><ShieldCheck aria-hidden="true" /> For Trans-SAS staff only</p>
      </section>
    </div>
  </main>;
}
