import { defineConfig, loadEnv } from 'vite';
import { fileURLToPath, URL } from 'node:url';
import { resolve } from 'node:path';
import C from './src/js/company.js';

const root = fileURLToPath(new URL('.', import.meta.url));

const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[c]));

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');

  // VITE_SITE_URL = domain aktif (prioritas utama, diisi di .env / dashboard).
  // CF_PAGES_URL = fallback otomatis dari Cloudflare Pages bila VITE_SITE_URL dikosongkan.
  const site = (
    env.VITE_SITE_URL ||
    process.env.CF_PAGES_URL ||
    'https://company-profile.pages.dev/'
  ).replace(/\/+$/, '');

  const pixelId = env.VITE_META_PIXEL_ID || '';
  const pixelNoscript = pixelId
    ? `<noscript><img height="1" width="1" style="display:none" src="https://www.facebook.com/tr?id=${escapeHtml(pixelId)}&ev=PageView&noscript=1" alt=""></noscript>`
    : '';

  const areas = (C.areaServed || []).map((a) => a.name || a);
  const areaLabel = areas.slice(0, 2).join(' & ');
  const title = areaLabel ? `${C.name} | Kontraktor ${areaLabel}` : `${C.name} | ${C.tagline}`;
  const description = `${C.description} Konsultasi via WhatsApp.`;
  const twitterDescription = `${C.description} Konsultasi via WhatsApp ${C.phone}.`;
  const ogImageAlt = `${C.name} — ${C.industry}`;
  const telephone = `+${String(C.whatsapp).replace(/\D/g, '')}`;

  const services = C.services.map((s, i) => ({
    '@type': 'Service',
    position: i + 1,
    name: s.title,
    description: s.text,
    provider: { '@id': `${site}/#company` }
  }));

  const graph = [
    {
      '@type': 'WebSite',
      '@id': `${site}/#website`,
      url: `${site}/`,
      name: C.name,
      inLanguage: 'id-ID',
      publisher: { '@id': `${site}/#company` }
    },
    {
      '@type': 'GeneralContractor',
      '@id': `${site}/#company`,
      name: C.name,
      url: `${site}/`,
      image: `${site}/og-image.png`,
      description: C.description,
      slogan: C.tagline,
      telephone,
      address: {
        '@type': 'PostalAddress',
        ...(C.addressStructured || {})
      },
      areaServed: (C.areaServed || []).map((a) => ({
        '@type': a.type || 'City',
        name: a.name || a
      })),
      sameAs: Object.values(C.social || {}).filter(Boolean),
      contactPoint: {
        '@type': 'ContactPoint',
        telephone,
        contactType: 'sales',
        availableLanguage: 'id'
      },
      ...(C.founded ? { foundingDate: C.founded } : {})
    },
    {
      '@type': 'ItemList',
      '@id': `${site}/#services`,
      itemListElement: services
    }
  ];

  const jsonLd = JSON.stringify({
    '@context': 'https://schema.org',
    '@graph': graph
  }).replace(/</g, '\\u003c');

  const buildDate = new Date().toISOString().slice(0, 10);
  const robots = `User-agent: *\nAllow: /\nSitemap: ${site}/sitemap.xml\n`;
  const sitemap = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url><loc>${site}/</loc><lastmod>${buildDate}</lastmod><changefreq>monthly</changefreq><priority>1.0</priority></url>\n  <url><loc>${site}/privacy.html</loc><lastmod>${buildDate}</lastmod><changefreq>yearly</changefreq><priority>0.3</priority></url>\n</urlset>\n`;

  const replacements = [
    ['__SITE_URL__', `${site}/`],
    ['__META_PIXEL_NOSCRIPT__', pixelNoscript],
    ['__SEO_TITLE__', escapeHtml(title)],
    ['__SEO_NAME__', escapeHtml(C.name)],
    ['__SEO_DESCRIPTION__', escapeHtml(description)],
    ['__TWITTER_DESCRIPTION__', escapeHtml(twitterDescription)],
    ['__OG_IMAGE_ALT__', escapeHtml(ogImageAlt)],
    ['__JSON_LD__', jsonLd]
  ];

  return {
    build: {
      target: 'es2020',
      cssMinify: true,
      rollupOptions: {
        input: {
          main: resolve(root, 'index.html'),
          privacy: resolve(root, 'privacy.html')
        }
      }
    },
    plugins: [{
      name: 'seo-files',
      transformIndexHtml(html) {
        return replacements.reduce(
          (out, [token, value]) => out.split(token).join(value),
          html
        );
      },
      configureServer(server) {
        server.middlewares.use((req, res, next) => {
          if (req.url === '/robots.txt' || req.url === '/sitemap.xml') {
            const xml = req.url === '/sitemap.xml';
            res.setHeader('Content-Type', xml ? 'application/xml' : 'text/plain; charset=utf-8');
            res.end(xml ? sitemap : robots);
            return;
          }
          next();
        });
      },
      generateBundle() {
        this.emitFile({ type: 'asset', fileName: 'robots.txt', source: robots });
        this.emitFile({ type: 'asset', fileName: 'sitemap.xml', source: sitemap });
      }
    }]
  };
});
