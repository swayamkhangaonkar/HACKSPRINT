/* ═══════════════════════════════════════════════════════════
   HackPortal — app.js
   Pure Firebase client-side. No backend needed.
═══════════════════════════════════════════════════════════ */

// ── Firebase Init ─────────────────────────────────────────
if (typeof FIREBASE_CONFIG === 'undefined') {
  alert("Configuration Error: FIREBASE_CONFIG is not defined! Make sure you run 'node build.js' first or check your Vercel Environment Variables.");
} else {
  firebase.initializeApp(FIREBASE_CONFIG);
}

const fbAuth = firebase.auth();
const fbDb   = firebase.firestore();

// ── Problem Statements ────────────────────────────────────
const PS_DATA = {
  "4th": [
    { id:"PS1_4", title:"PS1 – Smart Attendance System",    domain:"Full Stack" },
    { id:"PS2_4", title:"PS2 – College Event Portal",        domain:"Full Stack" },
    { id:"PS3_4", title:"PS3 – Student Feedback Dashboard",  domain:"Full Stack" },
  ],
  "6th": [
    { id:"PS1_6", title:"PS1 – AI-Powered Resume Screener",       domain:"GenAI"      },
    { id:"PS2_6", title:"PS2 – Chatbot for Campus Queries",        domain:"GenAI"      },
    { id:"PS3_6", title:"PS3 – Sentiment Analysis Dashboard",      domain:"Full Stack" },
    { id:"PS4_6", title:"PS4 – E-Learning Platform with AI Tutor", domain:"Full Stack" },
  ]
};
const MAX_TEAMS   = 7;
const MAX_MEMBERS = 5;
const MIN_MEMBERS = 2;

// ── App State ─────────────────────────────────────────────
let currentUser  = null;
let userSemester = null;
let memberCount  = 0;

// ══════════════════════════════════════════════════════════
// VIEW SWITCHER
// ══════════════════════════════════════════════════════════
function showView(id) {
  document.querySelectorAll(".view").forEach(v => v.classList.remove("active"));
  const el = document.getElementById(id);
  if (el) el.classList.add("active");
  window.scrollTo(0, 0);
}

// ══════════════════════════════════════════════════════════
// TOAST
// ══════════════════════════════════════════════════════════
function toast(type, title, msg) {
  const icons = { success:"✅", error:"❌", info:"ℹ️" };
  const el = document.createElement("div");
  el.className = `toast t-${type}`;
  el.innerHTML = `<div class="toast-icon">${icons[type]||"ℹ️"}</div>
    <div><div class="toast-title">${title}</div><div class="toast-msg">${msg}</div></div>`;
  document.getElementById("toast-root").appendChild(el);
  setTimeout(() => el.remove(), 4500);
}

// ══════════════════════════════════════════════════════════
// AUTH TAB TOGGLE
// ══════════════════════════════════════════════════════════
function switchTab(tab) {
  ["login","signup"].forEach(t => {
    document.getElementById(`tab-${t}`).classList.toggle("active", t === tab);
    document.getElementById(`form-${t}`).classList.toggle("active", t === tab);
  });
}

// ── Button loading state ──────────────────────────────────
function btnLoad(id, loading, label) {
  const b = document.getElementById(id);
  if (!b) return;
  b.disabled = loading;
  b.innerHTML = loading ? `<div class="spin"></div> ${label}` : label;
}

// ══════════════════════════════════════════════════════════
// SIGNUP
// ══════════════════════════════════════════════════════════
async function doSignup() {
  const name = document.getElementById("s-name").value.trim();
  const email= document.getElementById("s-email").value.trim();
  const pass = document.getElementById("s-pass").value;
  const sem  = document.getElementById("s-sem").value;

  if (!name||!email||!pass||!sem) return toast("error","Missing Fields","Fill in all fields.");
  if (pass.length < 6)            return toast("error","Weak Password","Password needs 6+ characters.");

  btnLoad("btn-signup", true, "Creating account…");
  try {
    const cred = await fbAuth.createUserWithEmailAndPassword(email, pass);
    await cred.user.updateProfile({ displayName: name });

    // Store in Firestore
    await fbDb.collection("users").doc(cred.user.uid).set({
      uid: cred.user.uid, name,
      email: email.toLowerCase(), semester: sem,
      createdAt: firebase.firestore.FieldValue.serverTimestamp(),
    });

    await fbAuth.signOut(); // force explicit login
    toast("success","Account Created! 🎉","Now log in with your credentials.");
    ["s-name","s-email","s-pass"].forEach(id => document.getElementById(id).value = "");
    document.getElementById("s-sem").value = "";
    setTimeout(() => switchTab("login"), 900);

  } catch (err) {
    const m = err.code === "auth/email-already-in-use" ? "Email already registered." : err.message;
    toast("error","Signup Failed", m);
  } finally {
    btnLoad("btn-signup", false, "Create Account");
  }
}

// ══════════════════════════════════════════════════════════
// LOGIN
// ══════════════════════════════════════════════════════════
async function doLogin() {
  const email = document.getElementById("l-email").value.trim();
  const pass  = document.getElementById("l-pass").value;
  if (!email||!pass) return toast("error","Missing Fields","Enter email and password.");

  btnLoad("btn-login", true, "Signing in…");
  try {
    const cred    = await fbAuth.signInWithEmailAndPassword(email, pass);
    const userDoc = await fbDb.collection("users").doc(cred.user.uid).get();

    if (!userDoc.exists) {
      await fbAuth.signOut();
      return toast("error","Profile Not Found","Please sign up first.");
    }
    // onAuthStateChanged will handle the view switch
  } catch (err) {
    const m = err.code === "auth/wrong-password"    ? "Incorrect password."
            : err.code === "auth/user-not-found"     ? "No account with that email."
            : err.code === "auth/invalid-credential" ? "Invalid email or password."
            : err.code === "auth/too-many-requests"  ? "Too many attempts, try later."
            : err.message;
    toast("error","Login Failed", m);
  } finally {
    btnLoad("btn-login", false, "Sign In");
  }
}

// ══════════════════════════════════════════════════════════
// LOGOUT
// ══════════════════════════════════════════════════════════
async function doLogout() {
  await fbAuth.signOut();
  memberCount = 0;
  document.getElementById("members-wrap").innerHTML = "";
  updateMemberNote();
  toast("info","Signed out","See you next time!");
}

// ══════════════════════════════════════════════════════════
// GOOGLE AUTH
// ══════════════════════════════════════════════════════════
const googleProvider = new firebase.auth.GoogleAuthProvider();
let pendingGoogleUser = null;

async function doGoogleAuth() {
  try {
    const res = await fbAuth.signInWithPopup(googleProvider);
    const user = res.user;
    
    const userDoc = await fbDb.collection("users").doc(user.uid).get();
    
    if (userDoc.exists) {
      // User exists, just log them in
      return; 
    } else {
      // New Google user -> ask for semester
      pendingGoogleUser = user;
      document.getElementById("google-sem-modal").style.display = "flex";
    }
  } catch (err) {
    if (err.code !== "auth/popup-closed-by-user") {
      toast("error", "Google Login Failed", err.message);
    }
  }
}

async function finishGoogleAuth() {
  const sem = document.getElementById("g-sem").value;
  if (!sem) return toast("error", "Missing Info", "Please select your semester.");
  
  if (!pendingGoogleUser) return;
  const user = pendingGoogleUser;
  
  btnLoad("btn-gsem", true, "Saving...");
  try {
    await fbDb.collection("users").doc(user.uid).set({
      uid: user.uid,
      name: user.displayName || "Google User",
      email: user.email.toLowerCase(),
      semester: sem,
      createdAt: firebase.firestore.FieldValue.serverTimestamp(),
    });
    
    document.getElementById("google-sem-modal").style.display = "none";
    // Trigger the router manually since auth state didn't change (user was already signed in by popup)
    routeUser(user);
    
  } catch (err) {
    toast("error", "Error", err.message);
  } finally {
    btnLoad("btn-gsem", false, "Continue");
  }
}

// ══════════════════════════════════════════════════════════
// AUTH STATE — central router
// ══════════════════════════════════════════════════════════
fbAuth.onAuthStateChanged(async user => {
  if (pendingGoogleUser) return; // Prevent routing while semester modal is open
  routeUser(user);
});

async function routeUser(user) {
  document.getElementById("loading-screen").style.display = "none";

  if (!user) {
    currentUser = null; userSemester = null;
    showView("view-auth");
    return;
  }

  currentUser = user;
  const userDoc = await fbDb.collection("users").doc(user.uid).get();
  if (!userDoc.exists) { await fbAuth.signOut(); return; }

  const data = userDoc.data();
  userSemester = data.semester;

  // Populate topbar
  document.getElementById("u-name").textContent   = data.name;
  document.getElementById("u-sem").textContent    = data.semester + " Semester";
  document.getElementById("u-avatar").textContent = data.name.charAt(0).toUpperCase();

  // Pre-fill leader
  document.getElementById("f-lname").value  = data.name;
  document.getElementById("f-lemail").value = data.email;

  // Check if already submitted
  const existing = await fbDb.collection("teams").where("submittedBy","==",user.uid).get();
  if (!existing.empty) {
    const team = existing.docs[0].data();
    showSuccessView(team, existing.docs[0].id);
    return;
  }

  await loadPS();
  showView("view-form");
}

// ══════════════════════════════════════════════════════════
// PROBLEM STATEMENTS  — load with slot counts
// ══════════════════════════════════════════════════════════
async function loadPS() {
  const sel  = document.getElementById("f-ps");
  const pill = document.getElementById("ps-slot-pill");
  sel.innerHTML = `<option value="" disabled selected>Loading…</option>`;
  pill.textContent = "—";

  const psList = PS_DATA[userSemester] || [];

  // Fetch slot counts in parallel
  const counts = await Promise.all(
    psList.map(ps =>
      fbDb.collection("teams").where("problemStatement","==",ps.id).get()
        .then(s => s.size)
    )
  );

  sel.innerHTML = `<option value="" disabled selected>Choose a Problem Statement</option>`;
  psList.forEach((ps, i) => {
    const taken  = counts[i];
    const left   = MAX_TEAMS - taken;
    const isFull = taken >= MAX_TEAMS;
    const opt    = document.createElement("option");
    opt.value          = ps.id;
    opt.dataset.slots  = left;
    opt.dataset.full   = isFull;
    opt.textContent    = isFull
      ? `${ps.title}  —  🚫 FULL`
      : `${ps.title}  (${left} slot${left!==1?"s":""} left)`;
    opt.disabled = isFull;
    sel.appendChild(opt);
  });

  pill.textContent = "← Select a PS";
}

function onPsChange() {
  const sel  = document.getElementById("f-ps");
  const pill = document.getElementById("ps-slot-pill");
  const opt  = sel.options[sel.selectedIndex];
  if (!opt?.value) return;

  const slots  = parseInt(opt.dataset.slots, 10);
  const isFull = opt.dataset.full === "true";
  pill.className = "";
  if (isFull)       { pill.className="s-full"; pill.textContent="🚫 FULL"; }
  else if (slots<=2){ pill.className="s-low";  pill.textContent=`⚠️ ${slots} left`; }
  else              { pill.className="s-ok";   pill.textContent=`✅ ${slots} left`; }
}

// ══════════════════════════════════════════════════════════
// MEMBERS
// ══════════════════════════════════════════════════════════
function updateMemberNote() {
  const note = document.getElementById("m-note");
  note.textContent = `${memberCount} member${memberCount!==1?"s":""} added (need at least ${MIN_MEMBERS}, max ${MAX_MEMBERS})`;
  note.style.color = memberCount < MIN_MEMBERS ? "var(--wrn)" : "var(--tx2)";
  document.getElementById("btn-add").disabled = memberCount >= MAX_MEMBERS;
  document.getElementById("btn-rem").disabled = memberCount === 0;
}

function addMember() {
  if (memberCount >= MAX_MEMBERS) return;
  memberCount++;
  const num  = memberCount + 1;
  const card = document.createElement("div");
  card.className = "member-card";
  card.id        = `mc-${memberCount}`;
  card.innerHTML = `
    <div class="mc-head">
      <div class="mc-num">${num}</div>
      <div>
        <div style="font-weight:600;font-size:.94rem;">Member ${num}</div>
        <div class="tmuted tsm">Team member details</div>
      </div>
    </div>
    <div class="g2">
      <div class="fg"><label for="m${memberCount}-n">Full Name</label>
        <input type="text" id="m${memberCount}-n" placeholder="Member's name"/></div>
      <div class="fg"><label for="m${memberCount}-u">USN</label>
        <input type="text" id="m${memberCount}-u" placeholder="e.g. 1XX22CS002"/></div>
    </div>
    <div class="fg"><label for="m${memberCount}-e">Email</label>
      <input type="email" id="m${memberCount}-e" placeholder="member@email.com"/></div>`;
  document.getElementById("members-wrap").appendChild(card);
  updateMemberNote();
}

function remMember() {
  if (memberCount === 0) return;
  document.getElementById(`mc-${memberCount}`)?.remove();
  memberCount--;
  updateMemberNote();
}

// ══════════════════════════════════════════════════════════
// GATHER + VALIDATE FORM
// ══════════════════════════════════════════════════════════
function gatherForm() {
  const gender = document.querySelector('input[name="lgender"]:checked');
  const members = [];
  for (let i = 1; i <= memberCount; i++) {
    members.push({
      name:  document.getElementById(`m${i}-n`)?.value.trim() || "",
      usn:   document.getElementById(`m${i}-u`)?.value.trim().toUpperCase() || "",
      email: document.getElementById(`m${i}-e`)?.value.trim().toLowerCase() || "",
    });
  }
  return {
    teamName:         document.getElementById("f-team").value.trim(),
    problemStatement: document.getElementById("f-ps").value || "",
    leader: {
      name:   document.getElementById("f-lname").value.trim(),
      usn:    document.getElementById("f-lusn").value.trim().toUpperCase(),
      email:  document.getElementById("f-lemail").value.trim().toLowerCase(),
      gender: gender?.value || "",
    },
    members,
  };
}

function validate(d) {
  if (!d.teamName)         return "Team name is required.";
  if (!d.problemStatement) return "Please select a Problem Statement.";
  if (!d.leader.name)      return "Leader's name is required.";
  if (!d.leader.usn)       return "Leader's USN is required.";
  if (!d.leader.email)     return "Leader's email is required.";
  if (!d.leader.gender)    return "Please select leader's gender.";
  if (d.members.length < MIN_MEMBERS)
    return `Add at least ${MIN_MEMBERS} members (currently ${d.members.length}).`;
  for (let i = 0; i < d.members.length; i++) {
    const m = d.members[i];
    if (!m.name || !m.usn || !m.email)
      return `Member ${i+2}: name, USN, and email are required.`;
  }
  return null;
}

// ══════════════════════════════════════════════════════════
// SUBMIT
// ══════════════════════════════════════════════════════════
async function doSubmit() {
  const data = gatherForm();
  const err  = validate(data);
  if (err) return toast("error","Validation Error", err);

  const btn = document.getElementById("btn-submit");
  btn.disabled = true;
  btn.innerHTML = `<div class="spin"></div> Submitting…`;

  try {
    const uid = currentUser.uid;

    // ① Already submitted?
    const mine = await fbDb.collection("teams").where("submittedBy","==",uid).get();
    if (!mine.empty) throw new Error("You already registered a team.");

    // ② Team name taken?
    const nameSnap = await fbDb.collection("teams").where("teamName","==",data.teamName).get();
    if (!nameSnap.empty) throw new Error(`Team name "${data.teamName}" is already taken.`);

    // ③ Leader email used?
    const emailSnap = await fbDb.collection("teams").where("leader.email","==",data.leader.email).get();
    if (!emailSnap.empty) throw new Error(`Email "${data.leader.email}" already registered as leader.`);

    // ④ PS slot limit
    const psSnap = await fbDb.collection("teams").where("problemStatement","==",data.problemStatement).get();
    if (psSnap.size >= MAX_TEAMS) throw new Error("This PS is full (7/7 teams). Choose another.");

    // ✅ Write to Firestore
    const docRef = await fbDb.collection("teams").add({
      teamName:         data.teamName,
      semester:         userSemester,
      problemStatement: data.problemStatement,
      leader:           data.leader,
      members:          data.members,
      submittedBy:      uid,
      submittedByEmail: currentUser.email,
      timestamp:        firebase.firestore.FieldValue.serverTimestamp(),
    });

    toast("success","Registered! 🎉","Your team has been submitted.");
    showSuccessView(data, docRef.id);

  } catch (err) {
    toast("error","Submission Failed", err.message || "An error occurred.");
    btn.disabled = false;
    btn.innerHTML = "Submit Registration";
  }
}

// ══════════════════════════════════════════════════════════
// SUCCESS VIEW
// ══════════════════════════════════════════════════════════
function showSuccessView(data, docId) {
  const psLabel = (PS_DATA[userSemester]||[]).find(p => p.id === data.problemStatement)?.title
                  || data.problemStatement;

  document.getElementById("s-detail").innerHTML = `
    <div><span class="detail-lbl">Team Name</span>${data.teamName}</div>
    <div><span class="detail-lbl">Problem Statement</span>${psLabel}</div>
    <div><span class="detail-lbl">Semester</span>${userSemester}</div>
    <div><span class="detail-lbl">Leader</span>${data.leader?.name || "—"} (${data.leader?.usn || "—"})</div>
    <div><span class="detail-lbl">Total Members</span>${(data.members?.length||0) + 1} (incl. leader)</div>
    <div><span class="detail-lbl">Submission ID</span><code style="font-size:.76rem;color:#c4b5fd;">${docId}</code></div>`;

  showView("view-success");
}

// ══════════════════════════════════════════════════════════
// INIT
// ══════════════════════════════════════════════════════════
updateMemberNote();
