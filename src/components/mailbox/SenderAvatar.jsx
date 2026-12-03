export function SenderAvatar({ name }) {
  const initials = name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase();
  const tone = (name.codePointAt(0) || 0) % 5;
  return <span className={`sender-avatar tone-${tone}`} aria-hidden="true">{initials}</span>;
}
