import pg from "pg";
import { publicListing } from "../src/domain/catalog.mjs";
let pool;
const SQL=`
SELECT l.id, p.title, p.designer, p.story, s.display_name AS seller, l.size, l.condition,
       l.asking_price, f.buyer_bps, f.seller_bps, i.object_key AS image_url
FROM listings l
JOIN pieces p ON p.id=l.piece_id
JOIN profiles s ON s.id=l.seller_id
CROSS JOIN fee_settings f
JOIN LATERAL (
 SELECT a.starts_at,a.expires_at,a.seller_accepted_at,a.admin_approved_at
 FROM agreements a WHERE a.listing_id=l.id AND a.seller_accepted_at IS NOT NULL AND a.admin_approved_at IS NOT NULL
 ORDER BY a.expires_at DESC LIMIT 1
) a ON true
LEFT JOIN LATERAL (
 SELECT object_key FROM listing_images WHERE listing_id=l.id AND consent_confirmed=true ORDER BY sort_order LIMIT 1
) i ON true
WHERE l.status='published' AND l.approved_at IS NOT NULL AND l.inspection_at IS NOT NULL
AND s.seller_verified_at IS NOT NULL AND a.starts_at<=now() AND a.expires_at>now()
ORDER BY l.approved_at DESC,l.id DESC LIMIT 100
`;
export default async function handler(req,res){
 res.setHeader("Cache-Control","no-store");
 if(req.method!=="GET"){res.setHeader("Allow","GET");return res.status(405).json({error:"Method not allowed"});}
 if(!process.env.DATABASE_URL)return res.status(503).json({error:"Catalogue not connected"});
 try{
   pool??=new pg.Pool({connectionString:process.env.DATABASE_URL,max:3,connectionTimeoutMillis:5000,statement_timeout:5000});
   const result=await pool.query(SQL);
   return res.status(200).json({offersEnabled:process.env.MARKETPLACE_OFFERS_ENABLED==="true",items:result.rows.map(row=>({...publicListing(row),askingPrice:Number(row.asking_price),buyerFeeBps:Number(row.buyer_bps)}))});
 }catch(error){
   console.error("Catalogue unavailable",error?.code||"database_error");
   return res.status(503).json({error:"Catalogue unavailable"});
 }
}
