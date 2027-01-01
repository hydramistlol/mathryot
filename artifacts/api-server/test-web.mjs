import assert from "node:assert/strict";
const base = new URL(process.env.TEST_ORIGIN);
assert.ok(["localhost","127.0.0.1"].includes(base.hostname));
const get = (path) => fetch(new URL(path,base));
for(const [path,status] of [["/absent-page",404],["/503",503],["/feedback",200],["/math/tasks",200],["/preview.png",200],["/favicon.svg",200]]) {
  const res=await get(path);
  assert.equal(res.status,status,path);
  if(status===503) assert.equal(res.headers.get("retry-after"),"300");
  if(path==="/math/tasks") {
    const html=await res.text();
    assert.ok(html.includes('property="og:image"'));
    assert.ok(html.includes('rel="canonical"'));
    assert.equal(html.match(/<title>/g).length,1);
  }
}
assert.equal((await (await get("/sitemap.xml")).text()).match(/<loc>/g).length,4);
assert.match(await (await get("/robots.txt")).text(),/Disallow: \//);
if(process.env.PORTABLE_TEST==="1"){
  const send=(message,email="")=>fetch(new URL("/api/feedback",base),{
    method:"POST",headers:{"X-Math-App":"1","Content-Type":"application/json"},body:JSON.stringify({message,email})});
  assert.equal((await send("short")).status,400);
  assert.equal((await send("test feedback","invalid")).status,400);
  assert.equal((await send("x".repeat(2001))).status,400);
  for(let i=0;i<3;i++)assert.equal((await (await send("Проверка <пример>")).json()).delivery,"portable");
  assert.equal((await send("test feedback")).status,429);
  const inbox=await fetch(new URL("/inbox",base),{headers:{Cookie:process.env.TEST_INBOX_COOKIE}});
  assert.match(await inbox.text(),/Проверка &lt;пример&gt;/);
}
console.log("Web routes and metadata OK");
