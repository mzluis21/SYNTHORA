
// ======================================================
// 1. CAPTURA DOS ELEMENTOS HTML
// ======================================================

// Captura o botão responsável por iniciar e desligar o sistema.
const startButton = document.getElementById("startButton");

// Captura o elemento que mostra se o sistema está ONLINE ou OFFLINE.
const statusElement = document.getElementById("status");

// Captura o elemento que apresenta mensagens para o usuário.
const message = document.getElementById("message");

// Captura o elemento Canvas, onde será desenhado o visualizador.
const canvas = document.getElementById("visualizer");

// Obtém o contexto 2D do Canvas.
// É através dele que conseguimos desenhar barras, linhas e formas.
const ctx = canvas.getContext("2d");

// Captura os elementos que mostram os níveis de frequência.
const lowDisplay = document.getElementById("low");
const midDisplay = document.getElementById("mid");
const highDisplay = document.getElementById("high");

// Captura o elemento que apresenta a frequência em Hertz (Hz).
const frequencyDisplay = document.getElementById("frequency");


// ======================================================
// 2. DECLARAÇÃO DAS VARIÁVEIS DO SISTEMA
// ======================================================

// Variável que armazenará o contexto de processamento de áudio.
let audioContext;

// Responsável por analisar as frequências do áudio recebido.
let analyser;

// Representa a fonte de áudio capturada pelo microfone.
let microphone;

// Armazena o fluxo de áudio capturado pelo navegador.
let audioStream;

// Armazena os dados numéricos das frequências analisadas.
let frequencyData;

// Armazena o identificador da animação do Canvas.
let animationId;

// Controla se o sistema está funcionando ou não.
// false = desligado.
// true = ligado.
let isRunning = false;


// ======================================================
// 3. AJUSTE DO CANVAS
// ======================================================

function resizeCanvas() {

    // Obtém as dimensões visuais do Canvas na página.
    const rect = canvas.getBoundingClientRect();

    // Identifica a densidade de pixels da tela.
    // Isso ajuda a evitar desenhos borrados em telas de alta resolução.
    const dpr = window.devicePixelRatio || 1;

    // Define a largura real do Canvas considerando a densidade da tela.
    canvas.width = rect.width * dpr;

    // Define a altura real do Canvas considerando a densidade da tela.
    canvas.height = rect.height * dpr;

    // Ajusta o sistema de coordenadas para trabalhar com pixels CSS.
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

// Adiciona um evento que executa resizeCanvas
// sempre que o tamanho da janela do navegador mudar.
window.addEventListener("resize", resizeCanvas);

// Executa o ajuste inicialmente, quando a página é carregada.
resizeCanvas();


// ======================================================
// 4. CÁLCULO DA MÉDIA DAS FREQUÊNCIAS
// ======================================================

// Recebe:
// data = array com os valores das frequências.
// start = posição inicial da análise.
// end = posição final da análise.

function calculateAverage(data, start, end) {

    // Inicializa a variável que acumulará os valores.
    let total = 0;

    // Percorre os elementos do array entre start e end.
    for (let i = start; i < end; i++) {

        // Soma o valor atual ao total acumulado.
        total += data[i];
    }

    // Calcula a média dos valores encontrados.
    // Se não houver elementos no intervalo, retorna zero.
    return end > start
        ? total / (end - start)
        : 0;
}


// ======================================================
// 5. DESENHO DO VISUALIZADOR DE ÁUDIO
// ======================================================

function drawVisualizer() {

    // Solicita que a função seja executada novamente
    // no próximo quadro de animação do navegador.
    animationId = requestAnimationFrame(drawVisualizer);

    // Obtém os valores atuais das frequências do áudio.
    // Os valores variam entre 0 e 255.
    analyser.getByteFrequencyData(frequencyData);

    // Obtém a largura visual do Canvas.
    const width = canvas.clientWidth;

    // Obtém a altura visual do Canvas.
    const height = canvas.clientHeight;

    // Limpa o desenho anterior para preparar o próximo quadro.
    ctx.clearRect(0, 0, width, height);

    // Define a quantidade total de barras do visualizador.
    const barCount = 90;

    // Define o espaço entre uma barra e outra.
    const gap = 3;

    // Calcula a largura de cada barra.
    const barWidth = width / barCount - gap;


    // --------------------------------------------------
    // CRIAÇÃO DO GRADIENTE
    // --------------------------------------------------

    // Cria um gradiente diagonal para colorir as barras.
    const gradient = ctx.createLinearGradient(
        0, height, width, 0
    );

    // Define a primeira cor do gradiente.
    gradient.addColorStop(0, "#9333ea");

    // Define a cor intermediária.
    gradient.addColorStop(0.5, "#c084fc");

    // Define a última cor.
    gradient.addColorStop(1, "#22d3ee");

    // Determina que o gradiente será utilizado no preenchimento.
    ctx.fillStyle = gradient;


    // --------------------------------------------------
    // CRIAÇÃO DAS BARRAS
    // --------------------------------------------------

    // Percorre todas as 90 barras do visualizador.
    for (let i = 0; i < barCount; i++) {

        // Calcula qual posição do array de frequências
        // será utilizada para representar a barra atual.
        const index = Math.floor(
            i * frequencyData.length / barCount
        );

        // Obtém a intensidade da frequência.
        // Divide por 255 para transformar o valor em uma escala de 0 a 1.
        const value = frequencyData[index] / 255;

        // Calcula a altura da barra.
        // Math.max garante que ela tenha pelo menos 3 pixels.
        const barHeight = Math.max(3, value * height * 0.9);

        // Calcula a posição horizontal da barra.
        const x = i * (barWidth + gap);

        // Calcula a posição vertical.
        // Isso centraliza a barra no Canvas.
        const y = (height - barHeight) / 2;

        // Inicia um novo caminho de desenho.
        ctx.beginPath();

        // Desenha um retângulo com cantos arredondados.
        ctx.roundRect(
            x,         // Posição horizontal.
            y,         // Posição vertical.
            barWidth,  // Largura da barra.
            barHeight, // Altura da barra.
            4          // Raio dos cantos.
        );

        // Preenche o retângulo com o gradiente definido.
        ctx.fill();
    }

    // Depois de desenhar as barras,
    // atualiza os indicadores de frequência.
    updateMetrics();
}


// ======================================================
// 6. ATUALIZAÇÃO DOS INDICADORES DE FREQUÊNCIA
// ======================================================

function updateMetrics() {

    // Obtém os dados atuais das frequências.
    const data = frequencyData;

    // Descobre quantos elementos existem no array.
    const length = data.length;


    // --------------------------------------------------
    // DIVISÃO DAS FREQUÊNCIAS
    // --------------------------------------------------

    // Calcula a média dos primeiros 8% dos dados.
    // Representa a faixa de frequências baixas (LOW).
    const low = calculateAverage(
        data,
        0,
        Math.floor(length * 0.08)
    );

    // Calcula a média entre 8% e 35% dos dados.
    // Representa a faixa de frequências médias (MID).
    const mid = calculateAverage(
        data,
        Math.floor(length * 0.08),
        Math.floor(length * 0.35)
    );

    // Calcula a média entre 35% e 100% dos dados.
    // Representa a faixa de frequências altas (HIGH).
    const high = calculateAverage(
        data,
        Math.floor(length * 0.35),
        length
    );


    // --------------------------------------------------
    // EXIBIÇÃO DOS RESULTADOS NO HTML
    // --------------------------------------------------

    // Converte o valor LOW para porcentagem e atualiza o HTML.
    lowDisplay.textContent =
        Math.round(low / 255 * 100) + "%";

    // Converte o valor MID para porcentagem e atualiza o HTML.
    midDisplay.textContent =
        Math.round(mid / 255 * 100) + "%";

    // Converte o valor HIGH para porcentagem e atualiza o HTML.
    highDisplay.textContent =
        Math.round(high / 255 * 100) + "%";


    // --------------------------------------------------
    // IDENTIFICAÇÃO DA FREQUÊNCIA MAIS INTENSA
    // --------------------------------------------------

    // Inicialmente considera que a primeira posição
    // do array possui a maior intensidade.
    let peakIndex = 0;

    // Percorre todas as posições do array.
    for (let i = 1; i < data.length; i++) {

        // Verifica se a frequência atual possui
        // intensidade superior à frequência de pico.
        if (data[i] > data[peakIndex]) {

            // Atualiza a posição do pico.
            peakIndex = i;
        }
    }

    // Converte a posição do pico em frequência (Hz).
    // A fórmula utiliza a taxa de amostragem e o tamanho da FFT.
    const peakFrequency =
        peakIndex * audioContext.sampleRate / analyser.fftSize;

    // Apresenta a frequência encontrada no HTML,
    // arredondada para o número inteiro mais próximo.
    frequencyDisplay.textContent =
        Math.round(peakFrequency) + " Hz";
}


// ======================================================
// 7. INICIALIZAÇÃO DO SISTEMA
// ======================================================

// async permite utilizar await dentro da função.
// Isso é necessário porque o acesso ao microfone é assíncrono.
async function startSystem() {

    // Desativa o botão temporariamente para evitar
    // múltiplas solicitações simultâneas.
    startButton.disabled = true;

    // Informa ao usuário que o sistema está solicitando acesso.
    message.textContent = "Solicitando acesso ao microfone...";

    try {

        // Solicita permissão para utilizar o microfone.
        // await aguarda a resposta do navegador.
        audioStream = await navigator.mediaDevices.getUserMedia({
            audio: true
        });


        // --------------------------------------------------
        // CONFIGURAÇÃO DO PROCESSAMENTO DE ÁUDIO
        // --------------------------------------------------

        // Cria o contexto responsável pelo processamento do áudio.
        audioContext = new AudioContext();

        // Verifica se o contexto está suspenso.
        if (audioContext.state === "suspended") {

            // Retoma o processamento do áudio.
            await audioContext.resume();
        }

        // Cria o analisador responsável por identificar as frequências.
        analyser = audioContext.createAnalyser();

        // Define o tamanho da FFT.
        // Quanto maior, maior a resolução em frequência,
        // mas também pode aumentar o custo de processamento.
        analyser.fftSize = 2048;

        // Define o nível de suavização das variações do áudio.
        // Valores maiores deixam a animação mais suave.
        analyser.smoothingTimeConstant = 0.8;


        // --------------------------------------------------
        // CONEXÃO COM O MICROFONE
        // --------------------------------------------------

        // Transforma o fluxo do microfone em uma fonte de áudio.
        microphone = audioContext.createMediaStreamSource(
            audioStream
        );

        // Conecta o microfone ao analisador.
        // Isso permite analisar o áudio recebido.
        microphone.connect(analyser);


        // --------------------------------------------------
        // ARMAZENAMENTO DOS DADOS
        // --------------------------------------------------

        // Cria um array de números inteiros sem sinal de 8 bits.
        // Esse array armazenará os valores de intensidade das frequências.
        frequencyData = new Uint8Array(
            analyser.frequencyBinCount
        );


        // --------------------------------------------------
        // ATUALIZAÇÃO DO ESTADO VISUAL
        // --------------------------------------------------

        // Informa que o sistema está funcionando.
        isRunning = true;

        // Atualiza o status para ONLINE.
        statusElement.textContent = "ONLINE";

        // Adiciona a classe active ao elemento.
        // O CSS pode utilizar essa classe para alterar sua aparência.
        statusElement.classList.add("active");

        // Atualiza a mensagem apresentada ao usuário.
        message.textContent = "SYNTHORA está analisando o áudio.";

        // Altera o texto do botão para indicar que ele pode desligar o sistema.
        startButton.innerHTML = "■ DESLIGAR SISTEMA";

        // Inicia o processo de desenho e atualização do visualizador.
        drawVisualizer();


    } catch (error) {

        // Caso ocorra algum erro, ele será exibido no console.
        console.error("Erro de áudio:", error);

        // Apresenta uma mensagem de erro ao usuário.
        message.textContent =
            "Não foi possível acessar o microfone. Verifique as permissões.";


        // --------------------------------------------------
        // LIMPEZA APÓS UM ERRO
        // --------------------------------------------------

        // Verifica se existe algum fluxo de áudio.
        if (audioStream) {

            // Percorre todas as faixas de áudio.
            audioStream.getTracks().forEach(track => track.stop());
        }

        // Verifica se o contexto existe e ainda não foi fechado.
        if (audioContext && audioContext.state !== "closed") {

            // Encerra o processamento de áudio.
            await audioContext.close();
        }

        // Altera o texto do botão para permitir uma nova tentativa.
        startButton.innerHTML = "▶ TENTAR NOVAMENTE";


    } finally {

        // Independentemente do resultado,
        // reativa o botão após a operação.
        startButton.disabled = false;
    }
}


// ======================================================
// 8. DESLIGAMENTO DO SISTEMA
// ======================================================

async function stopSystem() {

    // Interrompe a animação do Canvas.
    cancelAnimationFrame(animationId);


    // --------------------------------------------------
    // ENCERRAMENTO DO MICROFONE
    // --------------------------------------------------

    // Verifica se existe um fluxo de áudio.
    if (audioStream) {

        // Percorre todas as faixas de áudio e interrompe cada uma.
        audioStream.getTracks().forEach(track => track.stop());
    }


    // --------------------------------------------------
    // ENCERRAMENTO DO CONTEXTO DE ÁUDIO
    // --------------------------------------------------

    // Verifica se o contexto existe e ainda está aberto.
    if (audioContext && audioContext.state !== "closed") {

        // Fecha o contexto de áudio e libera os recursos.
        await audioContext.close();
    }


    // --------------------------------------------------
    // RESTAURAÇÃO DO ESTADO DO SISTEMA
    // --------------------------------------------------

    // Informa que o sistema foi desligado.
    isRunning = false;

    // Atualiza o status para OFFLINE.
    statusElement.textContent = "OFFLINE";

    // Remove a classe active do elemento.
    statusElement.classList.remove("active");

    // Restaura a mensagem inicial.
    message.textContent = "Aguardando entrada de áudio...";

    // Restaura o texto original do botão.
    startButton.innerHTML = "▶ INICIAR SISTEMA";


    // --------------------------------------------------
    // RESET DOS INDICADORES
    // --------------------------------------------------

    // Zera o indicador de frequências baixas.
    lowDisplay.textContent = "0%";

    // Zera o indicador de frequências médias.
    midDisplay.textContent = "0%";

    // Zera o indicador de frequências altas.
    highDisplay.textContent = "0%";

    // Zera o indicador de frequência principal.
    frequencyDisplay.textContent = "0 Hz";

    // Limpa todo o conteúdo visual do Canvas.
    ctx.clearRect(
        0,
        0,
        canvas.clientWidth,
        canvas.clientHeight
    );
}


// ======================================================
// 9. EVENTO DE CLIQUE DO BOTÃO
// ======================================================

// Adiciona um evento de clique ao botão principal.
startButton.addEventListener("click", () => {

    // Verifica o estado atual do sistema.
    if (isRunning) {

        // Se estiver ligado, executa a função de desligamento.
        stopSystem();

    } else {

        // Se estiver desligado, executa a inicialização.
        startSystem();
    }
});
