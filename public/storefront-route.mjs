const identifier=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function validListingId(value){return typeof value==="string"&&identifier.test(value);}
export function storefrontDestination(search=""){
 const p=new URLSearchParams(search);
 if(p.has("piece"))return "piece";
 if(p.get("saved")==="wishlist")return "saved";
 if(p.get("saved")==="bag")return "bag";
 if(["recent","private","collection"].includes(p.get("view")))return p.get("view");
 if(p.has("seller"))return "seller";
 return "home";
}
export function listingIds(values){return [...new Set(values.filter(validListingId))].slice(0,100);}
export function storefrontHref(view){return Object.hasOwn({saved:1,bag:1,recent:1,private:1,collection:1},view)?({saved:"/?saved=wishlist",bag:"/?saved=bag",recent:"/?view=recent",private:"/?view=private",collection:"/?view=collection"})[view]:"/#collection";}
export function pieceHref(id,from){const p=new URLSearchParams({piece:id});if(["saved","bag","recent","collection"].includes(from))p.set("from",from);return "/?"+p;}

export function collectionPreview(items,view){return view==="home"?items.slice(0,4):items;}
