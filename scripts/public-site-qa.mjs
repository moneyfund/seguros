import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.ACOS_QA_MODULES ? resolve(process.env.ACOS_QA_MODULES, 'playwright') : 'playwright');
const axePath = require.resolve(process.env.ACOS_QA_MODULES ? resolve(process.env.ACOS_QA_MODULES, 'axe-core') : 'axe-core');
const dist = resolve('dist');
const output = resolve('public-site-qa');
await mkdir(output, { recursive: true });
const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml', '.ttf': 'font/ttf', '.woff': 'font/woff', '.woff2': 'font/woff2' };
const server = createServer(async (req, res) => {
  try {
    const file = resolve(dist, '.' + new URL(req.url, 'http://localhost').pathname.replace(/\/$/, '/index.html'));
    if (!file.startsWith(dist + sep)) { res.writeHead(403).end(); return; }
    const body = await readFile(file);
    res.writeHead(200, { 'Content-Type': types[extname(file)] || 'application/octet-stream' }).end(body);
  } catch { res.writeHead(404).end(); }
});
await new Promise(done => server.listen(4173, '127.0.0.1', done));
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce', permissions: ['clipboard-read', 'clipboard-write'] });
const page = await context.newPage();
const results = [], runtimeErrors = [], accessibility = [];
page.on('pageerror', error => runtimeErrors.push(error.message));
const base = 'http://127.0.0.1:4173/';
const test = async (name, run) => { await run(); results.push({ name, status: 'PASS' }); console.log('PASS', name); };
const load = async (hash = '#/inicio') => {
  await page.goto(base + hash);
  await page.locator('.acos-public').waitFor();
  await page.locator('#acos-public-loader').waitFor({state:'hidden'});
  await page.evaluate(() => { document.querySelectorAll('img').forEach(img => { img.loading = 'eager'; }); });
  await page.waitForFunction(() => Array.from(document.querySelectorAll('.acos-public img')).every(img => img.complete && img.naturalWidth > 0));
  await page.evaluate(() => Promise.all(Array.from(document.querySelectorAll('.acos-public img')).map(img => img.decode())));
  await page.evaluate(() => document.fonts.ready);
};
try {
  await page.goto(base+'#/academy');await page.locator('.aa-site').waitFor();await page.locator('#acos-public-loader').waitFor({state:'hidden'});
  await test('Academy public route and interactive quiz',async()=>{
    assert.equal(await page.locator('.aa-track').count(),3);assert.ok(await page.locator('.aa-lesson').count()>=6);
    const cards=await page.locator('.aa-track,.aa-lesson,.aa-exam-card').evaluateAll(nodes=>nodes.map(el=>({radius:getComputedStyle(el).borderRadius,photo:getComputedStyle(el,'::before').backgroundImage})));
    for(const card of cards){assert.equal(card.radius,'0px');assert.match(card.photo,/https:\/\/images\.pexels\.com\/photos\/\d+\//);}
    const initialPhotos=await page.locator('.aa-track,.aa-exam-card,.aa-lesson').evaluateAll(nodes=>nodes.map(el=>getComputedStyle(el,'::before').backgroundImage));
    assert.ok(new Set(initialPhotos).size>=12,'Expected distinct photos for initial Academy cards');
    const cue=page.getByRole('button',{name:'Explorar rutas de aprendizaje',exact:true});
    assert.equal(await cue.locator('svg').count(),2);await cue.click();
    await page.waitForFunction(()=>{const top=document.querySelector('#aa-rutas').getBoundingClientRect().top;return top>=0&&top<160;});
    await page.locator('.aa-exams button').first().click();
    const picks=[1,2,0,1,2];for(let i=0;i<picks.length;i++){await page.locator('.aa-options button').nth(picks[i]).click();await page.locator('.aa-quiz .aa-button').click();}
    assert.match(await page.locator('.aa-score strong').innerText(),/5\/5/);
    await page.reload();await page.locator('.aa-exams').waitFor();assert.match(await page.locator('.aa-exams button').first().innerText(),/5\/5/);
    await page.setViewportSize({width:360,height:800});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    await page.screenshot({path:resolve(output,'academy-mobile.png'),fullPage:true});
    await page.setViewportSize({width:1440,height:1000});await page.screenshot({path:resolve(output,'academy-desktop.png'),fullPage:true});
    await page.evaluate(()=>localStorage.removeItem('acos-academy-progress-v1'));
  });
  await test('Public branded loading transition, route scope and reduced-motion exit',async()=>{
    const loadingContext=await browser.newContext({viewport:{width:1280,height:720},reducedMotion:'no-preference'});
    try{const p=await loadingContext.newPage();await p.route('**/assets/*.js',async route=>{await new Promise(r=>setTimeout(r,650));await route.continue();});
      await p.goto(base+'#/inicio',{waitUntil:'commit'});const loader=p.locator('#acos-public-loader');await loader.waitFor({state:'visible'});
      assert.equal(await loader.locator('#acos-loading-context').isVisible(),false);
      assert.doesNotMatch(await loader.innerText(),/CORREDURÍA DE SEGUROS Y FIANZAS/);
      assert.equal(await loader.locator('.acos-loading-atmosphere,.acos-loading-divider').count(),0);assert.match(await loader.innerText(),/¡Aseguramos tu futuro!/);assert.equal(await loader.locator('.acos-loading-status').count(),0);assert.match(await loader.locator('.acos-loading-slogan').evaluate(el=>getComputedStyle(el).fontFamily),/ACOS Loading Serif/);assert.equal(await loader.locator('.acos-loading-slogan').evaluate(el=>el.previousElementSibling.classList.contains('acos-loading-track')),true);assert.match(await loader.locator('img').getAttribute('src'),/acos-horizontal-negative\.svg/);
      await p.screenshot({path:resolve(output,'acos-loading.png')});
      await p.waitForFunction(()=>document.getElementById('acos-public-loader')?.classList.contains('acos-loading-exit'));
      const fade=await loader.evaluate(el=>({elapsed:performance.now()-Number(el.dataset.started),duration:getComputedStyle(el).transitionDuration,animation:getComputedStyle(el).animationName,animationDuration:getComputedStyle(el).animationDuration,visibility:getComputedStyle(el).visibility}));
      assert.ok(fade.elapsed>=1550,'Loader must hold for about 1.6 seconds before exit');assert.ok(/0\.9s/.test(fade.duration)||/0\.9s/.test(fade.animationDuration));assert.equal(fade.visibility,'visible');if(fade.animation==='acos-symbol-aperture')assert.match(fade.animationDuration,/0\.9s/);
      await p.waitForFunction(()=>document.getElementById('acos-public-loader')?.hidden===true);
      await p.locator('.ap-academy-link').first().click();await loader.waitFor({state:'visible'});assert.match(await loader.innerText(),/ACOS ACADEMY/);assert.equal(await loader.locator('#acos-loading-context').isVisible(),true);await loader.waitFor({state:'hidden'});
      await p.getByRole('link',{name:'Rutas',exact:true}).click();assert.equal(await loader.isVisible(),false);
      await p.goto(base+'#/acceso',{waitUntil:'commit'});await p.locator('#root').waitFor({state:'attached'});assert.equal(await loader.isVisible(),false);
    }finally{await loadingContext.close();}
  });
  await test('Academy cards reveal when scrolled into view',async()=>{
    const motion=await browser.newContext({viewport:{width:1280,height:720},reducedMotion:'no-preference'});
    try {const motionPage=await motion.newPage();await motionPage.goto(base+'#/academy');await motionPage.locator('.aa-site').waitFor();
      const last=motionPage.locator('.aa-lesson').last();
      await motionPage.waitForFunction(()=>document.querySelector('.aa-lessons .aa-lesson:last-child')?.classList.contains('aa-awaiting'));
      await last.scrollIntoViewIfNeeded();
      await motionPage.waitForFunction(()=>document.querySelector('.aa-lessons .aa-lesson:last-child')?.classList.contains('aa-arrived'));
      await motionPage.waitForFunction(()=>getComputedStyle(document.querySelector('.aa-lessons .aa-lesson:last-child')).opacity==='1');
    }finally{await motion.close();}
  });
  await load();
  await test('Production root renders the commercial website without login', async () => {
    await page.goto(base);
    await page.locator('.acos-public').waitFor();
    assert.equal(await page.locator('input[type=password]').count(), 0);
    await load();
  });
  await test('Public navigation starts at the top and does not expose enterprise entry points', async () => {
    assert.equal(await page.locator('.ap-topbar,.ap-mobile-enterprise,.ap-footer-access').count(),0);
    assert.equal(await page.getByRole('button',{name:'Acceso empresarial',exact:true}).count(),0);
    assert.ok(Math.abs(await page.locator('.ap-header').evaluate(el=>el.getBoundingClientRect().top))<2);
    await page.setViewportSize({width:390,height:844});
    await page.getByRole('button',{name:'Abrir menú',exact:true}).click();
    assert.equal(await page.getByRole('button',{name:'Acceso empresarial',exact:true}).count(),0);
    await page.keyboard.press('Escape');
    await page.setViewportSize({width:1440,height:1000});
  });
  await test('Photographs, seven personal products and the commercial heading render', async () => {
    assert.match(await page.locator('h1').innerText(), /Aseguramos/);
    assert.equal(await page.locator('.ap-product').count(), 7);
    assert.equal(await page.locator('.ap-shortcuts>button').count(), 6);
    assert.equal(await page.locator('a[href^="tel:"],a[href^="mailto:"],a[href*="wa.me"]').count(), 0);
  });
  await test('Gold shortcut hover is temporary and photographic hero has no ornamental animation',async()=>{
    const shortcut=page.locator('.ap-shortcuts>button').first();
    await shortcut.hover();
    assert.equal(await shortcut.evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(201, 156, 49)');
    assert.equal(await shortcut.evaluate(el=>getComputedStyle(el).color),'rgb(0, 25, 41)');
    await page.mouse.move(1,1);
    assert.equal(await shortcut.evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(255, 255, 255)');
    assert.equal(await page.locator('.ap-hero-atmosphere,.ap-hero-caption,.ap-hero-assurance').count(),0);
    assert.equal(await page.locator('.ap-hero h1 br,.ap-hero h1 span,.ap-catalog-hero h1 span').count(),0);
    assert.equal(await page.locator('.ap-hero h1').innerText(),'Aseguramos tu futuro.');
    await page.setViewportSize({width:390,height:844});
    const geometry=await page.locator('.ap-hero').evaluate(el=>{
      const photo=el.querySelector('.ap-hero-photo').getBoundingClientRect(),copy=el.querySelector('.ap-hero-content').getBoundingClientRect();
      return {photoBottom:photo.bottom,copyTop:copy.top,height:el.getBoundingClientRect().height};
    });
    assert.ok(geometry.photoBottom<=geometry.copyTop+1,'Mobile hero text should not cover the photograph');
    assert.ok(geometry.height<680,'Mobile hero should not have excess empty space');
    await page.setViewportSize({width:1440,height:1000});
  });
  await test('Official artwork, local fonts and navy brand identity are present', async () => {
    assert.match(await page.locator('.ap-brand img').getAttribute('src'), /acos-horizontal-negative\.svg$/);
    assert.match(await page.locator('.ap-footer-brand img').getAttribute('src'), /acos-primary\.svg$/);
    assert.match(await page.locator('link[rel=icon]').getAttribute('href'), /acos-symbol\.svg$/);
    assert.equal(await page.locator('.ap-header').evaluate(el => getComputedStyle(el).backgroundColor), 'rgb(0, 25, 41)');
    assert.equal(await page.locator('.ap-brand .acos-mark').evaluate(el=>getComputedStyle(el).backgroundColor), 'rgba(0, 0, 0, 0)');
    assert.ok(await page.locator('.ap-brand img').evaluate(el=>el.complete && el.naturalWidth>0));
    assert.match(await page.locator('h1').evaluate(el => getComputedStyle(el).fontFamily), /ACOS Poppins/);
    assert.equal(await page.evaluate(() => document.fonts.check('700 16px "ACOS Poppins"')), true);
    assert.equal(await page.locator('h1').evaluate(el=>getComputedStyle(el).fontWeight),'600');
    assert.equal(await page.locator('.ap-faq h2').evaluate(el=>getComputedStyle(el).fontWeight),'600');
    const logoGold='rgb(201, 156, 49)';
    assert.equal(await page.locator('.ap-hero h1').evaluate(el=>getComputedStyle(el).color),'rgb(255, 255, 255)');
    assert.equal(await page.locator('.ap-hero .ap-button-gold').evaluate(el=>getComputedStyle(el).backgroundColor),logoGold);
    assert.equal(await page.locator('.ap-nav-cta').evaluate(el=>getComputedStyle(el).backgroundColor),logoGold);
    assert.equal(await page.locator('.ap-nav>a[aria-current]').evaluate(el=>getComputedStyle(el,':after').backgroundColor),logoGold);
    assert.equal(await page.locator('.ap-nav .ap-academy-link').evaluate(el=>getComputedStyle(el).color),logoGold);
    assert.equal(await page.locator('.ap-faq h2').evaluate(el=>getComputedStyle(el).color),'rgb(0, 25, 41)');
    assert.equal(await page.locator('.ap-commercial-business h2').evaluate(el=>getComputedStyle(el).color),'rgb(255, 255, 255)');

  });
  await test('Insurer carousel has no pause button and preserves reduced-motion support', async()=>{
    assert.equal(await page.locator('.ap-insurers button').count(),0);
    assert.equal(await page.locator('.ap-insurers-track').evaluate(el=>getComputedStyle(el).animationName),'none');
    assert.ok(await page.locator('.ap-insurers-loop').first().locator('.ap-insurers-item').count()>0);
    const motion=await browser.newContext({viewport:{width:1440,height:1000},reducedMotion:'no-preference'});
    try{const p=await motion.newPage();await p.goto(base+'#/inicio');await p.locator('#acos-public-loader').waitFor({state:'hidden'});const track=p.locator('.ap-insurers-track');await track.waitFor({state:'attached'});assert.equal(await track.evaluate(el=>getComputedStyle(el).animationName),'ap-insurers-scroll');await p.locator('.ap-insurers-viewport').hover();assert.equal(await track.evaluate(el=>getComputedStyle(el).animationPlayState),'paused');await p.mouse.move(1,1);assert.equal(await track.evaluate(el=>getComputedStyle(el).animationPlayState),'running');}finally{await motion.close();}
  });
  await test('Only two redesigned commercial sections remain between insurers and FAQ', async()=>{
    const selectors=await page.locator('main').evaluate(el=>{const children=Array.from(el.children);const start=children.findIndex(n=>n.classList.contains('ap-insurers'));const end=children.findIndex(n=>n.classList.contains('ap-faq'));return {start,end,between:children.slice(start+1,end).map(n=>n.className)};});
    assert.ok(selectors.start>=0&&selectors.end>selectors.start);
    assert.equal(selectors.between.length,2);
    assert.ok(selectors.between[0].includes('ap-commercial-business'));
    assert.ok(selectors.between[1].includes('ap-commercial-advice'));
    assert.equal(await page.locator('.ap-commercial-business img,.ap-commercial-advice img').count(),2);
    assert.equal(await page.locator('.ap-digital,.ap-process,.ap-business,.ap-about').count(),0);
    await page.getByRole('link',{name:'Explorar seguros empresariales',exact:true}).click();
    await page.locator('#catalogo-empresas').waitFor();
    assert.equal(new URL(page.url()).hash,'#/seguros/empresas');
    assert.equal(await page.locator('#catalogo-empresas .ap-product').count(),13);
    await load();
  });
  for (const width of [1440, 1024, 768, 390, 320]) {
    await test('Responsive layout and accessibility at ' + width + ' px', async () => {
      await page.setViewportSize({ width, height: width < 600 ? 844 : 1000 });
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
      await page.screenshot({ path: resolve(output, 'home-' + width + '.png'), fullPage: true });
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), 'Horizontal page overflow');
      const clipped = await page.locator('.ap-button,.ap-shortcuts>button,.ap-product button,.ap-filters button').evaluateAll(elements => elements.filter(el => {
        if(el.closest('.ap-carousel-track')) return false;
        const rect = el.getBoundingClientRect();
        return rect.width > 0 && (rect.left < -1 || rect.right > innerWidth + 1);
      }).map(el => el.textContent));
      assert.deepEqual(clipped, [], 'Controls outside viewport');
      await page.addScriptTag({ path: axePath });
      const findings = await page.evaluate(async () => (await window.axe.run('.acos-public', { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] } })).violations);
      accessibility.push({ width, violations: findings.map(item => ({ id: item.id, impact: item.impact, description: item.description, nodes: item.nodes.map(node => ({ html: node.html, summary: node.failureSummary })) })) });
    });
  }
  await page.setViewportSize({ width: 1440, height: 1000 });
  await test('Product segments retain their active state and exact listings', async () => {
    await page.getByRole('button', { name: 'Empresas', exact: true }).click();
    assert.equal(await page.locator('.ap-product').count(), 13);
    assert.equal(await page.locator('.ap-product-agricola').count(), 1);
    await page.getByRole('button', { name: 'Personas', exact: true }).click();
    assert.equal(await page.locator('.ap-product').count(), 7);
    assert.equal(await page.locator('.ap-product-agricola').count(), 0);
  });
  await test('Every product opens its details and a consultation for that product', async () => {
    for (const id of ['vida', 'vehiculos', 'salud', 'hogar', 'soa', 'viajes', 'accidentes']) {
      await page.locator('.ap-product-' + id + ' button').click();
      await page.locator('dialog[open]').waitFor();
      assert.equal(await page.locator('.ap-detail-layout li').count(), 3);
      if (id === 'vida') await page.screenshot({ path: resolve(output, 'product-details.png') });
      await page.locator('dialog').getByRole('button', { name: 'Solicitar asesoría' }).click();
      await page.locator('#ap-interest').waitFor();
      assert.equal(await page.locator('#ap-interest').inputValue(), id);
      assert.match(await page.locator('.ap-dialog-note').innerText(), /No se envía ni se guarda/);
      assert.equal(await page.evaluate(() => document.body.style.overflow), 'hidden');
      await page.keyboard.press('Escape');
      assert.equal(await page.locator('dialog').count(), 0);
      assert.notEqual(await page.evaluate(() => document.body.style.overflow), 'hidden');
    }
  });
  await test('Clipboard success, topic change and failure all produce accurate feedback', async () => {
    await page.locator('.ap-nav-cta').click();
    await page.getByRole('button', { name: 'Copiar consulta' }).click();
    assert.match(await page.evaluate(() => navigator.clipboard.readText()), /Hola, ACOS/);
    assert.match(await page.locator('dialog .ap-copy-status').innerText(), /Copiado/);
    await page.locator('#ap-interest').selectOption('hogar');
    assert.match(await page.locator('#ap-message').inputValue(), /hogar/);
    assert.equal(await page.locator('dialog .ap-copy-status').innerText(), '');
    await page.evaluate(() => { navigator.clipboard.writeText = async () => { throw new Error('denied'); }; });
    await page.getByRole('button', { name: 'Copiar consulta' }).click();
    assert.match(await page.locator('dialog .ap-copy-status').innerText(), /manualmente/);
    await page.keyboard.press('Escape');
    assert.equal(await page.evaluate(() => document.activeElement.classList.contains('ap-nav-cta')), true);
  });
  await test('FAQ disclosure and privacy dialog work by keyboard', async () => {
    await page.locator('.ap-questions summary').first().focus();
    await page.keyboard.press('Enter');
    assert.equal(await page.locator('.ap-questions details').first().getAttribute('open'), '');
    await page.getByRole('button', { name: 'Aviso de privacidad', exact: true }).click();
    assert.match(await page.locator('dialog').innerText(), /Aviso de privacidad/);
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('dialog').count(), 0);
  });
  await test('Mobile menu isolates the page, closes with Escape and navigates', async () => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    await page.getByRole('button', { name: 'Abrir menú', exact: true }).click();
    assert.equal(await page.locator('.ap-menu-toggle').getAttribute('aria-expanded'), 'true');
    assert.equal(await page.locator('main').getAttribute('inert'), '');
    await page.screenshot({ path: resolve(output, 'mobile-menu.png') });
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('.ap-menu-toggle').getAttribute('aria-expanded'), 'false');
    await page.getByRole('button', { name: 'Abrir menú', exact: true }).click();
    await page.locator('.ap-nav').getByRole('link', { name: 'Nuestros seguros', exact: true }).click();
    assert.equal(new URL(page.url()).hash, '#/seguros');
    await page.locator('.ap-catalog-page').waitFor();
    assert.equal(await page.locator('#catalogo-personas .ap-product').count(),7);
    assert.equal(await page.locator('#catalogo-empresas .ap-product').count(),13);
    assert.equal(await page.locator('.ap-menu-toggle').getAttribute('aria-expanded'), 'false');
    await page.locator('.ap-product-salud button').click();
    await page.screenshot({ path: resolve(output, 'mobile-details.png') });
    await page.keyboard.press('Escape');
  });
  await test('Canonical and legacy public routes still render the public website', async () => {
    for (const hash of ['#/inicio', '#/web', '#/seguros', '#/inicio/nosotros', '#/inicio/soluciones', '#/inicio/empresas', '#/inicio/proceso', '#/inicio/contacto', '#inicio', '#servicios', '#filosofia', '#proceso', '#contacto']) {
      await page.goto(base + hash);
      await page.locator('.acos-public').waitFor();
    }
  });
  await test('All existing private routes retain the unauthenticated access gate', async () => {
    for (const hash of ['#/acceso', '#/registro', '#/direccion/solicitudes', '#/mi-panel', '#/demo', '#/dashboard', '#/admin']) {
      await page.goto(base + hash);
      await page.locator('input[type=password]').waitFor();
      assert.equal(await page.locator('.acos-public').count(), 0);
      if (['#/demo', '#/dashboard'].includes(hash)) {
        await page.waitForFunction(()=>window.location.hash==='#/acceso');
        assert.equal(await page.locator('.acos-admin-guard').count(), 0);
      }
      if (hash === '#/admin') {
        await page.waitForFunction(()=>window.location.hash==='#/direccion');
      }
      if (hash === '#/admin' || hash.startsWith('#/direccion')) {
        await page.locator('.acos-admin-guard').waitFor();
        assert.match(await page.locator('.acos-admin-guard').innerText(), /Acceso exclusivo de Dirección/);
      }
    }
    await page.goto(base + '#/inicio');
    await page.locator('.acos-public').waitFor();
  });
  await test('No uncaught browser errors', async () => assert.deepEqual(runtimeErrors, []));
  // Keep complete axe evidence even when an issue fails the build.
  await writeFile(resolve(output, 'accessibility.json'), JSON.stringify(accessibility, null, 2));
  await test('No WCAG A/AA issues detected by axe', async () => {
    assert.equal(accessibility.flatMap(result => result.violations).length, 0, JSON.stringify(accessibility.filter(result => result.violations.length > 0)));
  });
} catch (error) {
  results.push({ status: 'FAIL', message: error.message });
  await page.screenshot({ path: resolve(output, 'failure.png'), fullPage: true }).catch(() => {});
  console.error(error);
  process.exitCode = 1;
} finally {
  await writeFile(resolve(output, 'results.json'), JSON.stringify({ results, runtimeErrors, accessibility }, null, 2));
  await browser.close();
  await new Promise(done => server.close(done));
}
