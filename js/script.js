
/* ==========================================================
   SYNTHORA — MUSIC INTELLIGENCE SYSTEM
   Audio Analyzer • Spectrum • Beat Engine • BPM Detector
   ========================================================== */

"use strict";

/* ==========================================================
   1. ELEMENTOS DA INTERFACE
   ========================================================== */

const startButton = document.getElementById("startButton");
const statusElement = document.getElementById("status");
const messageElement = document.getElementById("message");

const canvas = document.getElementById("visualizer");
const ctx = canvas?.getContext("2d");

const lowDisplay = document.getElementById("low");
const midDisplay = document.getElementById("mid");
const highDisplay = document.getElementById("high");
const frequencyDisplay = document.getElementById("frequency");

const beatCounter = document.getElementById("beatCounter");
const beatPulseIndicator = document.getElementById("beatPulseIndicator");

/* ==========================================================
   2. EXIBIÇÃO DO BPM
   ========================================================== */

let bpmDisplay = document.getElementById("bpm");

function createBpmDisplay() {
    if (bpmDisplay) return;

    const reference = beatCounter?.closest(".beat-content")
        || beatCounter?.parentElement
        || beatPulseIndicator?.parentElement;

    if (!reference) return;

    const wrapper = document.createElement("div");
    wrapper.className = "synthora-bpm";

    wrapper.style.cssText = `
        display:flex;
        align-items:center;
        gap:10px;
        margin-top:12px;
        font-family:inherit;
    `;

    const label = document.createElement("span");
    label.textContent = "BPM";

    label.style.cssText = `
        color:#a1a1aa;
        font-size:12px;
        letter-spacing:2px;
        font-weight:700;
    `;

    bpmDisplay = document.createElement("strong");
    bpmDisplay.id = "bpm";
    bpmDisplay.textContent = "--";

    bpmDisplay.style.cssText = `
        color:#22d3ee;
        font-size:24px;
        font-weight:800;
        font-variant-numeric:tabular-nums;
    `;

    wrapper.append(label, bpmDisplay);
    reference.appendChild(wrapper);
}

createBpmDisplay();

/* ==========================================================
   3. ESTADO DO SISTEMA
   ========================================================== */

let audioContext = null;
let analyser = null;
let microphone = null;
let audioStream = null;

let frequencyData = null;
let frequencyFloatData = null;

let animationId = null;

let isRunning = false;
let isStarting = false;

/* ==========================================================
   4. CONFIGURAÇÕES DE ANÁLISE
   ========================================================== */

const FFT_SIZE = 4096;
const SMOOTHING = 0.72;

const FREQUENCY_BANDS = {
    low: {
        min: 20,
        max: 250
    },

    mid: {
        min: 250,
        max: 4000
    },

    high: {
        min: 4000,
        max: 12000
    }
};

const MIN_AUDIO_DB = -85;
const MAX_AUDIO_DB = -35;

/* ==========================================================
   5. BEAT ENGINE E BPM
   ========================================================== */

let beatCount = 0;
let lastBeatTime = 0;
let previousBassEnergy = 0;

let bassHistory = [];
let beatIntervals = [];

let currentBpm = null;
let beatPulse = 0;

const BEAT_CONFIG = {
    minInterval: 230,
    maxInterval: 1500,

    sensitivity: 1.32,

    historySize: 45,

    minEnergy: 0.0008,

    bpmMin: 50,
    bpmMax: 200,

    intervalHistorySize: 9
};

/* ==========================================================
   6. FUNÇÕES UTILITÁRIAS
   ========================================================== */

function setMessage(text) {
    if (messageElement) {
        messageElement.textContent = text;
    }
}

function setStatus(text, active) {
    if (!statusElement) return;

    statusElement.textContent = text;

    statusElement.classList.toggle(
        "active",
        Boolean(active)
    );
}

function resetAudioMetrics() {
    if (lowDisplay) lowDisplay.textContent = "0%";
    if (midDisplay) midDisplay.textContent = "0%";
    if (highDisplay) highDisplay.textContent = "0%";

    if (frequencyDisplay) {
        frequencyDisplay.textContent = "0 Hz";
    }
}

function resetBeatEngine() {
    beatCount = 0;
    lastBeatTime = 0;

    previousBassEnergy = 0;

    bassHistory = [];
    beatIntervals = [];

    currentBpm = null;
    beatPulse = 0;

    if (beatCounter) {
        beatCounter.textContent = "0";
    }

    if (bpmDisplay) {
        bpmDisplay.textContent = "--";
    }

    beatPulseIndicator?.classList.remove("beat-active");
}

/* ==========================================================
   7. DIMENSIONAMENTO DO CANVAS
   ========================================================== */

function resizeCanvas() {
    if (!canvas || !ctx) return;

    const rect = canvas.getBoundingClientRect();

    const dpr = Math.max(
        1,
        window.devicePixelRatio || 1
    );

    if (!rect.width || !rect.height) return;

    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

window.addEventListener("resize", resizeCanvas);

resizeCanvas();

/* ==========================================================
   8. CONVERSÃO DE FREQUÊNCIA PARA ÍNDICE FFT
   ========================================================== */

function frequencyToBin(frequency) {
    if (!audioContext || !analyser) return 0;

    const binWidth =
        audioContext.sampleRate / analyser.fftSize;

    return Math.floor(frequency / binWidth);
}

/* ==========================================================
   9. ANÁLISE DAS FAIXAS DE FREQUÊNCIA
   ========================================================== */

function calculateFrequencyBand(data, minHz, maxHz) {
    if (!data || !audioContext || !analyser) {
        return 0;
    }

    const start = Math.max(
        0,
        frequencyToBin(minHz)
    );

    const end = Math.min(
        data.length,
        Math.ceil(
            maxHz / (
                audioContext.sampleRate / analyser.fftSize
            )
        )
    );

    let totalPower = 0;
    let validBins = 0;

    for (let i = start; i < end; i++) {

        const db = data[i];

        if (!Number.isFinite(db) || db <= -100) {
            continue;
        }

        const amplitude = Math.pow(10, db / 20);

        totalPower += amplitude * amplitude;

        validBins++;
    }

    if (!validBins || totalPower <= 0) {
        return 0;
    }

    const rms = Math.sqrt(
        totalPower / validBins
    );

    const dbValue = 20 * Math.log10(
        Math.max(rms, 1e-8)
    );

    const percentage =
        ((dbValue - MIN_AUDIO_DB) /
        (MAX_AUDIO_DB - MIN_AUDIO_DB)) * 100;

    return Math.round(
        Math.max(0, Math.min(100, percentage))
    );
}

/* ==========================================================
   10. ANÁLISE DA ENERGIA DOS GRAVES
   ========================================================== */

function analyzeBassEnergy() {
    if (!analyser || !frequencyFloatData) {
        return 0;
    }

    analyser.getFloatFrequencyData(
        frequencyFloatData
    );

    const start = Math.max(
        0,
        frequencyToBin(40)
    );

    const end = Math.min(
        frequencyFloatData.length,
        Math.ceil(
            180 / (
                audioContext.sampleRate / analyser.fftSize
            )
        )
    );

    let totalPower = 0;
    let validBins = 0;

    for (let i = start; i < end; i++) {

        const db = frequencyFloatData[i];

        if (!Number.isFinite(db) || db <= -100) {
            continue;
        }

        const amplitude = Math.pow(10, db / 20);

        totalPower += amplitude * amplitude;

        validBins++;
    }

    if (!validBins) return 0;

    return Math.sqrt(
        totalPower / validBins
    );
}

/* ==========================================================
   11. CÁLCULO DO BPM
   ========================================================== */

function getMedian(values) {
    if (!values.length) return null;

    const sorted = [...values].sort(
        (a, b) => a - b
    );

    const middle = Math.floor(
        sorted.length / 2
    );

    return sorted.length % 2
        ? sorted[middle]
        : (
            sorted[middle - 1] +
            sorted[middle]
        ) / 2;
}

function updateBpm(now) {
    if (!lastBeatTime) return;

    const interval = now - lastBeatTime;

    if (
        interval < BEAT_CONFIG.minInterval ||
        interval > BEAT_CONFIG.maxInterval
    ) {
        return;
    }

    const bpm = 60000 / interval;

    if (
        bpm < BEAT_CONFIG.bpmMin ||
        bpm > BEAT_CONFIG.bpmMax
    ) {
        return;
    }

    beatIntervals.push(interval);

    if (
        beatIntervals.length >
        BEAT_CONFIG.intervalHistorySize
    ) {
        beatIntervals.shift();
    }

    const medianInterval = getMedian(
        beatIntervals
    );

    if (!medianInterval) return;

    const estimatedBpm = Math.round(
        60000 / medianInterval
    );

    if (
        estimatedBpm >= BEAT_CONFIG.bpmMin &&
        estimatedBpm <= BEAT_CONFIG.bpmMax
    ) {
        currentBpm = estimatedBpm;

        if (bpmDisplay) {
            bpmDisplay.textContent = String(currentBpm);
        }
    }
}

/* ==========================================================
   12. REGISTRO DE BATIDAS
   ========================================================== */

function registerBeat(now) {

    if (lastBeatTime) {
        updateBpm(now);
    }

    lastBeatTime = now;

    beatCount++;

    beatPulse = 1;

    if (beatCounter) {
        beatCounter.textContent = String(beatCount);
    }

    if (beatPulseIndicator) {

        beatPulseIndicator.classList.remove(
            "beat-active"
        );

        void beatPulseIndicator.offsetWidth;

        beatPulseIndicator.classList.add(
            "beat-active"
        );
    }

    console.log(
        "SYNTHORA | Beat detectado:",
        beatCount,
        currentBpm ? `| ${currentBpm} BPM` : ""
    );
}

/* ==========================================================
   13. DETECÇÃO ADAPTATIVA DE BATIDAS
   ========================================================== */

function detectBeat() {
    if (!analyser || !audioContext) return;

    const now = performance.now();

    const bassEnergy = analyzeBassEnergy();

    const averageEnergy = bassHistory.length

        ? bassHistory.reduce(
            (sum, value) => sum + value,
            0
        ) / bassHistory.length

        : 0;

    const threshold = Math.max(
        averageEnergy * BEAT_CONFIG.sensitivity,
        BEAT_CONFIG.minEnergy
    );

    const energyIncreased =
        bassEnergy > threshold;

    const suddenAttack =
        bassEnergy > previousBassEnergy * 1.12;

    const cooldownPassed =
        now - lastBeatTime >= BEAT_CONFIG.minInterval;

    if (
        bassHistory.length >= 8 &&
        energyIncreased &&
        suddenAttack &&
        cooldownPassed
    ) {
        registerBeat(now);
    }

    previousBassEnergy = bassEnergy;

    bassHistory.push(bassEnergy);

    if (
        bassHistory.length >
        BEAT_CONFIG.historySize
    ) {
        bassHistory.shift();
    }
}

/* ==========================================================
   14. VISUALIZADOR DE ESPECTRO
   ========================================================== */

function drawVisualizer() {

    if (
        !isRunning ||
        !analyser ||
        !canvas ||
        !ctx
    ) {
        return;
    }

    animationId = requestAnimationFrame(
        drawVisualizer
    );

    analyser.getByteFrequencyData(
        frequencyData
    );

    const width = canvas.clientWidth;
    const height = canvas.clientHeight;

    if (!width || !height) return;

    ctx.clearRect(
        0,
        0,
        width,
        height
    );

    const barCount = 90;
    const gap = 3;

    const barWidth = Math.max(
        1,
        width / barCount - gap
    );

    const gradient = ctx.createLinearGradient(
        0,
        height,
        width,
        0
    );

    gradient.addColorStop(0, "#9333ea");
    gradient.addColorStop(0.5, "#c084fc");
    gradient.addColorStop(1, "#22d3ee");

    ctx.fillStyle = gradient;

    for (let i = 0; i < barCount; i++) {

        const index = Math.floor(
            i * frequencyData.length / barCount
        );

        const value =
            frequencyData[index] / 255;

        const barHeight = Math.max(
            3,
            value * height * 0.9
        );

        const x = i * (barWidth + gap);

        const y = (
            height - barHeight
        ) / 2;

        ctx.beginPath();

        if (typeof ctx.roundRect === "function") {

            ctx.roundRect(
                x,
                y,
                barWidth,
                barHeight,
                4
            );

        } else {

            ctx.rect(
                x,
                y,
                barWidth,
                barHeight
            );
        }

        ctx.fill();
    }

    detectBeat();

    beatPulse *= 0.90;

    updateMetrics();
}

/* ==========================================================
   15. ATUALIZAÇÃO DOS INDICADORES
   ========================================================== */

function updateMetrics() {

    if (
        !analyser ||
        !frequencyFloatData ||
        !frequencyData
    ) {
        return;
    }

    analyser.getFloatFrequencyData(
        frequencyFloatData
    );

    const low = calculateFrequencyBand(
        frequencyFloatData,
        FREQUENCY_BANDS.low.min,
        FREQUENCY_BANDS.low.max
    );

    const mid = calculateFrequencyBand(
        frequencyFloatData,
        FREQUENCY_BANDS.mid.min,
        FREQUENCY_BANDS.mid.max
    );

    const high = calculateFrequencyBand(
        frequencyFloatData,
        FREQUENCY_BANDS.high.min,
        FREQUENCY_BANDS.high.max
    );

    if (lowDisplay) {
        lowDisplay.textContent = `${low}%`;
    }

    if (midDisplay) {
        midDisplay.textContent = `${mid}%`;
    }

    if (highDisplay) {
        highDisplay.textContent = `${high}%`;
    }

    /*
      Procura o pico sem considerar o primeiro bin (0 Hz).
      É uma estimativa do pico espectral, não necessariamente
      a frequência fundamental da nota musical.
    */

    let peakIndex = 1;

    for (
        let i = 2;
        i < frequencyData.length;
        i++
    ) {
        if (
            frequencyData[i] >
            frequencyData[peakIndex]
        ) {
            peakIndex = i;
        }
    }

    const peakFrequency =
        peakIndex *
        audioContext.sampleRate /
        analyser.fftSize;

    if (frequencyDisplay) {
        frequencyDisplay.textContent =
            `${Math.round(peakFrequency)} Hz`;
    }
}

/* ==========================================================
   16. LIMPEZA DOS RECURSOS DE ÁUDIO
   ========================================================== */

async function releaseAudioResources() {

    if (animationId !== null) {

        cancelAnimationFrame(animationId);

        animationId = null;
    }

    if (audioStream) {

        audioStream.getTracks().forEach(
            track => track.stop()
        );

        audioStream = null;
    }

    if (
        audioContext &&
        audioContext.state !== "closed"
    ) {
        try {

            await audioContext.close();

        } catch (error) {

            console.warn(
                "Não foi possível fechar o AudioContext:",
                error
            );
        }
    }

    audioContext = null;
    analyser = null;
    microphone = null;

    frequencyData = null;
    frequencyFloatData = null;
}

/* ==========================================================
   17. INICIALIZAÇÃO DO SISTEMA
   ========================================================== */

async function startSystem() {

    if (isRunning || isStarting) return;

    if (!navigator.mediaDevices?.getUserMedia) {

        setMessage(
            "Seu navegador não oferece acesso ao microfone neste contexto. Use HTTPS ou localhost."
        );

        return;
    }

    isStarting = true;

    if (startButton) {
        startButton.disabled = true;
    }

    setMessage(
        "Solicitando acesso ao microfone..."
    );

    try {

        audioStream =
            await navigator.mediaDevices.getUserMedia({

                audio: {
                    echoCancellation: false,
                    noiseSuppression: false,
                    autoGainControl: false
                }

            });

        audioContext = new (
            window.AudioContext ||
            window.webkitAudioContext
        )();

        if (audioContext.state === "suspended") {
            await audioContext.resume();
        }

        analyser = audioContext.createAnalyser();

        analyser.fftSize = FFT_SIZE;

        analyser.smoothingTimeConstant = SMOOTHING;

        analyser.minDecibels = -100;
        analyser.maxDecibels = -30;

        microphone =
            audioContext.createMediaStreamSource(
                audioStream
            );

        microphone.connect(analyser);

        frequencyData = new Uint8Array(
            analyser.frequencyBinCount
        );

        frequencyFloatData = new Float32Array(
            analyser.frequencyBinCount
        );

        resetBeatEngine();
        resetAudioMetrics();

        resizeCanvas();

        isRunning = true;

        setStatus("ONLINE", true);

        setMessage(
            "SYNTHORA está analisando o áudio."
        );

        if (startButton) {
            startButton.innerHTML =
                "■ DESLIGAR SISTEMA";
        }

        drawVisualizer();

    } catch (error) {

        console.error(
            "SYNTHORA | Erro ao iniciar:",
            error
        );

        let errorMessage =
            "Não foi possível acessar o microfone.";

        if (
            error.name === "NotAllowedError" ||
            error.name === "PermissionDeniedError"
        ) {

            errorMessage =
                "Permissão do microfone negada. Autorize o acesso no navegador.";

        } else if (error.name === "NotFoundError") {

            errorMessage =
                "Nenhum microfone foi encontrado.";

        } else if (error.name === "NotReadableError") {

            errorMessage =
                "O microfone está sendo usado por outro aplicativo.";
        }

        await releaseAudioResources();

        isRunning = false;

        setStatus("OFFLINE", false);

        setMessage(errorMessage);

        if (startButton) {
            startButton.innerHTML =
                "▶ TENTAR NOVAMENTE";
        }

    } finally {

        isStarting = false;

        if (startButton) {
            startButton.disabled = false;
        }
    }
}

/* ==========================================================
   18. DESLIGAMENTO DO SISTEMA
   ========================================================== */

async function stopSystem() {

    if (!isRunning && !isStarting) return;

    isRunning = false;

    await releaseAudioResources();

    setStatus("OFFLINE", false);

    setMessage(
        "Aguardando entrada de áudio..."
    );

    if (startButton) {
        startButton.innerHTML =
            "▶ INICIAR SISTEMA";
    }

    resetAudioMetrics();

    resetBeatEngine();

    if (ctx && canvas) {

        ctx.clearRect(
            0,
            0,
            canvas.clientWidth,
            canvas.clientHeight
        );
    }
}

/* ==========================================================
   19. EVENTO DO BOTÃO PRINCIPAL
   ========================================================== */

if (startButton) {

    startButton.addEventListener(
        "click",
        () => {

            if (isRunning) {

                stopSystem();

            } else {

                startSystem();
            }
        }
    );

} else {

    console.error(
        'SYNTHORA: elemento "#startButton" não encontrado no HTML.'
    );
}

/* ==========================================================
   20. ESTADO INICIAL
   ========================================================== */

setStatus("OFFLINE", false);

setMessage(
    "Aguardando entrada de áudio..."
);

resetAudioMetrics();

resetBeatEngine();

resizeCanvas();
