// Present authenticated session and server-owned membership facts. No role or verification editing.
const clean=value=>typeof value==="string"?value.trim():"";
export function profileView(user={},profile={}){
 const name=clean(profile?.display_name)||clean(user?.name)||"Member";
 const initials=name.split(/\s+/u).filter(Boolean).slice(0,2).map(word=>Array.from(word)[0]?.toLocaleUpperCase()||"").join("")||"WV";
 const sellerVerified=Boolean(profile?.seller_verified_at);
 return {name,initials,role:profile?.role==="admin"?"Administrator":"Member",email:clean(user?.email)||"Not available",emailStatus:user?.emailVerified===true?"Verified":user?.emailVerified===false?"Not verified":"",emailVerified:user?.emailVerified===true,joined:profile?.created_at||null,sellerVerified,sellerStatus:sellerVerified?"Verified seller":"Not yet verified"};
}
