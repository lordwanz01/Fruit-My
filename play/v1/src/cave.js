export function start(g){
 const side=document.querySelector('#hud .side.left');
 if(!side||side.querySelector('#fmCave'))return;
 const art=n=>'./v1/assets/'+n+'.webp';
 const btn=document.createElement('button');
 btn.id='fmCave';btn.className='medal raw';btn.style.cssText='position:relative;background:transparent;border:0;box-shadow:none';
 btn.innerHTML='<img alt="" style="position:absolute;inset:0;width:100%;height:100%" src="'+art('gua-pintu')+'"><span style="z-index:1">Gua</span>';
 side.append(btn);
 const items=['Quartz','Jade','Sapphire','Amethyst','Golden Crown','Amber Cempedak','Ruby Rambutan','Onyx Manggis','Crystal Pangolin','Ruby Bat','Eclipse Tapir'];
 const names=['kristal-common','kristal-uncommon','kristal-rare','kristal-epic','kristal-legendary','buah-legendary','buah-mythic','buah-secret','pet-legendary','pet-mythic','pet-secret'];
 const key='fm.cave.1.'+(g.account?.id||g.state?.playerId||'guest');
 let counts=items.map(()=>0),hits=0,saved=true;
 if(!g.online)try{const old=JSON.parse(localStorage.getItem(key));counts=counts.map((_,i)=>Number.isSafeInteger(old?.[i])?old[i]:0)}catch{saved=false}
 const d=document.createElement('dialog');d.className='raw';document.body.append(d);
 let sync, busy=false, taps=null;
 btn.onclick=()=>{
 if(!d.firstChild){
 const wrap=document.createElement('div');d.append(wrap);d.style.cssText='padding:0;border:0;border-radius:22px;max-width:100vw;max-height:100dvh;margin:auto;background:#09132c';const root=wrap.attachShadow({mode:'open'});
 root.innerHTML=`<style>
 :host{display:block;position:relative;margin:auto;padding:0;border:0;border-radius:22px;width:min(100vw,60dvh,540px);height:min(100dvh,900px);max-width:100vw;max-height:100dvh;background:#09132c url("${art('gua-latar')}") center/100% 100% no-repeat;color:white;font:bold 16px system-ui;text-align:center}
 :host::backdrop{background:#03081ce0}
 button{color:inherit;font:inherit;cursor:pointer;touch-action:manipulation;border:1px solid #76eadc88;border-radius:16px;padding:10px 14px;background:#09233aec}
 header{display:flex;align-items:center;justify-content:space-between;padding:12px 4%}
 #mine{position:absolute;left:15%;top:30%;width:70%;height:36%;background:none;border:none;padding:0}
 img{width:100%;height:100%;object-fit:contain;pointer-events:none}
 #pick{position:absolute;right:-10%;top:-10%;width:44%;height:50%;transform-origin:15% 85%}
 footer{position:absolute;bottom:4%;width:100%;display:grid;justify-items:center;gap:8px;text-shadow:0 2px 4px black}
 output{color:#ffe093}small{font-size:12px}
 section{position:absolute;inset:12% 3% 3%;overflow:auto;background:#061429f5;border-radius:18px}
 article{display:grid;grid-template-columns:repeat(3,1fr);gap:5px;padding:10px}
 figure{margin:0;background:#173458;padding:6px;border-radius:12px;font-size:12px}
 figure img{height:9dvh;display:block}
 </style><header><button id="back" aria-label="Keluar">←</button>Gua Kristal<button id="bag">Koleksi</button></header>
 <button id="mine" aria-label="Ketuk batu"><img id="rock" src="${art('batu-1')}"><img id="pick" src="${art('cangkul')}"></button>
 <footer><output aria-live="polite">Ketuk batu 3 kali</output><button id="hit">Lombong · 0/3</button><small>Simpanan peranti sahaja</small></footer>
 <section hidden><h3>Koleksi Gua</h3><article></article></section>`;
 const q=s=>root.querySelector(s),panel=q('section');
 q('#back').onclick=()=>d.close();
 q('#bag').onclick=()=>{
 panel.hidden=!panel.hidden;q('#bag').textContent=panel.hidden?'Koleksi':'Tutup';
 q('#mine').disabled=q('#hit').disabled=!panel.hidden;
 q('article').innerHTML=items.map((v,i)=>'<figure><img src="'+art(names[i])+'">'+v+' × '+counts[i]+'</figure>').join('');
 };
 if(g.online){
   const status=q('small'),rock=q('#rock'),out=q('output');
   sync=async(mine=false)=>{
     if(busy)return;
     busy=true;
     q('#hit').disabled=q('#mine').disabled=q('#bag').disabled=true;
     status.textContent='Menyambung…';
     try{
       if(mine && hits===3){
         hits=0;rock.src=art('batu-1');out.textContent='Ketuk batu 3 kali';
       }else{
         const {caveStep}=await import('./online/backend.js');
         const data=await caveStep(mine?taps:null);
         if(!Array.isArray(data?.counts)){
           status.textContent=data?.error||'Cuba lagi';return;
         }
         counts=data.counts;
         taps=data.taps;
         hits=taps%3;
         if(mine && taps>0 && hits===0)hits=3;
         if(mine && !matchMedia('(prefers-reduced-motion: reduce)').matches)
           q('#pick').animate([{transform:'rotate(30deg)'},{transform:'rotate(-55deg)'},{transform:'none'}],250);
         rock.src=art(hits===3?names[data.item]:'batu-'+(hits+1));
         out.textContent=hits===3?'+1 '+items[data.item]:['Ketuk batu 3 kali','Batu retak!','Sekali lagi!'][hits];
       }
       q('#pick').hidden=hits===3;
       status.textContent='Disimpan dalam akaun';
     }catch{status.textContent='Sambungan terganggu. Cuba lagi.'}
     finally{
       busy=false;
       q('#hit').disabled=q('#mine').disabled=false;
       q('#bag').disabled=taps===null;
       q('#hit').textContent=taps===null?'Cuba lagi':hits===3?'Batu baharu':'Lombong · '+hits+'/3';
     }
   };
   q('#hit').onclick=q('#mine').onclick=()=>sync(taps!==null);
   d.onclose=()=>{panel.hidden=true;q('#bag').textContent='Koleksi'};
 }else q('#hit').onclick=q('#mine').onclick=()=>{
 const rock=q('#rock'),out=q('output');
 if(hits===3){hits=0;rock.src=art('batu-1');out.textContent='Ketuk batu 3 kali';q('#pick').hidden=false}
 else{
 if(!matchMedia('(prefers-reduced-motion: reduce)').matches)q('#pick').animate([{transform:'rotate(30deg)'},{transform:'rotate(-55deg)'},{transform:'none'}],250);
 hits++;
 if(hits<3){rock.src=art('batu-'+(hits+1));out.textContent=hits===1?'Batu retak!':'Sekali lagi!'}
 else{
 const roll=Math.random()*1000,i=[400,650,800,880,920,945,957,960,985,997,1000].findIndex(v=>roll<v);
 counts[i]++;try{localStorage.setItem(key,JSON.stringify(counts))}catch{saved=false}
 rock.src=art(names[i]);q('#pick').hidden=true;out.textContent='+1 '+items[i];
 if(!saved)q('small').textContent='Simpanan peranti tidak tersedia';
 }}
 q('#hit').textContent=hits===3?'Batu baharu':'Lombong · '+hits+'/3';
 };
 }
 d.showModal();
 if(sync)sync();
 };
}
