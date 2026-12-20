import pg from "pg";
import { HttpError } from "./http.mjs";
let pool;
export function db(){
 if(!process.env.DATABASE_URL)throw new HttpError(503,"Database not connected");
 pool??=new pg.Pool({connectionString:process.env.DATABASE_URL,max:3,connectionTimeoutMillis:10000,statement_timeout:8000});
 return pool;
}
export async function transaction(fn){
 const client=await db().connect();
 try{await client.query("BEGIN");const result=await fn(client);await client.query("COMMIT");return result;}
 catch(error){try{await client.query("ROLLBACK")}catch{}throw error;}
 finally{client.release();}
}
