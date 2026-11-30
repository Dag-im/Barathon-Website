const { chromium } = require('playwright');
(async()=>{const b=await chromium.launch();const pg=await b.newPage({viewport:{width:1440,height:900}});
for (const q of ['country=zzz','country=ZZ','q=air']) { const r=await fetch('http://localhost:4400/api/v1/public/products?'+q); const t=await r.text(); console.log('API',q,r.status,t.slice(0,160)); }
await pg.goto('http://localhost:3400/products?q=air');console.log('q=air items:',await pg.$$eval('main h2 a, main h3 a, main article h2, main article h3',e=>e.map(x=>x.textContent.trim())));
await pg.goto('http://localhost:3400/contact?product=unknown');await pg.waitForTimeout(800);console.log('contact unknown:',(await pg.evaluate(()=>document.body.innerText.match(/Inquiry about[^\n]*/)||'none')).toString(), await pg.$$eval('form',f=>f.length));
await pg.goto('http://localhost:3400/brands');console.log('brands bands:',await pg.$$eval('main h2,main h1',e=>e.map(x=>x.textContent.trim())), await pg.evaluate(()=>/official|agent/i.test(document.querySelector('main').innerText)));
await pg.goto('http://localhost:3400/products/furukawa-rock-drills');console.log('share:',await pg.$$eval('button',e=>e.filter(x=>/share/i.test(x.textContent)).map(x=>x.outerHTML.slice(0,160))));
await pg.click('main button:has-text("Share")');await pg.waitForTimeout(500);console.log('after share click popups',await pg.$$eval('[role=menu],[role=dialog],[data-radix-popper-content-wrapper],[role=status],[data-sonner-toast]',e=>e.map(x=>x.innerText.slice(0,80))));
await pg.goto('http://localhost:3400/products');const hs=await pg.$$eval('h1,h2,h3,h4',e=>e.map(h=>h.tagName+':'+h.textContent.trim().slice(0,24)));console.log(hs.join(' | '));
const m=await b.newPage({viewport:{width:390,height:844}});await m.goto('http://localhost:3400/products');console.log('mobile buttons',await m.$$eval('main button, main summary',e=>e.map(x=>x.textContent.trim().slice(0,20))));
await b.close()})()
