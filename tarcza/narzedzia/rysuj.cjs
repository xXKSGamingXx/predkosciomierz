// Rysuje wszystkie obrazki tarczy w pikselach zegarka (466 x 466)
const {chromium}=require('playwright'),fs=require('fs');const O=(__dirname+'/../assets/default.r')+'/',F=w=>fs.readFileSync(__dirname+`/node_modules/@fontsource/overpass/files/overpass-latin-${w}-normal.woff2`).toString('base64')
const C=233,BG='#0e0e0e',PINK='#ff3b68',rot=(a,x)=>`<g transform="rotate(${a} ${C} ${C})">${x}</g>`,N=n=>[...Array(n).keys()]
const line=(x,r1,r2,w,c,cx=C,cy=C)=>`<rect x="${cx-w/2+x}" y="${cy-r1}" width="${w}" height="${r1-r2}" fill="${c}"/>`
const marks=(c1,c2,aod)=>{let s='';if(!aod)for(const i of N(60))if(i%5)s+=rot(i*6,line(0,226.8,220.2,2,c2));for(const i of N(12)){s+=rot(i*30,line(0,228,219.8,4.2,aod?c1:'#8f8f8f'));if(![0,3,6,9].includes(i))s+=rot(i*30,line(0,209.9,166.7,5,c1))}
 // rzymskie: gora 209.6, dol 165.9
 const t=C-209.6,b=C-165.9,I=x=>`<rect x="${C+x}" y="${t}" width="5" height="${b-t}" fill="${c1}"/>`,X=(x,w)=>`<path d="M${C+x} ${t}h5.400L${C+x+w} ${b}h-5.400Z" fill="${c1}"/><path d="M${C+x+w} ${t}h-5.400L${C+x} ${b}h5.400Z" fill="${c1}"/>`
 s+=X(-23.6,23.4)+I(4.6)+I(16.8)+rot(90,I(-14.600)+I(-2.500)+I(9.600))+rot(270,I(-17.300)+X(-7.300,24.600));return s}
const SY=337,ring=(c,m,n)=>`<circle cx="${C}" cy="${SY}" r="75.850" fill="none" stroke="${c}" stroke-width="12.300"/>`+N(60).map(i=>`<g transform="rotate(${i*6} ${C} ${SY})">${i%5?line(0,82,76.9,1.5,n,C,SY):line(0,82,71.9,1.7,m,C,SY)}</g>`).join('')
const hand=(len,win,w,c,e=2.600)=>{const h=w/2;return`<path fill-rule="evenodd" fill="${c}" d="M${-h} 0V${-(len-h)}A${h} ${h} 0 0 1 ${h} ${-(len-h)}V0ZM${-h+e} ${-(len-h)}A${h-e} ${h-e} 0 0 1 ${h-e} ${-(len-h)}V${-(win+h-e)}A${h-e} ${h-e} 0 0 1 ${-h+e} ${-(win+h-e)}Z"/>`}
const pic=(w,h,x,y,s)=>[w,h,`<g transform="translate(${x} ${y})">${s}</g>`]
const A={}
A.tlo=[466,466,`<rect width="466" height="466" fill="${BG}"/>`+marks('#a9a9a9','#858585')+ring('#3a3a3a','#8a8a8a','#8a8a8a')]
A.tlo_aod=[466,466,`<rect width="466" height="466" fill="#000"/>`+marks('#6e6e6e','',1)+`<circle cx="${C}" cy="${SY}" r="75.850" fill="none" stroke="#2c2c2c" stroke-width="1.500"/>`]
// wskazowki: srodek obrotu w obrazku 15,220
A.godz=pic(30,240,15,220,`<g stroke="${BG}" stroke-width="0">${hand(151.500,84,12.400,'#fff')}</g>`)
A.min=pic(30,240,15,220,`<circle r="14.600" fill="${BG}"/><path d="M-7.500 0V-203A7.500 7.500 0 0 1 7.500 -203V0Z" fill="${BG}" opacity="0"/>${hand(209,141,11.600,'#fff')}<circle r="12" fill="#fff"/>`)
A.sek=pic(30,240,15,220,`<rect x="-1" y="-219" width="2" height="219" fill="${PINK}"/><circle r="5.900" fill="${PINK}"/><circle r="2.200" fill="#fff"/>`)
A.szyba=pic(142,142,71,71,`<circle r="69.900" fill="${BG}"/>`);A.szyba_aod=pic(142,142,71,71,`<circle r="69.900" fill="#000"/>`)
module.exports={A,BG,PINK}
if(require.main===module)(async()=>{const b=await chromium.launch(),p=await b.newPage();const css=`<style>@font-face{font-family:T;font-weight:400;src:url(data:font/woff2;base64,${F(400)})}@font-face{font-family:T;font-weight:500;src:url(data:font/woff2;base64,${F(500)})}body{margin:0}text{font-family:T}</style>`
const out=async(n,w,h,s)=>{await p.setViewportSize({width:w,height:h});await p.setContent(css+`<svg xmlns="http://www.w3.org/2000/svg" style="display:block" width="${w}" height="${h}">${s}</svg>`);await p.evaluate(()=>Promise.all([document.fonts.load('20px T','A'),document.fonts.load('500 20px T','1')]));await p.screenshot({path:O+n+'.png',omitBackground:true})}
for(const n in A)await out(n,...A[n])
// szerokosc liter do rownego ukladu
await p.setContent(css+'<canvas></canvas>');await p.evaluate(()=>Promise.all([document.fonts.load('20px T','A'),document.fonts.load('500 20px T','1')]));const M=(t,size,w=400)=>p.evaluate(([t,s,w])=>{const c=document.createElement('canvas').getContext('2d');c.font=`${w} ${s}px T`;const m=c.measureText(t);return{l:m.actualBoundingBoxLeft,r:m.actualBoundingBoxRight,h:m.actualBoundingBoxAscent}},[t,size,w])
const cap=(await M('H',100)).h/100,SZ=19.6/cap,GAP=5.300
const word=async(t,c,W,H,base)=>{let x=0,s='';const g=[];for(const ch of t){if(ch==='I'){g.push({ch,w:9.400});continue}const m=await M(ch,SZ);g.push({ch,l:m.l,w:m.l+m.r})}const all=g.reduce((a,q)=>a+q.w,0)+GAP*(g.length-1);x=(W-all)/2;for(const q of g){s+=q.ch==='I'?`<path d="M${x} ${base-18.500}h9.400M${x+4.700} ${base-19}v18.500M${x} ${base-1.100}h9.400" stroke="${c}" stroke-width="2.300" fill="none"/>`:`<text x="${x+q.l}" y="${base}" font-size="${SZ}" fill="${c}">${q.ch}</text>`;x+=q.w+GAP}return s}
const D=['MON','TUE','WED','THU','FRI','SAT','SUN'],MO=['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV','DEC']
for(const i in D)await out('t'+i,76,24,await word(D[i],'#f4f4f4',76,24,22));for(const i in MO)await out('m'+i,72,24,await word(MO[i],'#f4f4f4',72,24,22))
for(const i of N(10)){await out('d'+i,21,24,await word(''+i,PINK,21,24,22));const Z=36/cap*.985,m=await M(''+i,Z,500);await out('g'+i,27,40,`<text x="${(27-m.l-m.r)/2+m.l}" y="38" font-size="${Z}" font-weight="500" fill="#fff">${i}</text>`)}
await out('dwukropek',12,40,`<circle cx="6" cy="14.500" r="2.900" fill="#fff"/><circle cx="6" cy="31" r="2.900" fill="#fff"/>`)
await b.close()})()
