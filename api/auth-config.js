export default function handler(req,res){
 res.setHeader("Cache-Control","no-store");
 if(req.method!=="GET"){res.setHeader("Allow","GET");return res.status(405).json({error:"Method not allowed"});}
 if(process.env.AUTH_ENABLED!=="true"||!process.env.NEON_AUTH_BASE_URL)return res.status(503).json({error:"Account service unavailable"});
 try{const url=new URL(process.env.NEON_AUTH_BASE_URL);if(url.protocol!=="https:"||url.username||url.password)throw Error();return res.status(200).json({baseUrl:url.href});}catch{return res.status(503).json({error:"Account service unavailable"});}
}
