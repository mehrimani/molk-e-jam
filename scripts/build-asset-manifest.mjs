import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import sharp from 'sharp';

const packDir = path.resolve('packages', 'assets', 'pack');
const manifestPath = path.join(packDir, 'manifest.json');

// 1. Convert any JPG/PNG in packages/assets/pack to optimized WebP and remove original JPG/PNG
const rawFiles = fs.readdirSync(packDir).filter((f) => /\.(jpg|jpeg|png)$/i.test(f));
for (const file of rawFiles) {
  const srcPath = path.join(packDir, file);
  const webpName = file.replace(/\.[^.]+$/, '.webp');
  const destPath = path.join(packDir, webpName);
  const isCard = file.startsWith('card_');
  const isHero = file.startsWith('hero_');
  const resizeOpts = isCard || isHero ? { width: 768 } : { width: 768, height: 768, fit: 'cover' };

  await sharp(srcPath).resize(resizeOpts).webp({ quality: 84 }).toFile(destPath);
  fs.unlinkSync(srcPath);
}

// 2. Build SHA-256 manifest.json from all WebP files
const webpFiles = fs
  .readdirSync(packDir)
  .filter((f) => /\.webp$/i.test(f))
  .sort();

function inferCategory(file) {
  if (file.startsWith('hero_')) return 'hero';
  if (file.startsWith('board_')) return 'board';
  if (file.startsWith('token_')) return 'token';
  if (file.startsWith('card_')) return 'card';
  return 'tile';
}

const assets = webpFiles.map((file) => {
  const buf = fs.readFileSync(path.join(packDir, file));
  const sha256 = crypto.createHash('sha256').update(buf).digest('hex');
  return {
    key: file.replace(/\.[^.]+$/, ''),
    file,
    sha256,
    bytes: buf.length,
    category: inferCategory(file)
  };
});

const totalKB = Math.round(assets.reduce((acc, a) => acc + a.bytes, 0) / 1024);
const manifest = {
  version: '1.1.0',
  generatedAt: new Date().toISOString(),
  baseUrl: '/assets/pack',
  assets
};

fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2), 'utf8');
console.log(`Built WebP asset manifest: ${assets.length} illustrations (${totalKB} KB total) -> ${manifestPath}`);
