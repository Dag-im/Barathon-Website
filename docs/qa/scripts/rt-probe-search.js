const { chromium } = require('playwright');
(async()=>{const b=await chromium.launch();const pg=await b.newPage({viewport:{width:1440,height:900}});
pg.on('pageerror',e=>console.log('PE',e.message.slice(0,300)));pg.on('console',m=>m.type()==='error'&&console.log('CE',m.text().slice(0,300)));
pg.on('response',async r=>{if(/public\/search/.test(r.url()))console.log('resp',r.status(),(await r.text()).slice(0,500))});
await pg.goto('http://localhost:3400/',{waitUntil:'load'});await pg.waitForTimeout(1500);
await pg.click('header button:has(kbd)');await pg.waitForTimeout(600);
await pg.keyboard.type('mont',{delay:50});await pg.waitForTimeout(2000);
await b.close()})()
