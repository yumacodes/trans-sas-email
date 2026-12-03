export function SenderAvatar({ name }) {
  const initials = name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase();
  return <span className="sender-avatar" aria-hidden="true">{initials}</span>;
}
