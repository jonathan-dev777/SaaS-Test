(function () {
  "use strict";
  const KEY = "handybau.data.v1";
  const PAGE_INFO = {
    dashboard:["Dashboard","Guten Morgen. Hier ist dein Überblick."],projects:["Projekte","Alle laufenden und abgeschlossenen Projekte im Überblick."],
    measurements:["Aufmaß","Räume digital erfassen und Maße für Angebote verwenden."],offers:["Angebote","Angebote erstellen, versenden und verfolgen."],
    invoices:["Rechnungen","Rechnungen erstellen, verfolgen und Zahlungen im Blick behalten."],planning:["Planung","Termine, Baustellen und Mitarbeiter koordinieren."],
    time:["Zeiterfassung","Arbeitszeiten erfassen und Projekten zuordnen."],customers:["Kunden","Kunden und ihre Projekte zentral verwalten."],
    employees:["Mitarbeiter","Mitarbeiter, Aufgaben und Arbeitszeiten verwalten."],analytics:["Auswertungen","Verstehe, wie profitabel deine Projekte und dein Betrieb sind."],
    settings:["Einstellungen","Verwalte dein Unternehmen und deine HandyBau-Einstellungen."]
  };
  const blankData = () => ({version:1,company:{id:"local-company",name:"Mein Unternehmen",address:"",phone:"",email:"",website:"",taxNumber:"",vatId:"",paymentTerms:14,vatRate:19,letterhead:"",footer:"",logoData:"",logoName:"",notifyOverdue:true,notifyPlanning:true},customers:[],projects:[],measurements:[],offers:[],orders:[],invoices:[],appointments:[],employees:[],timeEntries:[],tasks:[],documents:[],notes:[],timer:null});
  let db = load(), page = "dashboard", detail = null, detailTab = "Übersicht";
  let selected = {offers:null,invoices:null,measurements:null,employees:null}, filters = {}, settingsTab = "Unternehmen";

  function load() { try { const fresh=blankData(),raw=localStorage.getItem(KEY);if(!raw)return fresh;const parsed=JSON.parse(raw);return Object.assign(fresh,parsed,{company:Object.assign(fresh.company,parsed.company||{})}); } catch(e) { return blankData(); } }
  function persist() { try { localStorage.setItem(KEY,JSON.stringify(db)); return true; } catch(e) { toast("Speichern fehlgeschlagen. Prüfe den verfügbaren Browserspeicher.",true); return false; } }
  function id() { return crypto.randomUUID?crypto.randomUUID():String(Date.now())+Math.random().toString(16).slice(2); }
  function esc(v) { return String(v==null?"":v).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])); }
  function money(n) { return new Intl.NumberFormat("de-DE",{style:"currency",currency:"EUR"}).format(Number(n)||0); }
  function date(v) { if(!v)return "–"; const d=new Date(v+(String(v).length===10?"T12:00:00":"")); return isNaN(d)?"–":new Intl.DateTimeFormat("de-DE").format(d); }
  function today() { const d=new Date(); return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,10); }
  function byId(type,value) { return (db[type]||[]).find(x=>x.id===value); }
  function cname(value) { const x=byId("customers",value); return x?x.name:"–"; }
  function pname(value) { const x=byId("projects",value); return x?x.name:"–"; }
  function ename(value) { const x=byId("employees",value); return x?x.name:"–"; }
  function toast(msg,error) { const root=document.getElementById("toast-root"),el=document.createElement("div");el.className="toast"+(error?" error":"");el.textContent=msg;root.appendChild(el);setTimeout(()=>el.remove(),3200); }
  function btn(label,action,cls,attrs) { return '<button type="button" class="btn '+(cls||"")+'" data-action="'+action+'" '+(attrs||"")+'>'+label+'</button>'; }
  function stat(label,value,note,icon,tone) { return '<article class="card stat-card"><span class="stat-icon '+(tone||"")+'">'+icon+'</span><div><div class="stat-label">'+label+'</div><div class="stat-value">'+value+'</div>'+(note?'<div class="stat-note">'+note+'</div>':"")+'</div></article>'; }
  function badge(status) { const s=String(status||"Entwurf"),tone=/bezahlt|abgeschlossen|angenommen|erledigt|aktiv|fertig/i.test(s)?"green":/überfällig|abgelehnt|kritisch/i.test(s)?"red":/planung|offen|versendet|in arbeit|läuft/i.test(s)?"blue":/entwurf|pause|archiviert|deaktiviert/i.test(s)?"gray":"orange";return '<span class="status '+tone+'">'+esc(s)+'</span>'; }
  function empty(title,copy,action,label,icon) { return '<div class="empty-state"><div class="empty-icon">'+(icon||"＋")+'</div><h3>'+title+'</h3><p>'+copy+'</p>'+(action?btn("＋ "+label,action,"btn-primary"):"")+'</div>'; }
  function head(title,copy,action,label) { return '<div class="page-head"><div><h2>'+title+'</h2><p>'+copy+'</p></div><div class="actions">'+(action?btn("＋ "+label,action,"btn-primary"):"")+'</div></div>'; }
  function pageMeta() { document.getElementById("page-title").textContent=PAGE_INFO[page][0];document.getElementById("page-subtitle").textContent=PAGE_INFO[page][1];document.querySelectorAll("[data-nav]").forEach(a=>a.classList.toggle("active",a.dataset.nav===page));document.getElementById("profile-company").textContent=db.company.name||"Mein Unternehmen";const user=localStorage.getItem("handybau.profile.name")||"Betriebsinhaber";document.getElementById("profile-name").textContent=user;document.getElementById("profile-avatar").textContent=user.split(/\s+/).slice(0,2).map(x=>x[0]||"").join("").toUpperCase()||"HB";const dot=document.querySelector(".notification-dot");if(dot)dot.classList.toggle("hidden",!db.invoices.some(x=>invoiceStatus(x)==="Überfällig")&&!db.tasks.some(x=>x.status!=="Erledigt")); }
  function render() { pageMeta();const root=document.getElementById("content"),views={dashboard:dashboardPage,projects:projectsPage,customers:customersPage,offers:offersPage,invoices:invoicesPage,measurements:measurementsPage,planning:planningPage,time:timePage,employees:employeesPage,analytics:analyticsPage,settings:settingsPage};root.innerHTML=detail?detailPage():(views[page]||dashboardPage)();updateTimer(); }
  function rowsTable(headers,rows,emptyHtml) { if(!rows.length)return emptyHtml;return '<div class="table-wrap"><table><thead><tr>'+headers.map(x=>'<th>'+x+'</th>').join("")+'</tr></thead><tbody>'+rows.join("")+'</tbody></table></div>'; }
  function searchToolbar(placeholder,pageKey,statuses) { const current=filters[pageKey]||{};return '<div class="toolbar"><input class="input search" data-search="'+pageKey+'" placeholder="'+placeholder+'" value="'+esc(current.q||"")+'"><span class="toolbar-spacer"></span>'+(statuses?'<select class="select" data-status-filter="'+pageKey+'">'+["Alle",...statuses].map(s=>'<option '+((current.status||"Alle")===s?"selected":"")+'>'+s+'</option>').join("")+'</select>':"")+'</div>'; }
  function matches(list,key,getter,statusGetter) { const f=filters[key]||{},q=(f.q||"").toLowerCase();return list.filter(x=>(!q||getter(x).toLowerCase().includes(q))&&(!f.status||f.status==="Alle"||!statusGetter||statusGetter(x)===f.status)); }
  function projectSummary() { const ps=db.projects.filter(p=>p.status!=="Archiviert");return [stat("Aktive Projekte",ps.filter(p=>p.status==="In Arbeit").length,"In Arbeit","▱",""),stat("In Planung",ps.filter(p=>p.status==="Planung").length,"Noch nicht gestartet","◷","orange"),stat("Abgeschlossen",ps.filter(p=>p.status==="Abgeschlossen").length,"Erfolgreich erledigt","✓","green"),stat("Projektvolumen",money(ps.reduce((s,p)=>s+(+p.value||0),0)),"Aus gespeicherten Projekten","↗","")].join(""); }
  function dashboardPage() {
    const active=db.projects.filter(p=>p.status==="In Arbeit"||p.status==="Planung"),open=db.invoices.filter(i=>i.status!=="Bezahlt"&&i.status!=="Entwurf"),overdue=open.filter(i=>invoiceStatus(i)==="Überfällig"),paid=db.invoices.filter(i=>i.status==="Bezahlt"&&(i.date||"").slice(0,7)===today().slice(0,7)),revenue=paid.reduce((s,i)=>s+(+i.total||0),0),todayAppointments=db.appointments.filter(a=>a.date===today()),unfinished=db.tasks.filter(t=>t.status!=="Erledigt");
    const cards='<div class="stats-grid">'+stat("Monatsumsatz",money(revenue),"Bezahlte Rechnungen in diesem Monat","↗","")+stat("Offene Rechnungen",money(open.filter(i=>invoiceStatus(i)==="Offen").reduce((s,i)=>s+(+i.total||0),0)),open.length+" Rechnungen","▣","orange")+stat("Überfällige Rechnungen",money(overdue.reduce((s,i)=>s+(+i.total||0),0)),overdue.length+" Rechnungen","◷","red")+stat("Projekte",active.length,"Planung und in Arbeit","▱","green")+'</div>';
    const projectRows=active.slice(0,5).map(p=>'<div class="timeline-row"><span class="timeline-dot"></span><div>'+badge(p.status)+'<div class="cell-main" style="margin-top:5px">'+esc(p.name)+'</div><small>'+esc(cname(p.customerId))+'</small></div><strong>'+Math.max(0,Math.min(100,+p.progress||0))+'%</strong></div>').join("");
    const taskRows=unfinished.slice(0,5).map(t=>'<div class="item-row"><div><strong>'+esc(t.title)+'</strong><small>'+esc(pname(t.projectId))+' · '+esc(ename(t.employeeId))+'</small></div><span>'+date(t.dueDate)+'</span></div>').join("");
    const welcome='<section class="card welcome-card"><div><h2>Willkommen bei HandyBau</h2><p>Lege deine ersten Betriebsdaten an und verwalte alles an einem Ort.</p></div><div class="quick-actions">'+btn("＋ Projekt erstellen","create-project","btn-primary")+btn("＋ Kunde hinzufügen","create-customer","")+btn("＋ Aufmaß erstellen","create-measurement","")+'</div></section>';
    const planContent=todayAppointments.length||taskRows?'<div class="item-list">'+todayAppointments.map(a=>'<div class="item-row"><div><strong>'+esc(a.title)+'</strong><small>'+esc(pname(a.projectId))+' · '+esc(ename(a.employeeId))+'</small></div><span>'+esc(a.startTime||"")+'</span></div>').join("")+taskRows+'</div>':empty("Heute ist noch nichts geplant","Lege einen Termin oder eine Aufgabe an, um den Tag zu strukturieren.","create-appointment","Termin erstellen","◷");
    return welcome+cards+'<div class="dashboard-grid"><section class="card card-pad"><h3 class="card-title">Projektübersicht <a class="subtle-link" data-nav="projects">Alle Projekte ansehen</a></h3>'+(projectRows?'<div class="timeline">'+projectRows+'</div>':empty("Noch keine Projekte","Erstelle dein erstes Projekt, um deine Baustellen zentral zu verwalten.","create-project","Projekt erstellen","▱"))+'</section><section class="card card-pad"><h3 class="card-title">Heutige Aufgaben <a class="subtle-link" data-nav="planning">Planung öffnen</a></h3>'+planContent+'</section></div><section class="card card-pad mt-14"><h3 class="card-title">Wichtige Hinweise</h3>'+(overdue.length?'<div class="info-banner"><strong>'+overdue.length+' überfällige Rechnungen</strong><span>Gesamtbetrag: '+money(overdue.reduce((s,i)=>s+(+i.total||0),0))+'</span><span class="toolbar-spacer"></span><a class="subtle-link" data-nav="invoices">Rechnungen prüfen →</a></div>':empty("Noch keine Hinweise","Sobald du Daten anlegst, erscheinen hier wichtige Erinnerungen.",null,null,"ⓘ"))+'</section>';
  }
  function projectsPage() {
    const list=matches(db.projects,"projects",p=>[p.name,cname(p.customerId),p.address,p.status].join(" ").toLowerCase(),p=>p.status);
    const table=rowsTable(["Projekt","Kunde","Adresse","Status","Fortschritt","Zeitraum","Projektwert",""],list.map(p=>'<tr data-action="open" data-type="projects" data-id="'+p.id+'"><td><div class="cell-main">'+esc(p.name)+'</div></td><td>'+esc(cname(p.customerId))+'</td><td>'+esc(p.address||"–")+'</td><td>'+badge(p.status)+'</td><td><div>'+Math.min(100,+p.progress||0)+'%</div><div class="progress"><span style="width:'+Math.min(100,+p.progress||0)+'%"></span></div></td><td>'+date(p.startDate)+' – '+date(p.endDate)+'</td><td>'+money(p.value)+'</td><td>›</td></tr>'),empty("Keine Projekte vorhanden","Erstelle dein erstes Projekt, um deine Baustellen zentral zu verwalten.","create-project","Projekt erstellen","▱"));
    return head("Projekte","Plane Baustellen, verknüpfe Kunden und behalte den Fortschritt im Blick.","create-project","Neues Projekt")+'<div class="stats-grid">'+projectSummary()+'</div><section class="card">'+searchToolbar("Projekte suchen…","projects",["Planung","In Arbeit","Abgeschlossen","Archiviert"])+table+'</section>';
  }
  function customersPage() {
    const list=matches(db.customers,"customers",c=>[c.name,c.company,c.email,c.phone,c.address].join(" ").toLowerCase());
    const table=rowsTable(["Name","Kontakt","Adresse","Projekte","Umsatz","Offene Rechnungen"],list.map(c=>{const ps=db.projects.filter(p=>p.customerId===c.id),inv=db.invoices.filter(i=>i.customerId===c.id&&i.status!=="Bezahlt");return '<tr data-action="open" data-type="customers" data-id="'+c.id+'"><td><div class="cell-main">'+esc(c.name)+'</div><div class="cell-sub">'+esc(c.company||c.type||"Privatkunde")+'</div></td><td>'+esc(c.phone||"–")+'<div class="cell-sub">'+esc(c.email||"")+'</div></td><td>'+esc(c.address||"–")+'</td><td>'+ps.length+'</td><td>'+money(db.invoices.filter(i=>i.customerId===c.id&&i.status==="Bezahlt").reduce((s,i)=>s+(+i.total||0),0))+'</td><td>'+money(inv.reduce((s,i)=>s+(+i.total||0),0))+'</td></tr>'}),empty("Noch keine Kunden","Lege deinen ersten Kunden an. Projekte, Angebote und Rechnungen kannst du anschließend direkt zuordnen.","create-customer","Kunde hinzufügen","♙"));
    return head("Kunden","Alle Kunden und ihre Projekte zentral verwalten.","create-customer","Neuer Kunde")+'<section class="card">'+searchToolbar("Kunden suchen…","customers")+table+'</section>';
  }
  function offerTotal(o) { return (+o.itemsTotal||0)*(1-(+o.discount||0)/100)*(1+(+o.vatRate||db.company.vatRate||19)/100); }
  function invoiceStatus(i) { return i.status!=="Bezahlt"&&i.status!=="Entwurf"&&i.dueDate&&i.dueDate<today()?"Überfällig":i.status; }
  function docSplit(type) {
    const isOffer=type==="offers",list=matches(db[type],type,x=>[x.number,cname(x.customerId),pname(x.projectId),x.status].join(" ").toLowerCase(),x=>x.status),chosen=byId(type,selected[type])||list[0];if(chosen)selected[type]=chosen.id;
    const title=isOffer?"Angebot":"Rechnung",total=chosen?(+chosen.total||offerTotal(chosen)):0;
    const rows=rowsTable([isOffer?"Angebotsnummer":"Rechnungsnummer","Kunde","Projekt","Datum","Betrag","Status"],list.map(x=>'<tr data-action="select-record" data-type="'+type+'" data-id="'+x.id+'"><td><strong>'+esc(x.number||"Entwurf")+'</strong></td><td>'+esc(cname(x.customerId))+'</td><td>'+esc(pname(x.projectId))+'</td><td>'+date(x.date)+'</td><td>'+money(x.total||offerTotal(x))+'</td><td>'+badge(isOffer?x.status:invoiceStatus(x))+'</td></tr>'),empty("Noch keine "+(isOffer?"Angebote":"Rechnungen"),"Erstelle ein Dokument und verknüpfe es mit einem Kunden oder Projekt.","create-"+(isOffer?"offer":"invoice"),title+" erstellen","▤"));
    let panel=chosen?'<div class="detail-header"><div><h3>'+title+' '+esc(chosen.number||"Entwurf")+'</h3><p>'+esc(cname(chosen.customerId))+' · '+esc(pname(chosen.projectId))+'</p></div>'+badge(isOffer?chosen.status:invoiceStatus(chosen))+'</div><div class="item-list" style="margin-top:10px">'+(chosen.items||[]).map(it=>'<div class="item-row"><div><strong>'+esc(it.description)+'</strong><small>'+esc(it.quantity)+' '+esc(it.unit||"Stk.")+' × '+money(it.price)+'</small></div><span>'+money((+it.quantity||0)*(+it.price||0))+'</span></div>').join("")+'</div><div class="divider"></div><div class="total-row"><span>Zwischensumme</span><strong>'+money(chosen.itemsTotal||0)+'</strong></div>'+(+chosen.discount?'<div class="total-row"><span>Rabatt</span><span>− '+esc(chosen.discount)+' %</span></div>':"")+'<div class="total-row"><span>MwSt. '+esc(chosen.vatRate||db.company.vatRate||19)+' %</span><span>'+money((+chosen.total||0)-((+chosen.itemsTotal||0)*(1-(+chosen.discount||0)/100)))+'</span></div><div class="total-row total"><span>Gesamtbetrag</span><strong>'+money(total)+'</strong></div><div class="detail-actions">'+btn("PDF / Drucken","print-record","",'data-type="'+type+'" data-id="'+chosen.id+'"')+btn("Bearbeiten","edit","",'data-type="'+type+'" data-id="'+chosen.id+'"')+(isOffer?btn("Als versendet markieren","send-record","",'data-type="'+type+'" data-id="'+chosen.id+'"')+btn("Annehmen","accept-offer","btn-primary",'data-id="'+chosen.id+'"'):btn("Als versendet markieren","send-record","",'data-type="'+type+'" data-id="'+chosen.id+'"')+btn("Zahlung verbuchen","pay-invoice","btn-primary",'data-id="'+chosen.id+'"')+btn("Mahnung vorbereiten","remind-invoice","",'data-id="'+chosen.id+'"'))+btn("Löschen","delete","btn-danger btn-sm",'data-type="'+type+'" data-id="'+chosen.id+'"')+(isOffer?btn("Auftrag erstellen","make-order","btn-primary btn-sm",'data-id="'+chosen.id+'"'):"")+'</div>':'<div class="empty-state"><div class="empty-icon">▤</div><h3>Dokument auswählen</h3><p>Wähle einen Eintrag aus der Liste oder erstelle ein neues Dokument.</p></div>';
    const stats=isOffer?stat("Entwürfe",db.offers.filter(x=>x.status==="Entwurf").length,"","▤","")+stat("Versendet",db.offers.filter(x=>x.status==="Versendet").length,"","➤","")+stat("Angenommen",db.offers.filter(x=>x.status==="Angenommen").length,"","✓","green"):stat("Offene Rechnungen",money(db.invoices.filter(x=>invoiceStatus(x)==="Offen").reduce((s,x)=>s+(+x.total||0),0)),db.invoices.filter(x=>invoiceStatus(x)==="Offen").length+" Rechnungen","▣","orange")+stat("Überfällig",money(db.invoices.filter(x=>invoiceStatus(x)==="Überfällig").reduce((s,x)=>s+(+x.total||0),0)),"Automatisch erkannt","◷","red")+stat("Bezahlt",money(db.invoices.filter(x=>x.status==="Bezahlt").reduce((s,x)=>s+(+x.total||0),0)),"","✓","green");
    return head(isOffer?"Angebote":"Rechnungen",isOffer?"Angebote erstellen, versenden und verfolgen.":"Rechnungen erstellen und Zahlungseingänge verfolgen.","create-"+type.slice(0,-1),isOffer?"Neues Angebot":"Neue Rechnung")+'<div class="stats-grid">'+stats+stat("Gesamtwert",money((db[type]||[]).reduce((s,x)=>s+(+x.total||offerTotal(x)),0)),"Aus gespeicherten Dokumenten","↗","")+'</div><div class="split-layout"><section class="card list-card">'+searchToolbar(isOffer?"Angebote suchen…":"Rechnungen suchen…",type,isOffer?["Entwurf","Versendet","Angenommen","Abgelehnt"]:["Entwurf","Offen","Überfällig","Bezahlt"])+rows+'</section><section class="card detail-card">'+panel+'</section></div>';
  }
  function offersPage(){return docSplit("offers");}
  function invoicesPage(){return docSplit("invoices");}
  function measurementArea(m){return (+m.length||0)*(+m.width||0);}
  function measurementsPage() {
    const list=matches(db.measurements,"measurements",m=>[pname(m.projectId),m.room,m.notes].join(" ").toLowerCase(),m=>m.status),rows=rowsTable(["Projekt","Raum","Datum","Bodenfläche","Status"],list.map(m=>'<tr data-action="select-record" data-type="measurements" data-id="'+m.id+'"><td>'+esc(pname(m.projectId))+'</td><td>'+esc(m.room)+'</td><td>'+date(m.date)+'</td><td>'+measurementArea(m).toFixed(2).replace(".",",")+' m²</td><td>'+badge(m.status||"Fertig")+'</td></tr>'),empty("Noch keine Aufmaße","Erfasse Raummaße digital und nutze sie anschließend für dein Angebot.","create-measurement","Neues Aufmaß","⌁"));
    const chosen=byId("measurements",selected.measurements)||list[0];if(chosen)selected.measurements=chosen.id;
    const panel=chosen?'<div class="detail-header"><div><h3>'+esc(pname(chosen.projectId))+' · '+esc(chosen.room)+'</h3><p>Erfasst am '+date(chosen.date)+'</p></div>'+badge(chosen.status||"Fertig")+'</div><div class="detail-grid mt-14">'+[["Länge",chosen.length+" m"],["Breite",chosen.width+" m"],["Höhe",chosen.height+" m"],["Fenster",chosen.windows||0],["Türen",chosen.doors||0],["Bodenfläche",measurementArea(chosen).toFixed(2)+" m²"],["Wandfläche",(2*((+chosen.length||0)+(+chosen.width||0))*(+chosen.height||0)).toFixed(2)+" m²"],["Deckenfläche",measurementArea(chosen).toFixed(2)+" m²"]].map(x=>'<div class="detail-item"><small>'+x[0]+'</small><strong>'+esc(x[1])+'</strong></div>').join("")+'</div><div class="detail-item mt-14"><small>Notizen</small><strong>'+esc(chosen.notes||"Keine Notizen")+'</strong></div><div class="detail-actions">'+btn("In Angebot übernehmen","measurement-to-offer","btn-primary",'data-id="'+chosen.id+'"')+btn("Bearbeiten","edit","",'data-type="measurements" data-id="'+chosen.id+'"')+btn("Löschen","delete","btn-danger btn-sm",'data-type="measurements" data-id="'+chosen.id+'"')+'</div>':'<div class="empty-state"><h3>Aufmaß auswählen</h3><p>Hier siehst du die Raummaße und berechneten Flächen.</p></div>';
    const attachmentHtml=chosen&&chosen.attachments&&chosen.attachments.length?'<div class="detail-item mt-14"><small>Fotos und Dateien</small><div class="attachment-list">'+chosen.attachments.map(f=>'<a class="attachment" href="'+esc(f.dataUrl)+'" download="'+esc(f.name)+'">'+(String(f.type).startsWith("image/")?'<img src="'+esc(f.dataUrl)+'" alt="'+esc(f.name)+'">':"📄")+'<span>'+esc(f.name)+'</span></a>').join("")+'</div></div>':"";
    return head("Aufmaß","Räume erfassen und Maße für Angebote verwenden.","create-measurement","Neues Aufmaß")+'<div class="split-layout"><section class="card list-card">'+searchToolbar("Aufmaße suchen…","measurements")+rows+'</section><section class="card detail-card">'+panel+attachmentHtml+'</section></div>';
  }
  function planningPage() {
    const f=filters.planning||{},view=f.view||"Woche",anchor=f.date||today(),anchorDate=new Date(anchor+"T12:00:00"),monday=new Date(anchorDate);
    monday.setDate(anchorDate.getDate()-((anchorDate.getDay()+6)%7));
    const dayKey=d=>{const x=new Date(d.getTime()-d.getTimezoneOffset()*60000);return x.toISOString().slice(0,10)};
    const days=Array.from({length:7},(_,i)=>{const d=new Date(monday);d.setDate(monday.getDate()+i);return {key:dayKey(d),label:new Intl.DateTimeFormat("de-DE",{weekday:"short",day:"2-digit",month:"2-digit"}).format(d)}});
    const all=db.appointments.filter(a=>(!f.employee||f.employee==="Alle Mitarbeiter"||a.employeeId===f.employee)&&(!f.project||f.project==="Alle Projekte"||a.projectId===f.project)).sort((a,b)=>(a.date+a.startTime).localeCompare(b.date+b.startTime));
    const list=view==="Woche"?all.filter(a=>days.some(d=>d.key===a.date)):view==="Tag"?all.filter(a=>a.date===anchor):f.date?all.filter(a=>a.date===anchor):all;
    const views=["Woche","Tag","Liste"],toolbar='<div class="toolbar"><select class="select" data-plan-filter="employee"><option value="Alle Mitarbeiter">Alle Mitarbeiter</option>'+db.employees.map(e=>'<option value="'+e.id+'" '+(f.employee===e.id?"selected":"")+'>'+esc(e.name)+'</option>').join("")+'</select><select class="select" data-plan-filter="project"><option value="Alle Projekte">Alle Projekte</option>'+db.projects.map(p=>'<option value="'+p.id+'" '+(f.project===p.id?"selected":"")+'>'+esc(p.name)+'</option>').join("")+'</select><input type="date" class="input" data-plan-filter="date" value="'+esc(f.date||"")+'"><span class="toolbar-spacer"></span>'+views.map(w=>'<button class="pill '+(view===w?"active":"")+'" data-action="plan-view" data-view="'+w+'">'+w+'</button>').join("")+'</div>';
    const card=a=>'<article class="appointment-card '+(/Montage|Abnahme/i.test(a.kind||"")?"orange":/Material|Liefer/i.test(a.kind||"")?"green":"")+'" draggable="true" data-id="'+a.id+'"><div class="time">'+esc(a.startTime||"–")+' – '+esc(a.endTime||"–")+'</div><strong>'+esc(a.title)+'</strong><small>'+esc(pname(a.projectId))+' · '+esc(ename(a.employeeId))+'</small><div class="detail-actions">'+btn("Bearbeiten","edit","btn-sm",'data-type="appointments" data-id="'+a.id+'"')+btn("Löschen","delete","btn-danger btn-sm",'data-type="appointments" data-id="'+a.id+'"')+'</div></article>';
    let content="";
    if(view==="Woche"&&list.length)content='<div class="planning-week">'+days.map(d=>'<section class="planning-day" data-date="'+d.key+'"><h4>'+d.label+'</h4>'+list.filter(a=>a.date===d.key).map(card).join("")+'</section>').join("")+'</div>';
    else if(view==="Tag"&&list.length)content='<div class="planning-list">'+list.map(a=>card(a).replace('class="time">','class="time">'+date(a.date)+' · ')).join("")+'</div>';
    else if(view==="Liste"&&list.length)content=rowsTable(["Datum","Zeit","Termin","Projekt","Mitarbeiter",""],list.map(a=>'<tr><td>'+date(a.date)+'</td><td>'+esc(a.startTime||"–")+' – '+esc(a.endTime||"–")+'</td><td>'+esc(a.title)+'</td><td>'+esc(pname(a.projectId))+'</td><td>'+esc(ename(a.employeeId))+'</td><td>'+btn("Bearbeiten","edit","btn-sm",'data-type="appointments" data-id="'+a.id+'"')+btn("Löschen","delete","btn-danger btn-sm",'data-type="appointments" data-id="'+a.id+'"')+'</td></tr>'));
    else content=empty("Keine Termine geplant","Lege einen Termin an und weise ihn einem Projekt und Mitarbeiter zu.","create-appointment","Termin erstellen","◷");
    return head("Planung","Termine, Baustellen und Mitarbeiter koordinieren.","create-appointment","Termin erstellen")+'<section class="card">'+toolbar+content+'</section>';
  }
  function elapsedTimer() { if(!db.timer)return 0;return (+db.timer.elapsed||0)+(db.timer.paused?0:Math.max(0,Math.floor((Date.now()-db.timer.startedAt)/1000))); }
  function timePage() {
    const t=db.timer,seconds=elapsedTimer(),h=String(Math.floor(seconds/3600)).padStart(2,"0"),m=String(Math.floor(seconds%3600/60)).padStart(2,"0"),s=String(seconds%60).padStart(2,"0");
    const timer='<section class="card timer-card"><span class="stat-icon" style="width:54px;height:54px;font-size:25px">◴</span><div><div id="timer-clock" class="timer-clock">'+h+':'+m+':'+s+'</div><div class="timer-label">'+(t?(t.paused?"Timer pausiert":"Zeiterfassung läuft"):"Noch kein Timer aktiv")+'</div><div class="timer-meta"><span>Projekt: '+esc(t?pname(t.projectId):"–")+'</span><span>Mitarbeiter: '+esc(t?ename(t.employeeId):"–")+'</span></div></div><div class="actions">'+(t?btn(t.paused?"Fortsetzen":"Pause","timer-pause",""):btn("Timer starten","timer-start","btn-primary"))+(t?btn("Stoppen","timer-stop","btn-danger"):"")+btn("＋ Manuell erfassen","create-timeEntry","")+'</div></section>';
    const entries=db.timeEntries.slice().sort((a,b)=>(b.date||"").localeCompare(a.date||"")).slice(0,20),total=entries.reduce((sum,x)=>sum+(+x.hours||0),0);
    const rows=rowsTable(["Datum","Mitarbeiter","Projekt","Aufgabe","Dauer",""],entries.map(x=>'<tr><td>'+date(x.date)+'</td><td>'+esc(ename(x.employeeId))+'</td><td>'+esc(pname(x.projectId))+'</td><td>'+esc(x.task||"–")+'</td><td>'+Number(x.hours||0).toFixed(2).replace(".",",")+' h</td><td>'+btn("Bearbeiten","edit","btn-sm",'data-type="timeEntries" data-id="'+x.id+'"')+btn("Löschen","delete","btn-danger btn-sm",'data-type="timeEntries" data-id="'+x.id+'"')+'</td></tr>'),empty("Noch keine Zeiten erfasst","Starte den Timer oder trage Arbeitszeiten manuell ein.","timer-start","Timer starten","◴"));
    return head("Zeiterfassung","Arbeitszeiten schnell erfassen und Projekten zuordnen.","create-timeEntry","Neue Zeit erfassen")+timer+'<div class="stats-grid">'+stat("Erfasste Stunden",total.toFixed(2).replace(".",",")+" h","In allen gespeicherten Zeitbuchungen","◴","")+stat("Zeitbuchungen",db.timeEntries.length,"Gesamt","▤","")+stat("Aktiver Timer",t?(t.paused?"Pausiert":"Läuft"):"Keiner",t?pname(t.projectId):"","◷","orange")+stat("Projekte",new Set(db.timeEntries.map(x=>x.projectId).filter(Boolean)).size,"Mit Zeitbuchungen","▱","green")+'</div><section class="card"><h3 class="card-title card-pad">Letzte Zeiteinträge</h3>'+rows+'</section>';
  }
  function employeesPage() {
    const list=matches(db.employees,"employees",e=>[e.name,e.role,e.email,e.phone].join(" ").toLowerCase());
    const table=rowsTable(["Name","Rolle","Projekte","Arbeitsstunden","Status",""],list.map(e=>'<tr data-action="open" data-type="employees" data-id="'+e.id+'"><td><div class="cell-main">'+esc(e.name)+'</div><div class="cell-sub">'+esc(e.email||"")+'</div></td><td>'+esc(e.role||"Monteur")+'</td><td>'+db.projects.filter(p=>p.employeeId===e.id).length+'</td><td>'+db.timeEntries.filter(x=>x.employeeId===e.id).reduce((s,x)=>s+(+x.hours||0),0).toFixed(2).replace(".",",")+' h</td><td>'+badge(e.active===false?"Deaktiviert":"Aktiv")+'</td><td>'+btn("Bearbeiten","edit","btn-sm",'data-type="employees" data-id="'+e.id+'"')+btn("Löschen","delete","btn-danger btn-sm",'data-type="employees" data-id="'+e.id+'"')+'</td></tr>'),empty("Noch keine Mitarbeiter","Füge dein Team hinzu, um Projekte, Termine und Arbeitszeiten zuzuweisen.","create-employee","Mitarbeiter hinzufügen","♧"));
    return head("Mitarbeiter","Verwalte dein Team und weise Aufgaben und Termine zu.","create-employee","Mitarbeiter hinzufügen")+'<section class="card">'+searchToolbar("Mitarbeiter suchen…","employees")+table+'</section>';
  }
  function analyticsPage() {
    const hours=db.timeEntries.reduce((s,x)=>s+(+x.hours||0),0),paid=db.invoices.filter(x=>x.status==="Bezahlt").reduce((s,x)=>s+(+x.total||0),0),open=db.invoices.filter(x=>x.status!=="Bezahlt"&&x.status!=="Entwurf").reduce((s,x)=>s+(+x.total||0),0),avg=db.projects.length?db.projects.reduce((s,p)=>s+(+p.value||0),0)/db.projects.length:0;
    const groups={};db.invoices.filter(x=>x.status==="Bezahlt").forEach(i=>{const k=(i.date||"").slice(0,7)||"Ohne Datum";groups[k]=(groups[k]||0)+(+i.total||0)});
    const keys=Object.keys(groups).sort().slice(-6),max=Math.max(1,...keys.map(k=>groups[k]));
    const chart=keys.length?'<div class="chart-bars">'+keys.map(k=>'<div class="chart-column"><div class="chart-bar" style="height:'+Math.max(5,groups[k]/max*125)+'px"></div><small>'+esc(k)+'</small><small>'+money(groups[k])+'</small></div>').join("")+'</div>':empty("Noch keine Umsätze","Nach verbuchten Zahlungen erscheint hier die Umsatzentwicklung.",null,null,"↗");
    const projectRows=db.projects.map(p=>'<tr data-action="open" data-type="projects" data-id="'+p.id+'"><td>'+esc(p.name)+'</td><td>'+money(p.value)+'</td><td>'+db.timeEntries.filter(x=>x.projectId===p.id).reduce((s,x)=>s+(+x.hours||0),0).toFixed(2).replace(".",",")+' h</td><td>'+badge(p.status)+'</td></tr>');
    const projectTable=rowsTable(["Projekt","Projektwert","Arbeitszeit","Status"],projectRows,empty("Keine Daten vorhanden","Lege Projekte und Zeiteinträge an, um sie hier auszuwerten.",null,null,"▥"));
    return head("Auswertungen","Kennzahlen und Entwicklungen aus deinen gespeicherten Daten.","export","Bericht exportieren")+'<div class="stats-grid five">'+stat("Umsatz",money(paid),"Bezahlte Rechnungen","↗","")+stat("Gewinn",money(0),"Noch keine Kosten hinterlegt","◷","green")+stat("Offene Rechnungen",money(open),"Offene und überfällige Beträge","▣","orange")+stat("Arbeitsstunden",hours.toFixed(2).replace(".",",")+" h","Aus Zeiteinträgen","◴","purple")+stat("Ø Projektwert",money(avg),"Über alle Projekte","▱","")+'</div><div class="two-col"><section class="card card-pad"><h3 class="card-title">Umsatzentwicklung</h3>'+chart+'</section><section class="card card-pad"><h3 class="card-title">Projektstunden</h3>'+(db.projects.length?'<div class="chart-bars">'+db.projects.slice(0,8).map(p=>{const n=db.timeEntries.filter(x=>x.projectId===p.id).reduce((s,x)=>s+(+x.hours||0),0);return '<div class="chart-column"><div class="chart-bar" style="height:'+Math.max(4,n/Math.max(1,hours)*120)+'px"></div><small>'+esc(p.name.slice(0,13))+'</small><small>'+n.toFixed(1)+' h</small></div>'}).join("")+'</div>':empty("Noch keine Projekte","Projektvergleiche erscheinen nach dem Erfassen deiner Baustellen.",null,null,"▱"))+'</section></div><section class="card mt-14"><h3 class="card-title card-pad">Projekte und gebuchte Stunden</h3>'+projectTable+'</section>';
  }
  const settingsSections=["Unternehmen","Mitarbeiter & Rechte","Benachrichtigungen","Rechnungen","Angebote","Dokumentvorlagen","Integrationen","Abonnement"];
  function settingsPage() {
    const tabs=settingsSections.map(s=>'<button class="'+(settingsTab===s?"active":"")+'" data-action="settings-tab" data-tab="'+esc(s)+'">'+esc(s)+'</button>').join("");let body="";
    if(settingsTab==="Unternehmen")body='<h3 class="card-title">Unternehmensdaten</h3><form id="settings-form" class="form-grid">'+fieldMarkup({name:"companyName",label:"Firmenname",value:db.company.name,required:true})+fieldMarkup({name:"address",label:"Adresse",value:db.company.address})+fieldMarkup({name:"phone",label:"Telefon",value:db.company.phone})+fieldMarkup({name:"email",label:"E-Mail",value:db.company.email,type:"email"})+fieldMarkup({name:"website",label:"Website",value:db.company.website})+fieldMarkup({name:"taxNumber",label:"Steuernummer",value:db.company.taxNumber})+fieldMarkup({name:"vatId",label:"USt-ID",value:db.company.vatId})+fieldMarkup({name:"vatRate",label:"MwSt. (%)",value:db.company.vatRate,type:"number"})+fieldMarkup({name:"paymentTerms",label:"Zahlungsziel (Tage)",value:db.company.paymentTerms,type:"number"})+fieldMarkup({name:"logoFile",label:"Firmenlogo (max. 2 MB)",type:"file",accept:"image/*",full:true})+(db.company.logoData?'<div class="form-field full"><small>Aktuelles Logo</small><img class="company-logo" src="'+esc(db.company.logoData)+'" alt="Firmenlogo"></div>':"")+'<div class="form-field full"><button class="btn btn-primary" type="submit">Änderungen speichern</button></div></form>';
    else if(settingsTab==="Mitarbeiter & Rechte")body='<h3 class="card-title">Mitarbeiter & Rechte</h3><p class="muted">Verwalte Rollen und den aktiven Zugang deines Teams.</p>'+btn("＋ Mitarbeiter hinzufügen","create-employee","btn-primary")+'<div class="item-list mt-14">'+db.employees.map(e=>'<div class="item-row"><div><strong>'+esc(e.name)+'</strong><small>'+esc(e.role||"Monteur")+'</small></div>'+badge(e.active===false?"Deaktiviert":"Aktiv")+'</div>').join("")+'</div>';
    else if(settingsTab==="Rechnungen"||settingsTab==="Angebote")body='<h3 class="card-title">'+settingsTab+'-Einstellungen</h3><form id="settings-form" class="form-grid">'+fieldMarkup({name:"vatRate",label:"Standard MwSt. (%)",value:db.company.vatRate,type:"number"})+fieldMarkup({name:"paymentTerms",label:"Zahlungsziel (Tage)",value:db.company.paymentTerms,type:"number"})+'<div class="form-field full"><button class="btn btn-primary" type="submit">Änderungen speichern</button></div></form>';
    else if(settingsTab==="Dokumentvorlagen")body='<h3 class="card-title">Dokumentvorlagen</h3><form id="settings-form" class="form-grid">'+fieldMarkup({name:"letterhead",label:"Briefkopf",value:db.company.letterhead,textarea:true,full:true})+fieldMarkup({name:"footer",label:"Fußzeile",value:db.company.footer,textarea:true,full:true})+fieldMarkup({name:"paymentTerms",label:"Zahlungsziel (Tage)",value:db.company.paymentTerms,type:"number"})+'<div class="form-field full"><button class="btn btn-primary" type="submit">Änderungen speichern</button></div></form>';
    else if(settingsTab==="Benachrichtigungen")body='<h3 class="card-title">Benachrichtigungen</h3><form id="settings-form" class="form-grid">'+fieldMarkup({name:"notifyOverdue",label:"Überfällige Rechnungen anzeigen",value:db.company.notifyOverdue,options:[{value:true,label:"Ein"},{value:false,label:"Aus"}]})+fieldMarkup({name:"notifyPlanning",label:"Planungshinweise anzeigen",value:db.company.notifyPlanning,options:[{value:true,label:"Ein"},{value:false,label:"Aus"}]})+'<div class="form-field full"><button class="btn btn-primary" type="submit">Änderungen speichern</button></div></form>';
    else if(settingsTab==="Integrationen")body='<h3 class="card-title">Integrationen</h3>'+empty("Noch keine Integrationen verbunden","Verbinde externe Dienste, sobald eine passende Integration für deinen Betrieb bereitsteht.",null,null,"⌁");
    else if(settingsTab==="Abonnement")body='<h3 class="card-title">Abonnement</h3><div class="info-banner">Lokaler Entwicklungsmodus · Es ist kein bezahltes Abonnement eingerichtet.</div>';
    else body='<h3 class="card-title">'+esc(settingsTab)+'</h3><div class="info-banner">Diese Einstellung ist für dein Unternehmen vorbereitet. Deine Stammdaten bleiben lokal in diesem Browser gespeichert.</div>';
    return head("Einstellungen","Verwalte dein Unternehmen und deine HandyBau-Einstellungen.",null,null)+'<div class="settings-layout"><nav class="card settings-nav">'+tabs+'</nav><section class="card settings-content">'+body+'</section></div>';
  }
  function fieldMarkup(f) {
    const val=esc(f.value==null?"":f.value),req=f.required?" required":"",type=f.type||"text";let input;
    if(f.options)input='<select class="select" name="'+esc(f.name)+'"'+req+'>'+f.options.map(x=>'<option value="'+esc(x.value)+'" '+(String(x.value)===String(f.value)?"selected":"")+'>'+esc(x.label)+'</option>').join("")+'</select>';
    else if(f.textarea)input='<textarea class="textarea" name="'+esc(f.name)+'"'+req+'>'+val+'</textarea>';
    else if(f.type==="file")input='<input class="input" name="'+esc(f.name)+'" type="file" '+(f.accept?'accept="'+esc(f.accept)+'"':"")+(f.multiple?" multiple":"")+'>';
    else input='<input class="input" name="'+esc(f.name)+'" type="'+type+'" value="'+val+'"'+(f.min!=null?' min="'+f.min+'"':"")+(f.step?' step="'+f.step+'"':"")+req+'>';
    return '<div class="form-field '+(f.full?"full":"")+'"><label>'+esc(f.label)+(f.required?' <span style="color:#d84a4a">*</span>':"")+'</label>'+input+'</div>';
  }
  function detailPage() { const obj=byId(detail.type,detail.id);if(!obj){detail=null;return ""}if(detail.type==="projects")return projectDetail(obj);if(detail.type==="customers")return customerDetail(obj);if(detail.type==="employees")return employeeDetail(obj);return ""; }
  function related(type,field,idValue) { return (db[type]||[]).filter(x=>x[field]===idValue); }
  function attachmentLink(x) { const f=x.attachments&&x.attachments[0];return f?'<a class="subtle-link" href="'+esc(f.dataUrl)+'" download="'+esc(f.name)+'">Datei öffnen</a>':""; }
  function relationList(type,field,idValue) {
    let list=related(type,field,idValue);
    if(type==="measurements"&&field==="customerId")list=db.measurements.filter(m=>{const p=byId("projects",m.projectId);return p&&p.customerId===idValue});
    if(!list.length)return '<p class="muted" style="font-size:12px">Noch keine Einträge.</p>';
    return '<div class="item-list">'+list.map(x=>'<div class="item-row"><div><button type="button" class="related-title" data-action="detail-related" data-type="'+type+'" data-id="'+x.id+'">'+esc(x.name||x.title||x.number||x.room||x.task||"Eintrag")+'</button><small>'+date(x.date||x.startDate||x.dueDate)+' · '+esc(x.status||"")+'</small></div><div class="actions">'+attachmentLink(x)+'<span>'+money(x.total||x.value||0)+'</span>'+btn("Löschen","delete","btn-danger btn-sm",'data-type="'+type+'" data-id="'+x.id+'"')+'</div></div>').join("")+'</div>';
  }
  function projectDetail(p) {
    const tabs=["Übersicht","Aufmaß","Angebote","Aufträge","Rechnungen","Aufgaben","Planung","Zeiten","Dokumente","Notizen"];let body="";
    if(detailTab==="Übersicht")body='<div class="detail-grid">'+[["Kunde",cname(p.customerId)],["Adresse",p.address||"–"],["Status",p.status],["Projektwert",money(p.value)],["Fortschritt",(+p.progress||0)+"%"],["Zeitraum",date(p.startDate)+" – "+date(p.endDate)],["Mitarbeiter",ename(p.employeeId)]].map(x=>'<div class="detail-item"><small>'+x[0]+'</small><strong>'+esc(x[1])+'</strong></div>').join("")+'</div><div class="detail-actions">'+btn("Projekt bearbeiten","edit","",'data-type="projects" data-id="'+p.id+'"')+btn(p.status==="Archiviert"?"Wiederherstellen":"Archivieren","archive-project","",'data-id="'+p.id+'"')+btn("Projekt löschen","delete","btn-danger",'data-type="projects" data-id="'+p.id+'"')+'</div>';
    else {
      const map={"Aufmaß":["measurements","projectId"],"Angebote":["offers","projectId"],"Aufträge":["orders","projectId"],"Rechnungen":["invoices","projectId"],"Aufgaben":["tasks","projectId"],"Planung":["appointments","projectId"],"Zeiten":["timeEntries","projectId"],"Dokumente":["documents","projectId"],"Notizen":["notes","projectId"]},pair=map[detailTab]||["notes","projectId"],items=related(pair[0],pair[1],p.id);
      body=relationList(pair[0],pair[1],p.id)+(detailTab==="Zeiten"?'<div class="info-banner mt-14">Gebuchte Zeit: '+items.reduce((s,x)=>s+(+x.hours||0),0).toFixed(2)+' h</div>':"")+'<div class="detail-actions">'+btn("＋ "+({"Aufmaß":"Aufmaß","Angebote":"Angebot","Rechnungen":"Rechnung","Planung":"Termin","Aufgaben":"Aufgabe","Notizen":"Notiz","Dokumente":"Dokument","Zeiten":"Zeiteintrag","Aufträge":"Angebot"}[detailTab]||"Eintrag")+" hinzufügen",createActionForTab(detailTab),"btn-primary")+'</div>';
    }
    return head("Projekt","Projektakte · "+esc(p.name),"","")+'<div class="card detail-panel"><div class="detail-header"><div><button class="btn btn-sm" data-action="back">← Projekte</button><h3 style="margin-top:10px">'+esc(p.name)+'</h3><p>'+esc(cname(p.customerId))+' · '+esc(p.address||"Adresse ergänzen")+'</p></div>'+badge(p.status)+'</div><div class="tabs">'+tabs.map(t=>'<button class="tab '+(detailTab===t?"active":"")+'" data-action="detail-tab" data-tab="'+t+'">'+t+'</button>').join("")+'</div><div class="detail-body">'+body+'</div></div>';
  }
  function customerDetail(c) {
    const tabs=["Übersicht","Projekte","Aufmaß","Angebote","Rechnungen","Dokumente","Notizen"];let body="";
    if(detailTab==="Übersicht")body='<div class="detail-grid">'+[["Kundentyp",c.type||"Privatkunde"],["Firma",c.company||"–"],["Telefon",c.phone||"–"],["E-Mail",c.email||"–"],["Adresse",c.address||"–"],["Notizen",c.notes||"–"]].map(x=>'<div class="detail-item"><small>'+x[0]+'</small><strong>'+esc(x[1])+'</strong></div>').join("")+'</div><div class="detail-actions">'+btn("Bearbeiten","edit","",'data-type="customers" data-id="'+c.id+'"')+btn("Kunden löschen","delete","btn-danger",'data-type="customers" data-id="'+c.id+'"')+'</div>';
    else {const map={"Projekte":["projects","customerId"],"Aufmaß":["measurements","customerId"],"Angebote":["offers","customerId"],"Rechnungen":["invoices","customerId"],"Dokumente":["documents","customerId"],"Notizen":["notes","customerId"]},pair=map[detailTab];body=relationList(pair[0],pair[1],c.id)+(detailTab==="Projekte"?'<div class="detail-actions">'+btn("＋ Projekt erstellen","create-project","btn-primary")+'</div>':"");}
    const projects=related("projects","customerId",c.id);
    return head("Kunde","Kundenakte · "+esc(c.name),"","")+'<div class="card detail-panel"><div class="detail-header"><div><button class="btn btn-sm" data-action="back">← Kunden</button><h3 style="margin-top:10px">'+esc(c.name)+'</h3><p>'+esc(c.company||c.type||"Privatkunde")+' · '+esc(c.email||"")+'</p></div><span class="status blue">'+projects.length+' Projekte</span></div><div class="tabs">'+tabs.map(t=>'<button class="tab '+(detailTab===t?"active":"")+'" data-action="detail-tab" data-tab="'+t+'">'+t+'</button>').join("")+'</div><div class="detail-body">'+body+'</div></div>';
  }
  function employeeDetail(e) {
    return head("Mitarbeiter","Teamakte · "+esc(e.name),"","")+'<div class="card detail-panel"><div class="detail-header"><div><button class="btn btn-sm" data-action="back">← Mitarbeiter</button><h3 style="margin-top:10px">'+esc(e.name)+'</h3><p>'+esc(e.role||"Monteur")+' · '+esc(e.email||"")+'</p></div>'+badge(e.active===false?"Deaktiviert":"Aktiv")+'</div><div class="detail-body"><div class="detail-grid">'+[["Telefon",e.phone||"–"],["E-Mail",e.email||"–"],["Rolle",e.role||"Monteur"],["Arbeitsstunden",db.timeEntries.filter(x=>x.employeeId===e.id).reduce((s,x)=>s+(+x.hours||0),0).toFixed(2)+" h"]].map(x=>'<div class="detail-item"><small>'+x[0]+'</small><strong>'+esc(x[1])+'</strong></div>').join("")+'</div><div class="detail-actions">'+btn("Bearbeiten","edit","",'data-type="employees" data-id="'+e.id+'"')+btn("Mitarbeiter löschen","delete","btn-danger",'data-type="employees" data-id="'+e.id+'"')+btn("Zeiterfassung öffnen","goto-time","")+'</div></div></div>';
  }
  function createActionForTab(t) { return {"Aufmaß":"create-measurement","Angebote":"create-offer","Rechnungen":"create-invoice","Aufgaben":"create-task","Planung":"create-appointment","Zeiten":"create-timeEntry","Dokumente":"create-document","Notizen":"create-note","Aufträge":"create-offer"}[t]||"create-note"; }
  const FORM_FIELDS={
    projects:[{name:"name",label:"Projektname",required:true},{name:"customerId",label:"Kunde",options:"customers"},{name:"address",label:"Baustellenadresse"},{name:"status",label:"Status",options:["Planung","In Arbeit","Abgeschlossen","Archiviert"]},{name:"progress",label:"Fortschritt (%)",type:"number",min:0,step:"1"},{name:"value",label:"Projektwert (€)",type:"number",min:0,step:"0.01"},{name:"startDate",label:"Startdatum",type:"date"},{name:"endDate",label:"Enddatum",type:"date"},{name:"employeeId",label:"Mitarbeiter",options:"employees"}],
    customers:[{name:"name",label:"Name",required:true},{name:"company",label:"Firma"},{name:"type",label:"Kundentyp",options:["Privatkunde","Geschäftskunde"]},{name:"phone",label:"Telefon"},{name:"email",label:"E-Mail",type:"email"},{name:"address",label:"Adresse",full:true},{name:"notes",label:"Notizen",textarea:true,full:true}],
    offers:[{name:"customerId",label:"Kunde",options:"customers",required:true},{name:"projectId",label:"Projekt",options:"projects"},{name:"date",label:"Datum",type:"date"},{name:"validUntil",label:"Gültig bis",type:"date"},{name:"status",label:"Status",options:["Entwurf","Versendet","Angenommen","Abgelehnt"]},{name:"discount",label:"Rabatt (%)",type:"number",min:0,step:"0.01"},{name:"vatRate",label:"MwSt. (%)",type:"number",min:0,step:"0.01"},{name:"itemsText",label:"Positionen (Beschreibung | Menge | Einheit | Einzelpreis)",textarea:true,full:true}],
    invoices:[{name:"customerId",label:"Kunde",options:"customers",required:true},{name:"projectId",label:"Projekt",options:"projects"},{name:"date",label:"Rechnungsdatum",type:"date"},{name:"dueDate",label:"Fällig am",type:"date"},{name:"status",label:"Status",options:["Entwurf","Offen","Bezahlt"]},{name:"vatRate",label:"MwSt. (%)",type:"number",min:0,step:"0.01"},{name:"itemsText",label:"Positionen (Beschreibung | Menge | Einheit | Einzelpreis)",textarea:true,full:true}],
    measurements:[{name:"projectId",label:"Projekt",options:"projects",required:true},{name:"room",label:"Raum",required:true},{name:"length",label:"Länge (m)",type:"number",min:0,step:"0.01",required:true},{name:"width",label:"Breite (m)",type:"number",min:0,step:"0.01",required:true},{name:"height",label:"Höhe (m)",type:"number",min:0,step:"0.01"},{name:"windows",label:"Fenster",type:"number",min:0,step:"1"},{name:"doors",label:"Türen",type:"number",min:0,step:"1"},{name:"attachments",label:"Fotos, Skizze oder Dateien (max. 2 MB)",type:"file",accept:"image/*,.pdf,.txt",multiple:true,full:true},{name:"notes",label:"Notizen",textarea:true,full:true}],
    appointments:[{name:"title",label:"Termin",required:true},{name:"projectId",label:"Projekt",options:"projects"},{name:"employeeId",label:"Mitarbeiter",options:"employees"},{name:"date",label:"Datum",type:"date",required:true},{name:"startTime",label:"Von",type:"time",required:true},{name:"endTime",label:"Bis",type:"time",required:true},{name:"kind",label:"Terminart",options:["Aufmaß","Montage / Abnahme","Lieferung / Material","Sonstiges"]}],
    employees:[{name:"name",label:"Name",required:true},{name:"role",label:"Rolle",options:["Administrator","Bauleiter","Monteur","Auszubildender"]},{name:"email",label:"E-Mail",type:"email"},{name:"phone",label:"Telefon"},{name:"active",label:"Status",options:[{value:true,label:"Aktiv"},{value:false,label:"Deaktiviert"}]}],
    timeEntries:[{name:"projectId",label:"Projekt",options:"projects",required:true},{name:"employeeId",label:"Mitarbeiter",options:"employees",required:true},{name:"date",label:"Datum",type:"date",required:true},{name:"task",label:"Aufgabe"},{name:"hours",label:"Dauer (Stunden)",type:"number",min:0,step:"0.01",required:true}],
    tasks:[{name:"title",label:"Aufgabe",required:true},{name:"projectId",label:"Projekt",options:"projects"},{name:"employeeId",label:"Mitarbeiter",options:"employees"},{name:"dueDate",label:"Fällig am",type:"date"},{name:"status",label:"Status",options:["Offen","In Arbeit","Erledigt"]}],
    documents:[{name:"name",label:"Dokumentname",required:true},{name:"projectId",label:"Projekt",options:"projects"},{name:"customerId",label:"Kunde",options:"customers"},{name:"attachments",label:"Datei (max. 2 MB)",type:"file",accept:"*/*",full:true}],
    notes:[{name:"title",label:"Titel",required:true},{name:"body",label:"Notiz",textarea:true,full:true},{name:"projectId",label:"Projekt",options:"projects"},{name:"customerId",label:"Kunde",options:"customers"}]
  };
  const LABELS={projects:"Projekt",customers:"Kunde",offers:"Angebot",invoices:"Rechnung",measurements:"Aufmaß",appointments:"Termin",employees:"Mitarbeiter",timeEntries:"Zeiteintrag",tasks:"Aufgabe",documents:"Dokument",notes:"Notiz"};
  function optionsFor(field) {
    if(field.options==="customers")return [{value:"",label:"Kunde auswählen"},...db.customers.map(x=>({value:x.id,label:x.name+(x.company?" · "+x.company:"")}))];
    if(field.options==="projects")return [{value:"",label:"Projekt auswählen"},...db.projects.map(x=>({value:x.id,label:x.name}))];
    if(field.options==="employees")return [{value:"",label:"Mitarbeiter auswählen"},...db.employees.filter(e=>e.active!==false).map(x=>({value:x.id,label:x.name}))];
    if(Array.isArray(field.options))return field.options.map(x=>typeof x==="object"?x:{value:x,label:x});return [];
  }
  function openForm(type,record,extra) {
    const fields=(FORM_FIELDS[type]||[]).map(f=>{
      let value=record?record[f.name]:"";
      if((type==="offers"||type==="invoices")&&f.name==="itemsText")value=(record&&record.items||[]).map(i=>[i.description,i.quantity,i.unit,i.price].join(" | ")).join("\n");
      if((type==="offers"||type==="invoices")&&f.name==="date"&&!value)value=today();
      if((type==="offers"||type==="invoices")&&f.name==="vatRate"&&value==="")value=db.company.vatRate||19;
      if(type==="projects"&&f.name==="status"&&!value)value="Planung";
      if(type==="measurements"&&f.name==="height"&&!value)value="2.5";
      if((type==="appointments"||type==="timeEntries")&&f.name==="date"&&!value)value=today();
      if(type==="employees"&&f.name==="active"&&record&&record.active===undefined)value=true;
      if(extra&&extra[f.name]!==undefined)value=extra[f.name];
      return fieldMarkup(Object.assign({},f,{value:value,options:f.options?optionsFor(f):null}));
    }).join("");
    const title=(record?"Bearbeiten: ":"Neuer ")+(LABELS[type]||"Eintrag");
    document.getElementById("modal-root").innerHTML='<div class="modal-backdrop" data-action="backdrop-close"><form class="modal" id="entity-form" data-type="'+type+'" data-id="'+(record?record.id:"")+'"><div class="modal-header"><div><h2>'+title+'</h2><p>Pflichtfelder sind mit * markiert.</p></div><button type="button" class="close-button" data-action="close-modal">×</button></div><div class="modal-body"><div class="form-grid">'+fields+'</div></div><div class="modal-footer">'+btn("Abbrechen","close-modal","")+'<button type="submit" class="btn btn-primary">Speichern</button></div></form></div>';
    const first=document.querySelector("#entity-form input:not([type=date]), #entity-form select");if(first)first.focus();
  }
  function parseItems(text) { return String(text||"").split(/\r?\n/).map(line=>line.trim()).filter(Boolean).map(line=>{const p=line.split("|").map(x=>x.trim());return {description:p[0]||"Position",quantity:Number(p[1])||1,unit:p[2]||"Stk.",price:Number(String(p[3]||"0").replace(",","."))||0};}); }
  function readUpload(file) { return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve({name:file.name,type:file.type,size:file.size,dataUrl:reader.result});reader.onerror=()=>reject(reader.error||new Error("Datei konnte nicht gelesen werden."));reader.readAsDataURL(file)}); }
  async function saveEntity(form) {
    const type=form.dataset.type,recordId=form.dataset.id,old=recordId?byId(type,recordId):null,data={},uploads=[];
    new FormData(form).forEach((value,key)=>{if(typeof File!=="undefined"&&value instanceof File){if(value.size)uploads.push(value)}else data[key]=value});
    if(uploads.length){
      if(uploads.reduce((sum,file)=>sum+file.size,0)>2*1024*1024){toast("Die ausgewählten Dateien sind zusammen größer als 2 MB.",true);return}
      try{data.attachments=[...(old&&old.attachments||[]),...await Promise.all(uploads.map(readUpload))]}catch(error){toast("Datei konnte nicht gespeichert werden.",true);return}
    }
    (FORM_FIELDS[type]||[]).forEach(f=>{if(f.type==="number"&&data[f.name]!==undefined)data[f.name]=Number(data[f.name]||0)});
    if(type==="employees")data.active=data.active==="true";
    if(type==="offers"||type==="invoices"){
      data.items=parseItems(data.itemsText);delete data.itemsText;data.itemsTotal=Math.round(data.items.reduce((s,x)=>s+x.quantity*x.price,0)*100)/100;data.total=Math.round(data.itemsTotal*(1-(+data.discount||0)/100)*(1+(+data.vatRate||0)/100)*100)/100;
      if(!data.number)data.number=(type==="offers"?"ANG-":"RE-")+new Date().getFullYear()+"-"+String((db[type].length||0)+1).padStart(4,"0");
      if(type==="invoices"&&!data.dueDate&&data.date){const d=new Date(data.date+"T12:00:00");d.setDate(d.getDate()+(+db.company.paymentTerms||14));data.dueDate=d.toISOString().slice(0,10)}
      if(type==="invoices"&&old&&old.status==="Bezahlt")data.status="Bezahlt";
    }
    if(type==="measurements"){data.date=old?old.date:today();data.status=old?old.status:"Fertig";data.bodenflaeche=Math.round((+data.length||0)*(+data.width||0)*100)/100}
    if(type==="projects"){data.progress=Math.max(0,Math.min(100,+data.progress||0));if(data.status==="Abgeschlossen")data.progress=100}
    if(type==="appointments"&&!data.kind)data.kind="Sonstiges";
    const saved=Object.assign({},old||{id:id(),createdAt:new Date().toISOString()},data,{companyId:db.company.id,updatedAt:new Date().toISOString()}),arr=db[type]||[];
    if(old){const i=arr.findIndex(x=>x.id===recordId);arr[i]=saved}else arr.unshift(saved);
    persist();document.getElementById("modal-root").innerHTML="";
    if(["projects","customers","employees"].includes(type)){detail={type:type,id:saved.id};detailTab="Übersicht"}
    if(["offers","invoices","measurements","employees"].includes(type))selected[type]=saved.id;
    toast(old?"Änderungen gespeichert.":(LABELS[type]||"Eintrag")+" erfolgreich erstellt.");render();
  }
  function confirmDelete(type,recordId) {
    const obj=byId(type,recordId);if(!obj)return;const name=obj.name||obj.title||obj.number||obj.room||LABELS[type],message=type==="projects"?"Das Projekt „"+name+"“ und seine zugehörigen Daten werden gelöscht. Diese Aktion kann nicht rückgängig gemacht werden.":"„"+name+"“ wird gelöscht. Diese Aktion kann nicht rückgängig gemacht werden.";
    document.getElementById("modal-root").innerHTML='<div class="modal-backdrop"><section class="modal"><div class="modal-header"><div><h2>'+esc(LABELS[type]||"Eintrag")+' löschen?</h2><p>'+esc(message)+'</p></div><button class="close-button" data-action="close-modal">×</button></div><div class="modal-footer">'+btn("Abbrechen","close-modal","")+btn("Löschen","confirm-delete","btn-danger btn-primary",'data-type="'+type+'" data-id="'+recordId+'"')+'</div></section></div>';
  }
  function removeEntity(type,recordId) {
    const obj=byId(type,recordId);if(!obj)return;
    if(type==="projects")["measurements","offers","orders","invoices","appointments","timeEntries","tasks","documents","notes"].forEach(t=>db[t]=db[t].filter(x=>x.projectId!==recordId));
    if(type==="customers"){
      db.projects.forEach(p=>{if(p.customerId===recordId)p.customerId=""});
      ["offers","invoices","documents","notes"].forEach(t=>db[t].forEach(x=>{if(x.customerId===recordId)x.customerId=""}));
    }
    if(type==="offers")db.orders=db.orders.filter(o=>o.offerId!==recordId);
    if(type==="employees"){
      db.projects.forEach(p=>{if(p.employeeId===recordId)p.employeeId=""});
      ["appointments","timeEntries","tasks"].forEach(t=>db[t].forEach(x=>{if(x.employeeId===recordId)x.employeeId=""}));
    }
    db[type]=db[type].filter(x=>x.id!==recordId);if(detail&&detail.id===recordId)detail=null;if(selected[type]===recordId)selected[type]=null;
    persist();document.getElementById("modal-root").innerHTML="";toast((LABELS[type]||"Eintrag")+" gelöscht.");render();
  }
  async function saveSettings(form) {
    const data={};new FormData(form).forEach((v,k)=>data[k]=v);
    const logo=data.logoFile;delete data.logoFile;
    if(typeof File!=="undefined"&&logo instanceof File&&logo.size){
      if(logo.size>2*1024*1024){toast("Das Logo darf höchstens 2 MB groß sein.",true);return}
      try{const item=await readUpload(logo);db.company.logoData=item.dataUrl;db.company.logoName=item.name}catch(error){toast("Logo konnte nicht gelesen werden.",true);return}
    }
    if(data.companyName!==undefined){if(!String(data.companyName).trim()){toast("Bitte gib einen Firmennamen ein.",true);return}db.company.name=String(data.companyName).trim()}
    ["address","phone","email","website","taxNumber","vatId","letterhead","footer"].forEach(k=>{if(data[k]!==undefined)db.company[k]=data[k]});["vatRate","paymentTerms"].forEach(k=>{if(data[k]!==undefined)db.company[k]=Number(data[k]||0)});
    ["notifyOverdue","notifyPlanning"].forEach(k=>{if(data[k]!==undefined)db.company[k]=data[k]==="true"});
    persist();toast("Einstellungen gespeichert.");render();
  }
  function printRecord(type,recordId) {
    const x=byId(type,recordId);if(!x)return;const lines=(x.items||[]).map(i=>'<tr><td>'+esc(i.description)+'</td><td>'+esc(i.quantity)+' '+esc(i.unit)+'</td><td>'+money(i.price)+'</td><td>'+money(i.quantity*i.price)+'</td></tr>').join("");
    const win=window.open("","_blank");if(!win){toast("Der Druckdialog wurde vom Browser blockiert.",true);return}
    win.document.write('<!doctype html><html lang="de"><meta charset="utf-8"><title>'+esc(x.number||"Dokument")+'</title><style>body{font:14px Arial,sans-serif;color:#17243f;margin:50px}h1{font-size:24px}table{width:100%;border-collapse:collapse;margin-top:30px}td,th{padding:12px;border-bottom:1px solid #ddd;text-align:left}.total{text-align:right;font-size:18px;margin-top:28px}</style><h1>'+esc(db.company.name)+'</h1><p>'+esc(db.company.address)+' · '+esc(db.company.email||"")+'</p><hr><h2>'+(type==="offers"?"Angebot":"Rechnung")+' '+esc(x.number||"")+'</h2><p>Für: '+esc(cname(x.customerId))+'<br>Projekt: '+esc(pname(x.projectId))+'<br>Datum: '+date(x.date)+'</p><table><thead><tr><th>Position</th><th>Menge</th><th>Einzelpreis</th><th>Gesamt</th></tr></thead><tbody>'+lines+'</tbody></table><div class="total">Gesamtbetrag: <strong>'+money(x.total||0)+'</strong></div><p style="margin-top:50px">'+esc(db.company.footer||"")+'</p><script>window.onload=function(){window.print()}<\/script></html>');win.document.close();
  }
  function updateTimer() {
    if(!db.timer)return;const el=document.getElementById("timer-clock");if(!el)return;const n=elapsedTimer();el.textContent=String(Math.floor(n/3600)).padStart(2,"0")+":"+String(Math.floor(n%3600/60)).padStart(2,"0")+":"+String(n%60).padStart(2,"0");
  }
  function stopTimer() {
    const t=db.timer;if(!t)return;const secs=elapsedTimer(),hours=Math.round(secs/36)/100;
    db.timeEntries.unshift({id:id(),companyId:db.company.id,projectId:t.projectId,employeeId:t.employeeId,date:t.date,task:t.task||"Arbeitszeit",hours:hours});db.timer=null;persist();toast("Zeit wurde dem Projekt gutgeschrieben.");render();
  }
  function showTimerForm() {
    const projectOpts=[{value:"",label:"Projekt auswählen"},...db.projects.map(x=>({value:x.id,label:x.name}))],employeeOpts=[{value:"",label:"Mitarbeiter auswählen"},...db.employees.filter(x=>x.active!==false).map(x=>({value:x.id,label:x.name}))];
    const fields=fieldMarkup({name:"projectId",label:"Projekt",required:true,options:projectOpts})+fieldMarkup({name:"employeeId",label:"Mitarbeiter",options:employeeOpts})+fieldMarkup({name:"task",label:"Aufgabe"});
    document.getElementById("modal-root").innerHTML='<div class="modal-backdrop"><form class="modal" id="timer-form"><div class="modal-header"><div><h2>Zeiterfassung starten</h2><p>Wähle das Projekt und optional den Mitarbeiter aus.</p></div><button type="button" class="close-button" data-action="close-modal">×</button></div><div class="modal-body"><div class="form-grid">'+fields+'</div></div><div class="modal-footer">'+btn("Abbrechen","close-modal","")+'<button class="btn btn-primary" type="submit">Timer starten</button></div></form></div>';
  }
  function exportCsv() {
    const lines=[["Projekt","Kunde","Status","Projektwert","Arbeitsstunden"].join(";"),...db.projects.map(p=>[p.name,cname(p.customerId),p.status,p.value,db.timeEntries.filter(t=>t.projectId===p.id).reduce((s,t)=>s+(+t.hours||0),0)].map(v=>'"'+String(v||"").replace(/"/g,'""')+'"').join(";"))];
    const blob=new Blob(["\ufeff"+lines.join("\n")],{type:"text/csv;charset=utf-8"}),url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download="handybau-auswertung.csv";a.click();URL.revokeObjectURL(url);toast("Auswertung exportiert.");
  }
  function actionClick(a,e) {
    const act=a.dataset.action,type=a.dataset.type,recordId=a.dataset.id;
    if(act==="profile-menu"){document.getElementById("profile-menu").classList.toggle("hidden");return}
    if(act==="profile-edit"){const name=localStorage.getItem("handybau.profile.name")||"Betriebsinhaber";document.getElementById("modal-root").innerHTML='<div class="modal-backdrop"><form class="modal" id="profile-form"><div class="modal-header"><div><h2>Benutzerprofil</h2><p>Der Name wird in deinem Browser gespeichert.</p></div><button type="button" class="close-button" data-action="close-modal">×</button></div><div class="modal-body"><div class="form-grid">'+fieldMarkup({name:"name",label:"Name",value:name,required:true})+'</div></div><div class="modal-footer">'+btn("Abbrechen","close-modal","")+'<button type="submit" class="btn btn-primary">Speichern</button></div></form></div>';return}
    if(act==="global-search"){const target=document.querySelector("#content input[data-search]");if(target)target.focus();else{page="projects";render();const i=document.querySelector("#content input[data-search]");if(i)i.focus()}return}
    if(act==="notifications"){toast(db.invoices.some(x=>invoiceStatus(x)==="Überfällig")?"Du hast überfällige Rechnungen.":"Keine neuen Benachrichtigungen.");return}
    if(act==="close-modal"){document.getElementById("modal-root").innerHTML="";return}
    if(act==="backdrop-close"&&a===e.target){document.getElementById("modal-root").innerHTML="";return}
    if(act==="back"){detail=null;detailTab="Übersicht";render();return}
    if(act==="detail-tab"){detailTab=a.dataset.tab;render();return}
    if(act==="settings-tab"){settingsTab=a.dataset.tab;render();return}
    const createMap={"create-project":"projects","create-customer":"customers","create-offer":"offers","create-invoice":"invoices","create-measurement":"measurements","create-appointment":"appointments","create-employee":"employees","create-timeEntry":"timeEntries","create-task":"tasks","create-document":"documents","create-note":"notes"};
    if(createMap[act]){let extra={};if(detail&&detail.type==="projects"){extra.projectId=detail.id;const project=byId("projects",detail.id);if(project)extra.customerId=project.customerId||""}if(detail&&detail.type==="customers")extra.customerId=detail.id;openForm(createMap[act],null,extra);return}
    if(act==="edit"){const x=byId(type,recordId);if(x)openForm(type,x);return}
    if(act==="delete"){confirmDelete(type,recordId);return}
    if(act==="confirm-delete"){removeEntity(type,recordId);return}
    if(act==="open"){detail={type:type,id:recordId};detailTab="Übersicht";render();return}
    if(act==="detail-related"){
      if(type==="projects"||type==="customers"||type==="employees"){detail={type:type,id:recordId};detailTab="Übersicht";render();return}
      if(["offers","invoices","measurements"].includes(type)){page=type;selected[type]=recordId;detail=null;render();return}
      if(type==="appointments"){page="planning";detail=null;render();return}
      if(type==="timeEntries"){page="time";detail=null;render();return}
      const item=byId(type,recordId);if(item&&FORM_FIELDS[type])openForm(type,item);return;
    }
    if(act==="select-record"){selected[type]=recordId;render();return}
    if(act==="archive-project"){const p=byId("projects",recordId);if(p){p.status=p.status==="Archiviert"?"Planung":"Archiviert";persist();toast(p.status==="Archiviert"?"Projekt archiviert.":"Projekt wiederhergestellt.");render()}return}
    if(act==="send-record"){const x=byId(type,recordId);if(x){x.status="Versendet";persist();toast("Versandstatus aktualisiert.");render()}return}
    if(act==="accept-offer"){const x=byId("offers",recordId);if(x){x.status="Angenommen";persist();toast("Angebot angenommen.");render()}return}
    if(act==="make-order"){const x=byId("offers",recordId);if(x){let project=byId("projects",x.projectId);if(!project){project={id:id(),companyId:db.company.id,name:"Auftrag "+(x.number||"aus Angebot"),customerId:x.customerId,status:"In Arbeit",progress:0,value:+x.total||0,startDate:today(),createdAt:new Date().toISOString()};db.projects.unshift(project);x.projectId=project.id}if(!db.orders.some(o=>o.offerId===x.id))db.orders.unshift({id:id(),companyId:db.company.id,offerId:x.id,projectId:project.id,customerId:x.customerId,name:x.number,status:"Beauftragt",date:today(),total:x.total});x.status="Angenommen";if(project.status==="Planung")project.status="In Arbeit";persist();toast("Auftrag aus Angebot erstellt.");render()}return}
    if(act==="pay-invoice"){const x=byId("invoices",recordId);if(x){x.status="Bezahlt";x.paidAt=today();persist();toast("Zahlung verbucht.");render()}return}
    if(act==="remind-invoice"){const x=byId("invoices",recordId);if(x)toast("Mahnung für "+(x.number||"Rechnung")+" vorbereitet.");return}
    if(act==="print-record"){printRecord(type,recordId);return}
    if(act==="measurement-to-offer"){const m=byId("measurements",recordId),p=m&&byId("projects",m.projectId);if(m)openForm("offers",null,{projectId:m.projectId,customerId:p?p.customerId:"",itemsText:m.room+" Bodenfläche | "+measurementArea(m).toFixed(2)+" | m² | 0",date:today()});return}
    if(act==="plan-view"){filters.planning=Object.assign({},filters.planning,{view:a.dataset.view});render();return}
    if(act==="timer-start"){if(db.timer){toast("Es läuft bereits ein Timer.");return}if(!db.projects.length){toast("Lege zuerst ein Projekt an.",true);return}showTimerForm();return}
    if(act==="timer-pause"){if(db.timer){if(db.timer.paused){db.timer.startedAt=Date.now();db.timer.paused=false}else{db.timer.elapsed=elapsedTimer();db.timer.paused=true}persist();render()}return}
    if(act==="timer-stop"){stopTimer();return}
    if(act==="goto-time"){detail=null;page="time";render();return}
    if(act==="export")exportCsv();
  }
  document.addEventListener("click",function(e){
    const nav=e.target.closest("[data-nav]");
    if(nav){e.preventDefault();detail=null;page=nav.dataset.nav;const menu=document.getElementById("profile-menu");if(menu)menu.classList.add("hidden");render();return}
    const a=e.target.closest("[data-action]");if(a){actionClick(a,e);return}
    if(e.target.id==="modal-root")document.getElementById("modal-root").innerHTML="";
  });
  document.addEventListener("submit",function(e){
    if(e.target.id==="entity-form"){e.preventDefault();if(e.target.reportValidity())return saveEntity(e.target);return}
    if(e.target.id==="settings-form"){e.preventDefault();if(e.target.reportValidity())saveSettings(e.target);return}
    if(e.target.id==="profile-form"){
      e.preventDefault();if(!e.target.reportValidity())return;const name=String(new FormData(e.target).get("name")||"").trim();
      if(!name){toast("Bitte gib deinen Namen ein.",true);return}localStorage.setItem("handybau.profile.name",name);document.getElementById("modal-root").innerHTML="";toast("Profil gespeichert.");render();return;
    }
    if(e.target.id==="timer-form"){
      e.preventDefault();if(!e.target.reportValidity())return;const fd=new FormData(e.target);
      db.timer={projectId:fd.get("projectId"),employeeId:fd.get("employeeId")||"",task:fd.get("task")||"",startedAt:Date.now(),elapsed:0,paused:false,date:today()};persist();document.getElementById("modal-root").innerHTML="";toast("Zeiterfassung gestartet.");render();
    }
  });
  document.addEventListener("input",function(e){
    const el=e.target;if(!el.matches("[data-search]"))return;
    const key=el.dataset.search,pos=el.selectionStart;filters[key]=Object.assign({},filters[key],{q:el.value});render();
    const next=document.querySelector('[data-search="'+key+'"]');if(next){next.focus();next.setSelectionRange(pos,pos)}
  });
  document.addEventListener("change",function(e){
    const el=e.target;
    if(el.matches("[data-status-filter]")){const key=el.dataset.statusFilter;filters[key]=Object.assign({},filters[key],{status:el.value});render()}
    if(el.matches("[data-plan-filter]")){const key=el.dataset.planFilter;filters.planning=Object.assign({},filters.planning,{[el.dataset.planFilter]:el.value});render()}
  });
  document.addEventListener("dragstart",e=>{const card=e.target.closest(".appointment-card");if(card)e.dataTransfer.setData("text/plain",card.dataset.id)});
  document.addEventListener("dragover",e=>{if(e.target.closest(".planning-list,.planning-week"))e.preventDefault()});
  document.addEventListener("drop",e=>{
    if(!e.target.closest(".planning-list,.planning-week"))return;e.preventDefault();const dragged=e.dataTransfer.getData("text/plain"),target=e.target.closest(".appointment-card"),day=e.target.closest(".planning-day"),record=byId("appointments",dragged);
    if(record&&target&&target.dataset.id!==dragged){const other=byId("appointments",target.dataset.id),d=record.date,st=record.startTime,en=record.endTime;record.date=other.date;record.startTime=other.startTime;record.endTime=other.endTime;other.date=d;other.startTime=st;other.endTime=en;persist();toast("Termine verschoben.");render()}
    else if(record&&day&&record.date!==day.dataset.date){record.date=day.dataset.date;persist();toast("Termin verschoben.");render()}
  });
  window.addEventListener("storage",e=>{if(e.key===KEY){db=load();render()}});
  render();setInterval(updateTimer,1000);
})();
