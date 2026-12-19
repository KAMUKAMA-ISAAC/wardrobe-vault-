import { allow,bodyObject,HttpError,replyError,requiredText,uuid } from "../src/server/http.mjs";
import { db,transaction } from "../src/server/database.mjs";
import { verifiedIdentity,profileFor } from "../src/server/identity.mjs";
import { storePhoto, removePhoto } from "../src/server/photos.mjs";
import { requireTransition } from "../src/domain/workflow.mjs";
export default async function handler(req,res){
 if(!allow(req,res,["GET","POST"]))return;
 try{
  const {subject}=await verifiedIdentity(req);
  if(req.method==="GET"){
   await profileFor(db(),subject,{admin:true});
   const result=await db().query(`SELECT l.id,l.status,l.asking_price,l.inspection_at,l.approved_at,p.title,s.id AS seller_id,s.display_name,s.seller_verified_at,
    (SELECT count(*)::int FROM listing_images i WHERE i.listing_id=l.id AND i.consent_confirmed=true) AS photo_count,
    a.id AS agreement_id,a.starts_at,a.expires_at,a.seller_accepted_at,a.admin_approved_at
    FROM listings l JOIN pieces p ON p.id=l.piece_id JOIN profiles s ON s.id=l.seller_id
    LEFT JOIN LATERAL (SELECT id,starts_at,expires_at,seller_accepted_at,admin_approved_at FROM agreements WHERE listing_id=l.id ORDER BY created_at DESC LIMIT 1) a ON true
    ORDER BY l.created_at DESC LIMIT 200`);
   return res.status(200).json({listings:result.rows});
  }
  const input=bodyObject(req);
  let uploadedKey;
  let result;
  try{result=await transaction(async c=>{
   const actor=await profileFor(c,subject,{admin:true});
   const audit=(action,id)=>c.query("INSERT INTO audit_events(actor_id,action,entity_id) VALUES($1,$2,$3)",[actor.id,action,id]);
   if(input.action==="verify_seller"){
    const id=uuid(input.sellerId);const r=await c.query("UPDATE profiles SET seller_verified_at=COALESCE(seller_verified_at,now()) WHERE id=$1 RETURNING id",[id]);
    if(!r.rowCount)throw new HttpError(404,"Seller not found");
    await audit("seller.verified",id);return {id};
   }
   const id=uuid(input.listingId);
   const r=await c.query("SELECT l.*,s.seller_verified_at FROM listings l JOIN profiles s ON s.id=l.seller_id WHERE l.id=$1 FOR UPDATE OF l",[id]);
   const listing=r.rows[0];if(!listing)throw new HttpError(404,"Listing not found");
   if(input.action==="start_inspection"){
    requireTransition(listing.status,"inspection");await c.query("UPDATE listings SET status='inspection' WHERE id=$1",[id]);await audit("inspection.started",id);return {id,status:"inspection"};
   }
   if(input.action==="record_inspection"){
    if(listing.status!=="inspection")throw new HttpError(409,"Start inspection first");
    const condition=requiredText(input.condition,"inspection condition",300);
    await c.query("UPDATE listings SET inspection_at=now(),condition=$2 WHERE id=$1",[id,condition]);await audit("inspection.completed",id);return {id,status:"inspection"};
   }
   if(input.action==="prepare_agreement"){
    requireTransition(listing.status,"agreement");
    if(!listing.inspection_at||!listing.seller_verified_at)throw new HttpError(409,"Complete inspection and seller verification first");
    const terms=requiredText(input.terms,"agreement terms",20000,20);
    const a=await c.query("INSERT INTO agreements(listing_id,starts_at,expires_at,terms_text) VALUES($1,now(),now()+interval '3 months',$2) RETURNING id,starts_at,expires_at",[id,terms]);
    await c.query("UPDATE listings SET status='agreement' WHERE id=$1",[id]);await audit("agreement.prepared",a.rows[0].id);return {id,status:"agreement",agreement:a.rows[0]};
   }
   if(input.action==="publish"){
    requireTransition(listing.status,"published");if(!listing.inspection_at||!listing.seller_verified_at)throw new HttpError(409,"Verification and inspection required");
    const agreementId=uuid(input.agreementId);
    const a=await c.query("UPDATE agreements SET admin_approved_at=now() WHERE id=$1 AND listing_id=$2 AND seller_accepted_at IS NOT NULL AND starts_at<=now() AND expires_at>now() RETURNING id",[agreementId,id]);
    if(!a.rowCount)throw new HttpError(409,"A current seller-accepted agreement is required");
    const photo=await c.query("SELECT id FROM listing_images WHERE listing_id=$1 AND consent_confirmed=true LIMIT 1",[id]);
    if(!photo.rowCount)throw new HttpError(409,"Approved item photography required");
    await c.query("UPDATE listings SET status='published',approved_at=now(),approved_by=$2 WHERE id=$1",[id,actor.id]);await audit("listing.published",id);return {id,status:"published"};
   }
   if(input.action==="add_photo"){
    if(!["inspection","agreement"].includes(listing.status))throw new HttpError(409,"Photography is recorded during review");
    if(input.consentConfirmed!==true)throw new HttpError(400,"Photo consent is required");
    const alt=requiredText(input.altText,"photo description",200);
    const count=await c.query("SELECT count(*)::int AS total FROM listing_images WHERE listing_id=$1",[id]);
    if(count.rows[0].total>=10)throw new HttpError(409,"This listing already has 10 photos");
    uploadedKey=await storePhoto(input.photo);
    await c.query("INSERT INTO listing_images(listing_id,object_key,alt_text,consent_confirmed) VALUES($1,$2,$3,true)",[id,uploadedKey,alt]);
    await audit("listing.photo_added",id);return {id};
   }
   if(input.action==="remove"||input.action==="reject"){
    const next=input.action==="remove"?"removed":"rejected";
    requireTransition(listing.status,next);await c.query("UPDATE listings SET status=$2 WHERE id=$1",[id,next]);await audit("listing."+next,id);return {id,status:next};
   }
   throw new HttpError(400,"Unknown action");
  });}catch(error){if(uploadedKey)await removePhoto(uploadedKey).catch(()=>{});throw error;}
  return res.status(200).json(result);
 }catch(error){return replyError(res,error);}
}
