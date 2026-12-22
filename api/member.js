import {deleteListing} from "../src/server/delete-listing.mjs";
import {directApproval,publishedReview} from "../src/server/publication.mjs";
import { allow,bodyObject,HttpError,replyError,requiredText,optionalText,uuid } from "../src/server/http.mjs";
import { db,transaction } from "../src/server/database.mjs";
import { verifiedIdentity,profileFor } from "../src/server/identity.mjs";
import { storePhoto,removePhoto } from "../src/server/photos.mjs";
import { categoryOf,futureDate } from "../src/domain/shop.mjs";
import { submission } from "../src/domain/workflow.mjs";
export default async function handler(req,res){
 if(!allow(req,res,["GET","POST"]))return;
 try{
  const {subject}=await verifiedIdentity(req);
  if(req.method==="GET"){
   const profile=await profileFor(db(),subject);
   const view=req.query?.view===undefined?"all":req.query.view;
   if(!["all","identity","profile","listings","orders","notifications"].includes(view))throw new HttpError(400,"Invalid member view");
   const listingsQuery=()=>db().query(`SELECT l.id,l.status,${directApproval()} AS direct_approval,l.asking_price,l.size,l.condition,p.title,p.designer,p.category,l.measurements, (SELECT preferred_at FROM inspection_requests WHERE listing_id=l.id) AS preferred_at,(SELECT scheduled_at FROM inspection_requests WHERE listing_id=l.id) AS scheduled_at,(SELECT status FROM inspection_requests WHERE listing_id=l.id) AS inspection_status, (SELECT count(*)::int FROM listing_images WHERE listing_id=l.id) AS photo_count,
    a.id AS agreement_id,a.starts_at,a.expires_at,a.terms_text,a.seller_accepted_at,a.admin_approved_at
    FROM listings l JOIN pieces p ON p.id=l.piece_id LEFT JOIN LATERAL
    (SELECT id,starts_at,expires_at,terms_text,seller_accepted_at,admin_approved_at FROM agreements WHERE listing_id=l.id ORDER BY created_at DESC LIMIT 1) a ON true
    WHERE l.seller_id=$1 AND l.status<>'removed' AND l.archived_at IS NULL ORDER BY l.created_at DESC LIMIT 100`,[profile.id]);
   const ordersQuery=()=>db().query(`SELECT o.id,o.status,o.buyer_total,o.seller_payout,o.delivery_fee,o.created_at,o.reservation_expires_at,p.title,p.designer,p.category,l.size,l.condition, EXISTS(SELECT 1 FROM pieces rp WHERE rp.source_order_id=o.id) AS resold,CASE WHEN o.buyer_id=$1 THEN 'purchase' ELSE 'sale' END AS direction
     FROM orders o JOIN listings l ON l.id=o.listing_id JOIN pieces p ON p.id=l.piece_id WHERE o.buyer_id=$1 OR o.seller_id=$1 ORDER BY o.created_at DESC LIMIT 100`,[profile.id]);
   const notificationsQuery=async(countOnly=false)=>{
    await transaction(async c=>{await c.query("SELECT id FROM profiles WHERE id=$1 FOR UPDATE",[profile.id]);await c.query(`INSERT INTO notifications(profile_id,kind,payload) SELECT $1,'seller.new_piece',jsonb_build_object('listingId',l.id::text) FROM seller_follows f JOIN listings l ON l.seller_id=f.seller_id JOIN collection_drops d ON d.id=l.drop_id JOIN profiles s ON s.id=l.seller_id WHERE f.profile_id=$1 AND l.status='published' AND ${publishedReview()} AND d.starts_at<=now() AND f.created_at<=d.starts_at AND NOT EXISTS(SELECT 1 FROM notifications n WHERE n.profile_id=$1 AND n.kind='seller.new_piece' AND n.payload->>'listingId'=l.id::text)`,[profile.id]);});
    return countOnly?db().query(`SELECT count(*)::int AS total FROM notifications WHERE profile_id=$1 AND read_at IS NULL AND NOT (payload @> '{"deleted":true}'::jsonb)`,[profile.id]):db().query(`SELECT id,kind,created_at,read_at FROM notifications WHERE profile_id=$1 AND NOT (payload @> '{"deleted":true}'::jsonb) ORDER BY created_at DESC LIMIT 50`,[profile.id]);
   };
   if(view==="identity")return res.status(200).json({profile});
   if(view==="profile"){
    const [listings,notifications]=await Promise.all([db().query("SELECT count(*)::int AS total FROM listings WHERE seller_id=$1 AND status<>'removed' AND archived_at IS NULL",[profile.id]),notificationsQuery(true)]);
    return res.status(200).json({profile,listingCount:listings.rows[0].total,unreadCount:notifications.rows[0].total});
   }
   const [listings,notifications,orders]=await Promise.all([
    ["all","listings"].includes(view)?listingsQuery():{rows:[]},
    ["all","notifications"].includes(view)?notificationsQuery():{rows:[]},
    ["all","orders"].includes(view)?ordersQuery():{rows:[]}
   ]);
   return res.status(200).json({profile,listings:listings.rows,notifications:notifications.rows,orders:orders.rows});
  }
  const input=bodyObject(req);
  if(input.action==="profile"){
   const displayName=requiredText(input.displayName,"display name",100);
   const r=await db().query("INSERT INTO profiles(auth_subject,display_name) VALUES($1,$2) ON CONFLICT(auth_subject) DO UPDATE SET display_name=excluded.display_name WHERE profiles.deactivated_at IS NULL RETURNING id,display_name,role,seller_verified_at",[subject,displayName]);
   if(!r.rowCount)throw new HttpError(403,"This member account has been deactivated.");return res.status(200).json({profile:r.rows[0]});
  }
  if(input.action==="profile_photo"||input.action==="profile_photo_remove"){
   const owner=await profileFor(db(),subject);let uploadedKey=null,oldKey=null;
   try{
    if(input.action==="profile_photo")uploadedKey=await storePhoto(input.photo);
    oldKey=await transaction(async c=>{
     const current=await c.query("SELECT avatar_key FROM profiles WHERE id=$1 AND deactivated_at IS NULL FOR UPDATE",[owner.id]);
     if(!current.rowCount)throw new HttpError(403,"This member account is unavailable.");
     await c.query("UPDATE profiles SET avatar_key=$1 WHERE id=$2",[uploadedKey,owner.id]);
     await c.query("INSERT INTO audit_events(actor_id,action,entity_id) VALUES($1,$2,$1)",[owner.id,uploadedKey?"profile.photo_updated":"profile.photo_removed"]);
     return current.rows[0].avatar_key;
    });
   }catch(error){if(uploadedKey)await removePhoto(uploadedKey).catch(()=>{});throw error;}
   if(oldKey&&oldKey!==uploadedKey)await removePhoto(oldKey).catch(()=>{});
   res.setHeader("Cache-Control","no-store");
   return res.status(200).json({ok:true,avatarKey:uploadedKey});
  }
  if(input.action==="read_notifications"){
   const profile=await profileFor(db(),subject);await db().query("UPDATE notifications SET read_at=now() WHERE profile_id=$1 AND read_at IS NULL",[profile.id]);return res.status(200).json({ok:true});
  }
  if(input.action==="delete_notification"||input.action==="delete_notifications"){
   const profile=await profileFor(db(),subject),single=input.action==="delete_notification";
   await db().query(`UPDATE notifications SET payload=payload||jsonb_build_object('deleted',true),read_at=COALESCE(read_at,now()) WHERE profile_id=$1 AND NOT(payload @> '{"deleted":true}'::jsonb) `+(single?"AND id=$2":""),single?[profile.id,uuid(input.notificationId)]:[profile.id]);return res.status(200).json({ok:true});
  }
  if(input.action==="delete_listing"){
   const id=uuid(input.listingId);const result=await transaction(async c=>{const actor=await profileFor(c,subject,{lock:true});const r=await c.query("SELECT id,seller_id,status FROM listings WHERE id=$1 AND seller_id=$2 FOR UPDATE",[id,actor.id]);if(!r.rowCount)throw new HttpError(404,"Listing not found");return deleteListing(c,r.rows[0],actor.id,{seller:true});});return res.status(200).json(result);
  }
  if(input.action==="submit"){
   const item=submission(input);if(input.publicationConsent!==true)throw new HttpError(400,"Confirm permission to publish your submitted information and photos.");const category=categoryOf(input.category||"Other");const measurements=optionalText(input.measurements,"measurements",300);const preferred=input.preferredAt?futureDate(input.preferredAt,"inspection date"):null;
   const alt=input.photo?requiredText(input.altText,"photo description",200):null;
   let uploadedKey;let result;
   try{result=await transaction(async c=>{
    const profile=await profileFor(c,subject,{lock:true});
    let previousPiece=null,sourceOrder=null;if(input.sourceOrderId){sourceOrder=uuid(input.sourceOrderId);const prior=await c.query("SELECT l.piece_id FROM orders o JOIN listings l ON l.id=o.listing_id WHERE o.id=$1 AND o.buyer_id=$2 AND o.status='closed' FOR UPDATE OF o",[sourceOrder,profile.id]);if(!prior.rowCount)throw new HttpError(409,"Only a completed purchase can be resold");previousPiece=prior.rows[0].piece_id;if((await c.query("SELECT id FROM pieces WHERE source_order_id=$1",[sourceOrder])).rowCount)throw new HttpError(409,"This order has already been submitted for resale");}
    const p=await c.query("INSERT INTO pieces(original_owner_id,title,designer,story,category,previous_piece_id,source_order_id) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING id",[profile.id,item.title,item.designer,item.story,category,previousPiece,sourceOrder]);
    const l=await c.query("INSERT INTO listings(piece_id,seller_id,asking_price,size,condition,measurements) VALUES($1,$2,$3,$4,$5,$6) RETURNING id,status",[p.rows[0].id,profile.id,item.askingPrice,item.size,item.condition,measurements]);
    if(input.photo){uploadedKey=await storePhoto(input.photo);await c.query("INSERT INTO listing_images(listing_id,object_key,alt_text,consent_confirmed) VALUES($1,$2,$3,true)",[l.rows[0].id,uploadedKey,alt]);}
    if(preferred)await c.query("INSERT INTO inspection_requests(listing_id,preferred_at) VALUES($1,$2)",[l.rows[0].id,preferred]);
    await c.query("INSERT INTO audit_events(actor_id,action,entity_id,details) VALUES($1,'listing.submitted',$2,jsonb_build_object('publicationConsent',true))",[profile.id,l.rows[0].id]);
    return l.rows[0];
   });}catch(error){if(uploadedKey)await removePhoto(uploadedKey).catch(()=>{});throw error;}
   return res.status(201).json({listing:result});
  }
  if(input.action==="add_submission_photo"){
   if(input.publicationConsent!==true)throw new HttpError(400,"Confirm photo publication permission.");
   const id=uuid(input.listingId),alt=requiredText(input.altText,"photo description",200);let key;
   try{await transaction(async c=>{const profile=await profileFor(c,subject,{lock:true});const r=await c.query("SELECT id,status FROM listings WHERE id=$1 AND seller_id=$2 FOR UPDATE",[id,profile.id]);if(!r.rowCount)throw new HttpError(404,"Listing not found");if(r.rows[0].status!=="submitted")throw new HttpError(409,"Photos can be added before inspection");const count=await c.query("SELECT count(*)::int AS total FROM listing_images WHERE listing_id=$1",[id]);if(count.rows[0].total>=10)throw new HttpError(409,"Maximum 10 photos");key=await storePhoto(input.photo);await c.query("INSERT INTO listing_images(listing_id,object_key,alt_text,consent_confirmed,sort_order) VALUES($1,$2,$3,true,$4)",[id,key,alt,count.rows[0].total]);});}catch(error){if(key)await removePhoto(key).catch(()=>{});throw error;}return res.status(200).json({ok:true});
  }
  if(input.action==="request_inspection"){
   const id=uuid(input.listingId),when=futureDate(input.preferredAt,"inspection date");
   await transaction(async c=>{const profile=await profileFor(c,subject,{lock:true});const r=await c.query("SELECT id FROM listings WHERE id=$1 AND seller_id=$2 AND status IN ('submitted','inspection') FOR UPDATE",[id,profile.id]);if(!r.rowCount)throw new HttpError(409,"This listing is not available for inspection scheduling");const requestResult=await c.query("INSERT INTO inspection_requests(listing_id,preferred_at) VALUES($1,$2) ON CONFLICT(listing_id) DO UPDATE SET preferred_at=excluded.preferred_at,scheduled_at=NULL,status='requested' WHERE inspection_requests.status IN ('requested','cancelled')",[id,when]);if(!requestResult.rowCount)throw new HttpError(409,"An inspection has already been confirmed");});return res.status(200).json({ok:true});
  }
  if(input.action==="accept_agreement"){
   const agreementId=uuid(input.agreementId);
   const listing=await transaction(async c=>{
    const profile=await profileFor(c,subject,{lock:true});
    const r=await c.query(`SELECT a.id,a.listing_id,a.seller_accepted_at,a.expires_at,l.status,${directApproval()} AS direct_approval FROM agreements a
      JOIN listings l ON l.id=a.listing_id WHERE a.id=$1 AND l.seller_id=$2 AND a.id=(SELECT id FROM agreements WHERE listing_id=l.id ORDER BY created_at DESC LIMIT 1) FOR UPDATE OF l,a`,[agreementId,profile.id]);
    const row=r.rows[0];
    if(!row)throw new HttpError(404,"Agreement not found");
    if(row.direct_approval===true||!["agreement","published","expired"].includes(row.status)||Date.parse(row.expires_at)<=Date.now())throw new HttpError(409,"Agreement no longer available");
    if(!row.seller_accepted_at){
     await c.query("UPDATE agreements SET seller_accepted_at=now() WHERE id=$1",[agreementId]);
     await c.query("INSERT INTO audit_events(actor_id,action,entity_id) VALUES($1,'agreement.accepted',$2)",[profile.id,agreementId]);
    }
    return row.listing_id;
   });
   return res.status(200).json({listingId:listing,accepted:true});
  }
  throw new HttpError(400,"Unknown action");
 }catch(error){return replyError(res,error);}
}
