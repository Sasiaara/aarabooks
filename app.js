const memStore={};
let storageOk=true;
function lsGet(k){try{return localStorage.getItem(k);}catch(e){storageOk=false;return(k in memStore)?memStore[k]:null;}}
function lsSet(k,v){memStore[k]=v;try{localStorage.setItem(k,v);}catch(e){storageOk=false;}}
function lsJson(k,def){try{const r=lsGet(k);if(!r)return def;const p=JSON.parse(r);return(p!==null&&p!==undefined)?p:def;}catch(e){return def;}}

if('serviceWorker' in navigator && (location.protocol==='https:' || location.hostname==='localhost' || location.hostname==='127.0.0.1')){
  window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').catch(()=>{}));
}

let deferredPrompt=null;
window.addEventListener('beforeinstallprompt',e=>{
  e.preventDefault();deferredPrompt=e;
  const b=document.getElementById('installBtn');if(b)b.style.display='inline-flex';
});
async function installApp(){
  if(!deferredPrompt)return;
  deferredPrompt.prompt();
  const{outcome}=await deferredPrompt.userChoice;
  if(outcome==='accepted')document.getElementById('installBtn').style.display='none';
  deferredPrompt=null;
}

function upNet(){
  const e=document.getElementById('netStatus');if(!e)return;
  e.textContent=navigator.onLine?'Online':'Offline Mode';
  e.style.background=navigator.onLine?'rgba(5,150,105,.85)':'rgba(234,179,8,.9)';
}
window.addEventListener('online',upNet);window.addEventListener('offline',upNet);upNet();

const DEF={shopTa:'ஆரா புத்தகங்கள் (Aara Books)',shopEn:'Aara Books',address:'',phone:'',upi:'sasithangaswamy@okhdfcbank',nextBillNo:1001};
let settings=lsJson('ab_settings',{...DEF});
if(!settings||typeof settings!=='object')settings={...DEF};
let books=lsJson('ab_books',[]);if(!Array.isArray(books))books=[];
let customers=lsJson('ab_customers',[]);if(!Array.isArray(customers))customers=[];
let bills=lsJson('ab_bills',[]);if(!Array.isArray(bills))bills=[];

if(!storageOk || location.protocol==='file:' || location.protocol==='content:'){
  document.getElementById('envWarn').style.display='block';
}

let cart=[],curBill=null,curPdf=null,curImgBlob=null,pendNew=false,qrInst=null,scTarget='bill',scLock=false,torchOn=false,lastScanCode='',lastScanAt=0,qrTimer=null;
let editingBillNo=null,activeCustBillsId=null;

function saveAll(){
  lsSet('ab_settings',JSON.stringify(settings));
  lsSet('ab_books',JSON.stringify(books));
  lsSet('ab_customers',JSON.stringify(customers));
  lsSet('ab_bills',JSON.stringify(bills));
}
function toast(m){const t=document.getElementById('toast');t.textContent=m;t.style.display='block';clearTimeout(t._tm);t._tm=setTimeout(()=>t.style.display='none',2400);}
function beep(){try{const c=new(window.AudioContext||window.webkitAudioContext)(),o=c.createOscillator(),g=c.createGain();o.connect(g);g.connect(c.destination);o.frequency.value=1200;g.gain.value=.15;o.start();setTimeout(()=>{o.stop();c.close();},100);}catch(e){}}
function vib(){try{if(navigator.vibrate)navigator.vibrate(70);}catch(e){}}
function esc(s){return String(s||'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));}
function normPhone(p){const d=String(p||'').replace(/\D/g,'');return d.length>=6?d:'';}

function om(id){
  const el=document.getElementById(id);
  if(el&&!el.classList.contains('open')){
    el.classList.add('open');
    try{if(!(history.state&&history.state.abModal))history.pushState({abModal:true},'');}catch(e){}
  }
}
function cm(id){const el=document.getElementById(id);if(el)el.classList.remove('open');}
window.addEventListener('popstate',()=>{
  const opens=[...document.querySelectorAll('.modal.open')];
  if(opens.length){
    const top=opens[opens.length-1];
    if(top.id==='scannerModal')closeScanner();
    else top.classList.remove('open');
    try{if(document.querySelectorAll('.modal.open').length)history.pushState({abModal:true},'');}catch(e){}
  }
});

document.addEventListener('click',e=>{
  if(!e.target.closest('#billSearchInput')&&!e.target.closest('#billSearchResults'))document.getElementById('billSearchResults').style.display='none';
  if(!e.target.closest('#custName')&&!e.target.closest('#custPhone')&&!e.target.closest('#custSugBox'))document.getElementById('custSugBox').style.display='none';
});

function switchTab(n,btn){
  document.querySelectorAll('.tab').forEach(p=>p.classList.remove('active'));
  document.getElementById('tab-'+n).classList.add('active');
  document.querySelectorAll('.bnav button').forEach(b=>b.classList.remove('active'));
  if(btn)btn.classList.add('active');
  else{const m={bill:0,books:1,customers:2,history:3,settings:4};document.querySelectorAll('.bnav button')[m[n]].classList.add('active');}
  if(n==='books')renderInv();if(n==='customers')renderCusts();if(n==='history')renderHist();if(n==='settings')loadSetUI();
}

function loadSetUI(){
  document.getElementById('hdrShopName').textContent=settings.shopTa||DEF.shopTa;
  document.getElementById('setTa').value=settings.shopTa||DEF.shopTa;
  document.getElementById('setEn').value=settings.shopEn||DEF.shopEn;
  document.getElementById('setAddr').value=settings.address||'';
  document.getElementById('setPh').value=settings.phone||'';
  document.getElementById('setUpi').value=settings.upi||DEF.upi;
  document.getElementById('setBillNo').value=settings.nextBillNo||1001;
  const lb=lsGet('ab_last_backup');
  document.getElementById('lastBackupTxt').textContent='கடைசி Backup: '+(lb||'இல்லை');
}
function saveSettings(){
  settings.shopTa=document.getElementById('setTa').value.trim()||DEF.shopTa;
  settings.shopEn=document.getElementById('setEn').value.trim()||DEF.shopEn;
  settings.address=document.getElementById('setAddr').value.trim();
  settings.phone=document.getElementById('setPh').value.trim();
  settings.upi=document.getElementById('setUpi').value.trim()||DEF.upi;
  settings.nextBillNo=parseInt(document.getElementById('setBillNo').value,10)||1001;
  saveAll();loadSetUI();updateTotals();toast('சேமிக்கப்பட்டது!');
}

function clearCust(){document.getElementById('custName').value='';document.getElementById('custPhone').value='';document.getElementById('custSugBox').style.display='none';}
function renderCustSug(){
  const qn=document.getElementById('custName').value.trim().toLowerCase(),qp=document.getElementById('custPhone').value.trim().toLowerCase();
  const box=document.getElementById('custSugBox');
  if((!qn&&!qp)||!customers.length){box.style.display='none';return;}
  const hits=customers.filter(c=>(qn&&(c.name||'').toLowerCase().includes(qn))||(qp&&(c.phone||'').toLowerCase().includes(qp))).slice(0,8);
  if(!hits.length){box.style.display='none';return;}
  box.innerHTML=hits.map(c=>`<div class="srow" onclick="selCust('${c.id}')"><div><b>${esc(c.name)}</b>${c.note?` <small>(${esc(c.note)})</small>`:''}</div><span class="pill">${esc(c.phone||'-')}</span></div>`).join('');
  box.style.display='block';
}
function selCust(id){const c=customers.find(x=>x.id===id);if(!c)return;document.getElementById('custName').value=c.name;document.getElementById('custPhone').value=c.phone||'';document.getElementById('custSugBox').style.display='none';}
function upsertCust(name,phone){
  const cn=(name||'').trim(),cp=(phone||'').trim(),np=normPhone(cp);
  if((!cn||cn==='Walk-in Customer')&&!cp)return null;
  let ex=np?customers.find(c=>normPhone(c.phone)===np):null;
  if(!ex&&cn)ex=customers.find(c=>(c.name||'').toLowerCase()===cn.toLowerCase()&&!normPhone(c.phone));
  if(ex){if(cn&&cn!=='Walk-in Customer')ex.name=cn;if(cp)ex.phone=cp;return ex.id;}
  const nc={id:'CU'+Date.now(),name:cn||cp,phone:cp,note:''};
  customers.unshift(nc);return nc.id;
}
function getCustBills(c){
  const np=normPhone(c.phone),cn=(c.name||'').trim().toLowerCase();
  return bills.filter(b=>{
    if(b.custId&&b.custId===c.id)return true;
    const bp=normPhone(b.custPhone);
    if(np&&bp)return np===bp;
    return cn&&cn!=='walk-in customer'&&(b.custName||'').trim().toLowerCase()===cn;
  });
}
function openCustModal(id=null){
  document.getElementById('editCuId').value=id||'';
  if(id){const c=customers.find(x=>x.id===id);document.getElementById('cmTit').textContent='வாடிக்கையாளர் திருத்த';document.getElementById('cmName').value=c.name;document.getElementById('cmPhone').value=c.phone||'';document.getElementById('cmNote').value=c.note||'';}
  else{document.getElementById('cmTit').textContent='புதிய வாடிக்கையாளர்';document.getElementById('cmName').value='';document.getElementById('cmPhone').value='';document.getElementById('cmNote').value='';}
  om('custModal');
}
function saveCustModal(){
  const id=document.getElementById('editCuId').value,name=document.getElementById('cmName').value.trim(),phone=document.getElementById('cmPhone').value.trim(),note=document.getElementById('cmNote').value.trim();
  if(!name&&!phone){alert('பெயர் அல்லது போன் எண் உள்ளிடவும்');return;}
  if(id){const i=customers.findIndex(x=>x.id===id);customers[i]={...customers[i],name:name||phone,phone,note};}
  else customers.unshift({id:'CU'+Date.now(),name:name||phone,phone,note});
  saveAll();cm('custModal');renderCusts();toast('சேமிக்கப்பட்டது!');
}
function delCust(id){if(!confirm('நீக்கவா?'))return;customers=customers.filter(c=>c.id!==id);saveAll();renderCusts();}
function billCust(id){cm('custBillsModal');selCust(id);switchTab('bill');toast('பில்லில் சேர்க்கப்பட்டது!');}
function renderCusts(){
  const q=(document.getElementById('custSearch').value||'').toLowerCase();
  const f=customers.filter(c=>(c.name||'').toLowerCase().includes(q)||(c.phone||'').toLowerCase().includes(q)||(c.note||'').toLowerCase().includes(q));
  const box=document.getElementById('custListBox');
  if(!f.length){box.innerHTML='<div class="card" style="text-align:center;color:var(--m)">வாடிக்கையாளர்கள் இல்லை</div>';return;}
  box.innerHTML=f.map(c=>{
    const cb=getCustBills(c),sp=cb.reduce((s,b)=>s+(b.total||0),0);
    const cr=cb.filter(b=>b.payMode==='Credit').reduce((s,b)=>s+(b.total||0),0);
    return `<div class="card">
      <div class="btw">
        <div>
          <strong>${esc(c.name)}</strong>
          <div style="font-size:12px;color:var(--m)">📞 ${esc(c.phone||'-')} ${c.note?'• '+esc(c.note):''}</div>
          <div style="font-size:11.5px;color:var(--p);margin-top:2px">பில்கள்: <b>${cb.length}</b> • மொத்தம்: <b>₹${sp.toFixed(0)}</b>${cr>0?` • <span style="color:var(--d);font-weight:700">நிலுவை: ₹${cr.toFixed(0)}</span>`:''}</div>
        </div>
        <button class="btn bsm bp" onclick="openCustBills('${c.id}')">📋 பில்கள்</button>
      </div>
      <div class="row" style="margin-top:8px;justify-content:flex-end">
        <button class="btn bsm bo" onclick="billCust('${c.id}')">🧾 புதிய பில்</button>
        <button class="btn bsm bg" onclick="openCustModal('${c.id}')">✏️ திருத்த</button>
        <button class="btn bsm bd" onclick="delCust('${c.id}')">🗑️</button>
      </div>
    </div>`;
  }).join('');
}

function openCustBills(cid){
  activeCustBillsId=cid;
  const c=customers.find(x=>x.id===cid);if(!c)return;
  const cb=getCustBills(c);
  const tot=cb.reduce((s,b)=>s+(b.total||0),0),cr=cb.filter(b=>b.payMode==='Credit').reduce((s,b)=>s+(b.total||0),0);
  document.getElementById('cbTitle').textContent=`📋 ${c.name} — பில்கள்`;
  document.getElementById('cbSummary').innerHTML=`${c.phone?'📞 '+esc(c.phone)+' • ':''}பில்கள்: <b>${cb.length}</b> • மொத்தம்: <b>₹${tot.toFixed(2)}</b>${cr>0?` • <span style="color:var(--d);font-weight:700">நிலுவை: ₹${cr.toFixed(2)}</span>`:''}`;
  document.getElementById('cbNewBillBtn').onclick=()=>billCust(cid);
  const box=document.getElementById('cbList');
  if(!cb.length){box.innerHTML='<p style="text-align:center;color:var(--m);font-size:13px">சேமித்த பில்கள் இல்லை</p>';}
  else{
    box.innerHTML=cb.map(b=>{
      const its=(b.items||[]).map(i=>`${i.name} (${i.qty})`).slice(0,2).join(', ')+(b.items&&b.items.length>2?'...':'');
      return `<div class="cbcard">
        <div class="btw">
          <div>
            <strong>#${b.billNo}</strong> <span class="pill ${b.payMode==='Credit'?'pill-cred':''}">${b.payMode==='Credit'?'நிலுவை (Credit)':b.payMode}</span>
            ${b.editedAt?'<small style="color:var(--w)">(Edited)</small>':''}
            <div style="font-size:11px;color:var(--m);margin-top:2px">${new Date(b.dateIso).toLocaleString('en-IN')}</div>
            <div style="font-size:11.5px;color:var(--t);margin-top:2px">${esc(its)}</div>
          </div>
          <strong style="color:var(--p);font-size:15px">₹${(b.total||0).toFixed(2)}</strong>
        </div>
        <div class="row" style="margin-top:7px;flex-wrap:wrap">
          <button class="btn bsm bo" onclick="reopenBill(${b.billNo})">📄 PDF</button>
          <button class="btn bsm bw" onclick="editBill(${b.billNo})">✏️ Edit</button>
          ${b.payMode==='Credit'?`<button class="btn bsm ba" onclick="markBillPaid(${b.billNo},'Cash')">✅ Cash</button><button class="btn bsm ba" onclick="markBillPaid(${b.billNo},'UPI')">✅ UPI</button>`:''}
          <button class="btn bsm bd" onclick="delBill(${b.billNo})">🗑️</button>
        </div>
      </div>`;
    }).join('');
  }
  om('custBillsModal');
}

function markBillPaid(bno,mode){
  const b=bills.find(x=>x.billNo===bno);if(!b)return;
  b.payMode=mode;b.paidAt=new Date().toISOString();
  saveAll();renderHist();renderCusts();
  if(activeCustBillsId&&document.getElementById('custBillsModal').classList.contains('open'))openCustBills(activeCustBillsId);
  toast(`பில் #${bno} — ${mode} Paid என மாற்றப்பட்டது!`);
}

function openBookModal(id=null,pre=''){
  document.getElementById('editBkId').value=id||'';
  if(id){const b=books.find(x=>x.id===id);document.getElementById('bkTit').textContent='புத்தகம் திருத்த';document.getElementById('bkIsbn').value=b.isbn||'';document.getElementById('bkName').value=b.name;document.getElementById('bkPrice').value=b.price;document.getElementById('bkStock').value=(b.stock!==undefined&&b.stock!==null)?b.stock:0;}
  else{document.getElementById('bkTit').textContent='புதிய புத்தகம்';document.getElementById('bkIsbn').value=pre;document.getElementById('bkName').value='';document.getElementById('bkPrice').value='';document.getElementById('bkStock').value=10;}
  om('bookModal');
}
function saveBook(){
  const id=document.getElementById('editBkId').value,isbn=document.getElementById('bkIsbn').value.trim(),name=document.getElementById('bkName').value.trim(),price=parseFloat(document.getElementById('bkPrice').value),stock=parseInt(document.getElementById('bkStock').value,10)||0;
  if(!name||isNaN(price)||price<0){alert('பெயர் & விலை உள்ளிடவும்');return;}
  let sb;
  if(id){const i=books.findIndex(x=>x.id===id);books[i]={...books[i],isbn,name,price,stock};sb=books[i];}
  else{sb={id:'B'+Date.now(),isbn,name,price,stock};books.unshift(sb);}
  saveAll();cm('bookModal');renderInv();toast('புத்தகம் சேமிக்கப்பட்டது!');
  if(pendNew){pendNew=false;addToCart(sb);}
}
function delBook(id){if(!confirm('நீக்கவா?'))return;books=books.filter(b=>b.id!==id);saveAll();renderInv();}
function renderInv(){
  const q=(document.getElementById('invSearch').value||'').toLowerCase();
  const f=books.filter(b=>(b.name||'').toLowerCase().includes(q)||(b.isbn||'').toLowerCase().includes(q));
  const box=document.getElementById('invList');
  if(!f.length){box.innerHTML='<div class="card" style="text-align:center;color:var(--m)">புத்தகங்கள் இல்லை</div>';return;}
  box.innerHTML=f.map(b=>{
    const st=(b.stock!==undefined&&b.stock!==null)?b.stock:0;
    return `<div class="card btw"><div><strong>${esc(b.name)}</strong><div style="font-size:12px;color:var(--m)">ISBN: ${esc(b.isbn||'-')} | Stock: <b style="color:${st<=0?'var(--d)':'inherit'}">${st}</b></div></div><div style="text-align:right"><div style="font-weight:800;color:var(--p)">₹${b.price}</div><div class="row" style="margin-top:4px"><button class="btn bsm bg" onclick="openBookModal('${b.id}')">✏️</button><button class="btn bsm bd" onclick="delBook('${b.id}')">🗑️</button></div></div></div>`;
  }).join('');
}

async function openScanner(t){
  scTarget=t;scLock=false;torchOn=false;lastScanCode='';lastScanAt=0;
  document.getElementById('manIsbn').value='';
  document.getElementById('contScanWrap').style.display=(t==='bill')?'flex':'none';
  document.getElementById('torchBtn').style.display='none';
  document.getElementById('torchBtn').textContent='🔦 Flash';
  om('scannerModal');
  if(typeof Html5Qrcode==='undefined'){toast('Scanner load ஆகவில்லை — இணையம் சரிபார்க்கவும்');return;}
  try{
    const fmts=window.Html5QrcodeSupportedFormats?[
      Html5QrcodeSupportedFormats.EAN_13,
      Html5QrcodeSupportedFormats.EAN_8,
      Html5QrcodeSupportedFormats.UPC_A,
      Html5QrcodeSupportedFormats.CODE_128,
      Html5QrcodeSupportedFormats.QR_CODE
    ]:undefined;
    qrInst=new Html5Qrcode('reader',{formatsToSupport:fmts,experimentalFeatures:{useBarCodeDetectorIfSupported:true}});
    const qw=Math.min(280,Math.floor(window.innerWidth*0.72));
    await qrInst.start({facingMode:'environment'},{fps:12,qrbox:{width:qw,height:Math.round(qw*0.48)}},txt=>{
      const code=txt.trim(),now=Date.now();
      if(scLock)return;
      if(code===lastScanCode&&now-lastScanAt<1600)return;
      lastScanCode=code;lastScanAt=now;
      beep();vib();handleCode(code);
    });
    try{
      const caps=qrInst.getRunningTrackCapabilities&&qrInst.getRunningTrackCapabilities();
      if(caps&&caps.torch)document.getElementById('torchBtn').style.display='inline-flex';
    }catch(e){}
  }catch(e){
    toast('கேமரா அனுமதி அல்லது https:// தேவை!');
  }
}
async function toggleTorch(){
  if(!qrInst)return;
  try{
    torchOn=!torchOn;
    await qrInst.applyVideoConstraints({advanced:[{torch:torchOn}]});
    document.getElementById('torchBtn').textContent=torchOn?'🔦 Flash ON':'🔦 Flash';
  }catch(e){torchOn=false;toast('இந்த போனில் Flash ஆதரவு இல்லை');}
}
async function closeScanner(){
  cm('scannerModal');
  if(qrInst){
    try{if(torchOn)await qrInst.applyVideoConstraints({advanced:[{torch:false}]}).catch(()=>{});await qrInst.stop();qrInst.clear();}catch(e){}
    qrInst=null;
  }
  torchOn=false;
}
function subManIsbn(){const c=document.getElementById('manIsbn').value.trim();if(c)handleCode(c);}
async function handleCode(code){
  if(scTarget==='bookForm'){await closeScanner();document.getElementById('bkIsbn').value=code;toast('ISBN: '+code);return;}
  const cont=document.getElementById('contScanChk').checked;
  const f=books.find(b=>b.isbn===code);
  if(f){
    addToCart(f);toast('✅ சேர்க்கப்பட்டது: '+f.name);
    if(!cont)await closeScanner();
    return;
  }
  scLock=true;
  await closeScanner();
  if(confirm(`ISBN "${code}" பட்டியலில் இல்லை. புதிய புத்தகமாகச் சேர்க்கவா?`)){pendNew=true;openBookModal(null,code);}
}

function renderBillSearch(){
  const q=document.getElementById('billSearchInput').value.trim().toLowerCase(),box=document.getElementById('billSearchResults');
  if(!q){box.style.display='none';return;}
  const h=books.filter(b=>(b.name||'').toLowerCase().includes(q)||(b.isbn||'').toLowerCase().includes(q)).slice(0,12);
  box.innerHTML=h.length?h.map(b=>{
    const st=(b.stock!==undefined&&b.stock!==null)?b.stock:1;
    return `<div class="srow" onclick="selBk('${b.id}')"><div><b>${esc(b.name)}</b><br><small>${esc(b.isbn||'')}${st<=0?' <span class="pill pill-warn">Stock: 0</span>':''}</small></div><strong style="color:var(--p)">₹${b.price}</strong></div>`;
  }).join(''):'<div class="srow" style="color:var(--m)">புத்தகம் இல்லை</div>';
  box.style.display='block';
}
function selBk(id){const b=books.find(x=>x.id===id);if(b)addToCart(b);document.getElementById('billSearchInput').value='';document.getElementById('billSearchResults').style.display='none';}
function openCustomItem(){document.getElementById('ciName').value='புத்தகம்';document.getElementById('ciPrice').value='';om('customItemModal');}
function addCustomItem(){const n=document.getElementById('ciName').value.trim()||'புத்தகம்',p=parseFloat(document.getElementById('ciPrice').value);if(isNaN(p)||p<=0){alert('விலை உள்ளிடவும்');return;}addToCart({id:'C'+Date.now(),name:n,price:p,isCustom:true});cm('customItemModal');}
function addToCart(b){const e=cart.find(c=>c.id===b.id);if(e)e.qty++;else cart.push({id:b.id,name:b.name,price:b.price,qty:1,isCustom:!!b.isCustom});renderCart();}
function chQty(i,d){cart[i].qty+=d;if(cart[i].qty<=0)cart.splice(i,1);renderCart();}
function openCartEdit(i){
  const it=cart[i];if(!it)return;
  document.getElementById('ecIdx').value=i;
  document.getElementById('ecName').value=it.name;
  document.getElementById('ecPrice').value=it.price;
  document.getElementById('ecQty').value=it.qty;
  om('editCartModal');
}
function saveCartEdit(){
  const i=parseInt(document.getElementById('ecIdx').value,10),n=document.getElementById('ecName').value.trim(),p=parseFloat(document.getElementById('ecPrice').value),q=parseInt(document.getElementById('ecQty').value,10);
  if(!n||isNaN(p)||p<0||isNaN(q)||q<=0){alert('சரியான விலை மற்றும் எண்ணிக்கை உள்ளிடவும்');return;}
  cart[i]={...cart[i],name:n,price:p,qty:q};
  cm('editCartModal');renderCart();
}
function clearCart(){
  if(editingBillNo!==null){cancelEdit();return;}
  if(cart.length&&!confirm('பில்லை அழிக்கவா?'))return;
  cart=[];document.getElementById('discVal').value=0;clearCust();renderCart();
}

function editBill(bno){
  const b=bills.find(x=>x.billNo===bno);if(!b)return;
  if(cart.length&&editingBillNo!==bno&&!confirm(`தற்போதைய பில் பட்டியலை மாற்றி பில் #${bno} ஐ திருத்தவா?`))return;
  editingBillNo=bno;
  cart=JSON.parse(JSON.stringify(b.items||[]));
  document.getElementById('custName').value=(b.custName==='Walk-in Customer')?'':(b.custName||'');
  document.getElementById('custPhone').value=b.custPhone||'';
  document.getElementById('discType').value=b.discType||'rs';
  document.getElementById('discVal').value=(b.discVal!==undefined)?b.discVal:(b.discount||0);
  document.getElementById('payMode').value=b.payMode||'UPI';
  document.getElementById('editBanner').style.display='block';
  document.getElementById('editBannerTxt').textContent=`✏️ பில் #${bno} திருத்தம் (Editing)`;
  document.getElementById('btnSaveOnly').textContent='💾 Update Only';
  document.getElementById('btnSaveShare').textContent='✅ Update & PDF';
  cm('custBillsModal');cm('billDoneModal');
  switchTab('bill');
  renderCart();
  window.scrollTo({top:0,behavior:'smooth'});
  toast(`பில் #${bno} திருத்தத்திற்குத் தயார்`);
}
function cancelEdit(silent=false){
  if(!silent&&cart.length&&!confirm('திருத்தத்தை ரத்து செய்யவா?'))return;
  editingBillNo=null;cart=[];
  document.getElementById('discType').value='rs';
  document.getElementById('discVal').value=0;
  document.getElementById('payMode').value='UPI';
  document.getElementById('editBanner').style.display='none';
  document.getElementById('btnSaveOnly').textContent='💾 Save Only';
  document.getElementById('btnSaveShare').textContent='📄 Save & PDF Share';
  clearCust();renderCart();
}

function renderCart(){
  document.getElementById('cartCount').textContent=cart.reduce((s,i)=>s+i.qty,0);
  const l=document.getElementById('cartList'),ca=document.getElementById('billCalcArea');
  if(!cart.length){l.innerHTML='<p style="color:var(--m);text-align:center;font-size:13px">புத்தகங்களை Scan செய்யவும் அல்லது தேடிச் சேர்க்கவும்</p>';ca.style.display='none';return;}
  ca.style.display='block';
  l.innerHTML=cart.map((it,i)=>`<div class="ci btw"><div style="flex:1;padding-right:8px" onclick="openCartEdit(${i})"><strong>${esc(it.name)}</strong><div style="font-size:12px;color:var(--m)">₹${it.price} × ${it.qty} = <b>₹${(it.price*it.qty).toFixed(2)}</b> <span style="color:var(--p)">✏️</span></div></div><div class="qb"><button class="qbtn" onclick="chQty(${i},-1)">-</button><span class="qnum" onclick="openCartEdit(${i})">${it.qty}</span><button class="qbtn" onclick="chQty(${i},1)">+</button></div></div>`).join('');
  updateTotals();
}
function getTots(){
  const sub=cart.reduce((s,i)=>s+i.price*i.qty,0),dv=parseFloat(document.getElementById('discVal').value)||0,dt=document.getElementById('discType').value;
  let disc=dt==='pct'?(sub*dv/100):dv;disc=Math.max(0,Math.min(sub,disc));
  return{sub,disc,dv,dt,tot:Math.max(0,sub-disc)};
}
function upiUri(amt,bno){return `upi://pay?pa=${encodeURIComponent(settings.upi)}&pn=${encodeURIComponent(settings.shopEn)}&am=${amt.toFixed(2)}&cu=INR&tn=${encodeURIComponent('Bill #'+bno)}`;}
function updateTotals(){const{sub,disc,tot}=getTots();document.getElementById('lblSub').textContent='₹'+sub.toFixed(2);document.getElementById('lblDisc').textContent='- ₹'+disc.toFixed(2);document.getElementById('lblTot').textContent='₹'+tot.toFixed(2);toggleUpi(tot);}
function toggleUpi(t){
  const m=document.getElementById('payMode').value,bx=document.getElementById('upiLiveCard');
  const amt=(t!==undefined&&t!==null)?t:getTots().tot;
  if(m!=='UPI'||!cart.length||amt<=0){bx.style.display='none';return;}
  bx.style.display='block';
  const bno=editingBillNo||settings.nextBillNo;
  const uri=upiUri(amt,bno);
  document.getElementById('qrAmt').textContent='₹'+amt.toFixed(2);
  document.getElementById('upiIdTxt').textContent=settings.upi;
  document.getElementById('upiPayBtn').href=uri;
  clearTimeout(qrTimer);
  qrTimer=setTimeout(()=>{
    const p=document.getElementById('upiQrPreview');p.innerHTML='';
    if(typeof QRCode!=='undefined')new QRCode(p,{text:uri,width:165,height:165,correctLevel:QRCode.CorrectLevel.M});
  },120);
}

async function completeBill(openModal=true){
  if(!cart.length)return;
  const{sub,disc,dv,dt,tot}=getTots();
  const rn=document.getElementById('custName').value.trim(),rp=document.getElementById('custPhone').value.trim();
  const cid=upsertCust(rn,rp);
  const pm=document.getElementById('payMode').value;
  let bill;

  if(editingBillNo!==null){
    const idx=bills.findIndex(x=>x.billNo===editingBillNo);
    if(idx>=0){
      const orig=bills[idx];
      (orig.items||[]).forEach(it=>{if(!it.isCustom){const b=books.find(x=>x.id===it.id);if(b&&typeof b.stock==='number')b.stock+=it.qty;}});
      cart.forEach(it=>{if(!it.isCustom){const b=books.find(x=>x.id===it.id);if(b&&typeof b.stock==='number')b.stock=Math.max(0,b.stock-it.qty);}});
      bill={...orig,custId:cid||orig.custId||null,custName:rn||'Walk-in Customer',custPhone:rp,payMode:pm,items:JSON.parse(JSON.stringify(cart)),subtotal:sub,discount:disc,discVal:dv,discType:dt,total:tot,editedAt:new Date().toISOString()};
      bills[idx]=bill;
    }
    cancelEdit(true);
  }

  if(!bill){
    const bno=parseInt(settings.nextBillNo,10)||1001;settings.nextBillNo=bno+1;
    cart.forEach(it=>{if(!it.isCustom){const b=books.find(x=>x.id===it.id);if(b&&typeof b.stock==='number')b.stock=Math.max(0,b.stock-it.qty);}});
    bill={billNo:bno,dateIso:new Date().toISOString(),custId:cid,custName:rn||'Walk-in Customer',custPhone:rp,payMode:pm,items:JSON.parse(JSON.stringify(cart)),subtotal:sub,discount:disc,discVal:dv,discType:dt,total:tot};
    bills.unshift(bill);
    cart=[];document.getElementById('discType').value='rs';document.getElementById('discVal').value=0;clearCust();renderCart();
  }

  saveAll();
  if(openModal){await makePdf(bill);om('billDoneModal');}
  else{toast(`💾 பில் #${bill.billNo} சேமிக்கப்பட்டது!`);}
}

function wrap(ctx,txt,mw){
  const ws=String(txt||'').split(' '),ls=[];let cur='';
  for(const w of ws){const t=cur?cur+' '+w:w;if(ctx.measureText(t).width>mw&&cur){ls.push(cur);cur=w;}else cur=t;}
  if(cur)ls.push(cur);return ls.length?ls:[''];
}

async function makePdf(bill){
  curBill=bill;curPdf=null;curImgBlob=null;
  document.getElementById('doneCustInfo').textContent=`#${bill.billNo} • ${bill.custName}${bill.custPhone?' • 📞 '+bill.custPhone:''} • ₹${bill.total.toFixed(2)} (${bill.payMode})`;
  const qd=document.getElementById('pdfQrHidden');qd.innerHTML='';
  if(bill.total>0&&typeof QRCode!=='undefined'){
    new QRCode(qd,{text:upiUri(bill.total,bill.billNo),width:220,height:220,correctLevel:QRCode.CorrectLevel.M});
  }
  const cv=document.getElementById('pdfCanvas'),ctx=cv.getContext('2d'),W=760;
  ctx.font='21px system-ui,"Noto Sans Tamil",sans-serif';
  const rows=bill.items.map(it=>{const ls=wrap(ctx,it.name,340);return{it,ls,h:Math.max(38,ls.length*27+12)};});
  const ih=rows.reduce((s,r)=>s+r.h,0),H=335+ih+300;
  cv.width=W;cv.height=H;
  ctx.fillStyle='#fff';ctx.fillRect(0,0,W,H);
  ctx.fillStyle='#1e3a8a';ctx.fillRect(0,0,W,130);
  ctx.fillStyle='#fff';ctx.textAlign='center';
  ctx.font='bold 30px system-ui,"Noto Sans Tamil",sans-serif';ctx.fillText(settings.shopTa,W/2,52);
  ctx.font='18px system-ui,"Noto Sans Tamil",sans-serif';
  const sub=[settings.address,settings.phone?'Ph: '+settings.phone:''].filter(Boolean).join('  |  ');
  if(sub)ctx.fillText(sub,W/2,86);
  ctx.font='bold 16px system-ui,sans-serif';ctx.fillText('CASH BILL / ESTIMATE (Non-GST)',W/2,114);

  ctx.fillStyle='#0f172a';ctx.textAlign='left';ctx.font='bold 20px system-ui,sans-serif';ctx.fillText('Bill No: #'+bill.billNo,32,166);
  ctx.font='18px system-ui,"Noto Sans Tamil",sans-serif';
  const cLabel=wrap(ctx,'Customer: '+bill.custName,410)[0];
  ctx.fillText(cLabel,32,196);
  if(bill.custPhone){ctx.fillStyle='#334155';ctx.fillText('Phone: '+bill.custPhone,32,224);}
  ctx.fillStyle='#0f172a';ctx.textAlign='right';
  const dt=new Date(bill.dateIso);
  ctx.fillText(dt.toLocaleDateString('en-IN')+' '+dt.toLocaleTimeString('en-IN',{hour:'2-digit',minute:'2-digit'}),W-32,166);
  ctx.fillText('Pay Mode: '+(bill.payMode==='Credit'?'Credit (Unpaid)':bill.payMode),W-32,196);

  let y=bill.custPhone?248:226;
  ctx.fillStyle='#e2e8f0';ctx.fillRect(28,y,W-56,42);
  ctx.fillStyle='#0f172a';ctx.font='bold 18px system-ui,"Noto Sans Tamil",sans-serif';ctx.textAlign='left';
  ctx.fillText('No',40,y+27);ctx.fillText('Book Name / புத்தகம்',90,y+27);
  ctx.textAlign='right';ctx.fillText('Qty',500,y+27);ctx.fillText('Rate',600,y+27);ctx.fillText('Total',W-40,y+27);
  y+=52;
  rows.forEach((r,idx)=>{
    ctx.fillStyle='#0f172a';ctx.font='20px system-ui,"Noto Sans Tamil",sans-serif';ctx.textAlign='left';
    ctx.fillText(String(idx+1),40,y+22);r.ls.forEach((ln,li)=>ctx.fillText(ln,90,y+22+li*26));
    ctx.textAlign='right';ctx.fillText(String(r.it.qty),500,y+22);ctx.fillText(r.it.price.toFixed(0),600,y+22);ctx.fillText((r.it.price*r.it.qty).toFixed(2),W-40,y+22);
    y+=r.h;ctx.strokeStyle='#e2e8f0';ctx.beginPath();ctx.moveTo(28,y-6);ctx.lineTo(W-28,y-6);ctx.stroke();
  });

  y+=18;
  const qc=qd.querySelector('canvas')||qd.querySelector('img');
  if(bill.payMode==='Cash'){
    ctx.textAlign='left';ctx.fillStyle='#059669';ctx.font='bold 20px system-ui,sans-serif';ctx.fillText('PAID (CASH)',34,y+50);
  }else if(bill.total>0&&qc){
    try{ctx.drawImage(qc,34,y,165,165);}catch(e){}
    ctx.textAlign='left';ctx.fillStyle='#1e3a8a';ctx.font='bold 16px system-ui,sans-serif';ctx.fillText('Scan & Pay via UPI',34,y+188);
    ctx.fillStyle='#475569';ctx.font='14px system-ui,sans-serif';ctx.fillText(settings.upi,34,y+210);
  }

  ctx.textAlign='right';ctx.fillStyle='#0f172a';ctx.font='20px system-ui,sans-serif';
  ctx.fillText('Subtotal: ₹'+bill.subtotal.toFixed(2),W-36,y+30);
  if(bill.discount>0)ctx.fillText('Discount: - ₹'+bill.discount.toFixed(2),W-36,y+64);
  ctx.fillStyle='#1e3a8a';ctx.font='bold 30px system-ui,sans-serif';ctx.fillText('Total: ₹'+bill.total.toFixed(2),W-36,y+115);
  ctx.fillStyle='#059669';ctx.font='bold 20px system-ui,"Noto Sans Tamil",sans-serif';ctx.textAlign='center';
  ctx.fillText('நன்றி! மீண்டும் வருக!  |  Thank You!',W/2,H-30);

  const img=cv.toDataURL('image/png');document.getElementById('billPrevImg').src=img;
  await new Promise(res=>cv.toBlob(b=>{curImgBlob=b;res();},'image/png'));
  if(window.jspdf){
    const{jsPDF}=window.jspdf,pw=148,ph=Math.max(140,(H*pw)/W),doc=new jsPDF({orientation:'p',unit:'mm',format:[pw,ph]});
    doc.addImage(img,'PNG',0,0,pw,ph);curPdf=doc.output('blob');
  }
}

async function sharePdf(){
  if(!curBill)return;
  const blob=curPdf||curImgBlob;
  if(!blob){shareWaText();return;}
  const ext=curPdf?'pdf':'png',mime=curPdf?'application/pdf':'image/png';
  const f=new File([blob],`AaraBooks_Bill_${curBill.billNo}.${ext}`,{type:mime});
  if(navigator.canShare&&navigator.canShare({files:[f]})){
    try{await navigator.share({files:[f],title:`${settings.shopEn} #${curBill.billNo}`,text:`${settings.shopTa} பில் #${curBill.billNo} - ₹${curBill.total.toFixed(2)}`});return;}
    catch(e){if(e.name==='AbortError')return;}
  }
  dlPdf();toast('Download ஆனது — WhatsApp-ல் அனுப்பவும்!');
}
function dlPdf(){
  if(!curBill)return;
  const blob=curPdf||curImgBlob;if(!blob)return;
  const ext=curPdf?'pdf':'png';
  const u=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=u;a.download=`AaraBooks_Bill_${curBill.billNo}.${ext}`;a.click();
  setTimeout(()=>URL.revokeObjectURL(u),2000);
}
function shareWaText(){
  if(!curBill)return;const b=curBill;
  const txt=[`*${settings.shopTa}*`,`Bill No: #${b.billNo}`,`Customer: ${b.custName}${b.custPhone?' ('+b.custPhone+')':''}`,...b.items.map(i=>`• ${i.name} x${i.qty} = ₹${(i.price*i.qty).toFixed(2)}`),b.discount>0?`Discount: -₹${b.discount.toFixed(2)}`:'',`*Total: ₹${b.total.toFixed(2)}* (${b.payMode})`,`UPI: ${settings.upi}`,'நன்றி! மீண்டும் வருக!'].filter(Boolean).join('\n');
  const ph=(b.custPhone||'').replace(/\D/g,'');
  window.open(ph.length>=10?`https://wa.me/${ph.length===10?'91'+ph:ph}?text=${encodeURIComponent(txt)}`:`https://wa.me/?text=${encodeURIComponent(txt)}`,'_blank');
}
function printBill(){
  if(!curBill)return;const b=curBill;
  document.getElementById('printArea').innerHTML=`
    <h2>${esc(settings.shopTa)}</h2>
    ${settings.address?`<p>${esc(settings.address)}</p>`:''}
    ${settings.phone?`<p>Ph: ${esc(settings.phone)}</p>`:''}
    <p>Bill #${b.billNo} • ${new Date(b.dateIso).toLocaleString('en-IN')}</p>
    <p>${esc(b.custName)} ${b.custPhone?'('+esc(b.custPhone)+')':''} [${b.payMode}]</p>
    <table><tr><th>Book</th><th class="r">Qty</th><th class="r">Amt</th></tr>
    ${b.items.map(i=>`<tr><td>${esc(i.name)}</td><td class="r">${i.qty}</td><td class="r">${(i.price*i.qty).toFixed(2)}</td></tr>`).join('')}
    </table>
    <p style="text-align:right">Subtotal: ₹${b.subtotal.toFixed(2)}</p>
    ${b.discount>0?`<p style="text-align:right">Discount: -₹${b.discount.toFixed(2)}</p>`:''}
    <p style="text-align:right;font-size:15px"><b>Total: ₹${b.total.toFixed(2)}</b></p>
    <p style="margin-top:8px">நன்றி! மீண்டும் வருக!</p>`;
  window.print();
}

function renderHist(){
  const td=new Date().toLocaleDateString('en-IN'),tb=bills.filter(b=>new Date(b.dateIso).toLocaleDateString('en-IN')===td);
  const cash=tb.filter(b=>b.payMode==='Cash').reduce((s,b)=>s+(b.total||0),0);
  const upi=tb.filter(b=>b.payMode==='UPI').reduce((s,b)=>s+(b.total||0),0);
  const cred=tb.filter(b=>b.payMode==='Credit').reduce((s,b)=>s+(b.total||0),0);
  document.getElementById('stSales').textContent='₹'+(cash+upi+cred).toFixed(0);
  document.getElementById('stCnt').textContent=tb.length;
  document.getElementById('stSplit').textContent=`₹${cash.toFixed(0)} / ₹${upi.toFixed(0)}`;
  const totCred=bills.filter(b=>b.payMode==='Credit').reduce((s,b)=>s+(b.total||0),0);
  const cbBar=document.getElementById('stCreditBar');
  if(totCred>0){cbBar.style.display='block';cbBar.textContent=`மொத்த நிலுவை (Total Credit Pending): ₹${totCred.toFixed(2)}`;}
  else cbBar.style.display='none';

  const q=(document.getElementById('histSearch').value||'').toLowerCase();
  const l=bills.filter(b=>String(b.billNo).includes(q)||(b.custName||'').toLowerCase().includes(q)||(b.custPhone||'').toLowerCase().includes(q)||(b.payMode||'').toLowerCase().includes(q));
  const el=document.getElementById('histList');
  if(!l.length){el.innerHTML='<div class="card" style="text-align:center;color:var(--m)">பில்கள் இல்லை</div>';return;}
  el.innerHTML=l.slice(0,60).map(b=>`<div class="card">
    <div class="btw">
      <div>
        <strong>#${b.billNo} — ${esc(b.custName)}</strong> ${b.editedAt?'<small style="color:var(--w)">(Edited)</small>':''}
        <div style="font-size:12px;color:var(--m)">${b.custPhone?'📞 '+esc(b.custPhone)+' • ':''}${new Date(b.dateIso).toLocaleString('en-IN')}</div>
        <div style="margin-top:3px"><span class="pill ${b.payMode==='Credit'?'pill-cred':''}">${b.payMode==='Credit'?'நிலுவை (Credit)':b.payMode}</span> <small style="color:var(--m)">${(b.items||[]).length} வகை</small></div>
      </div>
      <div style="text-align:right">
        <div style="font-weight:800;color:var(--p);font-size:16px">₹${(b.total||0).toFixed(2)}</div>
      </div>
    </div>
    <div class="row" style="margin-top:8px;justify-content:flex-end;flex-wrap:wrap">
      ${b.payMode==='Credit'?`<button class="btn bsm ba" onclick="markBillPaid(${b.billNo},'Cash')">✅ Cash</button><button class="btn bsm ba" onclick="markBillPaid(${b.billNo},'UPI')">✅ UPI</button>`:''}
      <button class="btn bsm bo" onclick="reopenBill(${b.billNo})">📄 PDF</button>
      <button class="btn bsm bw" onclick="editBill(${b.billNo})">✏️ Edit</button>
      <button class="btn bsm bd" onclick="delBill(${b.billNo})">🗑️</button>
    </div>
  </div>`).join('');
}
async function reopenBill(bno){const b=bills.find(x=>x.billNo===bno);if(!b)return;await makePdf(b);om('billDoneModal');}
function delBill(bno){
  const idx=bills.findIndex(x=>x.billNo===bno);if(idx<0)return;
  if(!confirm(`பில் #${bno} ஐ நீக்கவா?`))return;
  if(confirm('இந்த பில்லின் புத்தக Stock-ஐ மீண்டும் சேர்க்கவா?')){
    (bills[idx].items||[]).forEach(it=>{if(!it.isCustom){const b=books.find(x=>x.id===it.id);if(b&&typeof b.stock==='number')b.stock+=it.qty;}});
  }
  bills.splice(idx,1);
  if(editingBillNo===bno)cancelEdit(true);
  saveAll();renderHist();renderCusts();
  if(activeCustBillsId&&document.getElementById('custBillsModal').classList.contains('open'))openCustBills(activeCustBillsId);
  toast('பில் நீக்கப்பட்டது');
}

function getBackupBlob(){return new Blob([JSON.stringify({settings,books,customers,bills},null,2)],{type:'application/json'});}
function markBackupNow(){lsSet('ab_last_backup',new Date().toLocaleString('en-IN'));loadSetUI();}
function exportBackup(){
  const u=URL.createObjectURL(getBackupBlob()),a=document.createElement('a');
  a.href=u;a.download=`AaraBooks_Backup_${new Date().toISOString().slice(0,10)}.json`;a.click();
  setTimeout(()=>URL.revokeObjectURL(u),2000);markBackupNow();toast('Backup Download ஆனது!');
}
async function shareBackup(){
  const f=new File([getBackupBlob()],`AaraBooks_Backup_${new Date().toISOString().slice(0,10)}.json`,{type:'application/json'});
  if(navigator.canShare&&navigator.canShare({files:[f]})){
    try{await navigator.share({files:[f],title:'Aara Books Backup'});markBackupNow();return;}
    catch(e){if(e.name==='AbortError')return;}
  }
  exportBackup();
}
function importBackup(e){
  const f=e.target.files[0];if(!f)return;
  const r=new FileReader();
  r.onload=()=>{
    try{
      const d=JSON.parse(r.result);
      if(!confirm('பழைய டேட்டாவை மாற்றவா? (Cancel செய்தால் எதுவும் மாறாது)'))return;
      if(d.settings)settings=d.settings;if(Array.isArray(d.books))books=d.books;if(Array.isArray(d.customers))customers=d.customers;if(Array.isArray(d.bills))bills=d.bills;
      cancelEdit(true);saveAll();loadSetUI();renderInv();renderCusts();renderHist();toast('Restore ஆனது!');
    }catch(err){alert('தவறான கோப்பு!');}
    finally{e.target.value='';}
  };
  r.readAsText(f);
}
loadSetUI();
