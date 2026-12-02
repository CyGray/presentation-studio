import test from 'node:test';import assert from 'node:assert/strict';
import {validateClaims,verifyGoogleToken,type GoogleConfig} from '../server/google-auth.ts';
const cfg:GoogleConfig={firebase:{projectId:'test-project',apiKey:'public-test-api-key-12345',authDomain:'test-project.firebaseapp.com'},ownerEmails:['owner@example.test']};
const t=1800000000,claims={iss:'https://securetoken.google.com/test-project',aud:'test-project',sub:'uid',iat:t-2,exp:t+3600-2,auth_time:t-5,email:'owner@example.test',email_verified:true,firebase:{sign_in_provider:'google.com'}};
test('Firebase owner authorization rejects invalid issuer, audience, unverified or nonallowed email, stale login and non-Google provider',()=>{
 assert.equal(validateClaims(claims,cfg,t),true);
 for(const c of [{...claims,iss:'https://evil.example'},{...claims,aud:'other-project'},{...claims,email:'stranger@example.test'},{...claims,email_verified:false},{...claims,auth_time:t-601},{...claims,exp:t-1},{...claims,firebase:{sign_in_provider:'password'}},{...claims,iat:t+90},{...claims,sub:''}])assert.equal(validateClaims(c,cfg,t),false)
});
test('Malformed and unsigned Google tokens are denied',async()=>{assert.equal(await verifyGoogleToken('not-a-token',cfg),false);const p=Buffer.from(JSON.stringify(claims)).toString('base64url'),h=Buffer.from(JSON.stringify({alg:'none',kid:'fake'})).toString('base64url');assert.equal(await verifyGoogleToken(h+'.'+p+'.abcd',cfg),false)});
