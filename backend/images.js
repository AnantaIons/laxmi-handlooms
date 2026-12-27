const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const sharp = require('sharp');
sharp.cache(false); // Do not retain upload file handles on Windows.
const publicDir = path.join(__dirname, '../public');
const widths = [240, 480, 800, 1200];
const pending = new Map();
const contentKeys = new Map();
// Name variants after the photograph's contents, not its file date, so the names survive copying, unzipping and git clone.
async function contentKey(source, stat) {
  const version = stat.size + ':' + stat.mtimeMs, known = contentKeys.get(source);
  if (known?.version === version) return known.key;
  const key = crypto.createHash('sha256').update(await fs.readFile(source)).digest('hex').slice(0, 24);
  contentKeys.set(source, { version, key });
  return key;
}
async function variants(src) {
  if (!/^images\/[a-zA-Z0-9_/-]+\.(png|jpe?g|webp)$/.test(src) || src.includes('..')) throw new Error('Invalid image path');
  const source = path.join(publicDir, src), stat = await fs.stat(source);
  const key = await contentKey(source, stat);
  if (pending.has(key)) return pending.get(key);
  const job = (async () => {
    const metadata = await sharp(source, { limitInputPixels: 40000000 }).metadata();
    const directory = path.join(publicDir, 'images/optimized');
    await fs.mkdir(directory, { recursive: true });
    const sizes = [];
    for (const width of widths) {
      const file = `images/optimized/${key}-${width}.webp`, target = path.join(publicDir, file);
      try { await fs.access(target); } catch {
        await sharp(source, { limitInputPixels: 40000000 }).rotate().resize({ width, withoutEnlargement: true }).webp({ quality: 78, effort: 4 }).toFile(target);
      }
      sizes.push({ src: file, width: Math.min(width, metadata.autoOrient?.width || metadata.width) });
    }
    return { sizes: sizes.filter((s, i, all) => all.findIndex(v => v.width === s.width) === i), width: metadata.autoOrient?.width || metadata.width, height: metadata.autoOrient?.height || metadata.height };
  })();
  pending.set(key, job);
  try { const result=await job;if(pending.size>1000)pending.delete(pending.keys().next().value);return result; } catch(error) { pending.delete(key);throw error; }
}
module.exports = { variants };
