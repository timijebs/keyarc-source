// Renders the social share image and the Apple touch icon into public/.
// Usage: node scripts/social/render.mjs   (needs Playwright with Chromium installed)
import { chromium } from 'playwright'
import { fileURLToPath, pathToFileURL } from 'node:url'
import path from 'node:path'
import { readFileSync } from 'node:fs'

const here = path.dirname(fileURLToPath(import.meta.url))
const pub = path.resolve(here, '../../public')
const browser = await chromium.launch()

const og = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 })
await og.goto(pathToFileURL(path.join(here, 'og-card.html')).href, { waitUntil: 'networkidle' })
await og.screenshot({ path: path.join(pub, 'og-image.png') })

const icon = await browser.newPage({ viewport: { width: 180, height: 180 }, deviceScaleFactor: 1 })
// Full-bleed square: iOS rounds the corners itself.
await icon.setContent(`<body style="margin:0;background:#1b1e25;height:180px">
  ${readFileSync(path.join(pub, 'favicon.svg'), 'utf8').replace('width="32" height="32"', 'width="180" height="180"').replace('rx="8"', 'rx="0"')}</body>`)
await icon.waitForLoadState('networkidle')
await icon.screenshot({ path: path.join(pub, 'apple-touch-icon.png') })

await browser.close()
console.log('Wrote public/og-image.png and public/apple-touch-icon.png')
