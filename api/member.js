import { allow,bodyObject,HttpError,replyError,requiredText,uuid } from "../src/server/http.mjs";
import { db,transaction } from "../src/server/database.mjs";
import { verifiedIdentity,profileFor } from "../src/server/identity.mjs";
import { storePhoto,removePhoto } from "../src/server/photos.mjs";
import { submission } from "../src/domain/workflow.mjs";
export default async function handler(req,res){
 if(!allow(req,res,["GET","POST"]))return;
 try{
  const {subject}=await verifiedIdentity(req);
  if(req.method==="GET"){
   const profile=await profileFor(db(),subject);
   const listings=await db().query(`SELECT l.id,l.status,l.asking_price,l.size,l.condition,p.title,p.designer,
    a.id AS agreement_id,a.starts_at,a.expires_at,a.terms_text,a.seller_accepted_at,a.admin_approved_at
    FROM listings l JOIN pieces p ON p.id=l.piece_id LEFT JOIN LATERAL
    (SELECT id,starts_at,expires_at,terms_text,seller_accepted_at,admin_approved_at FROM agreements WHERE listing_id=l.id ORDER BY created_at DESC LIMIT 1) a ON true
    WHERE l.seller_id=$1 ORDER BY l.created_at DESC LIMIT 100`,[profile.id]);
   const notifications=await db().query("SELECT id,kind,created_at,read_at FROM notifications WHERE profile_id=$1 ORDER BY created_at DESC LIMIT 50",[profile.id]);
   const orders=await db().query(`SELECT o.id,o.status,o.buyer_total,o.seller_payout,o.delivery_fee,o.created_at,o.reservation_expires_at,p.title,CASE WHEN o.buyer_id=$1 THEN 'purchase' ELSE 'sale' END AS direction
     FROM orders o JOIN listings l ON l.id=o.listing_id JOIN pieces p ON p.id=l.piece_id WHERE o.buyer_id=$1 OR o.seller_id=$1 ORDER BY o.created_at DESC LIMIT 100`,[profile.id]);
   return res.status(200).json({profile,listings:listings.rows,notifications:notifications.rows,orders:orders.rows});
  }
  const input=bodyObject(req);
  if(input.action==="profile"){
   const displayName=requiredText(input.displayName,"display name",100);
   const r=await db().query("INSERT INTO profiles(auth_subject,display_name) VALUES($1,$2) ON CONFLICT(auth_subject) DO UPDATE SET display_name=excluded.display_name RETURNING id,display_name,role,seller_verified_at",[subject,displayName]);
   return res.status(200).json({profile:r.rows[0]});
  }
  if(input.action==="read_notifications"){
   const profile=await profileFor(db(),subject);await db().query("UPDATE notifications SET read_at=now() WHERE profile_id=$1 AND read_at IS NULL",[profile.id]);return res.status(200).json({ok:true});
  }
  if(input.action==="submit"){
   const item=submission(input);
   const alt=input.photo?requiredText(input.altText,"photo description",200):null;
   let uploadedKey;let result;
   try{result=await transaction(async c=>{
    const profile=await profileFor(c,subject);
    const p=await c.query("INSERT INTO pieces(original_owner_id,title,designer,story) VALUES($1,$2,$3,$4) RETURNING id",[profile.id,item.title,item.designer,item.story]);
    const l=await c.query("INSERT INTO listings(piece_id,seller_id,asking_price,size,condition) VALUES($1,$2,$3,$4,$5) RETURNING id,status",[p.rows[0].id,profile.id,item.askingPrice,item.size,item.condition]);
    if(input.photo){uploadedKey=await storePhoto(input.photo);await c.query("INSERT INTO listing_images(listing_id,object_key,alt_text,consent_confirmed) VALUES($1,$2,$3,false)",[l.rows[0].id,uploadedKey,alt]);}
    await c.query("INSERT INTO audit_events(actor_id,action,entity_id) VALUES($1,'listing.submitted',$2)",[profile.id,l.rows[0].id]);
    return l.rows[0];
   });}catch(error){if(uploadedKey)await removePhoto(uploadedKey).catch(()=>{});throw error;}
   return res.status(201).json({listing:result});
  }
  if(input.action==="accept_agreement"){
   const agreementId=uuid(input.agreementId);
   const listing=await transaction(async c=>{
    const profile=await profileFor(c,subject);
    const r=await c.query(`SELECT a.id,a.listing_id,a.seller_accepted_at,a.expires_at,l.status FROM agreements a
      JOIN listings l ON l.id=a.listing_id WHERE a.id=$1 AND l.seller_id=$2 AND a.id=(SELECT id FROM agreements WHERE listing_id=l.id ORDER BY created_at DESC LIMIT 1) FOR UPDATE OF l,a`,[agreementId,profile.id]);
    const row=r.rows[0];
    if(!row)throw new HttpError(404,"Agreement not found");
    if(!["agreement","published","expired"].includes(row.status)||Date.parse(row.expires_at)<=Date.now())throw new HttpError(409,"Agreement no longer available");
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
