
/* ======================================================
   SYNTHORA — AUDIO ANALYZER + BEAT ENGINE
   ====================================================== */


/* ======================================================
   1. CAPTURA DOS ELEMENTOS HTML
   ====================================================== */

const startButton = document.getElementById("startButton");

const statusElement = document.getElementById("status");
const message = document.getElementById("message");

const canvas = document.getElementById("visualizer");
const ctx = canvas.getContext("2d");

// Indicadores de frequência.
const lowDisplay = document.getElementById("low");
const midDisplay = document.getElementById("mid");
const highDisplay = document.getElementById("high");

// Frequência de pico.
const frequencyDisplay = document.getElementById("frequency");

// Elementos do Beat Engine.
const beatCounter = document.getElementById("beatCounter");
const beatPulseIndicator = document.getElementById("beatPulseIndicator");


/* ======================================================
   2. VARIÁVEIS GLOBAIS
   ====================================================== */

// Sistema de áudio.
let audioContext = null;
let analyser = null;
let microphone = null;
let audioStream = null;

// Dados de frequência.
let frequencyData = null;
let frequencyFloatData = null;

// Animação.
let animationId = null;

// Estado do sistema.
let isRunning = false;


/* ======================================================
   3. CONFIGURAÇÕES DAS FREQUÊNCIAS
   ====================================================== */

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

// Limites de exibição dos indicadores.
const MIN_AUDIO_DB = -85;
const MAX_AUDIO_DB = -35;


/* ======================================================
   4. BEAT ENGINE — VARIÁVEIS
   ====================================================== */

let beatCount = 0;
let lastBeatTime = 0;

let previousBassEnergy = 0;
let bassHistory = [];

let beatPulse = 0;

// Configurações iniciais do detector.
const BEAT_CONFIG = {

    minInterval: 250,
    sensitivity: 1.45,
    historySize: 30,
    minEnergy: 0.015

};


/* ======================================================
   5. AJUSTE DO CANVAS
   ====================================================== */

function resizeCanvas() {

    const rect = canvas.getBoundingClientRect();

    const dpr = window.devicePixelRatio || 1;

    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

// Atualiza o Canvas ao redimensionar a janela.
window.addEventListener("resize", resizeCanvas);

resizeCanvas();


/* ======================================================
   6. CÁLCULO DAS FAIXAS DE FREQUÊNCIA
   ====================================================== */

function calculateFrequencyBand(data, minHz, maxHz) {

    const binWidth =
        audioContext.sampleRate / analyser.fftSize;

    const start = Math.max(
        0,
        Math.floor(minHz / binWidth)
    );

    const end = Math.min(
        data.length,
        Math.ceil(maxHz / binWidth)
    );

    let totalPower = 0;
    let validBins = 0;

    for (let i = start; i < end; i++) {

        const decibels = data[i];

        if (!Number.isFinite(decibels)) {
            continue;
        }

        // Converte decibéis em amplitude linear.
        const amplitude = Math.pow(10, decibels / 20);

        totalPower += amplitude * amplitude;

        validBins++;
    }

    if (validBins === 0 || totalPower === 0) {
        return 0;
    }

    // Calcula o RMS da faixa.
    const rms = Math.sqrt(totalPower / validBins);

    const bandDb = 20 * Math.log10(rms);

    // Converte para porcentagem visual.
    const percentage =
        ((bandDb - MIN_AUDIO_DB) /
        (MAX_AUDIO_DB - MIN_AUDIO_DB)) * 100;

    return Math.round(
        Math.max(0, Math.min(100, percentage))
    );
}


/* ======================================================
   7. BEAT ENGINE — ANÁLISE DOS GRAVES
   ====================================================== */

function analyzeBassEnergy() {

    // Obtém os dados de frequência em decibéis.
    analyser.getFloatFrequencyData(frequencyFloatData);

    const binWidth =
        audioContext.sampleRate / analyser.fftSize;

    // Faixa utilizada para detectar ataques graves.
    const start = Math.max(
        0,
        Math.floor(40 / binWidth)
    );

    const end = Math.min(
        frequencyFloatData.length,
        Math.ceil(180 / binWidth)
    );

    let totalPower = 0;
    let validBins = 0;

    for (let i = start; i < end; i++) {

        const db = frequencyFloatData[i];

        if (!Number.isFinite(db)) {
            continue;
        }

        // Converte decibéis em amplitude.
        const amplitude = Math.pow(10, db / 20);

        totalPower += amplitude * amplitude;

        validBins++;
    }

    if (validBins === 0) {
        return 0;
    }

    return Math.sqrt(totalPower / validBins);
}


/* ======================================================
   8. BEAT ENGINE — DETECTOR DE BATIDAS
   ====================================================== */

function detectBeat() {

    const now = performance.now();

    // Analisa a energia atual dos graves.
    const bassEnergy = analyzeBassEnergy();

    // Calcula a média das amostras anteriores.
    const averageEnergy = bassHistory.length > 0

        ? bassHistory.reduce(
            (sum, value) => sum + value,
            0
        ) / bassHistory.length

        : 0;

    // Limiar adaptativo.
    const energyThreshold =
        averageEnergy * BEAT_CONFIG.sensitivity;

    // Verifica aumento de energia.
    const energyIncreased =
        bassEnergy > energyThreshold;

    // Verifica ataque repentino.
    const suddenAttack =
        bassEnergy > previousBassEnergy * 1.15;

    // Evita detecções duplicadas.
    const cooldownPassed =
        now - lastBeatTime > BEAT_CONFIG.minInterval;

    // Verifica energia mínima.
    const minimumEnergy =
        bassEnergy > BEAT_CONFIG.minEnergy;

    // Confirma a detecção.
    if (
        energyIncreased &&
        suddenAttack &&
        cooldownPassed &&
        minimumEnergy
    ) {

        registerBeat(now);
    }

    // Atualiza energia anterior.
    previousBassEnergy = bassEnergy;

    // Guarda a amostra atual.
    bassHistory.push(bassEnergy);

    // Limita o tamanho do histórico.
    if (bassHistory.length > BEAT_CONFIG.historySize) {
        bassHistory.shift();
    }
}


/* ======================================================
   9. BEAT ENGINE — REGISTRO DA BATIDA
   ====================================================== */

function registerBeat(now) {

    lastBeatTime = now;

    // Incrementa o contador.
    beatCount++;

    // Ativa o efeito visual.
    beatPulse = 1;

    // Atualiza o contador HTML.
    if (beatCounter) {
        beatCounter.textContent = beatCount;
    }

    // Reinicia a animação do indicador.
    if (beatPulseIndicator) {

        beatPulseIndicator.classList.remove("beat-active");

        void beatPulseIndicator.offsetWidth;

        beatPulseIndicator.classList.add("beat-active");
    }

    console.log("BATIDA DETECTADA:", beatCount);
}


/* ======================================================
   10. DESENHO DO VISUALIZADOR
   ====================================================== */

function drawVisualizer() {

    if (!isRunning) {
        return;
    }

    // Agenda o próximo quadro.
    animationId = requestAnimationFrame(drawVisualizer);

    // Obtém os dados para as barras.
    analyser.getByteFrequencyData(frequencyData);

    const width = canvas.clientWidth;
    const height = canvas.clientHeight;

    // Limpa o quadro anterior.
    ctx.clearRect(0, 0, width, height);

    const barCount = 90;
    const gap = 3;

    const barWidth = width / barCount - gap;

    // Cria gradiente.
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

    // Desenha as barras.
    for (let i = 0; i < barCount; i++) {

        const index = Math.floor(
            i * frequencyData.length / barCount
        );

        const value = frequencyData[index] / 255;

        const barHeight = Math.max(
            3,
            value * height * 0.9
        );

        const x = i * (barWidth + gap);
        const y = (height - barHeight) / 2;

        ctx.beginPath();

        ctx.roundRect(
            x,
            y,
            barWidth,
            barHeight,
            4
        );

        ctx.fill();
    }

    // Executa o detector de batidas.
    detectBeat();

    // Reduz gradualmente o pulso.
    beatPulse *= 0.90;

    // Atualiza os indicadores.
    updateMetrics();
}


/* ======================================================
   11. ATUALIZAÇÃO DOS INDICADORES
   ====================================================== */

function updateMetrics() {

    // Obtém o espectro em decibéis.
    analyser.getFloatFrequencyData(frequencyFloatData);

    // Calcula os graves.
    const low = calculateFrequencyBand(
        frequencyFloatData,
        FREQUENCY_BANDS.low.min,
        FREQUENCY_BANDS.low.max
    );

    // Calcula os médios.
    const mid = calculateFrequencyBand(
        frequencyFloatData,
        FREQUENCY_BANDS.mid.min,
        FREQUENCY_BANDS.mid.max
    );

    // Calcula os agudos.
    const high = calculateFrequencyBand(
        frequencyFloatData,
        FREQUENCY_BANDS.high.min,
        FREQUENCY_BANDS.high.max
    );

    // Atualiza a interface.
    lowDisplay.textContent = low + "%";
    midDisplay.textContent = mid + "%";
    highDisplay.textContent = high + "%";


    // --------------------------------------------------
    // FREQUÊNCIA DE PICO
    // --------------------------------------------------

    let peakIndex = 0;

    for (let i = 1; i < frequencyData.length; i++) {

        if (frequencyData[i] > frequencyData[peakIndex]) {
            peakIndex = i;
        }
    }

    const peakFrequency =
        peakIndex * audioContext.sampleRate / analyser.fftSize;

    frequencyDisplay.textContent =
        Math.round(peakFrequency) + " Hz";
}


/* ======================================================
   12. INICIALIZAÇÃO DO SISTEMA
   ====================================================== */

async function startSystem() {

    startButton.disabled = true;

    message.textContent =
        "Solicitando acesso ao microfone...";

    try {

        // Solicita acesso ao microfone.
        audioStream = await navigator.mediaDevices.getUserMedia({
            audio: true
        });

        // Cria o contexto de áudio.
        audioContext = new AudioContext();

        if (audioContext.state === "suspended") {
            await audioContext.resume();
        }

        // Cria o analisador.
        analyser = audioContext.createAnalyser();

        analyser.fftSize = 2048;

        analyser.smoothingTimeConstant = 0.65;

        analyser.minDecibels = -100;
        analyser.maxDecibels = -30;

        // Conecta o microfone ao analisador.
        microphone = audioContext.createMediaStreamSource(
            audioStream
        );

        microphone.connect(analyser);

        // Cria os arrays de frequência.
        frequencyData = new Uint8Array(
            analyser.frequencyBinCount
        );

        frequencyFloatData = new Float32Array(
            analyser.frequencyBinCount
        );


        // --------------------------------------------------
        // REINICIALIZA O BEAT ENGINE
        // --------------------------------------------------

        beatCount = 0;
        lastBeatTime = 0;

        previousBassEnergy = 0;
        bassHistory = [];

        beatPulse = 0;

        if (beatCounter) {
            beatCounter.textContent = "0";
        }


        // --------------------------------------------------
        // ATUALIZA A INTERFACE
        // --------------------------------------------------

        isRunning = true;

        statusElement.textContent = "ONLINE";
        statusElement.classList.add("active");

        message.textContent =
            "SYNTHORA está analisando o áudio.";

        startButton.innerHTML = "■ DESLIGAR SISTEMA";

        // Inicia o visualizador.
        drawVisualizer();

    } catch (error) {

        console.error("Erro de áudio:", error);

        message.textContent =
            "Não foi possível acessar o microfone. Verifique as permissões.";

        // Encerra o microfone.
        if (audioStream) {

            audioStream.getTracks().forEach(
                track => track.stop()
            );
        }

        // Fecha o contexto de áudio.
        if (audioContext && audioContext.state !== "closed") {
            await audioContext.close();
        }

        // Limpa as referências.
        audioStream = null;
        audioContext = null;
        analyser = null;
        microphone = null;

        frequencyData = null;
        frequencyFloatData = null;

        startButton.innerHTML = "▶ TENTAR NOVAMENTE";

    } finally {

        startButton.disabled = false;
    }
}


/* ======================================================
   13. DESLIGAMENTO DO SISTEMA
   ====================================================== */

async function stopSystem() {

    // Interrompe a animação.
    cancelAnimationFrame(animationId);

    // Desliga as faixas do microfone.
    if (audioStream) {

        audioStream.getTracks().forEach(
            track => track.stop()
        );

        audioStream = null;
    }

    // Fecha o contexto.
    if (audioContext && audioContext.state !== "closed") {
        await audioContext.close();
    }

    // Limpa as referências.
    audioContext = null;
    analyser = null;
    microphone = null;

    frequencyData = null;
    frequencyFloatData = null;

    // Atualiza o estado.
    isRunning = false;

    statusElement.textContent = "OFFLINE";
    statusElement.classList.remove("active");

    message.textContent =
        "Aguardando entrada de áudio...";

    startButton.innerHTML = "▶ INICIAR SISTEMA";

    // Zera os indicadores.
    lowDisplay.textContent = "0%";
    midDisplay.textContent = "0%";
    highDisplay.textContent = "0%";

    frequencyDisplay.textContent = "0 Hz";

    // Reinicia o Beat Engine.
    beatCount = 0;
    lastBeatTime = 0;

    previousBassEnergy = 0;
    bassHistory = [];

    beatPulse = 0;

    if (beatCounter) {
        beatCounter.textContent = "0";
    }

    if (beatPulseIndicator) {
        beatPulseIndicator.classList.remove("beat-active");
    }

    // Limpa o Canvas.
    ctx.clearRect(
        0,
        0,
        canvas.clientWidth,
        canvas.clientHeight
    );
}


/* ======================================================
   14. EVENTO DO BOTÃO PRINCIPAL
   ====================================================== */

startButton.addEventListener("click", () => {

    if (isRunning) {

        stopSystem();

    } else {

        startSystem();
    }
});
