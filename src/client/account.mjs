import { createAuthClient } from "@neon/auth";
const $=id=>document.getElementById(id), show=(id,on)=>{$(id).hidden=!on;};
const el=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;};
let auth,signUp=false,busy=false,recoveryEmail="",recoveryAvailable=false,googleAvailable=false,appleAvailable=false;
function status(msg){$("accountStatus").textContent=msg;}
function errorMessage(error){return typeof error?.message==="string"?error.message:"Please try again."}
async function request(path,data){
 const t=await auth.token();if(t.error||!t.data?.token)throw new Error("Your session has expired. Please sign in again.");
 const response=await fetch(path,{method:data?"POST":"GET",headers:{Authorization:"Bearer "+t.data.token,...(data?{"Content-Type":"application/json"}:{})},body:data?JSON.stringify(data):undefined,cache:"no-store"});
 const body=await response.json();
 if(!response.ok){const error=new Error(body.error||"Request failed");error.status=response.status;throw error;}
 return body;
}
async function run(action){if(busy)return;busy=true;for(const b of document.querySelectorAll("button"))b.disabled=true;try{await action();}catch(e){status(errorMessage(e));}finally{busy=false;for(const b of document.querySelectorAll("button"))b.disabled=false;}}
function authMode(){show("forgotPassword",!signUp&&recoveryAvailable);show("nameLabel",signUp);$("nameLabel").querySelector("input").required=signUp;$("authTitle").textContent=signUp?"Create an account":"Sign in";$("authSubmit").textContent=signUp?"Create account":"Sign in";$("switchAuth").textContent=signUp?"Already have an account? Sign in":"Create an account";$("authForm").elements.password.autocomplete=signUp?"new-password":"current-password";}
function recoveryMode(on){
 show("authForm",!on);show("switchAuth",!on);show("socialOptions",!on&&(googleAvailable||appleAvailable));show("recoveryPanel",on);
 if(on){$("authTitle").textContent="Reset your password";show("recoveryEmailForm",true);show("recoveryCodeForm",false);$("recoveryEmailForm").elements.email.value=$("authForm").elements.email.value;recoveryEmail="";$("recoveryCodeForm").reset();}
 else{recoveryEmail="";$("recoveryCodeForm").reset();authMode();}
}
$("togglePassword").addEventListener("click",()=>{const input=$("passwordInput"),visible=input.type==="password";input.type=visible?"text":"password";$("togglePassword").textContent=visible?"Hide":"Show";$("togglePassword").setAttribute("aria-label",visible?"Hide password":"Show password");$("togglePassword").setAttribute("aria-pressed",String(visible));});
$("forgotPassword").addEventListener("click",()=>{if(recoveryAvailable){recoveryMode(true);status("");}});
$("backToSignIn").addEventListener("click",()=>{recoveryMode(false);status("");});
async function sendRecovery(email){const r=await auth.forgetPassword.emailOtp({email});if(r.error)throw new Error("Unable to request a code right now. Please try again later.");recoveryEmail=email;show("recoveryEmailForm",false);show("recoveryCodeForm",true);status("If the address is registered, a verification code will be sent. Check your inbox.");}
$("recoveryEmailForm").addEventListener("submit",e=>{e.preventDefault();const email=e.currentTarget.elements.email.value.trim();run(()=>sendRecovery(email));});
$("resendCode").addEventListener("click",()=>{if(recoveryEmail)run(()=>sendRecovery(recoveryEmail));});
$("recoveryCodeForm").addEventListener("submit",e=>{e.preventDefault();const form=e.currentTarget;run(async()=>{const f=new FormData(form);if(f.get("password")!==f.get("confirm"))throw new Error("The passwords do not match.");if(!recoveryEmail)throw new Error("Request a new code first.");const r=await auth.emailOtp.resetPassword({email:recoveryEmail,otp:String(f.get("otp")),password:String(f.get("password"))});if(r.error)throw new Error("The code may be invalid or expired. Try again or request a new code.");form.reset();recoveryMode(false);status("Password updated. Please sign in with your new password.");});});
function social(provider){return run(async()=>{const r=await auth.signIn.social({provider,callbackURL:location.origin+"/account.html"});if(r.error)throw new Error("Unable to continue with "+provider+". Please try again.");});}
$("googleSignIn").addEventListener("click",()=>{if(googleAvailable)social("google");});
$("appleSignIn").addEventListener("click",()=>{if(appleAvailable)social("apple");});
$("switchAuth").addEventListener("click",()=>{signUp=!signUp;authMode();});
$("authForm").addEventListener("submit",e=>{e.preventDefault();const form=e.currentTarget;run(async()=>{const f=new FormData(form);const data={email:String(f.get("email")),password:String(f.get("password"))};const result=signUp?await auth.signUp.email({...data,name:String(f.get("name"))}):await auth.signIn.email(data);form.reset();if(result.error)throw new Error(signUp?"Unable to create an account. Please check your details or try again.":"Unable to sign in. Check your details or try again later.");await refresh();});});
$("signOut").addEventListener("click",()=>run(async()=>{const r=await auth.signOut();if(r.error)throw new Error(r.error.message);await refresh();}));
$("profileForm").addEventListener("submit",e=>{e.preventDefault();run(async()=>{await request("/api/member",{action:"profile",displayName:String(new FormData(e.currentTarget).get("displayName"))});await refresh();status("Your profile is saved.");});});
$("submitForm").addEventListener("submit",e=>{e.preventDefault();const form=e.currentTarget;run(async()=>{const f=Object.fromEntries(new FormData(form));await request("/api/member",{...f,action:"submit",askingPrice:Number(f.askingPrice)});form.reset();await refresh();status("Your piece was submitted for review.");});});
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
 form.reset();history.replaceState(null,"","/account.html");await refresh();status("Offer sent. Total including buyer fee: "+money(result.buyerTotal)+".");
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
async function refreshOffers(){
 show("offersPanel",false);show("makeOfferPanel",false);selectedOfferPiece=null;
 try{
   const {offers,enabled,checkoutEnabled}=await request("/api/offers");
   if(!enabled&&!offers.length)return;
   show("offersPanel",true);
   $("offerList").replaceChildren(...(offers.length?offers.map(o=>offerCard(o,enabled,checkoutEnabled)):[el("p","No offers yet.","subtle")]));
   const wanted=new URLSearchParams(location.search).get("offer");
   if(!enabled||!wanted)return;
   const response=await fetch("/api/catalog",{cache:"no-store"});if(!response.ok)throw new Error("Collection unavailable.");
   const body=await response.json();
   const item=body.items.find(i=>i.id===wanted);
   if(!item||!Number.isSafeInteger(item.askingPrice)||!Number.isInteger(item.buyerFeeBps)||item.askingPrice<2){status("This piece is no longer available for offers.");return;}
   selectedOfferPiece=item;
   $("offerPieceTitle").textContent=item.title;
   $("offerForm").elements.baseAmount.max=String(item.askingPrice-1);
   show("makeOfferPanel",true);updateOfferEstimate();
 }catch{show("offersPanel",false);if(new URLSearchParams(location.search).has("offer"))status("Offers are currently unavailable. Please try again later.");}
}
function listingCard(row){const card=el("article",undefined,"listing");card.append(el("h3",row.title),el("p",row.status.replaceAll("_"," "),"subtle"),el("p",money(row.asking_price)));
 if(row.agreement_id){card.append(el("p","Exclusive period: "+date(row.starts_at)+" – "+date(row.expires_at)));if(row.terms_text)card.append(el("div",row.terms_text,"terms"));if(!row.seller_accepted_at&&Date.parse(row.expires_at)>Date.now())card.append(actionButton("Accept displayed agreement",async()=>{await request("/api/member",{action:"accept_agreement",agreementId:row.agreement_id});await refresh();status("Agreement acceptance recorded.");}));else if(row.seller_accepted_at)card.append(el("p","Accepted "+date(row.seller_accepted_at),"subtle"));}
 return card;
}
const mutateAdmin=async(data)=>{await request("/api/admin",data);await refresh();status("Review updated.");};
function adminCard(row){
 const card=el("article",undefined,"listing");card.append(el("h3",row.title),el("p",row.display_name+" · "+row.status+" · "+money(row.asking_price)),el("p",row.expires_at?"Expires "+date(row.expires_at):"No agreement","subtle"));
 const actions=el("div",undefined,"actions");card.append(actions);
 const action=(title,data)=>actions.append(actionButton(title,()=>mutateAdmin({listingId:row.id,...data})));
 if(!row.seller_verified_at)action("Verify seller", {action:"verify_seller",sellerId:row.seller_id});
 if(row.status==="submitted")action("Start inspection",{action:"start_inspection"});
 if(row.status==="inspection"){
  const condition=el("input");condition.placeholder="Inspection condition";condition.setAttribute("aria-label","Inspection condition");const box=el("div",undefined,"admin-form");box.append(condition,actionButton("Record inspection",()=>mutateAdmin({action:"record_inspection",listingId:row.id,condition:condition.value})));card.append(box);
  if(row.inspection_at&&row.seller_verified_at){const terms=el("textarea");terms.placeholder="Reviewed agreement terms";terms.setAttribute("aria-label","Agreement terms");const b=el("div",undefined,"admin-form");b.append(terms,actionButton("Prepare agreement",()=>mutateAdmin({action:"prepare_agreement",listingId:row.id,terms:terms.value})));card.append(b);}
 }
 if(["inspection","agreement"].includes(row.status)){
  const file=el("input");file.type="file";file.accept="image/jpeg,image/png,image/webp";file.setAttribute("aria-label","Choose approved photo");
  const preview=el("img",undefined,"upload-preview");preview.alt="Selected photo preview";preview.hidden=true;
  const note=el("p","JPEG, PNG or WebP. Maximum 3 MB.","subtle");
  let encoded="",selection=0;
  file.addEventListener("change",async()=>{
   const version=++selection;encoded="";preview.hidden=true;preview.removeAttribute("src");
   const chosen=file.files?.[0];if(!chosen){note.textContent="Choose a photo.";return;}
   if(chosen.size>3000000||!["image/jpeg","image/png","image/webp"].includes(chosen.type)){note.textContent="Choose a JPEG, PNG or WebP photo under 3 MB.";return;}
   try{const data=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(chosen);});
    if(version!==selection)return;encoded=String(data).split(",")[1];preview.src=String(data);preview.hidden=false;note.textContent=chosen.name;
   }catch{if(version===selection)note.textContent="Could not read this photo. Choose another file.";}
  });
  const alt=el("input");alt.placeholder="Photo description";alt.setAttribute("aria-label","Photo description");alt.maxLength=200;
  const consent=el("input");consent.type="checkbox";const label=el("label","Permission confirmed");label.prepend(consent);
  const title=el("label","Approved item photo ("+row.photo_count+" saved)");title.append(file);
  const b=el("div",undefined,"admin-form photo-upload");b.append(title,note,preview,alt,label,actionButton("Upload approved photo",async()=>{
    if(!encoded)throw new Error("Choose a valid photo before uploading.");if(!alt.value.trim())throw new Error("Enter a photo description.");if(!consent.checked)throw new Error("Confirm permission first.");
    status("Uploading photo…");await request("/api/admin",{action:"add_photo",listingId:row.id,photo:encoded,altText:alt.value,consentConfirmed:true});await refresh();status("Photo uploaded and saved.");
  }));card.append(b);
 }
 if(row.status==="agreement"&&row.seller_accepted_at)action("Publish listing",{action:"publish",agreementId:row.agreement_id});
 if(["submitted","inspection","agreement"].includes(row.status))action("Reject listing",{action:"reject"});
 if(["published","expired"].includes(row.status))action("Remove listing",{action:"remove"});
 return card;
}
async function refresh(){
 const session=await auth.getSession();
 if(session.error)throw new Error(session.error.message||"Account unavailable");
 const user=session.data?.user;
 show("authPanel",!user);show("memberPanel",!!user);show("profilePanel",false);show("vaultPanel",false);show("adminPanel",false);show("offersPanel",false);
 if(!user){status("Sign in to manage your Wardrobe Vault.");return;}
 $("memberIdentity").textContent=user.name||user.email||"Signed in";
 let member;
 try{member=await request("/api/member");}catch(e){if(e.status!==409)throw e;show("profilePanel",true);$("profileForm").elements.displayName.value=user.name||"";status("Set up your public profile.");return;}
 show("vaultPanel",true);status("");const listings=member.listings||[];$("listings").replaceChildren(...(listings.length?listings.map(listingCard):[el("p","No pieces submitted yet.","subtle")]));
 await refreshOffers();
 if(member.profile?.role==="admin"){const r=await request("/api/admin");show("adminPanel",true);$("adminListings").replaceChildren(...(r.listings.length?r.listings.map(adminCard):[el("p","No submissions to review.","subtle")]));}
}
try{const config=await fetch("/api/auth-config",{cache:"no-store"});if(!config.ok)throw new Error("Account service is not open yet.");const {baseUrl,providers={},emailRecovery}=await config.json();auth=createAuthClient(baseUrl);recoveryAvailable=emailRecovery===true;googleAvailable=providers.google===true;appleAvailable=providers.apple===true;show("googleSignIn",googleAvailable);show("appleSignIn",appleAvailable);recoveryMode(false);await refresh();}catch(e){status(errorMessage(e));}
