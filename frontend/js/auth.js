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
const firestoreDb  = firebase.firestore();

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

// ── Tab Toggle ────────────────────────────────────────────────────────────────
function switchTab(tab) {
  document.querySelectorAll(".auth-tab").forEach(t  => t.classList.remove("active"));
  document.querySelectorAll(".auth-form").forEach(f => f.classList.remove("active"));
  document.getElementById(`tab-${tab}`).classList.add("active");
  document.getElementById(`form-${tab}`).classList.add("active");
}

// ── Signup ────────────────────────────────────────────────────────────────────
async function handleSignup() {
  const name     = document.getElementById("signup-name").value.trim();
  const email    = document.getElementById("signup-email").value.trim();
  const password = document.getElementById("signup-password").value;
  const semester = document.getElementById("signup-semester").value;

  if (!name || !email || !password || !semester)
    return showToast("error", "Missing Fields", "Please fill in all fields.");
  if (password.length < 6)
    return showToast("error", "Weak Password", "Password must be at least 6 characters.");

  const btn = document.getElementById("btn-signup");
  btn.disabled = true;
  btn.innerHTML = `<div class="spinner"></div> Creating account…`;

  try {
    // 1. Create Firebase Auth user
    const cred = await firebaseAuth.createUserWithEmailAndPassword(email, password);
    await cred.user.updateProfile({ displayName: name });

    // 2. Store profile in Firestore
    await firestoreDb.collection("users").doc(cred.user.uid).set({
      uid:       cred.user.uid,
      name,
      email:     email.toLowerCase(),
      semester,
      createdAt: firebase.firestore.FieldValue.serverTimestamp(),
    });

    await firebaseAuth.signOut(); // force them to log in
    showToast("success", "Account Created! 🎉", "Now sign in with your credentials.");
    // Clear fields
    ["signup-name","signup-email","signup-password"].forEach(id => {
      document.getElementById(id).value = "";
    });
    document.getElementById("signup-semester").value = "";
    setTimeout(() => switchTab("login"), 1000);

  } catch (err) {
    const msg = err.code === "auth/email-already-in-use" ? "Email already registered. Please log in."
              : err.code === "auth/invalid-email"         ? "Invalid email address."
              : err.message || "Signup failed.";
    showToast("error", "Signup Failed", msg);
  } finally {
    btn.disabled = false;
    btn.innerHTML = "Create Account";
  }
}

// ── Login ─────────────────────────────────────────────────────────────────────
async function handleLogin() {
  const email    = document.getElementById("login-email").value.trim();
  const password = document.getElementById("login-password").value;

  if (!email || !password)
    return showToast("error", "Missing Fields", "Enter your email and password.");

  const btn = document.getElementById("btn-login");
  btn.disabled = true;
  btn.innerHTML = `<div class="spinner"></div> Signing in…`;

  try {
    const cred    = await firebaseAuth.signInWithEmailAndPassword(email, password);
    const idToken = await cred.user.getIdToken();

    // Fetch user profile from Firestore
    const userDoc  = await firestoreDb.collection("users").doc(cred.user.uid).get();
    if (!userDoc.exists) {
      await firebaseAuth.signOut();
      return showToast("error", "Profile Not Found", "No account found. Please sign up first.");
    }
    const userData = userDoc.data();

    // Save to sessionStorage
    sessionStorage.setItem("idToken",  idToken);
    sessionStorage.setItem("uid",      cred.user.uid);
    sessionStorage.setItem("userName", userData.name);
    sessionStorage.setItem("semester", userData.semester);
    sessionStorage.setItem("email",    userData.email);

    showToast("success", `Welcome, ${userData.name}! 👋`, "Redirecting to registration…");
    setTimeout(() => { window.location.href = "form.html"; }, 900);

  } catch (err) {
    const msg = err.code === "auth/wrong-password"          ? "Incorrect password."
              : err.code === "auth/user-not-found"           ? "No account with that email."
              : err.code === "auth/invalid-email"            ? "Invalid email address."
              : err.code === "auth/invalid-credential"       ? "Incorrect email or password."
              : err.code === "auth/too-many-requests"        ? "Too many attempts. Try again later."
              : err.message || "Login failed.";
    showToast("error", "Login Failed", msg);
  } finally {
    btn.disabled = false;
    btn.innerHTML = "Sign In";
  }
}

// ── Auto-redirect if already logged in ───────────────────────────────────────
firebaseAuth.onAuthStateChanged(user => {
  if (user && sessionStorage.getItem("idToken")) {
    window.location.href = "form.html";
  }
});
