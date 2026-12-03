import { LogIn, LogOut, Menu, Search, SlidersHorizontal, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Brand } from '../ui/Brand';
import { IconButton } from '../ui/IconButton';

function initials(email) {
  const name = (email || 'Trans SAS').split('@')[0].replace(/[^a-z0-9]+/gi, ' ').trim();
  const parts = name.split(/\s+/);
  return ((parts[0]?.[0] || 'T') + (parts[1]?.[0] || parts[0]?.[1] || '')).toUpperCase();
}

export function MailHeader({ searchRef, query, email, unreadOnly, foldersOpen, onToggleFolders, onQuery, onFilter, onSignIn }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menu = useRef(null);

  useEffect(() => {
    if (!menuOpen) return;
    function close(event) {
      if (event.type === 'keydown' ? event.key === 'Escape' : !menu.current?.contains(event.target)) setMenuOpen(false);
    }
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', close);
    };
  }, [menuOpen]);

  return <header className="top">
    <div className="top-brand">
      <IconButton label="Toggle folders" icon={Menu} aria-controls="mail-folders" aria-expanded={foldersOpen} onClick={onToggleFolders} />
      <Brand />
    </div>
    <label className="search">
      <Search className="icon" aria-hidden="true" />
      <input ref={searchRef} type="search" autoComplete="off" placeholder="Search messages" aria-label="Search messages" maxLength={160}
        value={query} onChange={(event) => onQuery(event.target.value)} />
      {query
        ? <IconButton label="Clear search" icon={X} className="search-action" onClick={() => onQuery('')} />
        : <IconButton label={unreadOnly ? 'Show all mail' : 'Show unread only'} icon={SlidersHorizontal}
          className={'search-action' + (unreadOnly ? ' active' : '')} aria-pressed={unreadOnly} onClick={() => onFilter(!unreadOnly)} />}
    </label>
    <div className="profile" ref={menu}>
      <button className="avatar" aria-label="Account menu" aria-expanded={menuOpen} aria-haspopup="true"
        onClick={() => setMenuOpen((value) => !value)}>{initials(email)}</button>
      {menuOpen && <div className="account-menu" role="menu">
        <div className="account-menu-head">
          <span className="avatar large" aria-hidden="true">{initials(email)}</span>
          <strong>{email ? 'Marina mailbox' : 'Demo mailbox'}</strong>
          <span title={email}>{email || 'admin@trans-sas.com'}</span>
        </div>
        <button role="menuitem" className="account-menu-item" onClick={() => { setMenuOpen(false); onSignIn(); }}>
          {email ? <><LogOut className="icon" aria-hidden="true" /> Sign out</> : <><LogIn className="icon" aria-hidden="true" /> Open sign-in screen</>}
        </button>
      </div>}
    </div>
  </header>;
}
