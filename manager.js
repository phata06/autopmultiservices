// ===== Tabs (UI) =====
document.addEventListener("DOMContentLoaded", () => {
  const tabBtns = document.querySelectorAll(".tab-btn");
  const tabPanels = document.querySelectorAll(".tab-panel");

  function showTab(tabId) {
    tabBtns.forEach(b => b.classList.toggle("active", b.dataset.tab === tabId));
    tabPanels.forEach(p => p.classList.toggle("active", p.id === tabId));
    localStorage.setItem("manager_active_tab", tabId);
  }

  tabBtns.forEach(b => {
    b.addEventListener("click", () => showTab(b.dataset.tab));
  });

  // Onglet par défaut
  const saved = localStorage.getItem("manager_active_tab") || "tab-add";
  showTab(saved);
  loadCompany();
});

// ⚠️ REMPLACE par TES vraies valeurs
const SUPABASE_URL = "https://azhowwqycrwfzctmpoiq.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_9caarRGpty1lKNIPYxwX6Q_CJrQODJv";
const COMPANY_SLUG = "autop-service";

const client = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// DOM
const siteSelect = document.getElementById("siteSelect");
const carForSiteSelect = document.getElementById("carForSiteSelect");
const carForMemberSelect = document.getElementById("carForMemberSelect");
const employeeSelect = document.getElementById("employeeSelect");
const msg = document.getElementById("msg");
const recapDiv = document.getElementById("recap");

let COMPANY_ID = null;

// ============ LOADERS ============

async function loadCompany() {
  const { data, error } = await client
    .from("companies")
    .select("id")
    .eq("slug", COMPANY_SLUG)
    .single();

  if (error) {
    console.error(error);
    msg.textContent = "❌ Erreur chargement company: " + error.message;
    return;
  }

  COMPANY_ID = data.id;

  // ✅ ordre propre
  await loadSites();
  await loadEmployees();
  await loadCarsForSiteAssign();
  await loadCarsForMemberAssign();
  await loadRecap();
}

async function loadSites() {
  const { data, error } = await client
    .from("sites")
    .select("id, name")
    .eq("company_id", COMPANY_ID)
    .order("name");

  if (error) {
    console.error(error);
    msg.textContent = "❌ Erreur chargement sites: " + error.message;
    return;
  }

  siteSelect.innerHTML = `<option value="">-- Choisir un site --</option>`;
  data.forEach(site => {
    const opt = document.createElement("option");
    opt.value = site.id;
    opt.textContent = site.name;
    siteSelect.appendChild(opt);
  });
}

async function loadEmployees() {
  const { data, error } = await client
    .from("employees")
    .select("id, first_name, last_name")
    .eq("company_id", COMPANY_ID)
    .order("first_name");

  if (error) {
    console.error(error);
    msg.textContent = "❌ Erreur chargement employés: " + error.message;
    return;
  }

  employeeSelect.innerHTML = `<option value="">-- Choisir un employé --</option>`;
  data.forEach(emp => {
    const opt = document.createElement("option");
    opt.value = emp.id;
    opt.textContent = `${emp.first_name} ${emp.last_name}`;
    employeeSelect.appendChild(opt);
  });
}

// (1) Voitures pour affectation site : toutes
async function loadCarsForSiteAssign() {
  const { data, error } = await client
    .from("cars")
    .select("id, plate, site_id")
    .eq("company_id", COMPANY_ID)
    .order("plate");

  if (error) {
    console.error(error);
    msg.textContent = "❌ Erreur chargement voitures: " + error.message;
    return;
  }

  carForSiteSelect.innerHTML = `<option value="">-- Choisir une voiture --</option>`;
  data.forEach(car => {
    const opt = document.createElement("option");
    opt.value = car.id;
    opt.textContent = car.site_id ? `${car.plate} (déjà affectée)` : car.plate;
    carForSiteSelect.appendChild(opt);
  });
}

// (2) Voitures pour affectation membre : uniquement celles qui ont un site
async function loadCarsForMemberAssign() {
  const { data, error } = await client
    .from("cars")
    .select("id, plate, site_id")
    .eq("company_id", COMPANY_ID)
    .not("site_id", "is", null)
    .order("plate");

  if (error) {
    console.error(error);
    msg.textContent = "❌ Erreur chargement voitures: " + error.message;
    return;
  }

  carForMemberSelect.innerHTML = `<option value="">-- Choisir une voiture (avec site) --</option>`;
  data.forEach(car => {
    const opt = document.createElement("option");
    opt.value = car.id;
    opt.textContent = car.plate;
    carForMemberSelect.appendChild(opt);
  });
}

// ============ ACTIONS ============

// (A) Affecter voiture -> site
document.getElementById("assignCarToSiteBtn").addEventListener("click", async () => {
  const siteId = siteSelect.value;
  const carId = carForSiteSelect.value;

  if (!siteId || !carId) {
    msg.textContent = "⚠️ Choisis un site et une voiture.";
    return;
  }

  const { error } = await client
    .from("cars")
    .update({ site_id: siteId })
    .eq("id", carId);

  if (error) {
    msg.textContent = "❌ " + error.message;
    return;
  }

  msg.textContent = "✅ Voiture affectée au site.";
  await loadCarsForSiteAssign();
  await loadCarsForMemberAssign();
  await loadRecap();
});

// (B) Affecter membre -> voiture
document.getElementById("assignMemberBtn").addEventListener("click", async () => {
  const carId = carForMemberSelect.value;
  const empId = employeeSelect.value;

  if (!carId || !empId) {
    msg.textContent = "⚠️ Choisis une voiture et un employé.";
    return;
  }

  const { data: existing, error: exErr } = await client
    .from("car_members")
    .select("car_id, employee_id")
    .eq("employee_id", empId)
    .maybeSingle();

  if (exErr) {
    msg.textContent = "❌ " + exErr.message;
    return;
  }

  if (existing && existing.car_id === carId) {
    msg.textContent = "ℹ️ Cet employé est déjà affecté à cette voiture.";
    return;
  }

  if (existing) {
    const { error: updErr } = await client
      .from("car_members")
      .update({ car_id: carId })
      .eq("employee_id", empId);

    if (updErr) msg.textContent = "❌ " + updErr.message;
    else msg.textContent = "✅ Membre déplacé vers une autre voiture.";
  } else {
    const { error: insErr } = await client
      .from("car_members")
      .insert({ car_id: carId, employee_id: empId });

    if (insErr) msg.textContent = "❌ " + insErr.message;
    else msg.textContent = "✅ Membre affecté à la voiture.";
  }

  await loadRecap();
});


// Reset COMPLET : membres + voitures détachées des sites
document.getElementById("resetBtn").addEventListener("click", async () => {
  if (!confirm("⚠️ Remettre TOUT à zéro ?\n- Supprimer affectations des membres\n- Détacher voitures des sites")) return;

  msg.textContent = "⏳ Réinitialisation en cours...";

  // 1) Supprimer toutes les affectations de membres
  const { error: delErr } = await client
    .from("car_members")
    .delete()
    .neq("employee_id", "00000000-0000-0000-0000-000000000000");

  if (delErr) {
    msg.textContent = "❌ " + delErr.message;
    return;
  }

  // 2) Détacher toutes les voitures de leur site (site_id = null)
  const { error: carErr } = await client
    .from("cars")
    .update({ site_id: null })
    .eq("company_id", COMPANY_ID);

  if (carErr) {
    msg.textContent = "❌ " + carErr.message;
    return;
  }

  // 3) Rafraîchir UI
  await loadCarsForSiteAssign();
  await loadCarsForMemberAssign(); // va devenir vide (normal car plus aucune voiture avec site)
  await loadRecap();

  msg.textContent = "✅ Tout a été remis à zéro.";
});


// ============ RECAP ============

async function loadRecap() {
  recapDiv.innerHTML = "Chargement...";

  const { data, error } = await client
    .from("cars")
    .select(`
      id,
      plate,
      seats,
      site:sites ( id, name ),
      members:car_members (
        employee:employees (
          first_name,
          last_name,
          is_driver
        )
      )
    `)
    .eq("company_id", COMPANY_ID)
    .order("plate");

  if (error) {
    recapDiv.innerHTML = "❌ Erreur chargement récapitulatif";
    console.error(error);
    return;
  }

  // ✅ Ne garder que les voitures qui ont au moins 1 membre
    const carsWithMembers = data.filter(car => (car.members?.length || 0) > 0);

    if (carsWithMembers.length === 0) {
    recapDiv.innerHTML = "<p>Aucune affectation pour le moment.</p>";
    return;
    }

  const bySite = {};
  carsWithMembers.forEach(car => {
    const siteName = car.site?.name || "Sans site";
    if (!bySite[siteName]) bySite[siteName] = [];
    bySite[siteName].push(car);
  });

  recapDiv.innerHTML = "";

  for (const siteName in bySite) {
    const siteBlock = document.createElement("div");
    siteBlock.style.marginBottom = "16px";
    siteBlock.innerHTML = `<h3>📍 ${siteName}</h3>`;

    bySite[siteName].forEach(car => {
      const carBlock = document.createElement("div");
      carBlock.style.marginLeft = "16px";

      const siteInline = car.site?.name || "Sans site";
      carBlock.innerHTML = `
        <strong>🚗 ${car.plate}</strong>
        — <em>Site :</em> ${siteInline}
        <span> (${car.members.length}/${car.seats} places)</span>
      `;

      const ol = document.createElement("ol");
      ol.style.marginLeft = "24px";

      if (car.members.length === 0) {
        const li = document.createElement("li");
        li.textContent = "Aucun membre affecté";
        ol.appendChild(li);
      } else {
        car.members.forEach(m => {
          const li = document.createElement("li");
          li.textContent =
            `${m.employee.first_name} ${m.employee.last_name}` +
            (m.employee.is_driver ? " 🚘 chauffeur" : "");
          ol.appendChild(li);
        });
      }

      carBlock.appendChild(ol);
      siteBlock.appendChild(carBlock);
    });

    recapDiv.appendChild(siteBlock);
  }
}
document.getElementById("addSiteBtn").addEventListener("click", async () => {
  const name = document.getElementById("newSiteName").value.trim();

  if (!name) {
    msg.textContent = "⚠️ Nom du site obligatoire.";
    return;
  }

  const { error } = await client
    .from("sites")
    .insert({ company_id: COMPANY_ID, name });

  if (error) {
    msg.textContent = "❌ " + error.message;
    return;
  }

  document.getElementById("newSiteName").value = "";
  msg.textContent = "✅ Site ajouté.";
  await loadSites();
});

document.getElementById("addCarBtn").addEventListener("click", async () => {
  const plate = document.getElementById("newCarPlate").value.trim();
  const seats = parseInt(document.getElementById("newCarSeats").value, 10);

  if (!plate) {
    msg.textContent = "⚠️ Immatriculation obligatoire.";
    return;
  }
  if (!Number.isInteger(seats) || seats <= 0) {
    msg.textContent = "⚠️ Nombre de places invalide.";
    return;
  }

  const { error } = await client
    .from("cars")
    .insert({ company_id: COMPANY_ID, plate, seats });

  if (error) {
    msg.textContent = "❌ " + error.message;
    return;
  }

  document.getElementById("newCarPlate").value = "";
  document.getElementById("newCarSeats").value = "";
  msg.textContent = "✅ Voiture ajoutée.";
  await loadCarsForSiteAssign();
  await loadCarsForMemberAssign();
  await loadRecap();
});

document.getElementById("addEmpBtn").addEventListener("click", async () => {
  const first_name = document.getElementById("newEmpFirst").value.trim();
  const last_name = document.getElementById("newEmpLast").value.trim();
  const phone = document.getElementById("newEmpPhone").value.trim();
  const is_driver = document.getElementById("newEmpDriver").checked;

  if (!first_name || !last_name || !phone) {
    msg.textContent = "⚠️ Prénom, nom et téléphone obligatoires.";
    return;
  }

  // Optionnel : normaliser le téléphone (évite doublons simples)
  const phoneClean = phone.replace(/\s+/g, "");

  const { error } = await client
    .from("employees")
    .insert({
      company_id: COMPANY_ID,
      first_name,
      last_name,
      phone: phoneClean,
      is_driver
    });

  if (error) {
    msg.textContent = "❌ " + error.message;
    return;
  }

  document.getElementById("newEmpFirst").value = "";
  document.getElementById("newEmpLast").value = "";
  document.getElementById("newEmpPhone").value = "";
  document.getElementById("newEmpDriver").checked = false;

  msg.textContent = "✅ Membre ajouté.";
  await loadEmployees();
});

