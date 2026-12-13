import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';
const mime = {
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.css': 'text/css',
  '.html': 'text/html',
  '.png': 'image/png',
};
const port = Number(process.argv[2] || 8080);
createServer(async (req, res) => {
  const path = req.url.split('?')[0];
  const file = path === '/' ? '/index.html' : path;
  if (
    !/^\/(?:index\.html|manifest\.json|(?:sw|precache)\.js|(?:vendor|js|icons|css)\/[\w.-]+\.(?:js|png|css))$/.test(
      file,
    )
  )
    return res.writeHead(404).end();
  try {
    const contents = await readFile('.' + file);
    res
      .writeHead(200, { 'Content-Type': mime[extname(file)], 'Cache-Control': 'no-cache' })
      .end(contents);
  } catch {
    res.writeHead(404).end();
  }
}).listen(port, '0.0.0.0', () => console.log(`Multi Manager on port ${port}`));
