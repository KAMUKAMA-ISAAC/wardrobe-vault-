import {HttpError} from "./http.mjs";
export const terminalOrderStates=Object.freeze(["closed","cancelled","refunded"]);
export const activeOrderCondition="status NOT IN ('closed','cancelled','refunded')";
export const archiveableOrder=status=>terminalOrderStates.includes(status);
export const archiveableListing=status=>["submitted","inspection","agreement","published","expired","rejected","sold"].includes(status);
export const deletableMember=(member,actorId)=>!!member&&member.role==="member"&&member.id!==actorId&&!member.deactivated_at;
const audit=(client,actor,action,id)=>client.query("INSERT INTO audit_events(actor_id,action,entity_id) VALUES($1,$2,$3)",[actor,action,id]);
export async function archiveOrder(client,id,actor){
 const result=await client.query("SELECT id,status,archived_at FROM orders WHERE id=$1 FOR UPDATE",[id]);const order=result.rows[0];
 if(!order||order.archived_at)throw new HttpError(404,"Order not found.");
 if(!archiveableOrder(order.status))throw new HttpError(409,"Complete, cancel or refund the order before deleting it.");
 await client.query("UPDATE orders SET archived_at=now() WHERE id=$1",[id]);await audit(client,actor,"order.archived",id);return {ok:true,deleted:"order"};
}
export async function archiveListing(client,listing,actor,{notify=true}={}){
 if(!archiveableListing(listing.status)||listing.archived_at)throw new HttpError(409,"Reserved or already deleted listings cannot be deleted.");
 if((await client.query("SELECT id FROM orders WHERE listing_id=$1 AND "+activeOrderCondition+" LIMIT 1",[listing.id])).rowCount)throw new HttpError(409,"An active order protects this listing.");
 await client.query("UPDATE listings SET archived_at=now(),status=CASE WHEN status='sold' THEN status ELSE 'removed' END WHERE id=$1",[listing.id]);
 await client.query("UPDATE inspection_requests SET status='cancelled' WHERE listing_id=$1 AND status IN ('requested','confirmed')",[listing.id]);
 const offers=await client.query("UPDATE offers SET status='rejected' WHERE listing_id=$1 AND status='pending' RETURNING id,buyer_id",[listing.id]);
 for(const offer of offers.rows)await client.query("INSERT INTO notifications(profile_id,kind,payload) VALUES($1,'offer.rejected',jsonb_build_object('offerId',$2::text))",[offer.buyer_id,offer.id]);
 await audit(client,actor,"listing.archived",listing.id);
 if(notify)await client.query("INSERT INTO notifications(profile_id,kind,payload) VALUES($1,'listing.removed',jsonb_build_object('listingId',$2::text))",[listing.seller_id,listing.id]);
 return {ok:true,deleted:"listing"};
}
export async function deactivateMember(client,id,actor){
 const r=await client.query("SELECT id,role,deactivated_at FROM profiles WHERE id=$1 FOR UPDATE",[id]);const member=r.rows[0];
 if(!member||member.deactivated_at)throw new HttpError(404,"Member not found.");
 if(!deletableMember(member,actor))throw new HttpError(409,"Administrator accounts cannot be deleted here.");
 const listings=await client.query("SELECT id,status,seller_id,archived_at FROM listings WHERE seller_id=$1 AND status<>'removed' AND archived_at IS NULL FOR UPDATE",[id]);
 if(listings.rows.some(l=>l.status==="reserved")||(await client.query("SELECT id FROM orders WHERE (buyer_id=$1 OR seller_id=$1) AND "+activeOrderCondition+" LIMIT 1",[id])).rowCount)throw new HttpError(409,"Resolve this member’s active orders or reservations first.");
 for(const listing of listings.rows)if(archiveableListing(listing.status))await archiveListing(client,listing,actor,{notify:false});
 await client.query("UPDATE offers SET status='withdrawn' WHERE buyer_id=$1 AND status='pending'",[id]);
 await client.query("UPDATE concierge_requests SET status='closed' WHERE profile_id=$1 AND status<>'closed'",[id]);
 await client.query("UPDATE private_vault_members SET granted=false,token_hash=NULL,expires_at=NULL WHERE profile_id=$1",[id]);
 await client.query("UPDATE profiles SET deactivated_at=now(),private_vault_access=false WHERE id=$1",[id]);
 await audit(client,actor,"member.deactivated",id);return {ok:true,deleted:"member"};
}
