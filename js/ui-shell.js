// === v3.14 HUD COLLAPSIBLE ACCORDIONS ===
(function initHudAccordions(){
  const hud = $("hud");
  if(!hud) return;
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem("emg_hud_acc") || "{}"); } catch(_){}
  const headers = Array.from(hud.querySelectorAll("h2"));
  headers.forEach((h2, idx) => {
    const key = "sec_" + idx + "_" + h2.textContent.trim().slice(0, 18);
    const body = document.createElement("div");
    body.className = "acc-body";
    body.style.display = "flex";
    body.style.flexDirection = "column";
    body.style.gap = "5px";
    let cur = h2.nextSibling;
    while(cur){
      const nxt = cur.nextSibling;
      if(cur.nodeType === 1 && cur.tagName === "H2") break;
      body.appendChild(cur);
      cur = nxt;
    }
    h2.parentNode.insertBefore(body, cur);
    h2.classList.add("acc-hdr");
    const chev = document.createElement("span");
    chev.className = "acc-chev";
    chev.innerHTML = "&#9662;";
    h2.appendChild(chev);
    if(saved[key]){
      h2.classList.add("collapsed");
      body.classList.add("collapsed");
    }
    h2.addEventListener("click", ev => {
      if(ev.target.tagName === "BUTTON") return;
      const isCol = h2.classList.toggle("collapsed");
      body.classList.toggle("collapsed", isCol);
      saved[key] = isCol;
      try { localStorage.setItem("emg_hud_acc", JSON.stringify(saved)); } catch(_){}
    });
  });
})();

