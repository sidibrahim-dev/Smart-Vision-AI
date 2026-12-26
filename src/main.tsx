import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { I18n } from './i18n';
import { App } from './App';
import './index.css';

createRoot(document.getElementById('root')!).render(<BrowserRouter><I18n><App /></I18n></BrowserRouter>);
