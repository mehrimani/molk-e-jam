import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const MOBILE_ROOT = path.resolve(import.meta.dirname, '..');
const EXPECTED_FONTS = [
  'Vazirmatn-Regular.ttf',
  'Vazirmatn-Medium.ttf',
  'Vazirmatn-SemiBold.ttf',
  'Vazirmatn-Bold.ttf',
  'Vazirmatn-ExtraBold.ttf',
  'Vazirmatn-Black.ttf'
];
const EXPECTED_SOUNDS = ['dice.wav', 'coin.wav', 'drum.wav', 'victory.wav'];

test('all 6 Vazirmatn static TTF font files are bundled with valid TrueType headers and wired', () => {
  const fontsDir = path.join(MOBILE_ROOT, 'assets', 'fonts');
  const loaderSource = fs.readFileSync(path.join(MOBILE_ROOT, 'src', 'platform', 'fonts.ts'), 'utf8');

  for (const fileName of EXPECTED_FONTS) {
    const filePath = path.join(fontsDir, fileName);
    assert.ok(fs.existsSync(filePath), `Missing font file: ${fileName}`);
    const bytes = fs.readFileSync(filePath);
    assert.ok(bytes.length > 50_000, `Font file unexpectedly small: ${fileName}`);
    const header = bytes.subarray(0, 4).toString('hex').toUpperCase();
    assert.equal(header, '00010000', `Invalid TTF header for ${fileName}: ${header}`);
    assert.ok(loaderSource.includes(fileName), `Font ${fileName} is not registered in platform/fonts.ts`);
  }
});

test('all 4 game sound WAV files are bundled with valid RIFF/WAVE headers and wired', () => {
  const soundsDir = path.join(MOBILE_ROOT, 'assets', 'sounds');
  const soundSource = fs.readFileSync(path.join(MOBILE_ROOT, 'src', 'platform', 'sound.ts'), 'utf8');

  for (const fileName of EXPECTED_SOUNDS) {
    const filePath = path.join(soundsDir, fileName);
    assert.ok(fs.existsSync(filePath), `Missing sound file: ${fileName}`);
    const bytes = fs.readFileSync(filePath);
    assert.ok(bytes.length > 10_000, `Sound file unexpectedly small: ${fileName}`);
    assert.equal(bytes.subarray(0, 4).toString('ascii'), 'RIFF', `Missing RIFF header in ${fileName}`);
    assert.equal(bytes.subarray(8, 12).toString('ascii'), 'WAVE', `Missing WAVE header in ${fileName}`);
    assert.ok(soundSource.includes(fileName), `Sound ${fileName} is not registered in platform/sound.ts`);
  }
});
