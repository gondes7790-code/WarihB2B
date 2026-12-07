import { hydrateRoot } from 'react-dom/client';
import { App } from './App';

const root = document.getElementById('root');
if (!root) throw new Error('WarihKarya root element not found.');
hydrateRoot(root, <App pathname={window.location.pathname} />);
