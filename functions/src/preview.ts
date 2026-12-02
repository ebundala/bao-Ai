/** Link previews (WhatsApp, SMS, Telegram…): Open Graph tags put into the web app's page. */

export interface Preview {
  title: string;
  description: string;
  image: string;
  url: string;
}

const escape = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

/** The preview for an invite: names the challenger and the game when the invite says. */
export function invitePreview(origin: string, code: string, invite: { hostName?: string; gameName?: string } | null): Preview {
  const who = invite?.hostName?.trim();
  const game = invite?.gameName ?? 'Bao';
  return {
    title: who ? `${who} challenges you to ${game}!` : `You’re invited to play ${game}!`,
    description: 'Tap to join the game. Bao: board games from across Africa and beyond.',
    image: `${origin}/og-invite.png`,
    url: `${origin}/join/${code}`,
  };
}

/** The web app's page with the preview's tags (and title) added; the app itself loads as usual. */
export function withPreview(indexHtml: string, p: Preview): string {
  const tags = [
    `<meta property="og:type" content="website" />`,
    `<meta property="og:site_name" content="Bao" />`,
    `<meta property="og:title" content="${escape(p.title)}" />`,
    `<meta property="og:description" content="${escape(p.description)}" />`,
    `<meta property="og:image" content="${escape(p.image)}" />`,
    `<meta property="og:image:width" content="1200" />`,
    `<meta property="og:image:height" content="630" />`,
    `<meta property="og:url" content="${escape(p.url)}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="description" content="${escape(p.description)}" />`,
  ].join('\n    ');
  const titled = /<title>[^<]*<\/title>/i.test(indexHtml)
    ? indexHtml.replace(/<title>[^<]*<\/title>/i, `<title>${escape(p.title)}</title>`)
    : indexHtml.replace(/<head>/i, `<head>\n    <title>${escape(p.title)}</title>`);
  return titled.replace(/<head>/i, `<head>\n    ${tags}`);
}
