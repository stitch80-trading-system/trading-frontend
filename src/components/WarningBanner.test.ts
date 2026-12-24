import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { WARNING_TEXT, WARNING_URL, WarningBanner } from './WarningBanner';

describe('WarningBanner', () => {
  const html = renderToStaticMarkup(createElement(WarningBanner));

  it('is a labelled note carrying the warning', () => {
    expect(html).toContain('role="note"');
    expect(html).toContain('aria-label="Project warning"');
    expect(html).toContain(WARNING_TEXT);
  });

  it('links to the case study in a new tab', () => {
    expect(html).toContain(`href="${WARNING_URL}"`);
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer"');
  });
});
