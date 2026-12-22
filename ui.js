// ===== Lớp giao diện (chỉ trang trí DOM sau mỗi lần app.js vẽ lại, không chứa nghiệp vụ) =====
(function(){
const P={
 shop:'<path d="M6 7h12l1 14H5L6 7z"/><path d="M9 7a3 3 0 0 1 6 0"/>',
 sell:'<circle cx="9" cy="20" r="1.4"/><circle cx="18" cy="20" r="1.4"/><path d="M2 3h3l3 12h11l2.5-8H6"/>',
 prod:'<path d="M12 3l9 4.5v9L12 21l-9-4.5v-9L12 3z"/><path d="M3 7.5l9 4.5 9-4.5M12 12v9"/>',
 cust:'<circle cx="9" cy="8" r="4"/><path d="M2 21a7 7 0 0 1 14 0M16 4.5a4 4 0 0 1 0 7M18 14.5a7 7 0 0 1 4 6.5"/>',
 debt:'<rect x="2" y="5" width="20" height="14" rx="2.5"/><path d="M2 10h20M6 15h4"/>',
 cash:'<rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="3"/><path d="M6 12h.01M18 12h.01"/>',
 rep:'<path d="M4 20V11M10 20V4M16 20v-6M22 20H2"/>',
 appr:'<circle cx="12" cy="12" r="9"/><path d="M8 12.5l3 3 5-6"/>',
 wheel:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2"/><path d="M12 3v7M12 14v7M3 12h7M14 12h7"/>',
 users:'<path d="M12 3l8 3v6c0 4.5-3.2 7.6-8 9-4.8-1.4-8-4.5-8-9V6l8-3z"/><circle cx="12" cy="10" r="2.5"/><path d="M8 16.5a4.5 4.5 0 0 1 8 0"/>',
 myord:'<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 3h6v3H9zM9 11h6M9 15h6"/>',
 set:'<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>'
};
const nav=document.getElementById("nav"),app=document.getElementById("app");
const q=(s,r)=>(r||document).querySelector(s),qa=(s,r)=>[...(r||document).querySelectorAll(s)];
function el(tag,cls,kids){const e=document.createElement(tag);if(cls)e.className=cls;(kids||[]).forEach(k=>{if(k!=null)e.append(k)});return e}

// ----- Thanh điều hướng -----
function decoNav(){
  qa("button",nav).forEach(b=>{
    if(q("svg",b))return;
    const k=((b.getAttribute("onclick")||"").match(/go\('(\w+)'\)/)||[])[1];if(!P[k])return;
    const br=q("br",b);if(!br||!br.nextSibling)return;
    const m=br.nextSibling.textContent.match(/^(.*?)(?:\s*🔴(\d+))?$/);
    b.innerHTML=`<svg viewBox="0 0 24 24" aria-hidden="true">${P[k]}</svg><span class="nl"></span>`;
    b.lastChild.textContent=m?m[1]:"";
    if(m&&m[2]){const n=el("i","nb",[m[2]]);b.append(n)}
    b.dataset.k=k;
  });
  const on=q("button.on",nav);
  document.body.dataset.tab=on?on.dataset.k||"":"";
  if(on){on.setAttribute("aria-current","page");
    const a=on.offsetLeft,z=a+on.offsetWidth;
    if(a<nav.scrollLeft||z>nav.scrollLeft+nav.clientWidth)nav.scrollLeft=a-(nav.clientWidth-on.offsetWidth)/2}
}
// Vuốt ngang trên thanh điều hướng chỉ để cuộn, không đổi tab
["touchstart","touchend"].forEach(t=>nav.addEventListener(t,e=>e.stopPropagation(),{passive:true}));

// ----- Danh sách -> bảng (PC) / thẻ (điện thoại) -----
const cell=(label,cls,kids)=>{const c=el("div","td "+(cls||""),kids);c.dataset.label=label;return c};
const head=cols=>el("div","thead",cols.map(([t,c])=>el("div","th "+(c||""),[t])));
function table(card,kind,cols,rows){card.classList.add("tbl","tbl-"+kind);if(rows.length)rows[0].before(head(cols))}
function row(item,cells){item.classList.add("tr");item.replaceChildren(...cells)}

function prodRow(item){
  const [info,act]=item.children;if(!info||!act)return false;
  const name=q(":scope>b",info),sku=q(":scope>span",info),d=q(":scope>div",info);if(!name||!d)return false;
  const stock=q("span",d),m=d.textContent.match(/^Vốn (.+?)\/kg · Bán (.+?)\/kg(?: · (\d+) giá riêng)? · Tồn /);
  if(!m||!stock)return false;
  stock.classList.add("pill",stock.classList.contains("low")?"pill-bad":"pill-ok");
  row(item,[cell("Sản phẩm","main",[name,sku,m[3]?el("div","mut",[m[3]+" giá riêng"]):null]),
    cell("Giá vốn/kg","num",[m[1]]),cell("Giá bán/kg","num strong",[m[2]]),cell("Tồn kho","mid",[stock]),cell("","act",[act])]);
  return true;
}
function orderRowUi(item){
  const [info,right]=item.children;if(!info||!right)return false;
  const name=q(":scope>b",info),tags=qa(":scope>.tag",info),total=q(":scope>b",right),btns=q(":scope>div",right);
  if(!name||tags.length<2||!total||!btns)return false;
  row(item,[cell("Đơn hàng","main",[name," ",tags[0]]),cell("Chi tiết","wide",qa(":scope>div",info)),
    cell("Thanh toán","mid",[tags[1]]),cell("Tổng tiền","num strong",[total]),cell("","act",[btns])]);
  return true;
}
function userRow(item){
  const [info,act]=item.children;if(!info||!act)return false;
  const name=q(":scope>b",info),tags=qa(":scope>.tag",info),d=q(":scope>div",info);if(!name||tags.length<2||!d)return false;
  const t=d.textContent,i=t.indexOf(" · ");if(i<0)return false;
  tags[1].classList.add("pill",tags[1].textContent==="Khóa"?"pill-bad":"pill-ok");
  row(item,[cell("Tài khoản","main",[name,el("div","mut",[t.slice(0,i)])]),cell("Vai trò","mid",[tags[0]]),
    cell("Quyền","",[t.slice(i+3)]),cell("Trạng thái","mid",[tags[1]]),cell("","act",[act])]);
  return true;
}
const T={
  prod:[["Sản phẩm"],["Giá vốn/kg","num"],["Giá bán/kg","num"],["Tồn kho","mid"],["Thao tác","act"]],
  order:[["Đơn hàng"],["Chi tiết"],["Thanh toán","mid"],["Tổng tiền","num"],["Thao tác","act"]],
  user:[["Tài khoản"],["Vai trò","mid"],["Quyền"],["Trạng thái","mid"],["Thao tác","act"]]
};
function tables(tab){
  qa(":scope>.card",app).forEach(card=>{
    let kind=null,fn=null;
    if(tab==="prod"&&q(':scope>.item [onclick*="edit=D().products"]',card)){kind="prod";fn=prodRow}
    else if(tab==="rep"&&q(':scope>.item [onclick^="rcptOpen("]',card)){kind="order";fn=orderRowUi}
    else if(tab==="users"&&q(':scope>.item [onclick^="uPw="]',card)){kind="user";fn=userRow}
    if(!fn)return;
    const rows=qa(":scope>.item",card).filter(fn);
    table(card,kind,T[kind],rows);
  });
  if(tab==="debt"){
    const cards=qa(':scope>.card',app).filter(c=>q(':scope>.item[onclick^="payFor="]',c));
    cards.forEach(c=>{
      c.classList.add("drow");
      const item=c.firstElementChild,[info,amt]=item.children,name=info&&q(":scope>b",info),d=info&&q(":scope>div",info);
      if(!name||!amt)return;
      amt.classList.add("amt");
      row(item,[cell("Khách hàng","main",[name]),cell("Liên hệ","wide",[d]),cell("Công nợ","num strong",[amt])]);
    });
    if(cards.length)cards[0].before(head([["Khách hàng"],["Liên hệ"],["Công nợ","num"]]));
  }
}

// ----- Màn hình bán hàng -----
let cartTop=0;
function sell(){
  const s=q(":scope>#q",app),list=s&&s.nextElementSibling,cart=list&&list.nextElementSibling;
  if(!cart)return;
  s.setAttribute("aria-label","Tìm sản phẩm");
  list.classList.add("pgrid");cart.classList.add("cart");
  const pay=q(':scope>.row:last-child',cart);if(pay)pay.classList.add("payrow");
  cart.scrollTop=cartTop;cart.addEventListener("scroll",()=>{cartTop=cart.scrollTop},{passive:true});
}
function decoApp(){
  const tab=document.body.dataset.tab;
  if(tab==="sell")sell();else tables(tab);
  // Khung nhập liệu (thêm/sửa) gọn ở giữa trên màn hình rộng
  qa(":scope>.card",app).forEach(c=>{if(["prod","cust","users"].includes(tab)&&q("input,select",c)&&!q(":scope>.item",c)&&!q(":scope>.card",c))c.classList.add("form")});
}

// ----- Trang đăng nhập -----
function decoLogin(){
  const img=q("#login img");
  if(img&&!img.dataset.ui){img.dataset.ui="1";img.src="logo.png";img.removeAttribute("style")}
}
let seen=null;
function watchLogin(){
  const L=document.getElementById("login");
  if(L&&L!==seen){seen=L;new MutationObserver(decoLogin).observe(L,{childList:true})}
  if(L)decoLogin();
}

function all(){decoNav();decoApp();watchLogin()}
// app.js gán lại innerHTML của #app sau #nav trong cùng một lượt vẽ
const mo=new MutationObserver(recs=>{if(recs.some(r=>r.addedNodes.length)){all();mo.takeRecords()}}); // bỏ qua thay đổi do chính lớp này tạo ra
mo.observe(app,{childList:true});
new MutationObserver(watchLogin).observe(document.body,{childList:true});
all();
})();
