// Backend local
const API_BASE = "http://localhost:3000";
const MANUAL_PAY_NUMBER = "640849380";

// ⏱️ Durée minimum d’attente avant affichage du message “dépôt manuel”
const MIN_WAIT_BEFORE_MANUAL_MS = 12000; // 12 secondes

// OCR checks (based on your example)
function normalizeText(s){
  return (s || "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .replace(/[’']/g, "'")
    .trim();
}
function manualReceiptLooksValid(rawText){
  const t = normalizeText(rawText);
  const hasNumber = t.includes(MANUAL_PAY_NUMBER);
  const hasTransfert = t.includes("transfert");
  const hasSuccess = t.includes("reussi") || t.includes("réussi") || t.includes("reuss") || t.includes("reus");
  return hasNumber && hasTransfert && hasSuccess;
}
function sleep(ms){ return new Promise(r=>setTimeout(r, ms)); }
async function waitAtLeast(startMs, minMs){
  const elapsed = Date.now() - startMs;
  const remaining = minMs - elapsed;
  if(remaining > 0) await sleep(remaining);
}

const overlay = document.getElementById("overlay");
const modalRedirect = document.getElementById("modalRedirect");
const redirectIcon = document.getElementById("redirectIcon");
const redirectTitle = document.getElementById("redirectTitle");
const redirectText = document.getElementById("redirectText");
const redirectSubtext = document.getElementById("redirectSubtext");

const modalLoading = document.getElementById("modalLoading");
const modalSuccess = document.getElementById("modalSuccess");
const modalPlans = document.getElementById("modalPlans");
const modalConfirm = document.getElementById("modalConfirm");

const modalManual = document.getElementById("modalManual");
const modalUpload = document.getElementById("modalUpload");

const manualNextBtn = document.getElementById("manualNextBtn");
const manualCancelBtn = document.getElementById("manualCancelBtn");

const receiptFile = document.getElementById("receiptFile");
const previewWrap = document.getElementById("previewWrap");
const previewImg = document.getElementById("previewImg");
const uploadSendBtn = document.getElementById("uploadSendBtn");
const uploadBackBtn = document.getElementById("uploadBackBtn");
const ocrStatus = document.getElementById("ocrStatus");

const progressBar = document.getElementById("progressBar");
const loadingLine2 = document.getElementById("loadingLine2");

const successNumber = document.getElementById("successNumber");
const seeOffersBtn = document.getElementById("seeOffersBtn");

const checkBtn = document.getElementById("checkBtn");
const telInput = document.getElementById("telephone");
const result = document.getElementById("result");

const operatorButtons = document.querySelectorAll(".operatorCard");
const operateurHidden = document.getElementById("operateur");

const planList = document.getElementById("planList");
const closePlansBtn = document.getElementById("closePlansBtn");
const continuePlanBtn = document.getElementById("continuePlanBtn");
const planSelectedText = document.getElementById("planSelectedText");

const confirmForfait = document.getElementById("confirmForfait");
const confirmPrix = document.getElementById("confirmPrix");
const confirmNumero = document.getElementById("confirmNumero");
const confirmReseau = document.getElementById("confirmReseau");
const proceedPayBtn = document.getElementById("proceedPayBtn");
const cancelPayBtn = document.getElementById("cancelPayBtn");

// ---------- overlay helpers ----------
function openOverlay(){
  overlay.classList.add("is-on");
  overlay.setAttribute("aria-hidden","false");
  document.body.style.overflow="hidden";
}
function closeOverlay(){
  overlay.classList.remove("is-on");
  overlay.setAttribute("aria-hidden","true");
  document.body.style.overflow="";
}
function showOnly(modal){
  [modalRedirect, modalLoading, modalSuccess, modalPlans, modalConfirm, modalManual, modalUpload].forEach(m=>{
    if(!m) return;
    m.hidden = (m !== modal);
  });
}

// ---------- utils ----------
function normalizePhone(v){ return (v||"").replace(/\D/g,""); }
function isValidCMNumber(num){ return /^6\d{8}$/.test(num); }
function operatorLabel(op){ return op === "orange" ? "ORANGE" : op === "mtn" ? "MTN" : "---"; }

async function showGenericLoading(title, text, subtext="", ms=2000, icon="📱"){
  openOverlay();
  showOnly(modalRedirect);
  redirectIcon.textContent = icon;
  redirectTitle.textContent = title;
  redirectText.textContent = text;
  redirectSubtext.textContent = subtext;
  await sleep(ms);
}

// ---------- A) redirection eligibility ----------
function redirectToEligibility(){
  const target = document.querySelector("#eligibilite");
  if(!target) return;

  openOverlay();
  showOnly(modalRedirect);
  redirectIcon.textContent = "📱";
  redirectTitle.textContent = "Redirection";
  redirectText.textContent = "Redirection vers la vérification d’éligibilité…";
  redirectSubtext.textContent = "";

  setTimeout(()=>{
    closeOverlay();
    target.scrollIntoView({behavior:"smooth", block:"start"});
  }, 2500);
}

document.querySelectorAll(".js-eligibility").forEach(el=>{
  el.addEventListener("click",(e)=>{ e.preventDefault(); redirectToEligibility(); });
});
document.querySelectorAll("[data-target='#eligibilite']").forEach(el=>{
  el.addEventListener("click",(e)=>{ e.preventDefault(); redirectToEligibility(); });
});

// ---------- B) operator selection ----------
function setOperator(op){
  operateurHidden.value = op;
  operatorButtons.forEach(btn=>{
    const active = btn.dataset.operator === op;
    btn.classList.toggle("is-active", active);
    btn.setAttribute("aria-checked", String(active));
  });
}
operatorButtons.forEach(btn=>{
  btn.addEventListener("click", ()=> setOperator(btn.dataset.operator || ""));
});

// ---------- C) fake eligibility check (6.5s) ----------
function eligibilityAlwaysTrue(){ return true; }

function runFakeVerification(totalMs=6500){
  const start = Date.now();
  const tickMs = 120;

  progressBar.style.width = "0%";
  loadingLine2.textContent = "Vérification du numéro...";

  const interval = setInterval(()=>{
    const elapsed = Date.now() - start;
    const pct = Math.min(100, Math.round((elapsed/totalMs)*100));
    progressBar.style.width = pct + "%";

    if(pct < 35) loadingLine2.textContent = "Vérification du numéro...";
    else if(pct < 70) loadingLine2.textContent = "Analyse de l'éligibilité...";
    else loadingLine2.textContent = "Finalisation...";

    if(pct >= 100){
      clearInterval(interval);
      if(eligibilityAlwaysTrue()){
        showOnly(modalSuccess);
        successNumber.textContent = normalizePhone(telInput.value);
      } else {
        closeOverlay();
      }
    }
  }, tickMs);
}

checkBtn.addEventListener("click", ()=>{
  result.className = "result";
  result.textContent = "";

  const op = operateurHidden.value;
  const phone = normalizePhone(telInput.value);

  if(!op){ result.className="result no"; result.textContent="❌ Veuillez sélectionner MTN ou Orange."; return; }
  if(!phone){ result.className="result no"; result.textContent="❌ Veuillez entrer votre numéro de téléphone."; return; }
  if(!isValidCMNumber(phone)){ result.className="result no"; result.textContent="❌ Numéro invalide. Exemple : 6XXXXXXXX (9 chiffres)."; return; }

  openOverlay();
  showOnly(modalLoading);
  runFakeVerification(6500);
});

// ---------- D) plans ----------
const plans = [
  { id:"p1", title:"1000FCFA 15Go 30jours", price:1000, subtitle:"Forfait internet 15Go valable 30 jours" },
  { id:"p2", title:"3000FCFA 60Go 30jours", price:3000, subtitle:"Forfait internet 60Go valable 30 jours" },
  { id:"p3", title:"1500FCFA 20Go 30jours", price:1500, subtitle:"Forfait internet 20Go valable 30 jours" },
  { id:"p4", title:"1500FCFA Appels tout réseau 30 jours", price:1500, subtitle:"26 000 francs d’appels tout réseau valable 30 jours" }
];

let selectedPlan = null;

function renderPlans(){
  planList.innerHTML = plans.map(p=>`
    <div class="planRow" data-plan-id="${p.id}">
      <div class="planText">
        <h4>${p.title}</h4>
        <p>${p.subtitle}</p>
      </div>
      <button type="button" class="planSelectBtn" data-select-plan="${p.id}">Sélectionner</button>
    </div>
  `).join("");

  planList.querySelectorAll("[data-select-plan]").forEach(btn=>{
    btn.addEventListener("click", ()=>{
      const id = btn.getAttribute("data-select-plan");
      selectedPlan = plans.find(x=>x.id===id) || null;

      planList.querySelectorAll(".planRow").forEach(row=>{
        row.classList.toggle("is-selected", row.getAttribute("data-plan-id") === id);
      });

      planSelectedText.textContent = selectedPlan ? `Forfait sélectionné : ${selectedPlan.title}` : "Aucun forfait sélectionné.";
      continuePlanBtn.disabled = !selectedPlan;
    });
  });
}

seeOffersBtn.addEventListener("click", async ()=>{
  await showGenericLoading("Chargement","Chargement des offres disponibles…","",2000,"🛒");
  selectedPlan = null;
  planSelectedText.textContent = "Aucun forfait sélectionné.";
  continuePlanBtn.disabled = true;
  renderPlans();
  showOnly(modalPlans);
});

closePlansBtn.addEventListener("click", ()=> closeOverlay());

continuePlanBtn.addEventListener("click", async ()=>{
  if(!selectedPlan) return;

  await showGenericLoading("Traitement","Préparation de la confirmation d'achat…","",2000,"🛒");

  const phone = normalizePhone(telInput.value);
  const op = operateurHidden.value;

  confirmForfait.textContent = selectedPlan.title;
  confirmPrix.textContent = `${selectedPlan.price} FCFA`;
  confirmNumero.textContent = phone;
  confirmReseau.textContent = operatorLabel(op);

  showOnly(modalConfirm);
});

// ---------- E) cancel ----------
cancelPayBtn.addEventListener("click", ()=>{
  closeOverlay();
  result.className="result no";
  result.textContent="❌ Transaction annulée.";
});

// ---------- F) manual flow handlers ----------
function resetUpload(){
  receiptFile.value = "";
  previewWrap.hidden = true;
  previewImg.src = "";
  uploadSendBtn.disabled = true;
  ocrStatus.textContent = "";
}

manualCancelBtn.addEventListener("click", ()=>{
  closeOverlay();
  result.className="result no";
  result.textContent="❌ Paiement non confirmé. Transaction arrêtée.";
});

manualNextBtn.addEventListener("click", ()=>{
  resetUpload();
  showOnly(modalUpload);
});

uploadBackBtn.addEventListener("click", ()=>{
  showOnly(modalManual);
});

receiptFile.addEventListener("change", ()=>{
  const file = receiptFile.files?.[0];
  if(!file){
    resetUpload();
    return;
  }
  const url = URL.createObjectURL(file);
  previewImg.src = url;
  previewWrap.hidden = false;
  uploadSendBtn.disabled = false;
  ocrStatus.textContent = "📌 Image prête. Cliquez sur Envoyer pour analyse.";
});

async function runOCR(file){
  if(!window.Tesseract){
    throw new Error("OCR non disponible (Tesseract.js introuvable).");
  }
  const { data } = await window.Tesseract.recognize(file, "fra");
  return data?.text || "";
}

uploadSendBtn.addEventListener("click", async ()=>{
  const file = receiptFile.files?.[0];
  if(!file){
    ocrStatus.textContent = "❌ Veuillez choisir une image.";
    return;
  }

  try{
    openOverlay();
    showOnly(modalRedirect);
    redirectIcon.textContent = "🖼️";
    redirectTitle.textContent = "Analyse en cours";
    redirectText.textContent = "Lecture de la capture d’écran…";
    redirectSubtext.textContent = "Veuillez patienter…";

    const text = await runOCR(file);
    const ok = manualReceiptLooksValid(text);

    if(ok){
      redirectIcon.textContent = "✅";
      redirectTitle.textContent = "Paiement confirmé";
      redirectText.textContent = "Paiement effectué avec succès. Activation automatique en cours.";
      redirectSubtext.textContent = "";

      setTimeout(()=>{
        closeOverlay();
        result.className="result ok";
        result.textContent="✅ Paiement confirmé. Activation automatique sur votre numéro.";
      }, 2000);
      return;
    }

    showOnly(modalUpload);
    ocrStatus.textContent =
      "❌ Capture non reconnue. Assurez-vous que l’image contient clairement : " +
      `"Transfert", "${MANUAL_PAY_NUMBER}" et "reussi/réussi".`;

  }catch(e){
    showOnly(modalUpload);
    ocrStatus.textContent = "❌ Erreur OCR : " + String(e?.message || e);
  }
});

// ---------- G) pawaPay payment via backend + polling ----------
async function createDeposit(){
  const op = operateurHidden.value;
  const phone = normalizePhone(telInput.value);

  const r = await fetch(`${API_BASE}/api/deposit`,{
    method:"POST",
    headers:{ "Content-Type":"application/json" },
    body: JSON.stringify({
      amountXaf: selectedPlan.price,
      operator: op,
      phoneNumber: phone,
      planTitle: selectedPlan.title
    })
  });

  const data = await r.json().catch(()=>({}));
  if(!r.ok || !data.ok){
    throw new Error(data?.error || "Erreur paiement (deposit)");
  }
  return data.depositId;
}

async function getDepositStatus(depositId){
  const r = await fetch(`${API_BASE}/api/deposit-status/${depositId}`);
  const data = await r.json().catch(()=>({}));
  if(!r.ok || !data.ok){
    throw new Error(data?.error || "Erreur statut paiement");
  }
  return data.status || "UNKNOWN";
}

async function pollStatus(depositId, timeoutMs=10000){
  // on met volontairement 10s ici, MAIS la logique globale impose 12s minimum avant message manuel
  const start = Date.now();
  while(Date.now() - start < timeoutMs){
    const status = await getDepositStatus(depositId);
    redirectSubtext.textContent = `Patientez... (Statut: ${status})`;

    if(status === "COMPLETED") return "COMPLETED";
    if(status === "FAILED" || status === "REJECTED") return status;

    await sleep(2000);
  }
  return "TIMEOUT";
}

function showManualPayment(){
  showOnly(modalManual);
}

proceedPayBtn.addEventListener("click", async ()=>{
  const startWait = Date.now();

  // Affiche la page de chargement paiement et “Patientez…”
  openOverlay();
  showOnly(modalRedirect);
  redirectIcon.textContent = "💳";
  redirectTitle.textContent = "Paiement en cours";
  redirectText.textContent = "Validez le paiement sur votre téléphone (code de confirmation).";
  redirectSubtext.textContent = "Patientez...";

  // petit timer visuel “Patientez… (xx%)”
  const tickInterval = setInterval(()=>{
    const elapsed = Date.now() - startWait;
    const pct = Math.min(100, Math.round((elapsed / MIN_WAIT_BEFORE_MANUAL_MS) * 100));
    redirectSubtext.textContent = `Patientez... (${pct}%)`;
  }, 400);

  try{
    const depositId = await createDeposit();
    redirectSubtext.textContent = "Patientez... (en attente de confirmation)";

    const finalStatus = await pollStatus(depositId, 10000);

    if(finalStatus === "COMPLETED"){
      clearInterval(tickInterval);
      redirectIcon.textContent = "✅";
      redirectTitle.textContent = "Paiement réussi";
      redirectText.textContent = "Votre paiement a été confirmé. Merci !";
      redirectSubtext.textContent = "";

      setTimeout(()=>{
        closeOverlay();
        result.className="result ok";
        result.textContent="✅ Paiement confirmé. Transaction terminée.";
      }, 2000);
      return;
    }

    // Échec/timeout → attendre au minimum 12s avant d’afficher le message manuel
    await waitAtLeast(startWait, MIN_WAIT_BEFORE_MANUAL_MS);
    clearInterval(tickInterval);

    redirectIcon.textContent = "❌";
    redirectTitle.textContent = "Paiement non confirmé";
    redirectText.textContent = "Impossible de confirmer le paiement automatiquement.";
    redirectSubtext.textContent = `Patientez terminé. Statut: ${finalStatus}`;

    setTimeout(()=> showManualPayment(), 700);

  }catch(e){
    // erreur → attendre au minimum 12s avant d’afficher le message manuel
    await waitAtLeast(startWait, MIN_WAIT_BEFORE_MANUAL_MS);
    clearInterval(tickInterval);

    redirectIcon.textContent = "❌";
    redirectTitle.textContent = "Paiement non confirmé";
    redirectText.textContent = "Impossible de lancer ou confirmer le paiement automatiquement.";
    redirectSubtext.textContent = "Patientez terminé.";

    setTimeout(()=> showManualPayment(), 700);
  }
});

// click outside overlay closes (except eligibility checking)
overlay.addEventListener("click",(e)=>{
  if(e.target !== overlay) return;
  if(modalLoading && !modalLoading.hidden) return;
  closeOverlay();
});
