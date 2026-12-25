// The site without its data: the server asks for its access code first (main.ts).

import { createRoot } from 'react-dom/client';
import { KeyGate } from './components/KeyGate';

export const askKey = (root: HTMLElement) => createRoot(root).render(<KeyGate />);
