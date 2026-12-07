import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {build} from 'esbuild';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
const require=createRequire(import.meta.url),{chromium}=require(resolve(process.env.ACOS_QA_MODULES,'playwright'));
const bundle=await build({entryPoints:['tests/auth/session-fixture.ts'],bundle:true,format:'esm',write:false,define:{'import.meta.env':JSON.stringify({VITE_FIREBASE_API_KEY:'fake-api-key',VITE_FIREBASE_AUTH_DOMAIN:'demo-acos-sessions.firebaseapp.com',VITE_FIREBASE_PROJECT_ID:'demo-acos-sessions',VITE_FIREBASE_STORAGE_BUCKET:'demo-acos-sessions.appspot.com',VITE_FIREBASE_APP_ID:'1:123456789:web:abcdef'})}});
const js=bundle.outputFiles[0].text;
const server=createServer((req,res)=>{if(req.url==='/fixture.js'){res.writeHead(200,{'Content-Type':'text/javascript'}).end(js);}else{res.writeHead(200,{'Content-Type':'text/html'}).end('<!doctype html><body><script type="module" src="/fixture.js"></script></body>');}});
await new Promise(done=>server.listen(4188,'127.0.0.1',done));
const browser=await chromium.launch({headless:true});
try{
 const context=await browser.newContext();await context.route('**/*',route=>new URL(route.request().url()).hostname==='127.0.0.1'?route.continue():route.abort());
 const emails=['admin','agent','operations','second-admin'].map(name=>name+'@example.test');
 for(const email of emails){const response=await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=fake-api-key',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email,password:'fixture-password-123',returnSecureToken:true})});assert.ok(response.ok,'Cannot seed local auth emulator');}
 const base='http://127.0.0.1:4188/',normal=await context.newPage(),agent=await context.newPage(),ops=await context.newPage();
 async function open(page,independent){await page.goto(base+(independent?'?sesion=independiente':''));await page.waitForFunction(()=>!!window.qa);await page.evaluate(()=>window.qa.ready());assert.equal(await page.evaluate(()=>window.qa.mode),independent);assert.equal(await page.evaluate(()=>window.qa.sharedApp),true);}
 const user=page=>page.evaluate(()=>window.qa.user());const login=(page,email)=>page.evaluate(email=>window.qa.login(email).then(()=>undefined),email);
 await open(normal,false);await login(normal,emails[0]);await open(agent,true);await open(ops,true);assert.equal(await user(agent),null);assert.equal(await user(ops),null);
 await login(agent,emails[1]);await login(ops,emails[2]);assert.deepEqual(await Promise.all([user(normal),user(agent),user(ops)]),emails.slice(0,3));
 await agent.reload();await agent.waitForFunction(()=>!!window.qa);await agent.evaluate(()=>window.qa.ready());assert.equal(await user(agent),emails[1]);
 const fresh=await context.newPage();await open(fresh,true);assert.equal(await user(fresh),null);await fresh.close();
 await normal.evaluate(()=>window.qa.logout());await login(normal,emails[3]);await agent.evaluate(()=>window.qa.logout());
 assert.deepEqual(await Promise.all([user(normal),user(agent),user(ops)]),[emails[3],null,emails[2]]);
 console.log('PASS: actual Firebase Auth SDK, three tabs, independent app namespace, reload and signout');
}finally{await browser.close();await new Promise(done=>server.close(done));}
