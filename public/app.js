import {fetchPublicCatalog} from "./catalog-request.mjs?v=1";
import {mountPasswordVisibility} from "./password-visibility.mjs?v=1";
import {verifiedName} from "./verification.mjs";
import {uiIcon} from "./ui-icons.mjs?v=refined1";
import {storefrontDestination,storefrontHref,pieceHref,listingIds,validListingId,collectionPreview} from "./storefront-route.mjs?v=gallery1";
const $=id=>document.getElementById(id),number=new Intl.NumberFormat("en-UG"),price=n=>"UGX "+number.format(n);
let galleryNextOffset=null;
let vault={configured:false,granted:false,unlocked:false,expiresAt:null},vaultExpiryTimer;let catalog=[],loaded=false,offersEnabled=false,privateAccess=false,shopAuth=null,serverSaved=[],following=[],selfId="",selectedSeller="";
const routeParams=new URLSearchParams(location.search),destination=storefrontDestination(location.search),focused=!["home","seller","collection"].includes(destination);
const focusTitle={piece:"Piece",saved:"Saved pieces",bag:"Your bag",recent:"Recently viewed",private:"The Private Vault",collection:"The collection"};
if(destination!=="home"){
 document.body.dataset.storefrontView=destination;
 for(const node of document.querySelectorAll("main > .hero,main > .concierge-section,main > #sell"))node.hidden=true;
 document.querySelector(".navlinks a[href='#collection']").href="/?view=collection";
 if(focused){$("collection").hidden=true;$("focusedStorefront").hidden=false;$("focusedTitle").textContent=focusTitle[destination];$("focusedBack").href=storefrontHref(routeParams.get("from"));const from=routeParams.get("from");if(["saved","bag","recent","collection"].includes(from))$("focusedBack").textContent="Back to "+({saved:"saved pieces",bag:"bag",recent:"recently viewed",collection:"collection"}[from]);document.querySelector(".skip").href="#focusedStorefront";}
 else if(destination==="seller"){$("sellerBack").hidden=false;}else{$("galleryBack").hidden=false;$("entireCollection").hidden=true;document.querySelector(".collection .section-heading h2").setAttribute("aria-level","1");}
 document.title=(focusTitle[destination]||"Seller’s wardrobe")+" — Wardrobe Vault";
}
const make=(tag,txt,cls)=>{const e=document.createElement(tag);if(txt!==undefined)e.textContent=txt;if(cls)e.className=cls;return e;};
const button=(title,fn,cls="secondary-action")=>{const b=make("button",title,cls);b.type="button";b.addEventListener("click",async()=>{if(b.disabled)return;b.disabled=true;try{await fn();}catch(e){const notice=make("p",e.message||"Please try again.","dialog-status");b.after(notice);setTimeout(()=>notice.remove(),4000);}finally{b.disabled=false;}});return b;};
const link=(title,href,cls="button")=>{const a=make("a",title,cls);a.href=href;return a;};
function withIcon(control,icon){control.prepend(uiIcon(icon));control.classList.add("icon-control");return control;}
for(const [id,icon] of [["savedButton","heart"],["bagButton","bag"],["followingButton","people"],["recentButton","clock"],["privateButton","lock"]])withIcon($(id),icon);
document.querySelector(".collection-search-field")?.prepend(uiIcon("search"));
function local(key){try{const v=JSON.parse(localStorage.getItem("wv:"+key)||"[]");return Array.isArray(v)?v.filter(x=>typeof x==="string"):[];}catch{return [];}}
function store(key,ids){try{localStorage.setItem("wv:"+key,JSON.stringify(ids.slice(0,100)));}catch{}}
function saved(kind){return shopAuth?serverSaved.filter(x=>x.kind===kind).map(x=>x.listing_id):local(kind);}
async function authHeaders(){if(!shopAuth)return {};const token=await shopAuth.token();return token?{Authorization:"Bearer "+token}:{};}
async function api(data){const auth=await authHeaders();if(!auth.Authorization)throw new Error("Sign in to continue.");const r=await fetch("/api/community",{method:data?"POST":"GET",headers:{...auth,...(data?{"Content-Type":"application/json"}:{})},body:data?JSON.stringify(data):undefined,cache:"no-store"});const body=await r.json();if(!r.ok)throw new Error(body.error||"Please try again.");return body;}
async function sync(){let administrator=false;if(shopAuth){try{const d=await api();serverSaved=d.saved;following=d.following;selfId=d.selfId||"";administrator=d.isAdmin===true;}catch{shopAuth=null;}}$("homeAdminLink").hidden=!administrator;updateCounts();}
function updateCounts(){$("savedCount").textContent=saved("wishlist").length?"("+saved("wishlist").length+")":"";$("bagCount").textContent=saved("bag").length?"("+saved("bag").length+")":"";}
async function toggleSaved(item,kind){await sessionReady;const ids=saved(kind),enabled=!ids.includes(item.id);if(shopAuth){await api({action:"save",listingId:item.id,kind,enabled});await sync();}else{store(kind,enabled?[item.id,...ids]:ids.filter(id=>id!==item.id));updateCounts();}updateSaveControls();}
function updateSaveControls(){const ids=new Set(saved("wishlist"));for(const b of $("items").querySelectorAll("[data-save-id]")){const active=ids.has(b.dataset.saveId);b.setAttribute("aria-pressed",String(active));b.querySelector("span").textContent=active?"Saved":"Save piece";}}
function openDialog(title,contents){if(focused){$("focusedTitle").textContent=title;$("focusedContent").replaceChildren(...contents);$("focusedContent").setAttribute("aria-busy","false");document.title=title+" — Wardrobe Vault";return;}const dialog=$("detailsDialog"),body=$("dialogBody"),changed=$("dialogTitle").textContent!==title;$("dialogTitle").textContent=title;body.replaceChildren(...contents);if(!dialog.open)dialog.showModal();else if(changed){dialog.scrollTop=0;body.animate?.([{opacity:.65,transform:"translateY(4px)"},{opacity:1,transform:"none"}],{duration:matchMedia("(prefers-reduced-motion: reduce)").matches?0:160,easing:"ease-out"});}}
$("closeDialog").addEventListener("click",()=>$("detailsDialog").close());
function safeImage(value){if(typeof value==="string"&&/^\/api\/photo\?id=[0-9a-f-]{36}(?:&private=1)?$/.test(value))return value;try{const u=new URL(value);return u.protocol==="https:"&&!u.username&&!u.password?u.href:null;}catch{return null;}}
function image(item,photo,cls){const src=safeImage(photo?.url||item.imageUrl);if(!src)return null;const img=make("img",undefined,cls);img.alt=photo?.alt||item.title;img.loading="lazy";img.decoding="async";if(src.includes("&private=1")){authHeaders().then(headers=>fetch(src,{headers,cache:"no-store"})).then(r=>{if(!r.ok)throw Error();return r.blob();}).then(blob=>{const u=URL.createObjectURL(blob);img.onload=()=>URL.revokeObjectURL(u);img.onerror=()=>URL.revokeObjectURL(u);img.src=u;}).catch(()=>{img.alt="Private photo unavailable";});}else img.src=src;return img;}
function showSeller(item){if(validListingId(item.sellerId))location.assign("/?seller="+encodeURIComponent(item.sellerId));}
function share(item){const url=new URL(location.origin+"/");url.searchParams.set("piece",item.id);const text=item.title+" — Wardrobe Vault";return navigator.share?navigator.share({title:text,url:url.href}).catch(e=>{if(e.name!=="AbortError")throw e;}):navigator.clipboard.writeText(url.href).then(()=>{const n=make("p","Link copied.","dialog-status");$(focused?"focusedContent":"dialogBody").append(n);});}
function showPiece(item){
 if(item.earlyAccess&&(!privateAccess||Date.parse(vault.expiresAt)<=Date.now())){hidePrivatePieces(true);openVault().catch(()=>{});return;}
 if(!item.earlyAccess)store("recent",[item.id,...local("recent").filter(x=>x!==item.id)].slice(0,20));
 const layout=make("div",undefined,"product-layout"),gallery=make("div",undefined,"item-gallery product-gallery"),photos=item.photos?.length?item.photos:[{url:item.imageUrl,alt:item.title}],main=make("div",undefined,"gallery-main");let active=0,zoom=false;
 function photograph(){main.replaceChildren();const img=image(item,photos[active],"detail-img");if(img){img.loading="eager";const b=button("Zoom image",()=>{zoom=!zoom;main.classList.toggle("zoomed",zoom);b.setAttribute("aria-pressed",String(zoom));b.textContent=zoom?"Reset zoom":"Zoom image";},"zoom-trigger");b.setAttribute("aria-pressed",String(zoom));main.append(img,b);}else main.append(make("p","Photo unavailable","empty-image"));}
 photograph();gallery.append(main);if(photos.length>1){const thumbs=make("div",undefined,"gallery-thumbs");photos.forEach((photo,i)=>{const b=button("View photo "+(i+1),()=>{active=i;zoom=false;main.classList.remove("zoomed");photograph();for(const x of thumbs.children)x.setAttribute("aria-pressed",String(x===b));},"gallery-thumb");b.textContent="";b.setAttribute("aria-label","View photo "+(i+1));b.setAttribute("aria-pressed",String(i===0));const img=image(item,photo);if(img)b.append(img);thumbs.append(b);});gallery.append(thumbs);}
 const details=make("div",undefined,"product-info"),identity=make("div",undefined,"product-identity");
 const priceLabel=make("p",price(item.price),"product-total");identity.append(priceLabel);if(item.seller){const seller=make("p",undefined,"product-seller");seller.append(verifiedName(make("span"),item.seller,item.verified===true));identity.append(seller);}
 identity.append(make("p",item.earlyAccess?"Private Vault preview · Public release "+new Date(item.releaseAt).toLocaleString("en-UG"):item.reviewType==="admin_review"?"Listing approved":"Inspected by Wardrobe Vault","product-status"));details.append(identity);
 if(!item.earlyAccess){
 const primary=make("div",undefined,"product-primary");
 if(item.sellerId!==selfId){primary.append(link("Buy now","/account.html?"+(!shopAuth?"signup=1&":"")+"purchase="+encodeURIComponent(item.id),"button buy-now"));if(offersEnabled)primary.append(link("Make an offer","/account.html?"+(!shopAuth?"signup=1&":"")+"offer="+encodeURIComponent(item.id),"secondary-action"));}
 const personal=make("div",undefined,"product-personal");
 for(const [kind,icon,off,on] of [["wishlist","heart","Save piece","Saved"],["bag","bag","Add to bag","In bag"]]){
  const control=button("",async()=>{await toggleSaved(item,kind);update();}),label=make("span");control.append(uiIcon(icon),label);control.classList.add("icon-control");
  function update(){const enabled=saved(kind).includes(item.id);control.setAttribute("aria-pressed",String(enabled));label.textContent=enabled?on:off;control.setAttribute("aria-label",enabled?(kind==="wishlist"?"Remove from saved":"Remove from bag"):off);}
  update();personal.append(control);
 }
 if(primary.childElementCount)details.append(primary);details.append(personal);
 }
 const dl=make("dl",undefined,"detail-list");for(const [name,value] of [["Designer",item.designer],["Collection",item.category],["Size",item.size],["Measurements",item.measurements],["Condition",item.condition]])if(value){const row=make("div");row.append(make("dt",name),make("dd",value));dl.append(row);}if(dl.childElementCount)details.append(dl);
 if(item.story){const story=make("section",undefined,"product-story");story.append(make("h2","The story behind the piece"),make("p",item.story));details.append(story);}
 if(item.earlyAccess){details.append(button("Back to Private Vault",()=>openVault()));layout.append(gallery,details);openDialog(item.title,[layout]);return;}
 const actions=make("div",undefined,"product-secondary");
 if(validListingId(item.sellerId)){actions.append(withIcon(button("Seller’s wardrobe",()=>showSeller(item)),"grid"),withIcon(link("View profile","/account.html?person="+encodeURIComponent(item.sellerId),"secondary-action"),"user"));
 if(item.sellerId!==selfId){const follow=button("",async()=>{if(!shopAuth){location.assign("/account.html?person="+encodeURIComponent(item.sellerId));return;}await api({action:"follow",sellerId:item.sellerId,enabled:!following.some(f=>f.seller_id===item.sellerId)});await sync();updateFollow();}),label=make("span");follow.append(uiIcon("people"),label);follow.classList.add("icon-control");function updateFollow(){const enabled=following.some(f=>f.seller_id===item.sellerId);label.textContent=enabled?"Following":"Follow";follow.setAttribute("aria-pressed",String(enabled));follow.setAttribute("aria-label",enabled?"Unfollow seller":"Follow seller");}updateFollow();actions.append(follow);}
 }
 actions.append(withIcon(button("Share piece",()=>share(item)),"share"),link("Share on WhatsApp","https://wa.me/?text="+encodeURIComponent(item.title+" "+location.origin+"/?piece="+item.id),"secondary-action"));details.append(actions);layout.append(gallery,details);openDialog(item.title,[layout]);
}
function savedDialog(kind){const ids=saved(kind),available=ids.map(id=>catalog.find(i=>i.id===id&&!i.earlyAccess)).filter(Boolean),nodes=[],list=make("div",undefined,"saved-list");for(const item of available){const card=make("article",undefined,"saved-row"),img=image(item);if(img)card.append(img);const col=make("div");col.append(make("h3",item.title),make("p",price(item.price)),link("View piece",pieceHref(item.id,destination),"secondary-action"),...(!item.earlyAccess&&item.sellerId!==selfId?[link("Buy now","/account.html?"+(!shopAuth?"signup=1&":"")+"purchase="+encodeURIComponent(item.id))]:[]),withIcon(button("Remove",async()=>{await toggleSaved(item,kind);savedDialog(kind);}),"trash"));card.append(col);list.append(card);}nodes.push(list);for(const id of ids.filter(id=>!available.some(i=>i.id===id)))nodes.push(button("Remove unavailable piece",async()=>{await toggleSaved({id},kind);savedDialog(kind);}));if(!ids.length){const empty=make("div",undefined,"shop-empty");empty.append(uiIcon(kind==="bag"?"bag":"heart"),make("p",kind==="bag"?"Your bag is empty.":"You haven’t saved any pieces yet."),link("Explore the collection","/#collection"));nodes.push(empty);}if(kind==="bag"&&available.length)nodes.push(make("p","Estimated total: "+price(available.reduce((sum,i)=>sum+i.price,0)),"verified-note"));if(!shopAuth){if(kind==="bag"&&available.length)nodes.push(link("Sign in or create an account","/account.html?signup=1"+(available.length===1?"&purchase="+encodeURIComponent(available[0].id):"")));}openDialog(kind==="bag"?"Your bag":"Saved pieces",nodes);}
$("savedButton").addEventListener("click",()=>location.assign(storefrontHref("saved")));$("bagButton").addEventListener("click",()=>location.assign(storefrontHref("bag")));
function recentView(){const ids=local("recent"),items=ids.map(id=>catalog.find(i=>i.id===id&&!i.earlyAccess)).filter(Boolean),rows=items.map(item=>{const row=make("article",undefined,"saved-row"),img=image(item);if(img)row.append(img);const content=make("div");content.append(make("h3",item.title),make("p",price(item.price)),link("View piece",pieceHref(item.id,"recent"),"secondary-action"),withIcon(button("Remove",()=>{store("recent",local("recent").filter(id=>id!==item.id));recentView();}),"trash"));row.append(content);return row;});openDialog("Recently viewed",[...(ids.length?[withIcon(button("Clear history",()=>{store("recent",[]);recentView();}),"trash")]:[]),...(rows.length?rows:[make("p","No recently viewed pieces."),link("Explore the collection","/#collection")])]);}
$("recentButton").addEventListener("click",()=>location.assign(storefrontHref("recent")));
$("followingButton").addEventListener("click",()=>location.assign("/account.html?people=following"));
async function vaultRequest(data){const headers=await authHeaders();if(!headers.Authorization)throw new Error("Sign in required.");const r=await fetch("/api/vault",{method:data?"POST":"GET",headers:{...headers,...(data?{"Content-Type":"application/json"}:{})},body:data?JSON.stringify(data):undefined,cache:"no-store"});const body=await r.json();if(!r.ok)throw new Error(body.error||"Private Vault unavailable.");return body;}
function hidePrivatePieces(close=false){privateAccess=false;vault.unlocked=false;catalog=catalog.filter(i=>!i.earlyAccess);clearTimeout(vaultExpiryTimer);if(close&&$("detailsDialog").open)$("detailsDialog").close();if(close){$("dialogBody").replaceChildren();if(destination==="private"){ $("focusedContent").replaceChildren();$("focusedTitle").textContent="The Private Vault";$("focusedContent").append(make("p","Private Vault locked."),button("Unlock Private Vault",()=>openVault()));}}render();}
function applyVaultState(next){vault=next||{configured:false,granted:false,unlocked:false,expiresAt:null};privateAccess=vault.unlocked===true;clearTimeout(vaultExpiryTimer);if(privateAccess){const delay=Date.parse(vault.expiresAt)-Date.now();if(delay<=0){hidePrivatePieces(true);return;}vaultExpiryTimer=setTimeout(()=>hidePrivatePieces(true),delay);}else hidePrivatePieces();}
async function reloadVaultCatalog(){const r=await fetch("/api/catalog",{headers:await authHeaders(),cache:"no-store"});if(!r.ok)throw new Error("Private Vault unavailable.");const body=await r.json();catalog=body.items.filter(x=>x&&typeof x.title==="string"&&Number.isSafeInteger(x.price)&&x.price>0);applyVaultState(body.vault);render();}
async function openVault(){
 if(!shopAuth){openDialog("The Private Vault",[link("Sign in","/account.html?shop=private")]);return;}
 applyVaultState(await vaultRequest());
 if(!vault.granted){openDialog("The Private Vault",[make("p","Private access required."),link("My account","/account.html")]);return;}
 if(!vault.configured){openDialog("The Private Vault",[make("p","Private Vault is not open yet.")]);return;}
 if(privateAccess){await reloadVaultCatalog();if(privateAccess){const items=catalog.filter(i=>i.earlyAccess);openDialog("The Private Vault",[...items.map(i=>button(i.title+" · "+price(i.price),()=>showPiece(i))),...(items.length?[]:[make("p","No early-access pieces.")]),button("Lock vault",async()=>{await vaultRequest({action:"lock"});hidePrivatePieces(true);})]);return;}}
 const form=make("form",undefined,"vault-unlock-form"),label=make("label","PIN or passphrase"),input=make("input"),submit=make("button","Unlock Private Vault","button"),note=make("p",undefined,"dialog-status");input.type="password";input.dataset.secretLabel="PIN or passphrase";input.autocomplete="current-password";input.required=true;input.maxLength=128;submit.type="submit";note.setAttribute("role","status");label.append(input);form.append(label,submit,note);mountPasswordVisibility(form);
 form.addEventListener("submit",async e=>{e.preventDefault();submit.disabled=true;note.textContent="";try{await vaultRequest({action:"unlock",passphrase:input.value});input.value="";await openVault();}catch(error){input.value="";note.textContent=error.message||"Unable to unlock.";}finally{submit.disabled=false;}});openDialog("The Private Vault",[form]);
}
$("privateButton").addEventListener("click",()=>location.assign(storefrontHref("private")));window.addEventListener("pagehide",()=>{if(privateAccess)hidePrivatePieces(true);});document.addEventListener("visibilitychange",()=>{if(!document.hidden&&privateAccess&&Date.parse(vault.expiresAt)<=Date.now())hidePrivatePieces(true);});

function render(){
 if(!loaded)return;const q=$("search").value.trim().toLowerCase(),sort=$("sort").value,category=$("category").value,seller=selectedSeller;const heading=document.querySelector(".collection .section-heading h2"),name=catalog.find(i=>i.sellerId===seller)?.seller;if(heading){if(name){heading.replaceChildren(verifiedName(make("span"),name,catalog.some(i=>i.sellerId===seller&&i.verified===true)),"’s wardrobe");}else heading.textContent="The collection";}
 let result=catalog.filter(i=>!i.earlyAccess&&(!category||i.category===category)&&(!seller||i.sellerId===seller)&&[i.title,i.designer,i.seller,i.size,i.category].some(v=>String(v??"").toLowerCase().includes(q)));
 if(sort==="low")result.sort((a,b)=>a.price-b.price);if(sort==="high")result.sort((a,b)=>b.price-a.price);
 $("count").textContent=result.length+(result.length===1?" piece":" pieces");$("catalogStatus").textContent=result.length?"":catalog.length?"No pieces match your filters.":"No pieces available.";
 const visible=collectionPreview(result,destination);
 if(destination==="home"){$("count").textContent=visible.length<result.length?visible.length+" of "+result.length+" pieces":$("count").textContent;const params=new URLSearchParams({view:"collection"});if($("search").value.trim())params.set("q",$("search").value.trim());if(category)params.set("category",category);if(sort!=="recent")params.set("sort",sort);$("entireCollection").href="/?"+params;}
 const savedIds=new Set(saved("wishlist"));
 $("items").replaceChildren(...visible.map((i,index)=>{const card=make("article",undefined,"piece"),view=link("",pieceHref(i.id,destination==="collection"?"collection":undefined),"piece-view"),media=make("div",undefined,"piece-media"),img=image(i);if(img){if((location.hash==="#collection"||destination==="collection")&&index<2){img.loading="eager";img.fetchPriority="high";}media.append(img);}else media.textContent="Photography pending";const meta=make("p",undefined,"piece-meta");const attributes=[i.designer,i.size].filter(Boolean).join(" · ");if(attributes)meta.append(attributes+(i.seller?" · ":""));if(i.seller)meta.append(verifiedName(make("span"),i.seller,i.verified===true));view.append(media,make("h3",i.title,"piece-name"),meta,make("p",price(i.price),"piece-price"),make("span","View piece","piece-cta"));const isSaved=savedIds.has(i.id),save=button("",async()=>toggleSaved(i,"wishlist"),"save-piece");save.append(uiIcon("heart"),make("span",isSaved?"Saved":"Save piece"));save.dataset.saveId=i.id;save.setAttribute("aria-pressed",String(isSaved));card.append(view,save);return card;}));
}
if(destination==="collection"){
 $("search").value=(routeParams.get("q")||"").slice(0,200);
 for(const id of ["category","sort"]){const value=routeParams.get(id);if(value&&Array.from($(id).options).some(option=>option.value===value))$(id).value=value;}
}
$("galleryMore").addEventListener("click",async()=>{
 if(destination!=="collection"||galleryNextOffset===null)return;
 $("galleryMore").disabled=true;$("galleryFeedback").hidden=true;
 try{const body=await fetchPublicCatalog("/api/catalog?offset="+galleryNextOffset);if(!Array.isArray(body.items))throw Error();
  const known=new Set(catalog.map(item=>item.id));catalog.push(...body.items.filter(item=>item&&!item.earlyAccess&&!known.has(item.id)&&typeof item.title==="string"&&Number.isSafeInteger(item.price)&&item.price>0));
  galleryNextOffset=Number.isInteger(body.nextOffset)?body.nextOffset:null;$("galleryMore").hidden=galleryNextOffset===null;render();
 }catch{$("galleryFeedback").textContent="Unable to load more pieces. Please try again.";$("galleryFeedback").hidden=false;}finally{$("galleryMore").disabled=false;}
});
let searchTimer;$("search").addEventListener("input",()=>{clearTimeout(searchTimer);searchTimer=setTimeout(render,100);});$("sort").addEventListener("change",render);$("category").addEventListener("change",render);updateCounts();
// Public collection reads do not wait for authentication or include vault credentials.
const publicFirst=["home","seller","collection"].includes(destination);
const sessionReady=(async()=>{try{const mod=await import("/shop-auth-bundle.js");shopAuth=await mod.startShopAuth();}catch{}await sync();updateSaveControls();})();
try{
 if(destination==="private"){await sessionReady;await openVault();}
 else{
 const query=new URLSearchParams();
 if(destination==="piece"){const id=routeParams.get("piece");if(!validListingId(id))query.set("listingIds","");else query.set("listingId",id);}
 if(destination==="seller"){const id=routeParams.get("seller");if(!validListingId(id))query.set("listingIds","");else query.set("sellerId",id);}
 if(["saved","bag","recent"].includes(destination)){if(destination!=="recent")await sessionReady;const ids=destination==="recent"?local("recent"):saved(destination==="saved"?"wishlist":"bag");query.set("listingIds",listingIds(ids).join(","));}
 const path="/api/catalog"+(query.size?"?"+query:"");
 const prefetched=path===window.wvPublicCatalogPath?window.wvPublicCatalogRequest:null;
 const body=await fetchPublicCatalog(path,prefetched);if(!Array.isArray(body.items))throw Error();
 offersEnabled=body.offersEnabled===true;catalog=body.items.filter(x=>x&&!x.earlyAccess&&typeof x.title==="string"&&Number.isSafeInteger(x.price)&&x.price>0);
 if(destination==="collection"){galleryNextOffset=Number.isInteger(body.nextOffset)?body.nextOffset:null;$("galleryMore").hidden=galleryNextOffset===null;}
 if(!publicFirst)await sessionReady;
 if(destination==="home"&&body.drops?.length){$("dropList").hidden=false;$("dropList").append(make("h3","Upcoming exclusive drops"));for(const d of body.drops){const card=make("div",undefined,"drop-card");card.append(make("strong",d.title),make("p","Public release "+new Date(d.starts_at).toLocaleString("en-UG")));$("dropList").append(card);}}
 loaded=true;$("catalogStatus").setAttribute("aria-busy","false");
 if(destination==="seller"){selectedSeller=routeParams.get("seller");render();if(!catalog.some(item=>item.sellerId===selectedSeller)){document.querySelector(".collection .section-heading h2").textContent="Seller’s wardrobe";$("catalogStatus").textContent="No available pieces from this seller.";}}
 else if(destination==="piece"){const item=catalog.find(i=>i.id===routeParams.get("piece")&&!i.earlyAccess);if(item)showPiece(item);else openDialog("Piece unavailable",[make("p","This piece is no longer available.")]);}
 else if(destination==="saved")savedDialog("wishlist");
 else if(destination==="bag")savedDialog("bag");
 else if(destination==="recent")recentView();
 else render();
 }
}catch{if(focused)openDialog(focusTitle[destination],[make("p","Unable to load this page."),button("Try again",()=>location.reload(),"secondary-action")]);$("catalogStatus").setAttribute("aria-busy","false");$("catalogStatus").replaceChildren(make("span","The collection is temporarily unavailable."),button("Try again",()=>location.reload(),"secondary-action"));for(const id of ["search","sort","category"])$(id).disabled=true;}
