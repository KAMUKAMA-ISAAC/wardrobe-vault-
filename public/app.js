const $=id=>document.getElementById(id);
const number=new Intl.NumberFormat("en-UG");
const price=n=>"UGX "+number.format(n);
let catalog=[];
let loaded=false,offersEnabled=false;
const make=(tag,txt,cls)=>{const el=document.createElement(tag);if(txt!==undefined)el.textContent=txt;if(cls)el.className=cls;return el;};
function openDialog(title,contents){
  $("dialogTitle").textContent=title;
  $("dialogBody").replaceChildren(...contents);
  if(!$("detailsDialog").open)$("detailsDialog").showModal();
}
$("closeDialog").addEventListener("click",()=>$("detailsDialog").close());
$("accountButton").addEventListener("click",()=>location.assign("/account.html"));
$("sellButton").addEventListener("click",()=>location.assign("/account.html"));
function safeImage(value){if(typeof value==="string"&&/^\/api\/photo\?id=[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(value))return value;try{const u=new URL(value);return u.protocol==="https:"&&u.username===""&&u.password===""?u.href:null;}catch{return null}}
function image(item,cls){const src=safeImage(item.imageUrl);if(!src)return null;const img=make("img");img.src=src;img.alt=item.title;img.loading="lazy";img.className=cls||"";return img}
function showPiece(item){
 const content=[];const img=image(item,"detail-img");if(img)content.push(img);
 content.push(make("p",item.story||""));
 const dl=make("dl",undefined,"detail-list");
 for(const [name,value] of [["Seller",item.seller],["Designer",item.designer],["Size",item.size],["Condition",item.condition],["Price",price(item.price)]]){
 if(value){const row=make("div");row.append(make("dt",name),make("dd",value));dl.append(row);}
 }
 content.push(dl);if(offersEnabled){const button=make("a","Make an offer","button");button.href="/account.html?offer="+encodeURIComponent(item.id);content.push(button,make("p","Delivery is calculated separately."));}else{content.push(make("p","Offers and checkout are not open yet."));}
 openDialog(item.title,content);
}
function render(){
 if(!loaded)return;
 const query=$("search").value.trim().toLowerCase();
 const sort=$("sort").value;
 let result=catalog.filter(i=>[i.title,i.designer,i.seller,i.size].some(v=>String(v??"").toLowerCase().includes(query)));
 if(sort==="low")result.sort((a,b)=>a.price-b.price);
 if(sort==="high")result.sort((a,b)=>b.price-a.price);
 $("count").textContent=result.length+(result.length===1?" piece":" pieces");
 $("catalogStatus").textContent=result.length?"":catalog.length?"No pieces match your search.":"No pieces are available yet. New pieces will appear here once approved.";
 $("items").replaceChildren(...result.map(item=>{
   const card=make("article",undefined,"piece");
   const btn=make("button");btn.type="button";btn.addEventListener("click",()=>showPiece(item));
   const media=make("div",undefined,"piece-media");const img=image(item);
   if(img)media.append(img);else media.textContent="Photography pending";
   btn.append(media,make("h3",item.title,"piece-name"),make("p",[item.designer,item.size,item.seller].filter(Boolean).join(" · "),"piece-meta"),make("p",price(item.price),"piece-price"),make("span","View piece","piece-cta"));
   card.append(btn);return card;
 }));
}
$("search").addEventListener("input",render);$("sort").addEventListener("change",render);
$("year").textContent=String(new Date().getFullYear());
try{
 const response=await fetch("/api/catalog",{headers:{Accept:"application/json"},cache:"no-store"});
 if(!response.ok)throw new Error("unavailable");
 const body=await response.json();
 if(!Array.isArray(body.items))throw new Error("bad response");
 offersEnabled=body.offersEnabled===true;
 catalog=body.items.filter(x=>x&&typeof x.title==="string"&&Number.isSafeInteger(x.price)&&x.price>0);loaded=true;render();
}catch{
 $("catalogStatus").textContent="The collection is not connected yet. Approved pieces will appear here once the marketplace opens.";
 $("search").disabled=true;$("sort").disabled=true;
}
