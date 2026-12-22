import {HttpError} from "./http.mjs";
export const auditPageSize=40;
const categories=["","listings","members","orders","marketplace","other"];
export function auditFilters(query={}){
 const q=query.q??"",category=query.category??"",period=query.period??"0",offset=query.offset??"0";
 if(typeof q!=="string"||q.length>150||!categories.includes(category)||!["0","7","30","90"].includes(period)||typeof offset!=="string"||!/^\d{1,7}$/.test(offset)||Number(offset)>1000000)throw new HttpError(400,"Invalid audit filters");
 return {q:q.trim(),category,period:Number(period),offset:Number(offset)};
}
export async function readAudit(client,query={}){
 const {q,category,period,offset}=auditFilters(query);
 const result=await client.query(`WITH events AS (
  SELECT a.id,a.action,a.entity_id,a.created_at,p.display_name,p.seller_verified_at,
  CASE WHEN split_part(a.action,'.',1) IN ('listing','inspection','agreement') THEN 'listings'
  WHEN split_part(a.action,'.',1) IN ('seller','member','profile','private_vault') THEN 'members'
  WHEN split_part(a.action,'.',1) IN ('order','offer','payment') THEN 'orders'
  WHEN split_part(a.action,'.',1) IN ('cover','fees','drop','promotion','concierge') THEN 'marketplace'
  ELSE 'other' END AS category
  FROM audit_events a LEFT JOIN profiles p ON p.id=a.actor_id
  WHERE ($3::int=0 OR a.created_at>=now()-($3::int*interval '1 day'))
 ) SELECT * FROM events WHERE ($2='' OR category=$2)
 AND ($1='' OR strpos(lower(concat_ws(' ',replace(replace(action,'.',' '),'_',' '),coalesce(display_name,'System'),entity_id::text)),lower($1))>0)
 ORDER BY created_at DESC,id DESC LIMIT 41 OFFSET $4::int`,[q,category,period,offset]);
 return {rows:result.rows.slice(0,auditPageSize),offset,nextOffset:result.rows.length>auditPageSize?offset+auditPageSize:null};
}
