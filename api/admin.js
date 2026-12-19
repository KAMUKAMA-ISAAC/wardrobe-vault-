import { allow,bodyObject,HttpError,replyError,requiredText,uuid } from "../src/server/http.mjs";
import { db,transaction } from "../src/server/database.mjs";
import { verifiedIdentity,profileFor } from "../src/server/identity.mjs";
import { storePhoto, removePhoto, storeCover } from "../src/server/photos.mjs";
import { requireTransition } from "../src/domain/workflow.mjs";
export default async function handler(req,res){
 if(!allow(req,res,["GET","POST"]))return;
 try{
  const {subject}=await verifiedIdentity(req);
  if(req.method==="GET"){
   await profileFor(db(),subject,{admin:true});
   const result=await db().query(`SELECT l.id,CASE WHEN l.status='published' AND a.expires_at<=now() THEN 'expired' ELSE l.status END AS status,l.asking_price,l.inspection_at,l.approved_at,p.title,s.id AS seller_id,s.display_name,s.seller_verified_at,
    (SELECT count(*)::int FROM listing_images i WHERE i.listing_id=l.id AND i.consent_confirmed=true) AS photo_count,
    (SELECT COALESCE(json_agg(json_build_object('id',i.id,'key',i.object_key,'alt',i.alt_text,'approved',i.consent_confirmed) ORDER BY i.sort_order,i.id),'[]'::json) FROM listing_images i WHERE i.listing_id=l.id AND i.object_key LIKE 'uploaded/%') AS photos,
    a.id AS agreement_id,a.starts_at,a.expires_at,a.seller_accepted_at,a.admin_approved_at
    FROM listings l JOIN pieces p ON p.id=l.piece_id JOIN profiles s ON s.id=l.seller_id
    LEFT JOIN LATERAL (SELECT id,starts_at,expires_at,seller_accepted_at,admin_approved_at FROM agreements WHERE listing_id=l.id ORDER BY created_at DESC LIMIT 1) a ON true
    ORDER BY l.created_at DESC LIMIT 200`);
   const fees=await db().query("SELECT buyer_bps,seller_bps FROM fee_settings WHERE id=true");
   const orders=await db().query(`SELECT o.id,o.status,o.buyer_total,o.seller_payout,o.created_at,p.title,b.display_name AS buyer,s.display_name AS seller FROM orders o JOIN listings l ON l.id=o.listing_id JOIN pieces p ON p.id=l.piece_id JOIN profiles b ON b.id=o.buyer_id JOIN profiles s ON s.id=o.seller_id ORDER BY o.created_at DESC LIMIT 100`);
   const audit=await db().query("SELECT a.action,a.entity_id,a.created_at,p.display_name FROM audit_events a LEFT JOIN profiles p ON p.id=a.actor_id ORDER BY a.created_at DESC LIMIT 40");
   return res.status(200).json({listings:result.rows,fees:fees.rows[0],orders:orders.rows,audit:audit.rows});
  }
  const input=bodyObject(req);
  let uploadedKey;
  let result;
  try{result=await transaction(async c=>{
   const actor=await profileFor(c,subject,{admin:true});
   const audit=(action,id)=>c.query("INSERT INTO audit_events(actor_id,action,entity_id) VALUES($1,$2,$3)",[actor.id,action,id]);
   if(input.action==="set_cover"){await storeCover(input.photo);await c.query("INSERT INTO audit_events(actor_id,action) VALUES($1,'cover.updated')",[actor.id]);return {ok:true};}
   if(input.action==="set_fees"){
    const {buyerBps,sellerBps}=input;
    if(![buyerBps,sellerBps].every(n=>Number.isInteger(n)&&n>=0&&n<=10000))throw new HttpError(400,"Enter fee percentages from 0 to 100");
    await c.query("UPDATE fee_settings SET buyer_bps=$1,seller_bps=$2 WHERE id=true",[buyerBps,sellerBps]);
    await c.query("INSERT INTO audit_events(actor_id,action,details) VALUES($1,'fees.updated',jsonb_build_object('buyerBps',$2::int,'sellerBps',$3::int))",[actor.id,buyerBps,sellerBps]);return {ok:true};
   }
   if(input.action==="verify_seller"){
    const id=uuid(input.sellerId);const r=await c.query("UPDATE profiles SET seller_verified_at=COALESCE(seller_verified_at,now()) WHERE id=$1 RETURNING id",[id]);
    if(!r.rowCount)throw new HttpError(404,"Seller not found");
    await audit("seller.verified",id);return {id};
   }
   const id=uuid(input.listingId);
   const r=await c.query("SELECT l.*,s.seller_verified_at FROM listings l JOIN profiles s ON s.id=l.seller_id WHERE l.id=$1 FOR UPDATE OF l",[id]);
   const listing=r.rows[0];if(!listing)throw new HttpError(404,"Listing not found");
   const notify=kind=>c.query("INSERT INTO notifications(profile_id,kind,payload) VALUES($1,$2,jsonb_build_object('listingId',$3::text))",[listing.seller_id,kind,id]);
   if(input.action==="renew_agreement"){
    if(!["published","expired"].includes(listing.status))throw new HttpError(409,"Only expired listings can be renewed");
    const prior=await c.query("SELECT expires_at FROM agreements WHERE listing_id=$1 ORDER BY created_at DESC LIMIT 1",[id]);
    if(!prior.rowCount||Date.parse(prior.rows[0].expires_at)>Date.now())throw new HttpError(409,"The current agreement has not yet expired");
    if(!listing.inspection_at||!listing.seller_verified_at)throw new HttpError(409,"Seller verification and inspection required");
    const terms=requiredText(input.terms,"renewal agreement terms",20000,20);
    await c.query("INSERT INTO agreements(listing_id,starts_at,expires_at,terms_text) VALUES($1,now(),now()+interval '3 months',$2)",[id,terms]);
    await c.query("UPDATE listings SET status='agreement',approved_at=NULL,approved_by=NULL WHERE id=$1",[id]);await audit("agreement.renewal_prepared",id);await notify("agreement.prepared");return {id,status:"agreement"};
   }
   if(input.action==="approve_photo"){
    if(!["inspection","agreement"].includes(listing.status))throw new HttpError(409,"Start inspection before approving photos");
    if(input.consentConfirmed!==true)throw new HttpError(400,"Photo permission is required");
    const imageId=uuid(input.imageId);
    const r=await c.query("UPDATE listing_images SET consent_confirmed=true WHERE id=$1 AND listing_id=$2 AND object_key LIKE 'uploaded/%' RETURNING id",[imageId,id]);
    if(!r.rowCount)throw new HttpError(404,"Photo not found");await audit("listing.photo_approved",id);return {id};
   }
   if(input.action==="start_inspection"){
    requireTransition(listing.status,"inspection");await c.query("UPDATE listings SET status='inspection' WHERE id=$1",[id]);await audit("inspection.started",id);await notify("inspection.started");return {id,status:"inspection"};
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
    await c.query("UPDATE listings SET status='agreement' WHERE id=$1",[id]);await audit("agreement.prepared",a.rows[0].id);await notify("agreement.prepared");return {id,status:"agreement",agreement:a.rows[0]};
   }
   if(input.action==="publish"){
    requireTransition(listing.status,"published");if(!listing.inspection_at||!listing.seller_verified_at)throw new HttpError(409,"Verification and inspection required");
    const agreementId=uuid(input.agreementId);
    const a=await c.query("UPDATE agreements SET admin_approved_at=now() WHERE id=$1 AND listing_id=$2 AND id=(SELECT id FROM agreements WHERE listing_id=$2 ORDER BY created_at DESC LIMIT 1) AND seller_accepted_at IS NOT NULL AND starts_at<=now() AND expires_at>now() RETURNING id",[agreementId,id]);
    if(!a.rowCount)throw new HttpError(409,"A current seller-accepted agreement is required");
    const photo=await c.query("SELECT id FROM listing_images WHERE listing_id=$1 AND consent_confirmed=true LIMIT 1",[id]);
    if(!photo.rowCount)throw new HttpError(409,"Approved item photography required");
    await c.query("UPDATE listings SET status='published',approved_at=now(),approved_by=$2 WHERE id=$1",[id,actor.id]);await audit("listing.published",id);await notify("listing.published");return {id,status:"published"};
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
    requireTransition(listing.status,next);await c.query("UPDATE listings SET status=$2 WHERE id=$1",[id,next]);await audit("listing."+next,id);await notify("listing."+next);return {id,status:next};
   }
   throw new HttpError(400,"Unknown action");
  });}catch(error){if(uploadedKey)await removePhoto(uploadedKey).catch(()=>{});throw error;}
  return res.status(200).json(result);
 }catch(error){return replyError(res,error);}
}
