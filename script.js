const video = document.getElementById("video");
const startButton = document.getElementById("startButton");
const statusMessage = document.getElementById("statusMessage");
const filterButtons = document.querySelectorAll(".filter-button");
const videoOverlay = document.getElementById("videoOverlay");
const overlayMessage = document.getElementById("overlayMessage");
const pixelCanvas = document.getElementById("pixelCanvas");
const pixelSizeControl = document.getElementById("pixelSizeControl");
const pixelSizeRange = document.getElementById("pixelSizeRange");
const pixelSizeValue = document.getElementById("pixelSizeValue");

let currentStream = null;
let currentFilterClass = "filter-none";
let pixelSize = 8;
let currentCanvasEffect = null; // "pixelate" | "halftone" | null
let canvasEffectAnimationFrameId = null;
const offscreenCanvas = document.createElement("canvas");
const offscreenCtx = offscreenCanvas.getContext("2d");

async function startCamera() {
  // Stop any existing stream
  if (currentStream) {
    currentStream.getTracks().forEach((track) => track.stop());
    currentStream = null;
  }

  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    const msg =
      "Your browser does not support camera access via getUserMedia().";
    statusMessage.textContent = msg;
    overlayMessage.textContent = msg;
    videoOverlay.classList.remove("hidden");
    return;
  }

  try {
    statusMessage.textContent = "Requesting camera access...";
    overlayMessage.textContent = "";
    videoOverlay.classList.add("hidden");

    const constraints = {
      video: {
        width: { ideal: 1280 },
        height: { ideal: 720 },
        facingMode: "user", // front camera on phones
      },
      audio: false,
    };

    const stream = await navigator.mediaDevices.getUserMedia(constraints);
    currentStream = stream;
    video.srcObject = stream;

    statusMessage.textContent = "Camera live. Choose a filter!";
  } catch (error) {
    console.error("Error accessing camera:", error);

    let message = "Unable to access camera.";
    if (error.name === "NotAllowedError" || error.name === "PermissionDeniedError") {
      message =
        "Camera permission denied. Allow access in your browser settings and reload.";
    } else if (error.name === "NotFoundError" || error.name === "DevicesNotFoundError") {
      message = "No camera device found on this system.";
    } else if (
      location.protocol !== "https:" &&
      location.hostname !== "localhost"
    ) {
      message =
        "Camera access usually requires HTTPS or localhost. Serve this page via a local server.";
    }

    statusMessage.textContent = message;
    overlayMessage.textContent = message;
    videoOverlay.classList.remove("hidden");
  }
}

function startCanvasEffectLoop() {
  if (canvasEffectAnimationFrameId || !pixelCanvas) return;

  const render = () => {
    if (!currentCanvasEffect || !currentStream) {
      canvasEffectAnimationFrameId = null;
      return;
    }

    const videoWidth = video.videoWidth;
    const videoHeight = video.videoHeight;

    if (!videoWidth || !videoHeight) {
      canvasEffectAnimationFrameId = requestAnimationFrame(render);
      return;
    }

    pixelCanvas.width = videoWidth;
    pixelCanvas.height = videoHeight;

    const ctx = pixelCanvas.getContext("2d");

    if (currentCanvasEffect === "pixelate") {
      const size = Math.max(1, pixelSize);

      const cols = Math.max(1, Math.floor(videoWidth / size));
      const rows = Math.max(1, Math.floor(videoHeight / size));

      offscreenCanvas.width = cols;
      offscreenCanvas.height = rows;

      offscreenCtx.drawImage(video, 0, 0, cols, rows);

      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, videoWidth, videoHeight);
      ctx.drawImage(
        offscreenCanvas,
        0,
        0,
        cols,
        rows,
        0,
        0,
        videoWidth,
        videoHeight
      );
    } else if (currentCanvasEffect === "halftone") {
      const cellSize = 8; // size of each halftone cell in pixels
      const cols = Math.max(1, Math.floor(videoWidth / cellSize));
      const rows = Math.max(1, Math.floor(videoHeight / cellSize));

      offscreenCanvas.width = cols;
      offscreenCanvas.height = rows;

      // Downscale video to grid size
      offscreenCtx.drawImage(video, 0, 0, cols, rows);
      const imageData = offscreenCtx.getImageData(0, 0, cols, rows).data;

      ctx.clearRect(0, 0, videoWidth, videoHeight);
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, videoWidth, videoHeight);

      ctx.fillStyle = "#000000";
      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
          const index = (y * cols + x) * 4;
          const r = imageData[index];
          const g = imageData[index + 1];
          const b = imageData[index + 2];

          // Luminance (perceived brightness)
          const luminance = 0.299 * r + 0.587 * g + 0.114 * b;
          const darkness = 1 - luminance / 255; // 0 = white, 1 = black

          const maxRadius = cellSize * 0.5;
          const radius = darkness * maxRadius;
          if (radius <= 0.2) continue;

          const centerX = x * cellSize + cellSize / 2;
          const centerY = y * cellSize + cellSize / 2;

          ctx.beginPath();
          ctx.arc(centerX, centerY, radius, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    canvasEffectAnimationFrameId = requestAnimationFrame(render);
  };

  canvasEffectAnimationFrameId = requestAnimationFrame(render);
}

function stopCanvasEffectLoop() {
  if (canvasEffectAnimationFrameId) {
    cancelAnimationFrame(canvasEffectAnimationFrameId);
    canvasEffectAnimationFrameId = null;
  }
}

function setFilter(filterClass) {
  const isPixel = filterClass === "filter-pixelate";
  const isHalftone = filterClass === "filter-halftone";

  if (currentFilterClass) {
    video.classList.remove(currentFilterClass);
  }
  currentFilterClass = filterClass;

  if (!isPixel && !isHalftone) {
    video.classList.add(filterClass);
  }

  if (isPixel || isHalftone) {
    currentCanvasEffect = isPixel ? "pixelate" : "halftone";
    if (pixelCanvas) {
      pixelCanvas.classList.remove("hidden");
    }
    if (pixelSizeControl) {
      if (isPixel) {
        pixelSizeControl.classList.remove("hidden");
      } else {
        pixelSizeControl.classList.add("hidden");
      }
    }
    startCanvasEffectLoop();
  } else {
    currentCanvasEffect = null;
    if (pixelCanvas) {
      pixelCanvas.classList.add("hidden");
    }
    if (pixelSizeControl) {
      pixelSizeControl.classList.add("hidden");
    }
    stopCanvasEffectLoop();
  }

  filterButtons.forEach((btn) => {
    if (btn.dataset.filter === filterClass) {
      btn.classList.add("active");
    } else {
      btn.classList.remove("active");
    }
  });
}

startButton.addEventListener("click", () => {
  startCamera();
});

filterButtons.forEach((button) => {
  button.addEventListener("click", () => {
    const filterClass = button.dataset.filter;
    setFilter(filterClass);
  });
});

if (pixelSizeRange && pixelSizeValue) {
  pixelSize = parseInt(pixelSizeRange.value, 10) || pixelSize;
  pixelSizeValue.textContent = pixelSize;

  pixelSizeRange.addEventListener("input", () => {
    const value = parseInt(pixelSizeRange.value, 10) || 1;
    pixelSize = value;
    pixelSizeValue.textContent = value;
  });
}

// Initial state
setFilter("filter-none");