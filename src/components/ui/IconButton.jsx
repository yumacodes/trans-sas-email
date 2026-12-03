export function IconButton({ label, icon: Icon, className = '', ...props }) {
  return <button type="button" className={`icon-button ${className}`} title={label} aria-label={label} {...props}>
    <Icon className="icon" aria-hidden="true" />
  </button>;
}
