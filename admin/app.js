
const db = window.supabase.createClient(
  SUPABASE_URL,
  SUPABASE_KEY
);

const $ = id => document.getElementById(id);

let currentUser = null;

// CHECK ADMIN ACCESS
async function checkAdmin() {
  const { data: { session }, error } =
    await db.auth.getSession();

  if (error) throw error;

  if (!session) {
    showLogin();
    return;
  }

  const { data: isAdmin, error: adminError } =
    await db.rpc("is_admin");

  if (adminError || !isAdmin) {
    await db.auth.signOut();
    showLogin();
    $("loginMessage").textContent =
      "Unauthorized. Admin access only.";
    return;
  }

  currentUser = session.user;
  showDashboard();
}

// SHOW LOGIN
function showLogin() {
  $("loginSection").classList.remove("hidden");
  $("dashboard").classList.add("hidden");
  $("logoutBtn").classList.add("hidden");
}

// SHOW DASHBOARD
async function showDashboard() {
  $("loginSection").classList.add("hidden");
  $("dashboard").classList.remove("hidden");
  $("logoutBtn").classList.remove("hidden");

  await loadDashboard();
}

// ADMIN LOGIN
$("loginForm").addEventListener("submit", async event => {
  event.preventDefault();

  const email = $("email").value.trim();
  const password = $("password").value;

  $("loginBtn").disabled = true;
  $("loginMessage").textContent = "Logging in...";

  try {
    const { error } = await db.auth.signInWithPassword({
      email,
      password
    });

    if (error) throw error;

    await checkAdmin();

  } catch (error) {
    $("loginMessage").textContent = error.message;
  } finally {
    $("loginBtn").disabled = false;
  }
});

// LOGOUT
$("logoutBtn").addEventListener("click", async () => {
  await db.auth.signOut();
  currentUser = null;
  showLogin();
  $("loginMessage").textContent = "You have logged out.";
});

// LOAD ALL DASHBOARD DATA
async function loadDashboard() {
  $("dashboardMessage").textContent = "Loading dashboard...";

  try {
    await Promise.all([
      loadParticipants(),
      loadCodes()
    ]);

    $("dashboardMessage").textContent =
      "Dashboard updated successfully.";

  } catch (error) {
    $("dashboardMessage").textContent = error.message;
  }
}

// LOAD PARTICIPANTS
async function loadParticipants() {
  const { data, error } = await db
    .from("participants")
    .select("id,number,name")
    .order("number", { ascending: true });

  if (error) throw error;

  $("totalParticipants").textContent = data.length;

  const list = $("participantList");
  list.innerHTML = "";

  if (data.length === 0) {
    list.innerHTML =
      '<tr><td colspan="3">No participants yet.</td></tr>';
    return;
  }

  data.forEach(person => {
    const row = document.createElement("tr");

    const number = document.createElement("td");
    number.textContent = person.number;

    const name = document.createElement("td");
    name.textContent = person.name;

    const action = document.createElement("td");

    const deleteButton = document.createElement("button");
    deleteButton.className = "delete-btn";
    deleteButton.textContent = "DELETE";

    deleteButton.addEventListener("click", () => {
      deleteParticipant(person.id, person.name);
    });

    action.appendChild(deleteButton);

    row.append(number, name, action);
    list.appendChild(row);
  });
}

// ADD PARTICIPANT
$("addForm").addEventListener("submit", async event => {
  event.preventDefault();

  const number = Number($("participantNumber").value);
  const name = $("participantName").value.trim();

  if (!Number.isInteger(number) || number < 1 || number > 17) {
    $("addMessage").textContent =
      "Number must be between 1 and 17.";
    return;
  }

  if (!name) {
    $("addMessage").textContent =
      "Please enter a participant name.";
    return;
  }

  $("addBtn").disabled = true;

  try {
    const { error } = await db
      .from("participants")
      .insert([{ number, name }]);

    if (error) throw error;

    $("addForm").reset();

    $("addMessage").textContent =
      "Participant added successfully! 🎉";

    await loadParticipants();

  } catch (error) {
    $("addMessage").textContent = error.message;
  } finally {
    $("addBtn").disabled = false;
  }
});

// DELETE PARTICIPANT
async function deleteParticipant(id, name) {
  const confirmed = confirm(
    "Delete participant " + name + "?"
  );

  if (!confirmed) return;

  try {
    const { error } = await db
      .from("participants")
      .delete()
      .eq("id", id);

    if (error) throw error;

    $("dashboardMessage").textContent =
      "Participant deleted successfully.";

    await loadParticipants();

  } catch (error) {
    $("dashboardMessage").textContent =
      "Unable to delete: " + error.message;
  }
}

// LOAD CODE STATUS
async function loadCodes() {
  const { data, error } = await db
    .from("access_codes")
    .select(`
      code,
      spun_at,
      participant_id,
      participants (
        number,
        name
      )
    `)
    .order("created_at", { ascending: true });

  if (error) throw error;

  $("totalCodes").textContent = data.length;

  const spun = data.filter(item => item.spun_at !== null);

  $("totalSpun").textContent = spun.length;

  $("notSpun").textContent =
    data.length - spun.length;

  const list = $("codeList");
  list.innerHTML = "";

  if (data.length === 0) {
    list.innerHTML =
      '<tr><td colspan="4">No codes generated yet.</td></tr>';
    return;
  }

  data.forEach(item => {
    const row = document.createElement("tr");

    const codeCell = document.createElement("td");
    codeCell.textContent = item.code;

    const statusCell = document.createElement("td");
    const numberCell = document.createElement("td");
    const nameCell = document.createElement("td");

    if (item.spun_at) {
      statusCell.textContent = "SPUN";
      statusCell.className = "status-used";

      numberCell.textContent =
        item.participants?.number ?? "-";

      nameCell.textContent =
        item.participants?.name ?? "-";

    } else {
      statusCell.textContent = "NOT SPUN";
      statusCell.className = "status-unused";

      numberCell.textContent = "-";
      nameCell.textContent = "-";
    }

    row.append(
      codeCell,
      statusCell,
      numberCell,
      nameCell
    );

    list.appendChild(row);
  });
}

// REFRESH DASHBOARD
$("refreshBtn").addEventListener("click", async () => {
  $("refreshBtn").disabled = true;

  try {
    await loadDashboard();
  } finally {
    $("refreshBtn").disabled = false;
  }
});

// AUTH STATE CHANGES
db.auth.onAuthStateChange((event, session) => {
  if (event === "SIGNED_OUT") {
    currentUser = null;
    showLogin();
  }
});

// INITIALIZE
checkAdmin().catch(error => {
  showLogin();
  $("loginMessage").textContent = error.message;
});
