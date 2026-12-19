
const db = window.supabase.createClient(
  SUPABASE_URL,
  SUPABASE_KEY
);

const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);

let code = "";
let spinning = false;
let wheelAngle = 0;
let wheelNumbers = [];
let scratchInitialized = false;
let revealed = false;
let refreshTimer = null;

const colors = [
  "#c82c39",
  "#176c42",
  "#e4b83d",
  "#1b5682",
  "#9c3156",
  "#23856b",
  "#bb682e"
];

function status(message) {
  $("message").textContent = message;
}

// GET REMAINING NUMBERS FROM DATABASE
async function loadAvailableNumbers() {
  const { data, error } = await db.rpc(
    "get_available_numbers"
  );

  if (error) throw error;

  return data.map(item => Number(item.number));
}

// DRAW WHEEL
function drawWheel(numbers = wheelNumbers) {
  const canvas = $("wheelCanvas");
  const ctx = canvas.getContext("2d");

  const center = 300;
  const radius = 285;

  ctx.clearRect(0, 0, 600, 600);

  if (numbers.length === 0) {
    ctx.fillStyle = "#103426";
    ctx.beginPath();
    ctx.arc(center, center, radius, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#ffdb75";
    ctx.font = "bold 25px Arial";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("ALL NUMBERS DRAWN", center, center);

    return;
  }

  const slice = (Math.PI * 2) / numbers.length;

  numbers.forEach((number, i) => {
    const start = -Math.PI / 2 + i * slice;

    ctx.beginPath();
    ctx.moveTo(center, center);
    ctx.arc(center, center, radius, start, start + slice);
    ctx.closePath();

    ctx.fillStyle = colors[i % colors.length];
    ctx.fill();

    ctx.strokeStyle = "#ffe49a";
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.save();

    ctx.translate(center, center);
    ctx.rotate(start + slice / 2);

    ctx.fillStyle = "white";
    ctx.font = "bold 27px Arial";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    ctx.fillText(String(number), radius * 0.77, 0);

    ctx.restore();
  });

  // CENTER CIRCLE
  ctx.beginPath();
  ctx.arc(center, center, 45, 0, Math.PI * 2);

  ctx.fillStyle = "#f4d16b";
  ctx.fill();

  ctx.fillStyle = "#183c2a";
  ctx.font = "bold 19px Arial";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("GO!", center, center);
}

// REFRESH AVAILABLE NUMBERS
async function refreshWheel() {
  if (spinning) return;

  try {
    wheelNumbers = await loadAvailableNumbers();

    drawWheel();

    if (wheelNumbers.length === 0) {
      $("spinBtn").disabled = true;
      status("All 17 numbers have already been drawn! 🎄");
    }

  } catch (error) {
    status("Unable to refresh wheel: " + error.message);
  }
}

// VALIDATE USER CODE
async function enterCode() {
  code = $("codeInput").value.trim().toUpperCase();

  if (!code) {
    status("Please enter your code.");
    return;
  }

  $("enterBtn").disabled = true;
  status("Checking your code...");

  try {
    const { data, error } = await db.rpc("validate_code", {
      p_code: code
    });

    if (error) throw error;

    if (!data) {
      throw new Error("INVALID CODE.");
    }

    // CHECK PREVIOUS SPIN
    const { data: previousNumber, error: previousError } =
      await db.rpc("get_spin_number", {
        p_code: code
      });

    if (previousError) throw previousError;

    // LOAD AVAILABLE NUMBERS
    wheelNumbers = await loadAvailableNumbers();

    $("loginSection").classList.add("hidden");
    $("wheelSection").classList.remove("hidden");

    drawWheel();

    if (previousNumber !== null) {
      showPreviousResult(previousNumber);
    } else {
      if (wheelNumbers.length === 0) {
        $("spinBtn").disabled = true;
        status("All numbers have already been drawn.");
      } else {
        $("spinBtn").disabled = false;
        status("Code accepted! You can spin once. 🎄");
      }
    }

    // REFRESH FOR OTHER USERS' DRAWS
    if (refreshTimer) clearInterval(refreshTimer);

    refreshTimer = setInterval(async () => {
      if (!spinning) {
        await refreshWheel();
      }
    }, 5000);

  } catch (error) {
    status(error.message);
    $("enterBtn").disabled = false;
  }
}

$("enterBtn").addEventListener("click", enterCode);

$("codeInput").addEventListener("keydown", event => {
  if (event.key === "Enter") enterCode();
});

// SPIN WHEEL
async function spinWheel() {
  if (spinning || !code) return;

  if (wheelNumbers.length === 0) {
    status("No remaining numbers!");
    return;
  }

  spinning = true;
  $("spinBtn").disabled = true;

  status("Good luck! Your wheel is spinning... 🎡");

  try {
    // SERVER CONTROLS THE DRAW
    const { data: number, error } = await db.rpc("spin_code", {
      p_code: code
    });

    if (error) throw error;

    const selectedNumber = Number(number);

    // GET NUMBERS BEFORE ANIMATION
    // Include the selected number in case another
    // user drew it during our last refresh.
    let animationNumbers = [...wheelNumbers];

    if (!animationNumbers.includes(selectedNumber)) {
      animationNumbers.push(selectedNumber);
      animationNumbers.sort((a, b) => a - b);
    }

    wheelNumbers = animationNumbers;

    drawWheel();

    // FIND THE SELECTED NUMBER'S SLICE
    const index = animationNumbers.indexOf(selectedNumber);

    const slice = 360 / animationNumbers.length;

    // Canvas starts at -90 degrees.
    // Pointer is also at -90 degrees.
    const target =
      (-(index + 0.5) * slice + 360) % 360;

    const current = ((wheelAngle % 360) + 360) % 360;

    const adjustment =
      (target - current + 360) % 360;

    wheelAngle += 360 * 7 + adjustment;

    $("wheel").style.transform =
      `rotate(${wheelAngle}deg)`;

    // WAIT FOR WHEEL ANIMATION
    setTimeout(async () => {
      $("numberResult").textContent =
        "YOUR NUMBER: " + selectedNumber;

      $("scratchSection").classList.remove("hidden");

      status(
        "You got number " +
        selectedNumber +
        "! Scratch your card. 🎁"
      );

      setupScratch();

      // REMOVE THE DRAWN NUMBER
      try {
        wheelNumbers = await loadAvailableNumbers();
        drawWheel();

        if (wheelNumbers.length === 0) {
          status(
            "Congratulations! You got the last number! 🎉"
          );
        }

      } catch (error) {
        status("Draw saved. Refreshing wheel failed: " + error.message);
      }

      spinning = false;

      if (wheelNumbers.length === 0) {
        $("spinBtn").disabled = true;
      }

    }, 5300);

  } catch (error) {
    status(error.message);

    spinning = false;

    // CHECK IF DRAW WAS ALREADY SAVED
    try {
      const { data: previousNumber } = await db.rpc(
        "get_spin_number",
        { p_code: code }
      );

      if (previousNumber !== null && previousNumber !== undefined) {
        showPreviousResult(previousNumber);
        wheelNumbers = await loadAvailableNumbers();
        drawWheel();
      } else {
        $("spinBtn").disabled = false;
        await refreshWheel();
      }

    } catch (recoveryError) {
      status(recoveryError.message);
    }
  }
}

$("spinBtn").addEventListener("click", spinWheel);

// SHOW PREVIOUS RESULT AFTER REFRESH
function showPreviousResult(number) {
  $("spinBtn").disabled = true;

  $("numberResult").textContent =
    "YOUR NUMBER: " + number;

  $("scratchSection").classList.remove("hidden");

  status(
    "Your spin is already recorded. Scratch to reveal!"
  );

  setupScratch();
}

// SCRATCH CARD
function setupScratch() {
  if (scratchInitialized) return;

  scratchInitialized = true;

  const canvas = $("scratchCanvas");

  const ctx = canvas.getContext("2d", {
    willReadFrequently: true
  });

  // SCRATCH COVER
  ctx.globalCompositeOperation = "source-over";

  ctx.fillStyle = "#b99a56";
  ctx.fillRect(0, 0, 600, 300);

  ctx.fillStyle = "#fff0bb";
  ctx.font = "bold 40px Arial";
  ctx.textAlign = "center";

  ctx.fillText("SCRATCH HERE", 300, 140);

  ctx.font = "30px Arial";
  ctx.fillText("🎁 ✨ 🎄", 300, 195);

  let drawing = false;
  let lastCheck = 0;

  function position(event) {
    const rect = canvas.getBoundingClientRect();

    return {
      x: (event.clientX - rect.left) *
        canvas.width / rect.width,

      y: (event.clientY - rect.top) *
        canvas.height / rect.height
    };
  }

  function scratch(event) {
    const point = position(event);

    ctx.globalCompositeOperation = "destination-out";

    ctx.beginPath();

    ctx.arc(
      point.x,
      point.y,
      35,
      0,
      Math.PI * 2
    );

    ctx.fill();
  }

  canvas.addEventListener("pointerdown", event => {
    if (revealed) return;

    drawing = true;

    canvas.setPointerCapture(event.pointerId);

    scratch(event);
  });

  canvas.addEventListener("pointermove", event => {
    if (!drawing || revealed) return;

    scratch(event);

    const now = Date.now();

    if (now - lastCheck > 350) {
      lastCheck = now;
      checkScratch();
    }
  });

  canvas.addEventListener("pointerup", () => {
    drawing = false;
    checkScratch();
  });

  canvas.addEventListener("pointercancel", () => {
    drawing = false;
  });

  function checkScratch() {
    if (revealed) return;

    const pixels = ctx.getImageData(
      0,
      0,
      canvas.width,
      canvas.height
    ).data;

    let cleared = 0;
    let checked = 0;

    for (let i = 3; i < pixels.length; i += 16) {
      checked++;

      if (pixels[i] < 50) {
        cleared++;
      }
    }

    const percentage = cleared / checked;

    if (percentage >= 0.4) {
      revealName();
    }
  }
}

// REVEAL NAME
async function revealName() {
  if (revealed) return;

  revealed = true;

  status("Revealing your name...");

  try {
    const { data, error } = await db.rpc("reveal_code", {
      p_code: code
    });

    if (error) throw error;

    $("answer").textContent = "🎉 " + data + " 🎉";

    $("scratchCanvas").style.display = "none";

    status(
      "Congratulations! Your name has been revealed! ❤️"
    );

  } catch (error) {
    revealed = false;
    status(error.message);
  }
}

// RESTORE CODE FROM GENERATOR LINK
const incomingCode = params.get("code");

if (incomingCode) {
  $("codeInput").value = incomingCode.toUpperCase();
}
