import {allow,bodyObject,HttpError,replyError} from "../src/server/http.mjs";
import {db,transaction} from "../src/server/database.mjs";
import {verifiedIdentity,profileFor} from "../src/server/identity.mjs";
import {vaultAccess,unlockVault,vaultToken,vaultCookie,vaultSeconds} from "../src/server/vault-lock.mjs";
export default async function handler(req,res){
 if(!allow(req,res,["GET","POST"]))return;
 try{const {subject}=await verifiedIdentity(req);const profile=await profileFor(db(),subject);
  if(req.method==="GET")return res.status(200).json(await vaultAccess(db(),profile.id,req));
  const input=bodyObject(req);
  if(input.action==="lock"){await db().query("UPDATE private_vault_members SET token_hash=NULL,expires_at=NULL WHERE profile_id=$1 AND token_hash=$2",[profile.id,vaultToken(req)]);res.setHeader("Set-Cookie",vaultCookie());return res.status(200).json({ok:true});}
  if(input.action!=="unlock")throw new HttpError(400,"Unknown action");
  const result=await transaction(c=>unlockVault(c,profile.id,input.passphrase));if(result.error)throw new HttpError(result.status,result.error);
  res.setHeader("Set-Cookie",vaultCookie(result.token,vaultSeconds));return res.status(200).json({unlocked:true,expiresAt:result.expiresAt});
 }catch(error){return replyError(res,error);}
}
