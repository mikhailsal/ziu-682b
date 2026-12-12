// The entry of the service page stand.html (plan, section 7.6): the parts stand and the comparison
// sheets. It exists on the dev server and in the test build only (vite.config.ts, SERVICE_PAGES).
import { mountStand } from './view/index';
import './view/stand/stand.css';
import './view/stand/overlay/overlay.css';

const root = document.getElementById('stand');
if (root === null) {
  throw new Error('stand.html has no #stand element');
}
root.replaceChildren();
mountStand(root, window.location.search);
