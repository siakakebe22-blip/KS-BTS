const KEY="ks_btp_v1";
const CATEGORIES=["Maçonnerie","Électricité","Soudure","Peinture","Plomberie","Carrelage","Autre"];
const initial={company:"KS BTP",currency:"GNF",threshold:2,materials:[],sites:[],suppliers:[],purchases:[],purchaseOrders:[],movements:[],maintenance:[],documents:[]};
let db=load();
let currentPage="dashboard";
let userProfiles=[];
const $=s=>document.querySelector(s);
function load(){try{const data={...initial,...JSON.parse(localStorage.getItem(KEY)||"{}")};(data.materials||[]).forEach(m=>{if(!m.balances||typeof m.balances!=="object"){const key=m.location&&m.location!=="central"&&data.sites.some(x=>x.id===m.location)?m.location:"central";m.balances={[key]:Number(m.quantity)||0}}m.quantity=Object.values(m.balances).reduce((n,v)=>n+(Number(v)||0),0)});return data}catch{return {...initial}}}

const KS_ROLE_LABELS={admin:"Administrateur",director:"Directeur",finance_manager:"Responsable financier",storekeeper:"Magasinier",site_manager:"Chef de chantier"};
const KS_ACTION_ROLES={
 "add-purchase-order":["admin","finance_manager"],"confirm-purchase-order":["admin","finance_manager"],
 "approve-purchase-order":["admin","director"],"reject-purchase-order":["admin","director"],
 "receive-purchase-order":["admin","storekeeper"],
 "add-supplier-invoice":["admin","finance_manager"],"verify-supplier-invoice":["admin","finance_manager"],
 "approve-supplier-invoice":["admin","director"],"pay-supplier-invoice":["admin","finance_manager"],
 "export-supplier-finance":["admin","director","finance_manager"],
 "export-purchase-reconciliation":["admin","director","finance_manager"]
};
function ksCan(action){const role=window.ksCurrentUser?.role;const allowed=KS_ACTION_ROLES[action];return !allowed||allowed.includes(role)}
function ksRequire(action){if(ksCan(action))return true;alert("Accès refusé : votre rôle ("+(KS_ROLE_LABELS[window.ksCurrentUser?.role]||"non défini")+") ne permet pas cette opération.");return false}
function ksActor(){return window.ksCurrentUser?.displayName||window.ksCurrentUser?.email||"Compte non identifié"}
function save(){localStorage.setItem(KEY,JSON.stringify(db));}
function esc(v){return String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function money(v){return new Intl.NumberFormat("fr-FR",{maximumFractionDigits:2}).format(Number(v)||0)+" "+db.currency}
function date(v){return new Date(v).toLocaleDateString("fr-FR")}
function id(){return "K"+Date.now().toString(36).toUpperCase()+Math.random().toString(36).slice(2,5).toUpperCase()}
function stockAt(item,location){return Number(item.balances?.[location]||0)}
function averageCost(item){return Number(item.cump??item.averageCost??0)}
function stockValue(item,location){return stockAt(item,location)*averageCost(item)}
function totalStockValue(){return db.materials.reduce((sum,m)=>sum+m.quantity*averageCost(m),0)}
function receiveAtCump(item,quantity,unitPrice){const oldQty=Number(item.quantity)||0,oldCost=averageCost(item);if(oldQty===0)item.cump=unitPrice;else if(oldCost>0)item.cump=((oldQty*oldCost)+(quantity*unitPrice))/(oldQty+quantity);else item.cump=0;item.valuationStatus=averageCost(item)>0?"valorisé":"coût initial à renseigner";item.valuationUpdatedAt=new Date().toISOString();item.quantity=oldQty+quantity;return {previousAverage:oldCost,newAverage:averageCost(item),value:quantity*unitPrice,fullyValued:averageCost(item)>0}}
function setStock(item,location,quantity){item.balances=item.balances||{central:Number(item.quantity)||0};item.balances[location]=Math.max(0,Number(quantity)||0);item.quantity=Object.values(item.balances).reduce((n,v)=>n+(Number(v)||0),0)}
function totalStock(){return db.materials.reduce((s,m)=>s+Number(m.quantity||0),0)}
function locationName(key){return key==="central"?"Magasin central":(db.sites.find(s=>s.id===key)?.name||key)}
function locationOptions(){return '<option value="central">Magasin central</option>'+db.sites.map(s=>'<option value="'+esc(s.id)+'">'+esc(s.name)+'</option>').join("")}
function stockLocations(){return [{id:"central",name:"Magasin central"},...db.sites.map(s=>({id:s.id,name:s.name}))]}
function stockBreakdown(item){return stockLocations().map(l=>({id:l.id,name:l.name,quantity:stockAt(item,l.id)}))}
function lowStockEntries(){return db.materials.flatMap(m=>stockBreakdown(m).filter(x=>x.quantity>0&&x.quantity<=Number(m.threshold||db.threshold)).map(x=>({material:m,location:x.name,quantity:x.quantity})))} 
function breakdownHtml(item){return stockBreakdown(item).filter(x=>x.quantity>0).map(x=>'<div>'+esc(x.name)+' : <strong>'+x.quantity+' '+esc(item.unit)+'</strong></div>').join("")||'<span class="muted">Aucun stock réparti</span>'}
function go(page){currentPage=page;document.querySelectorAll(".nav-link").forEach(b=>b.classList.toggle("active",b.dataset.page===page));$("#pageTitle").textContent=({dashboard:"Tableau de bord",materials:"Gestion des matériels",sites:"Gestion des chantiers",movements:"Mouvements de stock",maintenance:"Maintenance",reports:"Rapports",settings:"Paramètres",documents:"Bons de stock",users:"Gestion des utilisateurs"})[page];render();$("#sidebar").classList.remove("open")}
function render(){const target=$("#pageContent");({dashboard:dashboard,materials:materialsPage,sites:sitesPage,suppliers:suppliersPage,purchaseOrders:purchaseOrdersPage,supplierInvoices:supplierInvoicesPage,supplierFinance:supplierFinancePage,purchaseReconciliation:purchaseReconciliationPage,movements:movementsPage,documents:documentsPage,maintenance:maintenancePage,reports:reportsPage,settings:settingsPage,users:usersPage}[currentPage]||dashboard)(target)}
function dashboard(el){
 const low=lowStockEntries();
 el.innerHTML=`<div class="welcome"><div><h2>Bienvenue dans KS BTP</h2><p>Suivez vos matériels du magasin central jusqu'aux chantiers.</p></div><div class="quick-actions"><button class="button primary" data-action="add-material">＋ Nouveau matériel</button><button class="button secondary" data-action="open-voucher" data-type="Sortie">Bon de sortie</button><button class="button secondary" data-action="open-voucher" data-type="Réception">Bon de réception</button><button class="button secondary" data-action="open-voucher" data-type="Retour">Bon de retour</button></div></div><div class="stats-grid"><article class="stat-card"><div class="stat-label">Matériels référencés</div><div class="stat-value">${db.materials.length}</div><div class="stat-note">Articles dans l'inventaire</div></article><article class="stat-card"><div class="stat-label">Stock total</div><div class="stat-value">${totalStock().toLocaleString("fr-FR")}</div><div class="stat-note">Toutes localisations confondues</div></article><article class="stat-card"><div class="stat-label">Chantiers actifs</div><div class="stat-value">${db.sites.filter(s=>s.status!=="Clôturé").length}</div><div class="stat-note">Sites suivis</div></article><article class="stat-card"><div class="stat-label">Alertes de stock</div><div class="stat-value">${low.length}</div><div class="stat-note">Stocks positifs sous le seuil minimum</div></article></div><div class="panel-grid"><section class="panel"><div class="panel-head"><h3>Alertes de stock par emplacement</h3><span class="tag ${low.length?"low":"good"}">${low.length} alerte(s)</span></div>${low.length?low.slice(0,8).map(x=>`<div class="list-row"><div><strong>${esc(x.material.name)}</strong><span class="muted">${esc(x.location)} · Seuil : ${x.material.threshold||db.threshold}</span></div><span class="tag low">${x.quantity} ${esc(x.material.unit)}</span></div>`).join(""):'<div class="empty-state">Aucune alerte de stock pour le moment.</div>'}</section><section class="panel"><h3>Derniers mouvements</h3>${db.movements.slice(-5).reverse().map(m=>`<div class="list-row"><div><strong>${esc(m.type)} · ${esc(m.materialName)}</strong><span class="muted">${esc(m.location)} · ${date(m.date)}</span></div><span class="kpi">${m.quantity}</span></div>`).join("")||'<div class="empty-state">Aucun mouvement enregistré.</div>'}</section></div>`;
}
function materialsPage(el){el.innerHTML=`<div class="welcome"><div><h2>Inventaire des matériels</h2><p>Référencez les équipements réutilisables et les consommables.</p></div><button class="button primary" data-action="add-material">＋ Ajouter un matériel</button></div><div class="toolbar"><input class="search" id="materialSearch" placeholder="Rechercher par nom ou référence…"><select class="select-filter" id="categoryFilter"><option value="">Toutes les catégories</option>${CATEGORIES.map(c=>`<option>${c}</option>`).join("")}</select></div><div class="table-wrap"><table><thead><tr><th>Référence</th><th>Désignation</th><th>Catégorie</th><th>Type</th><th>Stock total</th><th>Répartition par emplacement</th><th>Actions</th></tr></thead><tbody id="materialRows"></tbody></table></div>`;drawMaterials();$("#materialSearch").addEventListener("input",drawMaterials);$("#categoryFilter").addEventListener("change",drawMaterials)}
function drawMaterials(){
 const q=($("#materialSearch")?.value||"").toLowerCase(),cat=$("#categoryFilter")?.value||"";
 const rows=db.materials.filter(m=>(m.name+" "+m.ref).toLowerCase().includes(q)&&(!cat||m.category===cat));
 $("#materialRows").innerHTML=rows.map(m=>`<tr><td><strong>${esc(m.ref)}</strong></td><td>${esc(m.name)}</td><td>${esc(m.category)}</td><td>${m.type==="consumable"?"Consommable":"Réutilisable"}</td><td><span class="tag ${Number(m.quantity)<=Number(m.threshold)?"low":"good"}">${m.quantity} ${esc(m.unit)}</span></td><td>${breakdownHtml(m)}</td><td><div class="action-group"><button class="small-button" data-action="view-finance" data-id="${m.id}">Fiche financière</button><button class="small-button" data-action="edit-material" data-id="${m.id}">Modifier</button><button class="small-button" data-action="delete-material" data-id="${m.id}">Supprimer</button></div></td></tr>`).join("")||'<tr><td colspan="7" class="empty-state">Aucun matériel trouvé.</td></tr>';
}

function purchaseOrdersPage(el){
 db.purchaseOrders=db.purchaseOrders||[];
 const orders=db.purchaseOrders.slice().sort((a,b)=>new Date(b.createdAt)-new Date(a.createdAt));
 const pending=orders.filter(o=>["Brouillon","À approuver","Commandée","Partiellement reçue"].includes(o.status)).length;
 const remaining=orders.reduce((n,o)=>n+Math.max(0,Number(o.quantity||0)-Number(o.receivedQuantity||0))*Number(o.unitPrice||0),0);
 const rows=orders.map(o=>{const supplier=db.suppliers.find(s=>s.id===o.supplierId);let actions="";if(o.status==="Brouillon")actions+="<button class=\"small-button\" data-action=\"confirm-purchase-order\" data-id=\""+esc(o.id)+"\">Soumettre</button><button class=\"small-button\" data-action=\"cancel-purchase-order\" data-id=\""+esc(o.id)+"\">Annuler</button>";if(o.status==="À approuver")actions+="<button class=\"small-button\" data-action=\"approve-purchase-order\" data-id=\""+esc(o.id)+"\">Approuver</button><button class=\"small-button\" data-action=\"reject-purchase-order\" data-id=\""+esc(o.id)+"\">Refuser</button><button class=\"small-button\" data-action=\"cancel-purchase-order\" data-id=\""+esc(o.id)+"\">Retirer</button>";if(["Commandée","Partiellement reçue"].includes(o.status))actions+="<button class=\"small-button\" data-action=\"receive-purchase-order\" data-id=\""+esc(o.id)+"\">Réceptionner</button><button class=\"small-button\" data-action=\"cancel-purchase-order\" data-id=\""+esc(o.id)+"\">Annuler</button>";actions+="<button class=\"small-button\" data-action=\"view-purchase-order\" data-id=\""+esc(o.id)+"\">Détails</button>";return "<tr><td><strong>"+esc(o.ref)+"</strong></td><td>"+date(o.date)+"</td><td>"+esc(supplier?.name||o.supplierName||"—")+"</td><td>"+esc(o.materialName)+"</td><td>"+o.quantity+" "+esc(o.unit)+"</td><td>"+Number(o.receivedQuantity||0)+" "+esc(o.unit)+"</td><td>"+money(o.total)+"</td><td><span class=\"tag\">"+esc(o.status)+"</span></td><td><div class=\"action-group\">"+actions+"</div></td></tr>"}).join("");
 el.innerHTML="<div class=\"welcome\"><div><h2>Commandes fournisseurs</h2><p>Préparez les achats et suivez les réceptions, y compris partielles.</p></div><button class=\"button primary\" data-action=\"add-purchase-order\">＋ Nouvelle commande</button></div>"+
 "<div class=\"stats-grid\"><article class=\"stat-card\"><div class=\"stat-label\">Commandes</div><div class=\"stat-value\">"+orders.length+"</div></article><article class=\"stat-card\"><div class=\"stat-label\">En attente</div><div class=\"stat-value\">"+pending+"</div></article><article class=\"stat-card\"><div class=\"stat-label\">Montant commandé</div><div class=\"stat-value\">"+money(orders.reduce((n,o)=>n+Number(o.total||0),0))+"</div></article><article class=\"stat-card\"><div class=\"stat-label\">Reste à réceptionner</div><div class=\"stat-value\">"+money(remaining)+"</div></article></div>"+
 "<div class=\"panel\"><div class=\"table-wrap\"><table><thead><tr><th>N° commande</th><th>Date</th><th>Fournisseur</th><th>Matériel</th><th>Commandé</th><th>Reçu</th><th>Montant</th><th>Statut</th><th>Actions</th></tr></thead><tbody>"+(rows||"<tr><td colspan=\"9\" class=\"empty-state\">Aucune commande fournisseur enregistrée.</td></tr>")+"</tbody></table></div></div>";
}
function openPurchaseOrderForm(){
 db.suppliers=db.suppliers||[];if(!db.suppliers.some(s=>s.status!=="Inactif")){alert("Ajoutez d’abord un fournisseur actif.");return}if(!db.materials.length){alert("Ajoutez d’abord un matériel.");return}
 $("#purchaseOrderForm").reset();$("#poSupplier").innerHTML=db.suppliers.filter(s=>s.status!=="Inactif").map(s=>"<option value=\""+esc(s.id)+"\">"+esc(s.name)+"</option>").join("");
 $("#poMaterial").innerHTML=db.materials.map(m=>"<option value=\""+esc(m.id)+"\">"+esc(m.ref)+" — "+esc(m.name)+" ("+esc(m.unit)+")</option>").join("");$("#poDestination").innerHTML=locationOptions();$("#poDate").value=new Date().toISOString().slice(0,10);$("#poQuantity").value=1;$("#poUnitPrice").value="";updatePurchaseOrderTotal();$("#purchaseOrderDialog").showModal();
}
function updatePurchaseOrderTotal(){$("#poTotal").value=money(Number($("#poQuantity").value||0)*Number($("#poUnitPrice").value||0))}
function submitPurchaseOrder(e){
 if(!ksRequire("add-purchase-order"))return;
 e.preventDefault();db.purchaseOrders=db.purchaseOrders||[];const supplier=db.suppliers.find(s=>s.id===$("#poSupplier").value&&s.status!=="Inactif"),material=db.materials.find(m=>m.id===$("#poMaterial").value),quantity=Number($("#poQuantity").value),unitPrice=Number($("#poUnitPrice").value);
 if(!supplier||!material){alert("Sélectionnez un fournisseur actif et un matériel valide.");return}if(!Number.isFinite(quantity)||quantity<=0||!Number.isFinite(unitPrice)||unitPrice<=0){alert("La quantité et le prix unitaire doivent être supérieurs à zéro.");return}
 const order={id:id(),ref:"CMD-"+String(db.purchaseOrders.length+1).padStart(5,"0"),date:$("#poDate").value||new Date().toISOString().slice(0,10),expectedDate:$("#poExpectedDate").value||"",supplierId:supplier.id,supplierName:supplier.name,materialId:material.id,materialRef:material.ref,materialName:material.name,unit:material.unit,quantity:quantity,receivedQuantity:0,unitPrice:unitPrice,total:quantity*unitPrice,currency:db.currency,destination:$("#poDestination").value||"central",note:$("#poNote").value.trim(),status:"Brouillon",createdAt:new Date().toISOString(),updatedAt:new Date().toISOString(),receipts:[]};
 db.purchaseOrders.push(order);save();$("#purchaseOrderDialog").close();render();
}
function purchaseOrderAudit(o,action,actor,reason){o.approvalHistory=o.approvalHistory||[];o.approvalHistory.push({action,actor,reason:reason||"",date:new Date().toISOString()})}
function confirmPurchaseOrder(orderId){
 const o=db.purchaseOrders.find(x=>x.id===orderId);if(!o||o.status!=="Brouillon")return;
 if(!confirm("Transmettre la commande "+o.ref+" à l'approbation ?"))return;
 const actor=prompt("Nom de la personne qui soumet cette commande :");if(!actor?.trim()){alert("Le nom du demandeur est obligatoire.");return}
 o.status="À approuver";o.submittedBy=actor.trim();o.submittedAt=new Date().toISOString();o.updatedAt=new Date().toISOString();purchaseOrderAudit(o,"Soumise à approbation",actor.trim(),"");save();render();
}
function approvePurchaseOrder(orderId){
 const o=db.purchaseOrders.find(x=>x.id===orderId);if(!o||o.status!=="À approuver")return;
 const actor=ksActor();if(!actor){alert("Compte utilisateur non identifié.");return}
 const reason=prompt("Motif / référence de validation (facultatif) :")||"";
 if(!confirm("Approuver la commande "+o.ref+" pour "+money(o.total)+" ?"))return;
 o.status="Commandée";o.approvedBy=actor.trim();o.approvedAt=new Date().toISOString();o.approvalReason=reason.trim();o.confirmedAt=o.approvedAt;o.updatedAt=o.approvedAt;purchaseOrderAudit(o,"Approuvée",actor.trim(),reason.trim());save();render();
}
function rejectPurchaseOrder(orderId){
 const o=db.purchaseOrders.find(x=>x.id===orderId);if(!o||o.status!=="À approuver")return;
 const actor=ksActor();if(!actor){alert("Compte utilisateur non identifié.");return}
 const reason=prompt("Motif obligatoire du refus :");if(!reason?.trim()){alert("Le motif du refus est obligatoire.");return}
 if(!confirm("Refuser la commande "+o.ref+" ?"))return;
 o.status="Refusée";o.rejectedBy=actor.trim();o.rejectedAt=new Date().toISOString();o.rejectionReason=reason.trim();o.updatedAt=o.rejectedAt;purchaseOrderAudit(o,"Refusée",actor.trim(),reason.trim());save();render();
}
function cancelPurchaseOrder(orderId){const o=db.purchaseOrders.find(x=>x.id===orderId);if(!o||!["Brouillon","À approuver","Commandée"].includes(o.status))return;if(Number(o.receivedQuantity||0)>0){alert("Cette commande a déjà une réception partielle. Ne l’annulez pas automatiquement : traitez le reliquat avec le fournisseur.");return}if(!confirm("Annuler la commande "+o.ref+" ?"))return;o.status="Annulée";o.cancelledAt=new Date().toISOString();save();render()}
function openPurchaseOrderReceipt(orderId){const o=db.purchaseOrders.find(x=>x.id===orderId);if(!o||!["Commandée","Partiellement reçue"].includes(o.status))return;const rem=Number(o.quantity)-Number(o.receivedQuantity||0);if(rem<=0)return;$("#poReceiptId").value=o.id;$("#poReceiptHeading").textContent="Réception de "+o.ref+" — "+o.materialName;$("#poReceiptRemaining").value=rem+" "+o.unit;$("#poReceiptQuantity").max=rem;$("#poReceiptQuantity").value=rem;$("#poReceiptDate").value=new Date().toISOString().slice(0,10);$("#poReceiptInvoice").value="";$("#poReceiptDialog").showModal()}
function submitPurchaseOrderReceipt(e){
 if(!ksRequire("receive-purchase-order"))return;
 e.preventDefault();const o=db.purchaseOrders.find(x=>x.id===$("#poReceiptId").value);if(!o||!["Commandée","Partiellement reçue"].includes(o.status)){alert("Commande introuvable ou non réceptionnable.");return}
 const qty=Number($("#poReceiptQuantity").value),rem=Number(o.quantity)-Number(o.receivedQuantity||0);if(!Number.isFinite(qty)||qty<=0||qty>rem){alert("La quantité reçue doit être positive et ne pas dépasser le reliquat de "+rem+".");return}
 const m=db.materials.find(x=>x.id===o.materialId);if(!m){alert("Matériel introuvable. Aucune réception effectuée.");return}
 const loc=o.destination||"central",before=stockAt(m,loc),valuation=receiveAtCump(m,qty,Number(o.unitPrice));setStock(m,loc,before+qty);
 const r={id:id(),date:$("#poReceiptDate").value||new Date().toISOString().slice(0,10),quantity:qty,unitPrice:Number(o.unitPrice),total:qty*Number(o.unitPrice),invoice:$("#poReceiptInvoice").value.trim(),supplier:o.supplierName,supplierId:o.supplierId,materialId:m.id,materialName:m.name,materialRef:m.ref,currency:db.currency,storage:locationName(loc),purchaseOrderId:o.id,purchaseOrderRef:o.ref,previousCump:valuation.previousAverage,newCump:valuation.newAverage,stockValueAdded:valuation.value};
 m.purchaseHistory=m.purchaseHistory||[];m.purchaseHistory.push(r);db.purchases=db.purchases||[];db.purchases.push(r);
 db.movements.push({id:id(),date:new Date().toISOString(),type:"réception commande",materialId:m.id,materialName:m.name,quantity:qty,location:locationName(loc),locationId:loc,stockBefore:before,stockAfter:stockAt(m,loc),purchaseOrderId:o.id,purchaseOrderRef:o.ref,note:"Réception fournisseur — "+(r.invoice||"facture à renseigner")});
 db.documents=db.documents||[];db.documents.push({id:id(),ref:"BON-REC-"+String(db.documents.length+1).padStart(4,"0"),date:new Date().toISOString(),type:"Réception",operation:"réception_commande",materialId:m.id,materialRef:m.ref,materialName:m.name,category:m.category,quantity:qty,unit:m.unit,site:locationName(loc),source:o.supplierName,destination:locationName(loc),recipient:"",note:"Commande "+o.ref+" · Facture "+(r.invoice||"non renseignée"),stockBefore:before,stockAfter:stockAt(m,loc),purchaseOrderId:o.id,purchaseOrderRef:o.ref});
 o.receipts=o.receipts||[];o.receipts.push(r);o.receivedQuantity=Number(o.receivedQuantity||0)+qty;o.status=o.receivedQuantity>=Number(o.quantity)?"Réceptionnée":"Partiellement reçue";o.updatedAt=new Date().toISOString();save();$("#poReceiptDialog").close();render();
}
function showPurchaseOrder(orderId){const o=db.purchaseOrders.find(x=>x.id===orderId);if(!o)return;alert("Commande : "+o.ref+"\nFournisseur : "+o.supplierName+"\nMatériel : "+o.materialName+"\nCommandé : "+o.quantity+" "+o.unit+"\nReçu : "+Number(o.receivedQuantity||0)+" "+o.unit+"\nReliquat : "+(o.quantity-Number(o.receivedQuantity||0))+" "+o.unit+"\nPrix unitaire : "+money(o.unitPrice)+"\nTotal : "+money(o.total)+"\nStatut : "+o.status+"\nDate prévue : "+(o.expectedDate||"Non précisée"))}



function purchaseReconciliationPage(el){
 db.purchaseOrders=db.purchaseOrders||[];db.supplierInvoices=db.supplierInvoices||[];
 const linked=new Set(),items=db.purchaseOrders.map(o=>{
  const invoices=db.supplierInvoices.filter(i=>String(i.purchaseOrderRef||"").trim().toLowerCase()===String(o.ref||"").trim().toLowerCase());
  invoices.forEach(i=>linked.add(i.id));
  const invoiced=invoices.reduce((n,i)=>n+Number(i.amount||0),0);
  const receivedQty=Number(o.receivedQuantity||0),orderedQty=Number(o.quantity||0);
  const receivedValue=(o.receipts||[]).reduce((n,r)=>n+Number(r.total||0),0);
  const expectedValue=receivedQty*Number(o.unitPrice||0);
  const amountDiff=invoiced-receivedValue;
  const qtyDiff=orderedQty-receivedQty;
  const supplierMismatch=invoices.some(i=>i.supplierId!==o.supplierId);
  const priceMismatch=invoices.length>0&&Math.abs(amountDiff)>1;
  const status=supplierMismatch?"Fournisseur différent":invoices.length===0?"Facture non liée":priceMismatch?"Écart de montant":qtyDiff>0?"Réception incomplète":"À contrôler";
  return {o,invoices,invoiced,receivedQty,orderedQty,receivedValue,expectedValue,amountDiff,qtyDiff,supplierMismatch,priceMismatch,status};
 });
 const unmatched=db.supplierInvoices.filter(i=>!linked.has(i.id));
 const mismatch=items.filter(x=>x.supplierMismatch||x.priceMismatch||x.qtyDiff>0||x.invoices.length===0).length+unmatched.length;
 const rows=items.map(x=>{
  const status=x.supplierMismatch?"Fournisseur différent":x.invoices.length===0?"Facture non liée":x.priceMismatch?"Écart de montant":x.qtyDiff>0?"Réception incomplète":"Conforme";
  const cls=status==="Conforme"?"good":"low";
  return "<tr><td><strong>"+esc(x.o.ref)+"</strong></td><td>"+esc(x.o.supplierName)+"</td><td>"+esc(x.o.materialName)+"</td><td>"+x.orderedQty+" "+esc(x.o.unit)+"</td><td>"+x.receivedQty+" "+esc(x.o.unit)+"</td><td>"+x.invoices.length+"</td><td>"+money(x.receivedValue)+"</td><td>"+money(x.invoiced)+"</td><td>"+money(x.amountDiff)+"</td><td><span class='tag "+cls+"'>"+status+"</span></td></tr>";
 }).join("");
 const unlinkedRows=unmatched.map(i=>"<tr><td>"+esc(i.number)+"</td><td>"+esc(i.supplierName)+"</td><td>"+esc(i.purchaseOrderRef||"Non renseignée")+"</td><td>"+money(i.amount)+"</td><td>Référence commande absente ou inconnue</td></tr>").join("");
 el.innerHTML="<div class='welcome'><div><h2>Rapprochement achats</h2><p>Comparaison des commandes, quantités réceptionnées et factures fournisseurs.</p></div><button class='button primary' data-action='export-purchase-reconciliation'>Exporter le rapprochement</button></div>"+
 "<div class='stats-grid'><article class='stat-card'><div class='stat-label'>Commandes analysées</div><div class='stat-value'>"+items.length+"</div></article><article class='stat-card'><div class='stat-label'>Situations à contrôler</div><div class='stat-value'>"+mismatch+"</div></article><article class='stat-card'><div class='stat-label'>Montant réceptionné</div><div class='stat-value'>"+money(items.reduce((n,x)=>n+x.receivedValue,0))+"</div></article><article class='stat-card'><div class='stat-label'>Montant facturé lié</div><div class='stat-value'>"+money(items.reduce((n,x)=>n+x.invoiced,0))+"</div></article></div>"+
 "<div class='panel'><h3>Rapprochement par commande</h3><p class='muted'>Les factures sont associées par la référence de commande saisie sur leur fiche. Les écarts ne sont pas corrigés automatiquement.</p><div class='table-wrap'><table><thead><tr><th>Commande</th><th>Fournisseur</th><th>Matériel</th><th>Commandé</th><th>Reçu</th><th>Factures</th><th>Valeur reçue</th><th>Facturé</th><th>Écart</th><th>Contrôle</th></tr></thead><tbody>"+(rows||"<tr><td colspan='10'>Aucune commande à rapprocher.</td></tr>")+"</tbody></table></div></div>"+
 "<div class='panel'><h3>Factures non rapprochées</h3><div class='table-wrap'><table><thead><tr><th>Facture</th><th>Fournisseur</th><th>Référence commande</th><th>Montant</th><th>Observation</th></tr></thead><tbody>"+(unlinkedRows||"<tr><td colspan='5'>Toutes les factures sont associées à une commande connue.</td></tr>")+"</tbody></table></div></div>";
}
function exportPurchaseReconciliation(){
 const rows=[["Commande","Fournisseur","Matériel","Qté commandée","Qté reçue","Factures liées","Valeur réceptionnée","Montant facturé","Écart"]];
 (db.purchaseOrders||[]).forEach(o=>{const inv=(db.supplierInvoices||[]).filter(i=>String(i.purchaseOrderRef||"").trim().toLowerCase()===String(o.ref||"").trim().toLowerCase());const received=(o.receipts||[]).reduce((n,r)=>n+Number(r.total||0),0);const billed=inv.reduce((n,i)=>n+Number(i.amount||0),0);rows.push([o.ref,o.supplierName,o.materialName,o.quantity,o.receivedQuantity||0,inv.map(i=>i.number).join(", "),received,billed,billed-received])});
 const csv="\\uFEFF"+rows.map(r=>r.map(v=>'"'+String(v??"").replace(/"/g,'""')+'"').join(";")).join("\\n");download("ks-btp-rapprochement-achats.csv",csv,"text/csv;charset=utf-8");
}

function supplierFinancePage(el){
 db.supplierInvoices=db.supplierInvoices||[];db.supplierPayments=db.supplierPayments||[];
 const today=new Date();today.setHours(0,0,0,0);const soon=new Date(today);soon.setDate(soon.getDate()+30);
 const outstanding=db.supplierInvoices.filter(i=>Number(i.amount||0)>Number(i.paidAmount||0));
 const due=i=>Math.max(0,Number(i.amount||0)-Number(i.paidAmount||0));
 const overdue=outstanding.filter(i=>i.dueDate&&new Date(i.dueDate+"T00:00:00")<today);
 const upcoming=outstanding.filter(i=>i.dueDate&&new Date(i.dueDate+"T00:00:00")>=today&&new Date(i.dueDate+"T00:00:00")<=soon);
 const bySupplier=db.suppliers.map(s=>{const inv=outstanding.filter(i=>i.supplierId===s.id);return {s,amount:inv.reduce((n,i)=>n+due(i),0),count:inv.length}}).filter(x=>x.amount>0).sort((a,b)=>b.amount-a.amount);
 const recent=db.supplierPayments.slice().sort((a,b)=>new Date(b.date)-new Date(a.date)).slice(0,12);
 const sum=arr=>arr.reduce((n,i)=>n+due(i),0);
 el.innerHTML="<div class='welcome'><div><h2>Situation financière fournisseurs</h2><p>Dettes, échéances, retards et historique des règlements.</p></div><button class='button primary' data-action='export-supplier-finance'>Exporter l'état CSV</button></div>"+
 "<div class='stats-grid'><article class='stat-card'><div class='stat-label'>Dette fournisseurs</div><div class='stat-value'>"+money(sum(outstanding))+"</div><div class='stat-note'>Solde de toutes les factures ouvertes</div></article><article class='stat-card'><div class='stat-label'>Factures en retard</div><div class='stat-value'>"+overdue.length+"</div><div class='stat-note'>Montant : "+money(sum(overdue))+"</div></article><article class='stat-card'><div class='stat-label'>Échéances sous 30 jours</div><div class='stat-value'>"+upcoming.length+"</div><div class='stat-note'>Montant : "+money(sum(upcoming))+"</div></article><article class='stat-card'><div class='stat-label'>Règlements enregistrés</div><div class='stat-value'>"+db.supplierPayments.length+"</div><div class='stat-note'>Cumul : "+money(db.supplierPayments.reduce((n,p)=>n+Number(p.amount||0),0))+"</div></article></div>"+
 "<div class='panel'><h3>Dette par fournisseur</h3><div class='table-wrap'><table><thead><tr><th>Fournisseur</th><th>Factures ouvertes</th><th>Solde dû</th></tr></thead><tbody>"+(bySupplier.map(x=>"<tr><td>"+esc(x.s.name)+"</td><td>"+x.count+"</td><td><strong>"+money(x.amount)+"</strong></td></tr>").join("")||"<tr><td colspan='3'>Aucune dette fournisseur enregistrée.</td></tr>")+"</tbody></table></div></div>"+
 "<div class='panel'><h3>Factures en retard</h3><div class='table-wrap'><table><thead><tr><th>Facture</th><th>Fournisseur</th><th>Échéance</th><th>Retard (jours)</th><th>Solde</th></tr></thead><tbody>"+(overdue.map(i=>"<tr><td>"+esc(i.number)+"</td><td>"+esc(i.supplierName)+"</td><td>"+date(i.dueDate)+"</td><td>"+Math.floor((today-new Date(i.dueDate+"T00:00:00"))/86400000)+"</td><td>"+money(due(i))+"</td></tr>").join("")||"<tr><td colspan='5'>Aucune facture en retard.</td></tr>")+"</tbody></table></div></div>"+
 "<div class='panel'><h3>Échéances à venir (30 jours)</h3><div class='table-wrap'><table><thead><tr><th>Facture</th><th>Fournisseur</th><th>Échéance</th><th>Solde à payer</th></tr></thead><tbody>"+(upcoming.map(i=>"<tr><td>"+esc(i.number)+"</td><td>"+esc(i.supplierName)+"</td><td>"+date(i.dueDate)+"</td><td>"+money(due(i))+"</td></tr>").join("")||"<tr><td colspan='4'>Aucune échéance dans les 30 prochains jours.</td></tr>")+"</tbody></table></div></div>"+
 "<div class='panel'><h3>Derniers règlements</h3><div class='table-wrap'><table><thead><tr><th>Date</th><th>Fournisseur</th><th>Facture</th><th>Mode</th><th>Référence</th><th>Montant</th></tr></thead><tbody>"+(recent.map(p=>"<tr><td>"+date(p.date)+"</td><td>"+esc(p.supplierName)+"</td><td>"+esc(p.invoiceNumber)+"</td><td>"+esc(p.method)+"</td><td>"+esc(p.reference||"—")+"</td><td>"+money(p.amount)+"</td></tr>").join("")||"<tr><td colspan='6'>Aucun règlement enregistré.</td></tr>")+"</tbody></table></div></div>";
}
function exportSupplierFinance(){
 const invoices=db.supplierInvoices||[],payments=db.supplierPayments||[];
 const rows=[["Type","Fournisseur","Référence","Date","Échéance","Montant facture","Montant payé","Solde","Mode","Référence paiement"]];
 invoices.forEach(i=>rows.push(["Facture",i.supplierName,i.number,i.date,i.dueDate||"",i.amount,i.paidAmount||0,Math.max(0,Number(i.amount)-Number(i.paidAmount||0)),"",""]));
 payments.forEach(p=>rows.push(["Règlement",p.supplierName,p.invoiceNumber,p.date,"","",p.amount,"",p.method,p.reference||""]));
 const csv="\\uFEFF"+rows.map(r=>r.map(v=>'"'+String(v??"").replace(/"/g,'""')+'"').join(";")).join("\\n");
 download("ks-btp-situation-fournisseurs.csv",csv,"text/csv;charset=utf-8");
}

function supplierInvoicesPage(el){
 db.supplierInvoices=db.supplierInvoices||[];
 const rows=db.supplierInvoices.map(i=>{
  const due=Math.max(0,Number(i.amount||0)-Number(i.paidAmount||0));
  const overdue=due>0&&i.dueDate&&new Date(i.dueDate)<new Date(new Date().toDateString());
  const supplier=db.suppliers.find(s=>s.id===i.supplierId);
  const status=i.workflowStatus||"À vérifier";let workflow="";if(status==="À vérifier")workflow="<button class='small-button' data-action='verify-supplier-invoice' data-id='"+esc(i.id)+"'>Vérifier</button>";if(status==="Vérifiée")workflow="<button class='small-button' data-action='approve-supplier-invoice' data-id='"+esc(i.id)+"'>Approuver</button>";const pay=due>0&&status==="Approuvée"?"<button class='small-button' data-action='pay-supplier-invoice' data-id='"+esc(i.id)+"'>Paiement</button>":"";
  return "<tr><td>"+esc(i.number)+"</td><td>"+date(i.date)+"</td><td>"+esc(supplier?.name||i.supplierName)+"</td><td>"+money(i.amount)+"</td><td>"+money(i.paidAmount)+"</td><td>"+money(due)+"</td><td>"+(i.dueDate?date(i.dueDate):"—")+"</td><td>"+(due===0?"Payée":overdue?"En retard":status)+"</td><td>"+workflow+pay+" <button class='small-button' data-action='view-supplier-invoice' data-id='"+esc(i.id)+"'>Détails</button></td></tr>";
 }).join("");
 const total=db.supplierInvoices.reduce((n,i)=>n+Number(i.amount||0),0),paid=db.supplierInvoices.reduce((n,i)=>n+Number(i.paidAmount||0),0);
 el.innerHTML="<div class='welcome'><div><h2>Factures et règlements</h2><p>Suivi des factures, paiements partiels et soldes dus.</p></div><button class='button primary' data-action='add-supplier-invoice'>＋ Enregistrer une facture</button></div><div class='stats-grid'><article class='stat-card'><div class='stat-label'>Factures</div><div class='stat-value'>"+db.supplierInvoices.length+"</div></article><article class='stat-card'><div class='stat-label'>Total facturé</div><div class='stat-value'>"+money(total)+"</div></article><article class='stat-card'><div class='stat-label'>Total payé</div><div class='stat-value'>"+money(paid)+"</div></article><article class='stat-card'><div class='stat-label'>Solde dû</div><div class='stat-value'>"+money(total-paid)+"</div></article></div><div class='panel'><div class='table-wrap'><table><thead><tr><th>Facture</th><th>Date</th><th>Fournisseur</th><th>Montant</th><th>Payé</th><th>Reste dû</th><th>Échéance</th><th>Statut</th><th>Actions</th></tr></thead><tbody>"+(rows||"<tr><td colspan='9'>Aucune facture fournisseur.</td></tr>")+"</tbody></table></div></div>";
}
function openSupplierInvoiceForm(){
 if(!db.suppliers.some(s=>s.status!=="Inactif")){alert("Ajoutez d'abord un fournisseur actif.");return}
 $("#supplierInvoiceForm").reset();$("#siSupplier").innerHTML=db.suppliers.filter(s=>s.status!=="Inactif").map(s=>"<option value='"+esc(s.id)+"'>"+esc(s.name)+"</option>").join("");
 $("#siDate").value=new Date().toISOString().slice(0,10);$("#supplierInvoiceDialog").showModal();
}
function submitSupplierInvoice(e){
 if(!ksRequire("add-supplier-invoice"))return;
 e.preventDefault();db.supplierInvoices=db.supplierInvoices||[];
 const supplier=db.suppliers.find(s=>s.id===$("#siSupplier").value),number=$("#siNumber").value.trim(),amount=Number($("#siAmount").value);
 if(!supplier||!number||!Number.isFinite(amount)||amount<=0){alert("Fournisseur, numéro et montant valide obligatoires.");return}
 if(db.supplierInvoices.some(i=>i.supplierId===supplier.id&&i.number.toLowerCase()===number.toLowerCase())){alert("Cette facture existe déjà pour ce fournisseur.");return}
 db.supplierInvoices.push({id:id(),number,supplierId:supplier.id,supplierName:supplier.name,date:$("#siDate").value,dueDate:$("#siDueDate").value||"",amount,paidAmount:0,currency:db.currency,purchaseOrderRef:$("#siOrderRef").value.trim(),note:$("#siNote").value.trim(),payments:[],workflowStatus:"À vérifier",approvalHistory:[],createdAt:new Date().toISOString()});
 save();$("#supplierInvoiceDialog").close();render();
}

function invoiceAudit(i,action,actor,reason){i.approvalHistory=i.approvalHistory||[];i.approvalHistory.push({action,actor,reason:reason||"",date:new Date().toISOString()})}
function verifySupplierInvoice(invoiceId){
 const i=db.supplierInvoices.find(x=>x.id===invoiceId);if(!i||(i.workflowStatus||"À vérifier")!=="À vérifier")return;
 const actor=ksActor();if(!actor)return;
 const reason=prompt("Référence du contrôle / rapprochement :");if(!reason?.trim()){alert("Le motif de vérification est obligatoire.");return}
 if(!confirm("Valider le contrôle de la facture "+i.number+" ?"))return;
 i.workflowStatus="Vérifiée";i.verifiedBy=actor.trim();i.verifiedAt=new Date().toISOString();i.verificationNote=reason.trim();invoiceAudit(i,"Facture vérifiée",actor.trim(),reason.trim());save();render();
}
function approveSupplierInvoice(invoiceId){
 const i=db.supplierInvoices.find(x=>x.id===invoiceId);if(!i||i.workflowStatus!=="Vérifiée")return;
 const actor=ksActor();if(!actor?.trim())return;
 const reason=prompt("Motif obligatoire de l'approbation :");if(!reason?.trim()){alert("Le motif d'approbation est obligatoire.");return}
 if(!confirm("Approuver le paiement de "+money(i.amount)+" ?"))return;
 i.workflowStatus="Approuvée";i.approvedBy=actor.trim();i.approvedAt=new Date().toISOString();i.approvalNote=reason.trim();invoiceAudit(i,"Paiement approuvé",actor.trim(),reason.trim());save();render();
}
function openSupplierPayment(invoiceId){
 const i=db.supplierInvoices.find(x=>x.id===invoiceId);if(!i)return;if(i.workflowStatus!=="Approuvée"){alert("Paiement bloqué : facture à vérifier et à approuver.");return}const remaining=Number(i.amount)-Number(i.paidAmount||0);if(remaining<=0)return;
 $("#spInvoiceId").value=i.id;$("#spInvoiceLabel").value=i.number+" — "+i.supplierName;$("#spRemaining").value=money(remaining);$("#spAmount").max=remaining;$("#spAmount").value=remaining;$("#spDate").value=new Date().toISOString().slice(0,10);$("#supplierPaymentDialog").showModal();
}
function submitSupplierPayment(e){
 if(!ksRequire("pay-supplier-invoice"))return;
 e.preventDefault();const i=db.supplierInvoices.find(x=>x.id===$("#spInvoiceId").value);if(!i)return;
 if(i.workflowStatus!=="Approuvée"){alert("Paiement refusé : facture non approuvée.");return}const amount=Number($("#spAmount").value),remaining=Number(i.amount)-Number(i.paidAmount||0);
 if(!Number.isFinite(amount)||amount<=0||amount>remaining){alert("Le paiement doit être positif et inférieur ou égal au solde de "+money(remaining)+".");return}
 const p={id:id(),invoiceId:i.id,invoiceNumber:i.number,supplierId:i.supplierId,supplierName:i.supplierName,date:$("#spDate").value||new Date().toISOString().slice(0,10),amount,method:$("#spMethod").value,reference:$("#spReference").value.trim(),note:$("#spNote").value.trim(),createdAt:new Date().toISOString()};
 i.payments=i.payments||[];i.payments.push(p);i.paidAmount=Number(i.paidAmount||0)+amount;db.supplierPayments=db.supplierPayments||[];db.supplierPayments.push(p);save();$("#supplierPaymentDialog").close();render();
}
function showSupplierInvoice(invoiceId){
 const i=db.supplierInvoices.find(x=>x.id===invoiceId);if(!i)return;
 alert("Facture : "+i.number+"\nFournisseur : "+i.supplierName+"\nMontant : "+money(i.amount)+"\nPayé : "+money(i.paidAmount)+"\nReste dû : "+money(Number(i.amount)-Number(i.paidAmount||0))+"\nÉchéance : "+(i.dueDate||"Non précisée")+"\nCommande : "+(i.purchaseOrderRef||"Non liée")+"\nPaiements : "+(i.payments||[]).length);
}

function suppliersPage(el){
 db.suppliers=db.suppliers||[];db.purchases=db.purchases||[];
 const purchases=db.purchases;
 el.innerHTML=`<div class="welcome"><div><h2>Fournisseurs</h2><p>Répertoire des partenaires et suivi des achats associés.</p></div><button class="button primary" data-action="add-supplier">＋ Ajouter un fournisseur</button></div>
 <div class="stats-grid"><article class="stat-card"><div class="stat-label">Fournisseurs référencés</div><div class="stat-value">${db.suppliers.length}</div></article><article class="stat-card"><div class="stat-label">Fournisseurs actifs</div><div class="stat-value">${db.suppliers.filter(x=>x.status!=="Inactif").length}</div></article><article class="stat-card"><div class="stat-label">Achats enregistrés</div><div class="stat-value">${purchases.length}</div></article><article class="stat-card"><div class="stat-label">Montant cumulé des achats</div><div class="stat-value">${money(purchases.reduce((n,p)=>n+Number(p.total||0),0))}</div></article></div>
 <div class="panel"><div class="table-wrap"><table><thead><tr><th>Fournisseur</th><th>Contact</th><th>Téléphone</th><th>Adresse</th><th>Achats cumulés</th><th>Statut</th><th>Actions</th></tr></thead><tbody>${db.suppliers.map(s=>{const linked=purchases.filter(p=>p.supplierId===s.id);return `<tr><td><strong>${esc(s.name)}</strong><div class="muted">${esc(s.email||"")}</div></td><td>${esc(s.contact||"—")}</td><td>${esc(s.phone||"—")}</td><td>${esc(s.address||"—")}</td><td>${money(linked.reduce((n,p)=>n+Number(p.total||0),0))} <span class="muted">(${linked.length} achat(s))</span></td><td><span class="tag ${s.status==="Inactif"?"low":"good"}">${esc(s.status||"Actif")}</span></td><td><div class="action-group"><button class="small-button" data-action="edit-supplier" data-id="${s.id}">Modifier</button><button class="small-button" data-action="delete-supplier" data-id="${s.id}">Désactiver</button></div></td></tr>`}).join("")||'<tr><td colspan="7" class="empty-state">Aucun fournisseur enregistré. Ajoutez votre premier partenaire.</td></tr>'}</tbody></table></div></div>`;
}
function openSupplierForm(supplier){
 const form=$("#supplierForm");form.reset();$("#supplierId").value=supplier?.id||"";
 $("#supplierDialogTitle").textContent=supplier?"Modifier le fournisseur":"Ajouter un fournisseur";
 $("#supplierName").value=supplier?.name||"";$("#supplierContact").value=supplier?.contact||"";
 $("#supplierPhone").value=supplier?.phone||"";$("#supplierEmail").value=supplier?.email||"";
 $("#supplierAddress").value=supplier?.address||"";$("#supplierTaxId").value=supplier?.taxId||"";
 $("#supplierTerms").value=supplier?.paymentTerms||"";$("#supplierStatus").value=supplier?.status||"Actif";
 $("#supplierDialog").showModal();
}
function submitSupplier(e){
 e.preventDefault();db.suppliers=db.suppliers||[];
 const supplierId=$("#supplierId").value,name=$("#supplierName").value.trim();
 if(!name){alert("Le nom du fournisseur est obligatoire.");return}
 const duplicate=db.suppliers.find(s=>s.id!==supplierId&&s.name.trim().toLowerCase()===name.toLowerCase());
 if(duplicate){alert("Ce fournisseur existe déjà. Modifiez sa fiche au lieu de créer un doublon.");return}
 const old=db.suppliers.find(s=>s.id===supplierId);
 const record={id:old?.id||id(),name,contact:$("#supplierContact").value.trim(),phone:$("#supplierPhone").value.trim(),email:$("#supplierEmail").value.trim(),address:$("#supplierAddress").value.trim(),taxId:$("#supplierTaxId").value.trim(),paymentTerms:$("#supplierTerms").value.trim(),status:$("#supplierStatus").value,updatedAt:new Date().toISOString(),createdAt:old?.createdAt||new Date().toISOString()};
 if(old)Object.assign(old,record);else db.suppliers.push(record);
 save();$("#supplierDialog").close();render();
}
function findOrCreateSupplier(name){
 const clean=String(name||"").trim();if(!clean)return null;
 db.suppliers=db.suppliers||[];
 let supplier=db.suppliers.find(s=>s.name.trim().toLowerCase()===clean.toLowerCase());
 if(!supplier){supplier={id:id(),name:clean,contact:"",phone:"",email:"",address:"",taxId:"",paymentTerms:"",status:"Actif",createdAt:new Date().toISOString(),updatedAt:new Date().toISOString(),createdFromPurchase:true};db.suppliers.push(supplier)}
 return supplier;
}

function sitesPage(el){el.innerHTML=`<div class="welcome"><div><h2>Chantiers</h2><p>Enregistrez les lieux de stockage et de consommation.</p></div><button class="button primary" data-action="add-site">＋ Ajouter un chantier</button></div><div class="panel"><div class="table-wrap"><table><thead><tr><th>Chantier</th><th>Responsable</th><th>Adresse / zone</th><th>Statut</th><th>Actions</th></tr></thead><tbody>${db.sites.map(s=>`<tr><td><strong>${esc(s.name)}</strong></td><td>${esc(s.manager||"—")}</td><td>${esc(s.address||"—")}</td><td><span class="tag">${esc(s.status)}</span></td><td><button class="small-button" data-action="delete-site" data-id="${s.id}">Supprimer</button></td></tr>`).join("")||'<tr><td colspan="5" class="empty-state">Aucun chantier enregistré.</td></tr>'}</tbody></table></div></div>`}
function movementsPage(el){el.innerHTML=`<div class="welcome"><div><h2>Suivi des mouvements</h2><p>Enregistrez les entrées, sorties, transferts et consommations.</p></div><button class="button primary" data-action="add-movement">＋ Nouveau mouvement</button></div><div class="notice">Chaque mouvement enregistré modifie le stock local. Vérifiez le matériel, la quantité et le chantier avant validation. Cette première version ne gère pas encore les validations multi-utilisateurs.</div><div class="table-wrap"><table><thead><tr><th>Date</th><th>Type</th><th>Matériel</th><th>Quantité</th><th>Destination / origine</th><th>Note</th></tr></thead><tbody>${db.movements.slice().reverse().map(m=>`<tr><td>${date(m.date)}</td><td>${esc(m.type)}</td><td>${esc(m.materialName)}</td><td>${m.quantity}</td><td>${esc(m.location)}</td><td>${esc(m.note||"—")}</td></tr>`).join("")||'<tr><td colspan="6" class="empty-state">Aucun mouvement enregistré.</td></tr>'}</tbody></table></div>`}
function documentsPage(el){const docs=(db.documents||[]).slice().reverse();el.innerHTML=`<div class="welcome"><div><h2>Bons de stock</h2><p>Créer, imprimer et conserver les documents de circulation des matériels.</p></div></div><div class="stats-grid"><article class="stat-card"><div class="stat-label">Bons de sortie</div><div class="stat-value">${docs.filter(d=>d.type==="Sortie").length}</div></article><article class="stat-card"><div class="stat-label">Bons de réception</div><div class="stat-value">${docs.filter(d=>d.type==="Réception").length}</div></article><article class="stat-card"><div class="stat-label">Bons de retour</div><div class="stat-value">${docs.filter(d=>d.type==="Retour").length}</div></article><article class="stat-card"><div class="stat-label">Total des documents</div><div class="stat-value">${docs.length}</div></article></div><div class="panel"><h3>Créer un nouveau document</h3><div class="quick-actions"><button class="button primary" data-action="open-voucher" data-type="Sortie">＋ Bon de sortie</button><button class="button secondary" data-action="open-voucher" data-type="Réception">＋ Bon de réception</button><button class="button secondary" data-action="open-voucher" data-type="Retour">＋ Bon de retour</button></div></div><div class="panel" style="margin-top:16px"><h3>Historique des bons</h3><div class="table-wrap"><table><thead><tr><th>Référence</th><th>Date</th><th>Type</th><th>Matériel</th><th>Quantité</th><th>Chantier</th><th>Document</th></tr></thead><tbody>${docs.map(d=>`<tr><td><strong>${esc(d.ref)}</strong></td><td>${date(d.date)}</td><td>${esc(d.type)}</td><td>${esc(d.materialName)}</td><td>${d.quantity} ${esc(d.unit)}</td><td>${esc(d.site)}</td><td><button class="small-button" data-action="print-voucher" data-id="${d.id}">Imprimer</button></td></tr>`).join("")||'<tr><td colspan="7" class="empty-state">Aucun bon enregistré.</td></tr>'}</tbody></table></div></div>`}
function printVoucher(d){const w=window.open("","_blank");if(!w){alert("Autorisez les fenêtres contextuelles pour imprimer le bon.");return}w.document.write(`<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>${esc(d.ref)}</title><style>body{font:14px Arial,sans-serif;margin:40px;color:#172334}h1{text-align:center;color:#14243a}h2{text-align:center;color:#ef8b2c}table{width:100%;border-collapse:collapse;margin:28px 0}td,th{border:1px solid #888;padding:12px;text-align:left}.sign{display:flex;justify-content:space-between;margin-top:80px}.sign div{width:40%;border-top:1px solid #333;padding-top:10px;text-align:center}.meta{margin-top:25px;line-height:2}</style></head><body><h1>${esc(db.company||"KS BTP")}</h1><h2>BON DE ${esc(d.type.toUpperCase())}</h2><p style="text-align:center"><strong>${esc(d.ref)}</strong></p><div class="meta">Date : ${date(d.date)}<br>Chantier : ${esc(d.site)}<br>Responsable / bénéficiaire : ${esc(d.recipient||"—")}</div><table><thead><tr><th>Référence matériel</th><th>Désignation</th><th>Catégorie</th><th>Quantité</th><th>Unité</th></tr></thead><tbody><tr><td>${esc(d.materialRef)}</td><td>${esc(d.materialName)}</td><td>${esc(d.category)}</td><td>${d.quantity}</td><td>${esc(d.unit)}</td></tr></tbody></table><p>Observation : ${esc(d.note||"—")}</p>${d.purchase?`<p>Fournisseur : ${esc(d.purchase.supplier||"—")}<br>Date d’achat : ${esc(d.purchase.date)}<br>Facture : ${esc(d.purchase.invoice||"—")}<br>Prix unitaire : ${d.purchase.unitPrice} ${esc(d.purchase.currency)}<br>Montant total : ${d.purchase.total} ${esc(d.purchase.currency)}<br>Stockage : ${esc(d.purchase.storage)}</p>`:""}<div class="sign"><div>Magasinier<br><br>Signature</div><div>Responsable chantier / bénéficiaire<br><br>Signature</div></div><script>window.onload=()=>window.print()</script></body></html>`);w.document.close()}
function openVoucherForm(type){
  $("#voucherForm").reset();
  $("#voucherType").value=type;
  $("#voucherTitle").textContent="Créer un bon de "+type.toLowerCase();
  const isReceipt=type==="Réception";
  $("#receiptFields").hidden=!isReceipt;
  $("#standardVoucherFields").hidden=isReceipt;
  $("#standardVoucherExtra").hidden=isReceipt;
  $("#voucherExistingMaterial").innerHTML='<option value="">＋ Nouveau matériel à enregistrer</option>'+db.materials.map(m=>'<option value="'+esc(m.id)+'">'+esc(m.ref)+' — '+esc(m.name)+' (stock total : '+m.quantity+' '+esc(m.unit)+')</option>').join("");
  $("#voucherMaterial").innerHTML=db.materials.map(m=>'<option value="'+esc(m.id)+'">'+esc(m.ref)+' — '+esc(m.name)+' (magasin : '+stockAt(m,"central")+' '+esc(m.unit)+')</option>').join("");
  $("#voucherSite").innerHTML='<option value="">Choisir un chantier</option>'+db.sites.filter(s=>s.status!=="Clôturé").map(s=>'<option value="'+esc(s.id)+'">'+esc(s.name)+'</option>').join("");
  $("#receiptLocation").innerHTML=locationOptions();
  $("#voucherQuantity").value=1;
  const syncVoucherLimit=()=>{
    const selected=db.materials.find(x=>x.id===$("#voucherMaterial").value);
    const site=$("#voucherSite").value;
    const loc=type==="Retour"?site:"central";
    $("#voucherQuantity").max=type==="Sortie"||type==="Retour"?String(stockAt(selected||{} ,loc)): "";
  };
  $("#voucherMaterial").onchange=syncVoucherLimit;
  $("#voucherSite").onchange=syncVoucherLimit;
  syncVoucherLimit();
  $("#voucherSiteLabel").textContent=type==="Sortie"?"Chantier destinataire (transfert depuis le magasin)":"Chantier d'origine (retour vers le magasin)";
  $("#purchaseDate").value=new Date().toISOString().slice(0,10);
  $("#purchaseUnitPrice").value="";$("#purchaseTotal").value="";
  $("#voucherExistingMaterial").value="";
  $("#newReceiptMaterialFields").hidden=false;
  $("#receiptMaterialName").value="";$("#receiptCategory").value="Maçonnerie";
  $("#receiptType").value="equipment";$("#receiptUnit").value="pièce";
  $("#receiptThreshold").value=db.threshold;$("#receiptLocation").value="central";
  $("#purchaseSupplier").value="";$("#purchaseInvoice").value="";
  $("#voucherExistingMaterial").onchange=()=>{$("#newReceiptMaterialFields").hidden=!!$("#voucherExistingMaterial").value};
  const total=()=>{$("#purchaseTotal").value=(Number($("#voucherQuantity").value||0)*Number($("#purchaseUnitPrice").value||0)).toLocaleString("fr-FR",{maximumFractionDigits:2})};
  $("#voucherQuantity").oninput=total;$("#purchaseUnitPrice").oninput=total;
  $("#voucherDialog").showModal();
}
function closeVoucher(){ $("#voucherDialog").close() }
function submitVoucher(e){
  e.preventDefault();
  const type=$("#voucherType").value,quantity=Number($("#voucherQuantity").value);
  if(!Number.isFinite(quantity)||quantity<=0){alert("Saisissez une quantité strictement positive.");return}
  let m=null,purchase=null,source="central",destination="central",sourceBefore=0,sourceAfter=0,destinationBefore=0,destinationAfter=0;
  if(type==="Réception"){
    const existingId=$("#voucherExistingMaterial").value;
    if(existingId)m=db.materials.find(x=>x.id===existingId);
    else{
      const name=$("#receiptMaterialName").value.trim();
      if(!name){alert("Indiquez la désignation du matériel.");return}
      m={id:id(),ref:"MAT-"+String(db.materials.length+1).padStart(4,"0"),name,category:$("#receiptCategory").value,type:$("#receiptType").value,quantity:0,balances:{},unit:$("#receiptUnit").value.trim()||"pièce",threshold:Number($("#receiptThreshold").value)||0,location:"central",purchaseHistory:[]};
      db.materials.push(m);
    }
    destination=$("#receiptLocation").value||"central";
    const unitPrice=Number($("#purchaseUnitPrice").value||0);if(!Number.isFinite(unitPrice)||unitPrice<=0){alert("Le prix d’achat unitaire doit être renseigné pour calculer le CUMP.");return}
    const supplierName=$("#purchaseSupplier").value.trim();const supplierRecord=findOrCreateSupplier(supplierName);purchase={id:id(),date:$("#purchaseDate").value||new Date().toISOString().slice(0,10),supplier:supplierName,supplierId:supplierRecord?.id||null,invoice:$("#purchaseInvoice").value.trim(),quantity,unitPrice,total:quantity*unitPrice,currency:db.currency,storage:locationName(destination)};
    destinationBefore=stockAt(m,destination);const valuation=receiveAtCump(m,quantity,unitPrice);setStock(m,destination,destinationBefore+quantity);destinationAfter=stockAt(m,destination);purchase.previousCump=valuation.previousAverage;purchase.newCump=valuation.newAverage;purchase.stockValueAdded=valuation.value;
    m.location=destination;m.purchaseHistory=m.purchaseHistory||[];m.purchaseHistory.push(purchase);
    db.purchases=db.purchases||[];db.purchases.push({...purchase,materialId:m.id,materialName:m.name,materialRef:m.ref,category:m.category});
  }else{
    m=db.materials.find(x=>x.id===$("#voucherMaterial").value);
    if(!m){alert("Choisissez un matériel.");return}
    const site=$("#voucherSite").value;
    if(!site||!db.sites.some(x=>x.id===site)){alert("Choisissez un chantier valide.");return}
    if(type==="Sortie"){source="central";destination=site}
    else if(type==="Retour"){source=site;destination="central"}
    else{alert("Ce type de bon n'est pas disponible.");return}
    sourceBefore=stockAt(m,source);
    if(quantity>sourceBefore){alert("Stock insuffisant à "+locationName(source)+" : "+m.name+" dispose de "+sourceBefore+" "+m.unit+". Aucun bon n'a été créé.");return}
    destinationBefore=stockAt(m,destination);
    setStock(m,source,sourceBefore-quantity);
    setStock(m,destination,destinationBefore+quantity);
    sourceAfter=stockAt(m,source);destinationAfter=stockAt(m,destination);
  }
  db.documents=db.documents||[];
  const d={id:id(),ref:"BON-"+type.toUpperCase().slice(0,3)+"-"+String(db.documents.length+1).padStart(4,"0"),date:new Date().toISOString(),type,operation:type==="Sortie"?"transfert_sortant":type==="Retour"?"retour_magasin":"réception",materialId:m.id,materialRef:m.ref,materialName:m.name,category:m.category,quantity,unit:m.unit,site:locationName(type==="Réception"?destination:type==="Sortie"?destination:source),source:locationName(source),destination:locationName(destination),recipient:$("#voucherRecipient").value.trim(),note:$("#voucherNote").value.trim(),purchase,stockBefore:type==="Réception"?destinationBefore:sourceBefore,stockAfter:type==="Réception"?destinationAfter:sourceAfter,destinationStockBefore:destinationBefore,destinationStockAfter:destinationAfter,status:"validé"};
  if(type==="Réception"){d.supplier=purchase.supplier;d.invoice=purchase.invoice;d.purchaseDate=purchase.date;d.unitPrice=purchase.unitPrice;d.totalPurchase=purchase.total}
  db.documents.push(d);
  const base={documentId:d.id,documentRef:d.ref,date:d.date,materialId:m.id,materialName:m.name,quantity,note:"Document "+d.ref,status:"validé"};
  if(type==="Sortie"||type==="Retour"){
    db.movements.push({...base,id:id(),type:"transfert_sortant",location:locationName(source),source,destination,stockBefore:sourceBefore,stockAfter:sourceAfter});
    db.movements.push({...base,id:id(),type:"transfert_entrant",location:locationName(destination),source,destination,stockBefore:destinationBefore,stockAfter:destinationAfter});
  }else db.movements.push({...base,id:id(),type:"réception",location:locationName(destination),source:"fournisseur",destination,stockBefore:destinationBefore,stockAfter:destinationAfter,note:"Document "+d.ref+" · Fournisseur : "+purchase.supplier});
  save();closeVoucher();render();printVoucher(d);
}
function maintenancePage(el){el.innerHTML=`<div class="welcome"><div><h2>Maintenance et réparations</h2><p>Consignez les pannes, interventions et coûts de réparation.</p></div><button class="button primary" data-action="add-maintenance">＋ Déclarer une intervention</button></div><div class="table-wrap"><table><thead><tr><th>Date</th><th>Matériel</th><th>Problème / intervention</th><th>Coût</th><th>Statut</th></tr></thead><tbody>${db.maintenance.slice().reverse().map(m=>`<tr><td>${date(m.date)}</td><td>${esc(m.materialName)}</td><td>${esc(m.description)}</td><td>${money(m.cost)}</td><td><span class="tag">${esc(m.status)}</span></td></tr>`).join("")||'<tr><td colspan="5" class="empty-state">Aucune intervention enregistrée.</td></tr>'}</tbody></table></div>`}
function reportsPage(el){
 const locs=stockLocations();
 const distribution=locs.map(l=>({id:l.id,name:l.name,total:db.materials.reduce((sum,m)=>sum+stockAt(m,l.id),0),articles:db.materials.filter(m=>stockAt(m,l.id)>0).length,value:db.materials.reduce((sum,m)=>sum+stockValue(m,l.id),0)}));
 el.innerHTML=`<div class="welcome"><div><h2>Rapports et exports</h2><p>Consultez les données enregistrées sur cet appareil.</p></div><div class="quick-actions"><button class="button secondary" data-action="export-csv">Exporter matériels (CSV)</button><button class="button primary" data-action="backup">Sauvegarder les données</button></div></div><div class="stats-grid"><article class="stat-card"><div class="stat-label">Matériels</div><div class="stat-value">${db.materials.length}</div></article><article class="stat-card"><div class="stat-label">Chantiers</div><div class="stat-value">${db.sites.length}</div></article><article class="stat-card"><div class="stat-label">Mouvements</div><div class="stat-value">${db.movements.length}</div></article><article class="stat-card"><div class="stat-label">Interventions</div><div class="stat-value">${db.maintenance.length}</div></article></div><div class="panel"><h3>Stock par emplacement</h3><div class="table-wrap"><table><thead><tr><th>Emplacement</th><th>Quantité totale</th><th>Articles présents</th><th>Valeur estimée</th></tr></thead><tbody>${distribution.map(x=>`<tr><td>${esc(x.name)}</td><td><strong>${x.total}</strong></td><td>${x.articles}</td><td>${money(x.value)}</td></tr>`).join("")}</tbody></table></div></div><div class="panel" style="margin-top:15px"><h3>Valorisation du stock (CUMP)</h3><div class="stats-grid"><article class="stat-card"><div class="stat-label">Valeur totale estimée</div><div class="stat-value">${money(totalStockValue())}</div><div class="stat-note">Sur la base des coûts unitaires moyens connus</div></article></div><div class="table-wrap"><table><thead><tr><th>Matériel</th><th>Quantité</th><th>CUMP unitaire</th><th>Valeur du stock</th></tr></thead><tbody>${db.materials.map(m=>`<tr><td>${esc(m.name)}</td><td>${m.quantity} ${esc(m.unit)}</td><td>${averageCost(m)>0?money(averageCost(m)):"Non valorisé"}</td><td>${averageCost(m)>0?money(m.quantity*averageCost(m)):"—"}</td></tr>`).join("")}</tbody></table></div></div><div class="panel" style="margin-top:15px"><h3>Répartition par catégorie</h3><div class="category-list">${CATEGORIES.map(c=>`<span class="tag">${c} : ${db.materials.filter(m=>m.category===c).length}</span>`).join("")}</div></div><div class="panel" style="margin-top:15px"><h3>Restaurer une sauvegarde</h3><p class="muted">Le fichier JSON remplace les données locales actuelles. Faites une sauvegarde avant toute restauration.</p><input type="file" id="restoreFile" accept="application/json"></div>`;
}
async function usersPage(el){
  if(window.ksCurrentUser?.role!=="admin"){
    el.innerHTML='<div class="notice">Accès réservé à l’administrateur.</div>';
    return;
  }
  el.innerHTML=`<div class="welcome"><div><h2>Comptes du personnel</h2><p>Créez les accès individuels et gérez leur activation.</p></div></div>
  <section class="panel" style="margin-bottom:16px">
    <h3>＋ Créer un compte</h3>
    <form id="staffCreateForm" class="settings-grid">
      <label>Nom et prénom<input id="staffName" required maxlength="100" placeholder="Nom de l'employé"></label>
      <label>Adresse e-mail<input id="staffEmail" type="email" required placeholder="employe@exemple.com"></label>
      <label>Mot de passe provisoire<input id="staffPassword" type="password" required minlength="6" autocomplete="new-password" placeholder="Au moins 6 caractères"></label>
      <label>Rôle<select id="staffRole" required><option value="director">Directeur</option><option value="finance_manager">Responsable financier</option><option value="storekeeper">Magasinier</option><option value="site_manager">Chef de chantier</option><option value="admin">Administrateur</option></select></label>
      <div><button class="button primary" id="staffCreateButton" type="submit">Créer le compte</button></div>
    </form>
    <p class="muted" style="margin-top:12px">Communiquez le mot de passe provisoire à l'employé de manière privée. Il pourra ensuite le modifier via la procédure de réinitialisation.</p>
    <p id="staffMessage" class="login-message" role="status"></p>
  </section>
  <section class="panel">
    <div class="panel-head"><h3>Personnel enregistré</h3><button class="small-button" data-action="refresh-users">Actualiser</button></div>
    <div class="table-wrap"><table><thead><tr><th>Nom</th><th>E-mail</th><th>Rôle</th><th>État</th><th>Actions</th></tr></thead><tbody id="staffRows"><tr><td colspan="5">Chargement…</td></tr></tbody></table></div>
  </section>`;
  $("#staffCreateForm").addEventListener("submit",createStaffAccount);
  await loadStaffProfiles();
}
function roleLabel(role){
  return KS_ROLE_LABELS[role]||"Rôle inconnu";
}
async function loadStaffProfiles(){
  const rows=$("#staffRows");
  if(!rows)return;
  try{
    const snap=await window.ksFirebase.db.collection("users").get();
    userProfiles=snap.docs.map(doc=>({uid:doc.id,...doc.data()}));
    rows.innerHTML=userProfiles.map(u=>`<tr>
      <td><strong>${esc(u.displayName||"Sans nom")}</strong></td>
      <td>${esc(u.email||"—")}</td>
      <td>${esc(roleLabel(u.role))}</td>
      <td><span class="tag ${u.active===true?"good":"low"}">${u.active===true?"Actif":"Désactivé"}</span></td>
      <td><div class="action-group">
        <button class="small-button" data-action="toggle-user" data-id="${esc(u.uid)}" ${u.uid===window.ksCurrentUser?.uid?"disabled":""}>${u.active===true?"Désactiver":"Activer"}</button>
        <button class="small-button" data-action="reset-user-password" data-id="${esc(u.uid)}" data-email="${esc(u.email||"")}">Réinitialiser MDP</button>
      </div></td>
    </tr>`).join("")||'<tr><td colspan="5" class="empty-state">Aucun profil enregistré.</td></tr>';
  }catch(error){
    rows.innerHTML='<tr><td colspan="5" class="empty-state">Impossible de charger les comptes. Vérifiez les règles Firestore.</td></tr>';
  }
}
async function createStaffAccount(event){
  event.preventDefault();
  if(window.ksCurrentUser?.role!=="admin"){alert("Action réservée à l’administrateur.");return}
  const name=$("#staffName").value.trim(),email=$("#staffEmail").value.trim(),password=$("#staffPassword").value,role=$("#staffRole").value;
  const message=$("#staffMessage"),button=$("#staffCreateButton");
  if(!name||!email||password.length<6){message.textContent="Vérifiez les informations et utilisez un mot de passe d'au moins 6 caractères.";return}
  button.disabled=true;button.textContent="Création…";message.textContent="";
  let secondaryAuth=null,createdUid=null;
  try{
    const appName="ks-btp-account-creator";
    let secondaryApp;
    try{secondaryApp=firebase.app(appName)}catch(_){secondaryApp=firebase.initializeApp(firebase.app().options,appName)}
    secondaryAuth=secondaryApp.auth();
    const credential=await secondaryAuth.createUserWithEmailAndPassword(email,password);
    createdUid=credential.user.uid;
    await window.ksFirebase.db.collection("users").doc(createdUid).set({
      displayName:name,email,role,active:true,
      createdAt:firebase.firestore.FieldValue.serverTimestamp(),
      createdBy:window.ksCurrentUser.uid
    });
    await secondaryAuth.signOut();
    $("#staffCreateForm").reset();
    message.style.color="#18744e";
    message.textContent="Compte créé. L'employé peut maintenant se connecter.";
    await loadStaffProfiles();
  }catch(error){
    if(secondaryAuth){try{await secondaryAuth.signOut()}catch(_){}}
    message.style.color="#b33d3d";
    if(createdUid){
      message.textContent="Le compte d'authentification a été créé, mais son profil n'a pas pu être enregistré. Contactez l'administrateur avant toute nouvelle tentative.";
    }else{
      const messages={"auth/email-already-in-use":"Cette adresse e-mail possède déjà un compte.","auth/invalid-email":"Adresse e-mail invalide.","auth/weak-password":"Mot de passe trop faible.","auth/operation-not-allowed":"Activez la connexion par e-mail et mot de passe dans Firebase Authentication."};
      message.textContent=messages[error.code]||"Création impossible. Vérifiez la connexion et les paramètres Firebase.";
    }
  }finally{
    button.disabled=false;button.textContent="Créer le compte";
  }
}
async function toggleStaffAccount(uid){
  if(window.ksCurrentUser?.role!=="admin"||uid===window.ksCurrentUser.uid)return;
  const profile=userProfiles.find(u=>u.uid===uid);if(!profile)return;
  try{
    await window.ksFirebase.db.collection("users").doc(uid).update({active:profile.active!==true,updatedAt:firebase.firestore.FieldValue.serverTimestamp()});
    await loadStaffProfiles();
  }catch(error){alert("Impossible de modifier ce compte. Vérifiez les règles Firestore.");}
}
async function resetStaffPassword(uid){
  if(window.ksCurrentUser?.role!=="admin")return;
  const profile=userProfiles.find(u=>u.uid===uid);
  if(!profile?.email){alert("Aucune adresse e-mail enregistrée pour ce compte.");return}
  if(!confirm("Envoyer un lien de réinitialisation à "+profile.email+" ?"))return;
  try{await window.ksFirebase.auth.sendPasswordResetEmail(profile.email);alert("Lien de réinitialisation envoyé à "+profile.email+".")}
  catch(error){alert("Envoi impossible. Vérifiez l'adresse e-mail et les paramètres Firebase Authentication.");}
}

function settingsPage(el){el.innerHTML=`<div class="welcome"><div><h2>Paramètres de l'application</h2><p>Personnalisez les informations de base de KS BTP.</p></div><button class="button primary" data-action="save-settings">Enregistrer</button></div><div class="panel settings-grid"><label>Nom de l'entreprise<input id="companySetting" value="${esc(db.company)}"></label><label>Devise<select id="currencySetting">${["GNF","CFA","EUR","USD"].map(c=>`<option ${db.currency===c?"selected":""}>${c}</option>`).join("")}</select></label><label>Seuil d'alerte par défaut<input id="thresholdSetting" type="number" min="0" value="${db.threshold}"></label><label>Langue de l'interface<select disabled><option>Français</option></select></label></div><div class="notice" style="margin-top:16px">Connexion et profils utilisateurs gérés par Firebase. Attention : les matériels, mouvements et bons restent encore enregistrés uniquement sur cet appareil. La synchronisation cloud et les permissions par chantier seront activées dans la prochaine phase.</div>`}
function openMaterialFinance(materialId){
 const m=db.materials.find(x=>x.id===materialId);if(!m)return;
 const purchases=(m.purchaseHistory||[]).slice().sort((a,b)=>new Date(b.date)-new Date(a.date));
 const consumptions=db.movements.filter(x=>x.materialId===m.id&&/consommation/i.test(x.type||"")).slice().reverse();
 const locs=stockBreakdown(m).filter(x=>x.quantity>0);
 const modalId="materialFinanceDialog";
 let dlg=document.getElementById(modalId);
 if(!dlg){dlg=document.createElement("dialog");dlg.id=modalId;dlg.className="dialog";document.body.appendChild(dlg)}
 dlg.innerHTML=`<div class="dialog-heading"><div><p class="eyebrow">ANALYSE FINANCIÈRE</p><h2>${esc(m.name)}</h2><p class="muted">${esc(m.ref)} · ${esc(m.category)}</p></div><button type="button" class="icon-button" data-action="close-finance">×</button></div>
 <div class="stats-grid"><article class="stat-card"><div class="stat-label">Stock restant</div><div class="stat-value">${m.quantity} ${esc(m.unit)}</div></article><article class="stat-card"><div class="stat-label">CUMP unitaire</div><div class="stat-value">${averageCost(m)>0?money(averageCost(m)):"Non valorisé"}</div></article><article class="stat-card"><div class="stat-label">Valeur restante</div><div class="stat-value">${averageCost(m)>0?money(m.quantity*averageCost(m)):"À déterminer"}</div></article></div>
 <section class="panel"><h3>Stock et valeur par emplacement</h3><div class="table-wrap"><table><thead><tr><th>Emplacement</th><th>Quantité</th><th>Valeur estimée</th></tr></thead><tbody>${locs.map(x=>`<tr><td>${esc(x.name)}</td><td>${x.quantity} ${esc(m.unit)}</td><td>${averageCost(m)>0?money(x.quantity*averageCost(m)):"Non valorisé"}</td></tr>`).join("")||'<tr><td colspan="3">Aucun stock disponible.</td></tr>'}</tbody></table></div></section>
 <section class="panel"><h3>Historique des achats et des prix</h3><div class="table-wrap"><table><thead><tr><th>Date</th><th>Fournisseur</th><th>Facture</th><th>Qté</th><th>Prix unitaire</th><th>Total</th></tr></thead><tbody>${purchases.map(p=>`<tr><td>${date(p.date)}</td><td>${esc(p.supplier||"—")}</td><td>${esc(p.invoice||"—")}</td><td>${p.quantity}</td><td>${money(p.unitPrice)}</td><td>${money(p.total)}</td></tr>`).join("")||'<tr><td colspan="6">Aucun achat enregistré.</td></tr>'}</tbody></table></div><p class="muted">CUMP actuel : ${averageCost(m)>0?money(averageCost(m)):"Non disponible — stock initial à valoriser."}</p></section>
 <section class="panel"><h3>Consommations enregistrées</h3><div class="table-wrap"><table><thead><tr><th>Date</th><th>Emplacement</th><th>Quantité</th><th>Valeur au CUMP actuel</th><th>Observation</th></tr></thead><tbody>${consumptions.map(x=>`<tr><td>${date(x.date)}</td><td>${esc(x.location||"—")}</td><td>${x.quantity} ${esc(m.unit)}</td><td>${averageCost(m)>0?money(x.quantity*averageCost(m)):"Non valorisé"}</td><td>${esc(x.note||"—")}</td></tr>`).join("")||'<tr><td colspan="5">Aucune consommation enregistrée.</td></tr>'}</tbody></table></div></section>
 <div class="dialog-actions"><button type="button" class="button secondary" data-action="close-finance">Fermer</button></div>`;
 dlg.showModal();
}
function openItem(item){$("#itemForm").reset();$("#itemId").value=item?.id||"";$("#dialogTitle").textContent=item?"Modifier le matériel":"Ajouter un matériel";$("#itemName").value=item?.name||"";$("#itemCategory").value=item?.category||"Maçonnerie";$("#itemType").value=item?.type||"equipment";$("#itemQuantity").value=item?.quantity??0;$("#itemUnit").value=item?.unit||"pièce";$("#itemThreshold").value=item?.threshold??db.threshold;$("#itemLocation").innerHTML='<option value="central">Magasin central</option>'+db.sites.map(s=>`<option value="${s.id}">${esc(s.name)}</option>`).join("");$("#itemLocation").value=item?.location||"central";$("#itemDialog").showModal()}
function closeItem(){$("#itemDialog").close()}
function openPhysicalCount(){if(!db.materials.length){alert('Aucun matériel à inventorier.');return}$('#countMaterial').innerHTML=db.materials.map(m=>'<option value="'+esc(m.id)+'">'+esc(m.ref+' — '+m.name)+'</option>').join('');$('#countLocation').innerHTML=locationOptions();updatePhysicalCountPreview();$('#physicalCountDialog').showModal()}
function updatePhysicalCountPreview(){const m=db.materials.find(x=>x.id===$('#countMaterial').value),loc=$('#countLocation').value,q=m?stockAt(m,loc):0;$('#countTheoretical').value=q;$('#countQuantity').value=q}
function submitPhysicalCount(e){e.preventDefault();const m=db.materials.find(x=>x.id===$('#countMaterial').value),loc=$('#countLocation').value;if(!m||!['central',...db.sites.map(x=>x.id)].includes(loc)){alert('Matériel ou emplacement invalide.');return}const counted=Number($('#countQuantity').value),reason=$('#countReason').value.trim(),before=stockAt(m,loc);if(!Number.isFinite(counted)||counted<0||!reason){alert('Quantité ou motif invalide.');return}if(!confirm('Confirmer le comptage ? Théorique : '+before+' ; compté : '+counted))return;const delta=counted-before,stamp=new Date().toISOString(),record={id:id(),date:stamp,materialId:m.id,materialName:m.name,locationId:loc,location:locationName(loc),theoretical:before,counted,delta,reason,status:'Validé'};db.inventoryCounts=db.inventoryCounts||[];db.inventoryCounts.push(record);if(delta!==0){setStock(m,loc,counted);db.movements.push({id:id(),date:stamp,type:'régularisation inventaire',materialId:m.id,materialName:m.name,quantity:Math.abs(delta),location:locationName(loc),stockBefore:before,stockAfter:counted,note:'Écart inventaire : '+reason,inventoryCountId:record.id})}save();$('#physicalCountDialog').close();$('#physicalCountForm').reset();render();alert('Inventaire enregistré. Écart : '+delta)}
function addMovement(){
  if(!db.materials.length){alert("Ajoutez d'abord un matériel.");return}
  const materialId=prompt("ID du matériel :\n"+db.materials.map(m=>m.id+" — "+m.name).join("\n"));
  const m=db.materials.find(x=>x.id===materialId);if(!m)return;
  const type=prompt("Type d'opération : consommation ou entrée d'ajustement","consommation");
  if(!["entrée","consommation"].includes(type))return;
  const qty=Number(prompt("Quantité","1"));if(!Number.isFinite(qty)||qty<=0)return;
  const choices=["central",...db.sites.map(x=>x.id)];
  const loc=prompt("Emplacement : central ou ID du chantier\n"+db.sites.map(x=>x.id+" — "+x.name).join("\n"),"central")||"central";
  if(!choices.includes(loc)){alert("Emplacement inconnu.");return}
  const before=stockAt(m,loc);
  if(type==="consommation"&&qty>before){alert("Stock insuffisant à "+locationName(loc)+".");return}
  setStock(m,loc,type==="entrée"?before+qty:before-qty);
  db.movements.push({id:id(),date:new Date().toISOString(),type,materialId:m.id,materialName:m.name,quantity:qty,location:locationName(loc),stockBefore:before,stockAfter:stockAt(m,loc),note:type==="consommation"?"Consommation enregistrée":"Entrée d'ajustement — à justifier"});
  save();render();
}
function exportCsv(){const rows=[["Référence","Désignation","Catégorie","Type","Quantité totale","Unité","CUMP unitaire","Valeur du stock","Emplacement","Répartition"],...db.materials.map(m=>[m.ref,m.name,m.category,m.type,m.quantity,m.unit,averageCost(m),m.quantity*averageCost(m),m.location,stockBreakdown(m).filter(x=>x.quantity>0).map(x=>x.name+": "+x.quantity).join(" | ")])];const csv="\uFEFF"+rows.map(r=>r.map(v=>'"'+String(v??"").replace(/"/g,'""')+'"').join(";")).join("\n");download("ks-btp-materiels.csv",csv,"text/csv;charset=utf-8")}
function download(name,data,type){const a=document.createElement("a"),url=URL.createObjectURL(new Blob([data],{type}));a.href=url;a.download=name;a.click();URL.revokeObjectURL(url)}
document.addEventListener("click",e=>{const nav=e.target.closest(".nav-link[data-page]");if(!nav)return;e.preventDefault();go(nav.dataset.page)},true);
document.addEventListener("click",e=>{const b=e.target.closest("[data-action]");if(!b)return;const act=b.dataset.action,mid=b.dataset.id;if(!ksRequire(act))return;if(act==="view-finance")openMaterialFinance(mid);if(act==="add-supplier")openSupplierForm();if(act==="add-purchase-order")openPurchaseOrderForm();if(act==="add-supplier-invoice")openSupplierInvoiceForm();if(act==="export-supplier-finance")exportSupplierFinance();if(act==="export-purchase-reconciliation")exportPurchaseReconciliation();if(act==="pay-supplier-invoice")openSupplierPayment(mid);if(act==="verify-supplier-invoice")verifySupplierInvoice(mid);if(act==="approve-supplier-invoice")approveSupplierInvoice(mid);if(act==="view-supplier-invoice")showSupplierInvoice(mid);if(act==="confirm-purchase-order")confirmPurchaseOrder(mid);if(act==="approve-purchase-order")approvePurchaseOrder(mid);if(act==="reject-purchase-order")rejectPurchaseOrder(mid);if(act==="cancel-purchase-order")cancelPurchaseOrder(mid);if(act==="receive-purchase-order")openPurchaseOrderReceipt(mid);if(act==="view-purchase-order")showPurchaseOrder(mid);if(act==="edit-supplier")openSupplierForm(db.suppliers.find(s=>s.id===mid));if(act==="delete-supplier"){const linked=(db.purchases||[]).some(p=>p.supplierId===mid);if(linked){const supplier=db.suppliers.find(s=>s.id===mid);if(supplier&&confirm("Ce fournisseur possède des achats historiques. Le désactiver sans supprimer son historique ?")){supplier.status="Inactif";supplier.updatedAt=new Date().toISOString();save();render()}}else if(confirm("Supprimer cette fiche fournisseur ?")){db.suppliers=db.suppliers.filter(s=>s.id!==mid);save();render()}}if(act==="close-finance")document.getElementById("materialFinanceDialog")?.close();if(act==="add-material")openItem();if(act==="edit-material")openItem(db.materials.find(m=>m.id===mid));if(act==="delete-material"){const hasHistory=db.movements.some(m=>m.materialId===mid)||(db.documents||[]).some(d=>d.materialId===mid);if(hasHistory){alert("Suppression impossible : ce matériel possède un historique de stock. Désactivez-le ou conservez-le pour préserver la traçabilité.");return}if(confirm("Supprimer ce matériel de l'inventaire ?")){db.materials=db.materials.filter(m=>m.id!==mid);save();render()}}if(act==="add-site"){const name=prompt("Nom du chantier :");if(name?.trim()){db.sites.push({id:id(),name:name.trim(),manager:prompt("Responsable :")||"",address:prompt("Adresse / zone :")||"",status:"Actif"});save();render()}}if(act==="delete-site"){const usedStock=db.materials.some(m=>stockAt(m,mid)>0),hasHistory=db.movements.some(m=>m.locationId===mid||m.location===locationName(mid))||(db.documents||[]).some(d=>d.siteId===mid||d.site===locationName(mid));if(usedStock||hasHistory){alert("Suppression impossible : ce chantier possède du stock ou un historique de mouvements. Clôturez-le plutôt que de supprimer ses données.");return}if(confirm("Supprimer ce chantier ?")){db.sites=db.sites.filter(s=>s.id!==mid);save();render()}}if(act==="add-movement")addMovement();if(act==="physical-count")openPhysicalCount();if(act==="open-voucher")openVoucherForm(b.dataset.type);if(act==="print-voucher"){const d=(db.documents||[]).find(x=>x.id===mid);if(d)printVoucher(d)}if(act==="add-maintenance"){if(!db.materials.length){alert("Ajoutez d'abord un matériel.");return}const materialId=prompt("ID du matériel :\n"+db.materials.map(m=>m.id+" — "+m.name).join("\n"));const m=db.materials.find(x=>x.id===materialId);if(m){db.maintenance.push({id:id(),date:new Date().toISOString(),materialName:m.name,description:prompt("Description de la panne / intervention :")||"",cost:Number(prompt("Coût de l'intervention", "0"))||0,status:"À traiter"});save();render()}}if(act==="export-csv")exportCsv();if(act==="backup")download("ks-btp-sauvegarde.json",JSON.stringify(db,null,2),"application/json");if(act==="refresh-users")loadStaffProfiles();if(act==="toggle-user")toggleStaffAccount(mid);if(act==="reset-user-password")resetStaffPassword(mid);if(act==="save-settings"){db.company=$("#companySetting").value.trim()||"KS BTP";db.currency=$("#currencySetting").value;db.threshold=Number($("#thresholdSetting").value)||0;save();alert("Paramètres enregistrés.");render()}});
$("#supplierInvoiceForm").addEventListener("submit",submitSupplierInvoice);$("#closeSupplierInvoice").onclick=()=>$("#supplierInvoiceDialog").close();$("#cancelSupplierInvoice").onclick=()=>$("#supplierInvoiceDialog").close();$("#supplierPaymentForm").addEventListener("submit",submitSupplierPayment);$("#closeSupplierPayment").onclick=()=>$("#supplierPaymentDialog").close();$("#cancelSupplierPayment").onclick=()=>$("#supplierPaymentDialog").close();
$("#purchaseOrderForm").addEventListener("submit",submitPurchaseOrder);$("#poQuantity").addEventListener("input",updatePurchaseOrderTotal);$("#poUnitPrice").addEventListener("input",updatePurchaseOrderTotal);$("#closePurchaseOrder").onclick=()=>$("#purchaseOrderDialog").close();$("#cancelPurchaseOrder").onclick=()=>$("#purchaseOrderDialog").close();$("#purchaseOrderReceiptForm").addEventListener("submit",submitPurchaseOrderReceipt);$("#closePoReceipt").onclick=()=>$("#poReceiptDialog").close();$("#cancelPoReceipt").onclick=()=>$("#poReceiptDialog").close();
$("#supplierForm").addEventListener("submit",submitSupplier);$("#closeSupplier").onclick=()=>$("#supplierDialog").close();$("#cancelSupplier").onclick=()=>$("#supplierDialog").close();
$("#physicalCountForm").addEventListener("submit",submitPhysicalCount);$("#countMaterial").addEventListener("change",updatePhysicalCountPreview);$("#countLocation").addEventListener("change",updatePhysicalCountPreview);$("#closePhysicalCount").onclick=()=>$("#physicalCountDialog").close();$("#cancelPhysicalCount").onclick=()=>$("#physicalCountDialog").close();$("#voucherForm").addEventListener("submit",submitVoucher);$("#closeVoucher").onclick=closeVoucher;$("#cancelVoucher").onclick=closeVoucher;
$("#itemForm").addEventListener("submit",e=>{e.preventDefault();const old=db.materials.find(m=>m.id===$("#itemId").value);const loc=old?old.location:$("#itemLocation").value;const qty=old?Number(old.quantity):Number($("#itemQuantity").value);const data={id:old?.id||id(),ref:old?.ref||"MAT-"+String(db.materials.length+1).padStart(4,"0"),name:$("#itemName").value.trim(),category:$("#itemCategory").value,type:$("#itemType").value,quantity:qty,balances:old?.balances||{[loc]:qty},unit:$("#itemUnit").value.trim(),threshold:Number($("#itemThreshold").value)||0,location:loc};if(old)Object.assign(old,data);else db.materials.push(data);save();closeItem();render()});
$("#closeDialog").onclick=closeItem;$("#cancelDialog").onclick=closeItem;$("#menuToggle").onclick=()=>$("#sidebar").classList.toggle("open");
document.addEventListener("change",e=>{if(e.target.id==="restoreFile"&&e.target.files[0]){const reader=new FileReader();reader.onload=()=>{try{const value=JSON.parse(reader.result);if(!value||!Array.isArray(value.materials))throw Error();if(confirm("Remplacer les données locales par cette sauvegarde ?")){db={...initial,...value};save();render();alert("Sauvegarde restaurée.")}}catch{alert("Fichier de sauvegarde invalide.")}};reader.readAsText(e.target.files[0])}});
$("#todayLabel").textContent=new Date().toLocaleDateString("fr-FR",{weekday:"long",day:"numeric",month:"long",year:"numeric"});
if("serviceWorker" in navigator && location.protocol!=="file:")window.addEventListener("load",()=>navigator.serviceWorker.register("./sw.js").catch(()=>{}));
go("dashboard");