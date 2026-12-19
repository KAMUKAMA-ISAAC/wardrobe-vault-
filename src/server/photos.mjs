import { randomUUID } from "node:crypto";
import { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand } from "@aws-sdk/client-s3";
import { HttpError } from "./http.mjs";
const bucket="wardrobe-photos";
export const photoKeyPattern=/^uploaded\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
let client;
function storage(){
 if(!process.env.AWS_ENDPOINT_URL_S3||!process.env.AWS_REGION||!process.env.AWS_ACCESS_KEY_ID||!process.env.AWS_SECRET_ACCESS_KEY)throw new HttpError(503,"Photo storage is not connected");
 return client??=new S3Client({endpoint:process.env.AWS_ENDPOINT_URL_S3,region:process.env.AWS_REGION,forcePathStyle:true,maxAttempts:2});
}
export function decodePhoto(photo){
 if(typeof photo!=="string"||photo.length>4000000||!(/^[A-Za-z0-9+/]+={0,2}$/).test(photo)||photo.length%4!==0)throw new HttpError(400,"Choose a JPEG, PNG or WebP photo under 3 MB");
 const bytes=Buffer.from(photo,"base64");
 if(bytes.length<16||bytes.length>3000000)throw new HttpError(400,"Choose a valid photo under 3 MB");
 let contentType;
 if(bytes[0]===255&&bytes[1]===216&&bytes[2]===255)contentType="image/jpeg";
 else if(bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))contentType="image/png";
 else if(bytes.toString("ascii",0,4)==="RIFF"&&bytes.toString("ascii",8,12)==="WEBP")contentType="image/webp";
 else throw new HttpError(400,"Choose a JPEG, PNG or WebP photo");
 return {bytes,contentType};
}
export async function storePhoto(photo){
 const {bytes,contentType}=decodePhoto(photo);
 const key="uploaded/"+randomUUID();
 await storage().send(new PutObjectCommand({Bucket:bucket,Key:key,Body:bytes,ContentType:contentType,CacheControl:"private, no-store"}));
 return key;
}
export async function removePhoto(key){if(photoKeyPattern.test(key))await storage().send(new DeleteObjectCommand({Bucket:bucket,Key:key}));}
export async function readPhoto(key){
 if(!photoKeyPattern.test(key))throw new HttpError(404,"Photo not found");
 const result=await storage().send(new GetObjectCommand({Bucket:bucket,Key:key}));
 if(!["image/jpeg","image/png","image/webp"].includes(result.ContentType)||!result.Body)throw new HttpError(404,"Photo not found");
 return {bytes:Buffer.from(await result.Body.transformToByteArray()),contentType:result.ContentType};
}

export async function storeCover(photo){
 const {bytes,contentType}=decodePhoto(photo);
 await storage().send(new PutObjectCommand({Bucket:bucket,Key:"site-cover/cover",Body:bytes,ContentType:contentType,CacheControl:"no-store"}));
}
export async function readCover(){
 const result=await storage().send(new GetObjectCommand({Bucket:bucket,Key:"site-cover/cover"}));
 if(!["image/jpeg","image/png","image/webp"].includes(result.ContentType)||!result.Body)throw new HttpError(404,"Cover not found");
 return {bytes:Buffer.from(await result.Body.transformToByteArray()),contentType:result.ContentType};
}
