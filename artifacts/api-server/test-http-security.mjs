import assert from "node:assert/strict";
const base=new URL(process.env.TEST_ORIGIN);
assert.ok(["localhost","127.0.0.1"].includes(base.hostname));
const endpoint=new URL("/api/account/me",base);
const headers={"X-Math-App":"1","Content-Type":"application/json"};
for (const [route, opts] of [["mistakes",{}],["review",{method:"POST",body:"{}"}]]) {
  const r=await fetch(new URL("/api/account/"+route,base),{headers,...opts});
  assert.equal(r.status,401);
  assert.equal(r.headers.get("cache-control"),"no-store");
}
const guest=await fetch(endpoint,{headers});
assert.equal(guest.status,200);
assert.equal(await guest.json(),null);
assert.equal(guest.headers.get("cache-control"),"no-store");
assert.match(guest.headers.get("content-security-policy"),/frame-ancestors 'none'/);
assert.equal(guest.headers.get("referrer-policy"),"no-referrer");
assert.equal(guest.headers.get("x-content-type-options"),"nosniff");
assert.equal((await fetch(endpoint)).status,403);
const foreign=await fetch(endpoint,{headers:{...headers,Origin:"https://example.invalid"}});
assert.equal(foreign.status,403);
assert.equal(foreign.headers.get("access-control-allow-origin"),null);
for(const [body,status] of [["{",400],[JSON.stringify({data:"x".repeat(100000)}),413]]){
 const res=await fetch(new URL("/api/account/state",base),{method:"POST",headers,body});
 assert.equal(res.status,status);
 assert.deepEqual(Object.keys(await res.json()),["error"]);
}
console.log("Headers, origin, guest, JSON and size limits OK");
