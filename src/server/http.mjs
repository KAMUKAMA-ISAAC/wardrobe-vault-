export class HttpError extends Error { constructor(status,message){super(message);this.status=status;} }
export function bodyObject(req){
 const value=typeof req.body==="string"?(()=>{try{return JSON.parse(req.body)}catch{return null}})():req.body;
 if(!value||typeof value!=="object"||Array.isArray(value))throw new HttpError(400,"Expected a JSON object");
 return value;
}
export function requiredText(value,label,max=200,min=1){
 if(typeof value!=="string"||value.trim().length<min||value.trim().length>max)throw new HttpError(400,"Invalid "+label);
 return value.trim();
}
export function uuid(value){
 if(typeof value!=="string"||!(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i).test(value))throw new HttpError(400,"Invalid identifier");
 return value;
}
export function positiveAmount(value){
 if(!Number.isSafeInteger(value)||value<1||value>1000000000)throw new HttpError(400,"Enter a valid UGX amount");
 return value;
}
export function optionalText(value,label,max=200){return value==null||value===""?null:requiredText(value,label,max);}
export function replyError(res,error){
 if(error instanceof HttpError)return res.status(error.status).json({error:error.message});
 console.error("Marketplace API error",error?.code||"internal");
 return res.status(503).json({error:"Service unavailable"});
}
export function allow(req,res,methods){
 res.setHeader("Cache-Control","no-store");
 if(!methods.includes(req.method)){res.setHeader("Allow",methods.join(", "));res.status(405).json({error:"Method not allowed"});return false;}
 return true;
}
