/* Menghubungkan aplikasi makalah ke server: kode akses, kuota, panggilan AI, dan unduhan. */
{
const ls={get:k=>{try{return localStorage.getItem(k)}catch{return null}},set:(k,v)=>{try{v==null?localStorage.removeItem(k):localStorage.setItem(k,v)}catch{}}};
let kode=ls.get('mkl-kode'),id=ls.get('mkl-id');
const galat=(code,server)=>Object.assign(new Error(server),{code,server});
const api=async(jalur,o={})=>{let r;try{r=await fetch('/api/'+jalur,{...o,headers:{authorization:'Bearer '+(kode||''),...(o.body?{'content-type':'application/json'}:{})}})}catch(e){if(e.name==='AbortError')throw e;throw galat('jaringan','Koneksi terputus. Periksa internet, lalu lanjutkan.')}
 if(r.ok)return r;const x=await r.json().catch(()=>({}));if(x.galat==='kode'||x.galat==='habis')minta(x.pesan);throw galat(x.galat||'server',x.pesan||'Terjadi gangguan di server.')};
const buka=async signal=>{const x=await(await api('makalah',{method:'POST',signal})).json();id=x.id;ls.set('mkl-id',id);sisa(x.sisa)};
const sample=async(prompt,o={})=>{
 if(!kode){minta();throw galat('kode','Masukkan kode akses dulu.')}
 if(!id)await buka(o.signal);
 const kirim=()=>api('ai',{method:'POST',signal:o.signal,body:JSON.stringify({makalah:id,prompt,cari:!!o.webSearch})});
 let r;try{r=await kirim()}catch(e){if(e.code!=='makalah')throw e;await buka(o.signal);r=await kirim()}
 const baca=r.body.getReader(),d=new TextDecoder();let sisaBaris='',text='';
 for(;;){let x;try{x=await baca.read()}catch(e){if(e.name==='AbortError')throw e;throw galat('jaringan','Koneksi terputus. Periksa internet, lalu lanjutkan.')}
  if(x.done)break;sisaBaris+=d.decode(x.value,{stream:true});const b=sisaBaris.split('\n');sisaBaris=b.pop();
  for(const l of b){if(!l)continue;const y=JSON.parse(l);if(y.d){text+=y.d;o.onText?.({text,delta:y.d})}if(y.galat)throw galat(y.galat,y.pesan);if(y.selesai)return {text,truncated:y.truncated,sources:y.sources}}}
 throw galat('jaringan','Koneksi terputus sebelum selesai. Coba lanjutkan.')};
sample.limits=async()=>({webSearch:true});
const save=async({filename,data})=>{const a=document.createElement('a');a.href=URL.createObjectURL(data);a.download=filename;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),6e4)};
window.claude={use:async n=>n==='sample'?sample:n==='downloads'?{save}:null};
addEventListener('makalah-baru',()=>{id=null;ls.set('mkl-id',null)});

let kotak,lencana;
const sisa=n=>{if(lencana){lencana.textContent=kode?(n==null?'Kode akses':`Sisa ${n} makalah`):'Masukkan kode'}};
const minta=pesan=>{if(!kotak)return;kotak.querySelector('#ak-pesan').textContent=pesan||'';kotak.querySelector('#ak-kode').value=kode||'';if(!kotak.open)kotak.showModal()};
const muat=async()=>{const x=await(await api('saya')).json();sisa(x.sisa);return x};
addEventListener('DOMContentLoaded',()=>{
 lencana=document.createElement('button');lencana.id='lencana';lencana.onclick=()=>minta();document.querySelector('header h1').after(lencana);
 kotak=document.createElement('dialog');kotak.id='ak';
 kotak.innerHTML=`<form><h2>Masukkan kode akses</h2><p>Satu kuota terpakai saat AI mulai mengerjakan makalah. Perbaikan pada makalah yang sama tidak memotong kuota lagi, selama batas pemakaiannya belum habis.</p><label>Kode akses<input id="ak-kode" autocomplete="off" autocapitalize="characters" placeholder="EDR-XXXX-XXXX-XXXX" required></label><label class="cek"><input type="checkbox" id="ak-setuju" required><span>Saya berusia 18 tahun atau lebih, akan meninjau hasilnya, dan mengikuti <a href="/ketentuan" target="_blank">ketentuan</a>, termasuk mencantumkan bantuan AI atau meminta izin sebelum mengumpulkan.</span></label><p id="ak-pesan" role="alert"></p><div class="col"><button class="pri">Masuk</button><button type="button" id="ak-tutup">Lihat-lihat dulu</button></div><p><a href="/#harga">Belum punya kode? Lihat paket</a></p></form>`;
 document.body.append(kotak);kotak.querySelector('#ak-setuju').checked=!!kode;
 kotak.querySelector('#ak-tutup').onclick=()=>kotak.close();
 kotak.querySelector('form').onsubmit=async e=>{e.preventDefault();const lama=kode;kode=kotak.querySelector('#ak-kode').value.trim().toUpperCase();
  try{await muat();if(kode!==lama){id=null;ls.set('mkl-id',null)}ls.set('mkl-kode',kode);kotak.close()}catch(x){kode=lama;kotak.querySelector('#ak-pesan').textContent=x.server}};
 sisa();if(kode)muat().catch(()=>{});else minta()});
}
