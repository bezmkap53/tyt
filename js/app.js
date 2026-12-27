import { supabase } from "./config.js";
import { state } from "./state.js";
import { $ } from "./utils.js";

function setUsersMsg(msg = "") {
  const el = $("usersMsg");
  if (el) el.textContent = msg;
}

export function renderProfilesTable(rows = []) {
  state.profiles = rows;
  const tbody = $("profilesBody");
  if (!tbody) return;

  tbody.innerHTML = rows.map((u) => `
    <tr>
      <td class="py-2.5 px-3.5">${u.full_name ?? "-"}</td>
      <td class="py-2.5 px-3.5 font-mono">${u.username ?? "-"}</td>
      <td class="py-2.5 px-3.5">${u.role ?? "-"}</td>
      <td class="py-2.5 px-3.5">${[u.city, u.district].filter(Boolean).join(" / ") || "-"}</td>
      <td class="py-2.5 px-3.5 font-mono">${u.kurum_kodu ?? "-"}</td>
      <td class="py-2.5 px-3.5 font-mono">${u.ogrenci_no ?? "-"}</td>
      <td class="py-2.5 px-3.5">${u.class_section ?? "-"}</td>
      <td class="py-2.5 px-3.5">${u.is_active === false ? "Pasif" : "Aktif"}</td>
      <td class="py-2.5 px-3.5 text-right space-x-2 whitespace-nowrap">
        <button type="button" data-action="edit" data-id="${u.id}" class="field rounded-lg px-2.5 py-1 text-xs cursor-pointer">Düzenle</button>
        <button type="button" data-action="delete" data-id="${u.id}" class="rounded-lg border border-rose-500/40 bg-rose-500/10 px-2.5 py-1 text-xs text-rose-400 cursor-pointer">Sil</button>
      </td>
    </tr>
  `).join("");

  if ($("profileCount")) $("profileCount").textContent = `${rows.length} kayıt`;
  if ($("sidebarUsersCount")) $("sidebarUsersCount").textContent = String(rows.length);
}

export async function loadProfiles() {
  setUsersMsg("");
  const role = $("roleFilter")?.value || "all";
  let q = supabase.from("profiles").select("*").order("id", { ascending: false });
  if (role !== "all") q = q.eq("role", role);

  const { data, error } = await q;
  if (error) {
    setUsersMsg("Listeleme hatası: " + error.message);
    return;
  }
  renderProfilesTable(data || []);
}

function openEditModal(user) {
  if (!user) return;
  $("editUserId").value = user.id;
  $("editFullName").value = user.full_name || "";
  $("editRole").value = user.role || "ogrenci";
  $("editCity").value = user.city || "";
  $("editDistrict").value = user.district || "";
  $("editKurumKodu").value = user.kurum_kodu || "";
  $("editOgrenciNo").value = user.ogrenci_no || "";
  $("editClassSection").value = user.class_section || "";
  $("editActive").value = String(user.is_active !== false);
  $("editUserModal")?.classList.remove("hidden");
}

export function bindUserEvents() {
  $("roleFilter")?.addEventListener("change", loadProfiles);
  $("btnRefreshProfiles")?.addEventListener("click", loadProfiles);

  $("createUserForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    setUsersMsg("");

    const payload = {
      full_name: $("newFullName").value.trim(),
      username: $("newUsername").value.trim(),
      role: $("newRole").value,
      password: $("newPassword").value,
      city: $("newCity").value.trim() || null,
      district: $("newDistrict").value.trim() || null,
      kurum_kodu: $("newKurumKodu").value.trim() || null,
      ogrenci_no: $("newOgrenciNo").value.trim() || null,
      class_section: $("newClassSection").value.trim() || null,
      is_active: true
    };

    const { error } = await supabase.from("profiles").insert(payload);
    if (error) {
      setUsersMsg("Ekleme hatası: " + error.message);
      return;
    }
    e.target.reset();
    await loadProfiles();
  });

  $("profilesBody")?.addEventListener("click", async (e) => {
    const btn = e.target.closest("button[data-action]");
    if (!btn) return;
    const { action, id } = btn.dataset;
    const user = (state.profiles || []).find((x) => String(x.id) === String(id));

    if (action === "edit") {
      openEditModal(user);
      return;
    }

    if (action === "delete") {
      if (!confirm(`${user?.full_name || id} kullanıcısını silmek istiyor musunuz?`)) return;
      const { error } = await supabase.from("profiles").delete().eq("id", id);
      if (error) {
        setUsersMsg("Silme hatası: " + error.message);
        return;
      }
      await loadProfiles();
    }
  });

  $("btnCancelEditUser")?.addEventListener("click", () => {
    $("editUserModal")?.classList.add("hidden");
  });

  $("editUserForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const id = $("editUserId").value;
    const updates = {
      full_name: $("editFullName").value.trim(),
      role: $("editRole").value,
      city: $("editCity").value.trim() || null,
      district: $("editDistrict").value.trim() || null,
      kurum_kodu: $("editKurumKodu").value.trim() || null,
      ogrenci_no: $("editOgrenciNo").value.trim() || null,
      class_section: $("editClassSection").value.trim() || null,
      is_active: $("editActive").value === "true"
    };

    const { error } = await supabase.from("profiles").update(updates).eq("id", id);
    if (error) {
      setUsersMsg("Güncelleme hatası: " + error.message);
      return;
    }
    $("editUserModal")?.classList.add("hidden");
    await loadProfiles();
  });
}
