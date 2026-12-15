const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const crypto = require("node:crypto");

const source = fs.readFileSync(require("node:path").join(__dirname, "app.js"), "utf8");
const KEY = "handybau.data.v1";

function makeHarness(previousStore) {
  const store = previousStore || new Map();
  const listeners = {};
  const elements = new Map();
  const getElement = id => {
    if (!elements.has(id)) elements.set(id, { id, innerHTML:"", textContent:"", children:[], appendChild(x){this.children.push(x)}, classList:{toggle(){},add(){},remove(){}}, focus(){}, setSelectionRange(){} });
    return elements.get(id);
  };
  const dot = { classList:{ toggle(){} } };
  const document = {
    getElementById:getElement,
    querySelectorAll:() => [],
    querySelector:selector => selector === ".notification-dot" ? dot : null,
    createElement:() => ({className:"",textContent:"",remove(){}}),
    addEventListener:(name,fn) => { listeners[name]=fn; }
  };
  class TestFormData {
    constructor(form){this.values=form.entries||{}}
    forEach(fn){Object.entries(this.values).forEach(([key,value])=>Array.isArray(value)?value.forEach(item=>fn(item,key)):fn(value,key))}
    get(key){return this.values[key] ?? null}
  }
  class TestFile { constructor(name,type,size){this.name=name;this.type=type;this.size=size} }
  class TestFileReader { readAsDataURL(file){this.result="data:"+file.type+";base64,AA==";this.onload()} }
  const localStorage = {getItem:key=>store.has(key)?store.get(key):null,setItem:(key,value)=>store.set(key,String(value)),removeItem:key=>store.delete(key)};
  const context = {document,window:{addEventListener:(name,fn)=>{listeners["window:"+name]=fn}},localStorage,FormData:TestFormData,File:TestFile,FileReader:TestFileReader,crypto:crypto.webcrypto,Intl,Date,Math,Set,JSON,Number,String,Object,Array,URL,Blob,console,setTimeout:()=>0,setInterval:()=>0};
  vm.runInNewContext(source,context,{filename:"app.js"});
  function click(action,data={}) {
    const target={id:"",closest(selector){return selector==="[data-action]"?{dataset:Object.assign({action},data)}:null}};
    listeners.click({target,preventDefault(){}});
  }
  function navigate(to) {
    const nav={dataset:{nav:to}};
    const target={closest(selector){return selector==="[data-nav]"?nav:null}};
    listeners.click({target,preventDefault(){}});
  }
  function submit(id,type,entries) {
    const form={id,dataset:{type,id:""},entries,reportValidity:()=>true};
    return listeners.submit({target:form,preventDefault(){},submitter:null});
  }
  function data(){return JSON.parse(store.get(KEY));}
  return {store,listeners,elements,getElement,click,navigate,submit,data,TestFile};
}

test("starts empty, links business records, calculates documents and persists changes", async () => {
  const app=makeHarness();
  assert.equal(app.store.has(KEY),false,"first render must not write demo records");
  assert.match(app.getElement("content").innerHTML,/Willkommen bei HandyBau/);
  assert.doesNotMatch(app.getElement("content").innerHTML,/Max Müller|Villa Schneider|24\.850/);

  app.click("create-customer");
  app.submit("entity-form","customers",{name:"Testkundin",company:"Musterbetrieb",type:"Privatkunde",email:"test@example.de"});
  let d=app.data();
  assert.equal(d.customers.length,1);
  const customer=d.customers[0];

  app.click("create-project");
  app.submit("entity-form","projects",{name:"Bodenarbeiten",customerId:customer.id,address:"Werkstraße 1",status:"Planung",progress:"0",value:"2400",employeeId:""});
  d=app.data();
  assert.equal(d.projects.length,1);
  const project=d.projects[0];
  assert.equal(project.customerId,customer.id);

  app.click("create-measurement");
  await app.submit("entity-form","measurements",{projectId:project.id,room:"Wohnraum",length:"5.4",width:"4.2",height:"2.5",windows:"2",doors:"1",attachments:[new app.TestFile("Skizze.png","image/png",128)],notes:"Parkett"});
  d=app.data();
  assert.equal(d.measurements[0].bodenflaeche,22.68);
  assert.equal(d.measurements[0].attachments[0].name,"Skizze.png");

  app.click("create-employee");
  app.submit("entity-form","employees",{name:"Monteur Test",role:"Monteur",email:"monteur@example.de",active:"true"});
  d=app.data();
  const employee=d.employees[0];
  app.click("create-appointment");
  app.submit("entity-form","appointments",{title:"Montage",projectId:project.id,employeeId:employee.id,date:"2026-12-16",startTime:"08:00",endTime:"11:00",kind:"Montage / Abnahme"});
  d=app.data();
  const appointment=d.appointments[0];
  const transfer={value:"",setData(_key,value){this.value=value},getData(){return this.value}};
  app.listeners.dragstart({target:{closest:s=>s===".appointment-card"?{dataset:{id:appointment.id}}:null},dataTransfer:transfer});
  app.listeners.drop({target:{closest:s=>s===".planning-list,.planning-week"?{}:s===".planning-day"?{dataset:{date:"2026-12-17"}}:null},dataTransfer:transfer,preventDefault(){}});
  assert.equal(app.data().appointments[0].date,"2026-12-17");

  app.click("create-offer");
  app.submit("entity-form","offers",{customerId:customer.id,projectId:project.id,date:"2026-12-15",validUntil:"2027-01-15",status:"Entwurf",discount:"0",vatRate:"19",itemsText:"Parkett verlegen | 10 | m² | 30"});
  d=app.data();
  const offer=d.offers[0];
  assert.equal(offer.itemsTotal,300);
  assert.equal(offer.total,357);
  app.click("make-order",{id:offer.id});
  d=app.data();
  assert.equal(d.orders.length,1);
  assert.equal(d.projects[0].status,"In Arbeit");

  app.click("create-invoice");
  app.submit("entity-form","invoices",{customerId:customer.id,projectId:project.id,date:"2026-12-15",dueDate:"2027-01-01",status:"Offen",vatRate:"19",itemsText:"Montage | 2 | Std. | 50"});
  d=app.data();
  const invoice=d.invoices[0];
  assert.equal(invoice.total,119);
  app.click("pay-invoice",{id:invoice.id});
  assert.equal(app.data().invoices[0].status,"Bezahlt");

  app.click("timer-start");
  app.submit("timer-form","",{projectId:project.id,employeeId:"",task:"Montage"});
  assert.ok(app.data().timer);
  app.click("timer-pause");
  assert.equal(app.data().timer.paused,true);
  app.click("timer-pause");
  let timed=app.data();
  timed.timer.startedAt=Date.now()-3600000;
  app.store.set(KEY,JSON.stringify(timed));
  app.listeners["window:storage"]({key:KEY});
  app.click("timer-stop");
  d=app.data();
  assert.equal(d.timer,null);
  assert.equal(d.timeEntries[0].hours,1);

  const afterReload=makeHarness(app.store);
  assert.equal(afterReload.data().customers[0].name,"Testkundin");
  afterReload.navigate("projects");
  assert.match(afterReload.getElement("content").innerHTML,/Bodenarbeiten/);
  const search={dataset:{search:"projects"},value:"kein Treffer",selectionStart:12,matches:s=>s==="[data-search]",focus(){},setSelectionRange(){}};
  afterReload.listeners.input({target:search});
  assert.match(afterReload.getElement("content").innerHTML,/Keine Projekte vorhanden/);

  afterReload.click("delete",{type:"projects",id:project.id});
  assert.match(afterReload.getElement("modal-root").innerHTML,/Diese Aktion kann nicht rückgängig gemacht werden/);
  afterReload.click("confirm-delete",{type:"projects",id:project.id});
  d=afterReload.data();
  assert.equal(d.projects.length,0);
  assert.equal(d.measurements.length,0);
  assert.equal(d.offers.length,0);
  assert.equal(d.invoices.length,0);
  assert.equal(d.timeEntries.length,0);
  assert.equal(d.appointments.length,0);
});

test("every navigation area renders without seeding records", () => {
  const app=makeHarness();
  const areas=["dashboard","projects","measurements","offers","invoices","planning","time","customers","employees","analytics","settings"];
  for(const area of areas){
    app.navigate(area);
    assert.ok(app.getElement("content").innerHTML.length>100,area+" should render useful empty content");
    assert.doesNotMatch(app.getElement("content").innerHTML,/Max Müller|Villa Schneider|24\.850/);
  }
  assert.equal(app.store.has(KEY),false,"viewing empty areas must not create demo data");
});
