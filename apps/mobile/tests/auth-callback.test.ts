import assert from 'node:assert/strict';
import test from 'node:test';
import { redirectSystemPath } from '../app/+native-intent.ts';
test('Clerk return links keep the sign-in screen mounted while the session is finalized',()=>{
 assert.equal(redirectSystemPath({path:'clerk://com.arcenray.mobile.hosted-callback?rotating_token_nonce=fixture',initial:false}),'/sign-in');
 assert.equal(redirectSystemPath({path:'clerk://com.arcenray.mobile.dev.hosted-callback?rotating_token_nonce=fixture',initial:true}),'/sign-in');
});
test('ordinary film links and untrusted callback hosts are not rewritten',()=>{
 assert.equal(redirectSystemPath({path:'arcenray://film/film-id',initial:false}),'arcenray://film/film-id');
 assert.equal(redirectSystemPath({path:'https://other.example/hosted-callback',initial:false}),'https://other.example/hosted-callback');
 assert.equal(redirectSystemPath({path:'https://other.example/films/abc',initial:false}),'https://other.example/films/abc');
});
test('arcenray.com film App Links route to the native film screen',()=>{
 assert.equal(redirectSystemPath({path:'https://arcenray.com/films/332ec08d-01e7-4ac9-a537-2a8a4cf1eb1d',initial:true}),'/film/332ec08d-01e7-4ac9-a537-2a8a4cf1eb1d');
 assert.equal(redirectSystemPath({path:'https://www.arcenray.com/films/332ec08d-01e7-4ac9-a537-2a8a4cf1eb1d/?play=1',initial:false}),'/film/332ec08d-01e7-4ac9-a537-2a8a4cf1eb1d?play=1');
});
