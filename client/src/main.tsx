import { createRoot } from 'react-dom/client';
import { App } from './App';
import './styles.css';

declare const __BUILD__: string;

createRoot(document.getElementById('root')!).render(<App />);

// Numéro de version discret, pour vérifier qu'on voit bien le dernier déploiement
const tag = document.createElement('div');
tag.className = 'build-tag';
tag.textContent = `v ${__BUILD__}`;
document.body.appendChild(tag);
