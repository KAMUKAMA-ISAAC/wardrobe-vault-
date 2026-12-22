import {auditGroups} from "./admin-audit.mjs";
import {mountPasswordVisibility,concealPasswords} from "../../public/password-visibility.mjs";
import {verifiedName} from "../../public/verification.mjs";
import {uiIcon} from "../../public/ui-icons.mjs";
import { createAuthClient } from "@neon/auth";
import {adminSection,isAdminRoute,recordMatches} from "./admin-navigation.mjs";
import {photoAccept,preparePhoto,photoDataUrl,encodeAvatarPhoto,encodePhoto as encodeFile} from "./photo-upload.mjs";
import { decorateFilePicker,mountFilePickers } from "./file-picker.mjs";
import {profileView} from "./profile-view.mjs";
import {memberSection,memberTitle} from "./member-section.mjs";
import { nextFailure,remainingSeconds } from "../domain/signin-cooldown.mjs";
const $=id=>document.getElementById(id), show=(id,on)=>{$(id).hidden=!on;};
const el=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;};
mountFilePickers();
mountPasswordVisibility(document);
for(const anchor of document.querySelectorAll("[data-hub-icon]")){const label=el("span");while(anchor.firstChild)label.append(anchor.firstChild);anchor.append(uiIcon(anchor.dataset.hubIcon),label);}
const sellingPage=/^\/sell(?:\.html)?\/?$/.test(location.pathname);
const adminPage=isAdminRoute(location.pathname,location.hash);
const pageParams=new URLSearchParams(location.search);
const profilePage=!adminPage&&!sellingPage&&pageParams.get("profile")==="1";
const personId=/^[0-9a-f-]{36}$/i.test(pageParams.get("person")||"")?pageParams.get("person"):"";
const socialPage=!adminPage&&!sellingPage&&!profilePage&&(pageParams.has("people")||Boolean(personId));
const socialList=["discover","followers","following"].includes(pageParams.get("people"))?pageParams.get("people"):personId?"followers":"discover";
const personOnly=Boolean(personId)&&!pageParams.has("people");
if(socialPage){const title=personOnly?"Member profile":socialList==="followers"?"Followers":socialList==="following"?"Following":"Discover people";document.title=title+" — Wardrobe Vault";document.body.classList.add("profile-page");$("accountHeading").textContent=title;$("sellBackLink").textContent="My vault";}
if(profilePage){
 document.title="Settings — Wardrobe Vault";document.body.classList.add("profile-page","settings-page");$("accountHeading").textContent="Settings";$("sellBackLink").textContent="My vault";
 const compactProfile=matchMedia("(max-width: 760px)"), memberPanel=$("memberPanel"), controls=memberPanel.querySelector(".member-bar"), profilePanel=$("profileDetailsPanel");
 const placeControls=()=>{if(compactProfile.matches)profilePanel.after(controls);else memberPanel.prepend(controls);};
 placeControls();compactProfile.addEventListener("change",placeControls);
}
// The account controls belong to Settings on mobile. Keep the role-gated
// Administration entry in the header instead of the hidden bar.
const placeAdminEntry=()=>{$("accountHeaderVault").before($("adminLink"));};
placeAdminEntry();
if(adminPage){document.title="Administration — Wardrobe Vault";document.body.classList.add("admin-page");$("accountHeading").textContent="Administration";}
if(sellingPage){document.title="Sell a piece — Wardrobe Vault";document.body.classList.add("selling-page");$("accountHeading").textContent="Sell a piece";document.querySelectorAll(".mobile-tabs a").forEach(link=>{if(link.getAttribute("href")==="/sell")link.setAttribute("aria-current","page");else link.removeAttribute("aria-current");});}
if(!adminPage&&!sellingPage&&!profilePage&&!socialPage){const section=memberSection(location.search,location.hash);$("accountHeading").textContent=memberTitle(section);document.title=memberTitle(section)+" — Wardrobe Vault";}
let auth,signUp=new URLSearchParams(location.search).get("signup")==="1",busy=false,recoveryEmail="",recoveryAvailable=false,googleAvailable=false,appleAvailable=false,verificationEmail="",verificationFromSession=false,verificationResendAt=0;
function status(msg){$("accountStatus").textContent=msg;}
function errorMessage(error){return typeof error?.message==="string"?error.message:"Please try again."}
async function request(path,data){
 const t=await auth.token();if(t.error||!t.data?.token)throw new Error("Your session has expired. Please sign in again.");
 const response=await fetch(path,{method:data?"POST":"GET",headers:{Authorization:"Bearer "+t.data.token,...(data?{"Content-Type":"application/json"}:{})},body:data?JSON.stringify(data):undefined,cache:"no-store"});
 const body=await response.json();
 if(!response.ok){const error=new Error(body.error||"Request failed");error.status=response.status;throw error;}
 return body;
}
async function run(action){if(busy)return;busy=true;const buttons=[...document.querySelectorAll("button")].filter(b=>!b.disabled);for(const b of buttons)b.disabled=true;document.documentElement.setAttribute("data-action-pending","");try{await action();}catch(e){status(errorMessage(e));}finally{busy=false;for(const b of buttons)if(b.isConnected)b.disabled=false;document.documentElement.removeAttribute("data-action-pending");updateCooldown();updateVerificationCooldown();}}
function authMode(){concealPasswords($("authForm"));$("cooldownStatus").textContent="";$("authSubmit").disabled=busy;show("forgotPassword",!signUp&&recoveryAvailable);show("nameLabel",signUp);$("nameLabel").querySelector("input").required=signUp;$("authTitle").textContent=signUp?"Create an account":"Sign in";$("authSubmit").textContent=signUp?"Create account":"Sign in";$("switchAuth").textContent=signUp?"Sign in":"Create an account";$("authForm").elements.password.autocomplete=signUp?"new-password":"current-password";}
function recoveryMode(on){
 concealPasswords($("authPanel"));
 verificationEmail="";verificationFromSession=false;show("verificationPanel",false);$("verificationForm").reset();
 show("authForm",!on);show("switchAuth",!on);show("socialOptions",!on&&(googleAvailable||appleAvailable));show("recoveryPanel",on);
 if(on){$("authTitle").textContent="Reset your password";show("recoveryEmailForm",true);show("recoveryCodeForm",false);$("recoveryEmailForm").elements.email.value=$("authForm").elements.email.value;recoveryEmail="";$("recoveryCodeForm").reset();}
 else{recoveryEmail="";$("recoveryCodeForm").reset();authMode();}
}
function updateVerificationCooldown(){
 const remaining=Math.max(0,Math.ceil((verificationResendAt-Date.now())/1000));
 const resend=$("resendVerification");resend.disabled=busy||remaining>0;resend.textContent=remaining?"Resend code in "+remaining+"s":"Resend code";
}
function verificationMode(email,{fromSession=false,codeSent=false}={}){
 concealPasswords($("authPanel"));
 verificationEmail=email.trim();verificationFromSession=fromSession;verificationResendAt=codeSent?Date.now()+60000:0;
 show("authPanel",true);show("memberPanel",false);show("authForm",false);show("switchAuth",false);show("socialOptions",false);show("recoveryPanel",false);show("verificationPanel",true);
 $("authTitle").textContent="Verify your email";$("verificationAddress").textContent=verificationEmail;$("verificationForm").reset();updateVerificationCooldown();
 $("verificationForm").elements.otp.focus();
 status(codeSent?"Check your inbox or spam folder for your verification code.":"Request a verification code to continue.");
}
async function resendVerification(){
 if(!verificationEmail||Date.now()<verificationResendAt)return;
 const result=await auth.emailOtp.sendVerificationOtp({email:verificationEmail,type:"email-verification"});
 if(result.error)throw new Error("Unable to send a code. Please try again shortly.");
 verificationResendAt=Date.now()+60000;updateVerificationCooldown();status("Check your inbox or spam folder for the new code.");
}
$("resendVerification").addEventListener("click",()=>run(resendVerification));
$("verificationBack").addEventListener("click",()=>run(async()=>{
 const email=verificationEmail;if(verificationFromSession){const result=await auth.signOut();if(result.error)throw new Error("Unable to sign out. Please try again.");}
 signUp=false;recoveryMode(false);$("authForm").elements.email.value=email;status("");
}));
$("verificationForm").addEventListener("submit",event=>{event.preventDefault();run(async()=>{
 const email=verificationEmail,otp=String(new FormData(event.currentTarget).get("otp")||"").trim();
 if(!email||!/^\d{6}$/.test(otp))throw new Error("Enter the six-digit code.");
 const result=await auth.emailOtp.verifyEmail({email,otp});
 if(result.error){$("verificationForm").elements.otp.value="";throw new Error("The code is incorrect or expired. Try again or request a new one.");}
 // Only the authentication provider's successful OTP response can enter this state.
 verificationEmail="";verificationFromSession=false;signUp=false;
 $("verificationForm").reset();show("verificationPanel",false);
 $("authTitle").textContent="Email verified";status("Email verified.");
 // Obtain a fresh server session instead of reusing the pre-verification cookie cache.
 for(const delay of [0,250,600,1200]){
  if(delay)await new Promise(resolve=>setTimeout(resolve,delay));
  const session=await auth.getSession({query:{disableCookieCache:true}}).catch(()=>null);
  const user=session?.data?.user;
  if(!session?.error&&user?.emailVerified===true&&user.email?.toLowerCase()===email.toLowerCase()){
   location.replace("/account.html?verified=1");return;
  }
 }
 // Never bypass the session requirement if the browser did not receive its auth cookie.
 recoveryMode(false);$("authForm").elements.email.value=email;
 status("Email verified. Please sign in to continue.");
});});
setInterval(updateVerificationCooldown,1000);
$("forgotPassword").addEventListener("click",()=>{if(recoveryAvailable){recoveryMode(true);status("");}});
$("backToSignIn").addEventListener("click",()=>{recoveryMode(false);status("");});
async function sendRecovery(email){const r=await auth.forgetPassword.emailOtp({email});if(r.error)throw new Error("Unable to request a code right now. Please try again later.");recoveryEmail=email;show("recoveryEmailForm",false);show("recoveryCodeForm",true);status("If the address is registered, a verification code will be sent. Check your inbox.");}
$("recoveryEmailForm").addEventListener("submit",e=>{e.preventDefault();const email=e.currentTarget.elements.email.value.trim();run(()=>sendRecovery(email));});
$("resendCode").addEventListener("click",()=>{if(recoveryEmail)run(()=>sendRecovery(recoveryEmail));});
$("recoveryCodeForm").addEventListener("submit",e=>{e.preventDefault();const form=e.currentTarget;run(async()=>{const f=new FormData(form);if(f.get("password")!==f.get("confirm"))throw new Error("The passwords do not match.");if(!recoveryEmail)throw new Error("Request a new code first.");const r=await auth.emailOtp.resetPassword({email:recoveryEmail,otp:String(f.get("otp")),password:String(f.get("password"))});if(r.error)throw new Error("The code may be invalid or expired. Try again or request a new code.");form.reset();recoveryMode(false);status("Password updated. Please sign in with your new password.");});});
function social(provider){return run(async()=>{const r=await auth.signIn.social({provider,callbackURL:location.origin+(adminPage?"/admin":sellingPage?"/sell":"/account.html"+location.search+location.hash)});if(r.error)throw new Error("Unable to continue with "+provider+". Please try again.");});}
$("googleSignIn").addEventListener("click",()=>{if(googleAvailable)social("google");});
$("appleSignIn").addEventListener("click",()=>{if(appleAvailable)social("apple");});
$("switchAuth").addEventListener("click",()=>{signUp=!signUp;authMode();});
function lockKey(email){return "wv:retry:"+email.trim().toLowerCase();}
const temporaryRetries=new Map();
function storedRetry(email){const key=lockKey(email);try{return JSON.parse(localStorage.getItem(key)||"null");}catch{return temporaryRetries.get(key)||null;}}
function saveRetry(email,record){const key=lockKey(email);temporaryRetries.set(key,record);try{if(record)localStorage.setItem(key,JSON.stringify(record));else localStorage.removeItem(key);}catch{}}
function lockMessage(seconds){return "Too many unsuccessful attempts. Try again in "+(seconds>=60?Math.ceil(seconds/60)+" minute(s)":seconds+" seconds")+".";}
function updateCooldown(){if(signUp||$("authForm").hidden||$("authPanel").hidden)return;const seconds=remainingSeconds(storedRetry($("authForm").elements.email.value),Date.now());if(seconds>0){$("authSubmit").disabled=true;$("cooldownStatus").textContent=lockMessage(seconds);}else{$("authSubmit").disabled=busy;$("cooldownStatus").textContent="";}}
$("authForm").elements.email.addEventListener("input",updateCooldown);setInterval(updateCooldown,1000);
$("authForm").addEventListener("submit",e=>{e.preventDefault();const form=e.currentTarget;run(async()=>{
 const f=new FormData(form),data={email:String(f.get("email")).trim(),password:String(f.get("password"))};
 const waiting=remainingSeconds(storedRetry(data.email),Date.now());if(!signUp&&waiting)throw new Error(lockMessage(waiting));
 const result=signUp?await auth.signUp.email({...data,name:String(f.get("name"))}):await auth.signIn.email(data);
 form.elements.password.value="";
 if(result.error){
  if(!signUp&&(result.error.code==="EMAIL_NOT_VERIFIED"||/email (?:is )?not verified/i.test(result.error.message||""))){saveRetry(data.email,null);verificationMode(data.email,{codeSent:true});return;}
  if(!signUp){const next=nextFailure(storedRetry(data.email),Date.now());saveRetry(data.email,next);const delay=remainingSeconds(next,Date.now());if(delay)throw new Error(lockMessage(delay));}
  throw new Error(signUp?"Unable to create an account. Please check your details or try again.":"Unable to sign in. Check your details or try again later.");
 }
 saveRetry(data.email,null);form.reset();
 if(signUp&&result.data?.user?.emailVerified!==true){verificationMode(data.email,{codeSent:true});return;}
 await refresh();
});});
$("signOut").addEventListener("click",()=>run(async()=>{await request("/api/vault",{action:"lock"}).catch(()=>{});const r=await auth.signOut();if(r.error)throw new Error(r.error.message);await refresh();}));
$("profileForm").addEventListener("submit",e=>{e.preventDefault();run(async()=>{await request("/api/member",{action:"profile",displayName:String(new FormData(e.currentTarget).get("displayName"))});await refresh();status("Your details are saved.");});});
const avatarForm=$("profilePhotoForm"),avatarInput=avatarForm.elements.photo;
$("profilePhotoPlus").addEventListener("click",()=>{if(!busy){avatarInput.value="";avatarInput.click();}});
avatarInput.addEventListener("change",e=>{const file=e.currentTarget.files?.[0];if(file)saveProfileAvatar(file);});
avatarForm.addEventListener("submit",e=>{e.preventDefault();const file=avatarInput.files?.[0];if(file)saveProfileAvatar(file);});
function saveProfileAvatar(file){
 if(busy)return;
 const feedback=$("profilePhotoStatus");
 feedback.textContent="Uploading photo…";
 run(async()=>{try{
  const photo=await encodeAvatarPhoto(file);
  const result=await request("/api/member",{action:"profile_photo",photo});
  if(!result.avatarKey)throw new Error("The photo was not confirmed. Please try again.");
  await paintAvatar($("profileAvatar"),$("profileDisplayName").textContent,result.avatarKey,{eager:true,confirm:true});
  show("removeProfilePhoto",true);
  feedback.textContent="Profile photo saved.";
 }catch(error){feedback.textContent=errorMessage(error);}finally{avatarForm.reset();}});
}
$("removeProfilePhoto").addEventListener("click",()=>run(async()=>{if(!window.confirm("Remove your profile photo?"))return;try{await request("/api/member",{action:"profile_photo_remove"});avatarForm.reset();paintAvatar($("profileAvatar"),$("profileDisplayName").textContent,null);show("removeProfilePhoto",false);$("profilePhotoStatus").textContent="Profile photo removed.";}catch(error){$("profilePhotoStatus").textContent=errorMessage(error);}}));
$("editProfileForm").addEventListener("submit",e=>{e.preventDefault();const name=String(new FormData(e.currentTarget).get("displayName")||"");$("profileFeedback").textContent="";run(async()=>{try{await request("/api/member",{action:"profile",displayName:name});await refresh();$("profileFeedback").textContent="Settings saved.";}catch(error){$("profileFeedback").textContent=errorMessage(error);}});});

let sellerStep=0,sellerFeeBps=null,adminDrops=[];
const submitForm=$("submitForm"),sellerSteps=[...submitForm.querySelectorAll("[data-seller-step]")];
function setSellerStep(n,moveFocus=false){sellerStep=n;sellerSteps.forEach((s,i)=>s.hidden=i!==n);$("sellerStep").textContent="Step "+(n+1)+" of 3 · "+["Photos","Details","Price & approval"][n];show("sellerBack",n>0);show("sellerNext",n<2);show("sellerSubmit",n===2);if(moveFocus){const legend=sellerSteps[n].querySelector("legend");legend?.setAttribute("tabindex","-1");legend?.focus({preventScroll:true});legend?.scrollIntoView({block:"nearest",behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth"});}}
function stepValid(i){for(const field of sellerSteps[i].querySelectorAll("input,textarea,select"))if(!field.checkValidity()){setSellerStep(i);field.reportValidity();return false;}return true;}
$("sellerNext").addEventListener("click",()=>{if(!stepValid(sellerStep))return;if(sellerStep!==0){setSellerStep(Math.min(2,sellerStep+1),true);return;}const files=Array.from(submitForm.elements.photo.files);if(files.length>10){status("Choose a maximum of 10 photos.");return;}if(files.length&&!submitForm.elements.altText.value.trim()){status("Describe your photos before continuing.");return;}run(async()=>{for(const file of files)await preparePhoto(file);status("");setSellerStep(1,true);});});
$("sellerBack").addEventListener("click",()=>setSellerStep(Math.max(0,sellerStep-1),true));
let photoSelection=0;
submitForm.elements.photo.addEventListener("change",async()=>{const version=++photoSelection,preview=$("sellerPhotoPreview"),note=$("sellerPhotoStatus"),files=Array.from(submitForm.elements.photo.files);preview.replaceChildren();note.textContent="";if(files.length>10){note.textContent="Choose a maximum of 10 photos.";return;}for(const file of files){if(version!==photoSelection)return;note.textContent="Preparing "+file.name+"…";try{const blob=await preparePhoto(file);if(version!==photoSelection)return;const img=el("img");img.alt=file.name;const u=URL.createObjectURL(blob);img.onload=()=>URL.revokeObjectURL(u);img.onerror=()=>URL.revokeObjectURL(u);img.src=u;preview.append(img);}catch(e){if(version===photoSelection)note.textContent=file.name+": "+errorMessage(e);return;}}if(version===photoSelection)note.textContent=files.length?files.length+" photo"+(files.length===1?"":"s")+" ready to upload.":"";});
function sellerEstimate(){const n=Number(submitForm.elements.askingPrice.value);$("sellerEstimate").textContent=Number.isSafeInteger(n)&&n>0&&sellerFeeBps!==null?"Estimated payout: "+money(n-Math.floor((n*sellerFeeBps+5000)/10000))+" after seller commission.":"";}
submitForm.elements.askingPrice.addEventListener("input",sellerEstimate);
submitForm.addEventListener("submit",e=>{e.preventDefault();if(sellerStep!==2){$("sellerNext").click();return;}for(let i=0;i<3;i++)if(!stepValid(i))return;run(async()=>{const form=e.currentTarget,f=Object.fromEntries(new FormData(form)),files=Array.from(form.elements.photo.files);if(files.length>10)throw new Error("Choose up to 10 photos.");if(files.length&&!f.altText.trim())throw new Error("Enter a photo description.");for(const file of files)await preparePhoto(file);delete f.photo;f.publicationConsent=form.elements.publicationConsent.checked;const photo=await encodeFile(files[0]);const result=await request("/api/member",{...f,photo,action:"submit",askingPrice:Number(f.askingPrice),preferredAt:f.preferredAt?new Date(f.preferredAt).toISOString():null});let saved=photo?1:0;for(const file of files.slice(1)){try{await request("/api/member",{action:"add_submission_photo",listingId:result.listing.id,photo:await encodeFile(file),altText:f.altText,publicationConsent:f.publicationConsent});saved++;}catch{break;}}form.reset();photoSelection++;$("sellerPhotoPreview").replaceChildren();$("sellerPhotoStatus").textContent="";setSellerStep(0);await refresh();status(files.length&&saved<files.length?"Piece submitted. "+saved+" of "+files.length+" photos saved. Add the remaining photos from My listings.":"Your piece was submitted for review.");window.scrollTo({top:0,behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth"});});});

let selectedOfferPiece=null;
const money=n=>"UGX "+new Intl.NumberFormat("en-UG").format(Number(n));
const date=n=>n?new Date(n).toLocaleDateString("en-UG",{dateStyle:"medium"}):"";
function actionButton(title,action){const b=el("button",title,"text-action");b.type="button";b.addEventListener("click",()=>run(action));return b;}
function updateOfferEstimate(){
 const field=$("offerForm").elements.baseAmount,n=Number(field.value),item=selectedOfferPiece;
 if(!item||!Number.isSafeInteger(n)||n<1||n>=item.askingPrice){$("offerEstimate").textContent="Enter an amount below the asking price.";return;}
 const fee=Math.floor((n*item.buyerFeeBps+5000)/10000);
 $("offerEstimate").textContent="Estimated total: "+money(n+fee)+" (including "+money(fee)+" buyer fee; delivery separate).";
}
$("offerForm").elements.baseAmount.addEventListener("input",updateOfferEstimate);
$("offerForm").addEventListener("submit",e=>{e.preventDefault();const form=e.currentTarget;run(async()=>{
 if(!selectedOfferPiece)throw new Error("This piece is unavailable.");
 const result=await request("/api/offers",{action:"make",listingId:selectedOfferPiece.id,baseAmount:Number(form.elements.baseAmount.value)});
 form.reset();history.replaceState(null,"","/account.html?section=offers");await refresh();status("Offer sent. Total including buyer fee: "+money(result.buyerTotal)+".");
});});
function offerCard(offer,enabled,checkoutEnabled){
 const card=el("article",undefined,"listing");
 const expired=offer.status==="pending"&&Date.parse(offer.expires_at)<=Date.now();
 card.append(el("h3",offer.title),el("p",(offer.direction==="received"?"Received":"Sent")+" · "+(expired?"expired":offer.status),"subtle"),el("p","Offer: "+money(offer.base_amount)),el("p",offer.direction==="received"?"Seller payout: "+money(Number(offer.base_amount)-Number(offer.seller_fee)):"Buyer total: "+money(Number(offer.base_amount)+Number(offer.buyer_fee))),el("p","Offer expires "+date(offer.expires_at),"subtle"));
 if(enabled&&!expired&&offer.direction==="received"&&offer.status==="pending"){
   const actions=el("div",undefined,"actions");
   const decide=decision=>async()=>{await request("/api/offers",{action:"decide",offerId:offer.id,decision});await refresh();status("Offer "+decision+".");};
   if(checkoutEnabled)actions.append(actionButton("Accept offer",decide("accepted")));
   actions.append(actionButton("Reject offer",decide("rejected")));card.append(actions);
 }
 return card;
}
async function refreshOffers(onlyForm=false){
 selectedOfferPiece=null;
 try{
   const {offers,enabled,checkoutEnabled}=await request("/api/offers");
   if(!enabled&&!offers.length){show("offersPanel",true);show("makeOfferPanel",false);$("offerList").hidden=false;$("offerList").replaceChildren(el("p","Offers are not open yet."));return;}
   show("offersPanel",true);
   $("offerList").hidden=onlyForm;
   $("offerList").replaceChildren(...(offers.length?offers.map(o=>offerCard(o,enabled,checkoutEnabled)):[el("p","No offers yet.","subtle")]));
   const wanted=new URLSearchParams(location.search).get("offer");
   if(!enabled||!wanted){show("makeOfferPanel",false);if(onlyForm){$("offerList").hidden=false;$("offerList").replaceChildren(el("p","Offers are currently unavailable."));}return;}
   const response=await fetch("/api/catalog?listingId="+encodeURIComponent(wanted),{cache:"no-store"});if(!response.ok)throw new Error("Collection unavailable.");
   const body=await response.json();
   const item=body.items.find(i=>i.id===wanted&&!i.earlyAccess);
   if(!item||!Number.isSafeInteger(item.askingPrice)||!Number.isInteger(item.buyerFeeBps)||item.askingPrice<2){show("makeOfferPanel",false);status("This piece is no longer available for offers.");return;}
   selectedOfferPiece=item;
   $("offerPieceTitle").textContent=item.title;
   $("offerForm").elements.baseAmount.max=String(item.askingPrice-1);
   show("makeOfferPanel",true);updateOfferEstimate();
 }catch{show("offersPanel",true);show("makeOfferPanel",false);$("offerList").hidden=false;$("offerList").replaceChildren(el("p","Offers are currently unavailable. Please try again later."));}
}
function deleteButton(label,confirmText,action,allowed=true){const b=actionButton(label,async()=>{if(window.confirm(confirmText))await action();});b.classList.add("delete-action");if(!allowed){b.disabled=true;b.title="Protected by an active order or reservation";b.setAttribute("aria-label",label+" unavailable while an order or reservation is active");}return b;}
function listingCard(row){const card=el("article",undefined,"listing");card.append(el("h3",row.title),el("p",row.status.replaceAll("_"," "),"subtle"),el("p",money(row.asking_price)));
 if(row.agreement_id&&!row.direct_approval){card.append(el("p","Exclusive period: "+date(row.starts_at)+" – "+date(row.expires_at)));if(row.terms_text)card.append(el("div",row.terms_text,"terms"));if(!row.seller_accepted_at&&Date.parse(row.expires_at)>Date.now())card.append(actionButton("Accept displayed agreement",async()=>{await request("/api/member",{action:"accept_agreement",agreementId:row.agreement_id});await refresh();status("Agreement acceptance recorded.");}));else if(row.seller_accepted_at)card.append(el("p","Accepted "+date(row.seller_accepted_at),"subtle"));}
 if(row.inspection_status)card.append(el("p","Inspection: "+row.inspection_status+(row.scheduled_at?" · "+new Date(row.scheduled_at).toLocaleString("en-UG"):""),"subtle"));
 if(["submitted","inspection"].includes(row.status)&&(!row.inspection_status||["requested","cancelled"].includes(row.inspection_status))){const when=el("input");when.type="datetime-local";when.setAttribute("aria-label","Preferred inspection time");const box=el("div",undefined,"admin-form");box.append(when,actionButton("Request inspection",async()=>{if(!when.value)throw new Error("Choose a preferred time.");await request("/api/member",{action:"request_inspection",listingId:row.id,preferredAt:new Date(when.value).toISOString()});await refresh();status("Inspection requested.");}));card.append(box);}
 if(row.status==="submitted"&&Number(row.photo_count)<10){const file=el("input");file.type="file";file.accept=photoAccept;file.setAttribute("aria-label","Additional item photo");const alt=el("input");alt.placeholder="Photo description";const permission=el("input");permission.type="checkbox";const consent=el("label","I authorize publication of this photo if approved.");consent.prepend(permission);const box=el("div",undefined,"admin-form");const fileLabel=el("label","Additional item photo");fileLabel.append(decorateFilePicker(file,"Choose photo"));box.append(fileLabel,alt,consent,actionButton("Add photo",async()=>{if(!permission.checked)throw new Error("Confirm photo publication permission.");const photo=await encodeFile(file.files?.[0]);if(!photo)throw new Error("Choose a photo.");await request("/api/member",{action:"add_submission_photo",listingId:row.id,photo,altText:alt.value,publicationConsent:true});await refresh();status("Photo added.");}));card.append(box);}
 if(["submitted","rejected"].includes(row.status))card.append(deleteButton("Delete listing","Delete this submission?",async()=>{await request("/api/member",{action:"delete_listing",listingId:row.id});await refresh();status("Listing deleted.");}));
 return card;
}
const mutateAdmin=async(data)=>{const result=await request("/api/admin",data);await refresh();status(data.action==="verify_seller"?"Seller verified successfully.":result.status==="published"?"Piece approved and published.":result.status==="rejected"?"Piece rejected. It will not appear in the collection.":result.status==="removed"||result.deleted==="listing"?"Listing deleted.":result.deleted==="order"?"Order deleted from the admin view.":result.deleted==="member"?"Member deleted and access revoked.":"Review updated.");};
async function loadPrivatePhoto(key,img){const t=await auth.token();if(!t.data?.token)throw new Error("Sign in again");const r=await fetch("/api/photo?review=1&id="+encodeURIComponent(key.slice(9)),{headers:{Authorization:"Bearer "+t.data.token},cache:"no-store"});if(!r.ok)throw new Error("Photo unavailable");const url=URL.createObjectURL(await r.blob());img.onload=()=>URL.revokeObjectURL(url);img.onerror=()=>URL.revokeObjectURL(url);img.src=url;img.hidden=false;}
const photoObserver=typeof IntersectionObserver==='function'?new IntersectionObserver(entries=>{for(const entry of entries){if(!entry.isIntersecting)continue;photoObserver.unobserve(entry.target);const img=entry.target.querySelector('img');if(img)loadPrivatePhoto(entry.target.dataset.photoKey,img).catch(()=>{});}}, {rootMargin:'150px'}):null;
function adminCard(row){
 const card=el("article",undefined,"listing admin-listing-card");card.dataset.listingId=row.id;card.dataset.adminSearchText=[row.title,row.display_name,row.status.replaceAll("_"," "),money(row.asking_price)].join(" ");const title=el("h4",row.title),state=el("span",row.status.replaceAll("_"," "),"admin-state");state.dataset.state=row.status;const header=el("div",undefined,"admin-card-heading");header.append(title,state);const meta=el("p",undefined,"admin-card-meta");meta.append(verifiedName(el("span"),row.display_name,Boolean(row.seller_verified_at))," · "+money(row.asking_price));card.append(header,meta);
 const pending=["submitted","inspection","agreement"].includes(row.status);
 const facts=el("dl",undefined,"admin-submission-facts");
 for(const [name,value] of [["Designer",row.designer],["Category",row.category],["Size",row.size],["Condition",row.condition],["Measurements",row.measurements],["Asking price",money(row.asking_price)],["Submitted",row.created_at?date(row.created_at):null],["Preferred inspection",row.preferred_at?new Date(row.preferred_at).toLocaleString("en-UG"):null]]){
  const pair=el("div");pair.append(el("dt",name),el("dd",value||"Not provided"));facts.append(pair);
 }
 card.append(facts);
 const story=el("div",undefined,"admin-submission-story");story.append(el("strong","Story behind the piece"),el("p",row.story||"Not provided"));card.append(story);
 const sellerState=el("p",row.seller_verified_at?"Verified seller":"Seller not verified","admin-review-note");card.append(sellerState);
 if(!row.seller_verified_at)card.append(actionButton("Verify seller",()=>mutateAdmin({action:"verify_seller",sellerId:row.seller_id})));
 if(pending){
  const approved=Number(row.photo_count)||0,photos=row.photos||[],needsPermission=approved===0&&photos.length>0;
  const review=el("div",undefined,"admin-approval-box");
  review.append(el("p",photos.length?photos.length+" submitted photo"+(photos.length===1?"":"s")+" · "+approved+" with publication permission":"No photos submitted. Add an authorized photo before publishing.","subtle"));
  let perm;
  if(needsPermission){perm=el("input");perm.type="checkbox";const label=el("label","I confirm permission to use the submitted photos publicly.");label.prepend(perm);review.append(label);}
  const actions=el("div",undefined,"admin-decision-actions");
  const approve=actionButton("Approve & publish",()=>{if(!row.seller_verified_at)throw new Error("Verify the seller first.");if(approved===0&&!perm?.checked)throw new Error("Confirm photo permission or add an authorized photo first.");return mutateAdmin({action:"approve_listing",listingId:row.id,confirmPhotoPermission:perm?.checked===true});});approve.className="button";
  const reject=actionButton("Reject piece",()=>{if(!window.confirm("Reject this piece? It will remain private."))return;return mutateAdmin({action:"reject",listingId:row.id});});reject.classList.add("admin-reject");
  actions.append(approve,reject);review.append(actions);if(row.drop_id)review.append(el("p","Exclusive drop · Scheduled release","subtle"));card.append(review);
 }else if(!row.direct_approval&&row.expires_at)card.append(el("p","Agreement expires "+date(row.expires_at),"subtle"));
 const detail=el("details",undefined,"listing-details");detail.append(el("summary","Review photos & additional options"));card.append(detail);
 const actions=el("div",undefined,"actions");detail.append(actions);
 const action=(title,data)=>actions.append(actionButton(title,()=>mutateAdmin({listingId:row.id,...data})));
 if(["submitted","inspection"].includes(row.status)){const input=el("input");input.type="datetime-local";input.setAttribute("aria-label","Confirmed inspection time");const box=el("div",undefined,"admin-form");box.append(input,actionButton("Confirm inspection time",()=>{if(!input.value)throw new Error("Choose a date and time.");return mutateAdmin({action:"schedule_inspection",listingId:row.id,scheduledAt:new Date(input.value).toISOString()});}));detail.append(box);}
 if(["submitted","inspection","agreement"].includes(row.status)&&adminDrops.length){const select=el("select");select.setAttribute("aria-label","Exclusive drop");const none=el("option","No exclusive drop");none.value="";select.append(none);for(const d of adminDrops.filter(d=>Date.parse(d.starts_at)>Date.now())){const opt=el("option",d.title);opt.value=d.id;select.append(opt);}select.value=row.drop_id||"";const box=el("div",undefined,"admin-form");box.append(select,actionButton("Assign collection drop",()=>mutateAdmin({action:"assign_drop",listingId:row.id,dropId:select.value||null})));detail.append(box);}
 
 if(row.status==="submitted")action("Start inspection",{action:"start_inspection"});
 if(row.status==="inspection"){
  const condition=el("input");condition.placeholder="Inspection condition";condition.setAttribute("aria-label","Inspection condition");const box=el("div",undefined,"admin-form");box.append(condition,actionButton("Record inspection",()=>mutateAdmin({action:"record_inspection",listingId:row.id,condition:condition.value})));detail.append(box);
  if(row.inspection_at&&row.seller_verified_at){const terms=el("textarea");terms.placeholder="Reviewed agreement terms";terms.setAttribute("aria-label","Agreement terms");const b=el("div",undefined,"admin-form");b.append(terms,actionButton("Prepare agreement",()=>mutateAdmin({action:"prepare_agreement",listingId:row.id,terms:terms.value})));detail.append(b);}
 }
 if(["submitted","inspection","agreement"].includes(row.status)){
  const file=el("input");file.type="file";file.accept=photoAccept;file.setAttribute("aria-label","Choose approved photo");
  const preview=el("img",undefined,"upload-preview");preview.alt="Selected photo preview";preview.hidden=true;
  const note=el("p","","subtle");note.setAttribute("role","status");
  let encoded="",selection=0;
  file.addEventListener("change",async()=>{
   const version=++selection;encoded="";preview.hidden=true;preview.removeAttribute("src");
   const chosen=file.files?.[0];if(!chosen){note.textContent="Choose a photo.";return;}
   note.textContent="Preparing photo…";
   try{const data=await photoDataUrl(chosen);
    if(version!==selection)return;encoded=String(data).split(",")[1];preview.src=String(data);preview.hidden=false;note.textContent=chosen.name;
   }catch(e){if(version===selection)note.textContent=errorMessage(e);}
  });
  const alt=el("input");alt.placeholder="Photo description";alt.setAttribute("aria-label","Photo description");alt.maxLength=200;
  const consent=el("input");consent.type="checkbox";const label=el("label","Permission confirmed");label.prepend(consent);
  const title=el("label","Approved photo");title.append(decorateFilePicker(file,"Choose photo"));
  const b=el("div",undefined,"admin-form photo-upload");b.append(title,note,preview,alt,label,actionButton("Upload approved photo",async()=>{
    if(!encoded)throw new Error("Choose a valid photo before uploading.");if(!alt.value.trim())throw new Error("Enter a photo description.");if(!consent.checked)throw new Error("Confirm permission first.");
    status("Uploading photo…");await request("/api/admin",{action:"add_photo",listingId:row.id,photo:encoded,altText:alt.value,consentConfirmed:true});await refresh();status("Photo uploaded and saved.");
  }));detail.append(b);
 }
 if(row.photos?.length){const gallery=el("div",undefined,"review-gallery");for(const photo of row.photos){const item=el("div",undefined,"review-photo");const img=el("img",undefined,"upload-preview");img.alt=photo.alt;img.hidden=true;item.dataset.photoKey=photo.key;item.append(el("p",photo.alt),el("p",photo.approved?"Approved":"Pending permission","subtle"),img,actionButton("View photo",()=>loadPrivatePhoto(photo.key,img)));if(!photo.approved&&["submitted","inspection","agreement"].includes(row.status)){const permission=el("input");permission.type="checkbox";const label=el("label","Permission confirmed");label.prepend(permission);item.append(label,actionButton("Approve photo",()=>{if(!permission.checked)throw new Error("Confirm permission before approving.");return mutateAdmin({action:"approve_photo",listingId:row.id,imageId:photo.id,consentConfirmed:true});}));}gallery.append(item);photoObserver?.observe(item);}card.insertBefore(gallery,card.querySelector(".admin-approval-box")||detail);}
 if(row.status==="expired"){const terms=el("textarea");terms.placeholder="Renewal agreement terms";terms.setAttribute("aria-label","Renewal terms");const box=el("div",undefined,"admin-form");box.append(terms,actionButton("Prepare renewal",()=>mutateAdmin({action:"renew_agreement",listingId:row.id,terms:terms.value})));detail.append(box);}
 
 
 card.append(deleteButton("Delete listing","Delete this listing from Wardrobe Vault? Orders and audit records will be preserved.",()=>mutateAdmin({action:"delete_listing",listingId:row.id}),row.can_delete===true));
 return card;
}
const notificationNames={"member.followed":"You have a new follower","offer.received":"New offer received","offer.accepted":"Your offer was accepted","offer.rejected":"Your offer was declined","inspection.started":"Inspection started","agreement.prepared":"Your listing agreement is ready","listing.published":"Your piece was published","listing.rejected":"Your piece was declined","listing.removed":"Your listing was removed","seller.new_piece":"A seller you follow has a new piece","inspection.scheduled":"Your inspection time was confirmed","concierge.updated":"Your concierge request has been updated","order.updated":"Your order status has been updated"};
$("deleteNotifications").addEventListener("click",()=>{if(window.confirm("Delete all your notifications?"))run(async()=>{await request("/api/member",{action:"delete_notifications"});await refresh();status("Notifications deleted.");});});
$("vaultPassphraseForm").addEventListener("submit",e=>{e.preventDefault();const form=e.currentTarget;run(async()=>{const passphrase=form.elements.passphrase.value;if(passphrase!==form.elements.confirm.value)throw new Error("The passphrases do not match.");if(!window.confirm("Set the Private Vault passphrase? Existing unlock sessions will expire."))return;await request("/api/admin",{action:"set_vault_passphrase",passphrase});form.reset();await refresh();status("Private Vault locked with the new passphrase.");});});
$("readNotifications").addEventListener("click",()=>run(async()=>{await request("/api/member",{action:"read_notifications"});await refresh();status("Notifications marked as read.");}));
$("coverForm").addEventListener("submit",e=>{e.preventDefault();const file=e.currentTarget.elements.photo.files?.[0];run(async()=>{const photo=await encodeFile(file);if(!photo)throw new Error("Select a cover image.");await request("/api/admin",{action:"set_cover",photo});$("coverPreview").src="/api/cover?v="+Date.now();document.querySelector(".account-editorial img").src="/api/cover?v="+Date.now();status("Cover photo updated.");});});
$("feesForm").addEventListener("submit",e=>{e.preventDefault();const f=new FormData(e.currentTarget);run(async()=>{await mutateAdmin({action:"set_fees",buyerBps:Math.round(Number(f.get("buyer"))*100),sellerBps:Math.round(Number(f.get("seller"))*100)});});});
function orderCard(o,admin=false){const card=el("article",undefined,"listing");const parties=el("p");if(admin)parties.append(verifiedName(el("span"),o.buyer,Boolean(o.buyer_verified_at))," · ",verifiedName(el("span"),o.seller,Boolean(o.seller_verified_at)));else parties.textContent=o.direction==="purchase"?"Purchase":"Sale";card.append(el("h3",o.title),el("p",o.status.replaceAll("_"," "),"subtle"),parties,el("p",o.direction==="sale"?"Seller payout: "+money(o.seller_payout):"Total: "+money(o.buyer_total)),el("p",date(o.created_at),"subtle"));if(admin){const next={paid:"collection",collection:"inspected",inspected:"shipped",shipped:"delivered",delivered:"payout_pending"}[o.status];if(next)card.append(actionButton("Mark "+next.replaceAll("_"," "),()=>mutateAdmin({action:"advance_order",orderId:o.id,status:next})));card.append(deleteButton("Delete order","Delete this order from the active admin view? Transaction history will be retained.",()=>mutateAdmin({action:"delete_order",orderId:o.id}),o.can_delete===true));}else if(o.direction==="purchase"&&o.status==="closed"&&!o.resold)card.append(actionButton("Resell this piece",async()=>{submitForm.elements.sourceOrderId.value=o.id;submitForm.elements.title.value=o.title;submitForm.elements.designer.value=o.designer||"";submitForm.elements.category.value=o.category||"Other";submitForm.elements.size.value=o.size||"";setSellerStep(0);history.pushState(null,"","/account.html?section=sell");await refresh();$("submissionPanel").scrollIntoView({behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth"});status("Add photos and a new story for fresh inspection.");}));return card;}
function renderMemberExtras(member){show("notificationsPanel",true);show("ordersPanel",true);const notices=member.notifications||[],orders=member.orders||[];show("deleteNotifications",notices.length>0);show("readNotifications",notices.some(n=>!n.read_at));$("notificationList").replaceChildren(...(notices.length?notices.map(n=>{const item=el("article",undefined,"listing");item.append(el("p",notificationNames[n.kind]||n.kind.replaceAll("."," ")+(n.read_at?"":" · New")),el("p",date(n.created_at)+(n.read_at?" · Read":" · Unread"),"subtle"),deleteButton("Delete","Delete this notification?",async()=>{await request("/api/member",{action:"delete_notification",notificationId:n.id});await refresh();}));return item;}):[el("p","No notifications yet.","subtle")]));$("orderList").replaceChildren(...(orders.length?orders.map(o=>orderCard(o)):[el("p","No purchases or sales yet.","subtle")]));}
function dateInput(value){return value?new Date(value).toISOString():null;}
$("dropForm").addEventListener("submit",e=>{e.preventDefault();const f=new FormData(e.currentTarget);run(()=>mutateAdmin({action:"create_drop",title:f.get("title"),startsAt:dateInput(f.get("startsAt")),earlyAt:dateInput(f.get("earlyAt"))}));});
$("promoForm").addEventListener("submit",e=>{e.preventDefault();const f=new FormData(e.currentTarget);run(()=>mutateAdmin({action:"promo_draft",code:f.get("code"),bps:Math.round(Number(f.get("discount"))*100),startsAt:dateInput(f.get("startsAt")),expiresAt:dateInput(f.get("expiresAt"))}));});
$("conciergeForm").addEventListener("submit",e=>{e.preventDefault();const form=e.currentTarget;run(async()=>{const f=new FormData(form);await request("/api/community",{action:"concierge",details:f.get("details"),budget:f.get("budget")?Number(f.get("budget")):null});form.reset();await refresh();status("Your request has been sent.");});});
async function renderConcierge(){try{const r=await request("/api/community");show("conciergePanel",true);$("conciergeList").replaceChildren(...(r.requests.length?r.requests.map(x=>{const card=el("article",undefined,"listing");card.append(el("p",x.details),el("p",x.status+" · "+date(x.created_at),"subtle"));return card;}):[el("p","No requests yet.","subtle")]));}catch{}}
let activeAdminSection=adminSection(location.hash);
let auditOffset=0,auditNextOffset=null,auditVersion=0,auditTimer;
function renderAuditHistory(data){
 auditOffset=Number(data.offset)||0;auditNextOffset=Number.isInteger(data.nextOffset)?data.nextOffset:null;
 const rows=Array.isArray(data.rows)?data.rows:[];
 $("auditPrevious").disabled=auditOffset===0;$("auditNext").disabled=auditNextOffset===null;
 $("auditPage").textContent=rows.length?"Records "+(auditOffset+1)+"–"+(auditOffset+rows.length):"No records";
 const host=$("adminAudit");host.replaceChildren();
 if(!rows.length){host.append(el("p","No matching audit activity.","audit-empty"));return;}
 const table=el("table",undefined,"audit-table"),thead=el("thead"),head=el("tr");
 for(const label of ["Activity","Performed by","Time (EAT)"]){const th=el("th",label);th.scope="col";head.append(th);}thead.append(head);table.append(thead);
 for(const group of auditGroups(rows)){const body=el("tbody"),dayRow=el("tr",undefined,"audit-day"),day=el("th",group.day);day.colSpan=3;day.scope="rowgroup";dayRow.append(day);body.append(dayRow);
  for(const event of group.events){const row=el("tr",undefined,"audit-event"),activity=el("td"),actor=el("td"),timeCell=el("td"),time=el("time",event.time);
   activity.className="audit-activity";activity.append(el("strong",event.label),el("span",event.categoryLabel,"audit-category"));
   if(event.entity_id){const ref=el("details",undefined,"audit-reference");ref.append(el("summary","Reference"),el("code",String(event.entity_id)));activity.append(ref);}
   actor.className="audit-actor";actor.dataset.label="Performed by";actor.append(verifiedName(el("span"),event.display_name||"System",Boolean(event.seller_verified_at)));
   timeCell.className="audit-time";timeCell.dataset.label="Time (EAT)";if(event.iso)time.dateTime=event.iso;timeCell.append(time);row.append(activity,actor,timeCell);body.append(row);}
  table.append(body);
 }host.append(table);
}
async function loadAdminAudit(offset=0){
 if(!adminPage||$("adminPanel").hidden||activeAdminSection!=="admin-audit")return;
 const version=++auditVersion;const host=$("adminAudit");host.setAttribute("aria-busy","true");$("auditFeedback").textContent="";$("auditPrevious").disabled=true;$("auditNext").disabled=true;
 const params=new URLSearchParams({view:"audit",q:$("auditSearch").value.trim(),category:$("auditCategory").value,period:$("auditPeriod").value,offset:String(offset)});
 try{const data=await request("/api/admin?"+params);if(version!==auditVersion||$("adminPanel").hidden)return;renderAuditHistory(data);}
 catch(error){if(version!==auditVersion)return;if([401,403].includes(error.status)){hideWorkspace();clearAdminRecords();status(errorMessage(error));return;}$("auditFeedback").textContent="Unable to load audit history. Try again."; $("auditPrevious").disabled=auditOffset===0;$("auditNext").disabled=auditNextOffset===null;}
 finally{if(version===auditVersion)host.setAttribute("aria-busy","false");}
}
$("auditFilters").addEventListener("submit",e=>{e.preventDefault();clearTimeout(auditTimer);loadAdminAudit(0);});
$("auditSearch").addEventListener("input",()=>{clearTimeout(auditTimer);auditTimer=setTimeout(()=>loadAdminAudit(0),250);});
for(const id of ["auditCategory","auditPeriod"])$(id).addEventListener("change",()=>{clearTimeout(auditTimer);loadAdminAudit(0);});
$("auditClear").addEventListener("click",()=>{$("auditFilters").reset();clearTimeout(auditTimer);loadAdminAudit(0);});
$("auditPrevious").addEventListener("click",()=>{if(auditOffset>0)loadAdminAudit(Math.max(0,auditOffset-40));});
$("auditNext").addEventListener("click",()=>{if(auditNextOffset!==null)loadAdminAudit(auditNextOffset);});
const adminIcons={"admin-overview":"grid","admin-listings":"image","admin-orders":"bag","admin-members":"people","admin-concierge":"message","admin-drops":"clock","admin-promotions":"tag","admin-settings":"lock","admin-audit":"receipt"};
for(const link of document.querySelectorAll(".admin-nav-link")){const icon=adminIcons[link.getAttribute("href").slice(1)];if(icon){const label=el("span",link.textContent);link.replaceChildren(uiIcon(icon),label);}}

function applyAdminSearch(){
 for(const input of document.querySelectorAll("[data-admin-search]")){
  const id=input.dataset.adminSearch,records=[...$(id).children].filter(x=>x.classList.contains("listing")||x.classList.contains("admin-audit-row"));
  let count=0;for(const row of records){const visible=recordMatches(row.dataset.adminSearchText||row.textContent,input.value);row.hidden=!visible;if(visible)count++;}
  const label=document.querySelector('[data-admin-count="'+id+'"]'),empty=document.querySelector('[data-admin-empty="'+id+'"]');
  label.textContent=records.length?count+" of "+records.length+" records":"0 records";
  empty.hidden=records.length===0||count!==0;
 }
}
function switchAdminSection(section,scroll=false){
 activeAdminSection=adminSection(section);
 for(const panel of document.querySelectorAll("[data-admin-section]"))panel.hidden=panel.id!==activeAdminSection;
 for(const link of document.querySelectorAll(".admin-nav-link")){if(link.getAttribute("href")==="#"+activeAdminSection)link.setAttribute("aria-current","page");else link.removeAttribute("aria-current");}
 if(activeAdminSection==="admin-audit")loadAdminAudit(0);
 if(scroll){window.scrollTo({top:0,behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth"});const heading=$(activeAdminSection).querySelector("h3");heading?.setAttribute("tabindex","-1");heading?.focus({preventScroll:true});}
}
for(const link of document.querySelectorAll("[data-admin-link]"))link.addEventListener("click",event=>{event.preventDefault();const hash=link.getAttribute("href");if(location.hash!==hash)history.pushState(null,"",hash);switchAdminSection(hash,true);});
for(const input of document.querySelectorAll("[data-admin-search]"))input.addEventListener("input",applyAdminSearch);
function restoreAdminSection(){if(adminPage&&!$("adminPanel").hidden&&activeAdminSection!==adminSection(location.hash))switchAdminSection(location.hash);}
window.addEventListener("hashchange",restoreAdminSection);window.addEventListener("popstate",restoreAdminSection);
function clearAdminRecords(){photoObserver?.disconnect();auditVersion++;clearTimeout(auditTimer);auditOffset=0;auditNextOffset=null;$("auditFilters").reset();$("auditFeedback").textContent="";$("adminAudit").setAttribute("aria-busy","false");$("auditPage").textContent="";for(const id of ["adminMetrics","adminMembers","adminDrops","adminPromos","adminConcierge","adminOrders","adminListings","adminAudit"])$(id).replaceChildren();}
function renderAdminExtras(r){$("vaultConfiguration").textContent=r.vaultConfigured?"Passphrase set":"Passphrase not set";$("vaultPassphraseSave").textContent=r.vaultConfigured?"Change passphrase":"Set passphrase";adminDrops=r.drops||[];const metrics=r.metrics||{};$("adminMetrics").replaceChildren(...[["Members",metrics.members],["Pending review",metrics.pending],["Published",metrics.published],["Completed orders",metrics.completed],["Completed commission",money(metrics.revenue||0)]].map(([label,value])=>{const box=el("div",undefined,"metric");box.append(el("strong",String(value??0)),el("p",label,"subtle"));return box;}));
 $("adminMembers").replaceChildren(...((r.profiles||[]).length?r.profiles.map(p=>{const card=el("div",undefined,"listing");card.append(verifiedName(el("h4"),p.display_name,Boolean(p.seller_verified_at)),el("p",p.role+" · "+(p.seller_verified_at?"Verified":"Not verified")+" · "+(p.private_vault_access?"Private access granted":"Standard access"),"subtle"),actionButton(p.private_vault_access?"Revoke private access":"Grant private access",()=>mutateAdmin({action:"private_access",profileId:p.id,enabled:!p.private_vault_access})));if(!p.seller_verified_at){const verify=actionButton("Verify seller",()=>mutateAdmin({action:"verify_seller",sellerId:p.id}));verify.className="button";card.append(verify);}if(p.role==="member")card.append(deleteButton("Delete member","Delete this member? Their marketplace access and Private Vault access will be revoked, and their listings removed.",()=>mutateAdmin({action:"delete_member",profileId:p.id}),p.can_delete===true));return card;}):[el("p","No members yet.","subtle")]));
 $("adminDrops").replaceChildren(...(adminDrops.length?adminDrops.map(d=>{const card=el("article",undefined,"listing");card.append(el("h4",d.title),el("p","Public release · "+new Date(d.starts_at).toLocaleString("en-UG"),"subtle"));if(d.can_delete)card.append(deleteButton("Delete drop","Delete this empty collection drop?",()=>mutateAdmin({action:"delete_drop",dropId:d.id})));return card;}):[el("p","No exclusive drops yet.","subtle")]));
 $("adminPromos").replaceChildren(...((r.promos||[]).length?r.promos.map(p=>{const card=el("article",undefined,"listing");card.append(el("h4",p.code),el("p",p.percentage_bps/100+"% · Draft","subtle"));card.append(deleteButton("Delete draft","Delete this promotion draft?",()=>mutateAdmin({action:"delete_promo",promoId:p.id})));return card;}):[el("p","No promotion drafts yet.","subtle")]));
 $("adminConcierge").replaceChildren(...((r.concierge||[]).length?r.concierge.map(c=>{const card=el("article",undefined,"listing");card.append(el("h3",c.display_name),el("p",c.details),el("p",c.status+(c.budget_ugx?" · "+money(c.budget_ugx):""),"subtle"));if(c.status==="submitted")card.append(actionButton("Mark reviewed",()=>mutateAdmin({action:"concierge_status",requestId:c.id,status:"reviewed"})));if(c.status!=="closed")card.append(actionButton("Close request",()=>mutateAdmin({action:"concierge_status",requestId:c.id,status:"closed"})));else card.append(deleteButton("Delete request","Delete this closed concierge request?",()=>mutateAdmin({action:"delete_concierge",requestId:c.id})));return card;}):[el("p","No concierge requests yet.","subtle")]));
}
async function renderCheckout(profileId){
 const host=$("checkoutContent"),id=new URLSearchParams(location.search).get("purchase");host.replaceChildren(el("p","Checking piece availability…"));
 if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id||"")){host.replaceChildren(el("p","This piece is unavailable."));return;}
 try{
  const data=await request("/api/catalog?listingId="+encodeURIComponent(id)),item=data.items?.find(i=>i.id===id&&!i.earlyAccess);
  if(!item||item.sellerId===profileId||!Number.isSafeInteger(item.askingPrice)||!Number.isSafeInteger(item.price)||item.price<item.askingPrice){host.replaceChildren(el("p","This piece is unavailable for purchase."));return;}
  const summary=el("div",undefined,"checkout-summary"),piece=el("div",undefined,"checkout-piece"),description=el("div");
  if(item.imageUrl){const photo=el("img");photo.src=item.imageUrl;photo.alt=item.title;piece.append(photo);}
  description.append(el("h2",item.title),el("p",[item.designer,item.size].filter(Boolean).join(" · ")));piece.append(description);summary.append(piece);
  const details=el("dl");for(const [label,value] of [["Asking price",money(item.askingPrice)],["Buyer fee",money(item.price-item.askingPrice)],["Total before delivery",money(item.price)]]){const line=el("div",undefined,label==="Total before delivery"?"checkout-total":undefined);line.append(el("dt",label),el("dd",value));details.append(line);}summary.append(details);
  const pay=el("button","Pay with Flutterwave","button");pay.disabled=true;pay.type="button";
  const note=el("p","Online payment is not available yet. No order has been placed and no payment will be taken.","checkout-notice");note.prepend(uiIcon("lock"));summary.append(pay,note);
  $("checkoutBack").href="/?piece="+encodeURIComponent(id);host.replaceChildren(summary);
 }catch{host.replaceChildren(el("p","Unable to load checkout. Please try again."));}
}

let renderedUser=null;
function finishAccountLoading(){document.body.classList.remove("account-loading");document.querySelector(".account-main").removeAttribute("aria-busy");}
function hideWorkspace(){delete $("memberPanel").dataset.memberSection;for(const id of ["vaultMenu","checkoutPanel","profilePanel","profileDetailsPanel","socialPanel","profileLink","vaultPanel","adminPanel","adminLink","adminDenied","offersPanel","ordersPanel","notificationsPanel","conciergePanel"])show(id,false);}
let peopleOffset=0,peopleQuery="",peopleData=null;
const personHref=id=>"/account.html?person="+encodeURIComponent(id);
const peopleHref=(list,id="")=>"/account.html?people="+list+(id?"&person="+encodeURIComponent(id):"");
function personLink(label,href,cls="text-action"){const a=el("a",label,cls);a.href=href;return a;}
function personInitials(name){return String(name||"Member").trim().split(/\s+/u).slice(0,2).map(x=>Array.from(x)[0]?.toLocaleUpperCase()||"").join("")||"WV";}
function paintAvatar(node,name,key,{eager=false,confirm=false}={}){
 const initials=personInitials(name);
 if(typeof key!=="string"||!/^uploaded\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(key)){node.textContent=initials;return Promise.resolve();}
 const img=el("img");img.alt="";img.decoding="async";img.loading=eager?"eager":"lazy";const src="/api/photo?avatar=1&id="+encodeURIComponent(key.slice(9));
 if(confirm){
  // Keep the old image until the new server-backed image has actually loaded.
  return new Promise((resolve,reject)=>{
   const timeout=setTimeout(()=>reject(new Error("Photo saved, but it could not be loaded. Refresh to see it.")),15000);
   img.addEventListener("load",()=>{clearTimeout(timeout);node.replaceChildren(img);resolve();},{once:true});
   img.addEventListener("error",()=>{clearTimeout(timeout);reject(new Error("Photo saved, but it could not be displayed. Refresh to try again."));},{once:true});
   img.src=src;
  });
 }
 node.textContent=initials;img.addEventListener("error",()=>{if(node.contains(img))node.textContent=initials;},{once:true});img.src=src;node.replaceChildren(img);return Promise.resolve();
}
function followControl(person,selfId){
 if(person.id===selfId)return el("span","You","profile-role");
 const control=actionButton(person.followed_by_me?"Following":"Follow",async()=>{await request("/api/community",{action:"follow",profileId:person.id,enabled:!person.followed_by_me});await loadPeople(false);});
 control.className=person.followed_by_me?"text-action follow-control is-following":"button follow-control";control.setAttribute("aria-pressed",String(person.followed_by_me));control.setAttribute("aria-label",(person.followed_by_me?"Unfollow ":"Follow ")+person.display_name);return control;
}
function renderPersonSummary(data){
 for(const node of document.querySelectorAll("#socialPanel .social-tabs,#peopleSearchForm,#peopleList"))node.hidden=personOnly;
 const p=data.person,showPerson=Boolean(personId);show("personSummary",showPerson);
 if(showPerson){paintAvatar($("personAvatar"),p.display_name,p.avatar_key);verifiedName($("personName"),p.display_name,p.verified_seller===true);$("personFollowers").textContent=p.followers_count;$("personFollowing").textContent=p.following_count;$("personFollowersLink").href=peopleHref("followers",p.id);$("personFollowingLink").href=peopleHref("following",p.id);const actions=[followControl(p,data.selfId)];if(p.verified_seller)actions.push(personLink("View wardrobe","/?seller="+encodeURIComponent(p.id)));$("personActions").replaceChildren(...actions);}
 for(const [id,list] of [["discoverPeopleTab","discover"],["followersTab","followers"],["followingTab","following"]]){const a=$(id);a.href=peopleHref(list,list==="discover"?"":personId);if(list===socialList)a.setAttribute("aria-current","page");else a.removeAttribute("aria-current");}
}
function peopleCard(person,selfId){
 const row=el("article",undefined,"people-card"),avatar=el("div",personInitials(person.display_name),"people-avatar");avatar.setAttribute("aria-hidden","true");paintAvatar(avatar,person.display_name,person.avatar_key);const info=el("div",undefined,"people-info"),name=personLink(person.display_name,person.id===selfId?"/account.html?profile=1":personHref(person.id),"people-name");verifiedName(name,person.display_name,person.verified_seller===true);info.append(name);info.append(el("span",person.followers_count+" "+(person.followers_count===1?"follower":"followers"),"people-counter"));row.append(avatar,info,followControl(person,selfId));return row;
}
async function loadPeople(append=false){
 if(!append)peopleOffset=0;
 const q=new URLSearchParams({mode:"social",list:socialList,q:peopleQuery,offset:String(peopleOffset)});if(personId)q.set("person",personId);
 const data=await request("/api/community?"+q);peopleData=data;renderPersonSummary(data);const rows=data.people.map(p=>peopleCard(p,data.selfId));
 if(!append)$("peopleList").replaceChildren(...(rows.length?rows:[el("p","No people found.","subtle")]));else $("peopleList").append(...rows);
 show("peopleMore",!personOnly&&data.hasMore);peopleOffset=data.nextOffset;
}
$("peopleSearchForm").addEventListener("submit",e=>{e.preventDefault();peopleQuery=String(new FormData(e.currentTarget).get("search")||"").trim();run(()=>loadPeople());});
$("peopleMore").addEventListener("click",()=>run(()=>loadPeople(true)));
function renderProfile(user,profile){
 const view=profileView(user,profile);
 paintAvatar($("profileAvatar"),view.name,profile?.avatar_key,{eager:true});show("removeProfilePhoto",Boolean(profile?.avatar_key));verifiedName($("profileDisplayName"),view.name,view.sellerVerified);$("profileRole").textContent=view.role;
 $("profileEmail").textContent=view.email;$("profileEmailStatus").textContent=view.emailStatus;show("profileEmailStatus",Boolean(view.emailStatus));$("profileEmailStatus").dataset.verified=String(view.emailVerified);
 $("profileJoined").textContent=view.joined?date(view.joined):"—";$("profileSellerStatus").textContent=view.sellerStatus;$("profileSellerStatus").dataset.verified=String(view.sellerVerified);
 $("editProfileForm").elements.displayName.value=view.name;
}
async function refresh(){
 const verifiedLanding=pageParams.get("verified")==="1"&&!adminPage&&!sellingPage&&!profilePage&&!socialPage;
 const session=await auth.getSession(verifiedLanding?{query:{disableCookieCache:true}}:undefined);
 if(session.error)throw new Error(session.error.message||"Account unavailable");
 const user=session.data?.user;
 if(user&&user.emailVerified!==true){hideWorkspace();clearAdminRecords();renderedUser=null;finishAccountLoading();if(verificationEmail!==user.email)verificationMode(user.email,{fromSession:true});return;}
 const identity=user?(user.id||user.email||null):null;const sameUser=identity!==null&&identity===renderedUser;renderedUser=identity;if(!sameUser){hideWorkspace();clearAdminRecords();$("profileFeedback").textContent="";$("profilePhotoStatus").textContent="";$("profilePhotoForm").reset();$("editProfileForm").reset();}show("authPanel",!user);show("memberPanel",!!user);
 if(!user){finishAccountLoading();clearAdminRecords();status("");return;}
 $("memberIdentity").textContent=user.name||user.email||"Signed in";show("sellBackLink",sellingPage||adminPage||profilePage||socialPage);
 let member;
 try{const section=memberSection(location.search,location.hash,sellingPage),view=profilePage?"profile":adminPage||socialPage?"identity":["listings","orders","notifications"].includes(section)?section:"identity";try{member=await request("/api/member?view="+view);}catch(error){
   // First-time verified members already supplied their name during registration.
   // Provision only when there is no existing profile; all server authorization still applies.
   if(!verifiedLanding||error.status!==409||typeof user.name!=="string"||!user.name.trim())throw error;
   await request("/api/member",{action:"profile",displayName:user.name.trim().slice(0,100)});
   member=await request("/api/member?view="+view);
  }}catch(e){if(e.status!==409){if([401,403].includes(e.status)){hideWorkspace();clearAdminRecords();}throw e;}hideWorkspace();finishAccountLoading();if(adminPage){clearAdminRecords();show("adminDenied",true);status("");return;}show("profilePanel",true);$("profileForm").elements.displayName.value=user.name||"";status("");return;}
 verifiedName($("memberIdentity"),member.profile?.display_name||user.name||user.email||"Signed in",Boolean(member.profile?.seller_verified_at));
 if(profilePage){hideWorkspace();show("adminLink",member.profile?.role==="admin");show("profileDetailsPanel",true);finishAccountLoading();renderProfile(user,member.profile);const listingCount=Number(member.listingCount||0);$("profileListings").textContent=listingCount>=100?"100+":String(listingCount);const unread=Number(member.unreadCount||0);$("profileUnread").textContent=unread>=50?"50+":String(unread);show("profileUnread",unread>0);$("profileFollowers").textContent="—";$("profileFollowing").textContent="—";status("");try{const data=await request("/api/community?mode=social");$("profileFollowers").textContent=data.person.followers_count;$("profileFollowing").textContent=data.person.following_count;}catch{}return;}
 if(socialPage){hideWorkspace();show("adminLink",member.profile?.role==="admin");show("socialPanel",true);finishAccountLoading();status("");await loadPeople();return;}
 if(adminPage){
  if(member.profile?.role!=="admin"){hideWorkspace();finishAccountLoading();clearAdminRecords();show("adminDenied",true);status("");return;}
  const openIds=new Set([...document.querySelectorAll("#adminListings details[open]")].map(n=>n.closest("[data-listing-id]")?.dataset.listingId));
  let r;$("adminPanel").setAttribute("aria-busy","true");try{r=await request("/api/admin");}catch(e){if([401,403,409].includes(e.status)){hideWorkspace();clearAdminRecords();}throw e;}finally{$("adminPanel").removeAttribute("aria-busy");}
  show("adminDenied",false);show("profilePanel",false);show("adminLink",true);finishAccountLoading();show("adminPanel",true);renderAdminExtras(r);
  if(r.fees){$("feesForm").elements.buyer.value=r.fees.buyer_bps/100;$("feesForm").elements.seller.value=r.fees.seller_bps/100;}
  $("adminOrders").replaceChildren(...(r.orders.length?r.orders.map(o=>orderCard(o,true)):[el("p","No orders yet.","subtle")]));
  renderAuditHistory({rows:r.audit||[],offset:0,nextOffset:r.auditNextOffset});
  photoObserver?.disconnect();$("adminListings").replaceChildren(...(r.listings.length?r.listings.map(adminCard):[el("p","No submissions to review.","subtle")]));
  for(const row of document.querySelectorAll("#adminListings [data-listing-id]"))if(openIds.has(row.dataset.listingId))row.querySelector("details").open=true;
  switchAdminSection(activeAdminSection);applyAdminSearch();status("");return;
 }
 if(!sellingPage&&pageParams.get("shop")==="private"){location.replace("/?view=private");return;}
 const section=memberSection(location.search,location.hash,sellingPage);
 hideWorkspace();$("memberPanel").dataset.memberSection=section;
 $("accountHeading").textContent=memberTitle(section);document.title=memberTitle(section)+" — Wardrobe Vault";
 show("profileLink",section==="vault");show("sellBackLink",section!=="vault");$("sellBackLink").textContent="My vault";
 show("adminLink",member.profile?.role==="admin");if(member.profile?.role!=="admin"||section!=="vault")clearAdminRecords();
 finishAccountLoading();status("");
 if(section==="vault"){show("vaultMenu",true);if(verifiedLanding){status("Email verified.");pageParams.delete("verified");history.replaceState(history.state,"","/account.html");}return;}
 if(section==="checkout"){show("checkoutPanel",true);await renderCheckout(member.profile?.id);return;}
 if(section==="sell"){show("vaultPanel",true);show("myListingsPanel",false);show("submissionPanel",true);try{const r=await fetch("/api/catalog",{cache:"no-store"});const d=await r.json();if(Number.isInteger(d.fees?.seller_bps))sellerFeeBps=d.fees.seller_bps;sellerEstimate();}catch{}return;}
 if(section==="listings"){show("vaultPanel",true);show("myListingsPanel",true);show("submissionPanel",false);const listings=member.listings||[];$("listings").replaceChildren(...(listings.length?listings.map(listingCard):[el("p","No pieces submitted yet.","subtle")]));return;}
 if(section==="orders"||section==="notifications"){renderMemberExtras(member);show("notificationsPanel",section==="notifications");show("ordersPanel",section==="orders");return;}
 if(section==="offers"||section==="offer"){await refreshOffers(section==="offer");return;}
 if(section==="concierge"){show("conciergePanel",true);await renderConcierge();return;}
}
window.addEventListener("popstate",()=>{if(!adminPage&&!profilePage&&!socialPage&&!sellingPage&&auth)run(refresh);});
try{const config=await (window.wvAuthConfigRequest||fetch("/api/auth-config",{cache:"no-store"}));delete window.wvAuthConfigRequest;if(!config?.ok)throw new Error("Account service is not open yet.");const {baseUrl,providers={},emailRecovery}=await config.json();auth=createAuthClient(baseUrl);recoveryAvailable=emailRecovery===true;googleAvailable=providers.google===true;appleAvailable=providers.apple===true;show("googleSignIn",googleAvailable);show("appleSignIn",appleAvailable);recoveryMode(false);await refresh();}catch(e){status(errorMessage(e));}finally{finishAccountLoading();}
