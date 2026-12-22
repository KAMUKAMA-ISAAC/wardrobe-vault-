import {readAudit} from "../src/server/admin-audit.mjs";
import {hashPassphrase} from "../src/server/vault-lock.mjs";
import {archiveOrder,archiveListing,deactivateMember} from "../src/server/admin-delete.mjs";
import { allow,bodyObject,HttpError,replyError,requiredText,positiveAmount,uuid } from "../src/server/http.mjs";
import { db,transaction } from "../src/server/database.mjs";
import { verifiedIdentity,profileFor } from "../src/server/identity.mjs";
import { storePhoto, removePhoto, storeCover } from "../src/server/photos.mjs";
import { futureDate,allowedFulfillment } from "../src/domain/shop.mjs";
import { directApproval,checkDirectReview } from "../src/server/publication.mjs";
import { requireTransition } from "../src/domain/workflow.mjs";
export default async function handler(req,res){
 if(!allow(req,res,["GET","POST"]))return;
 try{
  const {subject}=await verifiedIdentity(req);
  if(req.method==="GET"){
   await profileFor(db(),subject,{admin:true});
   if(req.query?.view==="audit")return res.status(200).json(await readAudit(db(),req.query));
   const result=await db().query(`SELECT l.id,CASE WHEN l.status='published' AND NOT ${directApproval()} AND a.expires_at<=now() THEN 'expired' ELSE l.status END AS status,l.asking_price,l.inspection_at,l.approved_at,p.title,p.designer,p.story,p.category,l.size,l.condition,l.measurements,l.created_at,l.drop_id,${directApproval()} AS direct_approval,(SELECT preferred_at FROM inspection_requests WHERE listing_id=l.id) AS preferred_at,(SELECT scheduled_at FROM inspection_requests WHERE listing_id=l.id) AS scheduled_at,(SELECT status FROM inspection_requests WHERE listing_id=l.id) AS inspection_status,s.id AS seller_id,s.display_name,s.seller_verified_at,(l.status<>'reserved' AND NOT EXISTS(SELECT 1 FROM orders o WHERE o.listing_id=l.id AND o.status NOT IN ('closed','cancelled','refunded'))) AS can_delete,
    (SELECT count(*)::int FROM listing_images i WHERE i.listing_id=l.id AND i.consent_confirmed=true) AS photo_count,
    (SELECT COALESCE(json_agg(json_build_object('id',i.id,'key',i.object_key,'alt',i.alt_text,'approved',i.consent_confirmed) ORDER BY i.sort_order,i.id),'[]'::json) FROM listing_images i WHERE i.listing_id=l.id AND i.object_key LIKE 'uploaded/%') AS photos,
    a.id AS agreement_id,a.starts_at,a.expires_at,a.seller_accepted_at,a.admin_approved_at
    FROM listings l JOIN pieces p ON p.id=l.piece_id JOIN profiles s ON s.id=l.seller_id
    LEFT JOIN LATERAL (SELECT id,starts_at,expires_at,seller_accepted_at,admin_approved_at FROM agreements WHERE listing_id=l.id ORDER BY created_at DESC LIMIT 1) a ON true
    WHERE l.status<>'removed' AND l.archived_at IS NULL ORDER BY l.created_at DESC LIMIT 200`);
   const fees=await db().query("SELECT buyer_bps,seller_bps FROM fee_settings WHERE id=true");
   const orders=await db().query(`SELECT o.id,o.status,o.buyer_total,o.seller_payout,o.created_at,p.title,b.display_name AS buyer,s.display_name AS seller,b.seller_verified_at AS buyer_verified_at,s.seller_verified_at,(o.status IN ('closed','cancelled','refunded')) AS can_delete FROM orders o JOIN listings l ON l.id=o.listing_id JOIN pieces p ON p.id=l.piece_id JOIN profiles b ON b.id=o.buyer_id JOIN profiles s ON s.id=o.seller_id WHERE o.archived_at IS NULL ORDER BY o.created_at DESC LIMIT 100`);
   const audit=await readAudit(db());
   const [metrics,profiles,drops,requests,promos,vault]=await Promise.all([
    db().query("SELECT (SELECT count(*) FROM profiles WHERE deactivated_at IS NULL)::int AS members,(SELECT count(*) FROM listings WHERE archived_at IS NULL AND status IN ('submitted','inspection','agreement'))::int AS pending,(SELECT count(*) FROM listings WHERE archived_at IS NULL AND status='published')::int AS published,(SELECT count(*) FROM orders WHERE status='closed')::int AS completed,(SELECT COALESCE(sum(buyer_fee+seller_fee),0) FROM orders WHERE status='closed') AS revenue"),
    db().query("SELECT p.id,p.display_name,p.role,p.seller_verified_at,COALESCE(m.granted,false) AS private_vault_access,(p.role='member' AND NOT EXISTS(SELECT 1 FROM orders o WHERE (o.buyer_id=p.id OR o.seller_id=p.id) AND o.status NOT IN ('closed','cancelled','refunded')) AND NOT EXISTS(SELECT 1 FROM listings l WHERE l.seller_id=p.id AND l.status='reserved')) AS can_delete FROM profiles p LEFT JOIN private_vault_members m ON m.profile_id=p.id WHERE p.deactivated_at IS NULL ORDER BY p.created_at DESC LIMIT 200"),
    db().query("SELECT d.id,d.title,d.starts_at,d.early_access_at,NOT EXISTS(SELECT 1 FROM listings l WHERE l.drop_id=d.id) AS can_delete FROM collection_drops d ORDER BY starts_at DESC LIMIT 100"),
    db().query("SELECT c.id,c.details,c.budget_ugx,c.status,c.created_at,p.display_name FROM concierge_requests c JOIN profiles p ON p.id=c.profile_id ORDER BY c.created_at DESC LIMIT 100"),
    db().query("SELECT id,code,percentage_bps,starts_at,expires_at FROM promo_drafts ORDER BY created_at DESC LIMIT 100"),db().query("SELECT passphrase_hash IS NOT NULL AS configured FROM private_vault_settings WHERE id=true")]);
   return res.status(200).json({listings:result.rows,fees:fees.rows[0],orders:orders.rows,audit:audit.rows,auditNextOffset:audit.nextOffset,metrics:metrics.rows[0],profiles:profiles.rows,drops:drops.rows,concierge:requests.rows,promos:promos.rows,vaultConfigured:vault.rows[0]?.configured===true});
  }
  const input=bodyObject(req);
  let uploadedKey;
  let result;
  try{result=await transaction(async c=>{
   const actor=await profileFor(c,subject,{admin:true,lock:true});
   const audit=(action,id)=>c.query("INSERT INTO audit_events(actor_id,action,entity_id) VALUES($1,$2,$3)",[actor.id,action,id]);
   if(input.action==="delete_order")return archiveOrder(c,uuid(input.orderId),actor.id);
   if(input.action==="delete_member")return deactivateMember(c,uuid(input.profileId),actor.id);
   if(input.action==="private_access"){
    const id=uuid(input.profileId);if(typeof input.enabled!=="boolean")throw new HttpError(400,"Invalid access setting");
    const r=await c.query("SELECT id FROM profiles WHERE id=$1 AND deactivated_at IS NULL FOR UPDATE",[id]);if(!r.rowCount)throw new HttpError(404,"Member not found");await c.query("INSERT INTO private_vault_members(profile_id,granted) VALUES($1,$2) ON CONFLICT(profile_id) DO UPDATE SET granted=excluded.granted,token_hash=NULL,expires_at=NULL",[id,input.enabled]);await c.query("UPDATE profiles SET private_vault_access=false WHERE id=$1",[id]);await audit("private_vault.access_updated",id);return {ok:true};
   }
   if(input.action==="set_vault_passphrase"){
    const value=await hashPassphrase(input.passphrase);await c.query("UPDATE private_vault_settings SET passphrase_hash=$1,salt=$2,version=version+1,updated_at=now() WHERE id=true",[value.hash,value.salt]);await c.query("UPDATE profiles SET private_vault_access=false WHERE private_vault_access=true");await audit("private_vault.passphrase_rotated",null);return {ok:true};
   }
   if(input.action==="delete_drop"){
    const id=uuid(input.dropId);const r=await c.query("DELETE FROM collection_drops d WHERE id=$1 AND NOT EXISTS(SELECT 1 FROM listings l WHERE l.drop_id=d.id) RETURNING id",[id]);if(!r.rowCount)throw new HttpError(409,"Only empty collection drops can be deleted.");await audit("drop.deleted",id);return {ok:true};
   }
   if(input.action==="delete_promo"){const id=uuid(input.promoId);const r=await c.query("DELETE FROM promo_drafts WHERE id=$1 RETURNING id",[id]);if(!r.rowCount)throw new HttpError(404,"Draft not found");await audit("promotion.deleted",id);return {ok:true};}
   if(input.action==="delete_concierge"){const id=uuid(input.requestId);const r=await c.query("DELETE FROM concierge_requests WHERE id=$1 AND status='closed' RETURNING id",[id]);if(!r.rowCount)throw new HttpError(409,"Close the request before deleting.");await audit("concierge.deleted",id);return {ok:true};}
   if(input.action==="create_drop"){
    const title=requiredText(input.title,"collection title",100),starts=futureDate(input.startsAt,"release date"),early=input.earlyAt?futureDate(input.earlyAt,"early access date"):null;
    if(early&&Date.parse(early)>=Date.parse(starts))throw new HttpError(400,"Early access must start before public release");
    const r=await c.query("INSERT INTO collection_drops(title,starts_at,early_access_at) VALUES($1,$2,$3) RETURNING id",[title,starts,early]);await audit("drop.created",r.rows[0].id);return {ok:true};
   }
   if(input.action==="concierge_status"){
    const id=uuid(input.requestId);if(!["reviewed","closed"].includes(input.status))throw new HttpError(400,"Invalid request status");
    const r=await c.query("UPDATE concierge_requests SET status=$2 WHERE id=$1 AND status<>'closed' RETURNING id,profile_id",[id,input.status]);if(!r.rowCount)throw new HttpError(404,"Open request not found");
    await c.query("INSERT INTO notifications(profile_id,kind) VALUES($1,'concierge.updated')",[r.rows[0].profile_id]);await audit("concierge.updated",id);return {ok:true};
   }
   if(input.action==="promo_draft"){
    const code=requiredText(input.code,"code",30).toUpperCase();if(!/^[A-Z0-9_-]{3,30}$/.test(code))throw new HttpError(400,"Use a valid promotional code");const bps=input.bps;if(!Number.isInteger(bps)||bps<1||bps>10000)throw new HttpError(400,"Invalid discount");const start=futureDate(input.startsAt,"start date"),end=futureDate(input.expiresAt,"expiry date");if(Date.parse(end)<=Date.parse(start))throw new HttpError(400,"Expiry must follow start");const r=await c.query("INSERT INTO promo_drafts(code,percentage_bps,starts_at,expires_at) VALUES($1,$2,$3,$4) ON CONFLICT(code) DO NOTHING RETURNING id",[code,bps,start,end]);if(!r.rowCount)throw new HttpError(409,"Code already exists");await audit("promotion.drafted",r.rows[0].id);return {ok:true};
   }
   if(input.action==="advance_order"){
    const id=uuid(input.orderId),r=await c.query("SELECT * FROM orders WHERE id=$1 AND archived_at IS NULL FOR UPDATE",[id]);if(!r.rowCount)throw new HttpError(404,"Order not found");const order=r.rows[0],next=allowedFulfillment(order.status,input.status);await c.query("UPDATE orders SET status=$2 WHERE id=$1",[id,next]);if(next==="delivered")await c.query("UPDATE listings SET status='sold' WHERE id=$1 AND status='reserved'",[order.listing_id]);await c.query("INSERT INTO notifications(profile_id,kind) VALUES($1,'order.updated'),($2,'order.updated')",[order.buyer_id,order.seller_id]);await audit("order."+next,id);return {ok:true};
   }
   if(input.action==="set_cover"){await storeCover(input.photo);await c.query("INSERT INTO audit_events(actor_id,action) VALUES($1,'cover.updated')",[actor.id]);return {ok:true};}
   if(input.action==="set_fees"){
    const {buyerBps,sellerBps}=input;
    if(![buyerBps,sellerBps].every(n=>Number.isInteger(n)&&n>=0&&n<=10000))throw new HttpError(400,"Enter fee percentages from 0 to 100");
    await c.query("UPDATE fee_settings SET buyer_bps=$1,seller_bps=$2 WHERE id=true",[buyerBps,sellerBps]);
    await c.query("INSERT INTO audit_events(actor_id,action,details) VALUES($1,'fees.updated',jsonb_build_object('buyerBps',$2::int,'sellerBps',$3::int))",[actor.id,buyerBps,sellerBps]);return {ok:true};
   }
   if(input.action==="verify_seller"){
    const id=uuid(input.sellerId);const r=await c.query("UPDATE profiles SET seller_verified_at=COALESCE(seller_verified_at,now()) WHERE id=$1 AND deactivated_at IS NULL RETURNING id",[id]);
    if(!r.rowCount)throw new HttpError(404,"Seller not found");
    await audit("seller.verified",id);return {id};
   }
   const id=uuid(input.listingId);
   const r=await c.query("SELECT l.*,s.seller_verified_at FROM listings l JOIN profiles s ON s.id=l.seller_id WHERE l.id=$1 AND l.archived_at IS NULL FOR UPDATE OF l",[id]);
   const listing=r.rows[0];if(!listing)throw new HttpError(404,"Listing not found");
   const notify=kind=>c.query("INSERT INTO notifications(profile_id,kind,payload) VALUES($1,$2,jsonb_build_object('listingId',$3::text))",[listing.seller_id,kind,id]);
   if(input.action==="delete_listing")return archiveListing(c,listing,actor.id);
   if(input.action==="approve_listing"){
    const images=await c.query("SELECT count(*) FILTER(WHERE consent_confirmed)::int AS approved, count(*) FILTER(WHERE object_key LIKE 'uploaded/%')::int AS uploaded FROM listing_images WHERE listing_id=$1",[id]);
    const counts=images.rows[0];
    
    checkDirectReview(listing,{approvedPhotos:counts.approved,uploadedPhotos:counts.uploaded,confirmPermission:input.confirmPhotoPermission===true});
    if(input.confirmPhotoPermission===true){
     await c.query("UPDATE listing_images SET consent_confirmed=true WHERE listing_id=$1 AND object_key LIKE 'uploaded/%'",[id]);await audit("listing.photo_permission_confirmed",id);
    }
    // An actual seller-accepted agreement, if present, retains its original expiry.
    const prior=await c.query("SELECT id,seller_accepted_at,starts_at,expires_at FROM agreements WHERE listing_id=$1 ORDER BY created_at DESC LIMIT 1 FOR UPDATE",[id]);
    let legacy=false;
    if(prior.rows[0]?.seller_accepted_at){
     const agreement=prior.rows[0];
     if(listing.status!=="agreement"||!listing.inspection_at||Date.parse(agreement.starts_at)>Date.now()||Date.parse(agreement.expires_at)<=Date.now())throw new HttpError(409,"The accepted agreement must be current and inspection completed.");
     await c.query("UPDATE agreements SET admin_approved_at=now() WHERE id=$1",[agreement.id]);legacy=true;
    }
    // No inspection date or seller agreement is fabricated for directly reviewed submissions.
    await c.query("UPDATE listings SET status='published',approved_at=now(),approved_by=$2 WHERE id=$1",[id,actor.id]);
    await audit(legacy?"listing.published":"listing.direct_approved",id);await notify("listing.published");
    if(!listing.drop_id)await c.query("INSERT INTO notifications(profile_id,kind,payload) SELECT profile_id,'seller.new_piece',jsonb_build_object('listingId',$2::text) FROM seller_follows WHERE seller_id=$1",[listing.seller_id,id]);
    return {id,status:"published"};
   }
   if(input.action==="assign_drop"){
    if(!["submitted","inspection","agreement"].includes(listing.status))throw new HttpError(409,"Assign a drop before publication");
    const dropId=input.dropId?uuid(input.dropId):null;if(dropId&&!(await c.query("SELECT id FROM collection_drops WHERE id=$1 AND starts_at>now()",[dropId])).rowCount)throw new HttpError(409,"Choose an upcoming drop");
    await c.query("UPDATE listings SET drop_id=$2 WHERE id=$1",[id,dropId]);await audit("listing.drop_assigned",id);return {ok:true};
   }
   if(input.action==="schedule_inspection"){
    if(!["submitted","inspection"].includes(listing.status))throw new HttpError(409,"Inspection unavailable");const when=futureDate(input.scheduledAt,"inspection time");
    await c.query("INSERT INTO inspection_requests(listing_id,preferred_at,scheduled_at,status) VALUES($1,$2,$2,'confirmed') ON CONFLICT(listing_id) DO UPDATE SET scheduled_at=excluded.scheduled_at,status='confirmed'",[id,when]);await notify("inspection.scheduled");await audit("inspection.scheduled",id);return {ok:true};
   }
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
    if(!["submitted","inspection","agreement"].includes(listing.status))throw new HttpError(409,"Photography can be approved during review");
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
    await c.query("UPDATE listings SET inspection_at=now(),condition=$2 WHERE id=$1",[id,condition]);await c.query("UPDATE inspection_requests SET status='completed' WHERE listing_id=$1",[id]);await audit("inspection.completed",id);return {id,status:"inspection"};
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
    await c.query("UPDATE listings SET status='published',approved_at=now(),approved_by=$2 WHERE id=$1",[id,actor.id]);await audit("listing.published",id);await notify("listing.published");if(!listing.drop_id)await c.query("INSERT INTO notifications(profile_id,kind,payload) SELECT profile_id,'seller.new_piece',jsonb_build_object('listingId',$2::text) FROM seller_follows WHERE seller_id=$1",[listing.seller_id,id]);return {id,status:"published"};
   }
   if(input.action==="add_photo"){
    if(!["submitted","inspection","agreement"].includes(listing.status))throw new HttpError(409,"Photography is recorded during review");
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
