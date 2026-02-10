const SUPABASE_URL = "https://azhowwqycrwfzctmpoiq.supabase.co";
const SUPABASE_KEY = "sb_publishable_9caarRGpty1lKNIPYxwX6Q_CJrQODJv";
const COMPANY_SLUG = "autop-service";

const client = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

const phoneEl = document.getElementById("phone");
const btn = document.getElementById("btn");
const msg = document.getElementById("msg");
const result = document.getElementById("result");

function setMsg(type, text){
  msg.innerHTML = `<div class="notice ${type}">${text}</div>`;
}

function normalizePhone(p) {
  if (!p) return "";
  return p.replace(/\s+/g, "").replace(/^\+33/, "0");
}

async function getCompanyId() {
  const { data, error } = await client
    .from("companies")
    .select("id")
    .eq("slug", COMPANY_SLUG)
    .single();

  if (error) throw error;
  return data.id;
}

btn.addEventListener("click", async () => {
  msg.innerHTML = "";
  result.innerHTML = "";

  const phone = normalizePhone(phoneEl.value);

  if (!phone) {
    setMsg("warn", "⚠️ Entre ton numéro de téléphone.");
    return;
  }

  btn.disabled = true;
  btn.textContent = "Recherche...";

  try {
    const companyId = await getCompanyId();

    const { data: emp, error: empErr } = await client
      .from("employees")
      .select("id, first_name, last_name, phone")
      .eq("company_id", companyId)
      .eq("phone", phone)
      .maybeSingle();

    if (empErr) throw empErr;

    if (!emp) {
      setMsg("error", "❌ Numéro introuvable.");
      return;
    }

    const { data: cm, error: cmErr } = await client
      .from("car_members")
      .select("car_id")
      .eq("employee_id", emp.id)
      .maybeSingle();

    if (cmErr) throw cmErr;

    if (!cm) {
      setMsg("warn", "⚠️ Tu n’es pas encore affecté à une voiture/site.");
      result.innerHTML = `
        <div class="result-card">
          <div class="result-row"><b>${emp.first_name} ${emp.last_name}</b></div>
          <div class="result-row"><b>Téléphone :</b> ${emp.phone}</div>
          <div class="result-row"><b>Site :</b> Non affecté</div>
          <div class="result-row"><b>Voiture :</b> Non affectée</div>
        </div>
      `;
      return;
    }

    const { data: car, error: carErr } = await client
      .from("cars")
      .select("plate, seats, site_id")
      .eq("id", cm.car_id)
      .single();

    if (carErr) throw carErr;

    let siteName = "Non affecté";
    if (car.site_id) {
      const { data: site, error: siteErr } = await client
        .from("sites")
        .select("name")
        .eq("id", car.site_id)
        .single();
      if (!siteErr && site) siteName = site.name;
    }

    setMsg("success", "✅ Affectation trouvée");
    result.innerHTML = `
      <div class="result-card">
        <div class="result-row"><b>${emp.first_name} ${emp.last_name}</b></div>
        <div class="result-row"><b>Téléphone :</b> ${emp.phone}</div>
        <div class="result-row"><b>Site :</b> ${siteName}</div>
        <div class="result-row"><b>Voiture :</b> ${car.plate} (${car.seats} places)</div>
      </div>
    `;

  } catch (e) {
    console.error(e);
    setMsg("error", "❌ Erreur : " + (e.message || "inconnue"));
  } finally {
    btn.disabled = false;
    btn.textContent = "Afficher";
  }
});
