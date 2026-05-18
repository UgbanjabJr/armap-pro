import { useState, useRef, useEffect, useCallback } from "react";

const PASSIVE_DEFS = [
  { key: "aspectRatio", label: "Aspect ratio", unit: "", deps: ["length","width"], fn: p => p.width > 0 ? (p.length / p.width).toFixed(2) : null },
  { key: "crossSection", label: "Cross-section area", unit: "m²", deps: ["width","height"], fn: p => (p.width * p.height).toFixed(4) },
  { key: "perimeter", label: "Perimeter", unit: "m", deps: ["length","width"], fn: p => (2*(p.length+p.width)).toFixed(3) },
  { key: "diagonal", label: "Diagonal", unit: "m", deps: ["length","width"], fn: p => Math.sqrt(p.length**2+p.width**2).toFixed(3) },
  { key: "density", label: "Density", unit: "kg/m³", deps: ["mass","volume"], fn: p => p.volume > 0 ? (p.mass/p.volume).toFixed(2) : null },
  { key: "loadPerArea", label: "Load per unit area", unit: "kg/m²", deps: ["mass","length","width"], fn: p => { const a=p.length*p.width; return a>0?(p.mass/a).toFixed(2):null; }},
  { key: "surfaceArea", label: "Surface area", unit: "m²", deps: ["length","width","height"], fn: p => (2*(p.length*p.width+p.width*p.height+p.height*p.length)).toFixed(4) },
  { key: "flowRate", label: "Flow rate", unit: "m³/s", deps: ["volume","time"], fn: p => p.time > 0 ? (p.volume/p.time).toFixed(5) : null },
];

const ACTIVE_FIELDS = [
  { key:"length", label:"Length", unit:"m", icon:"📏" },
  { key:"width",  label:"Width",  unit:"m", icon:"↔️" },
  { key:"height", label:"Height", unit:"m", icon:"↕️" },
  { key:"volume", label:"Volume", unit:"m³",icon:"📦" },
  { key:"mass",   label:"Mass",   unit:"kg", icon:"⚖️" },
  { key:"time",   label:"Time",   unit:"s",  icon:"⏱️" },
  { key:"angle",  label:"Angle",  unit:"°",  icon:"📐" },
  { key:"temp",   label:"Temp",   unit:"°C", icon:"🌡️" },
];

const PRESETS = [
  { label:"Steel beam", values:{ length:6.0, width:0.2, height:0.3, mass:280, volume:0.36, time:0, angle:0, temp:20 }},
  { label:"Storage tank", values:{ length:2.5, width:2.5, height:4.0, mass:0, volume:19.6, time:300, angle:0, temp:25 }},
  { label:"Concrete slab", values:{ length:10, width:5, height:0.25, mass:30000, volume:12.5, time:0, angle:0, temp:22 }},
];

const INDUSTRIES = ["Construction","Oil & Gas","Manufacturing","Mining","General"];

const screens = ["camera","params","results","report"];

function fmt(v) { return v === null || v === undefined || isNaN(v) ? "—" : v; }

export default function App() {
  const [screen, setScreen] = useState("camera");
  const [params, setParams] = useState({ length:0, width:0, height:0, volume:0, mass:0, time:0, angle:0, temp:0 });
  const [industry, setIndustry] = useState("Construction");
  const [objectLabel, setObjectLabel] = useState("Object #1");
  const [reports, setReports] = useState([]);
  const [simulating, setSimulating] = useState(false);
  const [simStep, setSimStep] = useState(0);
  const [showReport, setShowReport] = useState(null);
  const [customFormula, setCustomFormula] = useState("");
  const [customResult, setCustomResult] = useState(null);
  const [customErr, setCustomErr] = useState("");
  const canvasRef = useRef(null);
  const animRef = useRef(null);
  const stepRef = useRef(0);

  const passives = PASSIVE_DEFS.map(d => {
    try { const v = d.fn(params); return { ...d, value: v }; }
    catch { return { ...d, value: null }; }
  }).filter(d => d.value !== null && d.value !== undefined);

  const drawAR = useCallback((step) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    const W = canvas.width, H = canvas.height;
    ctx.clearRect(0, 0, W, H);

    // fake camera bg
    const grad = ctx.createLinearGradient(0,0,W,H);
    grad.addColorStop(0,"#1a1a2e"); grad.addColorStop(1,"#16213e");
    ctx.fillStyle = grad;
    ctx.fillRect(0,0,W,H);

    // grid lines
    ctx.strokeStyle = "rgba(0,200,150,0.08)";
    ctx.lineWidth = 1;
    for(let x=0;x<W;x+=32){ ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,H);ctx.stroke(); }
    for(let y=0;y<H;y+=32){ ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(W,y);ctx.stroke(); }

    const cx=W/2, cy=H/2;
    const pulse = 0.95 + 0.05*Math.sin(step*0.08);
    const bw=180*pulse, bh=120*pulse;

    // object box
    ctx.strokeStyle = "#00e5a0";
    ctx.lineWidth = 2;
    ctx.setLineDash([6,3]);
    ctx.strokeRect(cx-bw/2, cy-bh/2, bw, bh);
    ctx.setLineDash([]);

    // corner brackets
    const cs = 14;
    ctx.strokeStyle = "#00e5a0"; ctx.lineWidth = 3;
    [[cx-bw/2,cy-bh/2],[cx+bw/2,cy-bh/2],[cx-bw/2,cy+bh/2],[cx+bw/2,cy+bh/2]].forEach(([x,y],i)=>{
      const sx=i%2===0?1:-1, sy=i<2?1:-1;
      ctx.beginPath(); ctx.moveTo(x+sx*cs,y); ctx.lineTo(x,y); ctx.lineTo(x,y+sy*cs); ctx.stroke();
    });

    // scan line
    const scanY = cy - bh/2 + (bh*(step%60)/60);
    ctx.fillStyle = "rgba(0,229,160,0.12)";
    ctx.fillRect(cx-bw/2, scanY-2, bw, 4);

    // dimension arrows
    if(params.length > 0) {
      const y2=cy+bh/2+18;
      ctx.strokeStyle="#4FC3F7"; ctx.lineWidth=1.5;
      ctx.beginPath(); ctx.moveTo(cx-bw/2,y2); ctx.lineTo(cx+bw/2,y2); ctx.stroke();
      ctx.fillStyle="#4FC3F7"; ctx.font="bold 11px monospace";
      ctx.fillText(`${params.length}m`, cx-10, y2+12);
    }
    if(params.height > 0) {
      const x2=cx+bw/2+18;
      ctx.strokeStyle="#CE93D8"; ctx.lineWidth=1.5;
      ctx.beginPath(); ctx.moveTo(x2,cy-bh/2); ctx.lineTo(x2,cy+bh/2); ctx.stroke();
      ctx.fillStyle="#CE93D8"; ctx.font="bold 11px monospace";
      ctx.fillText(`${params.height}m`, x2+4, cy+4);
    }

    // AR label
    ctx.fillStyle="rgba(0,229,160,0.9)"; ctx.font="bold 12px monospace";
    ctx.fillText("AR SCAN ACTIVE", cx-58, cy-bh/2-10);

    // confidence
    const conf = Math.min(98, 70+step%30);
    ctx.fillStyle="rgba(255,255,255,0.5)"; ctx.font="10px monospace";
    ctx.fillText(`CONF: ${conf}%  DEPTH: ~${(1.2+Math.sin(step*0.05)*0.3).toFixed(2)}m`, cx-70, cy+bh/2+36);
  }, [params]);

  useEffect(() => {
    if (screen !== "camera") { cancelAnimationFrame(animRef.current); return; }
    const tick = () => {
      stepRef.current += 1;
      drawAR(stepRef.current);
      animRef.current = requestAnimationFrame(tick);
    };
    animRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(animRef.current);
  }, [screen, drawAR]);

  const runSimulate = () => {
    setSimulating(true);
    setSimStep(0);
    let s = 0;
    const iv = setInterval(() => {
      s++;
      setSimStep(s);
      if(s >= 3) { clearInterval(iv); setSimulating(false); setScreen("results"); }
    }, 900);
  };

  const applyPreset = (p) => setParams({...params, ...p.values});

  const evalCustom = () => {
    try {
      const p = params;
      // eslint-disable-next-line no-new-func
      const result = new Function("L","W","H","V","M","T","A",
        `return ${customFormula}`)(p.length,p.width,p.height,p.volume,p.mass,p.time,p.angle);
      setCustomResult(parseFloat(result).toFixed(4));
      setCustomErr("");
    } catch(e) { setCustomErr("Invalid formula"); setCustomResult(null); }
  };

  const saveReport = () => {
    const r = {
      id: Date.now(), label: objectLabel, industry, time: new Date().toLocaleTimeString(),
      active: {...params}, passives: passives.map(p=>({...p})),
      custom: customFormula ? { formula: customFormula, result: customResult } : null
    };
    setReports(prev => [r, ...prev]);
    setShowReport(r);
    setScreen("report");
  };

  const nav = (s) => { setScreen(s); setShowReport(null); };

  const tabBar = (
    <div style={{display:"flex",borderTop:"1px solid #222",background:"#0d1117",position:"sticky",bottom:0}}>
      {[["camera","ti-camera","Scan"],["params","ti-adjustments","Params"],["results","ti-chart-bar","Results"],["report","ti-file-report","Reports"]].map(([s,ic,lb])=>(
        <button key={s} onClick={()=>nav(s)} style={{flex:1,padding:"10px 0 6px",background:"none",border:"none",cursor:"pointer",color:screen===s?"#00e5a0":"#888",fontSize:10,display:"flex",flexDirection:"column",alignItems:"center",gap:3}}>
          <i className={`ti ${ic}`} style={{fontSize:20}} aria-hidden="true"/>
          {lb}
        </button>
      ))}
    </div>
  );

  return (
    <div style={{minHeight:600,background:"#0d1117",color:"#e0e0e0",fontFamily:"monospace",display:"flex",flexDirection:"column",borderRadius:12,overflow:"hidden",maxWidth:400,margin:"0 auto"}}>
      <h2 className="sr-only">AR Industrial Appraisal Tool</h2>

      {/* Header */}
      <div style={{background:"#111827",padding:"10px 14px",display:"flex",alignItems:"center",justifyContent:"space-between",borderBottom:"1px solid #1e293b"}}>
        <div style={{display:"flex",alignItems:"center",gap:8}}>
          <div style={{width:8,height:8,borderRadius:"50%",background:"#00e5a0",boxShadow:"0 0 6px #00e5a0"}}/>
          <span style={{fontSize:13,fontWeight:500,color:"#00e5a0",letterSpacing:1}}>ARMAP PRO</span>
        </div>
        <select value={industry} onChange={e=>setIndustry(e.target.value)}
          style={{background:"#1e293b",color:"#a0aec0",border:"1px solid #2d3748",borderRadius:6,padding:"3px 8px",fontSize:11,cursor:"pointer"}}>
          {INDUSTRIES.map(i=><option key={i}>{i}</option>)}
        </select>
      </div>

      <div style={{flex:1,overflowY:"auto",paddingBottom:4}}>

      {/* CAMERA SCREEN */}
      {screen==="camera" && (
        <div style={{padding:"12px 14px"}}>
          <canvas ref={canvasRef} width={360} height={220} style={{width:"100%",borderRadius:8,border:"1px solid #1e3a2f"}}/>
          <div style={{margin:"10px 0 6px",display:"flex",gap:8}}>
            <input value={objectLabel} onChange={e=>setObjectLabel(e.target.value)}
              style={{flex:1,background:"#1e293b",border:"1px solid #2d3748",borderRadius:6,color:"#e0e0e0",padding:"6px 10px",fontSize:12}}
              placeholder="Object label"/>
            <button onClick={runSimulate} disabled={simulating}
              style={{background:"#00e5a0",color:"#000",border:"none",borderRadius:6,padding:"6px 14px",fontWeight:700,fontSize:12,cursor:"pointer"}}>
              {simulating ? "..." : "Scan"}
            </button>
          </div>
          {simulating && (
            <div style={{background:"#1e293b",borderRadius:8,padding:"10px 14px",marginTop:8,fontSize:11}}>
              {["Detecting surface planes…","Mapping depth field…","Extracting dimensions…"].slice(0,simStep).map((s,i)=>(
                <div key={i} style={{color:"#00e5a0",marginBottom:4}}>✓ {s}</div>
              ))}
              {simStep < 3 && <div style={{color:"#888"}}>⟳ {["Detecting surface planes…","Mapping depth field…","Extracting dimensions…"][simStep]}</div>}
            </div>
          )}
          <div style={{marginTop:10}}>
            <div style={{fontSize:10,color:"#666",marginBottom:6}}>QUICK PRESETS</div>
            <div style={{display:"flex",gap:6,flexWrap:"wrap"}}>
              {PRESETS.map(p=>(
                <button key={p.label} onClick={()=>applyPreset(p)}
                  style={{background:"#1e293b",border:"1px solid #2d3748",borderRadius:6,color:"#a0aec0",padding:"5px 10px",fontSize:11,cursor:"pointer"}}>
                  {p.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* PARAMS SCREEN */}
      {screen==="params" && (
        <div style={{padding:"12px 14px"}}>
          <div style={{fontSize:10,color:"#00e5a0",letterSpacing:1,marginBottom:10}}>ACTIVE PARAMETERS</div>
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:8,marginBottom:16}}>
            {ACTIVE_FIELDS.map(f=>(
              <div key={f.key} style={{background:"#111827",border:"1px solid #1e293b",borderRadius:8,padding:"8px 10px"}}>
                <div style={{fontSize:10,color:"#666",marginBottom:4}}>{f.icon} {f.label} ({f.unit})</div>
                <input type="number" min="0" step="0.001"
                  value={params[f.key]}
                  onChange={e=>setParams(prev=>({...prev,[f.key]:parseFloat(e.target.value)||0}))}
                  style={{width:"100%",background:"none",border:"none",color:"#00e5a0",fontSize:16,fontWeight:700,outline:"none",fontFamily:"monospace"}}/>
              </div>
            ))}
          </div>
          <div style={{borderTop:"1px solid #1e293b",paddingTop:12}}>
            <div style={{fontSize:10,color:"#888",letterSpacing:1,marginBottom:8}}>CUSTOM FORMULA</div>
            <div style={{fontSize:10,color:"#444",marginBottom:6}}>Variables: L W H V M T A (length width height volume mass time angle)</div>
            <div style={{display:"flex",gap:6}}>
              <input value={customFormula} onChange={e=>setCustomFormula(e.target.value)}
                placeholder="e.g. L * W * 2.5"
                style={{flex:1,background:"#1e293b",border:"1px solid #2d3748",borderRadius:6,color:"#e0e0e0",padding:"6px 10px",fontSize:12,fontFamily:"monospace"}}/>
              <button onClick={evalCustom}
                style={{background:"#1e3a5f",border:"1px solid #2d5a8e",borderRadius:6,color:"#4FC3F7",padding:"6px 10px",fontSize:11,cursor:"pointer"}}>
                Calc
              </button>
            </div>
            {customErr && <div style={{color:"#f56565",fontSize:11,marginTop:4}}>{customErr}</div>}
            {customResult && <div style={{color:"#4FC3F7",fontSize:13,marginTop:6,fontWeight:700}}>= {customResult}</div>}
          </div>
        </div>
      )}

      {/* RESULTS SCREEN */}
      {screen==="results" && (
        <div style={{padding:"12px 14px"}}>
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:10}}>
            <div style={{fontSize:10,color:"#00e5a0",letterSpacing:1}}>ACTIVE PARAMETERS</div>
            <div style={{fontSize:10,color:"#666"}}>{objectLabel}</div>
          </div>
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:6,marginBottom:14}}>
            {ACTIVE_FIELDS.filter(f=>params[f.key]>0).map(f=>(
              <div key={f.key} style={{background:"#111827",borderRadius:8,border:"1px solid #1e3a2f",padding:"8px 10px"}}>
                <div style={{fontSize:10,color:"#666"}}>{f.icon} {f.label}</div>
                <div style={{fontSize:18,fontWeight:700,color:"#00e5a0"}}>{params[f.key]}</div>
                <div style={{fontSize:10,color:"#4a9e7f"}}>{f.unit}</div>
              </div>
            ))}
          </div>
          <div style={{fontSize:10,color:"#888",letterSpacing:1,marginBottom:8}}>PASSIVE PARAMETERS</div>
          {passives.length===0 && <div style={{color:"#444",fontSize:12}}>Enter active values to compute passives.</div>}
          <div style={{display:"flex",flexDirection:"column",gap:6,marginBottom:14}}>
            {passives.map(p=>(
              <div key={p.key} style={{display:"flex",justifyContent:"space-between",background:"#111827",borderRadius:8,border:"1px solid #1e293b",padding:"8px 12px"}}>
                <span style={{fontSize:12,color:"#a0aec0"}}>{p.label}</span>
                <span style={{fontSize:13,fontWeight:700,color:"#CE93D8"}}>{fmt(p.value)} <span style={{fontSize:10,fontWeight:400,color:"#666"}}>{p.unit}</span></span>
              </div>
            ))}
          </div>
          {customResult && (
            <div style={{background:"#1e3a5f",borderRadius:8,border:"1px solid #2d5a8e",padding:"8px 12px",marginBottom:14,display:"flex",justifyContent:"space-between"}}>
              <span style={{fontSize:12,color:"#4FC3F7"}}>Custom: {customFormula}</span>
              <span style={{fontSize:13,fontWeight:700,color:"#4FC3F7"}}>{customResult}</span>
            </div>
          )}
          <button onClick={saveReport} style={{width:"100%",background:"#00e5a0",color:"#000",border:"none",borderRadius:8,padding:"10px",fontWeight:700,fontSize:13,cursor:"pointer",letterSpacing:1}}>
            SAVE APPRAISAL REPORT
          </button>
        </div>
      )}

      {/* REPORT SCREEN */}
      {screen==="report" && (
        <div style={{padding:"12px 14px"}}>
          <div style={{fontSize:10,color:"#00e5a0",letterSpacing:1,marginBottom:10}}>APPRAISAL REPORTS</div>
          {reports.length===0 && <div style={{color:"#444",fontSize:12}}>No reports yet. Complete a scan and save.</div>}
          {showReport && (
            <div style={{background:"#111827",border:"1px solid #1e3a2f",borderRadius:10,padding:12,marginBottom:12}}>
              <div style={{display:"flex",justifyContent:"space-between",marginBottom:8}}>
                <span style={{fontWeight:700,color:"#00e5a0",fontSize:14}}>{showReport.label}</span>
                <span style={{fontSize:10,color:"#666"}}>{showReport.time}</span>
              </div>
              <div style={{fontSize:11,color:"#888",marginBottom:6}}>{showReport.industry} • Active params</div>
              {ACTIVE_FIELDS.filter(f=>showReport.active[f.key]>0).map(f=>(
                <div key={f.key} style={{display:"flex",justifyContent:"space-between",fontSize:12,padding:"2px 0",borderBottom:"1px solid #1e293b"}}>
                  <span style={{color:"#a0aec0"}}>{f.icon} {f.label}</span>
                  <span style={{color:"#00e5a0",fontWeight:700}}>{showReport.active[f.key]} {f.unit}</span>
                </div>
              ))}
              <div style={{fontSize:11,color:"#888",margin:"8px 0 4px"}}>Passive params</div>
              {showReport.passives.map(p=>(
                <div key={p.key} style={{display:"flex",justifyContent:"space-between",fontSize:12,padding:"2px 0",borderBottom:"1px solid #1e293b"}}>
                  <span style={{color:"#a0aec0"}}>{p.label}</span>
                  <span style={{color:"#CE93D8",fontWeight:700}}>{fmt(p.value)} {p.unit}</span>
                </div>
              ))}
              {showReport.custom && (
                <div style={{marginTop:6,fontSize:11,color:"#4FC3F7"}}>Custom: {showReport.custom.formula} = {showReport.custom.result}</div>
              )}
            </div>
          )}
          <div style={{display:"flex",flexDirection:"column",gap:6}}>
            {reports.filter(r=>!showReport||r.id!==showReport.id).map(r=>(
              <button key={r.id} onClick={()=>setShowReport(r)}
                style={{background:"#111827",border:"1px solid #1e293b",borderRadius:8,padding:"8px 12px",display:"flex",justifyContent:"space-between",cursor:"pointer",color:"#a0aec0",fontSize:12,textAlign:"left"}}>
                <span>{r.label} <span style={{fontSize:10,color:"#666"}}>— {r.industry}</span></span>
                <span style={{fontSize:10,color:"#666"}}>{r.time}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      </div>
      {tabBar}
    </div>
  );
}