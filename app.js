import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { SUPABASE_URL, SUPABASE_ANON_KEY, UPI_ID, PAYEE_NAME } from "./config.js";
const $=id=>document.getElementById(id), money=n=>"₹"+Number(n).toLocaleString("en-IN");
const configured=!SUPABASE_URL.includes("YOUR-PROJECT")&&!SUPABASE_ANON_KEY.includes("YOUR_SUPABASE");
const supabase=configured?createClient(SUPABASE_URL,SUPABASE_ANON_KEY):null;
let products=[],cart=[],currentOrder=null,category="all";
function toast(s){$("toast").textContent=s;$("toast").style.display="block";clearTimeout(toast.t);toast.t=setTimeout(()=>$("toast").style.display="none",2500)}
function modal(id,on=true){$(id).classList.toggle("show",on)}
async function loadProducts(){
  if(!supabase){$("storeMessage").textContent="Store setup needed: add your Supabase URL and anon key in config.js.";return}
  const {data,error}=await supabase.from("products").select("id,name,category,description,price,image_url,active").eq("active",true).order("created_at",{ascending:false});
  if(error){$("storeMessage").textContent="Could not load products. Check Supabase setup and database SQL.";console.error(error);return}
  products=data||[];$("storeMessage").textContent=products.length?"":"New digital drops are coming soon.";render();
}
function render(){const q=$("search").value.toLowerCase();const list=products.filter(p=>(category==="all"||p.category===category)&&(p.name+" "+p.description).toLowerCase().includes(q));$("products").innerHTML=list.map(p=>`<article class="product-card"><div class="product-preview">${p.image_url?`<img src="${escapeHtml(p.image_url)}" alt="">`:''}<small>REBELY / DROP</small><strong>${escapeHtml(p.name.split(" ").slice(0,2).join(" ").toUpperCase())}</strong></div><div class="product-info"><span class="tag">${escapeHtml(p.category.toUpperCase())} COLLECTION</span><h3>${escapeHtml(p.name)}</h3><p>${escapeHtml(p.description)}</p><div class="product-bottom"><b>${money(p.price)}</b><button class="add" data-add="${p.id}">＋ Add</button></div></div></article>`).join("")||"<p class='muted'>No matching products yet.</p>";}
function escapeHtml(v){return String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function cartTotal(){return cart.reduce((s,p)=>s+p.price*p.qty,0)}
function renderCart(){$("bagCount").textContent=cart.reduce((s,p)=>s+p.qty,0);$("cartTotal").textContent=money(cartTotal());$("cartLines").innerHTML=cart.length?cart.map(p=>`<div class="cart-line"><span>${escapeHtml(p.name)} × ${p.qty}</span><b>${money(p.price*p.qty)}</b><button class="outline" data-remove="${p.id}">×</button></div>`).join(""):"<p class='muted'>Your bag is empty.</p>";}
$("products").addEventListener("click",e=>{const b=e.target.closest("[data-add]");if(!b)return;const p=products.find(x=>x.id===b.dataset.add);if(!p)return;const old=cart.find(x=>x.id===p.id);old?old.qty++:cart.push({...p,qty:1});renderCart();toast("Added to your bag.");});
$("cartLines").addEventListener("click",e=>{const b=e.target.closest("[data-remove]");if(!b)return;cart=cart.filter(p=>p.id!==b.dataset.remove);renderCart()});
$("filters").addEventListener("click",e=>{const b=e.target.closest("[data-cat]");if(!b)return;category=b.dataset.cat;document.querySelectorAll("[data-cat]").forEach(x=>x.classList.toggle("active",x===b));render()});$("search").addEventListener("input",render);
$("bagButton").onclick=()=>{$("cartDrawer").classList.add("open");$("shade").classList.add("show")};function closeBag(){$("cartDrawer").classList.remove("open");$("shade").classList.remove("show")}$("closeBag").onclick=closeBag;$("shade").onclick=closeBag;
$("checkoutButton").onclick=()=>{if(!cart.length)return toast("Your bag is empty.");if(!supabase)return toast("Store backend is not configured yet.");closeBag();$("checkoutTotal").textContent="Order total: "+money(cartTotal());modal("checkoutModal")};
$("placeOrder").onclick=async()=>{
 const name=$("customerName").value.trim(),contact=$("customerContact").value.trim();
 if(!name||!contact)return toast("Please enter your name and contact.");
 $("placeOrder").disabled=true;$("placeOrder").textContent="Creating order...";
 const items=cart.map(p=>({product_id:p.id,quantity:p.qty}));
 const {data,error}=await supabase.rpc("place_order",{p_customer_name:name,p_contact:contact,p_items:items});
 $("placeOrder").disabled=false;$("placeOrder").textContent="Create order request";
 if(error){$("orderFeedback").textContent="Could not create order: "+error.message;return}
 currentOrder={id:data,amount:cartTotal()};cart=[];renderCart();modal("checkoutModal",false);$("orderReference").textContent=data;modal("orderModal");
};
$("payUpi").onclick=()=>{if(!currentOrder)return;if(!UPI_ID||UPI_ID.includes("YOUR-UPI"))return toast("Store owner has not configured UPI yet.");location.href=`upi://pay?pa=${encodeURIComponent(UPI_ID)}&pn=${encodeURIComponent(PAYEE_NAME)}&am=${currentOrder.amount.toFixed(2)}&cu=INR&tn=${encodeURIComponent("Rebely "+currentOrder.id)}`};
$("copyReference").onclick=()=>navigator.clipboard?.writeText(currentOrder?.id||"").then(()=>toast("Reference copied."));
document.querySelectorAll("[data-close]").forEach(b=>b.onclick=()=>modal(b.dataset.close,false));
if(!configured){$("storeMessage").textContent="Backend setup required. Follow README.md to connect Supabase."; }else loadProducts();
