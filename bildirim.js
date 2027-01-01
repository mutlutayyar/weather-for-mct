// Bildirim metni. Hem uygulamanın arka plan betiği hem de GitHub'daki gönderici kullanır.
globalThis.havaBildirim={
 ana:{name:'İstanbul',lat:41.01,lon:28.98},
 url:p=>`https://api.open-meteo.com/v1/forecast?latitude=${p.lat.toFixed(2)}&longitude=${p.lon.toFixed(2)}&timezone=auto&timeformat=unixtime&forecast_days=2&hourly=temperature_2m,weather_code,precipitation_probability,precipitation,wind_gusts_10m&daily=weather_code,temperature_2m_max,temperature_2m_min`,
 // tur: 'sabah' günün tamamı, 'oglen' günün kalanı ve yarın
 metin(v,yer,tur,now=Date.now()/1000){
  const h=v.hourly,d=v.daily,z=v.timezone,karli=c=>(c>=71&&c<=77)||c===85||c===86,
   soz=c=>c===0?'açık':c<=2?'az bulutlu':c===3?'bulutlu':c<=48?'sisli':c<=57?'çiseleme':karli(c)?'karlı':c>=95?'fırtınalı':'yağmurlu',
   der=x=>Math.round(x)+'°',saat=t=>new Intl.DateTimeFormat('tr-TR',{hour:'2-digit',minute:'2-digit',hourCycle:'h23',timeZone:z}).format(new Date(t*1000)),
   gun=`${der(d.temperature_2m_max[0])} / ${der(d.temperature_2m_min[0])}, ${soz(d.weather_code[0])}`,
   i=Math.max(0,h.time.findLastIndex(t=>t<=now)),js=h.time.map((_,j)=>j).filter(j=>j>=i&&h.time[j]<d.time[1]),
   olay=[[j=>h.weather_code[j]>=95,'fırtına'],[j=>karli(h.weather_code[j]),'kar'],[j=>h.precipitation_probability[j]>=50&&h.precipitation[j]>=.2,'yağmur'],[j=>h.wind_gusts_10m[j]>=60,'sert rüzgâr']].map(([f,s])=>[js.find(f),s]).find(x=>x[0]!=null),
   uyari=!olay?'Yağış beklenmiyor.':olay[0]===i?`Şu anda ${olay[1]} var.`:`${saat(h.time[olay[0]])} civarı ${olay[1]} bekleniyor.`;
  if(tur==='sabah')return{t:'Bugün '+gun,b:`${yer}. ${uyari}`};
  const os=js.filter(j=>h.time[j]<d.time[0]+18*3600),ak=h.time.findIndex(t=>t>=d.time[0]+20*3600),say={};os.forEach(j=>{const s=soz(h.weather_code[j]);say[s]=(say[s]||0)+1});
  const baskin=Object.keys(say).sort((a,b)=>say[b]-say[a])[0],bas=os.length?`Öğleden sonra ${der(Math.max(...os.map(j=>h.temperature_2m[j])))}, ${baskin}`:'Bugün '+gun;
  return{t:bas,b:`${yer}. ${ak>i?'Akşam '+der(h.temperature_2m[ak])+'. ':''}${uyari} Yarın ${der(d.temperature_2m_max[1])} / ${der(d.temperature_2m_min[1])}, ${soz(d.weather_code[1])}.`}}};
