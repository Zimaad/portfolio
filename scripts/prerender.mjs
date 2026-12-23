// Runs after both Vite builds. Writes every page as finished HTML, so search engines,
// AI assistants, and link previews can read it without running any JavaScript.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const dist = join(root, 'dist')
const serverBuild = join(root, 'dist-ssr')
const { render, renderHead, renderSitemap, pages, notFoundPage } =
  await import(pathToFileURL(join(serverBuild, 'entry-server.js')).href)

const template = readFileSync(join(dist, 'index.html'), 'utf8')
const HEAD = /<!--seo:start-->[\s\S]*<!--seo:end-->/
const ROOT = '<div id="root"></div>'
if (!HEAD.test(template) || !template.includes(ROOT)) {
  throw new Error('index.html is missing the seo markers or the empty #root element')
}

function write(file, page) {
  // Replacement functions, because "$" in page text would be special in a plain string.
  const html = template
    .replace(HEAD, () => renderHead(page))
    .replace(ROOT, () => `<div id="root">${render(page.path)}</div>`)
  const target = join(dist, file)
  mkdirSync(dirname(target), { recursive: true })
  writeFileSync(target, html)
}

for (const page of pages) write(page.path === '/' ? 'index.html' : `${page.path.slice(1)}.html`, page)
write('404.html', notFoundPage)
writeFileSync(join(dist, 'sitemap.xml'), renderSitemap())
rmSync(serverBuild, { recursive: true, force: true })
console.log(`Prerendered ${pages.length} pages, 404.html and sitemap.xml`)
