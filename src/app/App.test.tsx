// Vitest smoke test of the application frame (task 0.4): it renders without a browser.
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { App } from './index';

describe('App', () => {
  it('renders the title, the scene canvas and the build version', () => {
    const html = renderToString(<App />);
    expect(html).toContain('ЗиУ-682Б');
    expect(html).toContain('<canvas');
    expect(html).toContain('Версия сборки');
  });
});
