import * as faceapi from 'face-api.js';

const video = document.getElementById('video');
const overlay = document.getElementById('overlay');
const statusText = document.getElementById('status-text');
const statusIcon = document.getElementById('status-icon');
const statusBox = document.querySelector('.status-box');
const videoContainer = document.querySelector('.video-container');

// Configuration
const MIN_AGE = 18;
const REQUIRED_CONSECUTIVE_FRAMES = 10; // How many frames in a row they must be detected as 18+
let validFramesCount = 0;
let isProcessing = false;
let isVerified = false;

// Load Models
async function loadModels() {
  updateStatus('Carregando inteligência artificial...', 'loading');
  
  try {
    const MODEL_URL = '/models';
    
    // We use TinyFaceDetector for performance on the web
    await Promise.all([
      faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URL),
      faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URL), // optional, but good for alignment
      faceapi.nets.ageGenderNet.loadFromUri(MODEL_URL)
    ]);
    
    updateStatus('Modelos carregados. Iniciando câmera...', 'loading');
    startVideo();
  } catch (error) {
    console.error('Error loading models:', error);
    updateStatus('Erro ao carregar modelos da IA.', 'error');
  }
}

// Start Camera
function startVideo() {
  navigator.mediaDevices.getUserMedia({ 
    video: { 
      facingMode: "user"
    } 
  })
  .then(stream => {
    video.srcObject = stream;
  })
  .catch(err => {
    console.error('Camera error:', err);
    updateStatus('Erro ao acessar a câmera. Verifique as permissões.', 'error');
  });
}

// Video Play Event - Start processing faces
video.addEventListener('play', () => {
  // Set canvas dimensions to match video
  const displaySize = { width: video.width, height: video.height };
  faceapi.matchDimensions(overlay, displaySize);
  
  updateStatus('Aguardando rosto...', 'loading');
  videoContainer.classList.add('scanning');
  
  // Set interval for face detection
  setInterval(async () => {
    if (isProcessing || isVerified) return;
    isProcessing = true;
    
    try {
      const detections = await faceapi.detectAllFaces(video, new faceapi.TinyFaceDetectorOptions())
                                    .withFaceLandmarks()
                                    .withAgeAndGender();
      
      const resizedDetections = faceapi.resizeResults(detections, displaySize);
      
      // Clear previous drawings
      const ctx = overlay.getContext('2d');
      ctx.clearRect(0, 0, overlay.width, overlay.height);
      
      if (resizedDetections.length > 0) {
        // Find the main face (largest bounding box)
        const face = resizedDetections.sort((a, b) => b.detection.box.area - a.detection.box.area)[0];
        
        // Draw bounding box
        const drawBox = new faceapi.draw.DrawBox(face.detection.box, { 
          label: `${Math.round(face.age)} anos`,
          boxColor: face.age >= MIN_AGE ? '#22c55e' : '#ef4444' 
        });
        
        // Since we mirror the video via CSS, we don't necessarily need to mirror coordinates 
        // if the canvas is also overlayed correctly, but face-api draws on the original video frame.
        // It's usually fine as long as they overlay directly. Let's just draw.
        drawBox.draw(overlay);

        // Validation logic
        if (face.age >= MIN_AGE) {
          validFramesCount++;
          updateStatus(`Idade estimada: ${Math.round(face.age)} anos. Verificando... (${validFramesCount}/${REQUIRED_CONSECUTIVE_FRAMES})`, 'success');
          
          if (validFramesCount >= REQUIRED_CONSECUTIVE_FRAMES) {
            handleSuccess();
          }
        } else {
          validFramesCount = 0; // Reset
          updateStatus(`Idade estimada: ${Math.round(face.age)} anos. Mínimo de ${MIN_AGE} anos necessário.`, 'error');
        }
      } else {
        validFramesCount = 0; // Reset
        updateStatus('Nenhum rosto detectado. Olhe para a câmera.', 'loading');
      }
    } catch (e) {
      console.error(e);
    }
    
    isProcessing = false;
  }, 100); // 100ms interval ~ 10fps
});

function handleSuccess() {
  isVerified = true;
  videoContainer.classList.remove('scanning');
  updateStatus('Acesso Liberado! Redirecionando...', 'success');
  
  // Stop video stream
  const stream = video.srcObject;
  if (stream) {
    const tracks = stream.getTracks();
    tracks.forEach(track => track.stop());
  }
  
  // Redirect
  setTimeout(() => {
    window.location.href = '/home.html';
  }, 1500);
}

function updateStatus(text, type) {
  statusText.textContent = text;
  
  // Reset classes
  statusBox.className = 'status-box';
  statusIcon.className = '';
  
  if (type === 'loading') {
    statusIcon.className = 'loading-spinner';
  } else if (type === 'success') {
    statusBox.classList.add('success');
    statusIcon.innerHTML = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path><polyline points="22 4 12 14.01 9 11.01"></polyline></svg>`;
  } else if (type === 'error') {
    statusBox.classList.add('error');
    statusIcon.innerHTML = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"></circle><line x1="15" y1="9" x2="9" y2="15"></line><line x1="9" y1="9" x2="15" y2="15"></line></svg>`;
  }
}

// Start app
document.addEventListener('DOMContentLoaded', loadModels);
