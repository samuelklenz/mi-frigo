// Mi Frigo — lógica de la app (Supabase: cuentas, frigos compartidos y sincronización en directo)
{
const SUPABASE_URL = 'https://wzftwyqpwjmfumaypank.supabase.co';
const SUPABASE_KEY = 'sb_publishable_7kuC7WE3RB4gl6xQU2rvQw_S6IvVXsh'; // clave pública (es segura en el navegador)
const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num = v => parseFloat(String(v ?? '').replace(',', '.'));
const CATS={lac:['Lácteos y huevos','🥛'],car:['Carne y pescado','🍗'],otr:['Otros y sobras','🍱'],fru:['Frutas','🍎'],ver:['Verduras','🥬'],beb:['Bebidas','🧃'],sal:['Salsas y condimentos','🥫']};
const DICT=[['leche','🥛','lac'],['huevo','🥚','lac'],['queso','🧀','lac'],['yogur','🥛','lac'],['mantequilla','🧈','lac'],['nata','🥛','lac'],['pollo','🍗','car'],['pavo','🍗','car'],['carne','🥩','car'],['ternera','🥩','car'],['cerdo','🥩','car'],['filete','🥩','car'],['hamburguesa','🥩','car'],['jamón','🥓','car'],['jamon','🥓','car'],['bacon','🥓','car'],['beicon','🥓','car'],['chorizo','🌭','car'],['salchicha','🌭','car'],['pescado','🐟','car'],['salmón','🐟','car'],['salmon','🐟','car'],['merluza','🐟','car'],['atún','🐟','car'],['atun','🐟','car'],['gamba','🦐','car'],['langostino','🦐','car'],['tomate','🍅','ver'],['lechuga','🥬','ver'],['espinaca','🥬','ver'],['zanahoria','🥕','ver'],['pimiento','🫑','ver'],['cebolla','🧅','ver'],['ajo','🧄','ver'],['patata','🥔','ver'],['brócoli','🥦','ver'],['brocoli','🥦','ver'],['pepino','🥒','ver'],['calabacín','🥒','ver'],['calabacin','🥒','ver'],['berenjena','🍆','ver'],['champiñ','🍄','ver'],['seta','🍄','ver'],['maíz','🌽','ver'],['maiz','🌽','ver'],['aguacate','🥑','fru'],['manzana','🍎','fru'],['plátano','🍌','fru'],['platano','🍌','fru'],['naranja','🍊','fru'],['mandarina','🍊','fru'],['limón','🍋','fru'],['limon','🍋','fru'],['fresa','🍓','fru'],['uva','🍇','fru'],['pera','🍐','fru'],['melocot','🍑','fru'],['cereza','🍒','fru'],['kiwi','🥝','fru'],['piña','🍍','fru'],['sandía','🍉','fru'],['sandia','🍉','fru'],['melón','🍈','fru'],['melon','🍈','fru'],['agua','💧','beb'],['zumo','🧃','beb'],['refresco','🥤','beb'],['coca','🥤','beb'],['cerveza','🍺','beb'],['vino','🍷','beb'],['ketchup','🥫','sal'],['mayonesa','🥫','sal'],['mostaza','🥫','sal'],['salsa','🥫','sal'],['tomate frito','🥫','sal'],['pan','🍞','otr'],['pizza','🍕','otr'],['pasta','🍝','otr'],['arroz','🍚','otr'],['chocolate','🍫','otr'],['tarta','🍰','otr'],['sobras','🍱','otr']];
const guess=n=>{const l=String(n).toLowerCase();let best=null;for(const d of DICT)if(l.includes(d[0])&&(!best||d[0].length>best[0].length))best=d;return best?{emoji:best[1],cat:best[2]}:{emoji:'🍱',cat:'otr'}};

/* ---------- estado ---------- */
let S={fridge:[],shop:[],bought:[],plan:{}};
let user=null, hogar=null, hogares=[], channel=null, loadT=null;

/* ---------- utilidades UI ---------- */
function toast(t){const e=$('#toast');e.textContent=t;e.classList.remove('hide');clearTimeout(e._t);e._t=setTimeout(()=>e.classList.add('hide'),2800)}
function openModal(html){$('#sheet').innerHTML=html;$('#modal').classList.remove('hide')}
function closeModal(){$('#modal').classList.add('hide')}
$('#modal').addEventListener('click',e=>{if(e.target.id==='modal')closeModal()});
const catOpts=sel=>Object.entries(CATS).map(([k,v])=>`<option value="${k}"${k===sel?' selected':''}>${v[0]}</option>`).join('');
async function q(p){const {data,error}=await p;if(error){toast('No se pudo guardar: '+error.message);throw error}return data}
function show(id){for(const s of ['auth','setup','app'])$('#'+s).classList.toggle('hide',s!==id);$('#nav').classList.toggle('hide',id!=='app');$('#hogarBtn').classList.toggle('hide',id!=='app')}

/* ---------- cargar datos y sincronizar ---------- */
async function load(){if(!hogar)return;const h=hogar.id;
  const [p,c,pl]=await Promise.all([
    sb.from('frigo_productos').select('*').eq('hogar_id',h).order('created_at'),
    sb.from('frigo_compra').select('*').eq('hogar_id',h).order('created_at'),
    sb.from('frigo_plan').select('*').eq('hogar_id',h)]);
  if(p.error||c.error||pl.error){$('#sync').textContent='Sin conexión';return}
  S.fridge=p.data.map(r=>({id:r.id,name:r.nombre,brand:r.marca||'',web:r.marca_web||'',qty:+r.cantidad,unit:r.unidad,cat:r.cat,emoji:r.emoji}));
  S.shop=c.data.filter(r=>r.estado==='pendiente').map(r=>({id:r.id,name:r.nombre,qty:r.cantidad}));
  S.bought=c.data.filter(r=>r.estado==='comprado').map(r=>({id:r.id,name:r.nombre,brand:r.marca||'',web:r.marca_web||'',qty:num(r.cantidad)||1,cat:r.cat,emoji:r.emoji}));
  S.plan={};for(const r of pl.data){(S.plan[r.fecha]=S.plan[r.fecha]||{})[r.comida]=r.texto}
  $('#sync').textContent='';renderData()}
const refresh=()=>{clearTimeout(loadT);loadT=setTimeout(load,250)};
function subscribe(){if(channel)sb.removeChannel(channel);const h=hogar.id;channel=sb.channel('frigo-'+h);
  for(const t of ['frigo_productos','frigo_compra','frigo_plan']){
    channel.on('postgres_changes',{event:'*',schema:'public',table:t,filter:'hogar_id=eq.'+h},refresh);
    channel.on('postgres_changes',{event:'DELETE',schema:'public',table:t},refresh)}
  channel.subscribe()}
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&hogar)refresh()});

/* ---------- cuentas ---------- */
let aMode='in';
$('#aseg').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;aMode=b.dataset.a;$('#aseg').querySelectorAll('button').forEach(x=>x.classList.toggle('on',x===b));
  $('#aNameL').classList.toggle('hide',aMode!=='up');$('#aGo').textContent=aMode==='up'?'Crear cuenta':'Entrar';$('#aPass').autocomplete=aMode==='up'?'new-password':'current-password';$('#aMsg').classList.add('hide')});
function aMsg(t,err){const m=$('#aMsg');m.textContent=t;m.className='msg'+(err?' err':'');}
const traduce=m=>/Invalid login/i.test(m)?'Email o contraseña incorrectos':/Email not confirmed/i.test(m)?'Tienes que confirmar tu email: revisa tu correo (y la carpeta de spam)':/already registered/i.test(m)?'Ese email ya tiene cuenta: pulsa «Entrar»':/at least 6/i.test(m)?'La contraseña debe tener al menos 6 caracteres':/rate limit|security purposes/i.test(m)?'Demasiados intentos seguidos, espera un minuto y vuelve a probar':m;
$('#aform').addEventListener('submit',async e=>{e.preventDefault();const b=$('#aGo');b.disabled=true;
  const email=$('#aEmail').value.trim(),password=$('#aPass').value;
  try{if(aMode==='up'){const {data,error}=await sb.auth.signUp({email,password,options:{data:{nombre:$('#aName').value.trim()},emailRedirectTo:location.origin+location.pathname}});
      if(error)throw error;if(!data.session){const r2=await sb.auth.signInWithPassword({email,password});if(r2.error)aMsg('¡Cuenta creada! Te hemos enviado un email: ábrelo para confirmar y luego entra aquí.')}}
    else{const {error}=await sb.auth.signInWithPassword({email,password});if(error)throw error}
  }catch(err){aMsg(traduce(err.message||''),true)}finally{b.disabled=false}});
$('#aForgot').addEventListener('click',async()=>{const email=$('#aEmail').value.trim();if(!email){aMsg('Escribe tu email arriba y vuelve a pulsar aquí.',true);$('#aEmail').focus();return}
  const {error}=await sb.auth.resetPasswordForEmail(email,{redirectTo:location.origin+location.pathname});aMsg(error?traduce(error.message):'Te hemos enviado un email para cambiar la contraseña.',!!error)});
function newPassModal(){openModal(`<h3>Nueva contraseña</h3><label>Escribe tu nueva contraseña<input id="np" type="password" minlength="6" autocomplete="new-password"></label><button class="btn p" id="npOk">Guardar</button>`);
  $('#npOk').onclick=async()=>{const {error}=await sb.auth.updateUser({password:$('#np').value});if(error){toast(traduce(error.message));return}closeModal();toast('Contraseña cambiada')}}
const myName=()=>user?.user_metadata?.nombre||(user?.email||'').split('@')[0];

/* ---------- frigos (hogares) ---------- */
async function loadHogares(){const {data,error}=await sb.from('frigo_hogares').select('*').order('created_at');if(error){toast('Sin conexión');return []}return data}
async function afterLogin(){sb.rpc('app_registrar',{p_app:'mi-frigo'}).then(()=>{},()=>{});/* panel de usuarios */hogares=await loadHogares();if(!hogares.length){hogar=null;show('setup');return}
  let saved=null;try{saved=localStorage.getItem('frigoHogar')}catch(e){}
  enterHogar(hogares.find(h=>h.id===saved)||hogares[0])}
function enterHogar(h){hogar=h;try{localStorage.setItem('frigoHogar',h.id)}catch(e){}
  $('#hogarBtn').textContent='🏠 '+h.nombre;show('app');fitStage();subscribe();load();renderFrigos()}
function sMsg(t){const m=$('#sMsg');m.textContent=t;m.classList.toggle('hide',!t)}
async function crear(nombre){const {data,error}=await sb.rpc('frigo_crear_hogar',{p_nombre:nombre,p_mi_nombre:myName()});if(error)throw error;hogares=await loadHogares();enterHogar(data);invitar(true)}
async function unirse(code){const {data,error}=await sb.rpc('frigo_unirse',{p_codigo:code,p_mi_nombre:myName()});if(error)throw error;hogares=await loadHogares();enterHogar(data);toast('Te has unido a «'+data.nombre+'»')}
$('#newForm').addEventListener('submit',async e=>{e.preventDefault();try{await crear($('#newName').value)}catch(err){sMsg(err.message)}});
$('#joinForm').addEventListener('submit',async e=>{e.preventDefault();const c=$('#joinCode').value.trim();if(!c)return;try{await unirse(c)}catch(err){sMsg(/No existe/.test(err.message)?'No existe ningún frigo con ese ID':err.message)}});
$('#sOut').onclick=()=>sb.auth.signOut();
async function invitar(nuevo){const {data}=await sb.from('frigo_miembros').select('nombre').eq('hogar_id',hogar.id);
  openModal(`<h3>${nuevo?'¡Frigo creado! ':''}ID de tu frigo</h3><p style="margin:0">Pásale este código a quien quieras que comparta <b>${esc(hogar.nombre)}</b>. Tendrá que crearse una cuenta, ir a «Frigos» y escribir este ID:</p>
  <div class="code">${esc(hogar.codigo)}</div><button class="btn p" id="cpy">📋 Copiar invitación</button>
  <p class="mute" style="margin:0">Ya compartís este frigo: ${esc((data||[]).map(m=>m.nombre||'alguien').join(', '))}</p><button class="btn" id="mOk">Cerrar</button>`);
  $('#mOk').onclick=closeModal;
  $('#cpy').onclick=()=>copyInvite(hogar)}
$('#hogarBtn').addEventListener('click',()=>go('frigos'));
let miembros=[];
async function renderFrigos(){$('#fUser').textContent='Sesión: '+(user?.email||'');
  const el=$('#flist2');
  if(!hogares.length){el.innerHTML='<div class="empty card">Aún no tienes ningún frigo. Crea uno o únete con un ID.</div>';return}
  const {data}=await sb.from('frigo_miembros').select('hogar_id,nombre');miembros=data||[];
  el.innerHTML=hogares.map(h=>{const on=hogar&&h.id===hogar.id;const ms=miembros.filter(m=>m.hogar_id===h.id).map(m=>m.nombre||'alguien');
    return `<div class="card fc${on?' on':''}"><h3>🏠 ${esc(h.nombre)} ${on?'<span class="act">Usando ahora</span>':''}</h3>
    <div class="idrow"><span class="mute">ID:</span><span class="idbox">${esc(h.codigo)}</span><button class="btn" data-copy="${esc(h.id)}">📋 Copiar invitación</button></div>
    <p class="mute" style="margin:0 0 10px">👥 ${ms.length} ${ms.length===1?'persona':'personas'}: ${esc(ms.join(', '))}</p>
    <div class="row">${on?'':`<button class="btn p" data-use="${esc(h.id)}">Usar este frigo</button>`}<button class="btn" data-leave="${esc(h.id)}" style="color:var(--acc2)">Salir</button></div></div>`}).join('')}
async function copyInvite(h){const t=`¡Únete a mi frigo «${h.nombre}» en Mi Frigo! Entra en ${location.origin+location.pathname} , crea tu cuenta, ve a «Frigos» y escribe este ID: ${h.codigo}`;
  try{await navigator.clipboard.writeText(t);toast('Invitación copiada, pégala en WhatsApp')}catch(e){toast('El ID es: '+h.codigo)}}
$('#flist2').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;
  if(b.dataset.copy)copyInvite(hogares.find(h=>h.id===b.dataset.copy));
  if(b.dataset.use){enterHogar(hogares.find(h=>h.id===b.dataset.use));go('frigo');toast('Ahora usas «'+hogar.nombre+'»')}
  if(b.dataset.leave){const h=hogares.find(x=>x.id===b.dataset.leave);
    openModal(`<h3>¿Salir de «${esc(h.nombre)}»?</h3><p style="margin:0">Dejarás de ver este frigo. Los demás lo seguirán usando. Para volver necesitarás su ID: <b>${esc(h.codigo)}</b></p><div class="g2"><button class="btn" id="lNo">Cancelar</button><button class="btn p" id="lYes">Salir</button></div>`);
    $('#lNo').onclick=closeModal;$('#lYes').onclick=async()=>{await q(sb.from('frigo_miembros').delete().eq('hogar_id',h.id).eq('user_id',user.id));closeModal();
      hogares=await loadHogares();if(hogar&&hogar.id===h.id){if(channel)sb.removeChannel(channel);channel=null;hogar=null}
      if(!hogares.length){show('setup');return}if(!hogar)enterHogar(hogares[0]);renderFrigos();toast('Has salido del frigo')}}});
$('#fNew').addEventListener('submit',async e=>{e.preventDefault();try{await crear($('#fNewName').value);$('#fNewName').value=''}catch(err){toast(err.message)}});
$('#fJoin').addEventListener('submit',async e=>{e.preventDefault();const c=$('#fJoinId').value.trim();if(!c)return;try{await unirse(c);$('#fJoinId').value='';go('frigo')}catch(err){toast(/No existe/.test(err.message)?'No existe ningún frigo con ese ID':err.message)}});
$('#fOut').onclick=()=>sb.auth.signOut();

/* ---------- IA ---------- */
const blobB64=b=>new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>res(String(r.result).split(',')[1]);r.onerror=rej;r.readAsDataURL(b)});
async function ai(prompt,blob){const body={prompt};if(blob){body.image=await blobB64(blob);body.media_type='image/jpeg'}
  const {data,error}=await sb.functions.invoke('frigo-ia',{body});
  if(error)throw {code:'ia'};if(data&&data.error)throw {code:data.error};return data.text||''}
function parseJSON(t){const a=t.indexOf('{'),b=t.lastIndexOf('}');if(a<0||b<0)throw new Error('sin json');return JSON.parse(t.slice(a,b+1))}
function aiErr(e){const c=e&&e.code;toast(c==='sin_clave'?'La IA todavía no está activada en esta app. Mientras, puedes añadir todo a mano.':c==='limite'?'Demasiadas peticiones, espera un minuto':c==='imagen_grande'?'La foto es demasiado grande':'No se pudo, prueba otra vez')}

/* ---------- operaciones de datos ---------- */
async function addToFridge(it){const n=String(it.name||'').trim();if(!n)return;
  const br=String(it.brand||'').trim().slice(0,60);
  const ex=S.fridge.find(f=>f.name.toLowerCase()===n.toLowerCase()&&(f.brand||'').toLowerCase()===br.toLowerCase());
  if(ex){ex.qty=+(ex.qty||0)+(+it.qty||1);await q(sb.from('frigo_productos').update({cantidad:ex.qty}).eq('id',ex.id))}
  else{const g=guess(n);const row={hogar_id:hogar.id,nombre:n.slice(0,80),cantidad:+it.qty||1,unidad:it.unit||'ud',cat:CATS[it.cat]?it.cat:g.cat,emoji:it.emoji||g.emoji,marca:br,marca_web:cleanWeb(it.web)};
    const d=await q(sb.from('frigo_productos').insert(row).select().single());S.fridge.push({id:d.id,name:d.nombre,brand:d.marca||'',web:d.marca_web||'',qty:+d.cantidad,unit:d.unidad,cat:d.cat,emoji:d.emoji})}}
const updProd=(f)=>q(sb.from('frigo_productos').update({nombre:f.name,marca:(f.brand||'').slice(0,60),marca_web:cleanWeb(f.web),cantidad:f.qty,unidad:f.unit,cat:f.cat,emoji:f.emoji}).eq('id',f.id));
const delProd=id=>q(sb.from('frigo_productos').delete().eq('id',id));

/* ---------- FRIGO 3D ---------- */
const x_web=p=>cleanWeb(p&&p.web);
const label=f=>f.name+(f.brand?' · '+f.brand:'');
/* ---------- logos de marcas ---------- */
const BRAND_WEB={hacendado:'mercadona.es','bosque verde':'mercadona.es',deliplus:'mercadona.es',mercadona:'mercadona.es',carrefour:'carrefour.es',dia:'dia.es',lidl:'lidl.es',milbona:'lidl.es',eroski:'eroski.es',alcampo:'alcampo.es',auchan:'alcampo.es',consum:'consum.es',aldi:'aldi.es','el corte ingles':'elcorteingles.es',pascual:'calidadpascual.com','leche pascual':'calidadpascual.com','central lechera asturiana':'centrallecheraasturiana.es',kaiku:'kaiku.es',danone:'danone.com',activia:'danone.com',actimel:'danone.com',nestle:'nestle.es','la lechera':'nestle.es',nesquik:'nestle.es','coca-cola':'coca-cola.com','coca cola':'coca-cola.com',cocacola:'coca-cola.com',pepsi:'pepsi.com',mahou:'mahou.es','estrella damm':'estrelladamm.com',cruzcampo:'cruzcampo.es',heineken:'heineken.com',elpozo:'elpozo.com','el pozo':'elpozo.com',campofrio:'campofrio.es',heinz:'heinz.com',barilla:'barilla.com',kelloggs:'kelloggs.es',pescanova:'pescanova.es','red bull':'redbull.com',redbull:'redbull.com',monster:'monsterenergy.com',oreo:'oreo.com',kinder:'kinder.com',nutella:'nutella.com',valor:'valor.es','don simon':'donsimon.com',bezoya:'bezoya.es','font vella':'fontvella.es',lanjaron:'lanjaron.com','solan de cabras':'solandecabras.es',chovi:'chovi.com',calvo:'grupocalvo.com',ybarra:'ybarra.es','garcia baquero':'garciabaquero.com','casa tarradellas':'casatarradellas.es',tarradellas:'casatarradellas.es',navidul:'navidul.es',gallo:'pastasgallo.es','cola cao':'colacao.es',colacao:'colacao.es',nocilla:'nocilla.es'};
const norm=t=>String(t||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[’'´`]/g,'').trim();
function cleanWeb(w){return String(w||'').toLowerCase().trim().replace(/^https?:\/\//,'').replace(/^www\./,'').split(/[\/?#\s]/)[0].slice(0,100)}
let logoCache={};try{logoCache=JSON.parse(localStorage.getItem('frigoLogos')||'{}')}catch(e){}
function logoDomains(brand,web){const b=norm(brand);if(!b)return [];
  if(b in logoCache)return logoCache[b]?[logoCache[b]]:[];
  const slug=b.replace(/[^a-z0-9]/g,'');const out=[cleanWeb(web),BRAND_WEB[b],BRAND_WEB[b.replace(/-/g,' ')],slug&&slug+'.com',slug&&slug+'.es'].filter(Boolean);
  return [...new Set(out)]}
const favURL=d=>'https://www.google.com/s2/favicons?domain='+encodeURIComponent(d)+'&sz=128';
function icon(f){const ds=logoDomains(f.brand,f.web);const em=esc(f.emoji||'🍱');if(!ds.length)return em;
  return `<img class="logo" src="${favURL(ds[0])}" data-d="${esc(ds[0])}" data-try="${esc(ds.slice(1).join('|'))}" data-brand="${esc(norm(f.brand))}" data-emoji="${em}" alt="${esc(f.brand)}" title="${esc(f.brand)}" draggable="false">`}
function saveLogo(brand,d){logoCache[brand]=d;try{localStorage.setItem('frigoLogos',JSON.stringify(logoCache))}catch(e){}}
function logoNext(img){const rest=(img.dataset.try||'').split('|').filter(Boolean);
  if(rest.length){img.dataset.d=rest[0];img.dataset.try=rest.slice(1).join('|');img.src=favURL(rest[0]);return}
  saveLogo(img.dataset.brand,'');img.replaceWith(document.createTextNode(img.dataset.emoji||'🍱'))}
document.addEventListener('load',e=>{const t=e.target;if(!(t instanceof HTMLImageElement)||!t.classList.contains('logo'))return;
  if(t.naturalWidth<=16)logoNext(t);else if(!(t.dataset.brand in logoCache))saveLogo(t.dataset.brand,t.dataset.d)},true);
document.addEventListener('error',e=>{const t=e.target;if(t instanceof HTMLImageElement&&t.classList.contains('logo'))logoNext(t)},true);
const brandTag=b=>b?` <small class="marca">${esc(b)}</small>`:'';
let ry=-22,doorOpen=true;
const ZONES=[{cats:['lac'],y:132},{cats:['car'],y:222},{cats:['otr'],y:310},{cats:['fru','ver'],y:412}];
function itemHTML(f,x,y,z){return `<div class="it" data-id="${esc(f.id)}" title="${esc(label(f))}" style="transform:translate3d(${x}px,${y-40}px,${z}px) rotateY(calc(var(--ry) * -1))">${icon(f)}${f.qty>1?`<i>${esc(+f.qty)}</i>`:''}</div>`}
function renderFridge(){
  let h=`<div class="fr" style="--ry:${ry}deg">
  <div class="face" style="width:280px;height:420px;transform:translateZ(-100px)"></div>
  <div class="face" style="width:200px;height:420px;left:40px;transform:rotateY(-90deg) translateZ(140px)"></div>
  <div class="face" style="width:200px;height:420px;left:40px;transform:rotateY(90deg) translateZ(140px)"></div>
  <div class="face" style="width:280px;height:200px;top:110px;transform:rotateX(90deg) translateZ(210px)"></div>
  <div class="face" style="width:280px;height:200px;top:110px;transform:rotateX(-90deg) translateZ(210px)"></div>
  <div class="face outer" style="width:200px;height:420px;left:40px;transform:rotateY(90deg) translateZ(143px)"></div>
  <div class="lamp"></div>`;
  for(const y of [132,222,310])h+=`<div class="shelf" style="top:110px;transform:rotateX(90deg) translateZ(${210-y}px)"></div>`;
  for(const z of ZONES){const its=S.fridge.filter(f=>z.cats.includes(f.cat));const show=its.slice(0,12);
    show.forEach((f,i)=>{const back=i<6;const k=back?i:i-6;h+=itemHTML(f,14+k*43,z.y-(back?6:0),back?-55:38)});
    if(its.length>12)h+=`<div class="it more" style="transform:translate3d(220px,${z.y-30}px,60px) rotateY(calc(var(--ry) * -1))" data-more="1">+${its.length-12}</div>`}
  h+=`<div class="drawer"></div>`;
  const dItems=S.fridge.filter(f=>f.cat==='beb'||f.cat==='sal');const bins=[[],[],[]];
  dItems.forEach((f,i)=>bins[Math.min(2,Math.floor(i/6))].push(f));
  h+=`<div class="door" id="door" style="--door:${doorOpen?'-118deg':'0deg'}"><div class="dout"><span>${esc(hogar?hogar.nombre:'Mi frigo')} · ${S.fridge.length}</span></div><div class="din">${bins.map(b=>`<div class="bin">${b.map(f=>`<div class="it" data-id="${esc(f.id)}" title="${esc(label(f))}">${icon(f)}${f.qty>1?`<i>${esc(+f.qty)}</i>`:''}</div>`).join('')}</div>`).join('')}</div></div></div>`;
  $('#zoom').innerHTML=h;
}
function fitStage(){const w=$('#stage').clientWidth;if(!w)return;const s=Math.min(1,w/430);const z=$('#zoom');z.style.setProperty('--s',s);z.style.marginLeft=(-110*s)+'px'}
const fitRO=new ResizeObserver(fitStage);fitRO.observe($('#stage'));
{let down=null,moved=false,start=0;const st=$('#stage');
  st.addEventListener('pointerdown',e=>{down=e.clientX;start=ry;moved=false});
  st.addEventListener('pointermove',e=>{if(down===null)return;const dx=e.clientX-down;if(Math.abs(dx)>6)moved=true;if(moved){ry=Math.max(-50,Math.min(40,start+dx*.35));const fr=st.querySelector('.fr');if(fr)fr.style.setProperty('--ry',ry+'deg')}});
  addEventListener('pointerup',()=>{down=null});
  st.addEventListener('click',e=>{if(moved){moved=false;return}const it=e.target.closest('.it');
    if(it&&it.dataset.id&&(doorOpen||!e.target.closest('.door'))){editItem(it.dataset.id);return}
    if(it&&it.dataset.more){$('#flist').scrollIntoView({behavior:'smooth'});return}
    if(e.target.closest('.door')){doorOpen=!doorOpen;$('#door').style.setProperty('--door',doorOpen?'-118deg':'0deg')}});
}
function renderList(){const el=$('#flist');if(!S.fridge.length){el.innerHTML='<div class="empty card">Tu frigo está vacío. Haz una foto o añade productos a mano.</div>';return}
  el.innerHTML=Object.entries(CATS).map(([k,v])=>{const its=S.fridge.filter(f=>f.cat===k);if(!its.length)return'';
    return `<div class="cat">${esc(v[0])}</div>`+its.map(f=>`<div class="item"><span class="em">${icon(f)}</span><span class="nm" data-edit="${esc(f.id)}" style="cursor:pointer">${esc(f.name)}${brandTag(f.brand)}</span><button class="qb" data-dec="${esc(f.id)}" aria-label="Quitar uno">−</button><span class="qty">${esc(+f.qty)} ${esc(f.unit==='ud'?'':f.unit)}</span><button class="qb" data-inc="${esc(f.id)}" aria-label="Añadir uno">+</button><button class="x" data-del="${esc(f.id)}" aria-label="Borrar">✕</button></div>`).join('')}).join('')}
$('#flist').addEventListener('click',async e=>{const b=e.target.closest('[data-inc],[data-dec],[data-del],[data-edit]');if(!b)return;
  const id=b.dataset.inc||b.dataset.dec||b.dataset.del||b.dataset.edit;const f=S.fridge.find(x=>x.id===id);if(!f)return;
  if(b.dataset.edit){editItem(id);return}
  if(b.dataset.inc){f.qty=+f.qty+1;renderFrigo();await updProd(f)}
  if(b.dataset.dec){f.qty=+f.qty-1;if(f.qty<=0){S.fridge=S.fridge.filter(x=>x.id!==id);renderFrigo();await delProd(id)}else{renderFrigo();await updProd(f)}}
  if(b.dataset.del){S.fridge=S.fridge.filter(x=>x.id!==id);renderFrigo();await delProd(id)}});
function renderFrigo(){renderFridge();renderList()}

/* ---------- marcas desde Open Food Facts (base de datos pública de alimentos) ---------- */
const marcasCache=new Map();let marcasCtl=null;
const bonita=b=>{b=String(b).replace(/^[a-z]{2}:/,'').replace(/-/g,' ').replace(/\s+/g,' ').trim();return b===b.toLowerCase()?b.replace(/(^|\s)\S/g,c=>c.toUpperCase()):b};
async function buscarMarcas(nombre){const key=norm(nombre);if(key.length<3)return [];if(marcasCache.has(key))return marcasCache.get(key);
  if(marcasCtl)marcasCtl.abort();marcasCtl=new AbortController();const sig=marcasCtl.signal;
  const pedir=async q=>{const r=await fetch('https://search.openfoodfacts.org/search?q='+encodeURIComponent(q)+'&fields=brands&page_size=100&langs=es&facets=brands',{signal:sig});return r.ok?r.json():{}};
  const cuenta={};const sumar=(b,n)=>{b=bonita(b);if(!b||b.length>30||/^other$/i.test(b))return;const k=norm(b);const c=cuenta[k]=cuenta[k]||{n:0,v:{}};c.n+=n;c.v[b]=(c.v[b]||0)+n};
  const juntar=d=>{for(const i of d?.facets?.brands?.items||[])sumar(i.name,i.count);for(const h of d?.hits||[])for(const b of h.brands||[])sumar(b,1)};
  juntar(await pedir(nombre+' countries:"en:spain"'));
  if(Object.keys(cuenta).length<4)juntar(await pedir(nombre));
  const lista=Object.values(cuenta).sort((a,b)=>b.n-a.n).map(c=>Object.entries(c.v).sort((a,b)=>b[1]-a[1])[0][0]).slice(0,30);
  marcasCache.set(key,lista);return lista}
function setupBrand(){const sel=$('#mBrandSel'),inp=$('#mBrand'),st=$('#mbSt'),name=$('#mName');let t=null;
  const pintar=lista=>{const cur=inp.value.trim();const opts=[...lista];if(cur&&!opts.some(o=>norm(o)===norm(cur)))opts.unshift(cur);
    sel.innerHTML=`<option value="">— Sin marca —</option>${opts.map(o=>`<option${norm(o)===norm(cur)?' selected':''}>${esc(o)}</option>`).join('')}<option value="__otra">✏️ Otra marca (escribirla)</option>`;
    if(!inp.classList.contains('hide'))sel.value='__otra'};
  const buscar=async()=>{const n=name.value.trim();if(n.length<3){st.textContent='(opcional)';return}
    st.textContent='· buscando marcas…';
    try{const l=await buscarMarcas(n);if(name.value.trim()!==n)return;pintar(l);st.textContent=l.length?`· ${l.length} marcas encontradas`:'· no hay marcas, escríbela si quieres'}
    catch(e){if(e.name!=='AbortError')st.textContent='· sin conexión con la base de marcas'}};
  sel.addEventListener('change',()=>{if(sel.value==='__otra'){inp.classList.remove('hide');inp.value='';inp.focus()}else{inp.classList.add('hide');inp.value=sel.value}});
  name.addEventListener('input',()=>{clearTimeout(t);t=setTimeout(buscar,600)});
  buscar()}
function itemForm(f){return `<label>Nombre<input id="mName" value="${esc(f.name||'')}" placeholder="Ej: yogur natural"></label>
  <label>Marca <span class="mute" style="font-weight:400" id="mbSt">(opcional)</span>
    <select id="mBrandSel"><option value="">— Sin marca —</option>${f.brand?`<option selected>${esc(f.brand)}</option>`:''}<option value="__otra">✏️ Otra marca (escribirla)</option></select>
    <input id="mBrand" class="hide" value="${esc(f.brand||'')}" maxlength="60" placeholder="Escribe la marca"></label>
  <label>Web de la marca <span class="mute" style="font-weight:400">(opcional, para su logo)</span><input id="mWeb" value="${esc(f.web||'')}" maxlength="100" placeholder="Ej: danone.es" inputmode="url" autocapitalize="off"></label>
  <div class="g2"><label>Cantidad<input id="mQty" inputmode="decimal" value="${esc(f.qty||1)}"></label>
  <label>Unidad<select id="mUnit">${['ud','g','kg','ml','L','paquete'].map(u=>`<option${u===(f.unit||'ud')?' selected':''}>${u}</option>`).join('')}</select></label></div>
  <div class="g2"><label>Dónde va<select id="mCat">${catOpts(f.cat||'otr')}</select></label><label>Icono<input id="mEmo" value="${esc(f.emoji||'🍱')}" maxlength="4"></label></div>`}
$('#addBtn').addEventListener('click',()=>{openModal(`<h3>Añadir al frigo</h3>${itemForm({})}<div class="g2"><button class="btn" id="mCancel">Cancelar</button><button class="btn p" id="mOk">Añadir</button></div>`);
  const n=$('#mName');n.focus();setupBrand();n.addEventListener('input',()=>{const g=guess(n.value);$('#mCat').value=g.cat;$('#mEmo').value=g.emoji});
  $('#mCancel').onclick=closeModal;$('#mOk').onclick=async()=>{if(!n.value.trim()){n.focus();return}
    const it={name:n.value,brand:$('#mBrand').value,web:$('#mWeb').value,qty:num($('#mQty').value)||1,unit:$('#mUnit').value,cat:$('#mCat').value,emoji:$('#mEmo').value.trim()||'🍱'};closeModal();
    await addToFridge(it);renderFrigo();toast('Añadido al frigo')}});
function editItem(id){const f=S.fridge.find(x=>x.id===id);if(!f)return;
  openModal(`<h3><span class="em">${icon(f)}</span> ${esc(label(f))}</h3>${itemForm(f)}<div class="g2"><button class="btn" id="mDel" style="color:var(--acc2)">Se ha acabado</button><button class="btn p" id="mOk">Guardar</button></div>`);setupBrand();
  $('#mDel').onclick=async()=>{S.fridge=S.fridge.filter(x=>x.id!==id);closeModal();renderFrigo();toast('Quitado del frigo');await delProd(id)};
  $('#mOk').onclick=async()=>{f.name=$('#mName').value.trim()||f.name;f.brand=$('#mBrand').value.trim().slice(0,60);f.web=cleanWeb($('#mWeb').value);if(f.web)delete logoCache[norm(f.brand)];f.qty=num($('#mQty').value)||1;f.unit=$('#mUnit').value;f.cat=$('#mCat').value;f.emoji=$('#mEmo').value.trim()||f.emoji;closeModal();renderFrigo();await updProd(f)}}

/* ---------- ESCÁNER (frigo, compra y ticket) ---------- */
async function shrink(file,max=1280){const bmp=await createImageBitmap(file);const k=Math.min(1,max/Math.max(bmp.width,bmp.height));const c=document.createElement('canvas');c.width=Math.round(bmp.width*k);c.height=Math.round(bmp.height*k);c.getContext('2d').drawImage(bmp,0,0,c.width,c.height);return new Promise(r=>c.toBlob(r,'image/jpeg',.85))}
$('#scanIn').addEventListener('change',e=>{const f=e.target.files[0];e.target.value='';scanPhoto(f,'fridge')});
$('#scanBuy').addEventListener('change',e=>{const f=e.target.files[0];e.target.value='';scanPhoto(f,'bought')});
$('#scanTicket').addEventListener('change',e=>{const f=e.target.files[0];e.target.value='';scanPhoto(f,'ticket')});
async function scanPhoto(file,target){if(!file)return;const ticket=target==='ticket';const buy=target==='bought'||ticket;
  const url=URL.createObjectURL(file);
  openModal(`<h3>${ticket?'Leyendo tu ticket…':buy?'Escaneando tu compra…':'Escaneando tu frigo…'}</h3><img class="preview" src="${url}" alt="Foto"><p><span class="spin"></span>${ticket?'Leyendo los productos del ticket':'Buscando alimentos en la foto'}</p>`);
  try{const blob=await shrink(file,ticket?2000:1280);
    const what=ticket?`Es la foto de un TICKET de compra de supermercado español. Lee cada línea del ticket. Las líneas suelen estar abreviadas (ej: "LECHE SEMI DESN 1L", "PECH POLLO", "YOG NAT"): tradúcelas a un nombre normal y corto (ej: "leche semidesnatada", "pechuga de pollo", "yogur natural"). La cantidad es el número de unidades de esa línea (si pone "2 x" o hay un número delante, úsalo; si es a peso, pon 1). Ignora lo que NO es comida ni bebida (bolsas, droguería, limpieza, higiene), los precios, el total, el IVA y los descuentos. Lista`:`Eres un asistente que identifica alimentos en una foto ${buy?'de la compra del supermercado (productos sobre una mesa, en bolsas o en el carro)':'de un frigorífico o despensa'}. Lista`;
    const text=await ai(`${what} todos los alimentos y bebidas que se vean claramente. Responde SOLO con JSON, sin texto extra, con este formato:
{"productos":[{"nombre":"leche semidesnatada","marca":"Pascual","web":"calidadpascual.com","cantidad":2,"categoria":"lac","emoji":"🥛"}]}
Reglas: nombres en español, cortos y en minúscula, SIN la marca; marca = la marca comercial si se lee en el envase o en el ticket (ej: Danone, Hacendado, Coca-Cola), escrita como en el envase; si no se ve con seguridad, marca vacía "" (no la inventes); web = dominio de la web oficial de esa marca en España si lo conoces con seguridad (sin https ni www), si no ""; cantidad = unidades (número); categoria es una de: lac (lácteos y huevos), car (carne y pescado), fru (frutas), ver (verduras), beb (bebidas), sal (salsas y condimentos), otr (otros); emoji de comida que mejor lo represente. Si no se ve ningún alimento devuelve {"productos":[]}.`,blob);
    const list=(parseJSON(text).productos||[]).filter(p=>p&&p.nombre);
    if(!list.length){openModal(`<h3>No he visto alimentos</h3><img class="preview" src="${url}" alt=""><p>Prueba con una foto con más luz y más cerca, o añádelos a mano.</p><button class="btn p" id="mOk">Vale</button>`);$('#mOk').onclick=closeModal;return}
    openModal(`<h3>He encontrado ${list.length} productos</h3><p class="mute" style="margin:0">Quita los que no quieras y corrige la cantidad.</p><div>${list.map((p,i)=>`<div class="item"><input type="checkbox" checked data-i="${i}" style="width:22px;height:22px;min-height:auto"><span class="em">${esc(p.emoji||guess(p.nombre).emoji)}</span><span class="nm" style="display:grid;gap:4px">${esc(p.nombre)}<input data-b="${i}" value="${esc(p.marca||'')}" placeholder="Marca" maxlength="60" style="min-height:34px;padding:4px 8px;font-size:15px"></span><input data-q="${i}" value="${esc(+p.cantidad||1)}" inputmode="decimal" style="width:64px;min-height:38px"></div>`).join('')}</div><div class="g2"><button class="btn" id="mCancel">Cancelar</button><button class="btn p" id="mOk">${buy?'Añadir a compra hecha':'Añadir al frigo'}</button></div>`);
    $('#mCancel').onclick=closeModal;
    $('#mOk').onclick=async()=>{const sel=list.map((p,i)=>({p,ok:$(`[data-i="${i}"]`).checked,qty:num($(`[data-q="${i}"]`).value)||1,brand:$(`[data-b="${i}"]`).value.trim().slice(0,60),web:x_web(p)})).filter(x=>x.ok);closeModal();
      if(!buy){for(const x of sel)await addToFridge({name:x.p.nombre,brand:x.brand,web:x.web,qty:x.qty,cat:x.p.categoria,emoji:x.p.emoji});renderFrigo();toast(sel.length+' productos añadidos');return}
      const rows=sel.map(x=>{const g=guess(x.p.nombre);return {hogar_id:hogar.id,nombre:String(x.p.nombre).slice(0,80),cantidad:String(x.qty),estado:'comprado',marca:x.brand,marca_web:cleanWeb(x.web),cat:CATS[x.p.categoria]?x.p.categoria:g.cat,emoji:x.p.emoji||g.emoji}});
      if(rows.length)await q(sb.from('frigo_compra').insert(rows));
      const names=sel.map(x=>String(x.p.nombre).toLowerCase());
      const tachar=S.shop.filter(s=>{const sn=s.name.toLowerCase();return names.some(nm=>sn.includes(nm)||nm.includes(sn))}).map(s=>s.id);
      if(tachar.length)await q(sb.from('frigo_compra').delete().in('id',tachar));
      await load();toast(sel.length+' productos en «Compra hecha»'+(tachar.length?` · ${tachar.length} tachados de la lista`:''))};
  }catch(err){closeModal();aiErr(err)}}

/* ---------- RECETAS ---------- */
let rMode='normal';const recs={normal:[],sano:[]};
$('#rseg').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;rMode=b.dataset.m;$('#rseg').querySelectorAll('button').forEach(x=>x.classList.toggle('on',x===b));$('#rgo').className='btn '+(rMode==='sano'?'s':'p');renderRecs()});
const fridgeText=()=>S.fridge.length?S.fridge.map(f=>`${f.name} (${f.qty} ${f.unit})`).join(', '):'(el frigo está vacío)';
$('#rgo').addEventListener('click',async()=>{const b=$('#rgo');if(b.disabled)return;b.disabled=true;const old=b.textContent;b.innerHTML='<span class="spin"></span>Buscando recetas…';
  const sano=rMode==='sano';const mode=rMode;
  try{const text=await ai(`Eres un cocinero que propone recetas FÁCILES de casa en España. Ingredientes que hay en el frigo: ${fridgeText()}. Se supone que también hay sal, aceite, agua y especias básicas.
Lo que le apetece al usuario: "${$('#rq').value.trim()||'lo que mejor salga con lo que hay'}".
${$('#ronly').checked?'Usa SOLO ingredientes del frigo (más los básicos).':'Prioriza los ingredientes del frigo; puedes añadir pocos ingredientes que falten.'}
${sano?'Las recetas deben ser SALUDABLES: mucha verdura, poca grasa, cocinadas al horno, plancha o vapor, sin fritos ni azúcar añadido. Indica calorías aproximadas por ración y por qué es sana.':'Recetas normales, ricas y caseras.'}
Responde SOLO con JSON, sin texto extra:
{"recetas":[{"titulo":"...","tiempo":"20 min","dificultad":"Fácil","raciones":2,"kcal":450,"ingredientes":[{"nombre":"pollo","cantidad":"300 g","tengo":true}],"pasos":["..."],"porque":"por qué es sana (solo si es sana)"}]}
Da 3 recetas con pasos cortos y claros. "tengo" es true si el ingrediente está en el frigo.`);
    recs[mode]=(parseJSON(text).recetas||[]).filter(x=>x&&x.titulo);renderRecs();if(!recs[mode].length)toast('No han salido recetas, prueba otra cosa');
  }catch(e){aiErr(e)}finally{b.disabled=false;b.textContent=old}});
function renderRecs(){const list=recs[rMode];const el=$('#rout');
  if(!list.length){el.innerHTML=`<div class="empty">${rMode==='sano'?'🥗 Aquí saldrán recetas saludables':'🍝 Aquí saldrán tus recetas'} con lo que tienes en el frigo.</div>`;return}
  const sano=rMode==='sano';
  el.innerHTML=list.map((r,i)=>{const ing=Array.isArray(r.ingredientes)?r.ingredientes:[];const falta=ing.filter(x=>!x.tengo);
    return `<article class="card rec"><h3>${esc(r.titulo)}</h3><div class="tags"><span class="tag">⏱ ${esc(r.tiempo||'')}</span><span class="tag">${esc(r.dificultad||'Fácil')}</span>${r.raciones?`<span class="tag">${esc(r.raciones)} raciones</span>`:''}${sano&&r.kcal?`<span class="tag g">${esc(r.kcal)} kcal/ración</span>`:''}</div>
    ${sano&&r.porque?`<div class="why">💚 ${esc(r.porque)}</div>`:''}
    <ul class="ing">${ing.map(x=>`<li class="${x.tengo?'':'no'}">${x.tengo?'✔︎':'✗'} ${esc(x.nombre)} <span class="mute">${esc(x.cantidad||'')}</span></li>`).join('')}</ul>
    <ol>${(r.pasos||[]).map(p=>`<li>${esc(p)}</li>`).join('')}</ol>
    <div class="row">${falta.length?`<button class="btn" data-falta="${i}">🛒 Añadir lo que falta (${falta.length})</button>`:'<span class="tag g">Tienes todo ✓</span>'}<button class="btn" data-plan="${i}">📅 Al plan</button></div>
    <div class="planpick hide" id="pp${i}"><input type="date" id="pd${i}" value="${dkey(new Date())}"><select id="pm${i}"><option>Desayuno</option><option selected>Comida</option><option>Cena</option></select><button class="btn p" data-pok="${i}">Guardar</button></div></article>`}).join('')}
$('#rout').addEventListener('click',async e=>{const b=e.target.closest('button');if(!b)return;const list=recs[rMode];
  if(b.dataset.falta){const r=list[b.dataset.falta];const rows=(r.ingredientes||[]).filter(x=>!x.tengo&&!S.shop.some(s=>s.name.toLowerCase()===String(x.nombre).toLowerCase())).map(x=>({hogar_id:hogar.id,nombre:String(x.nombre).slice(0,80),cantidad:String(x.cantidad||''),estado:'pendiente'}));
    if(rows.length){await q(sb.from('frigo_compra').insert(rows));await load()}toast(rows.length?rows.length+' productos a la lista de la compra':'Ya estaban en la lista')}
  if(b.dataset.plan)$('#pp'+b.dataset.plan).classList.toggle('hide');
  if(b.dataset.pok){const i=b.dataset.pok;const d=$('#pd'+i).value;const m=$('#pm'+i).value.toLowerCase();if(!d)return;await savePlan(d,m,list[i].titulo);$('#pp'+i).classList.add('hide');toast('Guardado en el plan')}});

/* ---------- PLAN ---------- */
let wOff=0;const DN=['Lunes','Martes','Miércoles','Jueves','Viernes','Sábado','Domingo'];const MEALS=['desayuno','comida','cena'];
function dkey(d){return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')}
function weekDays(){const t=new Date();t.setHours(12,0,0,0);const m=new Date(t);m.setDate(t.getDate()-((t.getDay()+6)%7)+wOff*7);return [...Array(7)].map((_,i)=>{const d=new Date(m);d.setDate(m.getDate()+i);return d})}
async function savePlan(fecha,comida,texto){texto=String(texto||'').trim();(S.plan[fecha]=S.plan[fecha]||{})[comida]=texto;renderPlan();
  if(texto)await q(sb.from('frigo_plan').upsert({hogar_id:hogar.id,fecha,comida,texto}));
  else await q(sb.from('frigo_plan').delete().eq('hogar_id',hogar.id).eq('fecha',fecha).eq('comida',comida))}
function renderPlan(){const ds=weekDays();const f=d=>d.toLocaleDateString('es-ES',{day:'numeric',month:'short'});
  $('#wlabel').textContent=wOff===0?'Esta semana':`${f(ds[0])} – ${f(ds[6])}`;const today=dkey(new Date());
  const act=document.activeElement;if(act&&act.dataset&&act.dataset.d&&$('#days').contains(act))return; // no pisar lo que estás escribiendo
  $('#days').innerHTML=ds.map((d,i)=>{const k=dkey(d);const p=S.plan[k]||{};return `<div class="card day${k===today?' today':''}"><h3>${DN[i]} <span class="mute">${esc(f(d))}</span></h3>${MEALS.map(m=>`<div class="meal"><span>${m[0].toUpperCase()+m.slice(1)}</span><input data-d="${k}" data-m="${m}" value="${esc(p[m]||'')}" placeholder="—"></div>`).join('')}</div>`}).join('')}
$('#days').addEventListener('change',e=>{const t=e.target;if(!t.dataset.d)return;t.blur();savePlan(t.dataset.d,t.dataset.m,t.value)});
$('#wprev').onclick=()=>{wOff--;renderPlan()};$('#wnext').onclick=()=>{wOff++;renderPlan()};
async function aiWeek(sano,btn){if(btn.disabled)return;btn.disabled=true;const old=btn.textContent;btn.innerHTML='<span class="spin"></span>Pensando…';
  const ds=weekDays().map(dkey);
  try{const text=await ai(`Propón un menú semanal ${sano?'SALUDABLE y equilibrado (verdura, legumbre, pescado, poca grasa)':'casero, variado y fácil'} para España. Aprovecha estos ingredientes del frigo: ${fridgeText()}.
Responde SOLO con JSON: {"dias":[{"desayuno":"...","comida":"...","cena":"..."}]} con exactamente 7 días, de lunes a domingo. Nombres de plato cortos.`);
    const dias=parseJSON(text).dias||[];const rows=[];
    ds.forEach((k,i)=>{const d=dias[i];if(!d)return;MEALS.forEach(m=>{if(!(S.plan[k]||{})[m]&&d[m])rows.push({hogar_id:hogar.id,fecha:k,comida:m,texto:String(d[m]).slice(0,200)})})});
    if(rows.length){await q(sb.from('frigo_plan').upsert(rows));await load()}
    toast(rows.length?'Menú rellenado (no toco lo que ya tenías)':'La semana ya estaba completa');
  }catch(e){aiErr(e)}finally{btn.disabled=false;btn.textContent=old}}
$('#wai').onclick=e=>aiWeek(false,e.currentTarget);$('#waiS').onclick=e=>aiWeek(true,e.currentTarget);

/* ---------- COMPRA ---------- */
$('#cseg').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;$('#cseg').querySelectorAll('button').forEach(x=>x.classList.toggle('on',x===b));$('#c-lista').classList.toggle('hide',b.dataset.c!=='lista');$('#c-hecha').classList.toggle('hide',b.dataset.c!=='hecha')});
$('#sform').addEventListener('submit',async e=>{e.preventDefault();const n=$('#sname').value.trim();if(!n)return;const qty=$('#sqty').value.trim();$('#sname').value='';$('#sqty').value='';$('#sname').focus();
  await q(sb.from('frigo_compra').insert({hogar_id:hogar.id,nombre:n.slice(0,80),cantidad:qty,estado:'pendiente'}));await load()});
$('#bform').addEventListener('submit',async e=>{e.preventDefault();const n=$('#bname').value.trim();if(!n)return;const g=guess(n);const qty=String(num($('#bqty').value)||1);$('#bname').value='';$('#bqty').value='';$('#bname').focus();
  await q(sb.from('frigo_compra').insert({hogar_id:hogar.id,nombre:n.slice(0,80),cantidad:qty,estado:'comprado',cat:g.cat,emoji:g.emoji}));await load()});
function renderShop(){
  $('#cseg').querySelector('[data-c=lista]').textContent=`🛒 Por comprar (${S.shop.length})`;$('#cseg').querySelector('[data-c=hecha]').textContent=`✅ Compra hecha (${S.bought.length})`;
  $('#slist').innerHTML=S.shop.length?S.shop.map(s=>`<div class="item"><button class="chk" data-buy="${esc(s.id)}" aria-label="Comprado"></button><span class="em">${esc(guess(s.name).emoji)}</span><span class="nm">${esc(s.name)}</span><span class="mute">${esc(s.qty||'')}</span><button class="x" data-sdel="${esc(s.id)}" aria-label="Borrar">✕</button></div>`).join(''):'<div class="empty">No te falta nada por comprar 🎉</div>';
  $('#blist').innerHTML=S.bought.length?S.bought.map(s=>`<div class="item"><span class="em">${icon(s)}</span><span class="nm">${esc(s.name)}${brandTag(s.brand)}</span><input data-bq="${esc(s.id)}" value="${esc(s.qty)}" inputmode="decimal" style="width:56px;min-height:38px;padding:4px 8px"><select data-bc="${esc(s.id)}">${catOpts(s.cat)}</select><button class="x" data-bdel="${esc(s.id)}" aria-label="Borrar">✕</button></div>`).join(''):'<div class="empty">Aquí aparece lo que vas comprando. Márcalo en «Por comprar», haz una foto o escríbelo aquí.</div>';
  $('#toFridge').classList.toggle('hide',!S.bought.length)}
$('#slist').addEventListener('click',async e=>{const b=e.target.closest('button');if(!b)return;
  if(b.dataset.buy){const s=S.shop.find(x=>x.id===b.dataset.buy);if(!s)return;const g=guess(s.name);
    S.shop=S.shop.filter(x=>x!==s);S.bought.push({id:s.id,name:s.name,brand:'',qty:num(s.qty)||1,cat:g.cat,emoji:g.emoji});renderShop();toast('Pasado a «Compra hecha»');
    await q(sb.from('frigo_compra').update({estado:'comprado',cantidad:String(num(s.qty)||1),cat:g.cat,emoji:g.emoji}).eq('id',s.id))}
  if(b.dataset.sdel){const id=b.dataset.sdel;S.shop=S.shop.filter(x=>x.id!==id);renderShop();await q(sb.from('frigo_compra').delete().eq('id',id))}});
$('#blist').addEventListener('click',async e=>{const b=e.target.closest('[data-bdel]');if(!b)return;const id=b.dataset.bdel;S.bought=S.bought.filter(x=>x.id!==id);renderShop();await q(sb.from('frigo_compra').delete().eq('id',id))});
$('#blist').addEventListener('change',async e=>{const t=e.target;const s=S.bought.find(x=>x.id===(t.dataset.bq||t.dataset.bc));if(!s)return;
  if(t.dataset.bq){s.qty=num(t.value)||1;await q(sb.from('frigo_compra').update({cantidad:String(s.qty)}).eq('id',s.id))}
  if(t.dataset.bc){s.cat=t.value;await q(sb.from('frigo_compra').update({cat:s.cat}).eq('id',s.id))}});
$('#toFridge').addEventListener('click',async()=>{const b=$('#toFridge');if(b.disabled)return;b.disabled=true;const items=[...S.bought];
  try{for(const it of items)await addToFridge(it);await q(sb.from('frigo_compra').delete().in('id',items.map(i=>i.id)));await load();toast(items.length+' productos guardados en el frigo 🧊')}finally{b.disabled=false}});

/* ---------- navegación ---------- */
$('#nav').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;go(b.dataset.v)});
function go(v){document.querySelectorAll('.view').forEach(x=>x.classList.toggle('on',x.id==='v-'+v));$('#nav').querySelectorAll('button').forEach(x=>x.classList.toggle('on',x.dataset.v===v));if(location.hash!=='#'+v)history.replaceState(null,'','#'+v);scrollTo(0,0);if(v==='frigo')fitStage();if(v==='frigos'&&user)renderFrigos()}
addEventListener('hashchange',()=>{const v=location.hash.slice(1);if(['frigo','recetas','plan','compra','frigos'].includes(v))go(v)});
function renderData(){renderFrigo();renderPlan();renderShop()}
renderRecs();
{const v=location.hash.slice(1);if(['recetas','plan','compra','frigos'].includes(v))go(v)}

/* ---------- arranque ---------- */
$('#sync').textContent='Cargando…';
let started=false;
sb.auth.onAuthStateChange((ev,session)=>{
  if(ev==='PASSWORD_RECOVERY')setTimeout(newPassModal,300);
  const nu=session?session.user:null;const changed=(nu&&nu.id)!==(user&&user.id);user=nu;
  if(!user){hogar=null;if(channel){sb.removeChannel(channel);channel=null}$('#sync').textContent='';show('auth');started=true;return}
  if(changed||!started){started=true;setTimeout(afterLogin,0)}});
}
