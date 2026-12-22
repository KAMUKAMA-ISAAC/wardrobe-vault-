import {vaultAccess} from "../src/server/vault-lock.mjs";
import {publishedReview} from "../src/server/publication.mjs";
import { allow,HttpError,replyError,uuid } from "../src/server/http.mjs";
import { verifiedIdentity,profileFor } from "../src/server/identity.mjs";
import { db } from "../src/server/database.mjs";
import { readPhoto } from "../src/server/photos.mjs";
export default async function handler(req,res){
 if(!allow(req,res,["GET"]))return;
 try{
  const key="uploaded/"+uuid(req.query.id);
  let result;
  if(req.query.avatar==="1"){
   result=await db().query("SELECT 1 FROM profiles WHERE avatar_key=$1 AND deactivated_at IS NULL LIMIT 1",[key]);
  }else if(req.query.review==="1"){
   const {subject}=await verifiedIdentity(req);
   const profile=await profileFor(db(),subject);
   result=await db().query("SELECT 1 FROM listing_images i JOIN listings l ON l.id=i.listing_id WHERE i.object_key=$1 AND ($2::boolean OR l.seller_id=$3) LIMIT 1",[key,profile.role==="admin",profile.id]);
  }else if(req.query.private==="1"){
   const {subject}=await verifiedIdentity(req);const profile=await profileFor(db(),subject);if(!(await vaultAccess(db(),profile.id,req)).unlocked)throw new HttpError(403,"Unlock Private Vault first.");
   result=await db().query(`SELECT 1 FROM listing_images i JOIN listings l ON l.id=i.listing_id JOIN profiles s ON s.id=l.seller_id JOIN collection_drops d ON d.id=l.drop_id WHERE i.object_key=$1 AND i.consent_confirmed=true AND l.status='published' AND ${publishedReview()} AND d.early_access_at<=now() LIMIT 1`,[key]);
  }else result=await db().query(`SELECT 1 FROM listing_images i JOIN listings l ON l.id=i.listing_id JOIN profiles s ON s.id=l.seller_id
   WHERE i.object_key=$1 AND i.consent_confirmed=true AND l.status='published' AND ${publishedReview()} AND NOT EXISTS(SELECT 1 FROM collection_drops d WHERE d.id=l.drop_id AND d.starts_at>now()) LIMIT 1`,[key]);
  if(!result.rowCount)throw new HttpError(404,"Photo not found");
  const {bytes,contentType}=await readPhoto(key);
  res.setHeader("Content-Type",contentType);
  if(req.query.avatar==="1")res.setHeader("Cache-Control","private, no-store");
  res.setHeader("X-Content-Type-Options","nosniff");
  res.setHeader("Content-Security-Policy","default-src 'none'; sandbox");
  return res.status(200).send(bytes);
 }catch(error){return replyError(res,error);}
}
