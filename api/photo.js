import { allow,HttpError,replyError,uuid } from "../src/server/http.mjs";
import { verifiedIdentity,profileFor } from "../src/server/identity.mjs";
import { db } from "../src/server/database.mjs";
import { readPhoto } from "../src/server/photos.mjs";
export default async function handler(req,res){
 if(!allow(req,res,["GET"]))return;
 try{
  const key="uploaded/"+uuid(req.query.id);
  let result;
  if(req.query.review==="1"){
   const {subject}=await verifiedIdentity(req);
   const profile=await profileFor(db(),subject);
   result=await db().query("SELECT 1 FROM listing_images i JOIN listings l ON l.id=i.listing_id WHERE i.object_key=$1 AND ($2::boolean OR l.seller_id=$3) LIMIT 1",[key,profile.role==="admin",profile.id]);
  }else if(req.query.private==="1"){
   const {subject}=await verifiedIdentity(req);const profile=await profileFor(db(),subject);
   result=await db().query(`SELECT 1 FROM listing_images i JOIN listings l ON l.id=i.listing_id JOIN profiles s ON s.id=l.seller_id JOIN collection_drops d ON d.id=l.drop_id JOIN profiles viewer ON viewer.id=$2 AND viewer.private_vault_access=true WHERE i.object_key=$1 AND i.consent_confirmed=true AND l.status='published' AND l.approved_at IS NOT NULL AND l.inspection_at IS NOT NULL AND s.seller_verified_at IS NOT NULL AND d.early_access_at<=now() AND EXISTS(SELECT 1 FROM agreements a WHERE a.listing_id=l.id AND a.seller_accepted_at IS NOT NULL AND a.admin_approved_at IS NOT NULL AND a.starts_at<=now() AND a.expires_at>now()) LIMIT 1`,[key,profile.id]);
  }else result=await db().query(`SELECT 1 FROM listing_images i JOIN listings l ON l.id=i.listing_id JOIN profiles s ON s.id=l.seller_id
   WHERE i.object_key=$1 AND i.consent_confirmed=true AND l.status='published' AND l.approved_at IS NOT NULL AND l.inspection_at IS NOT NULL
    AND s.seller_verified_at IS NOT NULL AND NOT EXISTS(SELECT 1 FROM collection_drops d WHERE d.id=l.drop_id AND d.starts_at>now()) AND EXISTS(SELECT 1 FROM agreements a WHERE a.listing_id=l.id AND a.seller_accepted_at IS NOT NULL AND a.admin_approved_at IS NOT NULL AND a.starts_at<=now() AND a.expires_at>now()) LIMIT 1`,[key]);
  if(!result.rowCount)throw new HttpError(404,"Photo not found");
  const {bytes,contentType}=await readPhoto(key);
  res.setHeader("Content-Type",contentType);
  res.setHeader("X-Content-Type-Options","nosniff");
  res.setHeader("Content-Security-Policy","default-src 'none'; sandbox");
  return res.status(200).send(bytes);
 }catch(error){return replyError(res,error);}
}
