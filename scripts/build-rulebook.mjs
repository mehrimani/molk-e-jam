import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const tokens = JSON.parse(fs.readFileSync(path.join(ROOT, 'packages/game-data/data/tokens.json'), 'utf8'));
const tiles = JSON.parse(fs.readFileSync(path.join(ROOT, 'packages/game-data/data/tiles.json'), 'utf8'));
const groups = JSON.parse(fs.readFileSync(path.join(ROOT, 'packages/game-data/data/color-groups.json'), 'utf8'));

const faDigits = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];
const toFa = (n) => String(n).replace(/\d/g, (d) => faDigits[Number(d)]);

const typeLabel = {
  go: 'گوشهٔ آغاز',
  property: 'سرزمین',
  railroad: 'راهِ شاهی',
  utility: 'منبعِ ایزدی',
  chance: 'پیکِ سروش',
  chest: 'گنج‌نامه و داد',
  tax: 'خراج و نذر',
  jail: 'گوشهٔ اسارت',
  free: 'گوشهٔ آرامش',
  go_jail: 'گوشهٔ کمینگاه'
};

const heroCardHtml = (t, idx) => `
  <article class="hero-card" style="--accent:${t.color}; --secondary:${t.secondaryColor || '#f3d27a'};">
    <div class="hc-inner">
      <div class="hc-art">
        <img src="../packages/assets/pack/${t.heroAssetKey}.webp" alt="${t.heroName}" onerror="this.style.display='none'; this.nextElementSibling.style.display='flex';" />
        <div class="hc-fallback" style="display:none;"><span>${t.symbol}</span><strong>${t.heroName}</strong></div>
        <span class="hc-corner tl"></span><span class="hc-corner tr"></span>
        <span class="hc-corner bl"></span><span class="hc-corner br"></span>
        <div class="hc-motif">❖ ${t.motifName || 'تذهیبِ کیانی'} ❖</div>
      </div>
      <div class="hc-ribbon">
        <div class="hc-diamond"><span></span></div>
        <div class="hc-medallion">
          <img src="../packages/assets/pack/token_${t.id}.webp" alt="${t.name}" onerror="this.style.display='none'; this.nextElementSibling.style.display='block';" />
          <span class="hc-med-sym" style="display:none;">${t.symbol}</span>
        </div>
      </div>
      <div class="hc-body">
        <div class="hc-rail">
          <span class="hc-badge">${(t.badgeIcons && t.badgeIcons[0]) || t.symbol}</span>
          <span class="hc-badge">${(t.badgeIcons && t.badgeIcons[1]) || '✦'}</span>
        </div>
        <div class="hc-info">
          <h4>${t.heroName}</h4>
          <div class="hc-role"><span>✦ ✦ ✦</span> | ${t.heroTitle}</div>
          <div class="hc-power">
            <strong>فَرّهٔ ویژه — ${t.powerName}:</strong> ${t.powerDesc}
          </div>
          <p class="hc-story"><strong>داستان:</strong> ${t.heroStory}</p>
          <p class="hc-why"><strong>چرایی انتخاب «${t.name}»:</strong> ${t.whyThisToken}</p>
        </div>
      </div>
      <div class="hc-footer">مُلکِ جَم • مهره: ${t.name} • ${toFa(idx + 1)}/${toFa(tokens.length)}</div>
    </div>
  </article>
`;

const atlasRowHtml = (tile) => {
  const g = tile.group ? groups[tile.group] : null;
  const badgeBg = g ? g.color : '#1e324e';
  const badgeFg = g ? g.textColor : '#f4efe4';
  const badgeText = g ? g.name : typeLabel[tile.type] || tile.type;
  const priceText = tile.price ? `${toFa(tile.price)} زر` : tile.amount ? `خراج ${toFa(tile.amount)} زر` : '—';
  return `
    <tr>
      <td style="width:6%; text-align:center; font-weight:800;">${toFa(tile.id)}</td>
      <td style="width:19%;"><strong>${tile.name}</strong><br/><span class="atlas-pill" style="background:${badgeBg};color:${badgeFg};">${badgeText}</span></td>
      <td style="width:10%; font-weight:700; color:#7c2020;">${priceText}</td>
      <td>
        <div>${tile.lore}</div>
        <div class="atlas-why"><strong>چرایی انتخاب:</strong> ${tile.whySelected || ''}</div>
      </td>
    </tr>
  `;
};

const htmlPath = path.join(ROOT, 'docs/rulebook-print.html');
let html = fs.readFileSync(htmlPath, 'utf8');

// Remove previous generated pages 5-8 if re-running
html = html.replace(/<!-- GENERATED_HEROES_AND_ATLAS_START -->[\s\S]*<!-- GENERATED_HEROES_AND_ATLAS_END -->\s*/g, '');
html = html.replace(/\/\* GENERATED_CARD_CSS_START \*\/[\s\S]*\/\* GENERATED_CARD_CSS_END \*\//g, '');

// Update page 4 title & table to reflect 10 tokens
html = html.replace('۳. فَرّهٔ ویژهٔ ۸ مهره، درفشِ صلح و شرایط پیروزی', '۳. فَرّهٔ ویژهٔ ۱۰ مهره، درفشِ صلح و شرایط پیروزی');
const tokenTableRows = tokens
  .map(
    (t) =>
      `        <tr><td>${t.symbol} <strong>${t.name}</strong> (${t.heroName})</td><td>${t.powerName}</td><td>${t.powerDesc}</td></tr>`
  )
  .join('\n');
html = html.replace(
  /<tbody>[\s\S]*?<tr><td>👑 <strong>تاجِ کیانی<\/strong><\/td>[\s\S]*?<\/tbody>/,
  `<tbody>\n${tokenTableRows}\n      </tbody>`
);

const extraCss = `/* GENERATED_CARD_CSS_START */
    .hero-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 4.5mm;
      margin-top: 2mm;
    }
    .hero-card {
      border-radius: 10px;
      border: 1.8px solid var(--accent);
      background: #0e1420;
      color: #f4efe4;
      overflow: hidden;
      break-inside: avoid;
      box-shadow: 0 4px 12px rgba(0,0,0,0.22);
    }
    .hc-inner {
      border: 1px solid rgba(212,168,67,0.35);
      border-radius: 8px;
      overflow: hidden;
    }
    .hc-art {
      position: relative;
      height: 36mm;
      background: #132036;
      overflow: hidden;
    }
    .hc-art img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      object-position: center 20%;
    }
    .hc-fallback {
      width: 100%;
      height: 100%;
      align-items: center;
      justify-content: center;
      flex-direction: column;
      gap: 2mm;
      color: var(--secondary);
      font-size: 11pt;
    }
    .hc-fallback span { font-size: 22pt; }
    .hc-corner {
      position: absolute;
      width: 3.5mm;
      height: 3.5mm;
      border-color: var(--secondary);
      opacity: 0.85;
    }
    .hc-corner.tl { top: 2mm; left: 2mm; border-top: 1.5px solid var(--secondary); border-left: 1.5px solid var(--secondary); }
    .hc-corner.tr { top: 2mm; right: 2mm; border-top: 1.5px solid var(--secondary); border-right: 1.5px solid var(--secondary); }
    .hc-corner.bl { bottom: 3mm; left: 2mm; border-bottom: 1.5px solid var(--secondary); border-left: 1.5px solid var(--secondary); }
    .hc-corner.br { bottom: 3mm; right: 2mm; border-bottom: 1.5px solid var(--secondary); border-right: 1.5px solid var(--secondary); }
    .hc-motif {
      position: absolute;
      top: 1.8mm;
      left: 50%;
      transform: translateX(-50%);
      background: rgba(9,17,30,0.84);
      border: 1px solid var(--accent);
      color: var(--secondary);
      font-size: 6.5pt;
      font-weight: 800;
      padding: 0.5mm 2.5mm;
      border-radius: 99px;
      white-space: nowrap;
    }
    .hc-ribbon {
      position: relative;
      height: 2.2mm;
      background: var(--accent);
      display: flex;
      justify-content: center;
      align-items: center;
    }
    .hc-diamond {
      width: 3.5mm;
      height: 3.5mm;
      background: #0e1420;
      border: 1.5px solid var(--accent);
      transform: rotate(45deg);
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .hc-diamond span {
      width: 1.4mm;
      height: 1.4mm;
      background: var(--secondary);
      display: block;
    }
    .hc-medallion {
      position: absolute;
      right: 3mm;
      top: -6.5mm;
      width: 13mm;
      height: 13mm;
      border-radius: 50%;
      border: 2px solid var(--accent);
      background: #0e1420;
      overflow: hidden;
      display: flex;
      align-items: center;
      justify-content: center;
      box-shadow: 0 2px 6px rgba(0,0,0,0.5);
    }
    .hc-medallion img { width: 100%; height: 100%; object-fit: cover; }
    .hc-med-sym { font-size: 13pt; }
    .hc-body {
      display: flex;
      gap: 2.5mm;
      padding: 3mm 2.8mm 2mm;
      background: #101622;
    }
    .hc-rail {
      width: 12mm;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 1.8mm;
      padding-top: 4.5mm;
      flex-shrink: 0;
    }
    .hc-badge {
      width: 7.5mm;
      height: 7.5mm;
      border-radius: 50%;
      border: 1.3px solid var(--accent);
      background: #09111e;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 9pt;
    }
    .hc-info { flex: 1; }
    .hc-info h4 { font-size: 9.8pt; font-weight: 900; color: #f4efe4; line-height: 1.25; }
    .hc-role { font-size: 6.8pt; color: #cbd5e1; margin-bottom: 1.5mm; }
    .hc-role span { color: var(--secondary); }
    .hc-power {
      font-size: 7pt;
      line-height: 1.45;
      background: rgba(255,255,255,0.05);
      border-right: 2px solid var(--accent);
      padding: 1.2mm 2mm;
      border-radius: 4px;
      margin-bottom: 1.5mm;
      color: #f8fafc;
    }
    .hc-power strong { color: var(--secondary); }
    .hc-story, .hc-why {
      font-size: 6.5pt;
      line-height: 1.42;
      color: #cbd5e1;
      text-align: justify;
      margin-bottom: 0.8mm;
    }
    .hc-story strong, .hc-why strong { color: #f3d27a; }
    .hc-footer {
      border-top: 1px solid rgba(212,168,67,0.28);
      background: #0b111c;
      text-align: center;
      font-size: 6.3pt;
      color: #94a3b8;
      padding: 1.2mm;
    }
    .atlas-table td { font-size: 7.2pt; line-height: 1.42; padding: 1.25mm 1.8mm; vertical-align: top; }
    .atlas-table th { font-size: 7.8pt; padding: 1.6mm 2mm; }
    .atlas-pill {
      display: inline-block;
      font-size: 6.3pt;
      font-weight: 800;
      padding: 0.3mm 1.8mm;
      border-radius: 4px;
      margin-top: 0.6mm;
    }
    .atlas-why { color: #3f2f14; margin-top: 0.5mm; }
    /* GENERATED_CARD_CSS_END */`;

html = html.replace('</style>', `${extraCss}\n  </style>`);

const pagesHtml = `<!-- GENERATED_HEROES_AND_ATLAS_START -->
  <!-- PAGE 5: HERO CARDS 1-4 -->
  <section class="page">
    <h2 class="sec-title">۴. کارت‌های معرفی ۱۰ قهرمانِ شاهنامه و مهره‌هایشان (بخش نخست)</h2>
    <p style="margin-bottom:2mm;">هر قهرمان با مهرهٔ اصیل شاهنامه‌ای خود و تذهیب اختصاصی وارد میدان می‌شود. در پایین هر کارت، داستان اسطوره‌ای، چرایی انتخاب مهره و قابلیت «فَرّهٔ ویژه» درج شده است.</p>
    <div class="hero-grid">
      ${tokens.slice(0, 4).map((t, i) => heroCardHtml(t, i)).join('\n')}
    </div>
    <span class="page-num">صفحه ۵</span>
  </section>

  <!-- PAGE 6: HERO CARDS 5-8 -->
  <section class="page">
    <h2 class="sec-title">۴. کارت‌های معرفی ۱۰ قهرمانِ شاهنامه و مهره‌هایشان (بخش دوم)</h2>
    <div class="hero-grid">
      ${tokens.slice(4, 8).map((t, i) => heroCardHtml(t, i + 4)).join('\n')}
    </div>
    <span class="page-num">صفحه ۶</span>
  </section>

  <!-- PAGE 7: HERO CARDS 9-10 + ATLAS PART 1 -->
  <section class="page">
    <h2 class="sec-title">۴. بانوی سمنگان و سیاوشِ پاک‌نهاد + اطلس ۴۰ خانه (خانه‌های ۰ تا ۱۳)</h2>
    <div class="hero-grid" style="margin-bottom:3mm;">
      ${tokens.slice(8, 10).map((t, i) => heroCardHtml(t, i + 8)).join('\n')}
    </div>
    <h3 style="margin-top:2mm;">۵. اطلس کامل ۴۰ خانهٔ مُلکِ جَم (خانه‌های ۰ تا ۹)</h3>
    <table class="atlas-table">
      <thead><tr><th>#</th><th>نام خانه و اقلیم</th><th>ارزش</th><th>داستان شاهنامه‌ای و چرایی انتخاب</th></tr></thead>
      <tbody>
        ${tiles.slice(0, 10).map(atlasRowHtml).join('\n')}
      </tbody>
    </table>
    <span class="page-num">صفحه ۷</span>
  </section>

  <!-- PAGE 8: ATLAS PART 2 (TILES 10-24) -->
  <section class="page">
    <h2 class="sec-title">۵. اطلس کامل ۴۰ خانهٔ مُلکِ جَم (خانه‌های ۱۰ تا ۲۴)</h2>
    <table class="atlas-table">
      <thead><tr><th>#</th><th>نام خانه و اقلیم</th><th>ارزش</th><th>داستان شاهنامه‌ای و چرایی انتخاب</th></tr></thead>
      <tbody>
        ${tiles.slice(10, 25).map(atlasRowHtml).join('\n')}
      </tbody>
    </table>
    <span class="page-num">صفحه ۸</span>
  </section>

  <!-- PAGE 9: ATLAS PART 3 (TILES 25-39) -->
  <section class="page">
    <h2 class="sec-title">۵. اطلس کامل ۴۰ خانهٔ مُلکِ جَم (خانه‌های ۲۵ تا ۳۹)</h2>
    <table class="atlas-table">
      <thead><tr><th>#</th><th>نام خانه و اقلیم</th><th>ارزش</th><th>داستان شاهنامه‌ای و چرایی انتخاب</th></tr></thead>
      <tbody>
        ${tiles.slice(25, 40).map(atlasRowHtml).join('\n')}
      </tbody>
    </table>
    <span class="page-num">صفحه ۹</span>
  </section>
<!-- GENERATED_HEROES_AND_ATLAS_END -->`;

html = html.replace('</body>', `${pagesHtml}\n</body>`);
fs.writeFileSync(htmlPath, html, 'utf8');

// Also append/sync the complete 10 Heroes + 40-Tile Atlas to rulebook.md
const mdPath = path.join(ROOT, 'rulebook.md');
let md = fs.readFileSync(mdPath, 'utf8');
md = md.replace(/<!-- GENERATED_ENCYCLOPEDIA_START -->[\s\S]*<!-- GENERATED_ENCYCLOPEDIA_END -->/g, '').trimEnd();

const mdSection = `\n\n<!-- GENERATED_ENCYCLOPEDIA_START -->
---

## بخش پیوست ۱: معرفی کامل ۱۰ قهرمانِ شاهنامه، مهره‌ها و چرایی انتخاب هرکدام

${tokens
  .map(
    (t, i) => `### ${toFa(i + 1)}. ${t.heroName} — ${t.heroTitle} (${t.symbol} ${t.name})
- **مهره و نماد:** ${t.name} (${t.motifName || 'تذهیب کیانی'})
- **داستان اسطوره‌ای:** ${t.heroStory}
- **چرایی انتخاب این مهره:** ${t.whyThisToken}
- **فَرّهٔ ویژه (${t.powerName}):** ${t.powerDesc}`
  )
  .join('\n\n')}

---

## بخش پیوست ۲: اطلس کامل تمام ۴۰ خانهٔ مُلکِ جَم (معرفی و چرایی انتخاب)

| شماره | نام خانه | نوع / اقلیم | ارزش | داستان شاهنامه‌ای و چرایی انتخاب |
|---|---|---|---|---|
${tiles
  .map((tile) => {
    const g = tile.group ? groups[tile.group] : null;
    const cat = g ? g.name : typeLabel[tile.type] || tile.type;
    const price = tile.price ? `${toFa(tile.price)} زر` : tile.amount ? `خراج ${toFa(tile.amount)} زر` : '—';
    return `| ${toFa(tile.id)} | **${tile.name}** | ${cat} | ${price} | ${tile.lore} — **چرایی انتخاب:** ${tile.whySelected || ''} |`;
  })
  .join('\n')}
<!-- GENERATED_ENCYCLOPEDIA_END -->\n`;

fs.writeFileSync(mdPath, md + mdSection, 'utf8');
console.log('Generated 9-page print rulebook (docs/rulebook-print.html) and synced rulebook.md with 10 heroes + 40 tiles!');
