import {vaultAccess} from "../src/server/vault-lock.mjs";
import {directApproval,publishedReview} from "../src/server/publication.mjs";
import { db } from "../src/server/database.mjs";
import { verifiedIdentity,profileFor } from "../src/server/identity.mjs";
import { publicListing } from "../src/domain/catalog.mjs";
import {catalogFilter} from "../src/server/catalog-filter.mjs";
import { allow,replyError,HttpError } from "../src/server/http.mjs";
const SQL=`
SELECT l.id,l.approved_at,p.title,p.designer,p.story,p.category,s.id AS seller_id,s.display_name AS seller,l.size,l.condition,l.measurements,l.asking_price,${directApproval()} AS direct_approval,f.buyer_bps,f.seller_bps,
 d.title AS drop_title,d.starts_at AS drop_starts_at,COALESCE(d.starts_at>now(),false) AS early_access,
 (SELECT COALESCE(json_agg(json_build_object('key',i.object_key,'alt',i.alt_text) ORDER BY i.sort_order,i.id),'[]'::json) FROM listing_images i WHERE i.listing_id=l.id AND i.consent_confirmed=true) AS images
 FROM listings l JOIN pieces p ON p.id=l.piece_id JOIN profiles s ON s.id=l.seller_id CROSS JOIN fee_settings f
 LEFT JOIN collection_drops d ON d.id=l.drop_id
 WHERE l.status='published' AND ${publishedReview()} AND ($2::uuid IS NULL OR l.id=$2::uuid)
 AND ($3::uuid IS NULL OR l.seller_id=$3::uuid) AND ($4::uuid[] IS NULL OR l.id=ANY($4::uuid[]))
 AND (d.id IS NULL OR d.starts_at<=now() OR ($1::boolean AND d.early_access_at<=now()))
 ORDER BY l.approved_at DESC,l.id DESC LIMIT 101 OFFSET $5::int`;
export default async function handler(req,res){
 if(!allow(req,res,["GET"]))return;
 try{
  let privateAccess=false,vault={configured:false,granted:false,unlocked:false,expiresAt:null};
  if(req.headers.authorization){const {subject}=await verifiedIdentity(req);const profile=await profileFor(db(),subject);vault=await vaultAccess(db(),profile.id,req);privateAccess=vault.unlocked;}
  const {id,seller,ids}=catalogFilter(req.query);
  const rawOffset=req.query?.offset??"0";if(typeof rawOffset!=="string"||!/^\d{1,7}$/.test(rawOffset)||Number(rawOffset)>1000000)throw new HttpError(400,"Invalid catalog offset");const offset=Number(rawOffset);
  const result=await db().query(`WITH catalog AS (${SQL}) SELECT
   COALESCE((SELECT json_agg(c ORDER BY c.approved_at DESC,c.id DESC) FROM catalog c),'[]'::json) AS items,
   COALESCE((SELECT json_agg(d ORDER BY d.starts_at) FROM (SELECT id,title,starts_at,early_access_at FROM collection_drops WHERE starts_at>now() ORDER BY starts_at LIMIT 10) d),'[]'::json) AS drops,
   (SELECT json_build_object('buyer_bps',buyer_bps,'seller_bps',seller_bps) FROM fee_settings WHERE id=true) AS fees`,[privateAccess,id,seller,ids,offset]);
  const snapshot=result.rows[0];
  return res.status(200).json({offersEnabled:process.env.MARKETPLACE_OFFERS_ENABLED==="true",checkoutEnabled:false,privateAccess,vault,fees:snapshot.fees,drops:snapshot.drops,nextOffset:snapshot.items.length>100?offset+100:null,items:snapshot.items.slice(0,100).map(row=>({...publicListing(row),askingPrice:Number(row.asking_price),buyerFeeBps:Number(row.buyer_bps)}))});
 }catch(error){return replyError(res,error);}
}
