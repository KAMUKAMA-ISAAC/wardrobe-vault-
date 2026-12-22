import { createRemoteJWKSet,jwtVerify } from "jose";
import { db } from "./database.mjs";
import { HttpError } from "./http.mjs";
let cache;
export function readBearer(header){
 if(typeof header!=="string"||header.length>8192)throw new HttpError(401,"Sign in required");
 const match=/^Bearer ([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/.exec(header);
 if(!match)throw new HttpError(401,"Sign in required");
 return match[1];
}
function configuration(){
 const {AUTH_ISSUER:issuer,AUTH_AUDIENCE:audience,AUTH_JWKS_URL:jwksUrl,AUTH_ALGORITHM:algorithm}=process.env;
 if(process.env.AUTH_ENABLED!=="true"||!issuer||!audience||!jwksUrl||!["RS256","ES256","EdDSA"].includes(algorithm))throw new HttpError(503,"Account service not connected");
 let url;try{url=new URL(jwksUrl);if(url.protocol!=="https:"||url.username||url.password)throw Error();}catch{throw new HttpError(503,"Account service not connected");}
 const key=[issuer,audience,url.href,algorithm].join("|");
 if(cache?.key!==key)cache={key,issuer,audience,algorithm,jwks:createRemoteJWKSet(url,{timeoutDuration:5000})};
 return cache;
}
export async function verifiedIdentity(req){
 const conf=configuration();const token=readBearer(req.headers?.authorization);let subject;
 try{
   const {payload}=await jwtVerify(token,conf.jwks,{issuer:conf.issuer,audience:conf.audience,algorithms:[conf.algorithm],requiredClaims:["sub","exp","iat"],maxTokenAge:"15m",clockTolerance:5});
   if(typeof payload.sub!=="string"||!payload.sub||payload.sub.length>200)throw new Error("bad subject");
   subject=payload.sub;
 }catch{throw new HttpError(401,"Invalid or expired session");}
 // Enforce verified email even for sessions issued before the verification policy was enabled.
 await requireVerifiedEmail(db(),subject);
 return {subject};
}
export async function requireVerifiedEmail(client,subject){
 const result=await client.query('SELECT "emailVerified" FROM neon_auth."user" WHERE id::text=$1',[subject]);
 if(result.rows[0]?.emailVerified!==true)throw new HttpError(403,"Verify your email to continue.");
}
export async function profileFor(client,subject,{admin=false,lock=false}={}){
 const result=await client.query("SELECT id,display_name,role,seller_verified_at,deactivated_at,created_at,avatar_key FROM profiles WHERE auth_subject=$1"+(lock?" FOR SHARE":""),[subject]);
 const row=result.rows[0];
 if(!row)throw new HttpError(409,"Create a profile first");
 if(row.deactivated_at)throw new HttpError(403,"This member account has been deactivated.");
 if(admin&&row.role!=="admin")throw new HttpError(403,"Admin access required");
 return row;
}
