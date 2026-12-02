import {createRoot} from 'react-dom/client';
import {installAuthFetchBridge} from '../lib/auth-client';
import App from './App.tsx';
import './index.css';

installAuthFetchBridge();

createRoot(document.getElementById('root')!).render(<App />);
