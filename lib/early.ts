/**
 * What the first screen needs, asked for while the page's own code is still coming down: who is signed in, the models,
 * and the list of files that page shows. The store takes each answer once (remote.ts `call`); everything later is asked anew.
 */
const LISTS: Record<string, string[]> = {
  library: ["/assets?", "/assets/folders"],
  image: ["/assets?kind=image"],
  video: ["/assets?kind=video"],
  voice: ["/assets?kind=audio"],
}

/** The pictures at the top of the list start loading as soon as it is there. */
const TOP = 12

/** Runs in the page's head, before anything else. Only where the API is on the same host. */
export const EARLY = `(function(){try{
if(location.hostname.indexOf("art.")!==0)return;
var e=window.__early={},d=document,host=localStorage.getItem("art-files");
if(host&&/^[a-z0-9.-]+$/.test(host)){var l=d.createElement("link");l.rel="preconnect";l.href="https://"+host;d.head.appendChild(l)}
var get=function(p){return e[p]=fetch("/api/art"+p,{credentials:"include",cache:"no-store"}),e[p].catch(function(){}),e[p]};
get("/me");get("/models");
var page=(location.pathname.match(/^\\/studio\\/(\\w+)\\/?$/)||[])[1],lists=(${JSON.stringify(LISTS)})[page]||[];
lists.forEach(function(p){get(p).then(function(r){if(r.ok&&p.indexOf("/assets?")===0)return r.clone().json()}).then(function(b){
if(!b||!b.assets)return;
b.assets.slice(0,${TOP}).forEach(function(a){if(a.thumb)new Image().src=a.thumb});
if(b.assets[0])localStorage.setItem("art-files",new URL(b.assets[0].url).hostname)
}).catch(function(){})})
}catch(x){}})()`

/** An answer that was asked for early, once. */
export function early(path: string): Promise<Response> | undefined {
  if (typeof window === "undefined") return
  const asked = (window as { __early?: Record<string, Promise<Response>> }).__early
  const answer = asked?.[path]
  if (answer) delete asked[path]
  return answer
}
