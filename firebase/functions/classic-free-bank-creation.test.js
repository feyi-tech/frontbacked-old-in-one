"use strict";
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { createFreeBankRecord } = require('./classic-record-operations');
const { cutoverRouteGuard } = require('./classic-platform-bridge');
const original = { CLASSIC_PLATFORM_CUTOVER:process.env.CLASSIC_PLATFORM_CUTOVER, CLASSIC_MIGRATION_COHORT:process.env.CLASSIC_MIGRATION_COHORT };
process.env.CLASSIC_PLATFORM_CUTOVER='true';process.env.CLASSIC_MIGRATION_COHORT='fixture-cohort';
test.after(()=>{for(const [key,value] of Object.entries(original))if(value===undefined)delete process.env[key];else process.env[key]=value;});
const identity={sub:'fixture-user',platform_user_id:'76d77598-24ea-4b31-9c2b-b473d2676c74',classic_eligible:true,cohort:'fixture-cohort',operation_id:'stable-create'};
const body={collection:'banks',docId:'fixture-bank',doc:{fullname:'Fixture Bank',authorId:'forged',is_freemium:true,autoRenewSubscription:true,client_chat_id:'forged-chat',subscription_expiry_date:'forged-time'}};
class DB {
 constructor(){this.rows=new Map([['classic_migration_users/fixture-user',{enabled:true,firebase_uid:identity.sub,platform_user_id:identity.platform_user_id,cohort_id:identity.cohort,project_id:'paybulous',session_version:0}],['collection_rule/banks',{allow_freemium:true,chat_supported:true}]]);this.writes=[];this.chain=Promise.resolve();}
 doc(path){return{path,id:path.split('/').at(-1)}}
 collection(path){return{doc:(id=crypto.randomUUID())=>this.doc(path+'/'+id)}}
 snapshot(ref){const row=this.rows.get(ref.path);return{exists:row!==undefined,data:()=>row};}
 async runTransaction(callback){let release;const prior=this.chain;this.chain=new Promise(resolve=>{release=resolve});await prior;try{const writes=[];const result=await callback({get:async(ref)=>this.snapshot(ref),create:(ref,row)=>writes.push([ref,row])});for(const[ref]of writes)assert.equal(this.rows.has(ref.path),false);for(const[ref,row]of writes){this.rows.set(ref.path,row);this.writes.push(ref.path);}if(this.throwAfterCommit){this.throwAfterCommit=false;throw Error('lost response after commit');}return result;}finally{release();}}
}
function fixture(){const db=new DB();let compiled=0;return{db,get compiled(){return compiled},options:{db,identity,...body,rawBody:Buffer.from(JSON.stringify(body)),timestamp:'server-time',compileRule:(rule,doc,isEdit,uid)=>{compiled++;assert.equal(isEdit,false);assert.equal(uid,identity.sub);assert.equal(doc.authorId,'uid');assert.equal(doc.autoRenewSubscription,false);return{...rule,x:{...doc,authorId:'ignored-wrong-owner'}};}}};}
const fails=code=>error=>error.code===code;
test('free original bank creation commits record, empty chat group and separate receipt without wallet writes',async()=>{
 const f=fixture();const result=await createFreeBankRecord(f.options);assert.equal(result.replayed,false);assert.equal(f.compiled,1);
 const bank=f.db.rows.get('banks/fixture-bank');assert.equal(bank.authorId,identity.sub);assert.equal(bank.is_freemium,true);assert.equal(bank.autoRenewSubscription,false);assert.equal(bank.createdAt,'server-time');assert.equal(bank.updatedAt,'server-time');assert.equal(bank.subscription_expiry_date,undefined);assert.notEqual(bank.client_chat_id,'forged-chat');
 const group=f.db.rows.get('access_groups/fixture-bank');assert.equal(group.balance,0);assert.equal(group.authorId,identity.sub);assert.equal(group.doc_path,'banks/fixture-bank');assert.ok(group.members.includes(bank.client_chat_id));assert.equal(f.db.writes.length,3);
 assert.equal(f.db.writes.some(path=>/^(wallets|classic_platform_operations)\//.test(path)),false);
});
test('retries and concurrent duplicate submissions return one original bank and chat group',async()=>{
 const f=fixture();const results=await Promise.all([createFreeBankRecord(f.options),createFreeBankRecord(f.options)]);assert.deepEqual(results.map(x=>x.replayed),[false,true]);assert.equal(f.db.writes.length,3);assert.equal(f.compiled,1);
 const originalChat=f.db.rows.get('banks/fixture-bank').client_chat_id;assert.equal((await createFreeBankRecord(f.options)).replayed,true);assert.equal(f.db.rows.get('banks/fixture-bank').client_chat_id,originalChat);
});
test('an ambiguous commit can be replayed without duplicate records',async()=>{
 const f=fixture();f.db.throwAfterCommit=true;await assert.rejects(createFreeBankRecord(f.options),/lost response/);assert.equal((await createFreeBankRecord(f.options)).replayed,true);assert.equal(f.db.writes.length,3);
});
test('same operation with a different body or record conflicts without overwriting',async()=>{
 const f=fixture();await createFreeBankRecord(f.options);await assert.rejects(createFreeBankRecord({...f.options,doc:{...body.doc,fullname:'Changed semantic value'},rawBody:Buffer.from('{}')}),fails('classic_operation_conflict'));await assert.rejects(createFreeBankRecord({...f.options,docId:'different-bank'}),fails('classic_operation_conflict'));assert.equal(f.db.writes.length,3);
});
test('new users, wrong cohort, disabled/rebound membership and unsigned identities cannot create',async()=>{
 for(const mutation of [undefined,{enabled:false},{platform_user_id:'other'},{cohort_id:'new-cohort'},{project_id:'other'},{firebase_uid:'other'},{session_version:-1}]){const f=fixture();if(mutation===undefined)f.db.rows.delete('classic_migration_users/fixture-user');else Object.assign(f.db.rows.get('classic_migration_users/fixture-user'),mutation);await assert.rejects(createFreeBankRecord(f.options),fails('classic_record_forbidden'));assert.equal(f.db.writes.length,0);}
 for(const change of [{classic_eligible:false},{cohort:'new-cohort'},{operation_id:undefined}]){const f=fixture();await assert.rejects(createFreeBankRecord({...f.options,identity:{...identity,...change}}));assert.equal(f.db.writes.length,0);}
});
test('paid, dynamic and nonbank creation remain closed and existing banks cannot be overwritten',async()=>{
 for(const change of [{collection:'wallets'},{dynamicToolId:'other'},{doc:{is_freemium:false}},{docId:'nested/path'}]){const f=fixture();await assert.rejects(createFreeBankRecord({...f.options,...change}),fails('classic_creation_disabled'));assert.equal(f.db.writes.length,0);}
 for(const path of ['banks/fixture-bank','access_groups/fixture-bank']){const f=fixture();f.db.rows.set(path,{authorId:'another-user'});await assert.rejects(createFreeBankRecord(f.options),fails('classic_record_exists'));assert.equal(f.db.writes.length,0);}
 const f=fixture();f.db.rows.get('collection_rule/banks').allow_freemium=false;await assert.rejects(createFreeBankRecord(f.options),fails('classic_creation_disabled'));assert.equal(f.db.writes.length,0);
});
test('non-chat bank creation strips supplied client chat ID and does not create an access group',async()=>{const f=fixture();f.db.rows.get('collection_rule/banks').chat_supported=false;await createFreeBankRecord(f.options);assert.equal(f.db.rows.get('banks/fixture-bank').client_chat_id,undefined);assert.equal(f.db.rows.has('access_groups/fixture-bank'),false);assert.equal(f.db.writes.length,2);});
test('cutover guard admits only free bank shape to signed authentication and retains financial freeze',()=>{
 const env={CLASSIC_PLATFORM_CUTOVER:'true',CLASSIC_WALLET_MIGRATION_PAUSED:'false'};let next=0;cutoverRouteGuard({path:'/create_doc',body},{},()=>next++,env);assert.equal(next,1);
 for(const change of [{collection:'wallets'},{doc:{is_freemium:false}},{dynamicToolId:'other'}]){let status;cutoverRouteGuard({path:'/create_doc',body:{...body,...change}},{status(code){status=code;return this},json(){}},()=>next++,env);assert.equal(status,403);}assert.equal(next,1);
 let status;cutoverRouteGuard({path:'/create_doc',body},{status(code){status=code;return this},json(){}},()=>next++,{...env,CLASSIC_WALLET_MIGRATION_PAUSED:'true'});assert.equal(status,503);assert.equal(next,1);
});

test('canonical creation receipt accepts reordered and server-managed timestamp differences',async()=>{const f=fixture();await createFreeBankRecord(f.options);const reordered={updatedAt:'different-server-input',...Object.fromEntries(Object.entries(body.doc).reverse()),createdAt:'another-server-input'};const result=await createFreeBankRecord({...f.options,doc:reordered,rawBody:Buffer.from(JSON.stringify({...body,doc:reordered}))});assert.equal(result.replayed,true);assert.equal(f.db.writes.length,3);assert.equal(f.db.rows.get('banks/fixture-bank').createdAt,'server-time');});

test('two frozen cohort users can use the same client key without claiming each others operation',async()=>{const f=fixture();await createFreeBankRecord(f.options);const other={...identity,sub:'second-fixture-user',platform_user_id:'86d77598-24ea-4b31-9c2b-b473d2676c74'};f.db.rows.set('classic_migration_users/'+other.sub,{enabled:true,firebase_uid:other.sub,platform_user_id:other.platform_user_id,cohort_id:other.cohort,project_id:'paybulous',session_version:0});const result=await createFreeBankRecord({...f.options,identity:other,docId:'second-bank',compileRule:(rule,doc)=>({...rule,x:{...doc}})});assert.equal(result.replayed,false);assert.equal(f.db.rows.get('banks/second-bank').authorId,other.sub);assert.notEqual(result.operationId,(await createFreeBankRecord(f.options)).operationId);assert.equal(f.db.writes.length,6);});
