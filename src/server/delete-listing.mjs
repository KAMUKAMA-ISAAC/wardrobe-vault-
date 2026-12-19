import {HttpError} from "./http.mjs";
export function canDeleteListing(status){return ["submitted","inspection","agreement","published","expired","rejected"].includes(status);}
export async function deleteListing(client,listing,actorId,{seller=false}={}){
 if(!canDeleteListing(listing.status)||(seller&&!["submitted","rejected"].includes(listing.status)))throw new HttpError(409,"This listing cannot be deleted.");
 if((await client.query("SELECT id FROM orders WHERE listing_id=$1 LIMIT 1",[listing.id])).rowCount)throw new HttpError(409,"Listings connected to orders cannot be deleted.");
 await client.query("UPDATE listings SET status='removed' WHERE id=$1",[listing.id]);
 await client.query("UPDATE inspection_requests SET status='cancelled' WHERE listing_id=$1 AND status IN ('requested','confirmed')",[listing.id]);
 const offers=await client.query("UPDATE offers SET status='rejected' WHERE listing_id=$1 AND status='pending' RETURNING id,buyer_id",[listing.id]);
 for(const o of offers.rows)await client.query("INSERT INTO notifications(profile_id,kind,payload) VALUES($1,'offer.rejected',jsonb_build_object('offerId',$2::text))",[o.buyer_id,o.id]);
 await client.query("INSERT INTO audit_events(actor_id,action,entity_id) VALUES($1,'listing.deleted',$2)",[actorId,listing.id]);
 if(!seller)await client.query("INSERT INTO notifications(profile_id,kind,payload) VALUES($1,'listing.removed',jsonb_build_object('listingId',$2::text))",[listing.seller_id,listing.id]);
 return {id:listing.id,status:"removed"};
}
