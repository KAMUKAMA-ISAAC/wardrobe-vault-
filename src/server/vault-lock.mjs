import {scrypt,randomBytes,createHash,timingSafeEqual} from "node:crypto";
import {promisify} from "node:util";
import {HttpError} from "./http.mjs";
const derive=promisify(scrypt),options={N:131072,r:8,p:1,maxmem:192*1024*1024};
export const vaultSeconds=1800;
export function validPassphrase(value){return typeof value==="string"&&value.length<=128&&(/^[0-9]{8,128}$/.test(value)||value.length>=12&&value.trim().length>=12);}
export async function hashPassphrase(value){if(!validPassphrase(value))throw new HttpError(400,"Use a PIN of at least 8 digits or a passphrase of at least 12 characters.");const salt=randomBytes(16).toString("hex");return {salt,hash:(await derive(value,salt,32,options)).toString("hex")};}
export async function matchesPassphrase(value,salt,hash){if(typeof value!=="string"||value.length>128||!value.length||!(/^[a-f0-9]{32}$/.test(salt||""))||!(/^[a-f0-9]{64}$/.test(hash||"")))return false;const candidate=await derive(value,salt,32,options);return timingSafeEqual(candidate,Buffer.from(hash,"hex"));}
export function tokenDigest(token){return typeof token==="string"&&/^[a-f0-9]{64}$/.test(token)?createHash("sha256").update(token).digest("hex"):null;}
export function vaultToken(req){const part=String(req.headers?.cookie||"").split(";").map(x=>x.trim()).find(x=>x.startsWith("__Secure-wv_vault="));return tokenDigest(part?.slice("__Secure-wv_vault=".length));}
export function vaultCookie(token="",seconds=0){return "__Secure-wv_vault="+token+"; Path=/api; HttpOnly; Secure; SameSite=Strict; Max-Age="+seconds;}
export function retrySeconds(failures){return failures>=15?900:failures>=10?300:failures>=5?60:0;}
export async function vaultAccess(client,profileId,req){
 const digest=vaultToken(req);const r=await client.query(`SELECT (s.passphrase_hash IS NOT NULL) AS configured,COALESCE(m.granted,false) AS granted,
 (s.passphrase_hash IS NOT NULL AND COALESCE(m.granted,false) AND m.version=s.version AND m.token_hash=$2 AND m.expires_at>now()) AS unlocked,
 m.expires_at FROM private_vault_settings s LEFT JOIN private_vault_members m ON m.profile_id=$1 WHERE s.id=true`,[profileId,digest]);const row=r.rows[0]||{};
 return {configured:row.configured===true,granted:row.granted===true,unlocked:row.unlocked===true,expiresAt:row.unlocked===true?row.expires_at:null};
}
export async function unlockVault(client,profileId,passphrase){
 const s=(await client.query("SELECT passphrase_hash,salt,version FROM private_vault_settings WHERE id=true FOR SHARE")).rows[0];
 const m=(await client.query("SELECT * FROM private_vault_members WHERE profile_id=$1 AND granted=true FOR UPDATE",[profileId])).rows[0];
 if(!s?.passphrase_hash||!m)throw new HttpError(403,"Private Vault access is unavailable.");
 const now=Date.now(),same=m.version===s.version,remaining=same?Math.ceil((Date.parse(m.retry_at)-now)/1000):0;
 if(remaining>0)return {error:"Try again in "+remaining+" seconds.",status:429};
 if(!await matchesPassphrase(passphrase,s.salt,s.passphrase_hash)){
  const failures=(same?m.failures:0)+1,delay=retrySeconds(failures);
  await client.query("UPDATE private_vault_members SET failures=$2,retry_at=CASE WHEN $3::integer>0 THEN now()+$3*interval '1 second' ELSE NULL END,version=$4,token_hash=NULL,expires_at=NULL WHERE profile_id=$1",[profileId,failures,delay,s.version]);
  return {error:delay?"Incorrect passphrase. Try again in "+delay+" seconds.":"Incorrect passphrase.",status:delay?429:403};
 }
 const token=randomBytes(32).toString("hex");
 const result=await client.query("UPDATE private_vault_members SET token_hash=$2,expires_at=now()+$3*interval '1 second',failures=0,retry_at=NULL,version=$4 WHERE profile_id=$1 RETURNING expires_at",[profileId,tokenDigest(token),vaultSeconds,s.version]);
 return {token,expiresAt:result.rows[0].expires_at};
}
