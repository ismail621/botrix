const $=id=>document.getElementById(id);
let token=sessionStorage.getItem('botrix_t')||"";
async function api(path,opt={}){
 const r=await fetch(SUPABASE_URL+path,{...opt,headers:{apikey:SUPABASE_KEY,'Content-Type':'application/json',...(token&&{Authorization:'Bearer '+token}),...opt.headers}});
 const t=await r.text();
 if(!r.ok)throw {status:r.status,body:t};
 return t?JSON.parse(t):null;
}
function el(tag,props={},...kids){const e=Object.assign(document.createElement(tag),props);e.append(...kids);return e}
const say=t=>$('msg').textContent=t;
function logout(text=""){token="";sessionStorage.removeItem('botrix_t');$('app').hidden=true;$('login').hidden=false;say(text)}
// check() ترجع true لو الحساب مسموح له
function auth(check,denied,start){
 const enter=async()=>{
  try{ if(!await check()){logout(denied);return} $('login').hidden=true;$('app').hidden=false;say('');start() }
  catch(e){logout(e.status===401?'الجلسة خلصت، ادخل تاني.':'مش قادر أكمل الدخول. اتأكد إن upgrade.sql اتشغّل.')}
 };
 $('login').onsubmit=async e=>{e.preventDefault();token="";
  try{const s=await api('/auth/v1/token?grant_type=password',{method:'POST',body:JSON.stringify({email:$('em').value,password:$('pw').value})});
   token=s.access_token;sessionStorage.setItem('botrix_t',token);$('pw').value='';await enter();
  }catch(_){logout('راجع الإيميل وكلمة السر.')}
 };
 $('out').onclick=()=>logout();
 if(token)enter();
}
// قايمة طلبات العملاء (مشتركة بين الأدمن والمدير)
function requestsView(box,canDelete){
 let rows=[];
 const q=el('input',{placeholder:'دوّر بالاسم أو الرقم أو النوع',type:'search'});
 const f=el('select',{},el('option',{value:'new',textContent:'الجديدة'}),el('option',{value:'done',textContent:'اللي خلصت'}),el('option',{value:'all',textContent:'الكل'}));
 const count=el('p'),list=el('div',{className:'stack'});
 const act=async fn=>{try{await fn();await load()}catch(_){say('العملية ما نجحتش، حاول تاني.')}};
 const csv=()=>{
  const cell=v=>{v=String(v??'');if(/^[=+\-@]/.test(v))v="'"+v;return '"'+v.replace(/"/g,'""')+'"'};
  const data=[['التاريخ','الاسم','التليفون','الطلب','التفاصيل','خلص'],...rows.map(x=>[new Date(x.created_at).toLocaleString('ar-EG'),x.name,x.phone,x.kind,x.details,x.done?'أيوه':'لأ'])];
  const a=el('a',{href:URL.createObjectURL(new Blob(['\ufeff'+data.map(r=>r.map(cell).join(',')).join('\n')],{type:'text/csv'})),download:'botrix-requests.csv'});a.click();
 };
 const draw=()=>{
  count.textContent=`جديد: ${rows.filter(x=>!x.done).length} · خلص: ${rows.filter(x=>x.done).length} · الكل: ${rows.length}`;
  const s=q.value.trim().toLowerCase();
  const shown=rows.filter(x=>(f.value==='all'||x.done===(f.value==='done'))&&(x.name+x.phone+x.kind).toLowerCase().includes(s));
  list.replaceChildren(...shown.map(x=>{
   let n=x.phone.replace(/\D/g,'');if(n.startsWith('0'))n='2'+n;
   const bar=el('div',{className:'row'},
    el('button',{textContent:x.done?'رجّعه جديد':'تم',onclick:()=>act(()=>api('/rest/v1/requests?id=eq.'+x.id,{method:'PATCH',body:JSON.stringify({done:!x.done})}))}),
    el('a',{className:'btn ghost',href:'tel:'+x.phone.replace(/[^\d+]/g,''),textContent:'اتصال'}),
    el('a',{className:'btn ghost',href:'https://wa.me/'+n,target:'_blank',rel:'noopener',textContent:'واتساب'}));
   if(canDelete)bar.append(el('button',{className:'danger',textContent:'امسح',onclick:()=>confirm('تمسح الطلب ده نهائي؟')&&act(()=>api('/rest/v1/requests?id=eq.'+x.id,{method:'DELETE'}))}));
   return el('article',{className:'card'+(x.done?' done':'')},el('h3',{textContent:x.kind}),el('p',{textContent:x.name+' · '+x.phone}),el('p',{textContent:x.details||''}),el('p',{textContent:new Date(x.created_at).toLocaleString('ar-EG')}),bar);
  }));
  if(!shown.length)list.append(el('p',{textContent:'مفيش طلبات هنا.'}));
 };
 async function load(){
  if(!token)return;
  try{rows=await api('/rest/v1/requests?select=*&order=created_at.desc');draw()}
  catch(e){e.status===401?logout('الجلسة خلصت، ادخل تاني.'):say('مش قادر أجيب الطلبات.')}
 }
 q.oninput=f.onchange=draw;
 box.replaceChildren(el('div',{className:'row'},q,f,el('button',{className:'ghost',textContent:'تحديث',onclick:load}),el('button',{className:'ghost',textContent:'نزّل Excel (CSV)',onclick:csv})),count,list);
 load();setInterval(load,30000);
}
