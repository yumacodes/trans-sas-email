import { Clock3, FileText, Inbox, Send, ShieldAlert, Star, Trash2 } from 'lucide-react';

export const folders = [
  { id: 'inbox', label: 'Inbox', Icon: Inbox },
  { id: 'starred', label: 'Starred', Icon: Star },
  { id: 'hold', label: 'On hold', Icon: Clock3 },
  { id: 'sent', label: 'Sent', Icon: Send },
  { id: 'drafts', label: 'Drafts', Icon: FileText },
  { id: 'junk', label: 'Junk', Icon: ShieldAlert },
  { id: 'trash', label: 'Trash', Icon: Trash2 },
];
