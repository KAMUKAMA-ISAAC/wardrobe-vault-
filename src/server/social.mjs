import {HttpError,uuid} from "./http.mjs";
const lists=new Set(["discover","followers","following"]);
const projection=(alias="p")=>`${alias}.id,${alias}.display_name,${alias}.avatar_key,(${alias}.seller_verified_at IS NOT NULL) AS verified_seller,
 (SELECT count(*)::int FROM seller_follows sf JOIN profiles active ON active.id=sf.profile_id AND active.deactivated_at IS NULL WHERE sf.seller_id=${alias}.id) AS followers_count,
 (SELECT count(*)::int FROM seller_follows sf JOIN profiles active ON active.id=sf.seller_id AND active.deactivated_at IS NULL WHERE sf.profile_id=${alias}.id) AS following_count,
 EXISTS(SELECT 1 FROM seller_follows sf WHERE sf.profile_id=$1 AND sf.seller_id=${alias}.id) AS followed_by_me`;
export function socialQuery(query={},actorId){
 const target=query.person?uuid(query.person):actorId,list=query.list||"discover";
 if(!lists.has(list))throw new HttpError(400,"Invalid people list");
 if(query.q!=null&&typeof query.q!=="string")throw new HttpError(400,"Invalid search");
 const search=(query.q||"").trim().slice(0,100),offset=Number(query.offset||0);
 if(!Number.isSafeInteger(offset)||offset<0||offset>10000)throw new HttpError(400,"Invalid page");
 return {target,list,search,offset};
}
export async function readSocial(client,actorId,query){
 const {target,list,search,offset}=socialQuery(query,actorId);
 const person=await client.query(`SELECT ${projection()} FROM profiles p WHERE p.id=$2 AND p.deactivated_at IS NULL`,[actorId,target]);
 if(!person.rowCount)throw new HttpError(404,"Member not found");
 const scope=list==="followers"?"EXISTS(SELECT 1 FROM seller_follows f WHERE f.profile_id=p.id AND f.seller_id=$2)":list==="following"?"EXISTS(SELECT 1 FROM seller_follows f WHERE f.seller_id=p.id AND f.profile_id=$2)":"p.id<>$1 AND $2::uuid IS NOT NULL";
 const rows=await client.query(`SELECT ${projection()} FROM profiles p WHERE p.deactivated_at IS NULL AND ${scope} AND ($3='' OR strpos(lower(p.display_name),lower($3))>0) ORDER BY lower(p.display_name),p.id LIMIT 31 OFFSET $4`,[actorId,target,search,offset]);
 return {selfId:actorId,person:person.rows[0],people:rows.rows.slice(0,30),hasMore:rows.rows.length>30,nextOffset:offset+30};
}
export async function changeFollow(client,actorId,targetId,enabled){
 if(typeof enabled!=="boolean"||targetId===actorId)throw new HttpError(400,"You cannot follow your own account.");
 const actor=await client.query("SELECT id FROM profiles WHERE id=$1 AND deactivated_at IS NULL FOR UPDATE",[actorId]);
 if(!actor.rowCount)throw new HttpError(403,"Account unavailable.");
 if(!enabled){await client.query("DELETE FROM seller_follows WHERE profile_id=$1 AND seller_id=$2",[actorId,targetId]);return {ok:true,following:false};}
 const target=await client.query("SELECT id FROM profiles WHERE id=$1 AND deactivated_at IS NULL",[targetId]);
 if(!target.rowCount)throw new HttpError(404,"Member not found.");
 if((await client.query("SELECT 1 FROM seller_follows WHERE profile_id=$1 AND seller_id=$2",[actorId,targetId])).rowCount)return {ok:true,following:true};
 const count=await client.query("SELECT count(*)::int AS n FROM seller_follows f JOIN profiles p ON p.id=f.seller_id AND p.deactivated_at IS NULL WHERE f.profile_id=$1",[actorId]);
 if(count.rows[0].n>=500)throw new HttpError(409,"Following limit reached.");
 const insert=await client.query("INSERT INTO seller_follows(profile_id,seller_id) VALUES($1,$2) ON CONFLICT DO NOTHING RETURNING seller_id",[actorId,targetId]);
 if(insert.rowCount)await client.query("INSERT INTO notifications(profile_id,kind,payload) SELECT $1,'member.followed',jsonb_build_object('followerId',$2::text) WHERE NOT EXISTS(SELECT 1 FROM notifications WHERE profile_id=$1 AND kind='member.followed' AND payload->>'followerId'=$2::text AND created_at>now()-interval '24 hours')",[targetId,actorId]);
 return {ok:true,following:true};
}
