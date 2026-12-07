import { renderToString } from 'react-dom/server';
import { App } from './App';
import { PAGES, ROUTES, normalizePath, pageFor } from './data';
import { SITE_ORIGIN } from './site';

export { SITE_ORIGIN };
export { PAGES, ROUTES, normalizePath, pageFor };
export { LAST_REVIEWED_ISO } from './data';

export function renderPage(pathname: string) {
  return renderToString(<App pathname={normalizePath(pathname)} />);
}
