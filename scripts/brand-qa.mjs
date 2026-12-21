import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require(resolve(process.env.ACOS_QA_MODULES, 'playwright'));
const axePath = require.resolve(resolve(process.env.ACOS_QA_MODULES, 'axe-core'));
const fixture = resolve('tests/brand/rendered'), assets = resolve('public'), dist = resolve('dist'), output = resolve('brand-qa');
await mkdir(output, { recursive:true });
const mime = {'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png','.svg':'image/svg+xml','.webp':'image/webp','.woff':'font/woff','.woff2':'font/woff2'};
const server = createServer(async (req,res) => {
  const pathname = new URL(req.url, 'http://localhost').pathname;
  const root = pathname.startsWith('/built/') ? dist : pathname.startsWith('/fonts/') || pathname.startsWith('/brand/') || /^\/[^/]+\.(png|webp|svg)$/.test(pathname) ? assets : fixture;
  const relative = pathname.startsWith('/built/') ? pathname.slice(6) : pathname;
  const file = resolve(root, '.' + (relative === '/' ? '/index.html' : relative));
  if (!file.startsWith(root + sep)) { res.writeHead(403).end(); return; }
  try { res.writeHead(200, {'Content-Type':mime[extname(file)] || 'application/octet-stream'}).end(await readFile(file)); }
  catch { res.writeHead(404).end(); }
});
await new Promise(done => server.listen(4176, '127.0.0.1', done));
const browser = await chromium.launch({ headless:true });
const page = await browser.newPage({ viewport:{width:1440,height:1000}, reducedMotion:'reduce' });
const errors = [], results = [], contrast = [];
page.on('pageerror', e => errors.push(e.message));
// The private fixture must never access a real backend.
await page.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort());
// Only simulated API responses here; the production gateway is tested separately.
await page.route('**/api/acos-mail',async route=>{
 const data=route.request().postDataJSON();
 const profile=new URL(page.url()).searchParams.get('profile');
 if(data.action==='status')return route.fulfill({json:{enabled:false,domain:'',admin:profile==='admin',mailboxes:[]}});
 if(data.action==='audit'&&profile==='admin')return route.fulfill({json:{entries:[]}});
 return route.fulfill({status:403,json:{error:'Operación no habilitada en la prueba.'}});
});
const base = 'http://127.0.0.1:4176/';
const ready = async () => {
  await page.locator('.live-shell').waitFor();
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(() => Promise.all(Array.from(document.querySelectorAll('img')).map(img => img.decode())));
};
const check = async (name, fn) => { await fn(); results.push({name,status:'PASS'}); console.log('PASS',name); };
const audit = async name => {
  await page.addScriptTag({path:axePath});
  const findings = await page.evaluate(async () => (await window.axe.run({runOnly:{type:'rule',values:['color-contrast']}})).violations);
  contrast.push({name,violations:findings.map(v=>({id:v.id,nodes:v.nodes.map(n=>({html:n.html,summary:n.failureSummary}))}))});
};
try {
  for (const profile of ['admin','agent']) {
    await page.goto(base + '?profile=' + profile + '#/mi-panel');
    await ready();
    await check(profile + ': role-specific menu and official brand render', async () => {
      assert.equal(await page.locator('.acos-sidebar-brand img').getAttribute('src'), '/brand/acos-horizontal-negative.svg');
      assert.equal(await page.locator('.sidebar .workspace-profile,.sidebar .workspace-title,.sidebar .live-environment,.sidebar .acos-sidebar-brand>span').count(),0);
      assert.ok(await page.locator('.sidebar-nav button').count()>0);
      assert.equal(await page.locator('.sidebar').evaluate(el=>getComputedStyle(el).backgroundColor), 'rgb(0, 25, 41)');
      assert.match(await page.locator('h1').evaluate(el=>getComputedStyle(el).fontFamily), /ACOS Poppins/);
      assert.equal(await page.getByRole('button',{name:'Solicitudes de personal',exact:true}).count(),0);
      if(profile==='admin'){const nav=page.locator('.sidebar-nav');assert.equal(await nav.locator('.ac-admin-nav-toggle').count(),5);assert.equal(await nav.locator('.ac-admin-nav-toggle[aria-expanded=true]').count(),0);await nav.getByRole('button',{name:'Equipo y accesos',exact:true}).click();assert.equal(await nav.getByRole('button',{name:'Solicitudes de personal',exact:true}).count(),1);await nav.getByRole('button',{name:'Finanzas y administración',exact:true}).click();assert.equal(await nav.getByRole('button',{name:'Papelera',exact:true}).count(),1);assert.equal(await nav.getByRole('button',{name:'Solicitudes de personal',exact:true}).count(),1);assert.equal(await nav.locator('.ac-admin-nav-toggle[aria-expanded=true]').count(),2);for(const name of ['Clientes y ventas','Pólizas y documentos','Comunicación y formación'])await nav.getByRole('button',{name,exact:true}).click();assert.equal(await nav.locator('.ac-admin-nav-toggle[aria-expanded=true]').count(),5);for(const name of ['Clientes y ventas','Pólizas y documentos','Comunicación y formación','Finanzas y administración','Equipo y accesos'])await nav.getByRole('button',{name,exact:true}).click();assert.equal(await nav.locator('.ac-admin-nav-toggle[aria-expanded=true]').count(),0);}
      assert.equal(await page.getByRole('button',{name:/Laboratorio operativo|Abrir centro operativo/}).count(),0);
      assert.equal(await page.locator('.ins-live-entry').count(),0);
      assert.equal(await page.locator('.sidebar-nav').getByRole('button',{name:'Papelera',exact:true}).count(),0);
    });
    for (const width of [1440,1024,768,390,320]) {
      await page.setViewportSize({width,height:width<600?844:1000});
      await check(profile + ': responsive layout at ' + width, async () => {
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Horizontal overflow');
        await page.screenshot({path:resolve(output,profile+'-'+width+'.png'),fullPage:true});
        await audit(profile+'-'+width);
      });
    }
    await page.setViewportSize({width:1440,height:1000});
    await check(profile + ': navigation and opportunity form remain usable', async () => {
      if(profile==='admin')await page.locator('.sidebar-nav').getByRole('button',{name:'Clientes y ventas',exact:true}).click();
      await page.locator('.sidebar-nav').getByRole('button',{name:/^Oportunidades/}).click();
      await page.getByRole('heading',{name:'Oportunidades',level:1,exact:true}).waitFor();
      assert.equal(await page.locator('tbody tr:visible').count(),1);assert.equal(await page.locator('.table-wrap th:visible').first().evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(23, 77, 122)');
      await page.getByRole('button',{name:'Nueva oportunidad'}).click();
      await page.getByRole('dialog').waitFor();
      assert.equal(await page.locator('.live-list:visible').count(),0);
      await page.screenshot({path:resolve(output,profile+'-form.png')});
      await audit(profile+'-form');
      await page.getByRole('button',{name:'Cerrar',exact:true}).click();
      assert.equal(await page.getByRole('dialog').count(),0);
    });
    await check(profile + ': focused client, registration and policy detail return to origin',async()=>{
      await page.evaluate(()=>{location.hash='#/modulo/clientes';});
      const desk=page.locator('.enterprise-desk');
      const search=page.getByPlaceholder('Buscar registros…');
      await search.waitFor();await search.fill('Cliente de ensayo');
      await desk.getByRole('button',{name:'Abrir',exact:true}).click();
      await page.getByRole('heading',{name:'Expediente de cliente',level:1}).waitFor();
      assert.equal(await desk.locator('table:visible').count(),0);
      assert.equal(await page.locator('.live-search-row:visible,.acos-catalog-launch:visible,.ed-toolbar:visible').count(),0);
      await desk.getByRole('button',{name:'Registrar nueva póliza'}).click();
      const entry=desk.locator('#acos-external-entry');await entry.waitFor();
      assert.equal(await desk.locator('.ed-profile-grid:visible,.ed-carriers:visible,table:visible,.ed-toolbar:visible').count(),0);
      await entry.getByRole('button',{name:'Volver al expediente'}).click();
      await desk.getByRole('button',{name:'Registrar nueva póliza'}).waitFor();
      if(profile==='admin'){
        await desk.getByRole('button',{name:'Editar cliente'}).click();
        const edit=desk.locator('#acos-admin-edit');await edit.waitFor();
        assert.equal(await desk.locator('.ed-profile-grid:visible,table:visible').count(),0);
        await edit.getByRole('button',{name:'Cerrar formulario'}).click();
      }
      await desk.getByRole('button',{name:'Ver',exact:true}).click();
      const detail=desk.locator('#ed-request-detail');await detail.waitFor();
      assert.equal(await desk.getByRole('button',{name:'Registrar nueva póliza'}).count(),0);
      await detail.getByRole('button',{name:'Volver al expediente'}).click();
      await desk.getByRole('button',{name:'Volver a clientes'}).click();
      await desk.getByRole('button',{name:'Abrir',exact:true}).waitFor();
      assert.equal(await search.inputValue(),'Cliente de ensayo');
      await search.fill('');
      await page.getByRole('button',{name:/Catálogo de seguros ACOS/}).click();
      assert.equal(await desk.isVisible(),false);
      await page.locator('.ac-catalog-internal').getByRole('combobox',{name:'Aseguradora'}).selectOption('iniser');
      assert.equal(await page.locator('.ac-catalog-list button').count(),30);
      await page.locator('.ac-catalog-list button').first().click();
      assert.equal(await page.locator('.ac-catalog-list:visible').count(),0);
      await page.getByRole('button',{name:'Volver al catálogo'}).click();
      await page.getByRole('button',{name:'Volver a clientes'}).click();
      await desk.getByRole('button',{name:'Abrir',exact:true}).waitFor();
    });
    if(profile==='admin')await check(profile + ': request detail isolates the service inbox',async()=>{
      await page.evaluate(()=>{location.hash='#/modulo/solicitudes';});
      const open=page.getByRole('button',{name:'Ver detalle',exact:true});
      await open.waitFor();await open.click();
      await page.getByRole('heading',{name:'Detalle de solicitud',level:1}).waitFor();
      assert.equal(await page.locator('.op-metrics:visible,.op-filter:visible,.live-search-row:visible').count(),0);
      await page.getByRole('button',{name:'Volver a solicitudes'}).click();await open.waitFor();
    });
    await page.setViewportSize({width:390,height:844});
    await check(profile + ': bottom navigation, sheets and permissions', async () => {
      const nav=page.getByRole('navigation',{name:'Navegación móvil'});
      assert.equal(await nav.locator('button').count(),5);
      await nav.getByRole('button',{name:'Inicio',exact:true}).click();
      await page.getByRole('heading',{name:/Hola,/}).waitFor();
      assert.equal(await page.locator('.acos-mobile-hero').evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(17, 55, 90)');
      await nav.getByRole('button',{name:'Más',exact:true}).click();
      const sheet=page.getByRole('dialog',{name:'Más opciones'});
      await sheet.waitFor();
      assert.equal(await sheet.getByRole('button',{name:'Solicitudes de personal',exact:true}).count(),0);
      if(profile==='admin'){await sheet.getByRole('button',{name:'Equipo y accesos',exact:true}).click();assert.equal(await sheet.getByRole('button',{name:'Solicitudes de personal',exact:true}).count(),1);await sheet.getByRole('button',{name:'Finanzas y administración',exact:true}).click();assert.equal(await sheet.getByRole('button',{name:'Solicitudes de personal',exact:true}).count(),1);assert.ok(await sheet.locator('.ac-admin-nav-toggle[aria-expanded=true]').count()>=2);}
      assert.equal(await sheet.getByRole('button',{name:'Laboratorio operativo',exact:true}).count(),0);
      assert.equal(await sheet.getByRole('button',{name:'Papelera',exact:true}).count(),profile==='admin'?1:0);
      await page.screenshot({path:resolve(output,profile+'-mobile-menu.png'),animations:'disabled'});
      await audit(profile+'-mobile-menu');
      await sheet.getByRole('button',{name:'Cerrar',exact:true}).click();
      await sheet.waitFor({state:'hidden'});
      await nav.getByRole('button',{name:/Actividad/}).click();
      await page.getByRole('dialog',{name:'Actividad'}).waitFor();
      await page.getByRole('dialog',{name:'Actividad'}).getByRole('button',{name:'Cerrar',exact:true}).click();
      await page.getByRole('dialog').waitFor({state:'hidden'});
    });
    await check(profile + ': mobile client wizard validates and preserves draft', async()=>{
      const nav=page.getByRole('navigation',{name:'Navegación móvil'});
      await page.locator('.acos-mobile-quick').getByRole('button',{name:'Registrar cliente y póliza'}).click();
      const entry=page.locator('#acos-external-entry');
      await entry.waitFor();
      const selector=entry.getByRole('combobox',{name:'Tipo de seguro'});
      const choices=entry.locator('.acos-carrier-choices .ed-carrier');
      assert.equal(await selector.count(),0);
      assert.equal(await choices.count(),5);
      const selectCarrier=async(name,count)=>{
        await choices.filter({hasText:name}).click();
        await selector.waitFor();
        assert.equal(await selector.locator('optgroup option').count(),count,name);
        assert.equal(await selector.inputValue(),'');
      };
      for(const [name,count] of [['Seguros LAFISE',29],['Seguros América',20],['MAPFRE Nicaragua',23],['ASSA Seguros',10]]){
        await selectCarrier(name,count);
        await entry.getByRole('button',{name:'Cambiar aseguradora'}).click();
      }
      await selectCarrier('INISER',30);
      assert.equal(await selector.locator('optgroup[label="Agrícola"] option').count(),1);
      assert.equal(await selector.locator('option').filter({hasText:'Vida Seguro Gold'}).count(),0);
      await page.screenshot({path:resolve(output,profile+'-policy-selector.png'),animations:'disabled'});
      await selector.selectOption({label:'Vida individual'});
      const review=entry.locator('#acos-external-form');await review.waitFor();
      await review.getByLabel('Nombre completo').fill('Cliente de ensayo multirramo');
      await review.getByRole('button',{name:'Continuar'}).click();
      await review.getByRole('button',{name:'Continuar'}).click();
      await review.getByLabel('Estatura',{exact:true}).fill('Dato ficticio');
      assert.equal(await review.getByLabel('Estatura',{exact:true}).inputValue(),'Dato ficticio');
      assert.equal(await review.getByLabel('Producto',{exact:true}).inputValue(),'Vida individual');
      assert.equal(await review.getByLabel(/Placa/).count(),0);
      await review.getByRole('button',{name:'Atrás'}).click();
      await review.getByRole('button',{name:'Atrás'}).click();
      await review.getByLabel('Nombre completo').fill('');
      await entry.getByRole('button',{name:'Cambiar aseguradora'}).click();
      await selectCarrier('Seguros LAFISE',29);
      assert.equal(await selector.locator('optgroup[label="Agrícola"]').count(),0);
      await selector.selectOption({label:'Vida Seguro Gold (VSG)'});
      await entry.getByRole('button',{name:'Cambiar seguro'}).click();
      await selector.waitFor();
      assert.equal(await selector.inputValue(),'');
      assert.equal(await selector.locator('optgroup option').count(),29);
      await entry.getByRole('button',{name:'Cambiar aseguradora'}).click();
      await selectCarrier('INISER',30);
      await selector.selectOption({label:'Seguro obligatorio de automóvil (SOA)'});
      const form=page.locator('#acos-external-form');
      await form.waitFor();
      await page.setViewportSize({width:1440,height:1000});
      assert.ok(await form.locator('.acos-form-progress').isVisible());await page.screenshot({path:resolve(output,profile+'-desktop-wizard.png'),animations:'disabled'});
      assert.ok(await form.locator('[data-form-stage="0"]').getByLabel('Nombre completo').isVisible());
      assert.equal(await form.locator('[data-form-stage="1"]').getByLabel(/Correo electrónico/).isVisible(),false);
      await page.setViewportSize({width:390,height:844});
      await form.getByRole('button',{name:'Continuar'}).click();
      assert.equal(await form.locator('.acos-form-progress strong').innerText(),'Paso 1 de 5');
      await form.getByLabel('Nombre completo').fill('Cliente de prueba temporal');
      await form.getByRole('button',{name:'Continuar'}).click();
      await form.getByLabel(/Correo electrónico/).fill('prueba@example.invalid');
      await page.screenshot({path:resolve(output,profile+'-wizard.png'),animations:'disabled'});
      await nav.getByRole('button',{name:'Inicio',exact:true}).click();
      await nav.getByRole('button',{name:'Clientes',exact:true}).click();
      await form.waitFor();
      if(await form.getByLabel('Nombre completo').isVisible())assert.equal(await form.getByLabel('Nombre completo').inputValue(),'Cliente de prueba temporal');
      else {await form.getByRole('button',{name:'Atrás'}).click();assert.equal(await form.getByLabel('Nombre completo').inputValue(),'Cliente de prueba temporal');}
      await form.getByRole('button',{name:'Continuar'}).click();
      assert.equal(await form.getByLabel(/Correo electrónico/).inputValue(),'prueba@example.invalid');
      await form.getByRole('button',{name:'Continuar'}).click();
      const make=form.getByRole('combobox',{name:'Marca',exact:true}),model=form.getByRole('combobox',{name:'Modelo',exact:true});
      await form.getByRole('button',{name:'Buscar marca',exact:true}).click();
      assert.ok(await form.getByRole('option').count()>=70);
      await make.fill('toy');await form.getByRole('option',{name:'Toyota',exact:true}).click();
      await form.getByRole('button',{name:'Buscar modelo',exact:true}).click();
      assert.equal(await form.getByRole('option',{name:'Hilux',exact:true}).count(),1);
      assert.equal(await form.getByRole('option',{name:'Emgrand',exact:true}).count(),0);
      await model.fill('hil');await model.press('ArrowDown');await model.press('Enter');assert.equal(await model.inputValue(),'Hilux');
      await make.fill('Geely');await form.getByRole('option',{name:'Geely',exact:true}).click();assert.equal(await model.inputValue(),'');
      await form.getByRole('button',{name:'Buscar modelo',exact:true}).click();await form.getByRole('option',{name:'Emgrand',exact:true}).click();assert.equal(await model.inputValue(),'Emgrand');
      await make.fill('Marca de prueba importada');await model.fill('Modelo especial');await model.press('Escape');assert.equal(await model.inputValue(),'Modelo especial');
      await form.getByRole('button',{name:'Cerrar formulario'}).click();
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Client page overflow');
    });
    await check(profile + ': emission opens from activity and accessible alternative works', async()=>{
      await page.getByRole('navigation',{name:'Navegación móvil'}).getByRole('button',{name:/Actividad/}).click();
      const sheet=page.getByRole('dialog',{name:'Actividad'});
      await sheet.getByRole('button',{name:/Cliente de ensayo/}).click();
      const detail=page.locator('#ed-request-detail');
      await detail.waitFor();
      assert.equal(await page.locator('.op-metrics:visible,.ed-toolbar:visible,.live-search-row:visible').count(),0);
      await detail.getByRole('button',{name:'Enviar a emisión con botón'}).click();
      await detail.getByRole('button',{name:'Cancelar',exact:true}).click();
      assert.equal(await detail.getByRole('slider',{name:'Deslizar para Enviar a emisión'}).count(),1);
      await page.screenshot({path:resolve(output,profile+'-issuance.png'),animations:'disabled'});
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Issuance overflow');
    });
  }
  for(const profile of ['operations','finance','service','client']){
    await page.setViewportSize({width:360,height:800});await page.goto(base+'?profile='+profile+'#/mi-panel');await ready();
    await check(profile+': mobile permission-specific navigation',async()=>{const nav=page.getByRole('navigation',{name:'Navegación móvil'});await nav.getByRole('button',{name:'Más',exact:true}).click();const sheet=page.getByRole('dialog',{name:'Más opciones'});await sheet.waitFor();assert.equal(await sheet.getByRole('button',{name:'Solicitudes de personal',exact:true}).count(),0);if(profile==='client'||profile==='finance')assert.equal(await sheet.getByRole('button',{name:'Historial de pólizas',exact:true}).count(),0);await sheet.getByRole('button',{name:'Cerrar',exact:true}).click();assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));await page.screenshot({path:resolve(output,profile+'-360.png'),animations:'disabled'});});
  }
  for(const profile of ['admin','agent','client']){
    await page.setViewportSize({width:1440,height:1000});
    await page.goto(base+'?profile='+profile+'#/modulo/correo');await ready();
    await check(profile+': corporate mail disconnected and private',async()=>{
      if(profile==='client'){await page.getByText('Acceso reservado a Dirección',{exact:true}).waitFor();assert.equal(await page.locator('.am-shell').count(),0);return;}
      await page.getByText('Conexión pendiente',{exact:true}).waitFor();
      assert.ok(await page.getByRole('button',{name:'Redactar',exact:true}).isDisabled());
      assert.equal(await page.locator('.sidebar').getByRole('button',{name:'Supervisión de correo',exact:true}).count(),profile==='admin'?1:0);
      await page.screenshot({path:resolve(output,profile+'-mail-desktop.png'),animations:'disabled'});
      await page.setViewportSize({width:360,height:800});
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Mail overflow');
      await page.screenshot({path:resolve(output,profile+'-mail-mobile.png'),animations:'disabled'});
    });
  }
  await page.setViewportSize({width:1440,height:1000});
  await page.goto(base+'?profile=admin#/direccion/correo');await ready();
  await check('Direction: departments and audit navigation',async()=>{
    await page.getByRole('heading',{name:'Departamentos'}).waitFor();
    await page.getByRole('button',{name:/Comercial y ventas/}).click();
    await page.getByRole('button',{name:'Auditoría',exact:true}).click();
    await page.getByRole('heading',{name:'Consultas registradas'}).waitFor();
    await page.screenshot({path:resolve(output,'admin-mail-supervision.png'),animations:'disabled'});
  });
  await check('No runtime errors in the offline private visual fixture', async()=>assert.deepEqual(errors,[]));
  await writeFile(resolve(output,'contrast.json'),JSON.stringify(contrast,null,2));
  await check('No text contrast violations in the reviewed private surfaces',async()=>assert.equal(contrast.flatMap(x=>x.violations).length,0,JSON.stringify(contrast.filter(x=>x.violations.length))));
} catch(e) {
  results.push({status:'FAIL',message:e.message});console.error(e);
  await page.screenshot({path:resolve(output,'failure.png'),fullPage:true});process.exitCode=1;
} finally {
  await writeFile(resolve(output,'results.json'),JSON.stringify({scope:'Offline UI fixture. No authenticated Firebase data or permission writes.',results,errors,contrast},null,2));
  await browser.close();await new Promise(done=>server.close(done));
}
