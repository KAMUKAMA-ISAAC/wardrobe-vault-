export function isPageNavigation(current,destination,{modified=false,button=0,target="",download=false,prevented=false}={}){
 if(modified||button!==0||download||prevented||(target&&target.toLowerCase()!=="_self"))return false;
 try{const from=new URL(current),to=new URL(destination,from);return ["http:","https:"].includes(to.protocol)&&from.origin===to.origin&&(from.pathname!==to.pathname||from.search!==to.search);}catch{return false;}
}
export function activeTab(path,hash="",collectionVisible=false,search=""){
 if(/^\/sell(?:\.html)?\/?$/.test(path))return "sell";
 if(path==="/account.html"){const q=new URLSearchParams(search);return !hash.startsWith("#admin")&&(q.get("profile")==="1"||q.has("people")||q.has("person"))?"profile":"account";}
 if(/^\/admin(?:\.html)?\/?$/.test(path))return "account";
 if(path==="/"||path==="/index.html")return collectionVisible||hash==="#collection"?"collection":"home";
 return "home";
}
