import {directApproval,publishedReview} from "../src/server/publication.mjs";
import { allow,bodyObject,HttpError,replyError,uuid } from "../src/server/http.mjs";
import { db,transaction } from "../src/server/database.mjs";
import { verifiedIdentity,profileFor } from "../src/server/identity.mjs";
import { buyerOffer,offerDecision } from "../src/domain/offers.mjs";
async function lockListing(c,id){
 const r=await c.query(`SELECT l.id,l.seller_id,l.asking_price,l.status,a.expires_at,${directApproval()} AS direct_approval,
  (${publishedReview('l','p')} AND NOT EXISTS(SELECT 1 FROM collection_drops d WHERE d.id=l.drop_id AND d.starts_at>now())) AS eligible
  FROM listings l JOIN profiles p ON p.id=l.seller_id LEFT JOIN LATERAL
  (SELECT expires_at FROM agreements WHERE listing_id=l.id AND seller_accepted_at IS NOT NULL AND admin_approved_at IS NOT NULL
   AND starts_at<=now() AND expires_at>now() ORDER BY expires_at DESC LIMIT 1) a ON true
  WHERE l.id=$1 FOR UPDATE OF l`,[id]);return r.rows[0];
}
export default async function handler(req,res){
 if(!allow(req,res,["GET","POST"]))return;
 try{
  const {subject}=await verifiedIdentity(req);
  if(req.method==="GET"){
   const actor=await profileFor(db(),subject);
   const result=await db().query(`SELECT o.id,o.listing_id,o.status,o.base_amount,o.buyer_fee,o.seller_fee,o.expires_at,p.title,
     CASE WHEN l.seller_id=$1 THEN 'received' ELSE 'sent' END AS direction
     FROM offers o JOIN listings l ON l.id=o.listing_id JOIN pieces p ON p.id=l.piece_id
     WHERE l.seller_id=$1 OR o.buyer_id=$1 ORDER BY o.created_at DESC LIMIT 100`,[actor.id]);
   return res.status(200).json({offers:result.rows,enabled:process.env.MARKETPLACE_OFFERS_ENABLED==="true",checkoutEnabled:process.env.CHECKOUT_ENABLED==="true"});
  }
  if(process.env.MARKETPLACE_OFFERS_ENABLED!=="true")throw new HttpError(503,"Offers are not open yet");
  const input=bodyObject(req);
  const result=await transaction(async c=>{
   const actor=await profileFor(c,subject,{lock:true});
   if(input.action==="make"){
    const listingId=uuid(input.listingId);const listing=await lockListing(c,listingId);
    const f=await c.query("SELECT buyer_bps,seller_bps FROM fee_settings WHERE id=true");if(!f.rowCount)throw new HttpError(503,"Fee settings unavailable");
    const q=buyerOffer({listing,buyerId:actor.id,baseAmount:input.baseAmount,fee:f.rows[0],now:new Date().toISOString()});
    const prior=await c.query("SELECT id FROM offers WHERE buyer_id=$1 AND listing_id=$2 AND status='pending' AND expires_at>now() LIMIT 1",[actor.id,listingId]);
    if(prior.rowCount)throw new HttpError(409,"You already have a pending offer for this piece");
    await c.query("UPDATE offers SET status='expired' WHERE buyer_id=$1 AND listing_id=$2 AND status='pending' AND expires_at<=now()",[actor.id,listingId]);
    const offer=await c.query("INSERT INTO offers(listing_id,buyer_id,base_amount,buyer_fee,seller_fee,expires_at) VALUES($1,$2,$3,$4,$5,$6) RETURNING id,status,expires_at",[listingId,actor.id,q.base,q.buyerFee,q.sellerFee,q.expiresAt]);
    await c.query("INSERT INTO notifications(profile_id,kind,payload) VALUES($1,'offer.received',jsonb_build_object('offerId',$2::text,'listingId',$3::text))",[listing.seller_id,offer.rows[0].id,listingId]);
    return {offer:offer.rows[0],buyerTotal:q.buyerTotal};
   }
   if(input.action==="decide"){
    const offerId=uuid(input.offerId);
    const link=await c.query("SELECT listing_id FROM offers WHERE id=$1",[offerId]);if(!link.rowCount)throw new HttpError(404,"Offer not found");
    const listing=await lockListing(c,link.rows[0].listing_id);
    const row=await c.query("SELECT * FROM offers WHERE id=$1 FOR UPDATE",[offerId]);
    const offer=row.rows[0];const decision=offerDecision({offer,listing,sellerId:actor.id,decision:input.decision,now:new Date().toISOString()});
    if(decision==="accepted"){
     if(process.env.CHECKOUT_ENABLED!=="true")throw new HttpError(503,"Checkout is not open yet");
     const buyer=await c.query("SELECT id FROM profiles WHERE id=$1 AND deactivated_at IS NULL FOR SHARE",[offer.buyer_id]);if(!buyer.rowCount)throw new HttpError(409,"The buyer account is no longer active.");
     const r=await c.query(`INSERT INTO orders(listing_id,offer_id,buyer_id,seller_id,base_amount,buyer_fee,seller_fee,reservation_expires_at)
     VALUES($1,$2,$3,$4,$5,$6,$7,LEAST(now()+interval '24 hours',COALESCE($8::timestamptz,now()+interval '24 hours'))) RETURNING id`,[listing.id,offer.id,offer.buyer_id,actor.id,offer.base_amount,offer.buyer_fee,offer.seller_fee,listing.expires_at]);
     await c.query("UPDATE listings SET status='reserved' WHERE id=$1",[listing.id]);
     await c.query("UPDATE offers SET status='rejected' WHERE listing_id=$1 AND id<>$2 AND status='pending'",[listing.id,offerId]);
     await c.query("UPDATE offers SET status='accepted' WHERE id=$1",[offerId]);
     await c.query("INSERT INTO notifications(profile_id,kind,payload) VALUES($1,'offer.accepted',jsonb_build_object('offerId',$2::text,'orderId',$3::text))",[offer.buyer_id,offerId,r.rows[0].id]);
     return {id:offerId,status:decision,orderId:r.rows[0].id};
    }
    await c.query("UPDATE offers SET status='rejected' WHERE id=$1",[offerId]);
    await c.query("INSERT INTO notifications(profile_id,kind,payload) VALUES($1,'offer.rejected',jsonb_build_object('offerId',$2::text))",[offer.buyer_id,offerId]);
    return {id:offerId,status:decision};
   }
   throw new HttpError(400,"Unknown action");
  });
  return res.status(200).json(result);
 }catch(error){return replyError(res,error);}
}
