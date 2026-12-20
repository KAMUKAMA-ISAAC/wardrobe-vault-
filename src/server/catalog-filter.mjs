import {HttpError,uuid} from "./http.mjs";
export function catalogFilter(query={}){
 const id=query.listingId===undefined?null:uuid(query.listingId);
 const seller=query.sellerId===undefined?null:uuid(query.sellerId);
 let ids=null;
 if(query.listingIds!==undefined){
  if(typeof query.listingIds!=="string"||query.listingIds.length>3700)throw new HttpError(400,"Invalid listing identifiers");
  const values=query.listingIds===""?[]:query.listingIds.split(",");
  if(values.length>100)throw new HttpError(400,"Too many listing identifiers");
  ids=[...new Set(values.map(uuid))];
 }
 return {id,seller,ids};
}
