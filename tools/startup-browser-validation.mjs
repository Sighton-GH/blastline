import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';
import {captureRuntimeSnapshot,snapshotMatchesGitTree} from './validation-snapshot.mjs';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const revision=execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim();
const baselineRevision='12d2622f089fff4b1699adbfd581eeb73e1d6e2e';
const snapshot=captureRuntimeSnapshot(root);
const tree=execFileSync('git',['ls-tree','-r','HEAD'],{cwd:root,encoding:'utf8'});
const baselineFiles=Object.fromEntries(['index.html','styles.css','src/game.js'].map(file=>[file,execFileSync('git',['show',`${baselineRevision}:${file}`],{cwd:root,maxBuffer:4e6})]));
const out=path.join(root,'docs/visual-audit/recovery-2026-12-07',`startup-${new Date().toISOString().replace(/[:.]/g,'-')}-${revision.slice(0,12)}`);
fs.mkdirSync(out,{recursive:true});
const report={revision,baselineRevision,runtimeSnapshot:snapshot.manifest,sourceMatchesRevision:snapshotMatchesGitTree(snapshot,tree),
  baselineOverrides:Object.fromEntries(Object.entries(baselineFiles).map(([file,bytes])=>[file,crypto.createHash('sha256').update(bytes).digest('hex')])),
  scope:'Native input with one deliberately delayed/failed artwork request; an explicit one-time initialization fault also verifies the retry interaction. These are startup regression fixtures, not natural-run acceptance.',checks:[],errors:[],expectedFaults:[]};
const mime={'.html':'text/html','.css':'text/css','.js':'text/javascript','.mjs':'text/javascript','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml'};
const server=http.createServer((request,response)=>{
  const parts=decodeURIComponent(new URL(request.url,'http://localhost').pathname).replace(/^\//,'').split('/');
  const variant=parts.shift(),relative=parts.join('/')||'index.html';
  const bytes=(variant==='baseline'&&baselineFiles[relative])||snapshot.read(relative);
  response.writeHead(bytes?200:404,{'Content-Type':mime[path.extname(relative)]||'application/octet-stream','Cache-Control':'no-store'}).end(bytes||'Missing source');
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const base=`http://127.0.0.1:${server.address().port}`;
const browser=await chromium.launch({executablePath:process.env.BLASTLINE_CHROMIUM_PATH||undefined});report.browser=browser.version();
const ready=page=>page.waitForFunction(()=>['true','partial'].includes(__blastlineTest?.getState().assetsReady));
async function check(name,callback){try{report.checks.push({name,pass:true,details:await callback()});console.log(`PASS ${name}`);}catch(error){report.checks.push({name,pass:false,error:error.stack});console.log(`FAIL ${name}: ${error.message}`);}}
const state=page=>page.evaluate(()=>({state:__blastlineTest.getState().state,time:__blastlineTest.ambient(),assets:document.querySelector('#game').dataset.assetsReady,disabled:document.querySelector('#playBtn').disabled}));
async function contextPage(viewport={width:390,height:844}){const context=await browser.newContext({viewport,deviceScaleFactor:1});const page=await context.newPage();page.on('pageerror',error=>report.errors.push(error.message));return {context,page};}
try{
  for(const variant of ['baseline','fixed'])await check(`${variant}: delayed artwork and early native Deploy`,async()=>{
    const {context,page}=await contextPage();let release;
    const held=new Promise(resolve=>{release=resolve;});
    await page.route('**/characters/boss.webp',async route=>{await held;await route.continue();});
    try{
      await page.goto(`${base}/${variant}/?qa=1`,{waitUntil:'domcontentloaded'});
      await page.waitForFunction(()=>Boolean(globalThis.__blastlineTest));
      const before=await state(page),box=await page.locator('#playBtn').boundingBox();
      await page.screenshot({path:path.join(out,`${variant}-loading.png`)});
      await page.mouse.click(box.x+box.width/2,box.y+box.height/2);
      const afterEarlyClick=await state(page);
      if(variant==='baseline'){assert.equal(before.disabled,false);assert.equal(afterEarlyClick.state,'playing');}
      else{
        assert.equal(before.disabled,true);assert.equal(afterEarlyClick.state,'home');
        await page.keyboard.press('Enter');await page.keyboard.press('Space');
        assert.equal((await state(page)).state,'home');
      }
      release();await ready(page);await page.evaluate(()=>new Promise(requestAnimationFrame));
      const afterAssets=await state(page);assert.equal(afterAssets.state,'home');
      assert.equal(afterAssets.disabled,false);
      await page.locator('#playBtn').click();await page.waitForTimeout(120);
      const deployed=await state(page);assert.equal(deployed.state,'playing');assert.ok(deployed.time>0);
      await page.screenshot({path:path.join(out,`${variant}-deployed.png`)});
      return {before,afterEarlyClick,afterAssets,deployed,interpretation:variant==='baseline'?'Reproduced lost deployment: native click started a run, asynchronous boot then reset it to home.':'Deployment is unavailable until initialization finishes; subsequent native Deploy starts and advances normally.'};
    }finally{release();await context.close();}
  });
  await check('missing artwork: honest fallback notice and functional native Deploy',async()=>{
    const {context,page}=await contextPage({width:568,height:320});
    try{
      await page.route('**/characters/boss.webp',route=>route.fulfill({status:404,body:'Deliberately unavailable for fallback regression'}));
      await page.goto(`${base}/fixed/?qa=1`);await ready(page);
      const notice=await page.locator('#assetStatus').innerText();assert.match(notice,/artwork could not load/);assert.ok(await page.locator('#assetStatus').isVisible());
      assert.equal((await state(page)).assets,'partial');
      await page.screenshot({path:path.join(out,'missing-artwork-home.png')});
      await page.locator('#playBtn').click();await page.waitForTimeout(120);const deployed=await state(page);assert.equal(deployed.state,'playing');assert.ok(deployed.time>0);
      return {notice,deployed,deliberateFailedAsset:'assets/blastline/characters/boss.webp'};
    }finally{await context.close();}
  });
  await check('one-time initialization failure: visible retry reloads and recovers',async()=>{
    const {context,page}=await contextPage({width:1365,height:768});
    page.on('console',message=>{if(message.type()==='error')report.expectedFaults.push(message.text());});
    try{
      await page.addInitScript(()=>{
        if(sessionStorage.getItem('startupFaultTest'))return;
        const original=CanvasRenderingContext2D.prototype.drawImage;
        CanvasRenderingContext2D.prototype.drawImage=function(...args){
          if(this.canvas.id!=='game'){
            sessionStorage.setItem('startupFaultTest','injected-once');
            CanvasRenderingContext2D.prototype.drawImage=original;
            throw new Error('Injected one-time initialization failure');
          }
          return original.apply(this,args);
        };
      });
      await page.goto(`${base}/fixed/?qa=1`);
      await page.waitForFunction(()=>document.querySelector('#game').dataset.assetsReady==='error');
      const failed=await state(page);assert.equal(failed.disabled,false);assert.match(await page.locator('#playLabel').innerText(),/TRY AGAIN/);
      await page.screenshot({path:path.join(out,'startup-error.png')});
      await Promise.all([page.waitForNavigation({waitUntil:'domcontentloaded'}),page.locator('#playBtn').click()]);
      await ready(page);assert.equal((await state(page)).assets,'true');
      assert.equal(await page.locator('#assetStatus').isVisible(),false);
      await page.locator('#playBtn').click();await page.waitForTimeout(120);const recovered=await state(page);assert.equal(recovered.state,'playing');assert.ok(recovered.time>0);
      return {failed,recovered,deliberateFault:'One offscreen Canvas drawImage throws during initialization, once per fresh context.'};
    }finally{await context.close();}
  });
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');}
console.log(JSON.stringify({out,checks:report.checks.map(({name,pass})=>({name,pass})),errors:report.errors},null,2));
if(report.errors.length||report.checks.some(check=>!check.pass)||!report.sourceMatchesRevision)process.exitCode=1;
