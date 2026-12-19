import { HttpError,requiredText,optionalText,positiveAmount } from "../server/http.mjs";
export const transitions=Object.freeze({submitted:["inspection","rejected"],inspection:["agreement","rejected"],agreement:["published","rejected"],published:["removed"],expired:["removed"],rejected:[],removed:[],reserved:[],sold:[]});
export function requireTransition(current,next){
 if(!transitions[current]?.includes(next))throw new HttpError(409,"This listing cannot move to "+next+" from its current status");
}
export function submission(input){
 return {title:requiredText(input.title,"title",120),designer:optionalText(input.designer,"designer",120),story:requiredText(input.story,"story",2000),size:requiredText(input.size,"size",60),condition:requiredText(input.condition,"condition",300),askingPrice:positiveAmount(input.askingPrice)};
}
export function availableAgreement(a,now){
 const starts=Date.parse(a?.starts_at),expires=Date.parse(a?.expires_at),at=Date.parse(now);
 return Boolean(a?.seller_accepted_at&&a?.admin_approved_at&&Number.isFinite(starts)&&Number.isFinite(expires)&&Number.isFinite(at)&&starts<=at&&expires>at);
}
