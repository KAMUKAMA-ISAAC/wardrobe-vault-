import { HttpError,requiredText,optionalText,positiveAmount } from "../server/http.mjs";
export const categories=["Evening wear","Clothing","Handbags","Shoes","Accessories","Other"];
export const categoryOf=value=>{if(!categories.includes(value))throw new HttpError(400,"Choose a valid category");return value;};
export function futureDate(value,label,now=Date.now()){if(typeof value!=="string"||!Number.isFinite(Date.parse(value))||Date.parse(value)<=now)throw new HttpError(400,"Choose a future "+label);return new Date(value).toISOString();}
export const fulfillmentNext={paid:"collection",collection:"inspected",inspected:"shipped",shipped:"delivered",delivered:"payout_pending"};
export function allowedFulfillment(current,next){if(fulfillmentNext[current]!==next)throw new HttpError(409,"Invalid fulfillment transition");return next;}
