import { describe, expect, it } from 'vitest';
import { invitePreview, withPreview } from '../../src/preview';

describe('invite link preview', () => {
  const page = '<!DOCTYPE html><html><head><title>Bao</title></head><body><div id="root"></div></body></html>';

  it('names the challenger and the game, and points at the invite', () => {
    const p = invitePreview('https://bao-mancala.web.app', 'ABC123', { hostName: 'Amina', gameName: 'Kalah' });
    expect(p.title).toBe('Amina challenges you to Kalah!');
    expect(p.url).toBe('https://bao-mancala.web.app/join/ABC123');
    expect(p.image).toBe('https://bao-mancala.web.app/og-invite.png');
    expect(invitePreview('https://x', 'ABC123', null).title).toBe('You’re invited to play Bao!');
  });

  it('adds Open Graph tags to the page, escaped, and keeps the app', () => {
    const html = withPreview(page, invitePreview('https://x', 'C', { hostName: '<b>"Eve"</b>' }));
    expect(html).toContain('<meta property="og:title" content="&lt;b&gt;&quot;Eve&quot;&lt;/b&gt; challenges you to Bao!" />');
    expect(html).toContain('<meta property="og:image" content="https://x/og-invite.png" />');
    expect(html).toContain('<title>&lt;b&gt;');
    expect(html).toContain('<div id="root"></div>');
    expect(html).not.toContain('<b>"Eve"</b>');
  });
});
