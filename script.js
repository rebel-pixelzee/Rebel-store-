// REBELY STORE — edit the settings below before publishing.
const STORE_CONFIG = {
  // Replace with your own UPI ID, for example: yourname@okaxis
  upiId: "prince8743@fam",
  payeeName: "Rebely Store",
  currency: "INR",
  // Optional: add your own support link. Leave blank until configured.
  supportUrl: ""
};

// Edit products here. Prices are sample values in INR.
const products = [
  {id:1,name:"Midnight Aura PFP",category:"pfp",label:"PFP COLLECTION",price:49,description:"A moody anime-inspired profile picture pack.",art:"AURA",bg:"linear-gradient(145deg,#5d267d,#140c25)"},
  {id:2,name:"Violet Dream CC",category:"cc",label:"COLOR CORRECTION",price:79,description:"A violet-toned colour grade for your edits.",art:"VIOLET",bg:"linear-gradient(145deg,#8b4bb8,#25113d)"},
  {id:3,name:"Impact Shake Vol. 01",category:"shake",label:"SHAKE PRESET",price:99,description:"A punchy shake preset pack for energetic cuts.",art:"IMPACT",bg:"linear-gradient(145deg,#4d287f,#120d28)"},
  {id:4,name:"AMV Starter Kit",category:"amv",label:"AMV ASSETS",price:149,description:"A starter collection of original editing assets.",art:"AMV KIT",bg:"linear-gradient(145deg,#9c4eaa,#261033)"},
  {id:5,name:"Neon Eyes PFP Set",category:"pfp",label:"PFP COLLECTION",price:59,description:"A coordinated set of neon-inspired PFP designs.",art:"NEON",bg:"linear-gradient(145deg,#5329a0,#120b2c)"},
  {id:6,name:"Cinematic Purple CC",category:"cc",label:"COLOR CORRECTION",price:89,description:"A cinematic purple look for anime footage.",art:"CINEMA",bg:"linear-gradient(145deg,#632d9c,#170b2a)"},
  {id:7,name:"Velocity Shake Pack",category:"shake",label:"SHAKE PRESET",price:119,description:"Movement-focused presets for fast transitions.",art:"VELOCITY",bg:"linear-gradient(145deg,#782c9a,#1a0c2d)"},
  {id:8,name:"Overlay Essentials",category:"amv",label:"AMV ASSETS",price:129,description:"Decorative overlays for your next edit.",art:"OVERLAY",bg:"linear-gradient(145deg,#543080,#110c24)"}
];

let cart = [];
let activeFilter = "all";
const $ = (id) => document.getElementById(id);
const money = (n) => new Intl.NumberFormat("en-IN",{style:"currency",currency:"INR",maximumFractionDigits:0}).format(n);

function renderProducts(){
  const query = $("searchInput").value.trim().toLowerCase();
  const visible = products.filter(p => (activeFilter==="all" || p.category===activeFilter) &&
    (p.name.toLowerCase().includes(query) || p.description.toLowerCase().includes(query) || p.label.toLowerCase().includes(query)));
  $("productGrid").innerHTML = visible.map(p => `
    <article class="product-card">
      <div class="product-art" style="--artbg:${p.bg}">
        <span class="art-index">REBEL / 0${p.id}</span><span class="art-word">${p.art}</span><span class="art-type">DIGITAL DROP</span>
      </div>
      <div class="product-info">
        <div class="product-category">${p.label}</div><h3>${p.name}</h3><p>${p.description}</p>
        <div class="product-bottom"><span class="price">${money(p.price)}</span><button class="add-button" data-add="${p.id}">＋ Add</button></div>
      </div>
    </article>`).join("");
  $("emptyState").hidden = visible.length !== 0;
}

function addToCart(id){
  const product = products.find(p=>p.id===id);
  if(!product) return;
  const existing = cart.find(item=>item.id===id);
  if(existing) existing.qty++;
  else cart.push({...product,qty:1});
  renderCart(); toast(`${product.name} added to your bag.`);
}
function renderCart(){
  const count = cart.reduce((sum,p)=>sum+p.qty,0);
  const total = cart.reduce((sum,p)=>sum+p.price*p.qty,0);
  $("cartCount").textContent=count;$("drawerCount").textContent=`(${count})`;$("cartTotal").textContent=money(total);$("modalTotal").textContent=money(total);
  $("cartItems").innerHTML = cart.length ? cart.map(p=>`
    <div class="cart-row"><div class="cart-thumb">${p.art.slice(0,3)}</div><div class="cart-row-info"><strong>${p.name}</strong><small>${money(p.price)} · Qty ${p.qty}</small></div><button class="remove-item" data-remove="${p.id}" aria-label="Remove ${p.name}">✕</button></div>`).join("") : '<p class="tiny-note">Your bag is empty. Find something for your next edit.</p>';
}
function openCart(){ $("cartDrawer").classList.add("open");$("backdrop").classList.add("show");$("cartDrawer").setAttribute("aria-hidden","false"); }
function closeCart(){ $("cartDrawer").classList.remove("open");$("backdrop").classList.remove("show");$("cartDrawer").setAttribute("aria-hidden","true"); }
function toast(message){const el=$("toast");el.textContent=message;el.classList.add("show");clearTimeout(toast.timer);toast.timer=setTimeout(()=>el.classList.remove("show"),2400);}
function orderText(){
  const name=$("customerName").value.trim(),contact=$("customerContact").value.trim();
  const lines=cart.map(p=>`- ${p.name} x${p.qty}: ${money(p.price*p.qty)}`).join("\n");
  const total=cart.reduce((s,p)=>s+p.price*p.qty,0);
  return `REBELY STORE — ORDER REQUEST\nName: ${name}\nContact: ${contact}\n\n${lines}\n\nTotal: ${money(total)}\nPlease confirm my order after checking payment.`;
}
function showCheckout(){if(!cart.length){toast("Your bag is empty.");return;}closeCart();$("checkoutModal").classList.add("show");}
function hideCheckout(){$("checkoutModal").classList.remove("show");}
function copyText(text){if(navigator.clipboard?.writeText){navigator.clipboard.writeText(text).then(()=>toast("Order details copied.")).catch(()=>toast("Copy unavailable. Please select and copy manually."));}else{toast("Clipboard unavailable in this browser.");}}

$("productGrid").addEventListener("click",e=>{const btn=e.target.closest("[data-add]");if(btn)addToCart(Number(btn.dataset.add));});
$("cartItems").addEventListener("click",e=>{const btn=e.target.closest("[data-remove]");if(btn){cart=cart.filter(p=>p.id!==Number(btn.dataset.remove));renderCart();}});
$("filters").addEventListener("click",e=>{const btn=e.target.closest("[data-filter]");if(!btn)return;activeFilter=btn.dataset.filter;document.querySelectorAll(".filter").forEach(b=>b.classList.toggle("active",b===btn));renderProducts();});
$("searchInput").addEventListener("input",renderProducts);
$("cartOpen").addEventListener("click",openCart);$("cartClose").addEventListener("click",closeCart);$("backdrop").addEventListener("click",closeCart);
$("checkoutButton").addEventListener("click",showCheckout);$("modalClose").addEventListener("click",hideCheckout);
$("checkoutModal").addEventListener("click",e=>{if(e.target===$("checkoutModal"))hideCheckout();});
$("copyOrder").addEventListener("click",()=>{if(!$("customerName").value.trim()||!$("customerContact").value.trim()){toast("Please enter your name and contact.");return;}copyText(orderText());});
$("payButton").addEventListener("click",()=>{
  if(!$("customerName").value.trim()||!$("customerContact").value.trim()){toast("Please enter your name and contact.");return;}
  if(!cart.length){toast("Your bag is empty.");hideCheckout();return;}
  if(!STORE_CONFIG.upiId || STORE_CONFIG.upiId.includes("YOUR-UPI-ID")){toast("Store owner: add your UPI ID in script.js first.");return;}
  const total=cart.reduce((s,p)=>s+p.price*p.qty,0);
  const params=new URLSearchParams({pa:STORE_CONFIG.upiId,pn:STORE_CONFIG.payeeName,am:total.toFixed(2),cu:"INR",tn:"Rebely Store order"});
  copyText(orderText());
  window.location.href=`upi://pay?${params.toString()}`;
});
$("year").textContent=new Date().getFullYear();
renderProducts();renderCart();
