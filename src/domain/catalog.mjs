import { quote } from "./marketplace.mjs";
export function safeCatalogImage(value,earlyAccess=false){
 if(typeof value==="string"&&/^uploaded\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(value))return "/api/photo?id="+value.slice(9)+(earlyAccess?"&private=1":"");
 try{const u=new URL(value);if(u.protocol==="https:"&&!u.username&&!u.password&&!earlyAccess)return u.href;}catch{}
 return null;
}
export function publicListing(row){
 const unit=Number(row.asking_price),fees=quote(unit,Number(row.buyer_bps),Number(row.seller_bps)),earlyAccess=row.early_access===true;
 const photos=(Array.isArray(row.images)?row.images:[{key:row.image_url,alt:row.title}]).map(p=>({url:safeCatalogImage(p.key,earlyAccess),alt:String(p.alt||row.title)})).filter(p=>p.url);
 return {id:row.id,title:row.title,designer:row.designer,story:row.story,seller:row.seller,sellerId:row.seller_id,size:row.size,condition:row.condition,category:row.category||"Other",measurements:row.measurements||null,price:fees.buyerTotal,currency:"UGX",imageUrl:photos[0]?.url||null,photos,verified:true,reviewType:row.direct_approval===true?'admin_review':'inspection',earlyAccess,dropTitle:row.drop_title||null,releaseAt:row.drop_starts_at||null};
}
