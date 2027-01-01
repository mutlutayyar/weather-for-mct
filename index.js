// Weather for MCT bildirim göndericisi (Cloudflare Worker). Uygulama kendini /kayit adresine kaydeder,
// zamanlayıcı her gün 07:50 ve 12:30'da (Türkiye) gönderir. Kayıtlar yalnız bu hesabın KV deposunda durur, günlüğe yazılmaz.
import './bildirim.js';
const H=globalThis.havaBildirim,IZIN='https://mutlutayyar.github.io',enc=new TextEncoder(),EN_COK=5;
const b=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0)),u=x=>btoa(String.fromCharCode(...new Uint8Array(x))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const birles=(...a)=>{const r=new Uint8Array(a.reduce((n,x)=>n+x.length,0));let i=0;for(const x of a){r.set(x,i);i+=x.length}return r};
const hk=async(ikm,salt,info,n)=>new Uint8Array(await crypto.subtle.deriveBits({name:'HKDF',hash:'SHA-256',salt,info},await crypto.subtle.importKey('raw',ikm,'HKDF',false,['deriveBits']),n*8));
async function sifrele(metin,ua,auth){const P={name:'ECDH',namedCurve:'P-256'},e=await crypto.subtle.generateKey(P,true,['deriveBits']),as=new Uint8Array(await crypto.subtle.exportKey('raw',e.publicKey)),salt=crypto.getRandomValues(new Uint8Array(16));
 const gizli=new Uint8Array(await crypto.subtle.deriveBits({name:'ECDH',public:await crypto.subtle.importKey('raw',ua,P,false,[])},e.privateKey,256)),ikm=await hk(gizli,auth,birles(enc.encode('WebPush: info\0'),ua,as),32);
 const key=await crypto.subtle.importKey('raw',await hk(ikm,salt,enc.encode('Content-Encoding: aes128gcm\0'),16),'AES-GCM',false,['encrypt']),iv=await hk(ikm,salt,enc.encode('Content-Encoding: nonce\0'),12);
 return birles(salt,new Uint8Array([0,0,16,0,as.length]),as,new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv},key,birles(enc.encode(metin),new Uint8Array([2])))))}
async function gonder(s,mesaj){const q=u(enc.encode('{"typ":"JWT","alg":"ES256"}'))+'.'+u(enc.encode(JSON.stringify({aud:new URL(s.e).origin,exp:Math.floor(Date.now()/1000)+12*3600,sub:IZIN+'/hava/'})));
 const key=await crypto.subtle.importKey('jwk',{kty:'EC',crv:'P-256',x:s.k.x,y:s.k.y,d:s.k.d},{name:'ECDSA',namedCurve:'P-256'},false,['sign']),imza=u(await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},key,enc.encode(q)));
 const r=await fetch(s.e,{method:'POST',redirect:'manual',headers:{TTL:'10800',Urgency:'high','Content-Encoding':'aes128gcm','Content-Type':'application/octet-stream',Authorization:`vapid t=${q}.${imza}, k=${u(birles(new Uint8Array([4]),b(s.k.x),b(s.k.y)))}`},body:await sifrele(JSON.stringify(mesaj),b(s.p),b(s.a)),signal:AbortSignal.timeout(20000)});
 await r.body?.cancel();return r.status}
const ad=async e=>'tel:'+u(await crypto.subtle.digest('SHA-256',enc.encode(e)));
const gecerli=(s,env)=>{try{const h=new URL(s.e);return s.e.length<1000&&(env.YER_TEST==='1'||h.protocol==='https:'&&h.hostname.endsWith('.push.apple.com')&&!h.port)&&b(s.p).length===65&&b(s.a).length===16&&[s.k.x,s.k.y,s.k.d].every(v=>b(v).length===32)}catch{return false}};
async function kaydet(req,env){const ham=await req.text();let s;try{s=ham.length<3000&&JSON.parse(ham)}catch{}
 if(!s||!gecerli(s,env))return[400,{hata:'gecersiz'}];
 const k=await ad(s.e);if(await env.HAVA_KAYIT.get(k))return[200,{tamam:true}];
 // Yalnız Apple'ın kabul ettiği gerçek bir telefon saklanır. İlk bildirim aynı zamanda denemedir.
 const kod=await gonder(s,{k:'deneme',t:'Bildirimler açıldı',b:'Her gün 07:50 ve 12:30’da hava durumu gelecek.'}).catch(()=>0);
 if(kod<200||kod>299)return[502,{hata:'apple',kod}];
 const eski=(await env.HAVA_KAYIT.list({prefix:'tel:'})).keys.sort((x,y)=>(x.metadata?.t||0)-(y.metadata?.t||0));
 for(const x of eski.slice(0,Math.max(0,eski.length-EN_COK+1)))await env.HAVA_KAYIT.delete(x.name);
 await env.HAVA_KAYIT.put(k,JSON.stringify({e:s.e,p:s.p,a:s.a,k:{x:s.k.x,y:s.k.y,d:s.k.d}}),{metadata:{t:Date.now()}});return[200,{tamam:true,yeni:true}]}
async function hepsine(tur,gun,env){const {keys}=await env.HAVA_KAYIT.list({prefix:'tel:'}),son=(await env.HAVA_KAYIT.get('son:'+tur,'json'))||{},tamam=son.gun===gun?son.tamam:[],bekleyen=keys.filter(x=>!tamam.includes(x.name));
 if(!bekleyen.length)return console.log(tur,keys.length?'bugün gönderilmiş':'kayıtlı telefon yok');
 let m={t:'Günün havası hazır',b:'Tahmini görmek için dokun.'};for(let i=0;i<2;i++)try{const r=await fetch(H.url(H.ana),{signal:AbortSignal.timeout(8000)});if(!r.ok)throw 0;m=H.metin(await r.json(),H.ana.name,tur);break}catch{}
 for(const x of bekleyen){const s=await env.HAVA_KAYIT.get(x.name,'json');if(!s)continue;let kod=0;for(let i=0;i<3;i++){kod=await gonder(s,{k:tur,...m}).catch(()=>0);if(kod&&kod<500&&kod!==429)break;await new Promise(r=>setTimeout(r,3000))}
  console.log(tur,'Apple yanıtı',kod);if(kod>=200&&kod<300)tamam.push(x.name);if(kod===404||kod===410)await env.HAVA_KAYIT.delete(x.name)}
 await env.HAVA_KAYIT.put('son:'+tur,JSON.stringify({gun,tamam}))}
const sayfa=o=>`<!doctype html><html lang="tr"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Weather for MCT</title><body style="font:20px/1.5 system-ui;margin:0;padding:15vh 24px;text-align:center"><h1 style="font-size:28px">Gönderici hazır</h1><p>Bu ekranın fotoğrafını Claude’a gönder.</p><p style="font-size:24px;overflow-wrap:anywhere"><b>${o}</b></p>`;
export default{
 async fetch(req,env){const url=new URL(req.url),cors={'Access-Control-Allow-Origin':IZIN,'Access-Control-Allow-Headers':'Content-Type','Access-Control-Allow-Methods':'POST','Access-Control-Max-Age':'86400',Vary:'Origin'};
  if(url.pathname==='/kayit'){if(req.method==='OPTIONS')return new Response(null,{status:204,headers:cors});
   if(req.method==='POST'){const[durum,y]=await kaydet(req,env).catch(()=>[500,{hata:'sunucu'}]);return Response.json(y,{status:durum,headers:cors})}}
  if(url.pathname==='/'&&req.method==='GET')return new Response(sayfa(url.host),{headers:{'Content-Type':'text/html; charset=utf-8','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'"}});
  return new Response('Yok',{status:404})},
 async scheduled(ev,env){const z=new Date(ev.scheduledTime+3*3600e3);await hepsine(z.getUTCHours()<10?'sabah':'oglen',z.toISOString().slice(0,10),env)}};
