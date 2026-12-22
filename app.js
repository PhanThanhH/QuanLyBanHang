// ===== Lớp dữ liệu: hiện lưu cục bộ. Sau này thay load/save bằng gọi server để đồng bộ online =====
const KEY="qlbh_v1";
const store={
  data:{shop:"Cửa hàng của tôi",products:[],customers:[],orders:[],payments:[],leads:[],users:[],reqs:[],notes:[],voids:[],cash:[],shifts:[],sup:[],pur:[],spay:[],stk:[],bank:{bin:"",acc:"",name:""},seq:1},
  load(){try{const s=localStorage.getItem(KEY);if(s)this.data=Object.assign(this.data,JSON.parse(s))}catch(e){}},
  save(){try{const j=JSON.stringify(this.data);this.size=j.length;localStorage.setItem(KEY,j);this.fail=false}catch(e){this.fail=true}mirror()},
  id(){return this.data.seq++}
};
store.load();
const D=()=>store.data;
const $=s=>document.querySelector(s);
const fmt=n=>(Math.round(n)||0).toLocaleString("vi-VN")+"₫";
function fmtQ(q){q=+q||0;if(q>0&&q<1)return Math.round(q*1000)+"g";return (Math.round(q*1000)/1000).toString().replace(".",",")+"kg"}
const esc=s=>String(s??"").replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const day=t=>new Date(t).toDateString();

let tab="sell",cart=[],q="",custId="",edit=null,delArm=null,delAsk=null,showProfit=false,payv="Tiền mặt",msg="";
const tabs=[["shop","🛍️","Đặt hàng"],["sell","🛒","Bán hàng"],["prod","📦","Sản phẩm"],["cust","👥","Khách"],["debt","💳","Công nợ"],["cash","💵","Thu chi"],["rep","📊","Báo cáo"],["appr","✅","Duyệt đơn"],["users","🔐","Tài khoản"],["myord","📋","Đơn của tôi"],["set","⚙️","Cài đặt"]];

function go(t){if(!tabOk(t))return;tab=t;uEdit=null;uPw=null;restoredMsg=false;retAsk=null;ordEdit=null;purForm=null;supEdit=null;supPayFor=null;stkForm=null;cashForm=null;rcpt=null;W.showRes=false;edit=null;msg="";custEdit=null;payFor=null;leadEdit=null;showProfit=false;delAsk=null;render()}
function render(){
  ensureAdmin();
  if(!me()){showLogin();return}
  {const L=document.getElementById("login");if(L)L.remove()}
  if(!tabOk(tab))tab=firstTab();
  hdrUser();
  $("#shop").textContent=D().shop;
  $("#nav").innerHTML=tabs.filter(t=>tabOk(t[0])).map(([k,i,l])=>`<button class="${k===tab?"on":""}" onclick="go('${k}')">${i}<br>${l}${k==="cust"&&dueList().length?" 🔴"+dueList().length:""}${k==="appr"&&pendCount()?" 🔴"+pendCount():""}</button>`).join("");
  $("#app").innerHTML=storeWarn()+backupNote()+({sell:vSell,prod:vProd,cust:vCust,debt:vDebt,rep:vRep,set:vSet,users:vUsers,shop:vShop,cash:vCash,wheel:vWheel,myord:vMyOrd,appr:vAppr,notif:vNotif})[tab]()+delModal()+retModal()+ordModal()+rcptModal()+wheelModal();applyPerms();
}

// ===== Bán hàng =====
function vSell(){repriceCart();
  const ps=D().products.filter(p=>(p.name+p.sku).toLowerCase().includes(q.toLowerCase()));
  const total=cart.reduce((s,i)=>s+i.price*i.qty,0);
  return `<input id="q" placeholder="Tìm sản phẩm / mã..." value="${esc(q)}" oninput="q=this.value;keep()">
  <div class="card">${ps.length?ps.map(p=>`<div class="item"><div><b>${esc(p.name)}</b><div class="mut">${fmt(priceFor(p,custId))}/kg · Tồn: <span class="${p.stock<=p.min?"low":""}">${fmtQ(p.stock)}</span></div></div><div class="row f0"><button class="g" onclick="add(${p.id},.5)">+500g</button><button onclick="add(${p.id},1)">+1kg</button></div></div>`).join(""):`<div class="mut">Chưa có sản phẩm. Vào tab Sản phẩm để thêm.</div>`}</div>
  <div class="card"><b>Giỏ hàng</b>
  ${cart.length?cart.map(i=>`<div class="item"><div>${esc(i.name)}<div class="mut">${fmt(i.price)}/kg · ${fmt(i.price*i.qty)}</div></div><div class="qty"><button class="g" onclick="chg(${i.id},-.5)">−</button>${fmtQ(i.qty)}<button class="g" onclick="chg(${i.id},.5)">+</button></div></div>`).join(""):`<div class="mut">Trống</div>`}
  ${custPicker()}
  ${msg?`<div class="low" style="margin-bottom:6px">${msg}</div>`:""}<select onchange="payv=this.value">${["Tiền mặt","Chuyển khoản","Ghi nợ"].map(x=>`<option ${x===payv?"selected":""}>${x}</option>`).join("")}</select>
  ${discUI(total)}<div class="row"><b>Tổng: ${fmt(netOf(total))}</b><button onclick="checkout()" ${cart.length?"":"disabled"}>${isAdmin()?"Thanh toán":"Gửi đơn chờ duyệt"}</button></div></div>`;
}
function keep(){const v=$("#q").value;render();const e=$("#q");e.focus();e.setSelectionRange(v.length,v.length)}
function add(id,q){q=q||.5;const p=D().products.find(x=>x.id===id),c=cart.find(x=>x.id===id);
  if(c){c.qty=Math.min(p.stock,c.qty+q)}else if(p.stock>0)cart.push({id,name:p.name,price:p.price,cost:p.cost,qty:Math.min(q,p.stock)});render()}
function chg(id,d){const c=cart.find(x=>x.id===id),p=D().products.find(x=>x.id===id);c.qty+=d;if(c.qty>p.stock)c.qty=p.stock;if(c.qty<=0)cart=cart.filter(x=>x!==c);render()}
function checkout(){
  const total=cart.reduce((s,i)=>s+i.price*i.qty,0);
  if(payv==="Ghi nợ"&&!custId){msg="Hãy chọn khách hàng để ghi nợ";render();return}
  if(!isAdmin()){sendReq({items:cart,total,cust:custId,pay:payv});cart=[];payv="Tiền mặt";msg="";custId="";csq="";tab="myord";render();return}
  {const oid=store.id();D().orders.push({id:oid,t:Date.now(),items:cart,total:netOf(total),sub:total,disc:discAmt(total),cust:custId,pay:payv});if(payv==="Tiền mặt")cashAdd("in","Bán hàng (tiền mặt)",netOf(total),"Đơn #"+oid,1);rcpt=oid}
  cart.forEach(i=>{const p=D().products.find(x=>x.id===i.id);if(p)p.stock-=i.qty});
  cart=[];payv="Tiền mặt";msg="";custId="";csq="";disc={v:0,pct:false};store.save();render();
}

// ===== Sản phẩm =====
function vProdList(){
  if(edit){const p=edit;return `<div class="card"><b>${p.id?"Sửa":"Thêm"} sản phẩm</b>
  <input id="n" placeholder="Tên" value="${esc(p.name)}"><input id="s" placeholder="Mã / SKU" value="${esc(p.sku)}">
  <div class="row"><input id="c" type="number" step="any" placeholder="Giá vốn / kg (₫)" value="${p.cost||""}"><input id="pr" type="number" step="any" placeholder="Giá bán / kg (₫)" value="${p.price||""}"></div>
  ${tierForm(p)}<div class="row"><input id="st" type="number" step="any" placeholder="Tồn kho (kg)" value="${p.stock??""}"><input id="mi" type="number" step="any" placeholder="Cảnh báo khi ≤ (kg)" value="${p.min??5}"></div>
  <div class="row"><button class="g" onclick="edit=null;render()">Hủy</button><button onclick="saveP()">Lưu</button></div></div>`}
  return `<button style="width:100%;margin-bottom:10px" onclick="edit={name:'',sku:''};render()">+ Thêm sản phẩm</button>
  <div class="card">${D().products.map(p=>`<div class="item"><div><b>${esc(p.name)}</b> <span class="mut">${esc(p.sku)}</span><div class="mut">Vốn ${fmt(p.cost)}/kg · Bán ${fmt(p.price)}/kg${p.tiers&&Object.keys(p.tiers).length?" · "+Object.keys(p.tiers).length+" giá riêng":""} · Tồn <span class="${p.stock<=p.min?"low":""}">${fmtQ(p.stock)}</span></div></div>
  <div class="row f0"><button class="g" onclick="edit=D().products.find(x=>x.id===${p.id});render()">Sửa</button><button class="${delArm==="p"+p.id?"d":"g"}" onclick="del('p',${p.id})">${delArm==="p"+p.id?"Xóa?":"🗑"}</button></div></div>`).join("")||`<div class="mut">Chưa có sản phẩm</div>`}</div>`;
}
function saveP(){
  const o={name:$("#n").value.trim(),sku:$("#s").value.trim(),cost:+$("#c").value||0,price:+$("#pr").value||0,stock:+$("#st").value||0,min:+$("#mi").value||0,tiers:tierVals()};
  if(!o.name)return;
  if(edit.id)Object.assign(edit,o);else D().products.push({id:store.id(),...o});
  edit=null;store.save();render();
}
function del(k,id){
  if(k==="o"?!can("orderEdit"):k==="u"?!isAdmin():k==="e"?!can("cash"):!can("del"))return;delAsk={k,id};render()}
function delYes(){const{k,id}=delAsk;delAsk=null;
  if(k==="o"){const o=D().orders.find(x=>x.id===id);if(o){o.items.forEach(i=>{const p=D().products.find(x=>x.id===i.id);if(p)p.stock+=i.qty});D().voids.push(Object.assign({},o,{voidAt:Date.now(),why:"Hủy đơn",by:(me()||{}).name}));if(o.pay==="Tiền mặt")cashAdd("out","Hoàn tiền hủy đơn",o.total,"Đơn #"+o.id,1)}}
  const list=k==="p"?"products":k==="l"?"leads":k==="o"?"orders":k==="u"?"users":k==="e"?"cash":k==="s"?"sup":"customers";D()[list]=D()[list].filter(x=>x.id!==id);delArm=null;store.save();render();
}

// ===== Khách hàng =====
function _oldCust(){
  return `<div class="card"><input id="cn" placeholder="Tên khách"><input id="cp" placeholder="Số điện thoại"><button style="width:100%" onclick="addC()">+ Thêm khách</button></div>
  <div class="card">${D().customers.map(c=>{
    const os=D().orders.filter(o=>o.cust==c.id),sum=os.reduce((s,o)=>s+o.total,0),debt=os.filter(o=>o.pay==="Ghi nợ"&&!o.paid).reduce((s,o)=>s+o.total,0);
    return `<div class="item"><div><b>${esc(c.name)}</b><div class="mut">${esc(c.phone)} · ${os.length} đơn · ${fmt(sum)}</div>${debt?`<div class="low">Nợ ${fmt(debt)}</div>`:""}</div>
    <div class="row f0">${debt?`<button class="g" onclick="settle(${c.id})">Thu nợ</button>`:""}<button class="${delArm==="c"+c.id?"d":"g"}" onclick="del('c',${c.id})">${delArm==="c"+c.id?"Xóa?":"🗑"}</button></div></div>`}).join("")||`<div class="mut">Chưa có khách hàng</div>`}</div>`;
}
function _oldAddC(){const n=$("#cn").value.trim();if(!n)return;D().customers.push({id:store.id(),name:n,phone:$("#cp").value.trim()});store.save();render()}
function _oldSettle(id){D().orders.forEach(o=>{if(o.cust==id&&o.pay==="Ghi nợ")o.paid=true});store.save();render()}

// ===== Khách hàng (có SĐT, địa chỉ) =====
let custEdit=null,cq="",expTxt="",payFor=null;
function vCustList(){
  if(custEdit){const c=custEdit;return `<div class="card"><b>${c.id?"Sửa":"Thêm"} khách hàng</b>
  <input id="cn" placeholder="Tên khách / tiệm" value="${esc(c.name)}"><input id="cp" type="tel" placeholder="Số điện thoại" value="${esc(c.phone)}">
  <input id="ca" placeholder="Địa chỉ / vị trí tiệm / nơi đặt hàng" value="${esc(c.addr)}"><input id="cm" placeholder="Ghi chú" value="${esc(c.note)}">${typeRadios(c.type)}
  <div class="row"><button class="g" onclick="custEdit=null;render()">Hủy</button><button onclick="saveC()">Lưu</button></div></div>`}
  const k=cq.toLowerCase(),list=D().customers.filter(c=>(ctf==="all"||c.type===ctf)&&(c.name+c.phone+(c.addr||"")).toLowerCase().includes(k));
  return `<div class="row" style="margin-bottom:8px"><button onclick="custEdit={name:'',phone:'',addr:'',note:''};render()">+ Thêm khách</button><button class="g" onclick="expC()">Xuất danh sách</button></div>
  ${expTxt?`<div class="card"><div class="mut" style="margin-bottom:6px">Chọn tất cả và sao chép (dán được vào Excel / Google Sheets)</div><textarea id="ex" readonly onclick="this.select()">${esc(expTxt)}</textarea><button style="width:100%;margin-bottom:8px" onclick="dl('khach-hang.csv',toCsv(expTxt),'text/csv')">⬇️ Tải file Excel (.csv)</button><button class="g" style="width:100%" onclick="expTxt='';render()">Đóng</button></div>`:""}
  ${topCard()}${typeChips("ctf",D().customers)}<input id="cs" placeholder="Tìm theo tên, SĐT, địa chỉ..." value="${esc(cq)}" oninput="cq=this.value;keepC()">
  <div class="card">${list.map(c=>{const os=D().orders.filter(o=>o.cust==c.id),sum=os.reduce((s,o)=>s+o.total,0),debt=debtOf(c.id);
  return `<div class="item" style="align-items:flex-start"><div><b>${esc(c.name)}</b>${typeTag(c.type)}
  ${c.phone?`<div><a href="tel:${esc(c.phone)}">📞 ${esc(c.phone)}</a></div>`:""}
  ${c.addr?`<div class="mut">📍 <a href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(c.addr)}" target="_blank" rel="noopener">${esc(c.addr)}</a></div>`:""}
  ${c.note?`<div class="mut">📝 ${esc(c.note)}</div>`:""}
  <div class="mut">${os.length} đơn · ${fmt(sum)}</div>${debt>0?`<div class="low">Nợ ${fmt(debt)}</div>`:""}</div>
  <div class="f0" style="display:flex;flex-direction:column;gap:6px"><button class="g" onclick="custEdit=D().customers.find(x=>x.id===${c.id});render()">Sửa</button><button class="${delArm==="c"+c.id?"d":"g"}" onclick="del('c',${c.id})">${delArm==="c"+c.id?"Xóa?":"🗑"}</button></div></div>`}).join("")||`<div class="mut">Không có khách hàng</div>`}</div>`;
}
function keepC(){const v=$("#cs").value;render();const e=$("#cs");e.focus();e.setSelectionRange(v.length,v.length)}
function saveC(){const o={name:$("#cn").value.trim(),phone:$("#cp").value.trim(),addr:$("#ca").value.trim(),note:$("#cm").value.trim(),type:getType()};if(!o.name)return;
  if(custEdit.id)Object.assign(custEdit,o);else D().customers.push({id:store.id(),...o});custEdit=null;store.save();render()}
function expC(){expTxt=["Tên\tPhân loại\tSĐT\tĐịa chỉ\tCông nợ"].concat(D().customers.map(c=>[c.name,c.type||"",c.phone,c.addr||"",Math.max(0,debtOf(c.id))].join("\t"))).join("\n");render()}

// ===== Công nợ =====
function debtOf(id){
  const o=D().orders.filter(o=>o.cust==id&&o.pay==="Ghi nợ"&&!o.paid).reduce((s,o)=>s+o.total,0);
  const p=D().payments.filter(p=>p.cust==id).reduce((s,p)=>s+p.amt,0);
  return o-p;
}
function vDebt(){
  const rows=D().customers.map(c=>({c,d:debtOf(c.id)})).filter(x=>x.d>0).sort((a,b)=>b.d-a.d),tot=rows.reduce((s,x)=>s+x.d,0);
  return `<div class="card stat"><span class="mut">Tổng công nợ phải thu</span><b class="${tot?"low":""}">${fmt(tot)}</b><span class="mut">${rows.length} khách đang nợ · bấm vào khách để xem chi tiết và thu tiền</span></div>
  ${rows.map(({c,d})=>`<div class="card"><div class="item" style="border:0;padding:0" onclick="payFor=payFor===${c.id}?null:${c.id};render()"><div><b>${esc(c.name)}</b><div class="mut">${esc(c.phone)}${c.addr?" · "+esc(c.addr):""}</div></div><b class="low">${fmt(d)}</b></div>${payFor===c.id?debtDetail(c,d):""}</div>`).join("")||`<div class="mut">Không có công nợ 🎉</div>`}`;
}
function debtDetail(c,d){
  const ev=[...D().orders.filter(o=>o.cust==c.id&&o.pay==="Ghi nợ"&&!o.paid).map(o=>({t:o.t,l:"Đơn #"+o.id,a:o.total})),...D().payments.filter(p=>p.cust==c.id).map(p=>({t:p.t,l:"Đã thu"+(p.note?" · "+esc(p.note):""),a:-p.amt}))].sort((a,b)=>b.t-a.t);
  return `<div style="margin-top:8px">${ev.map(e=>`<div class="item"><div>${e.l}<div class="mut">${new Date(e.t).toLocaleDateString("vi-VN")}</div></div><b ${e.a<0?'style="color:var(--ok)"':'class="low"'}>${e.a<0?"−":"+"}${fmt(Math.abs(e.a))}</b></div>`).join("")}
  <input id="pa" type="number" placeholder="Số tiền thu" style="margin-top:8px"><input id="pn" placeholder="Ghi chú (tùy chọn)">
  <div class="row"><button class="g" onclick="$('#pa').value=${d}">Thu hết</button><button onclick="collect(${c.id})">Ghi nhận thu tiền</button></div></div>`;
}
function collect(id){const a=Math.min(+$("#pa").value||0,debtOf(id));if(a<=0)return;D().payments.push({id:store.id(),cust:id,amt:a,t:Date.now(),note:$("#pn").value.trim()});cashAdd("in","Thu nợ khách",a,"",1);store.save();render()}

// ===== Báo cáo =====
function vRep(){
  const os=D().orders,today=os.filter(o=>day(o.t)===day(Date.now()));
  const profit=l=>l.reduce((s,o)=>s+o.items.reduce((a,i)=>a+(i.price-i.cost)*i.qty,0)-(o.disc||0),0);
  const days=[...Array(7)].map((_,k)=>{const d=new Date();d.setDate(d.getDate()-6+k);return{l:d.getDate(),v:os.filter(o=>day(o.t)===d.toDateString()).reduce((s,o)=>s+o.total,0)}});
  const mx=Math.max(1,...days.map(d=>d.v)),low=D().products.filter(p=>p.stock<=p.min);
  return repCard()+yearCard()+`<div class="grid" data-perm="report"><div class="card stat"><span class="mut">Doanh thu hôm nay</span><b>${fmt(today.reduce((s,o)=>s+o.total,0))}</b></div>
  <div class="card stat"><span class="mut">Lợi nhuận hôm nay</span><b>${can("profit")?fmt(profit(today)):"•••"}</b></div>
  <div class="card stat"><span class="mut">Số đơn hôm nay</span><b>${today.length}</b></div>
  <div class="card stat" data-perm="profit"><span class="mut">Tổng lợi nhuận</span>${showProfit&&can("profit")?`<b>${fmt(profit(os))}</b><button class="g" style="padding:4px 10px;margin-top:4px" onclick="showProfit=false;render()">Ẩn</button>`:`<b>••••••</b><button style="padding:4px 10px;margin-top:4px" onclick="showProfit=true;render()">Xem</button>`}</div></div>
  <div class="card" data-perm="report"><b>7 ngày qua</b><div class="bar" style="margin-top:8px">${days.map(d=>`<div style="height:${d.v/mx*100}%" title="${fmt(d.v)}"></div>`).join("")}</div><div class="bar" style="height:auto;margin-top:4px">${days.map(d=>`<span class="mut" style="flex:1;text-align:center">${d.l}</span>`).join("")}</div></div>
  <div class="card" data-perm="report"><b>Sắp hết hàng</b>${low.map(p=>`<div class="item"><span>${esc(p.name)}</span><span class="low">còn ${fmtQ(p.stock)}</span></div>`).join("")||`<div class="mut">Không có</div>`}</div>
  ${voidCard()}<div class="card" data-perm="orders"><b>Đơn gần đây</b>${os.slice(-15).reverse().map(o=>`${orderRow(o)}`).join("")||`<div class="mut">Chưa có đơn</div>`}</div>`;
}

// ===== Khách tiềm năng + gửi mẫu thử =====
let custView="cust",leadEdit=null,lq="",lf="all",leadTxt="",ctf="all",ltf="all";
function vCust(){
  const tg=`<div class="row" style="margin-bottom:8px">${[["cust","Khách hàng"],["lead","Tiềm năng ("+D().leads.length+")"+(dueList().length?" 🔔"+dueList().length:"")]].map(([k,l])=>`<button class="${custView===k?"":"g"}" onclick="custView='${k}';custEdit=null;leadEdit=null;render()">${l}</button>`).join("")}</div>`;
  if(custView==="lead")return tg+vLead();
  return (custEdit?"":tg)+vCustList();
}
function vLead(){
  if(leadEdit){const c=leadEdit;return `<div class="card"><b>${c.id?"Sửa":"Thêm"} khách tiềm năng</b>
  <input id="ln" placeholder="Tên khách" value="${esc(c.name)}"><input id="lp" type="tel" placeholder="Số điện thoại" value="${esc(c.phone)}">
  <input id="la" placeholder="Địa chỉ" value="${esc(c.addr)}"><input id="lm" placeholder="Ghi chú chăm sóc (tùy chọn)" value="${esc(c.note)}">${typeRadios(c.type)}
  <label class="row" style="gap:10px;margin-bottom:10px"><input id="lc" type="checkbox" style="width:22px;height:22px;margin:0;flex:0 0 auto" ${c.sample?"checked":""}><span>Đã gửi mẫu thử</span></label>
  <div class="row"><button class="g" onclick="leadEdit=null;render()">Hủy</button><button onclick="saveL()">Lưu</button></div></div>`}
  const all=D().leads,sent=all.filter(c=>c.sample).length,k=lq.toLowerCase();
  const list=all.filter(c=>(ltf==="all"||c.type===ltf)&&(lf==="all"||(lf==="sent"&&c.sample)||(lf==="not"&&!c.sample))&&(c.name+c.phone+(c.addr||"")).toLowerCase().includes(k));
  return dueBanner()+`<div class="row" style="margin-bottom:8px"><button onclick="leadEdit={name:'',phone:'',addr:'',note:'',sample:false};render()">+ Thêm tiềm năng</button><button class="g" onclick="expL()">Xuất danh sách</button></div>
  ${leadTxt?`<div class="card"><div class="mut" style="margin-bottom:6px">Chạm vào ô, chọn tất cả, sao chép rồi dán vào Excel / Google Sheets</div><textarea readonly onclick="this.select()">${esc(leadTxt)}</textarea><button style="width:100%;margin-bottom:8px" onclick="dl('khach-tiem-nang.csv',toCsv(leadTxt),'text/csv')">⬇️ Tải file Excel (.csv)</button><button class="g" style="width:100%" onclick="leadTxt='';render()">Đóng</button></div>`:""}
  <div class="row" style="margin-bottom:8px">${[["all","Tất cả ("+all.length+")"],["sent","Đã gửi mẫu ("+sent+")"],["not","Chưa gửi ("+(all.length-sent)+")"]].map(([v,l])=>`<button class="${lf===v?"":"g"}" style="padding:8px 4px;font-size:13px" onclick="lf='${v}';render()">${l}</button>`).join("")}</div>
  ${typeChips("ltf",D().leads)}<input id="lsr" placeholder="Tìm theo tên, SĐT, địa chỉ..." value="${esc(lq)}" oninput="lq=this.value;keepL()">
  <div class="card">${list.map(c=>`<div class="item" style="align-items:flex-start"><div><b>${esc(c.name)}</b>${typeTag(c.type)}${leadDue(c)}
  ${c.phone?`<div><a href="tel:${esc(c.phone)}">📞 ${esc(c.phone)}</a></div>`:""}
  ${c.addr?`<div class="mut">📍 <a href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(c.addr)}" target="_blank" rel="noopener">${esc(c.addr)}</a></div>`:""}
  ${c.note?`<div class="mut">📝 ${esc(c.note)}</div>`:""}
  <label class="row" style="gap:8px;margin-top:6px;justify-content:flex-start"><input type="checkbox" style="width:20px;height:20px;margin:0;flex:0 0 auto" ${c.sample?"checked":""} onchange="togS(${c.id})"><span ${c.sample?'style="color:var(--ok)"':'class="mut"'}>${c.sample?"Đã gửi mẫu thử"+(c.sampleDate?" · "+new Date(c.sampleDate).toLocaleDateString("vi-VN"):""):"Chưa gửi mẫu thử"}</span></label></div>
  <div class="f0" style="display:flex;flex-direction:column;gap:6px"><button class="g" onclick="leadEdit=D().leads.find(x=>x.id===${c.id});render()">Sửa</button><button class="${delArm==="t"+c.id?"":"g"}" onclick="toCust(${c.id})">${delArm==="t"+c.id?"Chuyển?":"→ KH"}</button><button class="${delArm==="l"+c.id?"d":"g"}" onclick="del('l',${c.id})">${delArm==="l"+c.id?"Xóa?":"🗑"}</button></div></div>`).join("")||`<div class="mut">Chưa có khách tiềm năng</div>`}</div>`;
}
function keepL(){const v=$("#lsr").value;render();const e=$("#lsr");e.focus();e.setSelectionRange(v.length,v.length)}
function saveL(){const o={name:$("#ln").value.trim(),phone:$("#lp").value.trim(),addr:$("#la").value.trim(),note:$("#lm").value.trim(),sample:$("#lc").checked,type:getType()};if(!o.name)return;
  const was=leadEdit.sample;Object.assign(leadEdit,o);if(o.sample&&!was){leadEdit.sampleDate=Date.now();leadEdit.remindAt=Date.now()+3*864e5;leadEdit.done=false}if(!o.sample){delete leadEdit.sampleDate;delete leadEdit.remindAt;leadEdit.done=false}
  if(!leadEdit.id){leadEdit.id=store.id();leadEdit.t=Date.now();D().leads.push(leadEdit)}
  leadEdit=null;store.save();render()}
function togS(id){const c=D().leads.find(x=>x.id===id);c.sample=!c.sample;if(c.sample){c.sampleDate=Date.now();c.remindAt=Date.now()+3*864e5;c.done=false}else{delete c.sampleDate;delete c.remindAt;c.done=false}store.save();render()}
function toCust(id){if(delArm!=="t"+id){delArm="t"+id;render();return}
  const l=D().leads.find(x=>x.id===id);if(!l)return;D().customers.push({id:store.id(),name:l.name,phone:l.phone,addr:l.addr,note:l.note});D().leads=D().leads.filter(x=>x.id!==id);delArm=null;store.save();render()}
function expL(){leadTxt=["Tên\tPhân loại\tSĐT\tĐịa chỉ\tGửi mẫu thử\tNgày gửi mẫu\tGhi chú"].concat(D().leads.map(c=>[c.name,c.type||"",c.phone,c.addr||"",c.sample?"Đã gửi":"Chưa gửi",c.sampleDate?new Date(c.sampleDate).toLocaleDateString("vi-VN"):"",c.note||""].join("\t"))).join("\n");render()}

const TYPES=["Bán lẻ","Quán vỉa hè","Xe cà phê mang đi","Quán coffee cố định"];
function typeRadios(t){return `<div style="margin:2px 0 10px"><div class="mut" style="margin-bottom:4px">Phân loại khách hàng</div>${TYPES.map(x=>`<label class="row" style="gap:10px;justify-content:flex-start;padding:5px 0"><input type="radio" name="ty" value="${x}" style="width:20px;height:20px;margin:0;flex:0 0 auto" ${t===x?"checked":""}><span>${x}</span></label>`).join("")}</div>`}
function getType(){const e=document.querySelector('input[name="ty"]:checked');return e?e.value:""}
function typeTag(t){return t?` <span class="tag">${esc(t)}</span>`:""}
function typeChips(v,arr){const cur=v==="ltf"?ltf:ctf;return `<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px">${[["all","Tất cả loại"],...TYPES.map(x=>[x,x])].map(([k,l])=>`<button class="${cur===k?"":"g"}" style="padding:6px 10px;font-size:13px" onclick="${v}='${k}';render()">${l}${k==="all"?"":" ("+arr.filter(c=>c.type===k).length+")"}</button>`).join("")}</div>`}
// Nhắc chăm sóc: sau 3 ngày kể từ lúc gửi mẫu thử
function dueAt(c){return c.sample&&!c.done?(c.remindAt||(c.sampleDate||0)+3*864e5):0}
function isDue(c){const d=dueAt(c);return d&&d<=Date.now()}
function dueList(){return D().leads.filter(isDue)}
function leadDue(c){
  if(!c.sample)return "";
  if(c.done)return `<div class="mut">✓ Đã chăm sóc${c.doneDate?" · "+new Date(c.doneDate).toLocaleDateString("vi-VN"):""}</div>`;
  if(isDue(c))return `<div class="low" style="margin-top:4px">🔔 Đến hạn chăm sóc (gửi mẫu ${new Date(c.sampleDate).toLocaleDateString("vi-VN")})</div><div class="row" style="margin-top:6px;justify-content:flex-start"><button style="padding:6px 10px;font-size:13px" onclick="careDone(${c.id})">Đã chăm sóc</button><button class="g" style="padding:6px 10px;font-size:13px" onclick="snooze(${c.id})">Nhắc lại sau 3 ngày</button></div>`;
  return `<div class="mut">⏰ Nhắc chăm sóc: ${new Date(dueAt(c)).toLocaleDateString("vi-VN")}</div>`;
}
function dueBanner(){const l=dueList();return l.length?`<div class="card" style="border-color:var(--bad)"><b class="low">🔔 ${l.length} khách cần chăm sóc hôm nay</b>${l.map(c=>`<div class="mut">• ${esc(c.name)}${c.phone?" · "+esc(c.phone):""}</div>`).join("")}</div>`:""}
function careDone(id){const c=D().leads.find(x=>x.id===id);c.done=true;c.doneDate=Date.now();store.save();render()}
function snooze(id){const c=D().leads.find(x=>x.id===id);c.remindAt=Date.now()+3*864e5;store.save();render()}

// ===== Tải file / sao lưu =====
function dl(name,text,type){const b=new Blob([text],{type:type||"text/plain"}),u=URL.createObjectURL(b),a=document.createElement("a");a.href=u;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),2000)}
function toCsv(t){return "\ufeff"+t.split("\n").map(l=>l.split("\t").map(c=>'"'+c.replace(/"/g,'""')+'"').join(",")).join("\r\n")}
function dlBackup(){D().lastBackup=Date.now();store.save();dl("sao-luu-"+localISO(new Date())+".json",JSON.stringify(D()),"application/json");render()}
function impFile(el){const f=el.files[0];if(!f)return;const r=new FileReader();r.onload=()=>{try{const d=JSON.parse(r.result);if(!d.products)throw 0;store.data=Object.assign(store.data,d);store.save();render();$("#bkmsg").textContent="✓ Đã khôi phục dữ liệu"}catch(e){$("#bkmsg").textContent="File không hợp lệ"}};r.readAsText(f)}
function backupNote(){const d=D();if(!isAdmin()||tab==="set"||!(d.products.length||d.orders.length||d.customers.length))return "";const days=d.lastBackup?(Date.now()-d.lastBackup)/864e5:99;
  return days>7?`<div class="card" style="border-color:var(--bad)"><b class="low">💾 ${d.lastBackup?"Đã "+Math.floor(days)+" ngày":"Chưa"} sao lưu dữ liệu</b><div class="mut" style="margin:4px 0 8px">Nên sao lưu để tránh mất dữ liệu.</div><button onclick="go('set')">Đi tới Sao lưu</button></div>`:""}

// ===== Sao chép nhanh mã sao lưu =====
function copyText(t){return new Promise(res=>{const fb=()=>{try{const a=document.createElement("textarea");a.value=t;a.style.cssText="position:fixed;opacity:0;top:0;left:0";document.body.appendChild(a);a.focus();a.select();a.setSelectionRange(0,t.length);const ok=document.execCommand("copy");a.remove();res(ok)}catch(e){res(false)}};
  if(navigator.clipboard&&window.isSecureContext)navigator.clipboard.writeText(t).then(()=>res(true),fb);else fb()})}
function copyBk(){const t=JSON.stringify(D());copyText(t).then(ok=>{
  if(ok){D().lastBackup=Date.now();store.save();render();$("#bkmsg").textContent="✓ Đã sao chép mã sao lưu. Hãy dán vào nơi bạn muốn lưu (ghi chú, Zalo...)."}
  else{exp();$("#bkmsg").textContent="Không tự sao chép được. Mã đã hiện ở ô bên dưới, hãy chọn tất cả và sao chép."}})}

// ===== Vuốt trái/phải để đổi tab =====
(function(){let x0=0,y0=0,t0=0,ok=false;
  document.addEventListener("touchstart",e=>{const t=e.touches[0];x0=t.clientX;y0=t.clientY;t0=Date.now();ok=e.touches.length===1&&!e.target.closest("input,textarea,select")},{passive:true});
  document.addEventListener("touchend",e=>{if(!ok)return;ok=false;const t=e.changedTouches[0],dx=t.clientX-x0,dy=t.clientY-y0;
    if(Math.abs(dx)<70||Math.abs(dx)<Math.abs(dy)*1.5||Date.now()-t0>700)return;
    if(!me()||edit||custEdit||leadEdit||delAsk||uEdit||uPw||retAsk||ordEdit||purForm||supEdit||stkForm||cashForm||rcpt||W.showRes||W.spinning)return;
    if(window.getSelection&&String(window.getSelection()))return;
    const vt=tabs.filter(t=>tabOk(t[0])),i=vt.findIndex(a=>a[0]===tab),n=i+(dx<0?1:-1);
    if(n>=0&&n<vt.length){go(vt[n][0]);window.scrollTo(0,0)}
  },{passive:true});
})();

// ===== Hộp xác nhận xóa + Top 3 khách hàng =====
function delModal(){if(!delAsk)return "";const l=delAsk.k==="p"?"products":delAsk.k==="l"?"leads":delAsk.k==="o"?"orders":delAsk.k==="u"?"users":delAsk.k==="e"?"cash":delAsk.k==="s"?"sup":"customers",it=D()[l].find(x=>x.id===delAsk.id),what=delAsk.k==="p"?"Sản phẩm":delAsk.k==="o"?"Hủy đơn hàng (hoàn lại tồn kho, lưu vào lịch sử hủy)":delAsk.k==="u"?"Tài khoản":delAsk.k==="e"?"Khoản thu chi":delAsk.k==="s"?"Nhà cung cấp":"Khách hàng";
  return `<div style="position:fixed;inset:0;background:rgba(0,0,0,.55);z-index:50;display:flex;align-items:center;justify-content:center;padding:20px"><div class="card" style="max-width:340px;width:100%;margin:0"><b>Bạn có chắc chắn xóa?</b><div class="mut" style="margin:8px 0 14px">${what}: <b>${esc(it?(it.name||it.cat||"#"+it.id):"")}</b></div><div class="row"><button class="g" onclick="delAsk=null;render()">Không</button><button class="d" onclick="delYes()">Có</button></div></div></div>`}
function topCard(){
  const m={};D().orders.forEach(o=>{if(o.cust){const r=m[o.cust]||(m[o.cust]={n:0,t:0});r.n++;r.t+=o.total}});
  const top=Object.entries(m).map(([id,r])=>({c:D().customers.find(x=>x.id==id),...r})).filter(x=>x.c).sort((a,b)=>b.t-a.t).slice(0,3);
  if(!top.length)return "";
  const R=[["💎","Kim Cương","#0ea5e9"],["🏅","Bạch Kim","#64748b"],["🥇","Vàng","#ca8a04"]];
  return `<div class="card"><b>🏆 Top 3 khách mua nhiều nhất</b>${top.map((x,i)=>`<div class="item"><div><span style="font-weight:700;color:${R[i][2]}">${R[i][0]} Top ${i+1} · ${R[i][1]}</span><div><b>${esc(x.c.name)}</b></div><div class="mut">${x.n} đơn hàng</div></div><b>${fmt(x.t)}</b></div>`).join("")}</div>`;
}

// ===== Tìm nhanh khách hàng khi bán hàng =====
let csq="";
function nz(s){return String(s||"").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/đ/g,"d")}
function custPicker(){
  if(custId&&!D().customers.find(c=>c.id==custId))custId="";
  const sel=D().customers.find(c=>c.id==custId);
  if(sel)return `<div class="row" style="margin-bottom:8px;align-items:flex-start"><div style="flex:1"><b>👤 ${esc(sel.name)}</b>${typeTag(sel.type)}<div class="mut">${esc(sel.phone)}${sel.addr?" · 📍 "+esc(sel.addr):""}</div></div><button class="g f0" onclick="custId='';render()">Đổi</button></div>`;
  const k=nz(csq).trim(),inp=`<input id="csq" placeholder="Tìm khách hàng: gõ tên, SĐT hoặc địa chỉ..." value="${esc(csq)}" oninput="csq=this.value;keepCS()" autocomplete="off">`;
  if(!k)return inp+`<div class="mut" style="margin:-2px 0 8px">Đang chọn: Khách lẻ</div>`;
  const dc={};D().customers.forEach(c=>{const n=nz(c.name).trim();dc[n]=(dc[n]||0)+1});
  const list=D().customers.filter(c=>nz(c.name+" "+c.phone+" "+(c.addr||"")).includes(k)).sort((a,b)=>(nz(a.name).startsWith(k)?0:1)-(nz(b.name).startsWith(k)?0:1)).slice(0,6);
  return inp+`<div style="border:1px solid var(--bd);border-radius:8px;margin-bottom:8px;overflow:hidden">${list.map(c=>{const dup=dc[nz(c.name).trim()]>1;
    return `<div class="item" style="padding:10px;cursor:pointer" onclick="pickC(${c.id})"><div><b>${esc(c.name)}</b>${dup?` <span class="tag" style="color:var(--bad)">Trùng tên</span>`:""}${typeTag(c.type)}<div class="mut">${esc(c.phone)}</div>${dup?`<div class="mut">📍 ${c.addr?esc(c.addr):"(chưa có địa chỉ)"}</div>`:""}</div><button class="f0">Chọn</button></div>`}).join("")||`<div class="mut" style="padding:10px">Không tìm thấy khách. Hãy thêm ở tab Khách.</div>`}<div class="item" style="padding:10px;cursor:pointer" onclick="csq='';render()"><span class="mut">Bán cho Khách lẻ (bỏ chọn)</span></div></div>`;
}
function keepCS(){const v=$("#csq").value;render();const e=$("#csq");e.focus();e.setSelectionRange(v.length,v.length)}
function pickC(id){custId=String(id);csq="";msg="";render()}

// ===== Đăng nhập & phân quyền =====
const LOGO="data:image/jpeg;base64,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",SKEY="qlbh_session";
const PERMS=[["sell","Bán hàng / Tạo đơn mới"],["orders","Xem danh sách đơn hàng"],["orderEdit","Sửa / Xóa đơn hàng"],["products","Quản lý kho / Sản phẩm"],["editPrice","Sửa giá (giá vốn, giá bán)"],["customers","Quản lý khách hàng và khách tiềm năng"],["debt","Công nợ"],["report","Xem báo cáo doanh thu"],["profit","Xem lợi nhuận"],["export","Xuất dữ liệu (Excel / CSV)"],["cash","Thu chi / Sổ quỹ / Chốt ca"],["del","Xóa sản phẩm / khách hàng"]];
let uEdit=null,uPw=null;
function hp(s){s="hp&c|"+s;let a=0xdeadbeef,b=0x41c6ce57;for(let i=0;i<s.length;i++){const c=s.charCodeAt(i);a=Math.imul(a^c,2654435761);b=Math.imul(b^c,1597334677)}a=Math.imul(a^(a>>>16),2246822507)^Math.imul(b^(b>>>13),3266489909);b=Math.imul(b^(b>>>16),2246822507)^Math.imul(a^(a>>>13),3266489909);return (4294967296*(2097151&b)+(a>>>0)).toString(36)}
function ensureAdmin(){const U=D().users;if(!U.some(u=>u.role==="admin")){U.push({id:store.id(),name:"Quản trị viên",username:"admin",ph:hp("123"),role:"admin",active:true,perms:{}});store.save()}}
function me(){try{const s=JSON.parse(localStorage.getItem(SKEY)||"null");return s&&D().users.find(x=>x.id===s.uid&&x.active)||null}catch(e){return null}}
function isAdmin(){const u=me();return !!u&&u.role==="admin"}
function can(p){const u=me();return !!u&&(u.role==="admin"||!!(u.perms&&u.perms[p]))}
function tabOk(k){return ({sell:can("sell"),prod:can("products"),cust:can("customers"),debt:can("debt"),cash:can("cash"),rep:can("report")||can("orders"),users:isAdmin(),set:!!me(),shop:isCust(),wheel:isAdmin(),myord:!!me()&&!isAdmin(),appr:isAdmin(),notif:!!me()})[k]}
function firstTab(){return ["shop","sell","prod","cust","debt","cash","rep","myord","set"].find(k=>tabOk(k))||"set"}
function showLogin(err,un){
  let L=document.getElementById("login");if(!L){L=document.createElement("div");L.id="login";document.body.appendChild(L)}
  L.style.cssText="position:fixed;inset:0;z-index:100;background:var(--bg);overflow:auto;display:flex;align-items:center;justify-content:center;padding:20px";
  L.innerHTML=`<div style="width:100%;max-width:360px;text-align:center"><img src="${LOGO}" alt="H&amp;P COFFEE" style="width:190px;max-width:60%;height:auto;background:#fff;border-radius:24px;padding:8px;margin-bottom:10px"><h2 style="margin:4px 0 2px">Đăng nhập</h2><div class="mut" style="margin-bottom:14px">Quản lý bán hàng</div>
  <div class="card" style="text-align:left"><input id="lu" placeholder="Tên đăng nhập" autocapitalize="none" autocomplete="username" value="${esc(un||"")}" onkeydown="if(event.key==='Enter')$('#lpw').focus()">
  <div style="position:relative"><input id="lpw" type="password" placeholder="Mật khẩu" autocomplete="current-password" style="padding-right:70px" onkeydown="if(event.key==='Enter')doLogin()"><button type="button" class="g" style="position:absolute;right:4px;top:4px;padding:6px 10px;font-size:13px" onclick="togPw(this)">Hiện</button></div>
  <div class="low" style="min-height:22px;margin-bottom:6px">${esc(err||"")}</div><button style="width:100%" onclick="doLogin()">Đăng nhập</button></div></div>`;
}
function togPw(b){const e=$("#lpw");e.type=e.type==="password"?"text":"password";b.textContent=e.type==="password"?"Hiện":"Ẩn"}
function doLogin(){const un=$("#lu").value.trim(),pw=$("#lpw").value;
  const u=D().users.find(x=>x.username.toLowerCase()===un.toLowerCase());
  if(!u||u.ph!==hp(pw))return showLogin("Sai tên đăng nhập hoặc mật khẩu",un);
  if(!u.active)return showLogin("Tài khoản đã bị khóa. Hãy liên hệ quản trị viên.",un);
  try{localStorage.setItem(SKEY,JSON.stringify({uid:u.id}))}catch(e){}
  tab="sell";render()}
function logout(){try{localStorage.removeItem(SKEY)}catch(e){}cart=[];custId="";edit=null;custEdit=null;leadEdit=null;uEdit=null;uPw=null;render()}
function hdrUser(){const u=me();$("#sync").innerHTML=`${esc(u.name)} · ${roleName(u)} <button class="g" style="padding:4px 10px;font-size:12px" onclick="go('notif')">🔔${unread()?" "+unread():""}</button><button class="g" style="padding:4px 10px;font-size:12px" onclick="logout()">Đăng xuất</button>`}
function applyPerms(){
  const hide=(s,ok)=>{if(!ok)document.querySelectorAll(s).forEach(e=>{e.style.display="none"})};
  document.querySelectorAll("[data-perm]").forEach(e=>{if(!can(e.dataset.perm))e.style.display="none"});
  hide(`[onclick^="del('p'"],[onclick^="del('c'"],[onclick^="del('l'"]`,can("del"));
  hide(`[onclick^="del('o'"],[onclick^="retOpen("],[onclick^="ordOpen("]`,can("orderEdit"));
  hide(`[onclick^="expRep"],[onclick^="expC"],[onclick^="expL"],[onclick^="expBook"],[onclick^="dl("]`,can("export"));
  if(!can("editPrice")&&edit&&edit.id)["#c","#pr","#t0","#t1","#t2","#t3"].forEach(s=>{const e=$(s);if(e)e.disabled=true});
}
function vSet(){const u=me();
  return `${u.role==="admin"&&u.ph===hp("123")?`<div class="card" style="border-color:var(--bad)"><b class="low">⚠️ Bạn đang dùng mật khẩu mặc định. Hãy đổi ngay!</b></div>`:""}
  <div class="card"><b>👤 ${esc(u.name)}</b> <span class="tag">${roleName(u)}</span><div class="mut" style="margin-bottom:10px">@${esc(u.username)}</div>
  <b>Đổi mật khẩu</b><input id="op" type="password" placeholder="Mật khẩu hiện tại" style="margin-top:6px"><input id="np2" type="password" placeholder="Mật khẩu mới"><div class="mut" id="merr" style="min-height:18px"></div>
  <button style="width:100%;margin-bottom:8px" onclick="myPw()">Đổi mật khẩu</button><button class="g" style="width:100%" onclick="logout()">Đăng xuất</button></div>`+(u.role==="admin"?vSetOld():"");}
function myPw(){const u=me(),o=$("#op").value,n=$("#np2").value,m=$("#merr");
  if(u.ph!==hp(o)){m.className="low";m.textContent="Mật khẩu hiện tại không đúng";return}
  if(n.length<3){m.className="low";m.textContent="Mật khẩu mới từ 3 ký tự";return}
  u.ph=hp(n);store.save();render();$("#merr").textContent="✓ Đã đổi mật khẩu"}
function uE(m){const e=$("#uerr");if(e)e.textContent=m}
function vUsers(){
  if(uPw){const u=D().users.find(x=>x.id===uPw);return `<div class="card"><b>Đổi mật khẩu: ${esc(u.name)}</b><input id="np" type="text" placeholder="Mật khẩu mới" style="margin-top:8px"><div class="low" id="uerr" style="min-height:20px"></div><div class="row"><button class="g" onclick="uPw=null;render()">Hủy</button><button onclick="savePw()">Lưu</button></div></div>`}
  if(uEdit){const u=uEdit,p=u.perms||{};return `<div class="card"><b>${u.id?"Sửa tài khoản":"Tạo tài khoản mới"}</b><div class="low" id="uerr" style="min-height:20px"></div>
  ${u.role==="admin"?"":`<select id="ur" onchange="uRole(this.value)"><option value="staff" ${u.role!=="customer"?"selected":""}>Nhân viên</option><option value="customer" ${u.role==="customer"?"selected":""}>Khách hàng</option></select>`}<input id="un" placeholder="Họ tên hiển thị" value="${esc(u.name)}"><input id="uu" placeholder="Tên đăng nhập" autocapitalize="none" value="${esc(u.username)}" ${u.id?"disabled":""}>
  ${u.id?"":`<input id="up" type="text" placeholder="Mật khẩu" value="${esc(u.pw||"")}">`}${u.role==="customer"?`${!u.cid?`<input id="uph" placeholder="Số điện thoại"><input id="uad" placeholder="Địa chỉ giao hàng">`:""}<select id="ucid"><option value="">Tạo hồ sơ khách mới</option>${D().customers.map(c=>`<option value="${c.id}" ${c.id==u.cid?"selected":""}>Liên kết: ${esc(c.name)}${c.addr?" · "+esc(c.addr):""}</option>`).join("")}</select>`:""}
  <select id="us"><option value="1" ${u.active!==false?"selected":""}>Hoạt động</option><option value="0" ${u.active===false?"selected":""}>Khóa</option></select>
  ${u.role==="customer"?`<div class="mut" style="margin-bottom:10px">Tài khoản khách hàng: chỉ xem sản phẩm, đặt hàng và theo dõi đơn.</div>`:u.role==="admin"?`<div class="mut" style="margin-bottom:10px">Quản trị viên có toàn quyền.</div>`:`<div class="row" style="margin-bottom:4px"><b>Phân quyền</b><button class="g" style="padding:4px 8px;font-size:12px" onclick="allPm(true)">Chọn tất cả</button><button class="g" style="padding:4px 8px;font-size:12px" onclick="allPm(false)">Bỏ chọn</button></div>
  ${PERMS.map(([k,l])=>`<label class="row" style="gap:10px;justify-content:flex-start;padding:6px 0"><input type="checkbox" name="pm" value="${k}" style="width:20px;height:20px;margin:0;flex:0 0 auto" ${p[k]?"checked":""}><span>${l}</span></label>`).join("")}`}
  <div class="row" style="margin-top:8px"><button class="g" onclick="uEdit=null;render()">Hủy</button><button onclick="saveU()">Lưu</button></div></div>`}
  const self=me().id;
  return `<h3 style="margin:4px 0 10px">Quản lý Tài khoản &amp; Phân quyền</h3><button style="width:100%;margin-bottom:10px" onclick="uEdit={name:'',username:'',active:true,role:'staff',perms:{sell:true}};render()">+ Tạo tài khoản</button>${typeof sb!=="undefined"&&sb?`<div class="mut" style="margin:-4px 0 10px">Nếu tạo ở đây báo lỗi email, hãy tạo trong Supabase (Authentication → Users → Add user, email tên@hpcoffee.app, tích Auto Confirm). Tài khoản sẽ hiện ở đây ngay (loại Nhân viên, chưa có quyền nào): bấm Sửa quyền để chọn loại và cấp quyền.</div>`:""}
  <div class="card">${D().users.map(u=>`<div class="item" style="align-items:flex-start"><div><b>${esc(u.name)}</b> <span class="tag">${roleName(u)}</span> <span class="tag" style="color:${u.active?"var(--ok)":"var(--bad)"}">${u.active?"Hoạt động":"Khóa"}</span><div class="mut">@${esc(u.username)} · ${u.role==="admin"?"Toàn quyền":u.role==="customer"?"Đặt hàng":Object.values(u.perms||{}).filter(Boolean).length+"/"+PERMS.length+" quyền"}</div></div>
  <div class="f0" style="display:flex;flex-direction:column;gap:6px"><button class="g" onclick="uEdit=D().users.find(x=>x.id==='${u.id}');render()">Sửa quyền</button><button class="g" onclick="uPw='${u.id}';render()">Đổi mật khẩu</button>${u.id===self?"":`<button class="g" onclick="lockU('${u.id}')">${u.active?"Khóa":"Mở khóa"}</button><button class="g" onclick="del('u','${u.id}')">Xóa</button>`}</div></div>`).join("")}</div>`;
}
function allPm(v){document.querySelectorAll('input[name="pm"]').forEach(e=>{e.checked=v})}
function lockU(id){const u=D().users.find(x=>x.id===id);if(u&&u.id!==me().id){u.active=!u.active;store.save();render()}}
function savePw(){const p=$("#np").value;if(p.length<3)return uE("Mật khẩu từ 3 ký tự");D().users.find(x=>x.id===uPw).ph=hp(p);uPw=null;store.save();render()}
function saveU(){
  const name=$("#un").value.trim(),pm={};document.querySelectorAll('input[name="pm"]:checked').forEach(e=>{pm[e.value]=true});
  if(!name)return uE("Hãy nhập họ tên hiển thị");
  const act=$("#us").value==="1";
  if(!uEdit.id){const un=$("#uu").value.trim().toLowerCase().replace(/\s+/g,""),pw=$("#up").value;
    if(!un||pw.length<3)return uE("Nhập tên đăng nhập và mật khẩu (từ 3 ký tự)");
    if(D().users.some(x=>x.username.toLowerCase()===un))return uE("Tên đăng nhập đã tồn tại");
    const role=uEdit.role==="customer"?"customer":"staff";let cid=null;if(role==="customer"){cid=$("#ucid").value?+$("#ucid").value:null;if(!cid){cid=store.id();D().customers.push({id:cid,name,phone:$("#uph").value.trim(),addr:$("#uad").value.trim(),note:"Tài khoản đặt hàng",type:""})}}
    D().users.push({id:store.id(),name,username:un,ph:hp(pw),role,active:act,perms:role==="customer"?{}:pm,cid})}
  else{uEdit.name=name;uEdit.active=uEdit.id===me().id?true:act;if(uEdit.role!=="admin")uEdit.perms=pm}
  uEdit=null;store.save();render()}

// ===== Đặt hàng, duyệt đơn, thông báo =====
let apprMsg="",sc={},sAddr=null,sNote="",sPay="Tiền mặt",sQ="";
const ST={pending:["⏳ Chờ duyệt","var(--mut)"],approved:["✅ Đã duyệt","var(--ok)"],rejected:["❌ Từ chối","var(--bad)"]};
function roleName(u){return u.role==="admin"?"Admin":u.role==="customer"?"Khách hàng":"Nhân viên"}
function isCust(){const u=me();return !!u&&u.role==="customer"}
function dt(t){return new Date(t).toLocaleString("vi-VN")}
function uRole(v){const g=s=>{const e=$(s);return e?e.value:""};uEdit.name=g("#un");uEdit.username=g("#uu");uEdit.pw=g("#up");uEdit.role=v;render()}
function myNotes(){const u=me();return D().notes.filter(n=>n.to===u.id||(u.role==="admin"&&n.to==="admin"))}
function unread(){return me()?myNotes().filter(n=>!n.read).length:0}
function pendCount(){return D().reqs.filter(r=>r.status==="pending").length}
function pushNote(to,text){D().notes.push({id:store.id(),t:Date.now(),to,text,read:false})}
function sendReq(o){const u=me(),c=D().customers.find(x=>x.id==o.cust)||{};
  const r={id:store.id(),t:Date.now(),items:o.items.map(i=>({id:i.id,name:i.name,price:i.price,cost:i.cost,qty:i.qty})),total:o.total,cust:String(o.cust||""),pay:o.pay,addr:o.addr||c.addr||"",phone:o.phone||c.phone||"",note:o.note||"",by:u.id,byName:u.name,role:u.role,status:"pending"};
  D().reqs.push(r);pushNote("admin",`🛒 Đơn mới #${r.id} từ ${u.name} (${roleName(u)}): ${r.items.reduce((s,i)=>s+i.qty,0)} sản phẩm · ${fmt(r.total)} — chờ duyệt`);store.save();return r}
function reqBody(r){const c=D().customers.find(x=>x.id==r.cust);
  return `<div style="margin-top:6px">${r.items.map(i=>{const p=D().products.find(x=>x.id===i.id);return `<div class="mut">• <b>${esc((p&&p.sku)||"—")}</b> · ${esc(i.name)} × <b>${fmtQ(i.qty)}</b> = ${fmt(i.price*i.qty)}</div>`}).join("")}</div>
  <div style="margin-top:6px"><b>Tổng: ${fmt(r.total)}</b> <span class="tag">${esc(r.pay)}</span></div>${c?`<div class="mut">Khách: ${esc(c.name)}</div>`:""}${r.phone?`<div class="mut">📞 ${esc(r.phone)}</div>`:""}${r.addr?`<div class="mut">📍 ${esc(r.addr)}</div>`:""}${r.note?`<div class="mut">📝 ${esc(r.note)}</div>`:""}`}
function vAppr(){
  const P=D().reqs.filter(r=>r.status==="pending").reverse(),H=D().reqs.filter(r=>r.status!=="pending").slice(-8).reverse();
  return `<h3 style="margin:4px 0 10px">✅ Duyệt đơn hàng</h3>${apprMsg?`<div class="low" style="margin-bottom:8px">${esc(apprMsg)}</div>`:""}
  ${P.map(r=>`<div class="card"><b>${esc(r.byName)}</b> <span class="tag">${roleName({role:r.role})}</span> <span class="mut">#${r.id} · ${dt(r.t)}</span>${reqBody(r)}<input id="rn${r.id}" placeholder="Lý do từ chối (không bắt buộc)" style="margin-top:8px"><div class="row"><button class="g" onclick="reject(${r.id})">Từ chối</button><button onclick="approve(${r.id})">Duyệt đơn</button></div></div>`).join("")||`<div class="card mut">Không có đơn nào chờ duyệt</div>`}
  ${H.length?`<b>Đã xử lý gần đây</b><div class="card" style="margin-top:6px">${H.map(r=>`<div class="item"><div>#${r.id} · ${esc(r.byName)}<div class="mut">${fmt(r.total)}</div></div><span class="tag" style="color:${ST[r.status][1]}">${ST[r.status][0]}</span></div>`).join("")}</div>`:""}`;
}
function approve(id){const r=D().reqs.find(x=>x.id===id);if(!r||r.status!=="pending")return;
  const bad=r.items.find(i=>{const p=D().products.find(x=>x.id===i.id);return !p||p.stock<i.qty});
  if(bad){apprMsg="Không đủ tồn kho: "+bad.name;return render()}
  r.items.forEach(i=>{D().products.find(x=>x.id===i.id).stock-=i.qty});
  D().orders.push({id:r.id,t:Date.now(),items:r.items,total:r.total,cust:r.cust,pay:r.pay,addr:r.addr,by:r.byName});if(r.pay==="Tiền mặt")cashAdd("in","Bán hàng (tiền mặt)",r.total,"Đơn #"+r.id,1);
  r.status="approved";r.decidedAt=Date.now();apprMsg="";
  pushNote(r.by,r.role==="customer"?`✅ Đơn #${r.id} của bạn đã được duyệt. Chúng tôi sẽ giao hàng đến địa chỉ của bạn sớm nhất. Cảm ơn bạn! ☕`:`✅ Đơn #${r.id} bạn tạo đã được duyệt.`);
  store.save();render()}
function reject(id){const r=D().reqs.find(x=>x.id===id);if(!r||r.status!=="pending")return;const e=$("#rn"+id),why=e?e.value.trim():"";
  r.status="rejected";r.reason=why;r.decidedAt=Date.now();pushNote(r.by,`❌ Đơn #${r.id} chưa được duyệt${why?": "+why:""}. Vui lòng liên hệ cửa hàng.`);store.save();render()}
function vMyOrd(){const u=me(),L=D().reqs.filter(r=>r.by===u.id).slice().reverse();
  return `<h3 style="margin:4px 0 10px">📋 Đơn của tôi</h3>${L.map(r=>`<div class="card"><div class="row"><b>Đơn #${r.id}</b><span class="tag" style="color:${ST[r.status][1]};flex:0 0 auto">${ST[r.status][0]}</span></div><div class="mut">${dt(r.t)}</div>${reqBody(r)}
  ${r.status==="approved"&&r.role==="customer"?`<div style="margin-top:6px;color:var(--ok)">✅ Đã duyệt · sẽ giao hàng đến địa chỉ của bạn sớm nhất</div>`:""}${r.status==="rejected"?`<div class="low" style="margin-top:6px">Chưa được duyệt${r.reason?": "+esc(r.reason):""}</div>`:""}</div>`).join("")||`<div class="card mut">Bạn chưa có đơn nào</div>`}`}
function vNotif(){const L=myNotes().slice().reverse();
  const h=`<h3 style="margin:4px 0 10px">🔔 Thông báo</h3>${L.map(n=>`<div class="card" style="${n.read?"":"border-color:var(--pri)"}"><div>${esc(n.text)}</div><div class="mut">${dt(n.t)}</div></div>`).join("")||`<div class="card mut">Chưa có thông báo</div>`}${L.length?`<button class="g" style="width:100%" onclick="clearNotes()">Xóa tất cả thông báo</button>`:""}`;
  setTimeout(()=>{if(!me())return;L.forEach(n=>{n.read=true});store.save();hdrUser()},0);return h}
function clearNotes(){const u=me();D().notes=D().notes.filter(n=>!(n.to===u.id||(u.role==="admin"&&n.to==="admin")));store.save();render()}
function vShop(){return wheelCard()+vShopBase()}
function vShopBase(){const u=me(),c=D().customers.find(x=>x.id===u.cid)||{};if(sAddr===null)sAddr=c.addr||"";
  const ps=D().products.filter(p=>nz(p.name+" "+p.sku).includes(nz(sQ).trim())),ls=D().products.filter(p=>sc[p.id]>0),total=ls.reduce((s,p)=>s+priceFor(p,u.cid)*sc[p.id],0),n=ls.reduce((s,p)=>s+sc[p.id],0);
  return `<div class="card" style="background:linear-gradient(135deg,#0f766e,#0b4f49);color:#fff;border:0"><div style="font-size:18px;font-weight:700">Xin chào, ${esc(u.name)}! 👋</div><div style="opacity:.92;margin-top:4px">Rất vui được phục vụ bạn. Chúc bạn một ngày thật nhiều năng lượng cùng H&amp;P COFFEE ☕</div></div>
  <input id="sq" placeholder="Tìm sản phẩm..." value="${esc(sQ)}" oninput="sQ=this.value;keepSQ()">
  <div class="card">${ps.map(p=>{const q=sc[p.id]||0,out=p.stock<=0;return `<div class="item"><div><b>${esc(p.name)}</b><div class="mut">${fmt(priceFor(p,u.cid))}/kg${out?` · <span class="low">Hết hàng</span>`:""}</div>${q?`<div style="color:var(--pri);font-weight:600">Thành tiền: ${fmt(priceFor(p,u.cid)*q)}</div>`:""}</div><div class="qty"><button class="g" onclick="shopQ(${p.id},-.5)">−</button><b>${fmtQ(q)}</b><button class="g" onclick="shopQ(${p.id},.5)" ${out?"disabled":""}>+500g</button><button onclick="shopQ(${p.id},1)" ${out?"disabled":""}>+1kg</button></div></div>`}).join("")||`<div class="mut">Không có sản phẩm</div>`}</div>
  <div class="card"><b>Thông tin giao hàng</b><input placeholder="Địa chỉ nhận hàng" value="${esc(sAddr)}" oninput="sAddr=this.value" style="margin-top:8px"><input placeholder="Ghi chú cho cửa hàng (không bắt buộc)" value="${esc(sNote)}" oninput="sNote=this.value">
  ${vSel()}<select onchange="sPay=this.value">${["Tiền mặt","Chuyển khoản"].map(x=>`<option ${x===sPay?"selected":""}>${x}</option>`).join("")}</select>
  <div class="row"><div><span class="mut">Tổng ${fmtQ(n)}</span><div style="font-size:18px"><b>${fmt(total)}</b></div></div><button onclick="sendShop()" ${n?"":"disabled"}>Gửi đơn đặt hàng</button></div>${msg?`<div class="low" style="margin-top:8px">${esc(msg)}</div>`:""}</div>`}
function keepSQ(){const v=$("#sq").value;render();const e=$("#sq");e.focus();e.setSelectionRange(v.length,v.length)}
function shopQ(id,d){const p=D().products.find(x=>x.id===id);let q=(sc[id]||0)+d;if(q<0)q=0;if(q>p.stock)q=p.stock;sc[id]=q;render()}
function sendShop(){const u=me(),c=D().customers.find(x=>x.id===u.cid)||{},ls=D().products.filter(p=>sc[p.id]>0);if(!ls.length)return;
  if(!(sAddr||"").trim()){msg="Hãy nhập địa chỉ nhận hàng";return render()}
  const items=ls.map(p=>({id:p.id,name:p.name,price:priceFor(p,u.cid),cost:p.cost,qty:sc[p.id]}));
  sendReq({items,total:items.reduce((s,i)=>s+i.price*i.qty,0),cust:u.cid,pay:sPay,addr:sAddr.trim(),phone:c.phone||"",note:sNote.trim()});
  if(c.id&&!c.addr)c.addr=sAddr.trim();sc={};sNote="";msg="";tab="myord";store.save();render()}

// ===== Lưu trữ bền vững (bản sao IndexedDB + snapshot hằng ngày) =====
let _db=null,_mt=null,_snapAsked=false,persistOk=null,snapList=[],snapArm="",restoredMsg=false;
function idb(){return new Promise((res,rej)=>{if(_db)return res(_db);if(!window.indexedDB)return rej(0);const r=indexedDB.open("qlbh_db",1);r.onupgradeneeded=()=>r.result.createObjectStore("kv");r.onsuccess=()=>{_db=r.result;res(_db)};r.onerror=()=>rej(r.error)})}
function idbSet(k,v){return idb().then(d=>new Promise((res,rej)=>{const t=d.transaction("kv","readwrite");t.objectStore("kv").put(v,k);t.oncomplete=res;t.onerror=()=>rej(t.error)}))}
function idbGet(k){return idb().then(d=>new Promise((res,rej)=>{const q=d.transaction("kv").objectStore("kv").get(k);q.onsuccess=()=>res(q.result);q.onerror=()=>rej(q.error)}))}
function idbKeys(){return idb().then(d=>new Promise((res,rej)=>{const q=d.transaction("kv").objectStore("kv").getAllKeys();q.onsuccess=()=>res(q.result);q.onerror=()=>rej(q.error)}))}
function idbDel(k){return idb().then(d=>new Promise(res=>{const t=d.transaction("kv","readwrite");t.objectStore("kv").delete(k);t.oncomplete=res}))}
function mirror(){clearTimeout(_mt);_mt=setTimeout(()=>{try{const s=JSON.stringify(store.data),day="snap:"+localISO(new Date());
  idbSet("main",s).then(()=>idbSet(day,s)).then(()=>idbKeys()).then(ks=>{const sn=ks.filter(k=>String(k).startsWith("snap:")).sort();sn.slice(0,-7).forEach(k=>idbDel(k));loadSnaps(true)}).catch(()=>{})}catch(e){}},800)}
function loadSnaps(q){idbKeys().then(ks=>{snapList=ks.filter(k=>String(k).startsWith("snap:")).sort().reverse();if(!q&&tab==="set")render()}).catch(()=>{})}
function initStorage(){
  try{if(navigator.storage&&navigator.storage.persist)navigator.storage.persist().then(o=>{persistOk=o}).catch(()=>{})}catch(e){}
  let has=null;try{has=localStorage.getItem(KEY)}catch(e){}
  if(!has){idbGet("main").then(s=>{if(s){try{localStorage.setItem(KEY,s)}catch(e){}store.load();restoredMsg=true;render()}}).catch(()=>{})}
  else mirror();
}
function storeWarn(){if(!me())return "";let m="";
  if(store.fail)m="⚠️ Không lưu được dữ liệu (bộ nhớ đầy hoặc bị chặn). Hãy tải file sao lưu ngay!";
  else if(restoredMsg)m="✓ Dữ liệu đã được khôi phục tự động từ bản sao lưu trong máy.";
  else if((store.size||0)>3.5e6)m="⚠️ Dữ liệu sắp đầy bộ nhớ trình duyệt (khoảng 5 MB). Hãy sao lưu và báo mình để nâng cấp kho lưu trữ.";
  return moneyBanner()+(m?`<div class="card" style="border-color:var(--bad)"><b class="low">${m}</b></div>`:"")}
function bm(t){const e=$("#bkmsg");if(e)e.textContent=t}
function snapRestore(k){if(snapArm!==k){snapArm=k;render();return}snapArm="";
  idbGet(k).then(s=>{if(!s)return;try{store.data=Object.assign(store.data,JSON.parse(s));store.save();render();bm("✓ Đã khôi phục bản "+k.slice(5))}catch(e){bm("Bản sao bị lỗi")}})}
function backupCard(){
  if(!_snapAsked){_snapAsked=true;loadSnaps(true);setTimeout(()=>{if(tab==="set")render()},400)}
  const kb=Math.round((store.size||JSON.stringify(D()).length)/1024);
  return `<div class="card"><b>💾 Sao lưu &amp; khôi phục</b>
  <div class="mut" style="margin:4px 0 8px">Dữ liệu: ${kb} KB · Lưu bền: ${persistOk===true?"✓ đã bật":persistOk===false?"✗ trình duyệt chưa cấp":"đang kiểm tra"}<br>${D().lastBackup?"Sao lưu thủ công gần nhất: "+dt(D().lastBackup):"Chưa sao lưu thủ công"}</div>
  <div class="row" style="margin-bottom:8px"><button onclick="dlBackup()">⬇️ Tải file</button><button class="g" onclick="copyBk()">📋 Sao chép mã</button></div>
  <div class="mut" id="bkmsg" style="min-height:18px;margin-bottom:6px"></div>
  <b>Khôi phục</b><input type="file" accept=".json,application/json" onchange="impFile(this)" style="margin-top:6px"><textarea id="bk" placeholder="Hoặc dán mã sao lưu vào đây"></textarea><button class="g" style="width:100%" onclick="imp()">Khôi phục từ mã đã dán</button>
  <div style="margin-top:12px"><b>Bản sao tự động trong máy (7 ngày gần nhất)</b>${snapList.map(k=>`<div class="item"><span>${k.slice(5)}</span><button class="${snapArm===k?"d":"g"}" style="padding:6px 10px;font-size:13px" onclick="snapRestore('${k}')">${snapArm===k?"Chắc chắn?":"Khôi phục"}</button></div>`).join("")||`<div class="mut">Chưa có bản sao</div>`}</div></div>`}

// ===== Giá theo loại khách + giảm giá =====
let disc={v:0,pct:false};
function priceFor(p,cust){const c=D().customers.find(x=>x.id==cust),t=c&&c.type;return (t&&p.tiers&&p.tiers[t])||p.price}
function repriceCart(){cart.forEach(i=>{const p=D().products.find(x=>x.id===i.id);if(p)i.price=priceFor(p,custId)})}
function discAmt(sub){const a=disc.pct?sub*(disc.v||0)/100:(disc.v||0);return Math.round(Math.max(0,Math.min(a,sub)))}
function netOf(sub){return sub-discAmt(sub)}
function tierForm(p){return `<div class="mut" style="margin:2px 0 4px">Giá riêng theo loại khách (bỏ trống = dùng giá bán chung)</div><div class="grid">${TYPES.map((t,i)=>`<input id="t${i}" type="number" step="any" placeholder="${t} (₫/kg)" value="${(p.tiers&&p.tiers[t])||""}">`).join("")}</div>`}
function tierVals(){const o={};TYPES.forEach((t,i)=>{const e=$("#t"+i),v=e?+e.value:0;if(v>0)o[t]=v});return o}
function discUI(sub){if(!cart.length||!(isAdmin()||can("editPrice")))return "";
  return `<div class="row" style="margin-bottom:8px"><input type="number" placeholder="Giảm giá" value="${disc.v||""}" onchange="disc.v=+this.value||0;render()" style="margin:0"><select onchange="disc.pct=this.value==='1';render()" style="margin:0;flex:0 0 70px"><option value="0" ${disc.pct?"":"selected"}>₫</option><option value="1" ${disc.pct?"selected":""}>%</option></select></div>${discAmt(sub)?`<div class="mut" style="margin-bottom:6px">Tạm tính ${fmt(sub)} · Giảm −${fmt(discAmt(sub))}</div>`:""}`}

// ===== Trả hàng / sửa / hủy đơn =====
let retAsk=null,ordEdit=null;
function ovl(h){return `<div style="position:fixed;inset:0;background:rgba(0,0,0,.55);z-index:50;display:flex;align-items:center;justify-content:center;padding:16px"><div class="card" style="max-width:380px;width:100%;margin:0;max-height:90vh;overflow:auto">${h}</div></div>`}
function retOpen(id){if(!can("orderEdit"))return;retAsk={id,q:{}};render()}
function retQ(i,d){const o=D().orders.find(x=>x.id===retAsk.id),it=o.items.find(x=>x.id===i);retAsk.q[i]=Math.max(0,Math.min((retAsk.q[i]||0)+d,it.qty));render()}
function retModal(){if(!retAsk)return "";const o=D().orders.find(x=>x.id===retAsk.id);if(!o){retAsk=null;return ""}
  const sub=o.items.reduce((s,i)=>s+i.price*i.qty,0),val=o.items.reduce((s,i)=>s+i.price*(retAsk.q[i.id]||0),0),refund=sub?Math.round(val*o.total/sub):0;
  return ovl(`<b>↩️ Trả hàng · Đơn #${o.id}</b>${o.items.map(i=>`<div class="item"><div>${esc(i.name)}<div class="mut">${fmt(i.price)}/kg · đã mua ${fmtQ(i.qty)}</div></div><div class="qty"><button class="g" onclick="retQ(${i.id},-.5)">−</button><b>${fmtQ(retAsk.q[i.id]||0)}</b><button class="g" onclick="retQ(${i.id},.5)">+</button></div></div>`).join("")}
  <div style="margin:10px 0"><b>Hoàn lại cho khách: ${fmt(refund)}</b><div class="mut">${o.pay==="Ghi nợ"?"Đơn ghi nợ: công nợ của khách sẽ giảm tương ứng. ":""}Hàng trả được cộng lại vào kho.</div></div>
  <div class="row"><button class="g" onclick="retAsk=null;render()">Hủy</button><button onclick="retDo()" ${val?"":"disabled"}>Xác nhận trả hàng</button></div>`)}
function retDo(){const o=D().orders.find(x=>x.id===retAsk.id);if(!o)return;
  const sub=o.items.reduce((s,i)=>s+i.price*i.qty,0);let val=0;const log=[];
  o.items.forEach(i=>{const q=Math.min(retAsk.q[i.id]||0,i.qty);if(q>0){val+=i.price*q;i.qty-=q;log.push({id:i.id,name:i.name,qty:q,price:i.price});const p=D().products.find(x=>x.id===i.id);if(p)p.stock+=q}});
  if(!val){retAsk=null;return render()}
  const refund=sub?Math.round(val*o.total/sub):0;
  o.items=o.items.filter(i=>i.qty>0);o.total-=refund;o.sub=sub-val;o.disc=Math.max(0,o.sub-o.total);
  (o.ret=o.ret||[]).push({t:Date.now(),items:log,refund,by:me().name});if(o.pay==="Tiền mặt")cashAdd("out","Hoàn tiền trả hàng",refund,"Đơn #"+o.id,1);
  if(!o.items.length){D().voids.push(Object.assign({},o,{voidAt:Date.now(),why:"Trả hết hàng",by:me().name}));D().orders=D().orders.filter(x=>x.id!==o.id)}
  retAsk=null;store.save();render()}
function ordOpen(id){if(!can("orderEdit"))return;const o=D().orders.find(x=>x.id===id);ordEdit={id,cust:String(o.cust||""),pay:o.pay};render()}
function ordModal(){if(!ordEdit)return "";const e=ordEdit;
  return ovl(`<b>✏️ Sửa đơn #${e.id}</b><div class="mut" style="margin:6px 0 10px">Đổi khách hàng hoặc hình thức thanh toán. Muốn đổi sản phẩm, hãy dùng Trả hàng hoặc Hủy đơn rồi tạo đơn mới.</div>
  <select id="oc"><option value="">Khách lẻ</option>${D().customers.map(c=>`<option value="${c.id}" ${c.id==e.cust?"selected":""}>${esc(c.name)}${c.addr?" · "+esc(c.addr):""}</option>`).join("")}</select>
  <select id="op2">${["Tiền mặt","Chuyển khoản","Ghi nợ"].map(x=>`<option ${x===e.pay?"selected":""}>${x}</option>`).join("")}</select>
  <div class="low" id="oerr" style="min-height:18px"></div><div class="row"><button class="g" onclick="ordEdit=null;render()">Hủy</button><button onclick="ordSave()">Lưu</button></div>`)}
function ordSave(){const o=D().orders.find(x=>x.id===ordEdit.id),c=$("#oc").value,p=$("#op2").value;
  if(p==="Ghi nợ"&&!c){$("#oerr").textContent="Đơn ghi nợ cần chọn khách hàng";return}
  o.cust=c;o.pay=p;ordEdit=null;store.save();render()}
function voidCard(){const L=D().voids.slice(-6).reverse();return L.length?`<div class="card" data-perm="orders"><b>🗑 Đơn đã hủy / trả hết</b>${L.map(o=>{const c=D().customers.find(x=>x.id==o.cust);return `<div class="item"><div>#${o.id} · ${esc(c?c.name:"Khách lẻ")}<div class="mut">${o.why||"Hủy đơn"} · ${dt(o.voidAt)}</div></div><b>${fmt(o.total)}</b></div>`}).join("")}</div>`:""}
initStorage();

// ===== Thu chi / Sổ quỹ / Chốt ca =====
let cashDate=localISO(new Date()),cashForm=null;
const CAT_OUT=["Nhập hàng","Thuê mặt bằng","Lương","Giao hàng","Điện nước","Khác"];
function cashAdd(type,cat,amt,note,auto){D().cash.push({id:store.id(),t:Date.now(),type,cat,amt:Math.round(amt),note:note||"",by:(me()||{}).name||"",auto:!!auto})}
function dayRange(iso){const [y,m,d]=iso.split("-").map(Number);return [new Date(y,m-1,d).getTime(),new Date(y,m-1,d+1).getTime()]}
function lastShift(){return D().shifts.length?D().shifts[D().shifts.length-1]:null}
function drawer(){const ls=lastShift(),since=ls?ls.t:0,open=ls?ls.counted:0;const net=D().cash.filter(e=>e.t>since).reduce((s,e)=>s+(e.type==="in"?e.amt:-e.amt),0);return{open,net,expected:open+net}}
function vCash(){
  const [a,b]=dayRange(cashDate),E=D().cash.filter(e=>e.t>=a&&e.t<b).sort((x,y)=>y.t-x.t);
  const inn=E.filter(e=>e.type==="in").reduce((s,e)=>s+e.amt,0),out=E.filter(e=>e.type==="out").reduce((s,e)=>s+e.amt,0),dr=drawer(),sh=D().shifts.slice(-4).reverse();
  return `<h3 style="margin:4px 0 10px">💵 Thu chi &amp; Sổ quỹ</h3>
  <div class="card stat"><span class="mut">Tiền mặt dự kiến trong quỹ${lastShift()?" (tính từ lần chốt ca "+dt(lastShift().t)+")":""}</span><b>${fmt(dr.expected)}</b></div>
  <div class="card"><b>Ghi khoản thu / chi</b>
  <div class="row" style="margin:8px 0"><button class="${cashForm==="out"?"":"g"}" onclick="cashForm='out';render()">− Chi</button><button class="${cashForm==="in"?"":"g"}" onclick="cashForm='in';render()">+ Thu khác</button></div>
  ${cashForm?`<select id="ccat">${(cashForm==="out"?CAT_OUT:["Thu khác","Vốn đầu vào","Số dư đầu kỳ"]).map(c=>`<option>${c}</option>`).join("")}</select><input id="camt" type="number" placeholder="Số tiền"><input id="cnote" placeholder="Ghi chú"><div class="low" id="cerr" style="min-height:18px"></div><div class="row"><button class="g" onclick="cashForm=null;render()">Hủy</button><button onclick="saveCash()">Lưu</button></div>`:`<div class="mut">Bán hàng tiền mặt, thu nợ, hoàn tiền trả hàng và trả nhà cung cấp được ghi tự động.</div>`}</div>
  <div class="card"><b>Chốt ca / cuối ngày</b><div class="mut" style="margin:4px 0 8px">Quỹ đầu ca ${fmt(dr.open)} · Thu chi từ lần chốt ${dr.net>=0?"+":"−"}${fmt(Math.abs(dr.net))} · Dự kiến ${fmt(dr.expected)}</div>
  <input id="ccount" type="number" placeholder="Tiền mặt đếm thực tế"><input id="cshn" placeholder="Ghi chú ca (không bắt buộc)"><div class="low" id="cserr" style="min-height:18px"></div><button style="width:100%" onclick="closeShift()">Chốt ca</button>
  ${sh.map(x=>`<div class="item"><div>${dt(x.t)} · ${esc(x.by)}<div class="mut">Dự kiến ${fmt(x.expected)} · Thực tế ${fmt(x.counted)}${x.note?" · "+esc(x.note):""}</div></div><b ${x.diff===0?'style="color:var(--ok)"':'class="low"'}>${x.diff>0?"+":""}${fmt(x.diff)}</b></div>`).join("")}</div>
  <input type="date" value="${cashDate}" onchange="if(this.value){cashDate=this.value;render()}">
  <div class="card"><div class="row"><div class="stat"><span class="mut">Thu trong ngày</span><b>${fmt(inn)}</b></div><div class="stat"><span class="mut">Chi trong ngày</span><b>${fmt(out)}</b></div></div>
  ${E.map(e=>`<div class="item"><div>${esc(e.cat)}<div class="mut">${new Date(e.t).toLocaleTimeString("vi-VN")} · ${esc(e.note)||"—"}${e.auto?" · tự động":""}</div></div><div class="r"><b ${e.type==="in"?'style="color:var(--ok)"':'class="low"'}>${e.type==="in"?"+":"−"}${fmt(e.amt)}</b>${e.auto?"":`<div><button class="g" style="padding:2px 8px;font-size:12px" onclick="del('e',${e.id})">🗑</button></div>`}</div></div>`).join("")||`<div class="mut" style="margin-top:8px">Chưa có khoản nào trong ngày</div>`}</div>`}
function saveCash(){const a=+$("#camt").value||0;if(a<=0){$("#cerr").textContent="Nhập số tiền lớn hơn 0";return}
  cashAdd(cashForm,$("#ccat").value,a,$("#cnote").value.trim(),false);cashForm=null;store.save();render()}
function closeShift(){const v=$("#ccount").value;if(v===""){$("#cserr").textContent="Nhập số tiền đếm thực tế";return}
  const dr=drawer(),c=Math.round(+v);D().shifts.push({id:store.id(),t:Date.now(),by:me().name,opening:dr.open,expected:dr.expected,counted:c,diff:c-dr.expected,note:$("#cshn").value.trim()});store.save();render()}

// ===== Nhập hàng / Nhà cung cấp / Kiểm kho =====
let pv="list",purForm=null,supEdit=null,supPayFor=null,stkForm=null;
function vProd(){
  const tg=`<div style="display:flex;gap:6px;margin-bottom:8px;overflow-x:auto">${[["list","Sản phẩm"],["pur","Nhập hàng"],["sup","Nhà cung cấp"],["stk","Kiểm kho"]].map(([k,l])=>`<button class="${pv===k?"":"g"}" style="padding:8px 12px;font-size:13px;white-space:nowrap" onclick="pv='${k}';purForm=null;supEdit=null;supPayFor=null;stkForm=null;render()">${l}</button>`).join("")}</div>`;
  return (edit&&pv==="list"?"":tg)+({list:vProdList,pur:vPur,sup:vSup,stk:vStk})[pv]()}
function supDebt(id){const t=D().pur.filter(p=>p.sup==id).reduce((s,p)=>s+p.total-p.paid,0),q=D().spay.filter(p=>p.sup==id).reduce((s,p)=>s+p.amt,0);return t-q}
function purTotal(){return purForm.lines.reduce((s,l)=>s+(l.qty||0)*(l.cost||0),0)}
function purTot(){const e=$("#ptot");if(e)e.textContent="Tổng: "+fmt(purTotal())}
function purPick(i,v){const l=purForm.lines[i],p=D().products.find(x=>x.id===+v);l.pid=p?p.id:0;if(p)l.cost=p.cost;render()}
function vPur(){
  if(purForm){const f=purForm;return `<div class="card"><b>Phiếu nhập hàng</b>
  <select onchange="purForm.sup=this.value" style="margin-top:8px"><option value="">Không rõ nhà cung cấp</option>${D().sup.map(s=>`<option value="${s.id}" ${s.id==f.sup?"selected":""}>${esc(s.name)}</option>`).join("")}</select>
  ${f.lines.map((l,i)=>`<div class="card" style="margin:8px 0;padding:8px"><select onchange="purPick(${i},this.value)"><option value="">— Chọn sản phẩm —</option>${D().products.map(p=>`<option value="${p.id}" ${p.id===l.pid?"selected":""}>${esc(p.name)}${p.sku?" ("+esc(p.sku)+")":""}</option>`).join("")}</select><div class="row"><input type="number" step="any" placeholder="Số lượng (kg)" value="${l.qty||""}" oninput="purForm.lines[${i}].qty=+this.value||0;purTot()"><input type="number" step="any" placeholder="Giá nhập / kg (₫)" value="${l.cost||""}" oninput="purForm.lines[${i}].cost=+this.value||0;purTot()"><button class="g f0" onclick="purForm.lines.splice(${i},1);render()">✕</button></div></div>`).join("")}
  <button class="g" style="width:100%;margin-bottom:8px" onclick="purForm.lines.push({pid:0,qty:0,cost:0});render()">+ Thêm dòng</button>
  <div><b id="ptot">Tổng: ${fmt(purTotal())}</b></div>
  <div class="row" style="margin-top:8px"><input type="number" placeholder="Đã trả (trống = trả đủ)" value="${f.paid===null?"":f.paid}" oninput="purForm.paid=this.value===''?null:+this.value"><select onchange="purForm.pm=this.value">${["Tiền mặt","Chuyển khoản"].map(x=>`<option ${x===f.pm?"selected":""}>${x}</option>`).join("")}</select></div>
  <input placeholder="Ghi chú" value="${esc(f.note)}" oninput="purForm.note=this.value"><div class="low" id="perr" style="min-height:18px"></div>
  <div class="row"><button class="g" onclick="purForm=null;render()">Hủy</button><button onclick="savePur()">Lưu phiếu nhập</button></div></div>`}
  const L=D().pur.slice(-10).reverse();
  return `<button style="width:100%;margin-bottom:10px" onclick="purForm={sup:'',lines:[{pid:0,qty:0,cost:0}],paid:null,pm:'Tiền mặt',note:''};render()">+ Tạo phiếu nhập hàng</button><div class="card">${L.map(p=>{const s=D().sup.find(x=>x.id==p.sup);return `<div class="item" style="align-items:flex-start"><div><b>Phiếu #${p.id}</b> · ${esc(s?s.name:"Không rõ NCC")}<div class="mut">${dt(p.t)}</div>${p.items.map(i=>`<div class="mut">• ${esc(i.name)} × ${fmtQ(i.qty)} @ ${fmt(i.cost)}/kg</div>`).join("")}${p.total>p.paid?`<div class="low">Còn nợ NCC ${fmt(p.total-p.paid)}</div>`:""}</div><b>${fmt(p.total)}</b></div>`}).join("")||`<div class="mut">Chưa có phiếu nhập</div>`}</div>`}
function savePur(){const f=purForm,ls=f.lines.filter(l=>l.pid&&l.qty>0&&l.cost>=0);
  if(!ls.length){$("#perr").textContent="Hãy chọn sản phẩm và nhập số lượng";return}
  const total=ls.reduce((s,l)=>s+l.qty*l.cost,0),paid=f.paid===null?total:Math.max(0,Math.min(f.paid,total)),id=store.id();
  const items=ls.map(l=>{const p=D().products.find(x=>x.id===l.pid),st=Math.max(0,p.stock);p.cost=Math.round((st*p.cost+l.qty*l.cost)/(st+l.qty));p.stock+=l.qty;return{id:p.id,name:p.name,qty:l.qty,cost:l.cost}});
  D().pur.push({id,t:Date.now(),sup:f.sup,items,total,paid,pm:f.pm,note:f.note,by:me().name});
  if(paid>0&&f.pm==="Tiền mặt")cashAdd("out","Nhập hàng",paid,"Phiếu nhập #"+id,1);
  purForm=null;store.save();render()}
function vSup(){
  if(supEdit){const s=supEdit;return `<div class="card"><b>${s.id?"Sửa":"Thêm"} nhà cung cấp</b><input id="supn" placeholder="Tên nhà cung cấp" value="${esc(s.name)}" style="margin-top:8px"><input id="supp" type="tel" placeholder="Số điện thoại" value="${esc(s.phone)}"><input id="supa" placeholder="Địa chỉ" value="${esc(s.addr)}"><div class="row"><button class="g" onclick="supEdit=null;render()">Hủy</button><button onclick="saveSup()">Lưu</button></div></div>`}
  return `<button style="width:100%;margin-bottom:10px" onclick="supEdit={name:'',phone:'',addr:''};render()">+ Thêm nhà cung cấp</button><div class="card">${D().sup.map(s=>{const d=supDebt(s.id);return `<div class="item" style="align-items:flex-start;flex-wrap:wrap"><div onclick="supPayFor=supPayFor===${s.id}?null:${s.id};render()" style="flex:1"><b>${esc(s.name)}</b><div class="mut">${esc(s.phone)} ${esc(s.addr)}</div>${d>0?`<div class="low">Nợ nhà cung cấp ${fmt(d)}</div>`:""}</div><div style="display:flex;gap:6px"><button class="g" style="padding:6px 10px;font-size:13px" onclick="supEdit=D().sup.find(x=>x.id===${s.id});render()">Sửa</button><button class="g" style="padding:6px 10px;font-size:13px" onclick="del('s',${s.id})">🗑</button></div>${supPayFor===s.id?supPay(s,d):""}</div>`}).join("")||`<div class="mut">Chưa có nhà cung cấp</div>`}</div>`}
function supPay(s,d){const ev=[...D().pur.filter(p=>p.sup==s.id&&p.total>p.paid).map(p=>({t:p.t,l:"Phiếu nhập #"+p.id,a:p.total-p.paid})),...D().spay.filter(p=>p.sup==s.id).map(p=>({t:p.t,l:"Đã trả",a:-p.amt}))].sort((a,b)=>b.t-a.t).slice(0,8);
  return `<div style="width:100%;margin-top:8px">${ev.map(e=>`<div class="item"><div>${e.l}<div class="mut">${new Date(e.t).toLocaleDateString("vi-VN")}</div></div><b ${e.a<0?'style="color:var(--ok)"':'class="low"'}>${e.a<0?"−":"+"}${fmt(Math.abs(e.a))}</b></div>`).join("")}<input id="spa" type="number" placeholder="Số tiền trả" style="margin-top:8px"><select id="spm"><option>Tiền mặt</option><option>Chuyển khoản</option></select><div class="row"><button class="g" onclick="$('#spa').value=${Math.max(0,d)}">Trả hết</button><button onclick="paySup(${s.id})">Ghi nhận trả nợ</button></div></div>`}
function paySup(id){const a=Math.min(+$("#spa").value||0,Math.max(0,supDebt(id)));if(a<=0)return;const pm=$("#spm").value;D().spay.push({id:store.id(),sup:id,amt:a,t:Date.now(),pm});if(pm==="Tiền mặt")cashAdd("out","Trả nợ nhà cung cấp",a,"",1);store.save();render()}
function saveSup(){const o={name:$("#supn").value.trim(),phone:$("#supp").value.trim(),addr:$("#supa").value.trim()};if(!o.name)return;if(supEdit.id)Object.assign(supEdit,o);else D().sup.push({id:store.id(),...o});supEdit=null;store.save();render()}
function vStk(){
  if(stkForm){return `<div class="card"><b>Kiểm kho</b><div class="mut" style="margin:4px 0 8px">Nhập số đếm thực tế cho sản phẩm cần điều chỉnh. Để trống = không đổi.</div>${D().products.map(p=>`<div class="item"><div><b>${esc(p.name)}</b><div class="mut">Hệ thống: ${fmtQ(p.stock)}</div></div><input type="number" step="any" placeholder="Thực tế (kg)" style="width:110px;margin:0" value="${stkForm.real[p.id]??""}" oninput="stkForm.real[${p.id}]=this.value===''?null:+this.value"></div>`).join("")}<input placeholder="Ghi chú (lý do chênh lệch)" value="${esc(stkForm.note)}" oninput="stkForm.note=this.value" style="margin-top:8px"><div class="row"><button class="g" onclick="stkForm=null;render()">Hủy</button><button onclick="saveStk()">Cập nhật tồn kho</button></div></div>`}
  const L=D().stk.slice(-6).reverse();
  return `<button style="width:100%;margin-bottom:10px" onclick="stkForm={real:{},note:''};render()">+ Bắt đầu kiểm kho</button><div class="card">${L.map(k=>`<div class="item" style="align-items:flex-start"><div><b>Kiểm kho #${k.id}</b><div class="mut">${dt(k.t)} · ${esc(k.by)}</div>${k.items.map(i=>`<div class="mut">• ${esc(i.name)}: ${fmtQ(i.sys)} → ${fmtQ(i.real)} (${i.real-i.sys>0?"+":""}${fmtQ(i.real-i.sys)})</div>`).join("")}${k.note?`<div class="mut">📝 ${esc(k.note)}</div>`:""}</div><b class="${k.value<0?"low":""}">${k.value>0?"+":""}${fmt(k.value)}</b></div>`).join("")||`<div class="mut">Chưa có lần kiểm kho</div>`}</div>`}
function saveStk(){const ch=[];D().products.forEach(p=>{const r=stkForm.real[p.id];if(r!=null&&r!==p.stock)ch.push({id:p.id,name:p.name,sys:p.stock,real:r,cost:p.cost})});
  if(!ch.length){stkForm=null;return render()}
  ch.forEach(i=>{D().products.find(x=>x.id===i.id).stock=i.real});
  D().stk.push({id:store.id(),t:Date.now(),by:me().name,items:ch,note:stkForm.note,value:ch.reduce((s,i)=>s+(i.real-i.sys)*i.cost,0)});
  stkForm=null;store.save();render()}

// ===== QR (mã hóa QR tự viết, mức sửa lỗi M) + VietQR =====
function qrMatrix(text){
  const data=Array.from(new TextEncoder().encode(text));
  const ECC=[-1,10,16,26,18,24,16,18,22,22,26,30,22,22,24,24,28,28,26,26,26,26,28,28,28,28,28,28,28,28,28,28,28,28,28,28,28,28,28,28,28];
  const NB=[-1,1,1,1,2,2,4,4,4,5,5,5,8,9,9,10,10,11,13,14,16,17,17,18,20,21,23,25,26,28,29,31,33,35,37,38,40,43,45,47,49];
  const raw=v=>{let r=(16*v+128)*v+64;if(v>=2){const n=Math.floor(v/7)+2;r-=(25*n-10)*n-55;if(v>=7)r-=36}return r};
  const cap=v=>Math.floor(raw(v)/8)-ECC[v]*NB[v];
  let ver=1;for(;;ver++){if(ver>40)throw new Error("Nội dung QR quá dài");if(4+(ver<10?8:16)+8*data.length<=cap(ver)*8)break}
  const bits=[],put=(v,l)=>{for(let i=l-1;i>=0;i--)bits.push((v>>>i)&1)};
  put(4,4);put(data.length,ver<10?8:16);data.forEach(b=>put(b,8));
  const capBits=cap(ver)*8;put(0,Math.min(4,capBits-bits.length));put(0,(8-bits.length%8)%8);
  for(let pad=0xEC;bits.length<capBits;pad^=0xEC^0x11)put(pad,8);
  const cw=[];for(let i=0;i<bits.length;i+=8){let b=0;for(let j=0;j<8;j++)b=b<<1|bits[i+j];cw.push(b)}
  const gm=(x,y)=>{let z=0;for(let i=7;i>=0;i--){z=(z<<1)^((z>>>7)*0x11D);z^=((y>>>i)&1)*x}return z};
  const eb=ECC[ver],nb=NB[ver],rawCw=Math.floor(raw(ver)/8),nShort=nb-rawCw%nb,shortLen=Math.floor(rawCw/nb);
  const div=new Array(eb).fill(0);div[eb-1]=1;{let root=1;for(let i=0;i<eb;i++){for(let j=0;j<eb;j++){div[j]=gm(div[j],root);if(j+1<eb)div[j]^=div[j+1]}root=gm(root,2)}}
  const blocks=[];for(let i=0,k=0;i<nb;i++){const len=shortLen-eb+(i<nShort?0:1),dat=cw.slice(k,k+len);k+=len;
    const r=new Array(eb).fill(0);dat.forEach(b=>{const f=b^r.shift();r.push(0);div.forEach((c,x)=>{r[x]^=gm(c,f)})});
    if(i<nShort)dat.push(0);blocks.push(dat.concat(r))}
  const res=[];for(let i=0;i<blocks[0].length;i++)blocks.forEach((b,j)=>{if(i!==shortLen-eb||j>=nShort)res.push(b[i])});
  const size=ver*4+17,m=Array.from({length:size},()=>new Array(size).fill(false)),fn=Array.from({length:size},()=>new Array(size).fill(false));
  const set=(x,y,d)=>{m[y][x]=d;fn[y][x]=true};
  for(let i=0;i<size;i++){set(6,i,i%2===0);set(i,6,i%2===0)}
  const finder=(cx,cy)=>{for(let dy=-4;dy<=4;dy++)for(let dx=-4;dx<=4;dx++){const d=Math.max(Math.abs(dx),Math.abs(dy)),x=cx+dx,y=cy+dy;if(x>=0&&x<size&&y>=0&&y<size)set(x,y,d!==2&&d!==4)}};
  finder(3,3);finder(size-4,3);finder(3,size-4);
  const ap=[];if(ver>1){const n=Math.floor(ver/7)+2,step=ver===32?26:Math.ceil((ver*4+4)/(n*2-2))*2;ap.push(6);for(let pos=size-7;ap.length<n;pos-=step)ap.splice(1,0,pos)}
  ap.forEach((ax,i)=>ap.forEach((ay,j)=>{if(!((i===0&&j===0)||(i===0&&j===ap.length-1)||(i===ap.length-1&&j===0))){for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++)set(ax+dx,ay+dy,Math.max(Math.abs(dx),Math.abs(dy))!==1)}}));
  const drawFmt=mask=>{const d=mask;let rem=d;for(let i=0;i<10;i++)rem=(rem<<1)^((rem>>>9)*0x537);const bits=((d<<10)|rem)^0x5412,bt=i=>((bits>>>i)&1)!==0;
    for(let i=0;i<=5;i++)set(8,i,bt(i));set(8,7,bt(6));set(8,8,bt(7));set(7,8,bt(8));for(let i=9;i<15;i++)set(14-i,8,bt(i));
    for(let i=0;i<8;i++)set(size-1-i,8,bt(i));for(let i=8;i<15;i++)set(8,size-15+i,bt(i));set(8,size-8,true)};
  drawFmt(0);
  if(ver>=7){let rem=ver;for(let i=0;i<12;i++)rem=(rem<<1)^((rem>>>11)*0x1F25);const bits=(ver<<12)|rem;for(let i=0;i<18;i++){const b=((bits>>>i)&1)!==0,a=size-11+i%3,c=Math.floor(i/3);set(a,c,b);set(c,a,b)}}
  {let i=0;for(let right=size-1;right>=1;right-=2){if(right===6)right=5;for(let vert=0;vert<size;vert++)for(let j=0;j<2;j++){const x=right-j,up=((right+1)&2)===0,y=up?size-1-vert:vert;if(!fn[y][x]&&i<res.length*8){m[y][x]=((res[i>>>3]>>>(7-(i&7)))&1)!==0;i++}}}}
  const MK=[(x,y)=>(x+y)%2===0,(x,y)=>y%2===0,(x,y)=>x%3===0,(x,y)=>(x+y)%3===0,(x,y)=>(Math.floor(x/3)+Math.floor(y/2))%2===0,(x,y)=>x*y%2+x*y%3===0,(x,y)=>(x*y%2+x*y%3)%2===0,(x,y)=>((x+y)%2+x*y%3)%2===0];
  const apply=k=>{for(let y=0;y<size;y++)for(let x=0;x<size;x++)if(!fn[y][x]&&MK[k](x,y))m[y][x]=!m[y][x]};
  const pen=()=>{let p=0;const line=a=>{let run=1;for(let i=1;i<=a.length;i++){if(i<a.length&&a[i]===a[i-1])run++;else{if(run>=5)p+=3+run-5;run=1}}const s=a.map(v=>v?"1":"0").join("");for(const pt of["10111010000","00001011101"]){let k=-1;while((k=s.indexOf(pt,k+1))>=0)p+=40}};
    for(let y=0;y<size;y++)line(m[y]);for(let x=0;x<size;x++)line(m.map(r=>r[x]));
    for(let y=0;y<size-1;y++)for(let x=0;x<size-1;x++)if(m[y][x]===m[y][x+1]&&m[y][x]===m[y+1][x]&&m[y][x]===m[y+1][x+1])p+=3;
    let dark=0;m.forEach(r=>r.forEach(v=>{if(v)dark++}));p+=(Math.ceil(Math.abs(dark*20-size*size*10)/(size*size))-1)*10;return p};
  let best=0,bp=1e9;for(let k=0;k<8;k++){apply(k);drawFmt(k);const p=pen();apply(k);if(p<bp){bp=p;best=k}}
  apply(best);drawFmt(best);return m}
function qrSvg(text,px){const m=qrMatrix(text),n=m.length,q=4;let d="";m.forEach((row,y)=>row.forEach((v,x)=>{if(v)d+="M"+(x+q)+","+(y+q)+"h1v1h-1z"}));
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n+2*q} ${n+2*q}" width="${px}" height="${px}" shape-rendering="crispEdges" style="background:#fff;max-width:100%"><path d="${d}" fill="#000"/></svg>`}
function tlv(id,v){return id+String(v.length).padStart(2,"0")+v}
function crc16(s){let c=0xFFFF;for(let i=0;i<s.length;i++){c^=s.charCodeAt(i)<<8;for(let j=0;j<8;j++)c=(c&0x8000)?((c<<1)^0x1021):(c<<1);c&=0xFFFF}return c.toString(16).toUpperCase().padStart(4,"0")}
function vietQR(bin,acc,amount,info){
  let p=tlv("00","01")+tlv("01",amount>0?"12":"11")+tlv("38",tlv("00","A000000727")+tlv("01",tlv("00",bin)+tlv("01",acc))+tlv("02","QRIBFTTA"))+tlv("53","704");
  if(amount>0)p+=tlv("54",String(Math.round(amount)));
  p+=tlv("58","VN");
  const inf=nz(info||"").replace(/[^a-z0-9 ]/g,"").toUpperCase().slice(0,25);
  if(inf)p+=tlv("62",tlv("08",inf));
  p+="6304";return p+crc16(p)}

// ===== Tài khoản ngân hàng, phiếu bán hàng, doanh thu năm =====
let rcpt=null,bookTxt="",yrSel=new Date().getFullYear();
const BANKS=[["Vietcombank","970436"],["VietinBank","970415"],["BIDV","970418"],["Agribank","970405"],["MB Bank","970422"],["Techcombank","970407"],["ACB","970416"],["VPBank","970432"],["TPBank","970423"],["Sacombank","970403"],["HDBank","970437"],["VIB","970441"],["SeABank","970440"],["NCB","970419"],["ABBANK","970425"],["PVcomBank","970412"],["BaoViet Bank","970438"],["Bac A Bank","970409"]];
function toast(m,ok){let e=document.getElementById("toast");if(!e){e=document.createElement("div");e.id="toast";document.body.appendChild(e)}
  e.style.cssText="position:fixed;left:12px;right:12px;bottom:calc(76px + env(safe-area-inset-bottom,0px));z-index:200;padding:12px 14px;border-radius:10px;font-weight:600;color:#fff;background:"+(ok?"#15803d":"#b91c1c")+";box-shadow:0 4px 16px rgba(0,0,0,.3)";
  e.textContent=m;clearTimeout(e._t);e._t=setTimeout(()=>{e.remove()},4500)}
function rcfg(){try{return JSON.parse(localStorage.getItem("hp_rcfg")||"{}")}catch(e){return {}}}
function rcfgSave(){try{localStorage.setItem("hp_rcfg",JSON.stringify({addr:$("#rc1").value.trim(),phone:$("#rc2").value.trim(),foot:$("#rc3").value.trim()}))}catch(e){}}
function bankOk(){const b=D().bank||{};return !!(b.bin&&b.acc)}
function bankCard(){const b=D().bank||{},known=BANKS.some(x=>x[1]===b.bin);
  return `<div class="card"><b>🏦 Tài khoản nhận chuyển khoản (QR)</b>
  <select id="bk1" style="margin-top:8px" onchange="$('#bk4').style.display=this.value==='other'?'block':'none'"><option value="">— Chọn ngân hàng —</option>${BANKS.map(([n,c])=>`<option value="${c}" ${b.bin===c?"selected":""}>${n} (${c})</option>`).join("")}<option value="other" ${b.bin&&!known?"selected":""}>Ngân hàng khác (nhập mã BIN)</option></select>
  <input id="bk4" placeholder="Mã BIN 6 số" inputmode="numeric" value="${b.bin&&!known?esc(b.bin):""}" style="display:${b.bin&&!known?"block":"none"}">
  <input id="bk2" placeholder="Số tài khoản" inputmode="numeric" value="${esc(b.acc||"")}"><input id="bk3" placeholder="Tên chủ tài khoản" value="${esc(b.name||"")}">
  <div class="mut" id="bkerr" style="min-height:18px"></div><button style="width:100%" onclick="saveBank()">Lưu tài khoản</button>
  <div class="mut" style="margin-top:6px">Sau khi lưu, hãy tạo thử một đơn chuyển khoản số tiền nhỏ rồi quét bằng app ngân hàng để chắc chắn đúng tài khoản.</div></div>`}
function bankVals(){let bin=$("#bk1").value;if(bin==="other")bin=$("#bk4").value.trim();return {bin,acc:$("#bk2").value.replace(/\s/g,""),name:$("#bk3").value.trim()}}
function saveBank(){const v=bankVals();if(!/^\d{6}$/.test(v.bin)||!/^\d{6,19}$/.test(v.acc)){$("#bkerr").textContent="Chọn ngân hàng (mã BIN 6 số) và nhập số tài khoản chỉ gồm số";return}
  D().bank=v;store.save();render();toast("Đã lưu tài khoản nhận tiền",true)}
function rcptCard(){const c=rcfg();
  return `<div class="card"><b>🧾 Thông tin in trên phiếu bán hàng</b><div class="mut" style="margin:4px 0 8px">Lưu riêng trên thiết bị này.</div><input id="rc1" placeholder="Địa chỉ cửa hàng" value="${esc(c.addr||"")}" onchange="rcfgSave()"><input id="rc2" placeholder="Số điện thoại" value="${esc(c.phone||"")}" onchange="rcfgSave()"><input id="rc3" placeholder="Lời cảm ơn cuối phiếu" value="${esc(c.foot||"")}" onchange="rcfgSave()"></div>`}
function rcptOpen(id){rcpt=id;render()}
function rcptInfo(o){const c=D().customers.find(x=>x.id==o.cust),b=D().bank||{},sub=o.items.reduce((s,i)=>s+i.price*i.qty,0);
  return {c,b,sub,cf:rcfg(),qr:(o.pay==="Chuyển khoản"&&bankOk()&&o.total>0)?vietQR(b.bin,b.acc,o.total,"DON "+o.id):""}}
function rcptLines(o,r){const L=[],cf=r.cf;
  L.push({t:D().shop,c:1,b:1});if(cf.addr)L.push({t:cf.addr,c:1});if(cf.phone)L.push({t:"ĐT: "+cf.phone,c:1});
  L.push({t:"PHIẾU BÁN HÀNG #"+o.id,c:1,b:1});L.push({t:dt(o.t),c:1});L.push({t:"-".repeat(32),c:1});
  if(r.c){L.push({t:"Khách: "+r.c.name});if(r.c.phone)L.push({t:"ĐT: "+r.c.phone});if(r.c.addr)L.push({t:"ĐC: "+r.c.addr})}else L.push({t:"Khách lẻ"});
  L.push({t:"-".repeat(32),c:1});
  o.items.forEach(i=>{L.push({t:i.name});L.push({t:fmtQ(i.qty)+" x "+fmt(i.price)+"/kg",r:fmt(i.qty*i.price)})});
  L.push({t:"-".repeat(32),c:1});L.push({t:"Tạm tính",r:fmt(r.sub)});if(o.disc)L.push({t:"Giảm giá",r:"-"+fmt(o.disc)});
  L.push({t:"TỔNG CỘNG",r:fmt(o.total),b:1});L.push({t:"Thanh toán: "+o.pay});
  if(r.qr){L.push({t:"Chuyển khoản: "+(r.b.name||"")});L.push({t:"STK "+r.b.acc+" | Nội dung: DON "+o.id})}
  L.push({t:cf.foot||"Cảm ơn quý khách!",c:1});return L}
function rcptModal(){if(!rcpt)return "";const o=D().orders.find(x=>x.id===rcpt);if(!o){rcpt=null;return ""}
  const r=rcptInfo(o),cf=r.cf,row=(a,b,s)=>`<div style="display:flex;justify-content:space-between;${s||""}"><span>${a}</span><span>${b}</span></div>`;
  const body=`<div id="rcpt" style="font-family:ui-monospace,Menlo,Consolas,monospace;font-size:13px;color:#000;background:#fff;padding:12px;border-radius:8px;max-width:340px;margin:0 auto">
  <div style="text-align:center"><img src="${LOGO}" alt="" style="width:70px;height:70px;object-fit:contain"><div style="font-weight:700;font-size:16px">${esc(D().shop)}</div>${cf.addr?`<div>${esc(cf.addr)}</div>`:""}${cf.phone?`<div>ĐT: ${esc(cf.phone)}</div>`:""}<div style="font-weight:700;margin-top:6px">PHIẾU BÁN HÀNG #${o.id}</div><div>${dt(o.t)}</div></div>
  <div style="border-top:1px dashed #000;margin:8px 0"></div>
  ${r.c?`<div>Khách: ${esc(r.c.name)}</div>${r.c.phone?`<div>ĐT: ${esc(r.c.phone)}</div>`:""}${r.c.addr?`<div>ĐC: ${esc(r.c.addr)}</div>`:""}`:`<div>Khách lẻ</div>`}
  <div style="border-top:1px dashed #000;margin:8px 0"></div>
  ${o.items.map(i=>`<div>${esc(i.name)}</div>${row(fmtQ(i.qty)+" × "+fmt(i.price)+"/kg",fmt(i.qty*i.price))}`).join("")}
  <div style="border-top:1px dashed #000;margin:8px 0"></div>
  ${row("Tạm tính",fmt(r.sub))}${o.disc?row("Giảm giá","−"+fmt(o.disc)):""}${row("TỔNG CỘNG",fmt(o.total),"font-weight:700;font-size:15px")}
  <div>Thanh toán: ${esc(o.pay)}</div>
  ${r.qr?`<div style="text-align:center;margin-top:8px">${qrSvg(r.qr,200)}<div>Quét QR để chuyển khoản ${fmt(o.total)}</div><div>${esc(r.b.name||"")} · STK ${esc(r.b.acc)}</div><div>Nội dung: DON ${o.id}</div></div>`:(o.pay==="Chuyển khoản"&&isAdmin()?`<div class="noprint" style="color:#b91c1c;margin-top:6px">Chưa cài tài khoản nhận tiền: vào Cài đặt → Tài khoản nhận chuyển khoản.</div>`:"")}
  <div style="text-align:center;margin-top:8px">${esc(cf.foot||"Cảm ơn quý khách!")}</div></div>`;
  return ovl(body+`<div style="margin-top:10px"><div class="row" style="margin-bottom:8px"><button onclick="window.print()">🖨 In / Lưu PDF</button><button class="g" onclick="rcptCopy()">📋 Sao chép</button></div><div class="row"><button class="g" onclick="rcptPng()">🖼 Lưu ảnh</button><button class="g" onclick="rcpt=null;render()">Đóng</button></div><div class="mut" id="rmsg" style="min-height:18px;margin-top:6px"></div></div>`)}
function rcptCopy(){const o=D().orders.find(x=>x.id===rcpt);if(!o)return;const r=rcptInfo(o);
  const t=rcptLines(o,r).map(l=>l.r?l.t+": "+l.r:l.t).join("\n");
  copyText(t).then(ok=>{const e=$("#rmsg");if(e)e.textContent=ok?"✓ Đã sao chép nội dung phiếu, hãy dán vào Zalo hoặc tin nhắn":"Không tự sao chép được"})}
function rcptPng(){const o=D().orders.find(x=>x.id===rcpt);if(!o)return;const r=rcptInfo(o),L=rcptLines(o,r),W=380,pad=16,lh=22,qrm=r.qr?qrMatrix(r.qr):null,qs=qrm?200:0,H=pad*2+L.length*lh+(qs?qs+40:0);
  const cv=document.createElement("canvas");cv.width=W*2;cv.height=H*2;const x=cv.getContext("2d");x.scale(2,2);x.fillStyle="#fff";x.fillRect(0,0,W,H);x.fillStyle="#000";
  let y=pad+14,qrDone=false;
  L.forEach(l=>{x.font=(l.b?"bold ":"")+"14px monospace";if(l.c){x.textAlign="center";x.fillText(l.t,W/2,y)}else{x.textAlign="left";x.fillText(l.t,pad,y);if(l.r){x.textAlign="right";x.fillText(l.r,W-pad,y)}}y+=lh});
  if(qrm){const n=qrm.length,cell=qs/(n+8),ox=(W-qs)/2,oy=y;for(let j=0;j<n;j++)for(let i=0;i<n;i++)if(qrm[j][i]){x.fillRect(ox+(i+4)*cell,oy+(j+4)*cell,Math.ceil(cell),Math.ceil(cell))}}
  cv.toBlob(b=>{if(!b)return;const f=new File([b],"phieu-"+o.id+".png",{type:"image/png"});
    if(navigator.canShare&&navigator.canShare({files:[f]})){navigator.share({files:[f],title:"Phiếu bán hàng #"+o.id}).catch(()=>{})}
    else{const u=URL.createObjectURL(b),a=document.createElement("a");a.href=u;a.download=f.name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),2000)}})}
function yearCard(){
  const y=yrSel,os=D().orders.filter(o=>new Date(o.t).getFullYear()===y),rev=os.reduce((s,o)=>s+o.total,0),M=Array.from({length:12},()=>({n:0,v:0}));
  os.forEach(o=>{const m=new Date(o.t).getMonth();M[m].n++;M[m].v+=o.total});
  const T1=5e8,T2=1e9,pct=Math.min(100,rev/T2*100);
  return `<div class="card" data-perm="report"><b>📅 Doanh thu năm</b>
  <div class="row" style="margin:8px 0;align-items:center"><button class="g f0" onclick="yrSel--;bookTxt='';render()">‹</button><b style="text-align:center">${y}</b><button class="g f0" onclick="yrSel++;bookTxt='';render()">›</button></div>
  <div style="font-size:22px;font-weight:700">${fmt(rev)}</div><div class="mut">${os.length} đơn · tính theo giá trị đơn bán, chưa trừ chi phí</div>
  <div style="position:relative;height:14px;background:var(--bg);border:1px solid var(--bd);border-radius:7px;margin:10px 0 4px;overflow:hidden"><div style="width:${pct}%;height:100%;background:${rev>=T2?"var(--bad)":rev>=T1?"#eab308":"var(--pri)"}"></div><div style="position:absolute;left:50%;top:0;bottom:0;border-left:2px dashed var(--mut)"></div></div>
  <div class="mut" style="display:flex;justify-content:space-between"><span>0</span><span>500 triệu</span><span>1 tỷ</span></div>
  <div style="margin-top:6px">${rev>=T2?`<span class="low">Đã vượt mốc 1 tỷ đồng</span>`:rev>=T1?`Đã vượt mốc 500 triệu, còn ${fmt(T2-rev)} tới mốc 1 tỷ`:`Còn ${fmt(T1-rev)} tới mốc 500 triệu`}</div>
  <div class="mut" style="margin:6px 0">Các mốc chỉ để tham khảo. Quy định thuế và hóa đơn điện tử có thể thay đổi, hãy xác nhận với cơ quan thuế hoặc kế toán. App này không thay phần mềm hóa đơn điện tử.</div>
  ${M.map((m,i)=>m.n?`<div class="item"><span>Tháng ${i+1}</span><span class="mut">${m.n} đơn</span><b>${fmt(m.v)}</b></div>`:"").join("")}
  <button style="width:100%;margin-top:8px" onclick="expBook()">Xuất sổ doanh thu năm ${y}</button>
  ${bookTxt?`<textarea readonly onclick="this.select()" style="margin-top:8px">${esc(bookTxt)}</textarea><button style="width:100%;margin-bottom:8px" onclick="dl('so-doanh-thu-${y}.csv',toCsv(bookTxt),'text/csv')">⬇️ Tải file Excel (.csv)</button><button class="g" style="width:100%" onclick="bookTxt='';render()">Đóng</button>`:""}</div>`}
function expBook(){const y=yrSel,os=D().orders.filter(o=>new Date(o.t).getFullYear()===y);
  bookTxt=["Ngày\tSố đơn\tKhách hàng\tHình thức thanh toán\tDoanh thu"].concat(os.map(o=>{const c=D().customers.find(x=>x.id==o.cust);return [new Date(o.t).toLocaleDateString("vi-VN"),o.id,c?c.name:"Khách lẻ",o.pay,o.total].join("\t")}),["TỔNG\t\t\t\t"+os.reduce((s,o)=>s+o.total,0)]).join("\n");render()}

function needMoneyFix(){return isAdmin()&&D().money!=="vnd"&&D().products.some(p=>p.price>0&&p.price<1000)}
function moneyBanner(){return needMoneyFix()?`<div class="card" style="border-color:var(--bad)"><b class="low">💱 Đổi đơn vị tiền sang đồng</b><div class="mut" style="margin:4px 0 8px">Dữ liệu cũ đang tính theo nghìn đồng (ví dụ giá 205 = 205.000₫). Bấm Chuyển đổi để nhân 1.000 cho toàn bộ giá và số tiền, từ nay nhập giá đầy đủ (205000). Nên tải file sao lưu trước.</div><div class="row"><button class="g" onclick="D().money='vnd';store.save();render()">Giữ nguyên</button><button onclick="migrateMoney()">Chuyển đổi ×1.000</button></div></div>`:""}
function migrateMoney(){if(D().money==="vnd")return;const d=D(),k=1000,F=["cost","price","total","sub","disc","amt","paid","value","opening","expected","counted","diff","refund"],m=o=>{if(o&&typeof o==="object")F.forEach(f=>{if(typeof o[f]==="number")o[f]*=k})};
  d.products.forEach(p=>{m(p);if(p.tiers)Object.keys(p.tiers).forEach(t=>{p.tiers[t]*=k})});
  [d.orders,d.voids,d.reqs].forEach(L=>(L||[]).forEach(o=>{m(o);(o.items||[]).forEach(m);(o.ret||[]).forEach(m)}));
  [d.payments,d.cash,d.shifts,d.spay].forEach(L=>(L||[]).forEach(m));
  (d.pur||[]).forEach(p=>{m(p);(p.items||[]).forEach(m)});(d.stk||[]).forEach(x=>{m(x);(x.items||[]).forEach(m)});
  d.money="vnd";store.save();render();toast("Đã chuyển đổi sang đơn vị đồng",true)}
// ===== Vòng quay tri ân (chỉ hoạt động ở bản online) =====
let W={};
function wheelCard(){return ""}
function wheelModal(){return ""}
function vWheel(){return ""}
function vSel(){return ""}
function localISO(d){return new Date(d-d.getTimezoneOffset()*6e4).toISOString().slice(0,10)}
let repMode="day",repDate=localISO(new Date()),repTxt="";
function repData(){
  const [y,m,d]=repDate.split("-").map(Number);let a,b,label;
  if(repMode==="day"){a=new Date(y,m-1,d);b=new Date(y,m-1,d+1);label=`Ngày ${d}/${m}/${y}`}
  else if(repMode==="month"){a=new Date(y,m-1,1);b=new Date(y,m,1);label=`Tháng ${m}/${y}`}
  else{a=new Date(y,0,1);b=new Date(y+1,0,1);label=`Năm ${y}`}
  const os=D().orders.filter(o=>o.t>=a&&o.t<b),mp={};
  os.forEach(o=>o.items.forEach(i=>{const p=D().products.find(x=>x.id===i.id);const r=mp[i.id]||(mp[i.id]={sku:(p&&p.sku)||"",name:i.name,qty:0,rev:0,profit:0});r.qty+=i.qty;r.rev+=i.price*i.qty;r.profit+=(i.price-i.cost)*i.qty}));
  const rows=Object.values(mp).sort((x,y)=>y.qty-x.qty);
  return{label,os,rows,rev:os.reduce((s,o)=>s+o.total,0),qty:rows.reduce((s,r)=>s+r.qty,0),profit:rows.reduce((s,r)=>s+r.profit,0)-os.reduce((s,o)=>s+(o.disc||0),0),exp:D().cash.filter(e=>e.type==="out"&&!e.auto&&e.cat!=="Nhập hàng"&&e.t>=a&&e.t<b).reduce((s,e)=>s+e.amt,0)};
}
function repCard(){
  const r=repData();
  const inp=repMode==="day"?`<input type="date" value="${repDate}" onchange="if(this.value){repDate=this.value;repTxt='';render()}">`:repMode==="month"?`<input type="month" value="${repDate.slice(0,7)}" onchange="if(this.value){repDate=this.value+'-01';repTxt='';render()}">`:`<input type="number" value="${repDate.slice(0,4)}" onchange="if(this.value>1999){repDate=this.value+'-01-01';repTxt='';render()}">`;
  return `<div class="card" data-perm="report"><b>Báo cáo bán hàng theo kỳ</b>
  <div class="row" style="margin:8px 0">${[["day","Ngày"],["month","Tháng"],["year","Năm"]].map(([k,l])=>`<button class="${repMode===k?"":"g"}" onclick="repMode='${k}';repTxt='';render()">${l}</button>`).join("")}</div>${inp}
  <div class="mut">${r.label}: ${r.os.length} đơn · đã bán ${fmtQ(r.qty)}</div>
  <div class="grid" style="margin:8px 0"><div class="stat"><span class="mut">Doanh thu</span><b>${fmt(r.rev)}</b></div><div class="stat"><span class="mut">Lợi nhuận gộp</span><b>${can("profit")?fmt(r.profit):"•••"}</b></div><div class="stat"><span class="mut">Chi phí</span><b>${can("profit")?fmt(r.exp):"•••"}</b></div><div class="stat"><span class="mut">Lợi nhuận ròng</span><b>${can("profit")?fmt(r.profit-r.exp):"•••"}</b></div></div>
  ${r.rows.map(x=>`<div class="item"><div><b>${esc(x.sku||"—")}</b> · ${esc(x.name)}<div class="mut">${fmt(x.rev)}</div></div><b>${fmtQ(x.qty)}</b></div>`).join("")||`<div class="mut">Không có đơn trong kỳ này</div>`}
  <button style="width:100%;margin-top:8px" onclick="expRep()">Xuất doanh thu bán hàng</button>
  ${repTxt?`<div class="mut" style="margin:8px 0 6px">Chạm vào ô, chọn tất cả, sao chép rồi dán vào Excel / Google Sheets</div><textarea readonly onclick="this.select()">${esc(repTxt)}</textarea><button style="width:100%;margin-bottom:8px" onclick="dl('doanh-thu.csv',toCsv(repTxt),'text/csv')">⬇️ Tải file Excel (.csv)</button><button class="g" style="width:100%" onclick="repTxt='';render()">Đóng</button>`:""}</div>`;
}
function expRep(){const r=repData();repTxt=[r.label,"Mã hàng\tTên hàng\tSố lượng bán (kg)\tDoanh thu\tLợi nhuận"].concat(r.rows.map(x=>[x.sku,x.name,x.qty,x.rev,can("profit")?x.profit:""].join("\t")),["TỔNG\t\t"+r.qty+"\t"+r.rev+"\t"+(can("profit")?r.profit:"")]).join("\n");render()}
function orderRow(o){
  const c=D().customers.find(x=>x.id==o.cust),name=c?c.name:"Khách lẻ";
  const lines=o.items.map(i=>{const p=D().products.find(x=>x.id===i.id),code=p&&p.sku?p.sku:"—";return `<div class="mut">• <b>${esc(code)}</b> · ${esc(i.name)} × <b>${fmtQ(i.qty)}</b> (${fmt(i.price)}/kg)</div>`}).join("");
  return `<div class="item" style="align-items:flex-start"><div><b>${esc(name)}</b> <span class="tag">#${o.id}</span> <span class="tag">${o.pay}</span><div class="mut">${new Date(o.t).toLocaleString("vi-VN")}</div>${lines}${o.disc?`<div class="mut">Giảm giá: −${fmt(o.disc)}</div>`:""}${o.ret?`<div class="mut">↩️ Đã trả hàng, hoàn ${fmt(o.ret.reduce((s,x)=>s+x.refund,0))}</div>`:""}</div><div class="f0 r"><b>${fmt(o.total)}</b><div style="display:flex;gap:6px;margin-top:6px;flex-wrap:wrap;justify-content:flex-end"><button class="g" style="padding:4px 10px;font-size:12px" onclick="rcptOpen(${o.id})">🧾 Phiếu</button><button class="g" style="padding:4px 10px;font-size:12px" onclick="ordOpen(${o.id})">Sửa</button><button class="g" style="padding:4px 10px;font-size:12px" onclick="retOpen(${o.id})">Trả hàng</button><button class="g" style="padding:4px 10px;font-size:12px" onclick="del('o',${o.id})">Hủy đơn</button></div></div></div>`;
}

// ===== Cài đặt =====

function vSetOld(){
  return `${bankCard()}${rcptCard()}<div class="card"><b>Tên cửa hàng</b><input value="${esc(D().shop)}" onchange="D().shop=this.value;store.save();render()"></div>
  ${backupCard()}
  <div class="card"><b>Nhân viên &amp; đồng bộ online</b><div class="mut">Sắp tới: đăng nhập nhiều tài khoản, phân quyền (chủ / thu ngân), đồng bộ giữa các thiết bị.</div></div>`;
}
function exp(){$("#bk").value=JSON.stringify(D());$("#bk").select()}
function imp(){try{const d=JSON.parse($("#bk").value);if(d.products){store.data=Object.assign(store.data,d);store.save();render()}}catch(e){$("#bk").value="Mã không hợp lệ"}}

// =====================================================================
// ===== BẢN ONLINE: kết nối Supabase (ghi đè các hàm lưu cục bộ) =======
// =====================================================================
const SB_URL="https://qfsfkkmgucpgwphpthbb.supabase.co",SB_KEY="sb_publishable_u9Kt-nguNN0CG8c2z09kSw_ONjcV5oa",MAILD="@hpcoffee.app";
let sb=null,ME=null,BOOT=true,LIBERR="",_poll=null,_ch=null;
try{sb=window.supabase.createClient(SB_URL,SB_KEY)}catch(e){LIBERR="Không tải được thư viện kết nối máy chủ. Hãy kiểm tra mạng rồi tải lại trang."}
store.save=function(){};store.load=function(){};
function initStorage(){}function mirror(){}function storeWarn(){return wheelBanner()}function backupNote(){return ""}function ensureAdmin(){}
function me(){return ME}
function emptyData(){return {shop:"H&P COFFEE",products:[],customers:[],leads:[],orders:[],voids:[],reqs:[],notes:[],payments:[],cash:[],shifts:[],sup:[],pur:[],spay:[],stk:[],users:[],bank:{bin:"",acc:"",name:""},seq:1}}
const ts=s=>s?Date.parse(s):0;
function toast(m,ok){let e=document.getElementById("toast");if(!e){e=document.createElement("div");e.id="toast";document.body.appendChild(e)}
  e.style.cssText="position:fixed;left:12px;right:12px;bottom:calc(76px + env(safe-area-inset-bottom,0px));z-index:200;padding:12px 14px;border-radius:10px;font-weight:600;color:#fff;background:"+(ok?"#15803d":"#b91c1c")+";box-shadow:0 4px 16px rgba(0,0,0,.3)";
  e.textContent=m;clearTimeout(e._t);e._t=setTimeout(()=>{e.remove()},4500)}
function busy(on){let e=document.getElementById("busy");if(on&&!e){e=document.createElement("div");e.id="busy";e.textContent="⏳ Đang xử lý...";e.style.cssText="position:fixed;top:calc(8px + env(safe-area-inset-top,0px));right:10px;z-index:200;background:var(--card);color:var(--tx);border:1px solid var(--bd);padding:6px 12px;border-radius:99px;font-size:13px";document.body.appendChild(e)}else if(!on&&e)e.remove()}
function errMsg(e){const m=(e&&e.message)||String(e);return /fetch|network|Failed to|Load failed/i.test(m)?"Không kết nối được máy chủ. Hãy kiểm tra mạng.":m}
async function rpc(n,a){const r=await sb.rpc(n,a||{});if(r.error)throw r.error;return r.data}
async function qy(p){const r=await p;if(r.error)throw r.error;return r.data}
async function run(fn,okMsg){busy(true);try{await fn();let ok=true;try{await loadAll()}catch(e){ok=false}render();
  if(!ok)toast("Thao tác đã được lưu nhưng chưa tải lại được dữ liệu mới. Đừng làm lại, hãy kiểm tra mạng.");else if(okMsg)toast(okMsg,true)}catch(e){toast(errMsg(e))}finally{busy(false)}}

// ---------- đăng nhập ----------
function mapProfile(p){return {id:p.id,name:p.full_name||p.username,username:p.username,role:p.role,active:p.active,perms:p.perms||{},cid:p.customer_id}}
function showLogin(err,un){
  let L=document.getElementById("login");if(!L){L=document.createElement("div");L.id="login";document.body.appendChild(L)}
  L.style.cssText="position:fixed;inset:0;z-index:100;background:var(--bg);overflow:auto;display:flex;align-items:center;justify-content:center;padding:20px";
  const body=LIBERR?`<div class="low">${esc(LIBERR)}</div>`:BOOT?`<div class="mut" style="padding:16px 0;text-align:center">Đang kết nối máy chủ...</div>`:
  `<input id="lu" placeholder="Tên đăng nhập" autocapitalize="none" autocomplete="username" value="${esc(un||"")}" onkeydown="if(event.key==='Enter')$('#lpw').focus()">
  <div style="position:relative"><input id="lpw" type="password" placeholder="Mật khẩu" autocomplete="current-password" style="padding-right:70px" onkeydown="if(event.key==='Enter')doLogin()"><button type="button" class="g" style="position:absolute;right:4px;top:4px;padding:6px 10px;font-size:13px" onclick="togPw(this)">Hiện</button></div>
  <div class="low" style="min-height:22px;margin-bottom:6px">${esc(err||"")}</div><button style="width:100%" onclick="doLogin()">Đăng nhập</button>`;
  L.innerHTML=`<div style="width:100%;max-width:360px;text-align:center"><img src="${LOGO}" alt="H&amp;P COFFEE" style="width:190px;max-width:60%;height:auto;background:#fff;border-radius:24px;padding:8px;margin-bottom:10px"><h2 style="margin:4px 0 2px">Đăng nhập</h2><div class="mut" style="margin-bottom:14px">Quản lý bán hàng</div><div class="card" style="text-align:left">${body}</div></div>`}
async function doLogin(){
  if(!sb)return;
  const un=$("#lu").value.trim().toLowerCase(),pw=$("#lpw").value;
  if(!un||!pw)return showLogin("Nhập tên đăng nhập và mật khẩu",un);
  if(!/^[a-z0-9._-]+$/.test(un))return showLogin("Tên đăng nhập chỉ gồm chữ không dấu, số và các ký tự . _ -",un);
  busy(true);
  try{const r=await sb.auth.signInWithPassword({email:un+MAILD,password:pw});
    if(r.error)return showLogin("Sai tên đăng nhập hoặc mật khẩu",un);
    const ok=await afterLogin();if(!ok.ok)showLogin(ok.msg,un)}
  catch(e){showLogin(errMsg(e),un)}finally{busy(false)}}
async function afterLogin(){
  const s=await sb.auth.getSession(),uid=s.data&&s.data.session&&s.data.session.user.id;
  if(!uid)return {ok:false,msg:"Phiên đăng nhập không hợp lệ"};
  const r=await sb.from("profiles").select("*").eq("id",uid).maybeSingle();
  if(r.error)return {ok:false,msg:/schema cache|does not exist|relation/i.test(r.error.message||"")?"Cơ sở dữ liệu chưa được cài. Hãy chạy file schema.sql trong Supabase.":errMsg(r.error)};
  const p=r.data;
  if(!p){await sb.auth.signOut();return {ok:false,msg:"Tài khoản chưa có hồ sơ. Hãy liên hệ quản trị viên."}}
  if(!p.active){await sb.auth.signOut();return {ok:false,msg:"Tài khoản chưa được kích hoạt hoặc đã bị khóa. Hãy liên hệ quản trị viên."}}
  ME=mapProfile(p);store.data=emptyData();try{await loadAll()}catch(e){ME=null;throw e}startSync();tab=firstTab();render();return {ok:true}}
async function initOnline(){
  if(!sb){BOOT=false;showLogin();return}
  try{const s=await sb.auth.getSession();BOOT=false;
    if(s.data&&s.data.session){const ok=await afterLogin();if(!ok.ok)showLogin(ok.msg)}else showLogin()}
  catch(e){BOOT=false;showLogin(errMsg(e))}}
async function logout(){stopSync();try{await sb.auth.signOut()}catch(e){}ME=null;store.data=emptyData();cart=[];custId="";edit=null;custEdit=null;leadEdit=null;uEdit=null;uPw=null;sc={};render()}

// ---------- tải dữ liệu ----------
async function loadAll(){
  const u=ME;if(!u)return;
  // Lỗi mạng / máy chủ / phiên hết hạn: báo lỗi để giữ dữ liệu đang có. Lỗi khác (không có quyền...): coi như danh sách trống.
  const g=async p=>{if(!p)return [];const r=await p;if(r.error){const c=r.status||0;if(c<400||c===401||c===408||c===429||c>=500)throw r.error;return []}return r.data||[]};
  // Supabase trả tối đa 1000 dòng mỗi lần nên phải tải từng trang cho đến hết
  const F=async(t,o)=>{const out=[];for(;;){const a=await g(sb.from(t).select("*").order(o||"id").range(out.length,out.length+999));out.push(...a);if(a.length<1000)return out}};
  const ordv=can("orders")||can("report")||can("debt");
  const [shop,prods,cust,leads,ords,items,rets,reqs,notes,pays,cash,shifts,sups,purs,spays,stks,profs]=await Promise.all([
    g(sb.from("shop_settings").select("*").limit(1)),
    can("products")||can("profit")?F("products"):F("products_public"),
    F("customers"),
    can("customers")?F("leads"):[],
    ordv?F("orders"):[],
    ordv?(can("profit")?F("order_items"):F("order_lines")):[],
    can("orders")||can("report")?F("order_returns"):[],
    F("requests"),
    F("notifications"),
    can("debt")||can("report")?F("debt_payments"):[],
    can("cash")||can("report")?F("cash_entries"):[],
    can("cash")?F("shifts"):[],
    can("products")?F("suppliers"):[],
    can("products")?F("purchases"):[],
    can("products")?F("supplier_payments"):[],
    can("products")?F("stock_checks"):[],
    u.role==="admin"?F("profiles","created_at"):[]]);
  const d=emptyData();
  d.shop=(shop[0]&&shop[0].shop_name)||"H&P COFFEE";
  d.bank={bin:(shop[0]&&shop[0].bank_bin)||"",acc:(shop[0]&&shop[0].bank_acc)||"",name:(shop[0]&&shop[0].bank_name)||""};
  d.products=prods.map(p=>({id:p.id,name:p.name,sku:p.sku||"",cost:+(p.cost||0),price:+p.price,stock:+p.stock,min:+(p.min_stock==null?5:p.min_stock),tiers:p.tiers||{}}));
  d.customers=cust.map(c=>({id:c.id,name:c.name,phone:c.phone||"",addr:c.addr||"",note:c.note||"",type:c.type||""}));
  d.leads=leads.map(l=>({id:l.id,name:l.name,phone:l.phone||"",addr:l.addr||"",note:l.note||"",type:l.type||"",sample:!!l.sample,sampleDate:ts(l.sample_at),remindAt:ts(l.remind_at),done:!!l.done,doneDate:ts(l.done_at),t:ts(l.created_at)}));
  const byO={},rByO={};
  items.forEach(i=>{(byO[i.order_id]=byO[i.order_id]||[]).push({id:i.product_id,name:i.name,price:+i.price,cost:+(i.cost||0),qty:+i.qty})});
  rets.forEach(r=>{(rByO[r.order_id]=rByO[r.order_id]||[]).push({t:ts(r.created_at),refund:+r.refund,by:r.by_name,items:r.items})});
  ords.forEach(o=>{const m={id:o.id,t:ts(o.created_at),items:byO[o.id]||[],total:+o.total,sub:+o.sub,disc:+o.disc,cust:o.customer_id==null?"":String(o.customer_id),pay:o.pay,addr:o.addr||"",by:o.by_name,ret:rByO[o.id]};
    if(o.status==="void"){m.voidAt=ts(o.void_at);m.why=o.void_why;d.voids.push(m)}else d.orders.push(m)});
  d.reqs=reqs.map(r=>({id:r.id,t:ts(r.created_at),items:(r.items||[]).map(i=>({id:i.product_id,name:i.name,price:+i.price,cost:0,qty:+i.qty})),total:+r.total,cust:r.customer_id==null?"":String(r.customer_id),pay:r.pay,addr:r.addr||"",phone:r.phone||"",note:r.note||"",by:r.by_user,byName:r.by_name,role:r.by_role,status:r.status,reason:r.reason||""}));
  d.notes=notes.map(n=>({id:n.id,t:ts(n.created_at),to:n.to_admin?"admin":n.to_user,text:n.text,read:!!n.read}));
  d.payments=pays.map(p=>({id:p.id,cust:p.customer_id,amt:+p.amount,t:ts(p.created_at),note:p.note||""}));
  d.cash=cash.map(e=>({id:e.id,t:ts(e.created_at),type:e.type,cat:e.cat,amt:+e.amount,note:e.note||"",auto:!!e.auto,by:e.by_name}));
  d.shifts=shifts.map(s=>({id:s.id,t:ts(s.created_at),by:s.by_name,opening:+s.opening,expected:+s.expected,counted:+s.counted,diff:+s.diff,note:s.note||""}));
  d.sup=sups.map(s=>({id:s.id,name:s.name,phone:s.phone||"",addr:s.addr||""}));
  d.pur=purs.map(p=>({id:p.id,t:ts(p.created_at),sup:p.supplier_id==null?"":p.supplier_id,items:(p.items||[]).map(i=>({id:i.product_id,name:i.name,qty:+i.qty,cost:+i.cost})),total:+p.total,paid:+p.paid,pm:p.pm,note:p.note||"",by:p.by_name}));
  d.spay=spays.map(p=>({id:p.id,sup:p.supplier_id,amt:+p.amount,t:ts(p.created_at),pm:p.pm}));
  d.stk=stks.map(k=>({id:k.id,t:ts(k.created_at),by:k.by_name,note:k.note||"",value:+k.value,items:(k.items||[]).map(i=>({id:i.product_id,name:i.name,sys:+i.sys,real:+i.real,cost:+(i.cost||0)}))}));
  d.users=profs.map(mapProfile);
  store.data=d;
  await loadWheel();
}

// ---------- đồng bộ nền ----------
function idleUI(){const a=document.activeElement;return !(a&&/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName))&&!(edit||custEdit||leadEdit||uEdit||uPw||purForm||supEdit||stkForm||cashForm||retAsk||ordEdit||delAsk||rcpt||W.spinning||W.showRes)}
async function bgRefresh(){if(!ME||(typeof document!=="undefined"&&document.hidden))return;try{await loadAll();if(idleUI())render()}catch(e){}}
function startSync(){stopSync();_poll=setInterval(bgRefresh,30000);
  try{_ch=sb.channel("rt").on("postgres_changes",{event:"*",schema:"public",table:"notifications"},bgRefresh).on("postgres_changes",{event:"*",schema:"public",table:"requests"},bgRefresh).subscribe()}catch(e){}}
function stopSync(){clearInterval(_poll);try{if(_ch)sb.removeChannel(_ch)}catch(e){}_ch=null}
document.addEventListener("visibilitychange",()=>{if(!document.hidden)bgRefresh()});

// ---------- bán hàng / đơn ----------
async function checkout(){
  if(!cart.length)return;
  if(payv==="Ghi nợ"&&!custId){msg="Hãy chọn khách hàng để ghi nợ";render();return}
  const items=cart.map(i=>({product_id:i.id,qty:i.qty})),cu=custId?+custId:null,reset=()=>{cart=[];payv="Tiền mặt";msg="";custId="";csq="";disc={v:0,pct:false};vsel=""};
  if(!isAdmin()){await run(async()=>{await rpc("submit_request",{p_customer:cu,p_pay:payv,p_addr:"",p_phone:"",p_note:"",p_items:items});reset();tab="myord"},"Đã gửi đơn chờ duyệt");return}
  await run(async()=>{const oid=await rpc("create_order",{p_customer:cu,p_pay:payv,p_disc:disc.v||0,p_pct:!!disc.pct,p_items:items,p_addr:"",p_note:"",p_voucher:(vsel&&custId&&custVouchers(custId).some(v=>v.code===vsel))?vsel:null});rcpt=oid;reset()},"Đã tạo đơn hàng")}
async function sendShop(){
  const u=me(),c=D().customers.find(x=>x.id===u.cid)||{},ls=D().products.filter(p=>sc[p.id]>0);if(!ls.length)return;
  if(!(sAddr||"").trim()){msg="Hãy nhập địa chỉ nhận hàng";return render()}
  await run(async()=>{await rpc("submit_request",{p_customer:null,p_pay:sPay,p_addr:sAddr.trim(),p_phone:c.phone||"",p_note:sNote.trim(),p_items:ls.map(p=>({product_id:p.id,qty:sc[p.id]})),p_voucher:(sVoucher&&custVouchers(me().cid).some(v=>v.code===sVoucher))?sVoucher:null});sc={};sNote="";sVoucher="";msg="";tab="myord"},"Đã gửi đơn đặt hàng. Vui lòng chờ cửa hàng duyệt.")}
async function approve(id){apprMsg="";await run(()=>rpc("approve_request",{p_id:id}),"Đã duyệt đơn")}
async function reject(id){const e=$("#rn"+id),why=e?e.value.trim():"";await run(()=>rpc("reject_request",{p_id:id,p_reason:why}),"Đã từ chối đơn")}
async function retDo(){const R=retAsk,items=Object.entries(R.q).filter(([k,v])=>v>0).map(([k,v])=>({product_id:+k,qty:v}));
  if(!items.length){retAsk=null;return render()}
  await run(async()=>{await rpc("return_order",{p_order:R.id,p_items:items});retAsk=null},"Đã ghi nhận trả hàng")}
async function ordSave(){const c=$("#oc").value,p=$("#op2").value,id=ordEdit.id;
  if(p==="Ghi nợ"&&!c){$("#oerr").textContent="Đơn ghi nợ cần chọn khách hàng";return}
  await run(async()=>{await rpc("edit_order",{p_order:id,p_customer:c?+c:null,p_pay:p});ordEdit=null},"Đã sửa đơn")}
async function delYes(){const {k,id}=delAsk;delAsk=null;
  await run(async()=>{
    if(k==="o")await rpc("void_order",{p_order:id,p_why:"Hủy đơn"});
    else if(k==="u")await adminFn({action:"delete",user_id:id},"xóa tài khoản");
    else{const tb={p:"products",c:"customers",l:"leads",e:"cash_entries",s:"suppliers"}[k];await qy(sb.from(tb).delete().eq("id",id))}},"Đã xóa")}

// ---------- sản phẩm / khách / khách tiềm năng ----------
async function saveP(){const o={name:$("#n").value.trim(),sku:$("#s").value.trim(),cost:+$("#c").value||0,price:+$("#pr").value||0,stock:+$("#st").value||0,min_stock:+$("#mi").value||0,tiers:tierVals()};if(!o.name)return;
  const id=edit.id;await run(async()=>{if(id)await qy(sb.from("products").update(o).eq("id",id));else await qy(sb.from("products").insert(o));edit=null},"Đã lưu sản phẩm")}
async function saveC(){const o={name:$("#cn").value.trim(),phone:$("#cp").value.trim(),addr:$("#ca").value.trim(),note:$("#cm").value.trim(),type:getType()};if(!o.name)return;
  const id=custEdit.id;await run(async()=>{if(id)await qy(sb.from("customers").update(o).eq("id",id));else await qy(sb.from("customers").insert(o));custEdit=null},"Đã lưu khách hàng")}
async function saveL(){const o={name:$("#ln").value.trim(),phone:$("#lp").value.trim(),addr:$("#la").value.trim(),note:$("#lm").value.trim(),type:getType(),sample:$("#lc").checked};if(!o.name)return;
  const L=leadEdit,was=!!L.sample,id=L.id;
  if(o.sample&&!was){o.sample_at=new Date().toISOString();o.remind_at=new Date(Date.now()+3*864e5).toISOString();o.done=false}
  if(!o.sample){o.sample_at=null;o.remind_at=null;o.done=false}
  await run(async()=>{if(id)await qy(sb.from("leads").update(o).eq("id",id));else await qy(sb.from("leads").insert(o));leadEdit=null},"Đã lưu")}
async function togS(id){const c=D().leads.find(x=>x.id===id),o=!c.sample?{sample:true,sample_at:new Date().toISOString(),remind_at:new Date(Date.now()+3*864e5).toISOString(),done:false}:{sample:false,sample_at:null,remind_at:null,done:false};
  await run(()=>qy(sb.from("leads").update(o).eq("id",id)))}
async function careDone(id){await run(()=>qy(sb.from("leads").update({done:true,done_at:new Date().toISOString()}).eq("id",id)))}
async function snooze(id){await run(()=>qy(sb.from("leads").update({remind_at:new Date(Date.now()+3*864e5).toISOString()}).eq("id",id)))}
async function toCust(id){if(delArm!=="t"+id){delArm="t"+id;render();return}delArm=null;const l=D().leads.find(x=>x.id===id);if(!l)return;
  await run(async()=>{await qy(sb.from("customers").insert({name:l.name,phone:l.phone,addr:l.addr,note:l.note,type:l.type}));await qy(sb.from("leads").delete().eq("id",id))},"Đã chuyển thành khách hàng")}
async function collect(id){const a=+$("#pa").value||0;if(a<=0)return;const n=$("#pn").value.trim();await run(()=>rpc("collect_debt",{p_customer:id,p_amount:a,p_note:n}),"Đã ghi nhận thu nợ")}

// ---------- thu chi / nhập hàng / kiểm kho ----------
async function saveCash(){const a=+$("#camt").value||0;if(a<=0){$("#cerr").textContent="Nhập số tiền lớn hơn 0";return}const f=cashForm,cat=$("#ccat").value,n=$("#cnote").value.trim();
  await run(async()=>{await rpc("add_cash",{p_type:f,p_cat:cat,p_amount:a,p_note:n});cashForm=null})}
async function closeShift(){const v=$("#ccount").value;if(v===""){$("#cserr").textContent="Nhập số tiền đếm thực tế";return}const n=$("#cshn").value.trim();await run(()=>rpc("close_shift",{p_counted:+v,p_note:n}),"Đã chốt ca")}
async function savePur(){const f=purForm,ls=f.lines.filter(l=>l.pid&&l.qty>0&&l.cost>=0);if(!ls.length){$("#perr").textContent="Hãy chọn sản phẩm và nhập số lượng";return}
  await run(async()=>{await rpc("receive_purchase",{p_supplier:f.sup?+f.sup:null,p_items:ls.map(l=>({product_id:l.pid,qty:l.qty,cost:l.cost})),p_paid:f.paid,p_pm:f.pm,p_note:f.note});purForm=null},"Đã lưu phiếu nhập")}
async function paySup(id){const a=+$("#spa").value||0;if(a<=0)return;const pm=$("#spm").value;await run(()=>rpc("pay_supplier",{p_supplier:id,p_amount:a,p_pm:pm}),"Đã ghi nhận trả nợ")}
async function saveSup(){const o={name:$("#supn").value.trim(),phone:$("#supp").value.trim(),addr:$("#supa").value.trim()};if(!o.name)return;const id=supEdit.id;
  await run(async()=>{if(id)await qy(sb.from("suppliers").update(o).eq("id",id));else await qy(sb.from("suppliers").insert(o));supEdit=null},"Đã lưu nhà cung cấp")}
async function saveStk(){const items=[];D().products.forEach(p=>{const r=stkForm.real[p.id];if(r!=null&&r!==p.stock)items.push({product_id:p.id,real:r})});
  if(!items.length){stkForm=null;return render()}const n=stkForm.note;
  await run(async()=>{await rpc("apply_stock_check",{p_items:items,p_note:n});stkForm=null},"Đã cập nhật tồn kho")}

// ---------- tài khoản ----------
// Gọi Edge Function "admin-users" (tạo / đổi mật khẩu / xóa tài khoản đăng nhập). Tách rõ lỗi khỏi bước cập nhật bảng phân quyền.
async function adminFn(body,what){
  let r;
  try{r=await sb.functions.invoke("admin-users",{body})}
  catch(e){r={error:e}}
  if(r.error){
    let msg="",st=0;const er=r.error;
    try{if(er.context&&typeof er.context.json==="function"){st=er.context.status||0;const j=await er.context.json();msg=(j&&j.error)||""}}catch(x){}
    if(!msg){
      if(/FunctionsFetchError|Failed to send|fetch/i.test(String(er.name||"")+String(er.message||"")))
        msg="Chưa kết nối được chức năng quản lý tài khoản (Edge Function \"admin-users\"). Hãy kiểm tra đã Deploy function này trong Supabase → Edge Functions.";
      else if(st===404||/not found/i.test(er.message||""))msg="Chưa cài Edge Function \"admin-users\" trong Supabase. Hãy Deploy theo hướng dẫn.";
      else msg=er.message||"Lỗi không xác định";
    }
    throw new Error("Lỗi khi "+what+": "+msg);
  }
  if(r.data&&r.data.error)throw new Error("Lỗi khi "+what+": "+r.data.error);
  return r.data;
}
async function saveU(){
  const name=$("#un").value.trim(),pm={};document.querySelectorAll('input[name="pm"]:checked').forEach(e=>{pm[e.value]=true});
  if(!name)return uE("Hãy nhập họ tên hiển thị");
  const act=$("#us").value==="1";
  if(uEdit.id){const id=uEdit.id,role=uEdit.role==="admin"?"admin":($("#ur")?$("#ur").value:uEdit.role),ucid=role==="customer"&&$("#ucid")?$("#ucid").value:"",ph=$("#uph")?$("#uph").value.trim():"",ad=$("#uad")?$("#uad").value.trim():"",had=uEdit.cid;
    await run(async()=>{let cid=had||null;
      if(role==="customer"){if(ucid)cid=+ucid;else if(!cid){const r=await qy(sb.from("customers").insert({name,phone:ph,addr:ad,note:"Tài khoản đặt hàng"}).select("id").single());cid=r.id}}
      const o={full_name:name,active:id===me().id?true:act,role};
      if(role!=="admin")o.perms=role==="customer"?{}:pm;
      if(role==="customer")o.customer_id=cid;
      await qy(sb.from("profiles").update(o).eq("id",id));uEdit=null},"Đã lưu tài khoản");return}
  const un=$("#uu").value.trim().toLowerCase().replace(/\s+/g,""),pw=$("#up").value;
  if(!/^[a-z0-9._-]+$/.test(un)||pw.length<6)return uE("Tên đăng nhập: chữ không dấu hoặc số. Mật khẩu từ 6 ký tự.");
  if(D().users.some(x=>x.username===un))return uE("Tên đăng nhập đã tồn tại");
  const role=uEdit.role==="customer"?"customer":"staff",ucid=role==="customer"?$("#ucid").value:"",ph=role==="customer"?$("#uph").value.trim():"",ad=role==="customer"?$("#uad").value.trim():"";
  await run(async()=>{
    // Bước 1: tạo tài khoản đăng nhập (Auth) qua Edge Function
    await adminFn({action:"create",username:un,password:pw,full_name:name,role,active:act,perms:role==="customer"?{}:pm,
      customer_id:ucid?+ucid:null,customer:{name,phone:ph,addr:ad}},"tạo tài khoản");
    uEdit=null},"Đã tạo tài khoản")}
async function savePw(){const p=$("#np").value;if(p.length<6)return uE("Mật khẩu từ 6 ký tự");const id=uPw;busy(true);
  try{await adminFn({action:"set_password",user_id:id,password:p},"đổi mật khẩu");uPw=null;toast("Đã đổi mật khẩu",true);render()}
  catch(e){uE(errMsg(e))}finally{busy(false)}}
async function lockU(id){const u=D().users.find(x=>x.id===id);if(!u||id===me().id)return;await run(()=>qy(sb.from("profiles").update({active:!u.active}).eq("id",id)))}
async function myPw(){const u=me(),o=$("#op").value,n=$("#np2").value,m=$("#merr");
  if(n.length<6){m.className="low";m.textContent="Mật khẩu mới từ 6 ký tự";return}
  busy(true);
  try{const a=await sb.auth.signInWithPassword({email:u.username+MAILD,password:o});if(a.error){m.className="low";m.textContent="Mật khẩu hiện tại không đúng";return}
    const r=await sb.auth.updateUser({password:n});if(r.error)throw r.error;
    m.className="mut";m.textContent="✓ Đã đổi mật khẩu";$("#op").value="";$("#np2").value=""}
  catch(e){m.className="low";m.textContent=errMsg(e)}finally{busy(false)}}

// ---------- thông báo ----------
function vNotif(){const L=myNotes().slice().reverse();
  const h=`<h3 style="margin:4px 0 10px">🔔 Thông báo</h3>${L.map(n=>`<div class="card" style="${n.read?"":"border-color:var(--pri)"}"><div>${esc(n.text)}</div><div class="mut">${dt(n.t)}</div></div>`).join("")||`<div class="card mut">Chưa có thông báo</div>`}${L.length?`<button class="g" style="width:100%" onclick="clearNotes()">Xóa tất cả thông báo</button>`:""}`;
  setTimeout(async()=>{const ids=L.filter(n=>!n.read).map(n=>n.id);if(!ids.length||!ME)return;L.forEach(n=>{n.read=true});hdrUser();try{await sb.from("notifications").update({read:true}).in("id",ids)}catch(e){}},0);return h}
async function clearNotes(){const ids=myNotes().map(n=>n.id);if(!ids.length)return;await run(()=>qy(sb.from("notifications").delete().in("id",ids)))}

// ---------- cài đặt (quản trị viên) ----------
function vSetOld(){return `${bankCard()}${rcptCard()}<div class="card"><b>Tên cửa hàng</b><input value="${esc(D().shop)}" onchange="saveShop(this.value)"></div>
  <div class="card"><b>☁️ Kết nối máy chủ</b><div class="mut">Đã kết nối. Dữ liệu dùng chung cho mọi thiết bị đăng nhập.</div></div>
  <div class="card"><b>📥 Nhập dữ liệu từ bản cũ (một lần)</b><div class="mut" style="margin:4px 0 8px">Dán mã sao lưu của bản cũ để đưa sản phẩm, khách hàng, khách tiềm năng lên máy chủ. Lịch sử đơn hàng cũ không được nhập. Chỉ nhập một lần để tránh bị trùng.</div><textarea id="bk" placeholder="Dán mã sao lưu bản cũ vào đây"></textarea><div class="mut" id="bkmsg" style="min-height:18px"></div><button style="width:100%" onclick="importLegacy()">Nhập lên máy chủ</button></div>`}
async function saveBank(){const v=bankVals();if(!/^\d{6}$/.test(v.bin)||!/^\d{6,19}$/.test(v.acc)){$("#bkerr").textContent="Chọn ngân hàng (mã BIN 6 số) và nhập số tài khoản chỉ gồm số";return}
  await run(()=>qy(sb.from("shop_settings").update({bank_bin:v.bin,bank_acc:v.acc,bank_name:v.name}).eq("id",1)),"Đã lưu tài khoản nhận tiền")}
async function saveShop(v){v=(v||"").trim();if(!v)return;await run(()=>qy(sb.from("shop_settings").update({shop_name:v}).eq("id",1)),"Đã lưu tên cửa hàng")}
async function importLegacy(){let d;try{d=JSON.parse($("#bk").value)}catch(e){$("#bkmsg").textContent="Mã không hợp lệ";return}
  const P=(d.products||[]).map(p=>({name:p.name,sku:p.sku||"",cost:+p.cost||0,price:+p.price||0,stock:+p.stock||0,min_stock:+p.min||0,tiers:p.tiers||{}})),
  C=(d.customers||[]).map(c=>({name:c.name,phone:c.phone||"",addr:c.addr||"",note:c.note||"",type:c.type||""})),
  L=(d.leads||[]).map(l=>({name:l.name,phone:l.phone||"",addr:l.addr||"",note:l.note||"",type:l.type||"",sample:!!l.sample,sample_at:l.sampleDate?new Date(l.sampleDate).toISOString():null,remind_at:l.remindAt?new Date(l.remindAt).toISOString():null,done:!!l.done}));
  if(!P.length&&!C.length&&!L.length){$("#bkmsg").textContent="Không có dữ liệu để nhập";return}
  await run(async()=>{if(P.length)await qy(sb.from("products").insert(P));if(C.length)await qy(sb.from("customers").insert(C));if(L.length)await qy(sb.from("leads").insert(L))},"Đã nhập "+P.length+" sản phẩm, "+C.length+" khách, "+L.length+" khách tiềm năng")}


// =====================================================================
// ===== VÒNG QUAY TRI ÂN TÍCH LŨY + VOUCHER (bản online) ===============
// =====================================================================
tabs.splice(tabs.findIndex(t=>t[0]==="users"),0,["wheel","🎡","Vòng quay"]);
let vsel="",sVoucher="",wmon="cur",wArm=null,wMute=false;
try{wMute=localStorage.getItem("hp_mute")==="1"}catch(e){}
const vnNow=()=>new Date(Date.now()+7*36e5);
function vnMonth(d){d=d||vnNow();return d.getUTCFullYear()+"-"+String(d.getUTCMonth()+1).padStart(2,"0")}
function vnPrev(){const d=vnNow();d.setUTCDate(1);d.setUTCMonth(d.getUTCMonth()-1);return vnMonth(d)}
function remindKey(){const d=vnNow(),day=d.getUTCDate(),m=vnMonth(d);return day>=25?m+"-25":day>=10?m+"-10":""}
async function loadWheel(){const u=ME;if(!u)return;
  const g=async p=>{try{const r=await p;return r.error?null:r.data}catch(e){return null}};
  const [st,pz,vc]=await Promise.all([g(sb.from("wheel_settings").select("*").eq("id",1).maybeSingle()),g(sb.from("wheel_prizes").select("*").order("sort_order").order("id")),g(sb.from("vouchers").select("*").order("id",{ascending:false}))]);
  W.settings=st||null;W.prizes=pz||[];W.ready=!!st;
  W.vouchers=(vc||[]).map(v=>({id:v.id,code:v.code,cust:v.customer_id,amount:+v.amount,exp:ts(v.expires_at),used:!!v.used_at,spin:v.spin_id}));
  if(!W.ready)return;
  if(u.role==="customer"){const [s,h]=await Promise.all([sb.rpc("wheel_status"),g(sb.from("customer_wheel_spins").select("*").order("id",{ascending:false}))]);W.status=s.error?null:s.data;W.hist=h||[]}
  if(u.role==="admin"){const [a,b]=await Promise.all([sb.rpc("wheel_report",{p_month:vnMonth()}),sb.rpc("wheel_report",{p_month:vnPrev()})]);W.cur=a.error?null:a.data;W.prev=b.error?null:b.data}}

// ---------- voucher ----------
function custVouchers(cid){return (W.vouchers||[]).filter(v=>v.cust==cid&&!v.used&&v.exp>Date.now())}
function voucherAmt(base){if(!vsel||!custId)return 0;const v=custVouchers(custId).find(x=>x.code===vsel);return v?Math.min(v.amount,Math.max(0,base)):0}
function netOf(sub){const a=sub-discAmt(sub);return a-voucherAmt(a)}
function discUI(sub){if(!cart.length||!(isAdmin()||can("editPrice")))return "";
  const vs=custId?custVouchers(custId):[];
  return `<div class="row" style="margin-bottom:8px"><input type="number" placeholder="Giảm giá" value="${disc.v||""}" onchange="disc.v=+this.value||0;render()" style="margin:0"><select onchange="disc.pct=this.value==='1';render()" style="margin:0;flex:0 0 70px"><option value="0" ${disc.pct?"":"selected"}>₫</option><option value="1" ${disc.pct?"selected":""}>%</option></select></div>${discAmt(sub)?`<div class="mut" style="margin-bottom:6px">Tạm tính ${fmt(sub)} · Giảm −${fmt(discAmt(sub))}</div>`:""}${vs.length?`<select onchange="vsel=this.value;render()"><option value="">Không dùng voucher</option>${vs.map(v=>`<option value="${v.code}" ${v.code===vsel?"selected":""}>🎟 ${v.code} · −${fmt(v.amount)} (hạn ${new Date(v.exp).toLocaleDateString("vi-VN")})</option>`).join("")}</select>`:""}`}
function vSel(){if(!ME||ME.role!=="customer")return "";const vs=custVouchers(ME.cid);if(!vs.length)return "";
  return `<select onchange="sVoucher=this.value;render()"><option value="">Không dùng voucher</option>${vs.map(v=>`<option value="${v.code}" ${v.code===sVoucher?"selected":""}>🎟 ${v.code} · −${fmt(v.amount)} (hạn ${new Date(v.exp).toLocaleDateString("vi-VN")})</option>`).join("")}</select>${sVoucher?`<div class="mut" style="margin-bottom:6px">Voucher sẽ được trừ khi cửa hàng duyệt đơn.</div>`:""}`}

// ---------- vòng quay (khách) ----------
function wheelSvg(P,locked,angle){
  const n=P.length,R=138,cx=150,cy=150,cols=["#0f766e","#b45309","#14b8a6","#92400e","#0e7490","#7c2d12","#115e59","#a16207"];let sl="";
  const lab=p=>p.prize_type==="voucher"?["Voucher",Math.round(p.value_vnd/1000)+"K"]:[String(p.prize_name).replace(/^1 /,"").slice(0,13),""];
  for(let i=0;i<n;i++){const a0=(i*360/n-90)*Math.PI/180,a1=((i+1)*360/n-90)*Math.PI/180,mid=(i+.5)*360/n-90,L=lab(P[i]);
    sl+=`<path d="M${cx},${cy}L${(cx+R*Math.cos(a0)).toFixed(1)},${(cy+R*Math.sin(a0)).toFixed(1)}A${R},${R} 0 0 1 ${(cx+R*Math.cos(a1)).toFixed(1)},${(cy+R*Math.sin(a1)).toFixed(1)}Z" fill="${cols[i%cols.length]}" stroke="#fff" stroke-width="2"/><text transform="rotate(${mid} ${cx} ${cy})" x="${cx+R*.62}" y="${cy-(L[1]?7:0)}" fill="#fff" font-size="11" font-weight="700" text-anchor="middle" dominant-baseline="middle">${esc(L[0])}</text>${L[1]?`<text transform="rotate(${mid} ${cx} ${cy})" x="${cx+R*.62}" y="${cy+8}" fill="#fff" font-size="13" font-weight="800" text-anchor="middle" dominant-baseline="middle">${esc(L[1])}</text>`:""}`}
  return `<div style="position:relative;max-width:300px;margin:8px auto;${locked?"opacity:.5;filter:grayscale(.35)":""}"><svg viewBox="0 0 300 300" width="100%"><g id="whg" style="transform-origin:150px 150px;transform:rotate(${angle||0}deg)">${sl}</g><circle cx="150" cy="150" r="22" fill="#fff" stroke="#0f766e" stroke-width="4"/><text x="150" y="152" text-anchor="middle" dominant-baseline="middle" font-size="18">${locked?"🔒":"☕"}</text><polygon points="150,4 138,28 162,28" fill="#dc2626" stroke="#fff" stroke-width="2"/></svg></div>`}
function wheelCard(){
  if(!ME||ME.role!=="customer"||!W.ready||!W.status||!W.status.enabled||W.status.linked===false||!(W.prizes||[]).length)return "";
  const s=W.status,P=W.prizes.filter(p=>p.is_active),th=+s.threshold,kg=+s.kg,pct=Math.min(100,kg/th*100),can=!!s.can_spin;
  const sp=s.spin&&s.spin.has_spun&&!s.spin.voided?s.spin:null,mlabel=s.month.slice(5)+"/"+s.month.slice(0,4);
  const myv=(W.vouchers||[]).filter(v=>v.cust==ME.cid).slice(0,5),spv=sp?(W.vouchers||[]).find(v=>v.spin===sp.id):null;
  const note=can?`🎉 Bạn đã mở khóa Vòng Quay!${s.spin_month&&s.spin_month!==s.month?` Lượt của tháng ${s.spin_month.slice(5)}/${s.spin_month.slice(0,4)} còn hiệu lực đến hết ngày ${s.carry_days} tháng này.`:""}`:sp?`✅ Bạn đã nhận thưởng tháng này: <b>${esc(sp.prize_name)}</b>`:`Mua thêm <b>${fmtQ(Math.max(0,th-kg))}</b> nữa để mở khóa Vòng Quay Quà Tặng!`;
  return `<div class="card"><b>🎡 Vòng Quay Tri Ân</b> <button class="g" style="float:right;padding:2px 8px;font-size:12px" onclick="wToggleMute()">${wMute?"🔇":"🔊"}</button>
  <div style="margin:8px 0 4px">Tiến độ mở khóa Vòng Quay Tháng ${mlabel}: <b>${fmtQ(kg)} / ${fmtQ(th)}</b></div>
  <div style="height:14px;background:var(--bg);border:1px solid var(--bd);border-radius:7px;overflow:hidden"><div style="width:${pct}%;height:100%;background:linear-gradient(90deg,var(--pri),#eab308)"></div></div>
  <div style="margin:8px 0">${note}</div>
  ${wheelSvg(P,!can,W.lastAngle)}
  <button style="width:100%;font-size:16px" ${can&&!W.spinning?"":"disabled"} onclick="doSpin()">${can?(W.spinning?"Đang quay...":"🎡 QUAY NGAY"):sp?"Đã nhận thưởng":"🔒 Chưa mở khóa"}</button>
  ${sp?`<div class="mut" style="margin-top:8px">Kết quả: ${esc(sp.prize_name)}${spv?` · Mã <b style="font-family:monospace">${esc(spv.code)}</b>`:sp.prize_type==="gift"?" · "+(sp.gift_delivered_status==="delivered"?"đã giao quà":"cửa hàng sẽ giao quà sớm nhất"):""}</div>`:""}
  ${myv.length?`<div style="margin-top:10px"><b>🎟 Voucher của tôi</b>${myv.map(v=>{const st=v.used?"đã dùng":v.exp<Date.now()?"hết hạn":"còn hiệu lực";return `<div class="item" style="${v.used||v.exp<Date.now()?"opacity:.55":""}"><div><span style="font-family:monospace;font-weight:700">${esc(v.code)}</span><div class="mut">Hạn ${new Date(v.exp).toLocaleDateString("vi-VN")} · ${st}</div></div><b>${fmt(v.amount)}</b></div>`}).join("")}</div>`:""}
  <details style="margin-top:10px"><summary class="mut">Thể lệ</summary><div class="mut" style="margin-top:6px">• Chu kỳ theo tháng dương lịch, số kg tính lại từ 0 mỗi tháng.<br>• Tính kg từ các đơn đã hoàn thành; đơn ghi nợ chỉ tính khi bạn đã trả hết nợ; đơn trả hàng, hủy tự được trừ.<br>• Đạt ${fmtQ(th)} trong tháng được 1 lượt quay (mỗi tháng tối đa 1 lượt). Lượt chưa quay được giữ đến hết ngày ${s.carry_days} của tháng sau.<br>• Voucher giảm giá có hạn ${s.voucher_days} ngày, trừ vào đơn kế tiếp. Quà hiện vật do cửa hàng giao.<br>• Cửa hàng có quyền hủy lượt quay khi phát hiện gian lận.</div></details></div>`}
function confetti(){const c=["#0f766e","#b45309","#14b8a6","#eab308","#dc2626","#0ea5e9"];return Array.from({length:42},(_,i)=>`<div class="cf" style="left:${Math.round(Math.random()*100)}%;background:${c[i%c.length]};animation-delay:${(Math.random()*.8).toFixed(2)}s"></div>`).join("")}
function chime(){if(wMute)return;try{const C=new (window.AudioContext||window.webkitAudioContext)();[523,659,784,1046].forEach((f,i)=>{const o=C.createOscillator(),g=C.createGain();o.frequency.value=f;o.connect(g);g.connect(C.destination);const t=C.currentTime+i*.12;g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(.2,t+.02);g.gain.exponentialRampToValueAtTime(.0001,t+.4);o.start(t);o.stop(t+.45)})}catch(e){}}
function wToggleMute(){wMute=!wMute;try{localStorage.setItem("hp_mute",wMute?"1":"0")}catch(e){}render()}
async function doSpin(){if(W.spinning)return;W.spinning=true;busy(true);
  try{const r=await sb.rpc("wheel_spin");if(r.error)throw r.error;const res=r.data;
    const P=(W.prizes||[]).filter(p=>p.is_active),n=P.length||1,per=360/n,idx=Math.max(0,(res.index||1)-1);
    const target=360*6+(360-(idx+.5)*per)+(Math.random()-.5)*per*.6,g=document.getElementById("whg");
    if(g){g.style.transition="transform 4.6s cubic-bezier(.12,.6,.08,1)";g.style.transform="rotate("+target+"deg)"}
    await new Promise(x=>setTimeout(x,4800));
    W.lastAngle=target%360;W.result=res;try{await loadAll()}catch(e){}W.showRes=true;chime();render()}
  catch(e){toast(errMsg(e))}finally{W.spinning=false;busy(false)}}
function wheelModal(){if(!W.showRes||!W.result)return "";const r=W.result;
  return ovl(`<div style="position:relative;overflow:hidden;text-align:center;padding:6px">${confetti()}<div style="font-size:42px">🎉</div><h3 style="margin:6px 0">Chúc mừng bạn!</h3><div>Bạn đã trúng</div><div style="font-size:20px;font-weight:800;margin:8px 0">${esc(r.prize_name)}</div>${r.voucher_code?`<div class="mut">Mã voucher của bạn</div><div style="font-family:monospace;font-size:20px;font-weight:700;letter-spacing:1px">${esc(r.voucher_code)}</div><div class="mut">Giá trị ${fmt(r.prize_value)} · hết hạn ${new Date(r.expires_at).toLocaleDateString("vi-VN")}</div><button class="g" style="margin-top:8px" onclick="copyText('${esc(r.voucher_code)}').then(()=>toast('Đã sao chép mã',true))">📋 Sao chép mã</button>`:`<div class="mut">Cửa hàng sẽ liên hệ và giao quà cho bạn sớm nhất.</div>`}<button style="width:100%;margin-top:12px" onclick="W.showRes=false;render()">Đóng</button></div>`)}

// ---------- quản trị: nhắc lịch + danh sách + cấu hình ----------
function wheelBanner(){if(!ME||ME.role!=="admin"||!W.ready||!W.settings||!W.settings.enabled)return "";const k=remindKey();if(!k||W.settings.reminder_ack===k)return "";
  const rep=k.endsWith("-10")?W.prev:W.cur;if(!rep)return "";const th=+rep.threshold,rows=rep.rows||[],ach=rows.filter(r=>r.kg>=th||r.spin_id),
  pend=ach.filter(r=>r.has_spun&&r.prize_type==="gift"&&r.gift_delivered_status==="pending"&&!r.voided).length,unspun=ach.filter(r=>!r.has_spun).length,near=rows.filter(r=>!r.spin_id&&r.kg<th).length;
  return `<div class="card" style="border-color:var(--pri)"><b>🎁 Nhắc chuẩn bị quà Vòng Quay (${k.endsWith("-10")?"chốt tháng trước":"giữa tháng, nước rút"})</b><div style="margin:6px 0">• Đã đạt mốc ${fmtQ(th)}: <b>${ach.length}</b> khách (chưa bấm quay: ${unspun} · quà chờ giao: ${pend})<br>• Sắp đạt (từ ${fmtQ(th*2/3)}): <b>${near}</b> khách, hãy nhắn nhắc mua thêm</div><div class="row"><button class="g" onclick="wAck()">Đã xem</button><button onclick="wOpen()">Mở danh sách</button></div></div>`}
async function wAck(){const k=remindKey();await run(()=>rpc("wheel_ack_reminder",{p_key:k}))}
function wOpen(){wmon=remindKey().endsWith("-10")?"prev":"cur";tab="wheel";render()}
async function wGift(id,dv){await run(()=>rpc("wheel_mark_delivered",{p_spin:id,p_delivered:dv}),dv?"Đã ghi nhận giao quà":"Đã bỏ ghi nhận")}
async function wVoid(id){if(wArm!==id){wArm=id;render();return}wArm=null;await run(()=>rpc("wheel_void_spin",{p_spin:id,p_reason:"Quản trị viên hủy lượt"}),"Đã hủy lượt quay")}
function wCalc(){const P=(W.prizes||[]);let sum=0,exp=0;P.forEach(p=>{const a=$("#wp_a"+p.id),pc=$("#wp_p"+p.id),v=$("#wp_v"+p.id);if(a&&a.checked){const x=+pc.value||0;sum+=x;exp+=x*(+v.value||0)/100}});
  const e=$("#wcalc");if(e){e.textContent="Tổng tỷ lệ: "+(Math.round(sum*100)/100)+"% "+(Math.abs(sum-100)<.01?"✓":"(phải bằng 100%)")+" · Chi phí kỳ vọng mỗi lượt quay: "+fmt(exp);e.className=Math.abs(sum-100)<.01?"mut":"low"}}
async function wSave(){const P=(W.prizes||[]).map(p=>({id:p.id,prize_name:$("#wp_n"+p.id).value.trim()||p.prize_name,prize_type:$("#wp_t"+p.id).value,value_vnd:+$("#wp_v"+p.id).value||0,probability_percent:+$("#wp_p"+p.id).value||0,is_active:!!$("#wp_a"+p.id).checked}));
  const S={enabled:!!$("#wc_en").checked,threshold_kg:+$("#wc_th").value||45,carry_days:Math.round(+$("#wc_cd").value||0),voucher_days:Math.round(+$("#wc_vd").value||30)};
  await run(()=>rpc("wheel_save_config",{p_settings:S,p_prizes:P}),"Đã lưu cấu hình vòng quay")}
function vWheel(){
  if(!W.ready)return `<div class="card"><b>🎡 Vòng quay tri ân</b><div class="mut" style="margin-top:6px">Chưa cài tính năng này trên máy chủ. Hãy chạy file schema_patch2.sql trong Supabase (SQL Editor), rồi tải lại trang.</div></div>`;
  const st=W.settings,th=+st.threshold_kg,rep=W[wmon],rows=rep?rep.rows:[],ach=rows.filter(r=>r.kg>=th||r.spin_id),near=rows.filter(r=>!r.spin_id&&r.kg<th);
  const pend={};ach.filter(r=>r.has_spun&&r.prize_type==="gift"&&r.gift_delivered_status==="pending"&&!r.voided).forEach(r=>{pend[r.prize_name]=(pend[r.prize_name]||0)+1});
  const gifts=(W.prizes||[]).filter(p=>p.is_active&&p.prize_type==="gift"),P=W.prizes||[];
  const exp=gifts.map(g=>`${esc(g.prize_name)}: ~${(near.length*g.probability_percent/100).toFixed(1)}`).join(" · ");
  const tel=p=>p?`<a href="tel:${esc(p)}">📞 ${esc(p)}</a>`:"";
  return `<h3 style="margin:4px 0 10px">🎡 Vòng quay tri ân</h3>
  <div class="row" style="margin-bottom:8px"><button class="${wmon==="cur"?"":"g"}" onclick="wmon='cur';render()">Tháng này (${vnMonth().slice(5)}/${vnMonth().slice(0,4)})</button><button class="${wmon==="prev"?"":"g"}" onclick="wmon='prev';render()">Tháng trước (${vnPrev().slice(5)}/${vnPrev().slice(0,4)})</button></div>
  <div class="card"><b>✅ Đã đạt mốc ${fmtQ(th)} (${ach.length})</b>${ach.map(r=>`<div class="item" style="align-items:flex-start"><div><b>${esc(r.name)}</b>${r.has_account?"":` <span class="low">· chưa có tài khoản</span>`}<div class="mut">${tel(r.phone)} · ${fmtQ(r.kg)}</div><div>${r.voided?`<span class="low">Đã hủy lượt</span>`:r.has_spun?`Đã quay trúng: <b>${esc(r.prize_name)}</b>`:`<span class="mut">Chưa bấm quay</span>`}</div></div><div class="f0" style="display:flex;flex-direction:column;gap:6px">${r.has_spun&&!r.voided&&r.prize_type==="gift"?`<button class="${r.gift_delivered_status==="delivered"?"":"g"}" style="padding:6px 10px;font-size:13px" onclick="wGift(${r.spin_id},${r.gift_delivered_status==="delivered"?"false":"true"})">${r.gift_delivered_status==="delivered"?"✓ Đã giao":"Chưa giao"}</button>`:r.has_spun&&!r.voided?`<span class="mut" style="font-size:12px">Voucher</span>`:""}${r.has_spun&&!r.voided?`<button class="${wArm===r.spin_id?"d":"g"}" style="padding:6px 10px;font-size:13px" onclick="wVoid(${r.spin_id})">${wArm===r.spin_id?"Chắc chắn?":"Hủy lượt"}</button>`:""}</div></div>`).join("")||`<div class="mut" style="margin-top:6px">Chưa có khách nào</div>`}</div>
  <div class="card"><b>⏳ Sắp đạt mốc (từ ${fmtQ(th*2/3)} đến dưới ${fmtQ(th)}) (${near.length})</b>${near.map(r=>`<div class="item"><div><b>${esc(r.name)}</b><div class="mut">${tel(r.phone)}${r.has_account?"":" · chưa có tài khoản"}</div></div><div class="r"><b>${fmtQ(r.kg)}</b><div class="mut">còn ${fmtQ(Math.max(0,th-r.kg))}</div></div></div>`).join("")||`<div class="mut" style="margin-top:6px">Chưa có</div>`}</div>
  <div class="card"><b>📦 Dự trù quà hiện vật</b><div class="mut" style="margin-top:6px">Quà chờ giao: ${Object.keys(pend).length?Object.entries(pend).map(([k,v])=>esc(k)+" × "+v).join(" · "):"không có"}<br>Nếu toàn bộ nhóm sắp đạt cũng đạt mốc (kỳ vọng theo tỷ lệ): ${exp||"không có quà hiện vật"}</div></div>
  <div class="card"><b>⚙️ Cấu hình vòng quay</b>
  <label class="row" style="gap:10px;justify-content:flex-start;margin:8px 0"><input id="wc_en" type="checkbox" style="width:22px;height:22px;margin:0;flex:0 0 auto" ${st.enabled?"checked":""}><span>Bật sự kiện vòng quay</span></label>
  <div class="grid"><div><div class="mut">Mốc kích hoạt (kg)</div><input id="wc_th" type="number" step="any" value="${st.threshold_kg}"></div><div><div class="mut">Giữ lượt đến ngày … tháng sau</div><input id="wc_cd" type="number" value="${st.carry_days}"></div></div>
  <div class="mut">Hạn voucher (ngày)</div><input id="wc_vd" type="number" value="${st.voucher_days}">
  <b>6 ô giải thưởng</b>${P.map(p=>`<div class="card" style="margin:8px 0;padding:8px"><input id="wp_n${p.id}" placeholder="Tên quà" value="${esc(p.prize_name)}" style="margin-bottom:6px"><div class="row"><select id="wp_t${p.id}"><option value="voucher" ${p.prize_type==="voucher"?"selected":""}>Voucher</option><option value="gift" ${p.prize_type==="gift"?"selected":""}>Quà hiện vật</option></select><input id="wp_v${p.id}" type="number" placeholder="Giá trị ₫" value="${p.value_vnd}" oninput="wCalc()"><input id="wp_p${p.id}" type="number" step="any" placeholder="% trúng" value="${p.probability_percent}" oninput="wCalc()"></div><label class="row" style="gap:8px;justify-content:flex-start;margin-top:6px"><input id="wp_a${p.id}" type="checkbox" style="width:20px;height:20px;margin:0;flex:0 0 auto" ${p.is_active?"checked":""} onchange="wCalc()"><span class="mut">Đang bật</span></label></div>`).join("")}
  <div id="wcalc" class="mut" style="margin-bottom:8px"></div><button style="width:100%" onclick="wSave()">Lưu cấu hình</button><div class="mut" style="margin-top:6px">Với quà hiện vật, "Giá trị" là giá vốn ước tính của quà để tính chi phí kỳ vọng.</div></div>`}


render();
initOnline();
