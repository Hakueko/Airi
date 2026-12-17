// The v1.2 Update Log picture: a showcase town with a chalk sign. Run from the repo with the bot dependencies installed:
//   node tools/banners/update_v1_2.js
const t=require('../../bot/lib/isotown.js'); const cv=require('../../bot/lib/namecard.js').getCanvas();
(async()=>{
 const st={name:'Your Café',season:'winter',decor:new Set(['lanterns','benches','fountain','banners','treelights']),plots:[{slot:1,building:'garden',level:3,pct:1},{slot:2,building:'bakery',level:2,pct:1,upgrading:false},{slot:3,building:'terrace',level:2,pct:1},{slot:4,building:'roastery',level:0,pct:0.45}]};
 const buf=await t.draw(st); const img=await cv.loadImage(buf);
 const c=cv.createCanvas(2000,1200); const x=c.getContext('2d'); x.imageSmoothingEnabled=false; x.drawImage(img,0,0);
 // a chalk sign at the bottom left, in Airi's style
 x.fillStyle='rgb(40,50,45)'; x.fillRect(60,960,1060,190); x.strokeStyle='#8a5a3a'; x.lineWidth=14; x.strokeRect(60,960,1060,190);
 x.font='64px Chalk'; x.fillStyle='#ecc478'; x.textBaseline='middle'; x.fillText('Airi v1.2 · The Café Road',100,1018);
 x.font='34px Chalk'; x.fillStyle='#dcd8cc'; x.fillText('300 levels together · build your town · errands & roles',100,1094);
 require('fs').writeFileSync(require('path').join(__dirname, '../../bot/assets/cards/update_v1_2.png'), c.toBuffer('image/png'));
 console.log('ok');
})();
