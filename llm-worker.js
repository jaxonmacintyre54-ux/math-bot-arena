let engine=null;
const MODEL_ID="SmolLM2-360M-Instruct-q4f32_1-MLC";
self.onmessage=async(event)=>{
 const data=event.data||{};
 try{
  if(data.type==="load"){
   if(!("gpu" in navigator)){self.postMessage({type:"error",text:"This browser does not expose WebGPU. AI model cannot run here."});return;}
   self.postMessage({type:"status",text:"Loading AI engine…"});
   const {CreateMLCEngine}=await import("https://esm.run/@mlc-ai/web-llm");
   engine=await CreateMLCEngine(MODEL_ID,{initProgressCallback:(p)=>self.postMessage({type:"progress",text:p.text||"Downloading model…",progress:p.progress??0})});
   self.postMessage({type:"ready",text:"Local AI ready"});
   return;
  }
  if(data.type==="chat"&&engine){
   const messages=[
    {role:"system",content:"You are one distinct character in a fast-paced abstract math-bot arena game. Speak naturally in first person, with a distinct tactical personality. React to the match context. Never narrate code. Output only one short line, maximum 16 words. Avoid repeating stock phrases."},
    {role:"user",content:"Bot: "+data.name+". Role: "+data.role+". Personality: "+data.personality+". Team: "+data.team+". Match situation: "+data.context+". Say what your bot would say right now."}
   ];
   const result=await engine.chat.completions.create({messages,temperature:0.9,max_tokens:28});
   const line=(result.choices?.[0]?.message?.content||"").trim().replace(/^["']|["']$/g,"").slice(0,130);
   self.postMessage({type:"reply",id:data.id,text:line});
  }
 }catch(error){self.postMessage({type:"error",text:String(error?.message||error)});}
};