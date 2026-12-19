
const db = window.supabase.createClient(
  SUPABASE_URL,
  SUPABASE_KEY
);

const generateBtn = document.getElementById("generateBtn");
const copyBtn = document.getElementById("copyBtn");
const proceedBtn = document.getElementById("proceedBtn");

const startSection = document.getElementById("startSection");
const codeSection = document.getElementById("codeSection");

const generatedCode = document.getElementById("generatedCode");
const message = document.getElementById("message");

let currentCode = "";

function getClaimToken() {
  let token = localStorage.getItem("secret_santa_claim_token");

  if (!token) {
    token = crypto.randomUUID();
    localStorage.setItem("secret_santa_claim_token", token);
  }

  return token;
}

function displayCode(code) {
  currentCode = code;
  generatedCode.textContent = code;

  startSection.classList.add("hidden");
  codeSection.classList.remove("hidden");
}

async function recoverCode() {
  const token = localStorage.getItem("secret_santa_claim_token");

  if (!token) return;

  const { data, error } = await db.rpc("claim_code", {
    p_token: token
  });

  if (!error && data) {
    displayCode(data);
  }
}

generateBtn.addEventListener("click", async () => {
  generateBtn.disabled = true;
  message.textContent = "Generating your secret code...";

  try {
    const { data, error } = await db.rpc("claim_code", {
      p_token: getClaimToken()
    });

    if (error) throw error;

    displayCode(data);
    message.textContent = "Your code is ready! Keep it safe. 🎁";

  } catch (error) {
    message.textContent = error.message;
    generateBtn.disabled = false;
  }
});

copyBtn.addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(currentCode);
    message.textContent = "Code copied successfully! ❤️";
  } catch {
    message.textContent = "Please copy your code manually.";
  }
});

proceedBtn.addEventListener("click", () => {
  if (!currentCode) return;

  window.location.href =
    "../spin-wheel/index.html?code=" +
    encodeURIComponent(currentCode);
});

recoverCode();
