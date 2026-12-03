import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './styles/base.css';
import './styles/inbox.css';
import './styles/compose.css';
import './styles/sign-in.css';

createRoot(document.getElementById('app')).render(<StrictMode><App /></StrictMode>);
