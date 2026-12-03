import { Mail } from 'lucide-react';

export function Brand() {
  return <div className="brand">
    <span className="brand-mark"><Mail aria-hidden="true" /></span>
    <span>Trans-SAS <span className="brand-accent">Mail</span></span>
  </div>;
}
