const video = document.getElementById("webcam");
const canvas = document.getElementById("overlay");
const ctx = canvas.getContext("2d");

const startBtn = document.getElementById("startBtn");
const stopBtn = document.getElementById("stopBtn");
const resetBtn = document.getElementById("resetBtn");
const fullscreenBtn = document.getElementById("fullscreenBtn");
const exportBtn = document.getElementById("exportBtn");
const clearLogBtn = document.getElementById("clearLogBtn");

const placeholder = document.getElementById("placeholder");
const loading = document.getElementById("loading");
const statusDot = document.getElementById("statusDot");
const statusText = document.getElementById("statusText");
const modelText = document.getElementById("modelText");
const toast = document.getElementById("toast");

const confidenceInput = document.getElementById("confidenceInput");
const confidenceText = document.getElementById("confidenceText");
const trackTimeInput = document.getElementById("trackTimeInput");
const personAlertInput = document.getElementById("personAlertInput");

let model = null;
let modelPromise = null;
let stream = null;
let detecting = false;
let rafId = null;
let lastDetectAt = 0;
let trackedObjects = [];
let hasAlertedPerson = false;

let counts = { person: 0, motorbike: 0, car: 0 };
let liveCounts = { person: 0, motorbike: 0, car: 0 };
let logs = [];

const labels = { person: "People", motorbike: "Motorcycles", car: "Cars" };
const colors = { person: "#c59d5f", motorbike: "#d88c4a", car: "#2d6a4f" };

window.addEventListener("load", () => {
  warmupModel();
});

confidenceInput.addEventListener("input", () => {
  confidenceText.textContent = `${confidenceInput.value}%`;
});

startBtn.addEventListener("click", startCamera);
stopBtn.addEventListener("click", stopCamera);
resetBtn.addEventListener("click", resetCounts);
fullscreenBtn.addEventListener("click", openFullscreen);
exportBtn.addEventListener("click", exportCSV);
clearLogBtn.addEventListener("click", clearLog);

function updateClock() {
  document.getElementById("clock").textContent = new Date().toLocaleTimeString("th-TH", { hour12: false });
}
setInterval(updateClock, 1000);
updateClock();

function warmupModel() {
  if (model || modelPromise) return modelPromise;
  modelText.textContent = "Preparing model";
  modelPromise = cocoSsd.load()
    .then(loadedModel => {
      model = loadedModel;
      modelText.textContent = "AI model ready";
      addLog("SYSTEM", "AI model ready");
      return model;
    })
    .catch(error => {
      modelText.textContent = "Model load failed";
      addLog("ERROR", error.message);
      throw error;
    });
  return modelPromise;
}

async function startCamera() {
  startBtn.disabled = true;
  loading.classList.remove("hidden");

  try {
    // เปิดกล้องก่อน เพื่อให้ผู้ใช้เห็นภาพเร็วขึ้น
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: "environment" },
          width: { ideal: 960 },
          height: { ideal: 540 }
        },
        audio: false
      });
    } catch {
      stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
    }

    video.srcObject = stream;
    await video.play();

    resizeCanvas();
    placeholder.classList.add("hidden");
    statusDot.classList.add("live");
    statusText.textContent = "Live";
    stopBtn.disabled = false;

    addLog("SYSTEM", "Camera started");

    // โหลด model แบบ background ถ้ายังไม่พร้อม
    if (!model) {
      modelText.textContent = "Loading AI model";
      await warmupModel();
    }

    loading.classList.add("hidden");
    detecting = true;
    detectLoop();

  } catch (error) {
    console.error(error);
    loading.classList.add("hidden");
    startBtn.disabled = false;
    stopBtn.disabled = true;
    showToast("Cannot open camera");
    addLog("ERROR", error.message);
  }
}

function stopCamera() {
  detecting = false;
  if (rafId) cancelAnimationFrame(rafId);

  if (stream) {
    stream.getTracks().forEach(track => track.stop());
  }

  stream = null;
  video.srcObject = null;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  trackedObjects = [];

  placeholder.classList.remove("hidden");
  loading.classList.add("hidden");
  statusDot.classList.remove("live");
  statusText.textContent = "Offline";

  startBtn.disabled = false;
  stopBtn.disabled = true;

  addLog("SYSTEM", "Camera stopped");
}

function resizeCanvas() {
  const w = video.videoWidth || 960;
  const h = video.videoHeight || 540;
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
}

async function detectLoop(timestamp = 0) {
  if (!detecting) return;

  // ลดความถี่ inference เพื่อให้เปิดและใช้งานลื่นขึ้น
  if (timestamp - lastDetectAt < 850) {
    rafId = requestAnimationFrame(detectLoop);
    return;
  }
  lastDetectAt = timestamp;

  if (!model || video.readyState < 2) {
    rafId = requestAnimationFrame(detectLoop);
    return;
  }

  resizeCanvas();

  const predictions = await model.detect(video);
  const minScore = Number(confidenceInput.value) / 100;

  liveCounts = { person: 0, motorbike: 0, car: 0 };
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  for (const pred of predictions) {
    if (pred.score < minScore) continue;

    const mappedClass = mapClass(pred.class);
    if (!mappedClass) continue;

    liveCounts[mappedClass]++;

    const [x, y, width, height] = pred.bbox;
    drawBox(x, y, width, height, mappedClass, pred.score);

    if (isNewObject([x, y, width, height], mappedClass)) {
      counts[mappedClass]++;
      addLog(mappedClass.toUpperCase(), `${labels[mappedClass]} counted: ${counts[mappedClass]}`);
      checkAlert(mappedClass);
    }
  }

  cleanOldTrackedObjects();
  updateDisplay();

  rafId = requestAnimationFrame(detectLoop);
}

function mapClass(className) {
  if (className === "person") return "person";
  if (className === "motorcycle") return "motorbike";
  if (className === "car") return "car";
  return null;
}

function drawBox(x, y, width, height, className, score) {
  ctx.strokeStyle = colors[className];
  ctx.lineWidth = 3;
  ctx.strokeRect(x, y, width, height);

  const text = `${labels[className]} ${Math.round(score * 100)}%`;
  ctx.font = "15px Arial";
  const textWidth = ctx.measureText(text).width + 16;

  ctx.fillStyle = "rgba(17, 16, 15, 0.82)";
  ctx.fillRect(x, Math.max(0, y - 30), textWidth, 26);

  ctx.fillStyle = "#fffaf3";
  ctx.fillText(text, x + 8, Math.max(18, y - 11));
}

function calculateIoU(box1, box2) {
  const [x1, y1, w1, h1] = box1;
  const [x2, y2, w2, h2] = box2;

  const xi1 = Math.max(x1, x2);
  const yi1 = Math.max(y1, y2);
  const xi2 = Math.min(x1 + w1, x2 + w2);
  const yi2 = Math.min(y1 + h1, y2 + h2);

  const interArea = Math.max(0, xi2 - xi1) * Math.max(0, yi2 - yi1);
  const unionArea = w1 * h1 + w2 * h2 - interArea;

  if (unionArea <= 0) return 0;
  return interArea / unionArea;
}

function isNewObject(newBox, className) {
  const now = Date.now();

  for (const obj of trackedObjects) {
    if (obj.className === className && calculateIoU(obj.bbox, newBox) > 0.45) {
      obj.bbox = newBox;
      obj.lastSeen = now;
      return false;
    }
  }

  trackedObjects.push({ className, bbox: newBox, lastSeen: now });
  return true;
}

function cleanOldTrackedObjects() {
  const now = Date.now();
  const maxAge = Number(trackTimeInput.value);
  trackedObjects = trackedObjects.filter(obj => now - obj.lastSeen < maxAge);
}

function updateDisplay() {
  document.getElementById("personCount").textContent = counts.person;
  document.getElementById("motorbikeCount").textContent = counts.motorbike;
  document.getElementById("carCount").textContent = counts.car;

  document.getElementById("personLive").textContent = liveCounts.person;
  document.getElementById("motorbikeLive").textContent = liveCounts.motorbike;
  document.getElementById("carLive").textContent = liveCounts.car;
}

function resetCounts() {
  counts = { person: 0, motorbike: 0, car: 0 };
  liveCounts = { person: 0, motorbike: 0, car: 0 };
  trackedObjects = [];
  hasAlertedPerson = false;
  updateDisplay();
  addLog("SYSTEM", "Counters reset");
}

function checkAlert(className) {
  if (className !== "person") return;

  const target = Number(personAlertInput.value || 0);
  if (!hasAlertedPerson && target > 0 && counts.person >= target) {
    hasAlertedPerson = true;
    showToast(`People count reached ${target}`);
    addLog("ALERT", `People count reached ${target}`);
  }
}

function showToast(message) {
  toast.textContent = message;
  toast.classList.add("show");
  setTimeout(() => toast.classList.remove("show"), 3000);
}

function addLog(type, message) {
  const time = new Date().toLocaleTimeString("th-TH", { hour12: false });
  const item = { time, type, message };
  logs.push(item);

  const div = document.createElement("div");
  div.className = "log-item";
  div.innerHTML = `<span class="log-time">${time}</span><span class="log-type">${type}</span><span>${message}</span>`;

  const logList = document.getElementById("logList");
  logList.prepend(div);
}

function clearLog() {
  logs = [];
  document.getElementById("logList").innerHTML = "";
  addLog("SYSTEM", "Log cleared");
}

function exportCSV() {
  const rows = [
    ["time", "type", "message"],
    ...logs.map(log => [log.time, log.type, log.message]),
    [],
    ["summary"],
    ["person", counts.person],
    ["motorbike", counts.motorbike],
    ["car", counts.car]
  ];

  const csv = "\uFEFF" + rows
    .map(row => row.map(cell => `"${String(cell ?? "").replaceAll('"', '""')}"`).join(","))
    .join("\n");

  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);

  const link = document.createElement("a");
  link.href = url;
  link.download = `object-counter-${new Date().toISOString().slice(0, 10)}.csv`;
  link.click();

  URL.revokeObjectURL(url);
  addLog("SYSTEM", "CSV exported");
}

function openFullscreen() {
  const target = document.querySelector(".camera-frame");
  if (target.requestFullscreen) target.requestFullscreen();
  else if (target.webkitRequestFullscreen) target.webkitRequestFullscreen();
  else if (target.msRequestFullscreen) target.msRequestFullscreen();
}
