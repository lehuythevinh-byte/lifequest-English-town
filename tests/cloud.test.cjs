'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');
const {sameProject,prepareCloud,overview}=require('../v114/server/cloud.cjs');
const root=require('node:path').resolve(__dirname,'..');
const env={DATABASE_URL:'postgresql://postgres.abc:dummy@aws-0-test.pooler.supabase.com:5432/postgres'};
const config={cloudAccountsEnabled:true,supabaseUrl:'https://abc.supabase.co'};
test('project match requires matching ref and trusted host',()=>{
  assert.equal(sameProject(env.DATABASE_URL,config.supabaseUrl),true);
  assert.equal(sameProject(env.DATABASE_URL,'https://other.supabase.co'),false);
  assert.equal(sameProject('postgresql://postgres.abc:dummy@evil.test/postgres',config.supabaseUrl),false);
  assert.equal(sameProject('postgresql://postgres:dummy@db.abc.supabase.co/postgres',config.supabaseUrl),true);
});
test('migration is skipped for SQLite and different projects',async()=>{
  assert.equal((await prepareCloud({mode:'sqlite'},env,config,root)).ready,false);
  assert.equal((await prepareCloud({mode:'postgresql'},env,{...config,supabaseUrl:'https://other.supabase.co'},root)).reason,'project_not_verified');
});
test('migration runs inside transaction and checks RLS',async()=>{
  const calls=[];const c={};
  const db={mode:'postgresql',transaction:async fn=>fn(c),one:async (sql,p,client)=>{assert.equal(client,c);return {ok:true}},mutate:async(sql,p,client)=>{assert.equal(client,c);calls.push(sql)}};
  assert.equal((await prepareCloud(db,env,config,root)).ready,true);
  assert.match(calls[1],/as restrictive for all to authenticated/i);
  assert.doesNotMatch(calls[1],/\b(?:drop table|truncate table|delete from)\b/i);
});
test('no overview query when schema not ready',async()=>{
  assert.equal((await overview(null,{ready:false,reason:'not_configured'})).counts,null);
});
