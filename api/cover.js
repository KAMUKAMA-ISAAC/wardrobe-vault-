import { allow } from "../src/server/http.mjs";
import { readCover } from "../src/server/photos.mjs";
export default async function handler(req,res){
 if(!allow(req,res,["GET"]))return;
 try{const {bytes,contentType}=await readCover();res.setHeader("Content-Type",contentType);res.setHeader("X-Content-Type-Options","nosniff");res.setHeader("Content-Security-Policy","default-src 'none'; sandbox");return res.status(200).send(bytes);}
 catch(error){if(!["NoSuchKey","NotFound"].includes(error?.name))console.error("Cover unavailable",error?.name||"unknown");return res.redirect(302,"https://images.pexels.com/photos/6046220/pexels-photo-6046220.jpeg?cs=srgb&dl=pexels-skylar-kang-6046220.jpg&fm=jpg");}
}
