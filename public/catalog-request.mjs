// Never persist a catalog response or send a member bearer token with public browsing. Same-origin cookies also allow protected deployment previews.
export async function fetchPublicCatalog(path,prefetched=null,fetcher=fetch){
 const options={cache:"no-store",credentials:"same-origin"};
 let response;
 if(prefetched){try{response=await prefetched;}catch{}}
 // A failed prefetch is retried once; ordinary GET requests also tolerate one transient error.
 for(let attempt=0;attempt<2;attempt++){
  if(!response){try{response=await fetcher(path,options);}catch{if(attempt===1)throw new Error("Collection unavailable");continue;}}
  if(response.ok){const data=await response.json();if(!Array.isArray(data?.items))throw new Error("Invalid collection");return data;}
  if(response.status<500&&response.status!==429)throw new Error("Collection unavailable");
  response=null;
 }
 throw new Error("Collection unavailable");
}
