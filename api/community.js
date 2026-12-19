import {vaultAccess} from "../src/server/vault-lock.mjs";
import {publishedReview} from "../src/server/publication.mjs";
import { allow,bodyObject,HttpError,replyError,requiredText,positiveAmount,uuid } from "../src/server/http.mjs";
import { db,transaction } from "../src/server/database.mjs";
import { verifiedIdentity,profileFor } from "../src/server/identity.mjs";
export default async function handler(req,res){
 if(!allow(req,res,["GET","POST"]))return;
 try{
  const {subject}=await verifiedIdentity(req);
  const actor=await profileFor(db(),subject);
  if(req.method==="GET"){
   const [saved,following,requests]=await Promise.all([
    db().query("SELECT listing_id,kind FROM saved_listings WHERE profile_id=$1 ORDER BY created_at DESC LIMIT 300",[actor.id]),
    db().query("SELECT f.seller_id,p.display_name FROM seller_follows f JOIN profiles p ON p.id=f.seller_id WHERE f.profile_id=$1 AND p.deactivated_at IS NULL ORDER BY f.created_at DESC LIMIT 100",[actor.id]),
    db().query("SELECT id,details,budget_ugx,status,created_at FROM concierge_requests WHERE profile_id=$1 ORDER BY created_at DESC LIMIT 50",[actor.id])]);
   return res.status(200).json({saved:saved.rows,following:following.rows,requests:requests.rows});
  }
  const input=bodyObject(req);
  if(input.action==="save"){
   const listingId=uuid(input.listingId),kind=input.kind;if(!["wishlist","bag"].includes(kind)||typeof input.enabled!=="boolean")throw new HttpError(400,"Invalid saved item");
   await transaction(async c=>{await profileFor(c,subject,{lock:true});
    if(!input.enabled){await c.query("DELETE FROM saved_listings WHERE profile_id=$1 AND listing_id=$2 AND kind=$3",[actor.id,listingId,kind]);return;}
    const unlocked=(await vaultAccess(c,actor.id,req)).unlocked;
    const allowed=await c.query(`SELECT l.id FROM listings l JOIN profiles s ON s.id=l.seller_id LEFT JOIN collection_drops d ON d.id=l.drop_id WHERE l.id=$1 AND l.status='published' AND ${publishedReview()} AND (d.id IS NULL OR d.starts_at<=now() OR ($2::boolean AND d.early_access_at<=now()))`,[listingId,unlocked]);
    if(!allowed.rowCount)throw new HttpError(409,"This piece is not available");
    const n=await c.query("SELECT count(*)::int AS n FROM saved_listings WHERE profile_id=$1",[actor.id]);if(n.rows[0].n>=300)throw new HttpError(409,"Your saved pieces are full");
    await c.query("INSERT INTO saved_listings(profile_id,listing_id,kind) VALUES($1,$2,$3) ON CONFLICT DO NOTHING",[actor.id,listingId,kind]);
   });return res.status(200).json({ok:true});
  }
  if(input.action==="follow"){
   const id=uuid(input.sellerId);if(typeof input.enabled!=="boolean"||id===actor.id)throw new HttpError(400,"Invalid seller");
   await transaction(async c=>{await profileFor(c,subject,{lock:true});if(!input.enabled){await c.query("DELETE FROM seller_follows WHERE profile_id=$1 AND seller_id=$2",[actor.id,id]);return;}const r=await c.query("SELECT id FROM profiles WHERE id=$1 AND seller_verified_at IS NOT NULL AND deactivated_at IS NULL",[id]);if(!r.rowCount)throw new HttpError(404,"Seller not found");const n=await c.query("SELECT count(*)::int AS n FROM seller_follows WHERE profile_id=$1",[actor.id]);if(n.rows[0].n>=100)throw new HttpError(409,"Following limit reached");await c.query("INSERT INTO seller_follows(profile_id,seller_id) VALUES($1,$2) ON CONFLICT DO NOTHING",[actor.id,id]);});return res.status(200).json({ok:true});
  }
  if(input.action==="concierge"){
   const details=requiredText(input.details,"request details",1000,10),budget=input.budget==null?null:positiveAmount(input.budget);
   const r=await db().query("SELECT count(*)::int AS n FROM concierge_requests WHERE profile_id=$1 AND status<>'closed'",[actor.id]);if(r.rows[0].n>=5)throw new HttpError(409,"You already have five open requests");
   await db().query("INSERT INTO concierge_requests(profile_id,details,budget_ugx) VALUES($1,$2,$3)",[actor.id,details,budget]);return res.status(201).json({ok:true});
  }
  throw new HttpError(400,"Unknown action");
 }catch(error){return replyError(res,error);}
}
