import { defineConfig, type Plugin } from 'vite'
import { svelte } from '@sveltejs/vite-plugin-svelte'
import tailwindcss from '@tailwindcss/vite'

// Public URL of the deployed site, used for the canonical link, social cards,
// structured data, robots.txt and sitemap.xml.
// To move to a new domain, either change the default below or set SITE_URL in
// the Vercel project's environment variables (e.g. SITE_URL=https://keyarc.app).
const SITE_URL = (process.env.SITE_URL || 'https://keyarc.eu').replace(/\/+$/, '')

/**
 * Replaces %SITE_URL% in index.html and emits robots.txt and sitemap.xml at
 * build time, so every absolute URL comes from the single SITE_URL above.
 */
function siteUrlPlugin(): Plugin {
  return {
    name: 'keyarc-site-url',
    transformIndexHtml(html) {
      return html.replaceAll('%SITE_URL%', SITE_URL)
    },
    generateBundle() {
      const today = new Date().toISOString().slice(0, 10)
      this.emitFile({
        type: 'asset',
        fileName: 'robots.txt',
        source: `User-agent: *\nAllow: /\n\nSitemap: ${SITE_URL}/sitemap.xml\n`,
      })
      this.emitFile({
        type: 'asset',
        fileName: 'sitemap.xml',
        source:
          '<?xml version="1.0" encoding="UTF-8"?>\n' +
          '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
          `  <url>\n    <loc>${SITE_URL}/</loc>\n    <lastmod>${today}</lastmod>\n  </url>\n` +
          '</urlset>\n',
      })
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    siteUrlPlugin(),
    tailwindcss(),
    svelte()
  ]
})
