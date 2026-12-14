const { chromium, devices } = require("playwright");
const { spawn } = require("node:child_process");
const assert = require("node:assert/strict");
require("node:fs").mkdirSync("screenshots",{recursive:true});
(async()=>{
 const server=spawn("python3",["-m","http.server","8765","--bind","127.0.0.1"],{stdio:"ignore"});
 const browser=await chromium.launch({headless:true,channel:"chrome"}); const url="http://127.0.0.1:8765/";
 try{
 for(const [name,opts] of [["desktop",{viewport:{width:1920,height:1080}}],["tablet",{...devices["iPad (gen 7)"]}],["mobile",{...devices["iPhone 13"]}]]){
 const page=await browser.newPage(opts); const errors=[];page.on("pageerror",e=>errors.push(e.message));
 // Retry only startup; page errors are never suppressed.
 await page.goto(url,{waitUntil:"domcontentloaded",timeout:30000});await page.getByRole("heading",{name:"배운 지식이 연결되는 학습 공간"}).waitFor({timeout:45000});
 await page.goto(url+"#view=chapter&ch=ch02");await page.locator(".ws-lesson-row").first().waitFor();assert.equal(await page.locator(".ws-lesson-row").count(),6);const geometry=await page.evaluate(()=>({header:document.querySelector(".ws-header").getBoundingClientRect().bottom,title:document.querySelector("h1").getBoundingClientRect().top,width:document.documentElement.scrollWidth,viewport:innerWidth}));assert.ok(geometry.title>=geometry.header,"title hidden under header");assert.ok(geometry.width<=geometry.viewport+1,"horizontal overflow");await page.screenshot({path:"screenshots/"+name+"-chapter.png",fullPage:true});await page.getByRole("link",{name:"학습 시작 / 이어서 하기"}).click();await page.locator(".ws-lesson-content").waitFor();await page.goto(url+"#view=chapter&ch=ch04");await page.locator(".ws-lesson-row").first().waitFor();assert.equal(await page.locator(".ws-lesson-row").count(),7);await page.goto(url+"#view=architecture&ch=ch03&pipeline=query");await page.locator(".ws-architecture-graph svg .ws-graph-node").first().waitFor({timeout:45000});assert.ok(await page.locator(".ws-architecture-graph svg .ws-graph-node").count()>0);await page.getByRole("button",{name:"집중 화면",exact:true}).click();await page.getByRole("button",{name:"집중 종료",exact:true}).click();
 await page.goto(url+"#view=map");await page.locator(".ws-map-viewport svg .ws-graph-node").first().waitFor({timeout:45000});const n=page.locator(".ws-map-viewport svg .ws-graph-node").first();await n.click();await page.locator(".ws-map-detail h2").waitFor();await page.screenshot({path:"screenshots/"+name+"-map.png",fullPage:true});assert.ok(await page.locator(".ws-map-viewport svg marker").count()===3);await page.getByRole("button",{name:"관계: 전체"}).click();await page.getByRole("button",{name:"다음 연결 →"}).click();assert.ok((await page.locator(".ws-sequence-status strong").textContent()).includes("2 /"));
 await page.goto(url+"#view=concepts&ch=ch03&symbol=sym.chains.build_context");await page.locator(".ws-catalog .ws-figure").first().waitFor({timeout:45000});assert.ok(await page.locator(".ws-catalog .ws-figure").count()>0);
 await page.goto(url+"#view=lab&ch=ch03");await page.getByRole("heading",{name:"Context 정책 비교"}).waitFor();await page.getByRole("button",{name:"DUPLICATE",exact:true}).click();await page.getByText("SKIPPED · 임베딩 0",{exact:true}).waitFor();
 await page.goto(url+"explorer.html#view=explorer&ch=ch03");await page.locator("#flow svg").first().waitFor({state:"attached",timeout:45000});await page.locator("#loading").waitFor({state:"hidden"});if(await page.locator("#step-list").isVisible()){await page.locator("#v-flow").click();}await page.locator("#flow svg").first().waitFor({state:"visible"});
 assert.deepEqual(errors,[],name+" page errors");console.log(name+" browser smoke PASS");await page.close();
 }
 }finally{await browser.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});