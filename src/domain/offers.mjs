import { quote } from "./marketplace.mjs";
import { HttpError,positiveAmount } from "../server/http.mjs";
export function buyerOffer({listing,buyerId,baseAmount,fee,now}){
 const base=positiveAmount(baseAmount);
 if(!listing||listing.status!=="published"||listing.seller_id===buyerId||!listing.eligible)throw new HttpError(409,"Item unavailable to this buyer");
 if(base>=Number(listing.asking_price))throw new HttpError(400,"Offer must be below asking price");
 const at=Date.parse(now),expiry=listing.direct_approval===true?at+48*3600000:Date.parse(listing.expires_at);
 if(!Number.isFinite(expiry)||!Number.isFinite(at)||expiry<=at)throw new HttpError(409,"Listing expired");
 return {...quote(base,Number(fee.buyer_bps),Number(fee.seller_bps)),expiresAt:new Date(Math.min(expiry,at+48*3600000)).toISOString()};
}
export function offerDecision({offer,listing,sellerId,decision,now}){
 if(!offer||!listing||listing.seller_id!==sellerId)throw new HttpError(404,"Offer not found");
 if(!["accepted","rejected"].includes(decision))throw new HttpError(400,"Invalid decision");
 if(offer.status!=="pending")throw new HttpError(409,"Offer already decided");
 if(decision==="accepted"&&(!listing.eligible||listing.status!=="published"||Date.parse(offer.expires_at)<=Date.parse(now)||(listing.direct_approval!==true&&(!Number.isFinite(Date.parse(listing.expires_at))||Date.parse(listing.expires_at)<=Date.parse(now)))))throw new HttpError(409,"Offer or listing expired");
 return decision;
}
