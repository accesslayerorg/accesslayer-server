import {
   escapeHtml,
   generateDefaultImageSvg,
   generateNotFoundHtml,
   generateOgHtml,
   getCreatorPageUrl,
   getDefaultShareImageUrl,
   resolveShareImageUrl,
} from './share.service';

jest.mock('../../utils/prisma.utils', () => ({ prisma: {} }));
jest.mock('../../config', () => ({
   envConfig: {
      PUBLIC_SITE_URL: 'https://app.example.test/',
      BACKEND_URL: 'https://api.example.test',
   },
}));

const data = (overrides: Record<string, unknown> = {}) => ({
   handle: 'alice',
   displayName: 'Alice',
   bio: 'Hello',
   avatarUrl: 'https://cdn.example.test/alice.png',
   price: '12',
   holderCount: 3,
   priceBucket: '10',
   ...overrides,
});

describe('share page URLs', () => {
   it('builds links from the configured public site URL, not a fixed domain', () => {
      const html = generateOgHtml(data());
      expect(html).toContain('https://app.example.test/creators/alice');
      expect(html).not.toContain('accesslayer.com');
      expect(html).toContain(
         'content="0; url=https://app.example.test/creators/alice"'
      );
   });

   it('sets a canonical link and the matching og:url', () => {
      const html = generateOgHtml(data());
      expect(html).toContain(
         '<link rel="canonical" href="https://app.example.test/creators/alice">'
      );
      expect(html).toContain(
         '<meta property="og:url" content="https://app.example.test/creators/alice">'
      );
   });

   it('url-encodes handles with special characters', () => {
      expect(getCreatorPageUrl('a b/é?x=1')).toBe(
         'https://app.example.test/creators/a%20b%2F%C3%A9%3Fx%3D1'
      );
      const html = generateOgHtml(data({ handle: 'a b/<script>' }));
      expect(html).toContain('/creators/a%20b%2F%3Cscript%3E');
      expect(html).not.toContain('<script>');
   });
});

describe('share image URLs', () => {
   it('falls back to an absolute default image for a missing avatar', () => {
      const expected = 'https://api.example.test/share/default-image.svg';
      expect(getDefaultShareImageUrl()).toBe(expected);
      for (const avatar of [null, '', '   ']) {
         expect(resolveShareImageUrl(avatar)).toBe(expected);
      }
      const html = generateOgHtml(data({ avatarUrl: null }));
      expect(html).toContain(
         `<meta property="og:image" content="${expected}">`
      );
      expect(html).toContain(
         `<meta name="twitter:image" content="${expected}">`
      );
   });

   it('keeps absolute avatars and resolves relative ones to absolute URLs', () => {
      expect(resolveShareImageUrl('https://cdn.example.test/a.png')).toBe(
         'https://cdn.example.test/a.png'
      );
      expect(resolveShareImageUrl('/avatars/a.png')).toBe(
         'https://app.example.test/avatars/a.png'
      );
      expect(resolveShareImageUrl('avatars/a.png')).toBe(
         'https://app.example.test/avatars/a.png'
      );
   });

   it('serves a real default image document', () => {
      const svg = generateDefaultImageSvg();
      expect(svg.startsWith('<svg')).toBe(true);
      expect(svg).toContain('Access Layer');
   });

   it('never emits the old placeholder path', () => {
      const html =
         generateOgHtml(data({ avatarUrl: null })) + generateNotFoundHtml('x');
      expect(html).not.toContain('/placeholder-image.png');
   });
});

describe('not found share page', () => {
   it('uses the configured URLs and an absolute image', () => {
      const html = generateNotFoundHtml('nobody');
      expect(html).toContain('href="https://app.example.test/creators/nobody"');
      expect(html).toContain('content="0; url=https://app.example.test"');
      expect(html).toContain(
         'content="https://api.example.test/share/default-image.svg"'
      );
   });
});

describe('escapeHtml', () => {
   it('escapes markup and quotes', () => {
      expect(escapeHtml(`<a href="x">'&'</a>`)).toBe(
         '&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;'
      );
   });

   it('escapes the display name and bio in the page', () => {
      const html = generateOgHtml(
         data({ displayName: '<b>Al</b>', bio: 'say "hi" & bye' })
      );
      expect(html).toContain('content="&lt;b&gt;Al&lt;/b&gt;"');
      expect(html).toContain('content="say &quot;hi&quot; &amp; bye"');
   });
});
