import { createRoot } from 'react-dom/client';
import App from './App';
import { initApp } from './init';
import './styles.css';

initApp();
createRoot(document.getElementById('root')!).render(<App />);
