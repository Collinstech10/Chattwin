import { useEffect, useMemo, useRef, useState } from "react";
import JSZip from "jszip";
import { ArrowUp, AudioLines, Check, ChevronDown, FileArchive, Heart, LoaderCircle, LockKeyhole, MessageCircle, Plus, RefreshCw, ShieldCheck, Sparkles, Upload, UserRound, WandSparkles } from "lucide-react";

type Message = { date?: string; time?: string; sender: string; text: string };
type Profile = { name: string; messages: number; avgWords: number; emoji: string[]; words: string[]; examples: string[]; style: string; };
type ChatMessage = { role: "user" | "assistant"; text: string };
type SavedTwin = { id: string; name: string; profile: Profile; messages: Message[]; people: string[]; selected: string; chat: ChatMessage[]; fileName: string; };

const LINE = /^\u200e?\[?(\d{1,4}[./-]\d{1,2}[./-]\d{2,4}),?\s+(\d{1,2}:\d{2}(?::\d{2})?(?:\s?[ap]\.?m\.?)?)\]?\s*(?:[-–—]\s*)?([^:]+):\s?([\s\S]*)$/i;
const EMOJI = /[\p{Extended_Pictographic}]/gu;
const STOP = new Set(["the","and","you","that","this","for","are","was","but","with","have","your","what","how","just","not","can","will","get","all","I'm","it's","me","my","to","of","in","a","is","on","it","be","we","do","so","if","at","as","or","i","omitted","sticker","image","video","audio","document","attached","gif"]);

function parseChat(raw: string): Message[] {
  const out: Message[] = [];
  for (const line of raw.replace(/^\uFEFF/, "").split(/\r?\n/)) {
    const m = line.match(LINE);
    if (m) out.push({ date: m[1], time: m[2], sender: m[3].trim(), text: m[4].trim() });
    else if (out.length && line.trim()) out[out.length - 1].text += "\n" + line.trim();
  }
  return out.filter(m => m.text && !m.text.includes("<Media omitted>") && !m.text.includes("This message was deleted"));
}
function profileFor(name: string, messages: Message[]): Profile {
  const own = messages.filter(m => m.sender === name);
  const words = own.flatMap(m => m.text.toLowerCase().match(/[a-z']{3,}/g) || []).filter(w => !STOP.has(w));
  const freq = new Map<string, number>(); words.forEach(w => freq.set(w, (freq.get(w) || 0) + 1));
  const emojiFreq = new Map<string, number>(); own.flatMap(m => m.text.match(EMOJI) || []).forEach(e => emojiFreq.set(e, (emojiFreq.get(e) || 0) + 1));
  const top = (map: Map<string, number>, n: number) => [...map].sort((a,b) => b[1]-a[1]).slice(0,n).map(x=>x[0]);
  const avgWords = own.length ? Math.round(own.reduce((s,m)=>s+m.text.trim().split(/\s+/).length,0)/own.length) : 0;
  const short = own.filter(m => m.text.length < 35).length / Math.max(own.length,1);
  const style = [short > .6 ? "usually sends short, quick messages" : "often writes fuller messages", top(emojiFreq,2).length ? "uses emojis naturally" : "rarely uses emojis", own.filter(m=>m.text.includes("?")).length/Math.max(own.length,1) > .15 ? "asks questions to keep conversations moving" : "often makes statements rather than asking questions"].join(", ");
  return { name, messages: own.length, avgWords, emoji: top(emojiFreq,5), words: top(freq,8), examples: own.filter(m=>m.text.length>4 && m.text.length<130).slice(-8).map(m=>m.text), style };
}
function fallbackReply(profile: Profile, input: string) {
  const lower = input.toLowerCase();
  if (/how are you|how's it going/.test(lower)) return profile.examples.find(x=>/fine|good|okay|alright|well/.test(x.toLowerCase())) || "I'm good o, you nko?";
  if (/miss you|i miss/.test(lower)) return profile.examples.find(x=>/miss/.test(x.toLowerCase())) || "Aww, I miss you too 🥹";
  if (/love you|i love/.test(lower)) return profile.examples.find(x=>/love/.test(x.toLowerCase())) || "Love you too ❤️";
  if (/sorry|apolog/.test(lower)) return profile.examples.find(x=>/it's okay|no problem|it's fine|don't worry/.test(x.toLowerCase())) || "It's okay, don't worry.";
  const example = profile.examples.filter(x=>x.length>5).sort((a,b)=>Math.abs(a.length-input.length)-Math.abs(b.length-input.length))[0];
  return example || "Hmm, tell me more.";
}

export default function App() {
  const fileRef = useRef<HTMLInputElement>(null);
  const [twins,setTwins] = useState<SavedTwin[]>(() => { try { return JSON.parse(localStorage.getItem("chattwin.savedTwins") || "[]"); } catch { return []; } });
  const [activeTwinId,setActiveTwinId] = useState<string|null>(null);
  const [messages,setMessages] = useState<Message[]>([]);
  const [profile,setProfile] = useState<Profile|null>(null);
  const [people,setPeople] = useState<string[]>([]);
  const [selected,setSelected] = useState("");
  const [chat,setChat] = useState<ChatMessage[]>([]);
  const [draft,setDraft] = useState("");
  const [busy,setBusy] = useState(false);
  const [fileName,setFileName] = useState("");
  const [error,setError] = useState("");
  const [stage,setStage] = useState<"import"|"chat">("import");
  const [aiMode,setAiMode] = useState<"ai"|"error">("ai");
  const stats = useMemo(()=>({total:messages.length, people:people.length}),[messages,people]);
  useEffect(() => { try { localStorage.setItem("chattwin.savedTwins", JSON.stringify(twins)); } catch { /* storage unavailable */ } }, [twins]);
  useEffect(() => { if (!activeTwinId || !profile) return; setTwins(current => current.map(t => t.id === activeTwinId ? { ...t, name: profile.name, profile, messages, people, selected, chat, fileName } : t)); }, [activeTwinId, profile, messages, people, selected, chat, fileName]);
  function openTwin(twin: SavedTwin) { setActiveTwinId(twin.id); setMessages(twin.messages); setPeople(twin.people); setSelected(twin.selected); setProfile(twin.profile); setChat(twin.chat); setFileName(twin.fileName); setDraft(""); setError(""); setStage("chat"); setAiMode("ai"); }
  function startNewTwin() { setActiveTwinId(null); setMessages([]); setPeople([]); setSelected(""); setProfile(null); setChat([]); setFileName(""); setDraft(""); setError(""); setStage("import"); }
  function deleteTwin(id: string) { setTwins(current => current.filter(t => t.id !== id)); if (activeTwinId === id) startNewTwin(); }

  async function importZip(file?: File) {
    if (!file) return;
    setBusy(true); setError(""); setFileName(file.name);
    try {
      const zip = await JSZip.loadAsync(file);
      const textFiles = Object.values(zip.files).filter(f=>!f.dir && f.name.toLowerCase().endsWith(".txt") && !f.name.split("/").some(part=>part==="__MACOSX" || part.startsWith("._")));
      const txt = textFiles.find(f=>/(^|\/)_?chat\.txt$/i.test(f.name)) || textFiles.find(f=>/whatsapp.*chat.*\.txt$/i.test(f.name)) || textFiles[0];
      if (!txt) throw new Error("I couldn't find a WhatsApp .txt chat export inside this ZIP.");
      const raw = await txt.async("text");
      const parsed = parseChat(raw);
      if (parsed.length < 2) throw new Error("I found a text file, but couldn't recognise its WhatsApp message format. Upload the original WhatsApp chat export ZIP, not a renamed or extracted file.");
      const names = [...new Set(parsed.map(m=>m.sender))];
      if (names.length < 2) throw new Error("I found only one participant. The export needs messages from at least two people.");
      const nextProfile = profileFor(names[1], parsed);
      const twin: SavedTwin = { id: crypto.randomUUID(), name: nextProfile.name, profile: nextProfile, messages: parsed, people: names, selected: names[1], chat: [], fileName: file.name };
      setTwins(current => [twin, ...current]); setActiveTwinId(twin.id); setMessages(parsed); setPeople(names); setSelected(names[1]); setProfile(nextProfile); setChat([]); setStage("chat");
    } catch(e) { setError(e instanceof Error ? e.message : "Couldn't read that ZIP file."); }
    finally { setBusy(false); }
  }
  function changePerson(name: string) {
    setSelected(name); setProfile(profileFor(name,messages)); setChat([]);
  }
  async function send() {
    const text = draft.trim(); if (!text || !profile || busy) return;
    const next = [...chat,{role:"user" as const,text}]; setChat(next); setDraft(""); setBusy(true);
    try {
      const res = await fetch("/api/chat",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({message:text,profile,history:chat.slice(-12),trainingMessages:messages.slice(-180).filter(m=>m.text && !/^<(?:media omitted|sticker omitted)>$/i.test(m.text.trim()) && !/^(?:image omitted|video omitted|audio omitted|document omitted|sticker omitted)$/i.test(m.text.trim())).map(m=>({speaker:m.sender===selected?"twin":"conversation partner",text:m.text.slice(0,500)}))})});
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.reply) { setChat([...next,{role:"assistant",text:data.reply}]); setAiMode("ai"); }
      else {
        const reason = data.code === "MISSING_API_KEY" ? "Gemini API key is missing from the production environment." : data.code === "PROVIDER_ERROR" ? `Gemini returned an error (${data.status || "unknown"}). Check the API key, model access, and quota in Google AI Studio.` : data.code === "EMPTY_REPLY" ? "Gemini returned an empty response. Please try again." : "The AI service returned an unexpected error. Please try again.";
        throw new Error(reason);
      }
    } catch (e) {
      const reason = e instanceof Error ? e.message : "The AI service is temporarily unavailable.";
      setChat([...next,{role:"assistant",text:reason}]);
      setAiMode("error");
    } finally { setBusy(false); }
  }
  return <div className="app-shell">
    <aside className="sidebar">
      <a className="brand" href="#"><span className="brand-icon"><MessageCircle size={19}/></span><span>chat<span className="brand-accent">twin</span></span><span className="beta">BETA</span></a>
      <div className="side-label">WORKSPACE</div>
      <button className={stage==="import"?"nav-item active":"nav-item"} onClick={startNewTwin}><Plus size={17}/> New twin</button>
      <div className="side-label">YOUR TWINS ({twins.length})</div>
      <div className="twin-list">{twins.map(t=><div className={"twin-entry "+(activeTwinId===t.id?"active":"")} key={t.id}><button className="twin-open" onClick={()=>openTwin(t)}><MessageCircle size={15}/><span>{t.name}</span></button><button className="twin-delete" title={"Delete "+t.name} onClick={()=>deleteTwin(t.id)}>×</button></div>)}</div>
      <div className="side-bottom"><div className="privacy-mini"><ShieldCheck size={16}/><div><b>Your chats stay yours</b><span>Private by design</span></div></div><div className="user-mini"><div className="avatar">C</div><div><b>Personal workspace</b><span>Free plan</span></div><ChevronDown size={15}/></div></div>
    </aside>
    <main className="main">
      <header className="topbar"><div className="crumb">Workspace <span>/</span> {stage==="import"?"New twin":profile?.name||"Chat"}</div><div className="top-right"><span className="secure"><LockKeyhole size={13}/> Private session</span><div className="avatar small">C</div></div></header>
      {stage==="import" ? <section className="welcome">
        <div className="eyebrow"><Sparkles size={14}/> A NEW KIND OF CONVERSATION</div>
        <h1>Some conversations<br/>just feel <span>familiar.</span></h1>
        <p className="lead">Create a chat twin from an exported WhatsApp conversation. Explore their texting style in a clearly labelled AI simulation.</p>
        <div className="import-card">
          <div className="upload-icon"><FileArchive size={24}/></div><h2>Bring a conversation to life</h2><p>Upload a WhatsApp chat export (.zip). We'll identify the participants and learn patterns like tone, phrases and emoji habits.</p>
          <button className="upload-button" onClick={()=>fileRef.current?.click()} disabled={busy}>{busy?<LoaderCircle className="spin" size={17}/>:<Upload size={17}/>} {busy?"Reading conversation...":"Choose WhatsApp ZIP"}</button>
          <input ref={fileRef} type="file" accept=".zip,application/zip" hidden onChange={e=>importZip(e.target.files?.[0])}/>
          <div className="upload-foot"><span><LockKeyhole size={12}/> ZIP is read in your browser</span><span>Chat excerpts go to Gemini when you send a message</span></div>
          {error&&<div className="error">{error}</div>}
        </div>
        <div className="steps"><div><span>01</span><b>Upload</b><small>Choose your chat export</small></div><i/><div><span>02</span><b>Understand</b><small>Build a communication profile</small></div><i/><div><span>03</span><b>Connect</b><small>Start a simulated chat</small></div></div>
        <div className="notice"><ShieldCheck size={17}/><p><b>A note on privacy and identity.</b> Only import conversations you have permission to use. When you send a message, relevant imported chat excerpts and your prompt are sent to Google Gemini to generate a reply. ChatTwin creates an AI simulation, not the actual person. Never use it to deceive anyone.</p></div>
      </section> : <section className="chat-layout">
        <div className="chat-head"><div><div className="eyebrow"><WandSparkles size={13}/> YOUR CHAT TWIN</div><h1>Say hello to <span>{profile?.name}</span></h1><p>Texting style learned from {profile?.messages.toLocaleString()} messages.</p></div><button className="ghost-btn" onClick={startNewTwin}><Plus size={15}/> New twin</button></div>
        <div className="chat-grid">
          <div className="conversation">
            <div className="conversation-top"><div className="person"><div className="person-avatar"><UserRound size={19}/></div><div><b>{profile?.name}</b><span><span className="online-dot"/> Chat twin</span></div></div><span className="sim-tag">STYLE MATCH</span></div>
            <div className="messages">
              <div className="day-pill">Today</div>
              {chat.length===0&&<div className="empty-chat"><div className="empty-orb"><Heart size={23}/></div><h3>Your conversation starts here.</h3><p>Send a message and see how this chat twin responds based on the imported conversation patterns.</p><div className="suggestions">{["Hey, how was your day?","I miss you 🥺","What are you doing?"].map(s=><button key={s} onClick={()=>setDraft(s)}>{s}</button>)}</div></div>}
              {chat.map((m,i)=><div className={"message-row "+(m.role==="user"?"mine":"theirs")} key={i}>{m.role==="assistant"&&<div className="tiny-avatar"><UserRound size={13}/></div>}<div className="bubble">{m.text}<small>{m.role==="assistant"?"Chat twin":"You"} · now</small></div></div>)}
              {busy&&<div className="message-row theirs"><div className="tiny-avatar"><AudioLines size={13}/></div><div className="typing"><i/><i/><i/></div></div>}
            </div>
            <div className="composer"><input value={draft} onChange={e=>setDraft(e.target.value)} onKeyDown={e=>e.key==="Enter"&&send()} placeholder={"Message "+(profile?.name||"your twin")+"..."} /><button onClick={send} disabled={!draft.trim()||busy}><ArrowUp size={19}/></button></div>
            <div className="chat-disclaimer"><LockKeyhole size={11}/> This is an AI-generated simulation, not the real person.</div>
          </div>
          <aside className="profile-panel"><div className="panel-title">COMMUNICATION PROFILE <button title="Reanalyse" onClick={()=>changePerson(selected)}><RefreshCw size={14}/></button></div><div className="profile-person"><div className="profile-avatar"><UserRound size={23}/></div><h3>{profile?.name}</h3><span>Based on {profile?.messages.toLocaleString()} messages</span></div><div className="metric-row"><div><strong>{profile?.messages.toLocaleString()}</strong><small>Messages</small></div><div><strong>{profile?.avgWords}</strong><small>Avg. words</small></div></div><div className="profile-section"><label>TEXTING STYLE</label><p>{profile?.style}.</p></div><div className="profile-section"><label>FREQUENT WORDS</label><div className="chips">{profile?.words.map(w=><span key={w}>{w}</span>)}</div></div><div className="profile-section"><label>GO-TO EMOJIS</label><div className="emoji-list">{profile?.emoji.length?profile.emoji.join("  "):"No strong emoji pattern found"}</div></div><div className="profile-section"><label>CHAT PARTICIPANT</label><select value={selected} onChange={e=>changePerson(e.target.value)}>{people.map(p=><option key={p}>{p}</option>)}</select></div><div className="profile-foot"><Check size={14}/> Profile generated from your export</div></aside>
        </div>
        <div className="mode-note"><Sparkles size={14}/>{aiMode==="ai"?"Gemini-powered replies are enabled.":"Gemini is temporarily unavailable. Please try again in a moment."}</div>
      </section>}
    </main>
  </div>;
}