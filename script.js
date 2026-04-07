const video = document.getElementById('video');
const canvas = document.getElementById('overlay');
const btnRestart = document.getElementById('btn-restart');
const resContent = document.getElementById('results-content');
const loader = document.getElementById('loader');

let isDetectionActive = true;
let detectionLoop;

async function setup() {
    const MODEL_URL = 'https://cdn.jsdelivr.net/npm/@vladmandic/face-api/model/';
    await Promise.all([
        faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URL),
        faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URL),
        faceapi.nets.ageGenderNet.loadFromUri(MODEL_URL)
    ]);
    loader.style.display = 'none';
    startStream();
}

function startStream() {
    navigator.mediaDevices.getUserMedia({ 
        video: { width: 1280, height: 720, facingMode: 'user' } 
    }).then(stream => {
        video.srcObject = stream;
    });
}

video.addEventListener('play', () => {
    const displaySize = { width: video.offsetWidth, height: video.offsetHeight };
    faceapi.matchDimensions(canvas, displaySize);
    
    runDetection(displaySize);
});

async function runDetection(displaySize) {
    if (!isDetectionActive) return;

    const detection = await faceapi.detectSingleFace(
        video, 
        new faceapi.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: 0.5 })
    ).withFaceLandmarks().withAgeAndGender();

    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    if (detection) {
        const resized = faceapi.resizeResults(detection, displaySize);
        
        // Gambar titik manik & garis wajah lebih presisi
        faceapi.draw.drawFaceLandmarks(canvas, resized);

        // Jika akurasi deteksi tinggi (> 80%), hentikan kamera
        if (detection.detection.score > 0.8) {
            stopScan(resized, detection);
            return; // Hentikan loop
        }
    }

    if (isDetectionActive) {
        requestAnimationFrame(() => runDetection(displaySize));
    }
}

function stopScan(resized, rawData) {
    isDetectionActive = false;
    
    // Hentikan video stream agar kamera mati/beku
    const stream = video.srcObject;
    stream.getTracks().forEach(track => track.enabled = false);

    // Hitung Deskripsi
    const gender = rawData.gender === 'male' ? 'Laki-laki' : 'Perempuan';
    const age = Math.round(rawData.age);
    
    // Tampilkan Hasil di UI
    resContent.innerHTML = `
        <div class="data-row">
            <span class="label">Bentuk Wajah</span>
            <span class="value">${analyzeShape(rawData.landmarks)}</span>
        </div>
        <div class="data-row">
            <span class="label">Estimasi Umur</span>
            <span class="value">${age} Tahun</span>
        </div>
        <div class="data-row">
            <span class="label">Gender</span>
            <span class="value">${gender}</span>
        </div>
        <div class="data-row">
            <span class="label">Akurasi Sensor</span>
            <span class="value">${Math.round(rawData.detection.score * 100)}%</span>
        </div>
    `;

    btnRestart.style.display = 'block';
    document.getElementById('scan-line').style.display = 'none';
}

function analyzeShape(landmarks) {
    const jaw = landmarks.getJawOutline();
    const width = Math.abs(jaw[16].x - jaw[0].x);
    const height = Math.abs(jaw[8].y - landmarks.getNose()[0].y) * 1.5;
    const ratio = width / height;

    if (ratio > 0.9) return "Square / Round";
    if (ratio < 0.75) return "Long / Oval";
    return "Heart / Oval";
}

btnRestart.addEventListener('click', () => {
    isDetectionActive = true;
    btnRestart.style.display = 'none';
    resContent.innerHTML = '<div class="placeholder-text">Menunggu pemindaian...</div>';
    document.getElementById('scan-line').style.display = 'block';
    
    // Aktifkan kembali kamera
    const stream = video.srcObject;
    stream.getTracks().forEach(track => track.enabled = true);
    
    runDetection({ width: video.offsetWidth, height: video.offsetHeight });
});

setup();
