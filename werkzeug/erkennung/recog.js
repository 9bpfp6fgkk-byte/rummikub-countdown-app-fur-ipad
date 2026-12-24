// Echte Fotos durch den echten Worker im Browser
const {chromium}=require('playwright'),fs=require('fs'),V=__dirname+'/val/';
(async()=>{const b=await chromium.launch(),p=await b.newPage({viewport:{width:1180,height:820}});await p.goto('http://localhost:8250/');
let ok=0,n=0,miss=0,extra=0,perfect=0,unsure=0,bad=0;const L=JSON.parse(fs.readFileSync(V+'labels.json'));const ms=[];
for(const [f,want] of L){const u='data:image/jpeg;base64,'+fs.readFileSync(V+f).toString('base64');
const r=await p.evaluate(async u=>{const i=new Image();i.src=u;await i.decode();const t=performance.now(),r=await readTiles(shrink(i,1408));r.ms=performance.now()-t;return r},u);ms.push(r.ms);
const got=r.tiles.map(t=>t.k),w=want.slice();let hit=0;const rest=[];for(const g of got){const i=w.indexOf(g);if(i>=0){w.splice(i,1);hit++}else rest.push(g)}
ok+=hit;n+=want.length;miss+=w.length;extra+=rest.length;unsure+=r.tiles.filter(t=>t.p<.6).length;const P=!w.length&&!rest.length;perfect+=P;if(!P){console.log(f,'turn',r.turn,'fehlt',w.join(),'| zu viel',rest.join(),'|',r.tiles.map(t=>t.k+':'+t.p.toFixed(2)).join(' '))}}
console.log(`richtig ${ok}/${n}, zu viel ${extra}, Fotos fehlerfrei ${perfect}/${L.length}, unsicher markiert ${unsure}, Zeit Mittel ${(ms.reduce((a,b)=>a+b)/ms.length)|0}ms`);await b.close()})()
