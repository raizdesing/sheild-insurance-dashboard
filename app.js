"use strict";
const $=id=>document.getElementById(id);
const definitions={
 policyCreate:{label:"Policy registration",prefix:"policy-holder",method:"POST",path:"",nameKey:"customer_name",emailKey:"email"},
 policyList:{label:"List policies",prefix:"policy-holder",method:"GET",path:""},
 policyLookup:{label:"Find policy by ID",prefix:"policy-holder",method:"GET",path:"",idKey:"policy_id"},
 policyValidate:{label:"Validate policy (public route)",prefix:"policy-holder",method:"POST",path:"",idKey:"policy_id",responseId:"policy_id",statusKey:"status",validValue:"valid"},
 imageUpload:{label:"Upload image (multipart)",prefix:"image-uploader",method:"POST",path:"",idKey:"claim_id",fileKey:"file"},
 aiImage:{label:"AI result by image ID",prefix:"ai-analyzer",method:"GET",path:"",idKey:"image_id"},
 aiClaim:{label:"AI results by claim ID (optional)",prefix:"ai-analyzer",method:"GET",path:"",idKey:"claim_id"},
 emailLogs:{label:"List email logs",prefix:"notification-manager",method:"GET",path:""}
};
const labels={method:"HTTP method",path:"Gateway path (e.g. /api/service/…; use {id} for path IDs)",nameKey:"Customer name request key",emailKey:"Email request key",idKey:"ID request key (query, JSON or form)",responseId:"Response ID key (top-level)",statusKey:"Response status key (top-level)",validValue:"Exact valid status value",fileKey:"Multipart file field"};
let settings={gateway:"",apis:structuredClone(definitions)};
try{const saved=JSON.parse(localStorage.getItem("shield.cloud.settings.v1")||"null");if(saved){settings.gateway=saved.gateway||"";for(const k in definitions)Object.assign(settings.apis[k],saved.apis?.[k]||{});}}catch{}
const tabs=[
 ["Policy Holder","8081","Register and search customer policies","M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11z"],
 ["Claim Manager","8082","Register, track and inspect claims","M6 3h10l4 4v14H6z M14 3v5h6 M9 12h8 M9 16h8"],
 ["Image Uploader","8083","Associate an image with an eligible claim","M3 5h18v14H3z M3 16l5-5 4 4 4-6 5 7 M8 8h.01"],
 ["AI Analyzer","8084","Retrieve assessment results","M12 2v4 M12 18v4 M2 12h4 M18 12h4 M8 8h8v8H8z M4 4l3 3 M17 17l3 3 M20 4l-3 3 M7 17l-3 3"],
 ["Notification","8085","Review email delivery logs","M3 5h18v14H3z M3 5l9 8 9-8"]
];
let current=0, generation=0, busy=false;
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const claimPath="/api/claim-manager";
const val=id=>$(id)?.value.trim()||"";
const nice=s=>String(s).replace(/_/g," ").replace(/([a-z])([A-Z])/g,"$1 $2").replace(/^./,x=>x.toUpperCase());
const status=v=>String(v??"").trim().toLowerCase().replace(/[\s-]+/g,"_");
const showToast=message=>{ $("toast").textContent=message; $("toast").classList.add("show"); clearTimeout(showToast.timer);showToast.timer=setTimeout(()=>$("toast").classList.remove("show"),4500);};
function connection(){ $("connection").innerHTML='<i></i>Account 0 gateway'; }
function field(label,id,type="text",placeholder="",max=""){return '<label>'+label+'<input id="'+id+'" type="'+type+'" placeholder="'+placeholder+'" '+(max?'maxlength="'+max+'"':'')+' required></label>'}
const block=(title,desc,content,full=false)=>'<article class="panel '+(full?'full':'')+'"><div class="section-heading"><div><h3>'+title+'</h3><p>'+desc+'</p></div></div>'+content+'</article>';
const empty=(id,message="No data loaded.")=>'<div class="results" id="'+id+'"><div class="empty">'+message+'</div></div>';
const button=(id,label,secondary=false)=>'<button type="button" class="'+(secondary?'secondary':'primary')+'" id="'+id+'">'+label+'</button>';
const configured=k=>Boolean(settings.apis[k].path);
const info=k=>configured(k)?"":'<div class="notice">Configure '+esc(definitions[k].label.toLowerCase())+' in Settings before using this action.</div>';
function render(){
 generation++;
 $("tabs").innerHTML=tabs.map((t,i)=>'<button role="tab" aria-selected="'+(current===i)+'" class="'+(current===i?'active':'')+'" data-tab="'+i+'"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+t[3]+'"/></svg><span>'+t[0]+'<small>Service · '+t[1]+'</small></span></button>').join("");
 $("tabs").querySelectorAll("button").forEach(b=>b.onclick=()=>{if(busy){showToast("Wait for the current request.");return;}current=+b.dataset.tab;render()});
 const t=tabs[current];let content="";
 if(current===0){
 content=block("Register policy holder","Customer details and server-assigned policy ID.",info("policyCreate")+'<form id="policyForm">'+field("Customer name","customerName","text","e.g. Customer name")+field("Email address","customerEmail","email","name@example.com")+'<label>Additional customer fields (JSON)<textarea id="extraFields" placeholder=\'{ "phone": "...", "address": "..." }\'>{}</textarea></label><p class="hint">Use the exact backend DTO keys. Do not supply a policy ID unless the API requires it.</p><div class="actions"><button class="primary" '+(!configured("policyCreate")?"disabled":"")+'>Register policy</button></div></form>'+empty("policyCreated"))
 +block("Find registered policy","Retrieve a specific customer or policy record.",info("policyLookup")+field("Policy ID","policySearch","text","Enter policy ID")+'<div class="actions">'+button("findPolicy","Find policy")+'</div>'+empty("foundPolicy"))
 +block("Registered policies","Load the records from your Policy Holder service.",info("policyList")+'<div class="actions">'+button("listPolicies","Load policies",true)+'</div>'+empty("policyList"),true);
 }
 if(current===1){
 content=block("Register a claim","Verify the policy before entering claim details.",'<div class="step">STEP 1 · VERIFY POLICY</div>'+info("policyValidate")+field("Policy ID","policyId","text","Enter registered policy ID","100")+'<div class="actions">'+button("verifyPolicy","Verify policy")+'</div><div id="policyCheck"></div><form id="claimForm" hidden><div class="step" style="margin-top:22px">STEP 2 · CLAIM DETAILS</div><label>Claim description<textarea id="claimDescription" maxlength="4000" required placeholder="Describe the incident and damage"></textarea></label><div class="actions"><button class="primary">Register claim</button></div></form>'+empty("claimCreated","A claim ID will be generated by Claim Manager."))
 +block("Claim details","Find the current status, history and registered image.",field("Claim ID","claimSearch","text","Enter claim UUID","36")+'<div class="actions">'+button("claimStatus","View claim")+button("claimHistory","Status history",true)+button("claimImages","Image IDs",true)+'</div>'+empty("claimFound"))
 +block("All registered claims","Query the complete claim register.",'<div class="actions">'+button("listClaims","Load claims",true)+'</div>'+empty("allClaims"),true);
 }
 if(current===2){
 content=block("Verify claim","Only pending claims with no registered image are eligible.",'<div class="step">STEP 1 · CLAIM CHECK</div>'+field("Claim ID","uploadClaim","text","Enter registered claim ID","36")+'<div class="actions">'+button("verifyClaim","Verify claim")+'</div>'+empty("uploadCheck","Verify a claim to enable uploading."))
 +block("Upload claim image","The upload is sent as multipart/form-data.",info("imageUpload")+'<form id="uploadForm"><div class="step">STEP 2 · IMAGE</div><label>Image file<input type="file" id="imageFile" accept="image/*" required disabled></label><p class="hint">One registered image per claim. The service must revalidate the claim before storing or registering the image.</p><div class="actions"><button class="primary" id="uploadButton" disabled>Upload image</button></div></form>'+empty("uploaded"));
 }
 if(current===3){
 content=block("Search by image ID","View an AI assessment for a specific image.",info("aiImage")+field("Image ID","aiImageId","text","Enter image ID")+'<div class="actions">'+button("getAIImage","View assessment")+'</div>'+empty("aiImageResult"))
 +block("Search by claim ID","Resolve the claim's registered image if a claim-level API is unavailable.",field("Claim ID","aiClaimId","text","Enter claim ID","36")+'<div class="actions">'+button("getAIClaim","Find assessments")+'</div>'+empty("aiClaimResult"));
 }
 if(current===4){
 content=block("Email notification logs","Inspect actual notification records returned by the service.",info("emailLogs")+'<div class="actions">'+button("loadLogs","Load email logs")+'</div>'+empty("emailResults","No email logs loaded."),true);
 }
 $("workspace").innerHTML='<div class="workspace-heading"><div><h2>'+t[0]+'</h2><p>'+t[2]+'</p></div><span class="pill '+(current===1?"good":"warn")+'">'+(current===1?"Verified API routes":"Contract configuration required")+'</span></div><div class="grid">'+content+'</div>';
 bind();
}
function pathFor(k,id){
 const a=settings.apis[k];if(!a.path)throw Error("Configure "+a.label+" in Settings.");
 let p=a.path;if(!p.startsWith("/api/"+a.prefix+"/"))throw Error("Endpoint must start with /api/"+a.prefix+"/");
 let replaced=p.includes("{id}");
 if(replaced)p=p.replaceAll("{id}",encodeURIComponent(id||""));
 let payload;
 if(id&&!replaced){if(a.method==="GET"){p+=(p.includes("?")?"&":"?")+encodeURIComponent(a.idKey)+"="+encodeURIComponent(id)}else{payload={[a.idKey]:id}}}
 return {p,payload,a};
}
async function api(path,method="GET",data){

 const trace=$("httpStatus");$("requestMeta").textContent=method+" "+path;trace.textContent="Sending…";trace.className="pill";$("response").textContent="Waiting for gateway…";
 const headers={"X-Shield-Dashboard":"1"};
 let body;if(data instanceof FormData){body=data}else if(data!==undefined){headers["Content-Type"]="application/json";body=JSON.stringify(data)}
 let r;try{r=await fetch("/proxy"+path,{method,headers,body})}catch(e){trace.textContent="Network error";trace.className="pill bad";$("response").textContent="Cloud proxy unreachable.";throw Error("Cloud proxy unreachable.")}
 let txt=await r.text(),parsed;try{parsed=JSON.parse(txt)}catch{parsed=txt}
 trace.textContent="HTTP "+r.status;trace.className="pill "+(r.ok?"good":"bad");$("response").textContent=typeof parsed==="string"?parsed:JSON.stringify(parsed,null,2);
 if(!r.ok)throw Error(parsed?.message||"HTTP "+r.status);
 return parsed;
}
async function call(k,id,body){let {p,payload,a}=pathFor(k,id);return api(p,a.method,body??payload)}
function result(id,data){
 const el=$(id);if(!el)return;
 if(Array.isArray(data)){
 if(!data.length){el.innerHTML='<div class="empty">No records returned.</div>';return;}
 const objects=data.map(x=>typeof x==="object"&&x!==null?x:{value:x});const cols=[...new Set(objects.flatMap(Object.keys))];
 el.innerHTML='<div class="table-wrap"><table><thead><tr>'+cols.map(c=>'<th>'+esc(nice(c))+'</th>').join("")+'</tr></thead><tbody>'+objects.map(o=>'<tr>'+cols.map(c=>'<td>'+esc(typeof o[c]==="object"?JSON.stringify(o[c]):o[c])+'</td>').join("")+'</tr>').join("")+'</tbody></table></div>';
 }else if(data&&typeof data==="object"){
 el.innerHTML='<div class="detail">'+Object.entries(data).map(([k,v])=>'<div><small>'+esc(nice(k))+'</small><strong>'+esc(typeof v==="object"?JSON.stringify(v):v)+'</strong></div>').join("")+'</div>';
 }else{el.textContent=String(data??"No response value.");}
}
function action(id,fn){const el=$(id);if(!el)return;const handler=async e=>{e.preventDefault();if(busy)return;busy=true;const buttons=[...$("workspace").querySelectorAll("button")];const was=buttons.map(x=>x.disabled);buttons.forEach(b=>b.disabled=true);try{await fn()}catch(e){showToast(e.message)}finally{busy=false;buttons.forEach((b,i)=>b.disabled=was[i]);if($("uploadButton"))$("uploadButton").disabled=!uploadReady||!configured("imageUpload");}};if(el.tagName==="FORM")el.onsubmit=handler;else el.onclick=handler}
const required=id=>{const v=val(id);if(!v)throw Error("Enter "+nice(id)+".");return v};
let policyVerified="",uploadReady="";
function bind(){
 policyVerified="";uploadReady="";
 if(current===0){
 $("findPolicy").disabled=!configured("policyLookup");$("listPolicies").disabled=!configured("policyList");
 action("policyForm",async()=>{const a=settings.apis.policyCreate;let extras=JSON.parse(val("extraFields")||"{}");if(!extras||Array.isArray(extras)||typeof extras!=="object")throw Error("Additional fields must be a JSON object.");result("policyCreated",await call("policyCreate",null,{...extras,[a.nameKey]:required("customerName"),[a.emailKey]:required("customerEmail")}));});
 action("findPolicy",async()=>result("foundPolicy",await call("policyLookup",required("policySearch"))));
 action("listPolicies",async()=>result("policyList",await call("policyList")));
 }
 if(current===1){
 $("verifyPolicy").disabled=!configured("policyValidate");
 $("policyId").oninput=()=>{policyVerified="";$("claimForm").hidden=true;$("policyCheck").innerHTML="";};
 action("verifyPolicy",async()=>{policyVerified="";$("claimForm").hidden=true;$("policyCheck").innerHTML="";const id=required("policyId"),a=settings.apis.policyValidate;const x=await call("policyValidate",id);if(val("policyId")!==id)throw Error("Policy ID changed. Verify again.");if(!x||String(x[a.responseId])!==id||status(x[a.statusKey])!==status(a.validValue))throw Error("Policy validation not confirmed. Check response fields and status.");policyVerified=id;$("policyCheck").innerHTML='<div class="notice good">Policy verified. You can now register a claim.</div>';$("claimForm").hidden=false;});
 action("claimForm",async()=>{if(!policyVerified||policyVerified!==val("policyId"))throw Error("Verify the policy again.");const x=await api(claimPath+"/set_claim","POST",{policy_id:policyVerified,claim_description:required("claimDescription")});result("claimCreated",x);if(x?.claim_id){$("claimSearch").value=x.claim_id;showToast("Claim registered.");}});
 action("claimStatus",async()=>result("claimFound",await api(claimPath+"/get_claim_status","POST",{claim_id:required("claimSearch")})));
 action("claimHistory",async()=>result("claimFound",await api(claimPath+"/get_claim_status_history","POST",{claim_id:required("claimSearch")})));
 action("claimImages",async()=>result("claimFound",await api(claimPath+"/"+encodeURIComponent(required("claimSearch"))+"/images")));
 action("listClaims",async()=>result("allClaims",await api(claimPath+"/claims")));
 }
 if(current===2){
 const reset=()=>{uploadReady="";$("imageFile").value="";$("imageFile").disabled=true;$("uploadButton").disabled=true;};
 $("uploadClaim").oninput=()=>{reset();$("uploadCheck").textContent="Verify changed claim ID.";};
 const verify=async id=>{const x=await api(claimPath+"/get_claim_status","POST",{claim_id:id});if(x?.claim_id!==id||status(x.claim_status)!=="pending")throw Error("Claim must exist and have pending status.");const images=await api(claimPath+"/"+encodeURIComponent(id)+"/images");if(!Array.isArray(images)||images.length)throw Error("Claim already has an image, or image list is invalid.");return x;};
 action("verifyClaim",async()=>{reset();$("uploadCheck").textContent="Checking claim…";const id=required("uploadClaim"),x=await verify(id);if(val("uploadClaim")!==id)throw Error("Claim ID changed. Verify again.");uploadReady=id;result("uploadCheck",x);$("imageFile").disabled=!configured("imageUpload");showToast("Claim is eligible for upload.");});
 action("uploadForm",async()=>{const id=uploadReady,file=$("imageFile").files[0];if(!id||id!==val("uploadClaim")||!file)throw Error("Verify claim and choose an image.");if(!file.type.startsWith("image/")||file.size>19*1024*1024)throw Error("Choose an image under 19 MB.");await verify(id);if(id!==val("uploadClaim"))throw Error("Claim ID changed.");const {p,a}=pathFor("imageUpload",id);const fd=new FormData();fd.append(a.idKey,id);fd.append(a.fileKey,file);result("uploaded",await api(p.replaceAll("{id}",encodeURIComponent(id)),a.method,fd));reset();});
 }
 if(current===3){
 $("getAIImage").disabled=!configured("aiImage");$("getAIClaim").disabled=!configured("aiClaim")&&!configured("aiImage");
 action("getAIImage",async()=>result("aiImageResult",await call("aiImage",required("aiImageId"))));
 action("getAIClaim",async()=>{const id=required("aiClaimId");if(configured("aiClaim"))return result("aiClaimResult",await call("aiClaim",id));const imgs=await api(claimPath+"/"+encodeURIComponent(id)+"/images");if(!Array.isArray(imgs))throw Error("Invalid image list.");const results=[];for(const img of imgs)results.push({image_id:img,result:await call("aiImage",img)});result("aiClaimResult",results);});
 }
 if(current===4){$("loadLogs").disabled=!configured("emailLogs");action("loadLogs",async()=>result("emailResults",await call("emailLogs")));}
}
function settingsView(){

 $("apiSettings").innerHTML=Object.entries(settings.apis).map(([k,a])=>'<details><summary>'+esc(a.label)+(a.path?' · configured':' · not configured')+'</summary>'+Object.keys(definitions[k]).filter(f=>!["label","prefix"].includes(f)).map(f=>'<label>'+esc(labels[f])+(f==="method"?'<select data-api="'+k+'" data-field="method">'+["GET","POST","PUT","PATCH","DELETE"].map(m=>'<option '+(m===a.method?"selected":"")+'>'+m+'</option>').join("")+'</select>':'<input data-api="'+k+'" data-field="'+f+'" value="'+esc(a[f])+'" placeholder="'+(f==="path"?"/api/"+a.prefix+"/…":"")+'">')+'</label>').join("")+'</details>').join("");
}
$("settingsButton").onclick=()=>{if(busy)return showToast("Wait for the current request.");settingsView();$("settings").showModal()};
$("closeSettings").onclick=()=>$("settings").close();
$("settingsForm").onsubmit=e=>{e.preventDefault();try{const updated=structuredClone(settings);updated.gateway="";$("apiSettings").querySelectorAll("[data-api]").forEach(i=>updated.apis[i.dataset.api][i.dataset.field]=i.value.trim());for(const a of Object.values(updated.apis)){if(a.path&&(!a.path.startsWith("/api/"+a.prefix+"/")||a.path.includes("#")||a.path.includes(" ")))throw Error(a.label+": enter a valid gateway path.");if(a.path&&Object.keys(a).some(k=>k.endsWith("Key")&&!a[k]))throw Error(a.label+": required field keys cannot be blank.");}settings=updated;localStorage.setItem("shield.cloud.settings.v1",JSON.stringify(settings));$("settings").close();connection();render();showToast("Settings saved locally.");}catch(e){showToast(e.message)}};
$("resetSettings").onclick=()=>{if(confirm("Reset saved API contracts?")){settings={gateway:"",apis:structuredClone(definitions)};localStorage.removeItem("shield.cloud.settings.v1");settingsView();connection();render();}};
$("health").onclick=async()=>{if(busy)return;busy=true;try{const x=await api("/actuator/health");showToast("Gateway health: "+(x?.status||"response received"))}catch(e){showToast(e.message)}finally{busy=false}};
connection();render();
