// ── Firebase Init ─────────────────────────────────────────────────────────────
const firebaseConfig = {
  apiKey:            "AIzaSyDNyjdzomNXCbW60xHNszqi_RKjQFDlsJI",
  authDomain:        "mockify-ai-b8f64.firebaseapp.com",
  projectId:         "mockify-ai-b8f64",
  storageBucket:     "mockify-ai-b8f64.firebasestorage.app",
  messagingSenderId: "64697306756",
  appId:             "1:64697306756:web:b07eec3e1479137e107cd1",
  measurementId:     "G-JHFZTF2XSJ"
};

firebase.initializeApp(firebaseConfig);
const firebaseAuth = firebase.auth();
const db           = firebase.firestore();

const MAX_TEAMS    = 7;
const MAX_MEMBERS  = 5;
const MIN_MEMBERS  = 2;

// ── State ─────────────────────────────────────────────────────────────────────
let currentUser  = null;
let userSemester = null;
let userName     = null;
let memberCount  = 0;

// ── Toast ─────────────────────────────────────────────────────────────────────
function showToast(type, title, msg) {
  const icons = { success: "✅", error: "❌", info: "ℹ️" };
  const el = document.createElement("div");
  el.className = `toast toast-${type}`;
  el.innerHTML = `<div class="toast-icon">${icons[type]}</div>
    <div><div class="toast-title">${title}</div><div class="toast-message">${msg}</div></div>`;
  document.getElementById("toast-container").appendChild(el);
  setTimeout(() => el.remove(), 4500);
}

// ── Auth Guard ────────────────────────────────────────────────────────────────
async function checkAuth() {
  return new Promise(resolve => {
    firebaseAuth.onAuthStateChanged(async user => {
      if (!user || !sessionStorage.getItem("idToken")) {
        window.location.href = "index.html";
        return;
      }
      currentUser  = user;
      userSemester = sessionStorage.getItem("semester");
      userName     = sessionStorage.getItem("userName");
      resolve(user);
    });
  });
}

// ── Topbar ────────────────────────────────────────────────────────────────────
function populateTopbar() {
  const name = sessionStorage.getItem("userName") || "User";
  const sem  = sessionStorage.getItem("semester") || "—";
  document.getElementById("topbar-name").textContent = name;
  document.getElementById("topbar-sem").textContent  = sem + " Semester";
  document.getElementById("user-avatar").textContent = name.charAt(0).toUpperCase();
}

async function handleLogout() {
  await firebaseAuth.signOut();
  sessionStorage.clear();
  window.location.href = "index.html";
}

// ── Load PS from backend, slot counts from Firestore ─────────────────────────
async function loadProblemStatements() {
  const sel      = document.getElementById("ps-select");
  const slotInfo = document.getElementById("ps-slot-info");
  sel.innerHTML  = `<option value="" disabled selected>Loading…</option>`;

  try {
    // Fetch PS list from Flask (just static data)
    const res  = await fetch(`/api/problem-statements?semester=${userSemester}`);
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Failed to load PS.");

    const psList = data.problemStatements;

    // For each PS, query Firestore for slot count
    const enriched = await Promise.all(psList.map(async ps => {
      const snap = await db.collection("teams")
        .where("problemStatement", "==", ps.id)
        .get();
      const taken     = snap.size;
      const slotsLeft = Math.max(0, MAX_TEAMS - taken);
      return { ...ps, taken, slotsLeft, isFull: taken >= MAX_TEAMS };
    }));

    sel.innerHTML = `<option value="" disabled selected>Choose a Problem Statement</option>`;
    enriched.forEach(ps => {
      const opt      = document.createElement("option");
      opt.value      = ps.id;
      opt.dataset.slots  = ps.slotsLeft;
      opt.dataset.full   = ps.isFull;
      opt.dataset.domain = ps.domain;
      if (ps.isFull) {
        opt.textContent = `${ps.title}  —  🚫 FULL`;
        opt.disabled    = true;
      } else {
        opt.textContent = `${ps.title}  (${ps.slotsLeft} slot${ps.slotsLeft !== 1 ? "s" : ""} left)`;
      }
      sel.appendChild(opt);
    });

    slotInfo.textContent = "← Select a PS";
  } catch (err) {
    showToast("error", "Load Error", err.message);
    sel.innerHTML = `<option value="" disabled selected>Failed to load</option>`;
  }
}

// ── PS Slot Badge ─────────────────────────────────────────────────────────────
function onPsChange() {
  const sel      = document.getElementById("ps-select");
  const slotInfo = document.getElementById("ps-slot-info");
  const opt      = sel.options[sel.selectedIndex];
  if (!opt?.value) return;

  const slots  = parseInt(opt.dataset.slots, 10);
  const isFull = opt.dataset.full === "true";

  slotInfo.className = "";
  if (isFull) {
    slotInfo.className   = "slot-full";
    slotInfo.textContent = "🚫 FULL";
  } else if (slots <= 2) {
    slotInfo.className   = "slot-low";
    slotInfo.textContent = `⚠️ ${slots} left`;
  } else {
    slotInfo.className   = "slot-available";
    slotInfo.textContent = `✅ ${slots} left`;
  }
}

// ── Member Cards ──────────────────────────────────────────────────────────────
function updateMemberNote() {
  const note = document.getElementById("member-count-note");
  note.textContent = `${memberCount} member${memberCount !== 1 ? "s" : ""} added (need at least ${MIN_MEMBERS}, max ${MAX_MEMBERS})`;
  note.style.color = memberCount < MIN_MEMBERS ? "var(--warning)" : "var(--text-secondary)";
  document.getElementById("btn-add-member").disabled    = memberCount >= MAX_MEMBERS;
  document.getElementById("btn-remove-member").disabled = memberCount === 0;
}

function addMember() {
  if (memberCount >= MAX_MEMBERS) return;
  memberCount++;
  const num = memberCount + 1;
  const card = document.createElement("div");
  card.className = "member-card";
  card.id        = `member-card-${memberCount}`;
  card.innerHTML = `
    <div class="member-card-header">
      <div class="member-card-num">${num}</div>
      <div>
        <div class="member-card-title">Member ${num}</div>
        <div class="member-card-sub">Team member details</div>
      </div>
    </div>
    <div class="grid-2">
      <div class="form-group">
        <label for="m${memberCount}-name">Full Name</label>
        <input type="text" id="m${memberCount}-name" placeholder="Member's full name"/>
      </div>
      <div class="form-group">
        <label for="m${memberCount}-usn">USN</label>
        <input type="text" id="m${memberCount}-usn" placeholder="e.g. 1XX22CS002"/>
      </div>
    </div>
    <div class="form-group">
      <label for="m${memberCount}-email">Email</label>
      <input type="email" id="m${memberCount}-email" placeholder="member@email.com"/>
    </div>`;
  document.getElementById("members-container").appendChild(card);
  updateMemberNote();
}

function removeMember() {
  if (memberCount === 0) return;
  document.getElementById(`member-card-${memberCount}`)?.remove();
  memberCount--;
  updateMemberNote();
}

// ── Gather & Validate ─────────────────────────────────────────────────────────
function gatherFormData() {
  const sel    = document.getElementById("ps-select");
  const gender = document.querySelector('input[name="leader-gender"]:checked');
  const members = [];
  for (let i = 1; i <= memberCount; i++) {
    members.push({
      name:  document.getElementById(`m${i}-name`)?.value.trim()  || "",
      usn:   document.getElementById(`m${i}-usn`)?.value.trim()   || "",
      email: document.getElementById(`m${i}-email`)?.value.trim().toLowerCase() || "",
    });
  }
  return {
    teamName:         document.getElementById("team-name").value.trim(),
    problemStatement: sel.value || "",
    leader: {
      name:   document.getElementById("leader-name").value.trim(),
      usn:    document.getElementById("leader-usn").value.trim().toUpperCase(),
      email:  document.getElementById("leader-email").value.trim().toLowerCase(),
      gender: gender?.value || "",
    },
    members,
  };
}

function validateForm(d) {
  if (!d.teamName)         return "Team name is required.";
  if (!d.problemStatement) return "Please select a Problem Statement.";
  if (!d.leader.name)      return "Leader's name is required.";
  if (!d.leader.usn)       return "Leader's USN is required.";
  if (!d.leader.email)     return "Leader's email is required.";
  if (!d.leader.gender)    return "Please select leader's gender.";
  if (d.members.length < MIN_MEMBERS)
    return `Add at least ${MIN_MEMBERS} more members (currently ${d.members.length}).`;
  for (let i = 0; i < d.members.length; i++) {
    const m = d.members[i];
    if (!m.name || !m.usn || !m.email)
      return `Member ${i + 2}: name, USN, and email are all required.`;
  }
  return null;
}

// ── Submit ────────────────────────────────────────────────────────────────────
async function handleSubmit() {
  const data  = gatherFormData();
  const error = validateForm(data);
  if (error) return showToast("error", "Validation Error", error);

  const btn = document.getElementById("btn-submit");
  btn.disabled  = true;
  btn.innerHTML = `<div class="spinner"></div> Submitting…`;

  try {
    const uid = currentUser.uid;

    // ① Check: user already submitted
    const myTeam = await db.collection("teams").where("submittedBy", "==", uid).get();
    if (!myTeam.empty)
      throw new Error("You already registered a team. Only one registration per account.");

    // ② Check: team name taken
    const nameCheck = await db.collection("teams").where("teamName", "==", data.teamName).get();
    if (!nameCheck.empty)
      throw new Error(`Team name "${data.teamName}" is already taken.`);

    // ③ Check: leader email already used
    const emailCheck = await db.collection("teams")
      .where("leader.email", "==", data.leader.email).get();
    if (!emailCheck.empty)
      throw new Error(`Email "${data.leader.email}" is already registered as a leader.`);

    // ④ Check: PS slot limit
    const psSnap = await db.collection("teams")
      .where("problemStatement", "==", data.problemStatement).get();
    if (psSnap.size >= MAX_TEAMS)
      throw new Error("This problem statement is full (7/7 teams). Please choose another.");

    // ✅ All checks passed — write to Firestore
    const docRef = await db.collection("teams").add({
      teamName:         data.teamName,
      semester:         userSemester,
      problemStatement: data.problemStatement,
      leader:           data.leader,
      members:          data.members,
      submittedBy:      uid,
      submittedByEmail: sessionStorage.getItem("email"),
      timestamp:        firebase.firestore.FieldValue.serverTimestamp(),
    });

    showSuccessScreen(data, docRef.id);

  } catch (err) {
    showToast("error", "Submission Failed", err.message || "An error occurred.");
    btn.disabled  = false;
    btn.innerHTML = "Submit Registration";
  }
}

// ── Success Screen ────────────────────────────────────────────────────────────
function showSuccessScreen(data, docId) {
  document.getElementById("registration-form").style.display = "none";
  const screen = document.getElementById("success-screen");
  screen.style.display = "block";
  screen.style.padding = "60px 40px";

  const psLabel = document.getElementById("ps-select").options[
    document.getElementById("ps-select").selectedIndex
  ]?.text.split("  (")[0] || data.problemStatement;

  document.getElementById("success-detail").innerHTML = `
    <div><span>Team Name</span>${data.teamName}</div>
    <div><span>Problem Statement</span>${psLabel}</div>
    <div><span>Semester</span>${userSemester}</div>
    <div><span>Leader</span>${data.leader.name} — ${data.leader.usn}</div>
    <div><span>Total Members</span>${data.members.length + 1} (incl. leader)</div>
    <div><span>Submission ID</span><code style="font-size:0.78rem;color:#c4b5fd;">${docId}</code></div>`;
}

// ── Init ──────────────────────────────────────────────────────────────────────
(async () => {
  await checkAuth();
  document.getElementById("loading-overlay").style.display = "none";
  document.getElementById("main-page").style.display       = "block";

  populateTopbar();

  // Pre-fill leader info from session
  const email = sessionStorage.getItem("email");
  const uName = sessionStorage.getItem("userName");
  if (email) document.getElementById("leader-email").value = email;
  if (uName) document.getElementById("leader-name").value  = uName;

  updateMemberNote();
  await loadProblemStatements();
})();
