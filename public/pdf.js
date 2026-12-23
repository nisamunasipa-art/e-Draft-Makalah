/* Penyusun PDF: tata letak A4 yang sama dengan versi Word. Satuan pt. */
window.buatPdf=async d=>{
 const FONT={'Times New Roman':'LiberationSerif','Arial':'LiberationSans','Calibri':'Carlito','Cambria':'Caladea'}[d.font]||'LiberationSerif';
 const doc=new window.jspdf.jsPDF({unit:'pt',format:'a4',compress:true});
 await Promise.all([['Regular','normal'],['Bold','bold'],['Italic','italic']].map(async([g,st])=>{
  const r=await fetch(`fonts/${FONT}-${g}.ttf`);if(!r.ok)throw new Error('font '+r.status);
  const b=new Uint8Array(await r.arrayBuffer());let s='';for(let i=0;i<b.length;i+=8192)s+=String.fromCharCode(...b.subarray(i,i+8192));
  doc.addFileToVFS(FONT+g,btoa(s));doc.addFont(FONT+g,FONT,st);
 }));
 const cm=28.3465,W=595.28,H=841.89,L=d.margin.left*cm,R=W-d.margin.right*cm,T=d.margin.top*cm,B=H-d.margin.bottom*cm,Z=d.ukuran,IND=1.27*cm;
 let y=T,baru=true;
 const gaya=(st,z)=>{doc.setFont(FONT,st);doc.setFontSize(z)};
 const lebar=(t,st,z)=>{gaya(st,z);return doc.getTextWidth(t)};
 const tinggi=(z,sp=d.spasi)=>z*1.15*sp;
 const halaman=()=>{doc.addPage();y=T;baru=true};
 const muat=h=>{if(y+h>B+.5)halaman()};
 /* runs [[teks, gaya]] dipecah jadi kata; satu kata boleh berisi beberapa gaya */
 const pecah=(runs,z,maks)=>{const k=[[]];
  for(const [t,st] of runs)for(const p of t.split(/(\s+)/)){if(!p)continue;if(/^\s+$/.test(p)){if(k.at(-1).length)k.push([]);continue}
   let sisa=p;while(lebar(sisa,st,z)>maks){let n=sisa.length;while(n>1&&lebar(sisa.slice(0,n),st,z)>maks)n--;k.at(-1).push([sisa.slice(0,n),st]);k.push([]);sisa=sisa.slice(n)}
   k.at(-1).push([sisa,st])}
  return k.filter(x=>x.length).map(x=>({p:x,w:x.reduce((n,[t,st])=>n+lebar(t,st,z),0)}))};
 const baris=(runs,z,l0,l1,r=R)=>{const sp=lebar(' ','normal',z),o=[];let b=null;
  for(const k of pecah(runs,z,r-Math.max(l0,l1))){const x=o.length?l1:l0;if(b&&b.w+sp+k.w<=r-b.x){b.k.push(k);b.w+=sp+k.w}else{b={k:[k],w:k.w,x:b?l1:x};o.push(b)}}
  return {o,sp}};
 const para=(runs,{a='rata',z=Z,l0=L,l1=L,sebelum=0,sesudah=0,sp:spasi,tanda,url,garis,ikut=0}={})=>{
  if(typeof runs==='string')runs=[[runs,'normal']];
  const {o,sp}=baris(runs,z,l0,l1),h=tinggi(z,spasi);if(!baru)y+=sebelum;
  /* judul ikut paragraf berikutnya; jangan sisakan satu baris sendirian */
  o.forEach((b,i)=>{muat(i===0?h*(Math.min(2,o.length)+ikut):i===o.length-2&&o.length>2?h*2:h);
   const y0=y+h*.5+z*.32,akhir=i===o.length-1;let x=a==='tengah'?(L+R-b.w)/2:a==='kanan'?R-b.w:b.x;
   const s=a==='rata'&&!akhir&&b.k.length>1?sp+(R-b.x-b.w)/(b.k.length-1):sp,x0=x;
   if(i===0&&tanda){gaya('normal',z);doc.text(tanda,l0-.63*cm,y0)}
   b.k.forEach((k,j)=>{for(const [t,st] of k.p){gaya(st,z);doc.text(t+(j<b.k.length-1&&t===k.p.at(-1)[0]?' ':''),x,y0);x+=lebar(t,st,z)}x+=s});
   if(garis){doc.setLineWidth(z*.06);doc.line(x0,y0+z*.12,x0+b.w,y0+z*.12)}
   if(url)doc.link(x0,y,b.w,h,{url});
   y+=h;baru=false});
  y+=sesudah};
 const isi=bl=>{for(const b of bl)if(b.k==='p')para(b.i[0],{l0:L+IND});else b.i.forEach((t,i)=>para(t,{l0:L+IND,l1:L+IND,tanda:b.k==='ol'?`${i+1}.`:'•'}))};
 const judul=t=>para([[t,'bold']],{a:'tengah',z:Z+2,sesudah:12});
 const no=()=>doc.getNumberOfPages();

 /* sampul: sisa tinggi dibagi rata antarkelompok */
 const c=d.sampul,tb=z=>tinggi(z),hit=(t,z,st)=>baris([[t,st]],z,L,L).o.length*tb(z),logo=d.logo&&(()=>{const q=127.5/Math.max(d.logo.w,d.logo.h);return {w:d.logo.w*q,h:d.logo.h*q}})();
 const kel=[[[d.judul.toUpperCase(),'bold',Z+2],...[c.tugas,c.dosen].filter(Boolean).map(t=>[t,'normal',Z])],logo?'logo':null,c.org.length?[['Disusun Oleh:','normal',Z],...c.org.flatMap(o=>[[o.nama.toUpperCase(),'bold',Z,1],...(o.nim?[[c.nim+o.nim,'normal',Z]]:[])])]:null,c.bawah.map(t=>[t.toUpperCase(),'bold',Z])].filter(k=>k&&k.length);
 const total=kel.reduce((n,k)=>n+(k==='logo'?logo.h:k.reduce((m,[t,st,z])=>m+hit(t,z,st),0)),0),sela=Math.max(8,(B-T-total-6)/Math.max(1,kel.length-1));
 kel.forEach((k,i)=>{if(i)y+=sela;if(k==='logo'){muat(logo.h);doc.addImage(d.logo.d,'PNG',(L+R-logo.w)/2,y,logo.w,logo.h);y+=logo.h}else for(const [t,st,z,g] of k)para([[t,st]],{a:'tengah',z,garis:g})});

 const daftar=[],catat=(t,lv)=>daftar.push({t,lv,p:no()});
 const depan=no()+1;
 if(d.pengantar.length){halaman();judul('KATA PENGANTAR');catat('KATA PENGANTAR',0);isi(d.pengantar);if(d.kota){para(`${d.kota}, ${d.tahun}`,{a:'kanan',sebelum:18});para('Penulis',{a:'kanan'})}}
 /* daftar isi: tempatnya dihitung dulu, nomornya diisi setelah semua halaman jadi */
 halaman();judul('DAFTAR ISI');
 const rencana=[...(d.pengantar.length?[['KATA PENGANTAR',0]]:[]),...d.bab.flatMap(b=>[[b.judul,0],...b.sub.map(s=>[s.judul,1])]),...(d.pustaka.length?[['DAFTAR PUSTAKA',0]]:[]),...(d.nyata?[['PERNYATAAN PENGGUNAAN AI',0]]:[])];
 const tempat=rencana.map(([t,lv])=>{const x=L+lv*.75*cm,{o}=baris([[t,'normal']],Z,x,x,R-34);const h=tinggi(Z);return o.map((b,i)=>{muat(h);const q={p:no(),y,x,t:b.k.map(k=>k.p.map(v=>v[0]).join('')).join(' '),w:b.w,akhir:i===o.length-1};y+=h;baru=false;return q})});
 const badan=no()+1;
 for(const b of d.bab){halaman();judul(b.judul);catat(b.judul,0);b.sub.forEach((s,i)=>{para([[s.judul,'bold']],{a:'kiri',sebelum:i?12:0,sesudah:3,ikut:2});catat(s.judul,1);isi(s.blok)})}
 if(d.pustaka.length){halaman();judul('DAFTAR PUSTAKA');catat('DAFTAR PUSTAKA',0);for(const s of d.pustaka)para(s.runs.map(([t,i])=>[t,i?'italic':'normal']),{a:'kiri',l0:L,l1:L+IND,sp:1.15,sesudah:8,url:s.url})}
 if(d.nyata){halaman();judul('PERNYATAAN PENGGUNAAN AI');catat('PERNYATAAN PENGGUNAAN AI',0);para(d.nyata,{l0:L+IND})}

 const rom=n=>{let r='';for(const [v,s] of [[10,'x'],[9,'ix'],[5,'v'],[4,'iv'],[1,'i']])while(n>=v){r+=s;n-=v}return r},nomor=p=>p<badan?rom(p-depan+1):String(p-badan+1);
 tempat.forEach((bs,i)=>{const e=daftar[i];for(const q of bs){doc.setPage(q.p);gaya('normal',Z);const h=tinggi(Z),y0=q.y+h*.5+Z*.32;doc.text(q.t,q.x,y0);
  if(q.akhir){const n=nomor(e.p),wn=doc.getTextWidth(n),wt=doc.getTextWidth('.'),dari=q.x+q.w+3,ke=R-wn-3,k=Math.floor((ke-dari)/wt);if(k>0)doc.text('.'.repeat(k),ke-k*wt,y0);doc.text(n,R-wn,y0)}
  doc.link(q.x,q.y,R-q.x,h,{pageNumber:e.p})}});
 for(let p=depan;p<=no();p++){doc.setPage(p);gaya('normal',Z);const n=nomor(p);doc.text(n,(L+R-doc.getTextWidth(n))/2,H-1.5*cm)}
 for(const e of daftar)if(!e.lv)doc.outline.add(null,e.t,{pageNumber:e.p});
 doc.setProperties({title:d.judul});
 return doc.output('blob');
};
