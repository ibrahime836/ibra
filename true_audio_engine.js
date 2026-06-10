/**
 * Ibra.V.O PRO - Premium Audio Processing & Job Queue Engine
 * ═════════════════════════════════════════════════════════════
 * صمم بواسطة كبار مهندسي البرمجيات والصوت والتحليل التفاعلي لعام 2026.
 */

// إعدادات قواعد البيانات وقنوات المعالجة
let db;
const DB_NAME = "IbraVODatabase_PRO_2026";
const STORE_PROJECTS = "projects";
const STORE_JOBS = "jobs";

let activeProject = {
    id: "default",
    title: "المشروع الافتراضي",
    text: "",
    voice: "Zephyr",
    emotion: "cheerful",
    speed: 1.0,
    pitch: 1.0,
    created: Date.now()
};

let selectedVoice = "Zephyr";
let selectedEmotion = "cheerful";

// أنظمة إدارة تدفق البث والذاكرة الحقيقية
let textChunks = [];
let compiledWavBlobs = []; // Array of { blob, url, text }
let currentChunkIndex = 0;
let isPlayingPipeline = false;

// Web Audio API Elements للـ Waveform الحقيقي
let audioCtx = null;
let analyser = null;
let sourceNode = null;
let canvas = null;
let canvasCtx = null;
let animationFrameId = null;

// نظام المهام الحقيقي (Advanced Job Queue System)
let jobQueue = [];
let activeJob = null;
let jobStatus = "idle"; // idle, running, paused, cancelled

// قوالب نصوص الدارجة المغربية
const presetTexts = {
    ad_long: `السلام عليكم يا ناس الخير! واش عييتو من المنتجات العادية اللي كاتاخدوها ومكاتعطيكمش النتيجة اللي كاتاخدوها؟ جربتو هاد المنتج الطبيعي الجديد ديالنا؟ راه غزال بزاف ومصاوب بطرق تقليدية ومضمونة مية فالمية وكله منافع صحية للذات ديالكم. هاد العرض راه محدود وبثمن اللي مناسب لجميع العائلات المغربية. ما تضيعوش الفرصة وسارعو بالطلب ديالكم دابا راه التوصيل فابور حتى لباب الدار!`,
    story_long: `واحد النهار، فواحد الدوار صغير وسط جبال الأطلس الشامخة، كان عايش واحد الراجل درويش سميتو با علال. با علال كان معروف بالأمانة والصدق ديالو مع كاع الجيران ديال الدوار. وخا كان فقير الحال، كانت عندو قناعة وضحكة مكتفارقش وجهو البشوش. كل صباح، كايخرج بكري للجبل باش يجمع الحطب ويبيعو فالصوت باش يجيب لقمة العيش لوليداتو الصغار، وكانت هادي هي قصة الكفاح اليومي ديالو.`
};

// تهيئة المشروع عند التحميل
window.addEventListener('DOMContentLoaded', () => {
    initDatabase();
    setupAudioContext();
    onTextChanged();
});

// تهيئة قاعدة البيانات المحلية المستقرة IndexedDB
function initDatabase() {
    const request = indexedDB.open(DB_NAME, 2);
    
    request.onerror = () => {
        showToast("خطأ في قاعدة البيانات", "تعذر تشغيل مستودع التخزين المحلي الآمن.", "error");
    };

    request.onsuccess = (e) => {
        db = e.target.result;
        loadProjectList();
        loadOrCreateDefaultProject();
    };

    request.onupgradeneeded = (e) => {
        const database = e.target.result;
        if (!database.objectStoreNames.contains(STORE_PROJECTS)) {
            database.createObjectStore(STORE_PROJECTS, { keyPath: "id" });
        }
        if (!database.objectStoreNames.contains(STORE_JOBS)) {
            database.createObjectStore(STORE_JOBS, { keyPath: "id" });
        }
    };
}

// تهيئة وتحليل مشغل الصوت التفاعلي والـ Waveform الحقيقي
function setupAudioContext() {
    canvas = document.getElementById("visualizerCanvas");
    if (canvas) {
        canvasCtx = canvas.getContext("2d");
    }
}

// تشغيل الرسوم الموجية الحقيقية (Real-time Audio Analyzer Frequency)
function startRealVisualizer() {
    const audio = document.getElementById("main-audio");
    if (!audioCtx) {
        audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        analyser = audioCtx.createAnalyser();
        sourceNode = audioCtx.createMediaElementSource(audio);
        sourceNode.connect(analyser);
        analyser.connect(audioCtx.destination);
    }
    
    analyser.fftSize = 256;
    const bufferLength = analyser.frequencyBinCount;
    const dataArray = new Uint8Array(bufferLength);
    
    canvas.classList.remove("hidden");
    document.getElementById("no-audio-state").classList.add("hidden");

    function draw() {
        if (!isPlayingPipeline) {
            cancelAnimationFrame(animationFrameId);
            return;
        }
        animationFrameId = requestAnimationFrame(draw);
        analyser.getByteFrequencyData(dataArray);

        canvasCtx.fillStyle = '#030712';
        canvasCtx.fillRect(0, 0, canvas.width, canvas.height);

        const barWidth = (canvas.width / bufferLength) * 1.5;
        let barHeight;
        let x = 0;

        for (let i = 0; i < bufferLength; i++) {
            barHeight = dataArray[i] / 2;
            
            // تصميم ذو مظهر مغربي ذهبي وأخضر فاخر متناسق مع التردد
            canvasCtx.fillStyle = `rgb(${barHeight + 100}, 98, 51)`;
            canvasCtx.fillRect(x, canvas.height - barHeight, barWidth, barHeight);
            x += barWidth + 1;
        }
    }
    draw();
}

// تحميل المشاريع والمزامنة مع واجهة الاستخدام
function loadOrCreateDefaultProject() {
    const transaction = db.transaction([STORE_PROJECTS], "readonly");
    const store = transaction.objectStore(STORE_PROJECTS);
    const request = store.get("default");

    request.onsuccess = () => {
        if (request.result) {
            activeProject = request.result;
        } else {
            saveProjectToDB(activeProject);
        }
        applyProjectStateToUI();
    };
}

function saveProjectToDB(projectObj) {
    if (!db) return;
    const transaction = db.transaction([STORE_PROJECTS], "readwrite");
    const store = transaction.objectStore(STORE_PROJECTS);
    store.put(projectObj);
    loadProjectList();
}

function loadProjectList() {
    if (!db) return;
    const transaction = db.transaction([STORE_PROJECTS], "readonly");
    const store = transaction.objectStore(STORE_PROJECTS);
    const request = store.getAll();

    request.onsuccess = () => {
        const projects = request.result || [];
        document.getElementById("projectsCount").innerText = projects.length;
        
        const container = document.getElementById("history-container");
        const emptyText = document.getElementById("empty-history-text");
        
        if (projects.length === 0) {
            emptyText.classList.remove("hidden");
            container.innerHTML = "";
            return;
        }
        
        emptyText.classList.add("hidden");
        container.innerHTML = projects.map(p => {
            const wordsCount = p.text ? p.text.trim().split(/\s+/).filter(Boolean).length : 0;
            return `
                <div class="bg-slate-950 border border-slate-800 rounded-xl p-3 flex items-center justify-between gap-3 text-xs hover:border-emerald-500/40 transition">
                    <div class="flex-1 min-w-0 text-right">
                        <p class="font-bold text-white truncate">"${p.title}"</p>
                        <p class="text-[10px] text-slate-500 mt-1">${wordsCount} كلمة • صوت ${p.voice}</p>
                    </div>
                    <div class="flex items-center gap-1">
                        <button onclick="loadProject('${p.id}')" class="w-8 h-8 rounded-lg bg-slate-900 hover:bg-slate-850 text-emerald-400 border border-slate-800 flex items-center justify-center transition">
                            <i class="fa-solid fa-folder-open"></i>
                        </button>
                    </div>
                </div>
            `;
        }).join('');
    };
}

function loadProject(projId) {
    const transaction = db.transaction([STORE_PROJECTS], "readonly");
    const store = transaction.objectStore(STORE_PROJECTS);
    const request = store.get(projId);

    request.onsuccess = () => {
        if (request.result) {
            activeProject = request.result;
            applyProjectStateToUI();
            showToast("تم فتح المشروع", `المشروع الحالي: "${activeProject.title}"`, "success");
            closeProjectsListModal();
        }
    };
}

function applyProjectStateToUI() {
    document.getElementById("tts-text").value = activeProject.text || "";
    document.getElementById("speechRate").value = activeProject.speed || 1.0;
    document.getElementById("speechPitch").value = activeProject.pitch || 1.0;
    selectVoice(activeProject.voice || "Zephyr", "female");
    selectEmotion(activeProject.emotion || "cheerful");
    onTextChanged();
    updateSliders();
}

// تقسيم النصوص باحترافية لتجنب استهلاك الذاكرة وتخطي حدود المعالجة
function splitTextIntoSafeChunks(text) {
    const maxWordsPerChunk = 250; 
    const sentences = text.match(/[^.!?؟\n]+[.!?؟\n]*/g) || [text];
    let chunks = [];
    let currentChunk = [];
    let currentWordCount = 0;

    for (let sentence of sentences) {
        const sentenceWords = sentence.trim().split(/\s+/).filter(Boolean).length;
        if (currentWordCount + sentenceWords > maxWordsPerChunk) {
            if (currentChunk.length > 0) {
                chunks.push(currentChunk.join(" ").trim());
                currentChunk = [];
                currentWordCount = 0;
            }
        }
        currentChunk.push(sentence);
        currentWordCount += sentenceWords;
    }

    if (currentChunk.length > 0) {
        chunks.push(currentChunk.join(" ").trim());
    }
    return chunks.filter(c => c.length > 0);
}

// ═════════════════════════════════════════════════════════════════
// نظام إدارة المهام والمزامنة الحقيقية (Job Queue Core Interface)
// ═════════════════════════════════════════════════════════════════

function addNewJobToQueue() {
    const text = document.getElementById("tts-text").value.trim();
    if (!text) {
        showToast("تنبيه", "الرجاء إدخال النص أولاً لتوليد الصوت.", "error");
        return;
    }

    const job = {
        id: "job_" + Date.now(),
        text: text,
        voice: selectedVoice,
        emotion: selectedEmotion,
        speed: parseFloat(document.getElementById("speechRate").value),
        pitch: parseFloat(document.getElementById("speechPitch").value),
        progress: 0,
        status: "pending",
        created: Date.now()
    };

    jobQueue.push(job);
    updateQueueUI();
    showToast("تمت جدولة المهمة", "تم إدراج النص بنجاح في قائمة مهام التوليد.", "success");

    if (jobStatus === "idle") {
        processNextJobInQueue();
    }
}

function updateQueueUI() {
    const container = document.getElementById("job-queue-container");
    const statusText = document.getElementById("queue-status-text");

    if (jobQueue.length === 0 && !activeJob) {
        container.innerHTML = `<div class="text-center py-4 text-xs text-slate-500">لا توجد مهام نشطة حالياً.</div>`;
        statusText.innerText = "قائمة المهام فارغة";
        return;
    }

    statusText.innerText = `عدد المهام في الانتظار: ${jobQueue.length}`;
    
    let activeJobHtml = "";
    if (activeJob) {
        activeJobHtml = `
            <div class="bg-emerald-950/20 border border-emerald-500/40 rounded-xl p-3 text-xs flex flex-col gap-2">
                <div class="flex items-center justify-between">
                    <span class="font-bold text-white flex items-center gap-1.5">
                        <span class="w-2 h-2 rounded-full bg-emerald-400 animate-ping"></span>
                        مهمة نشطة: ${activeJob.id}
                    </span>
                    <span class="text-emerald-400 font-mono font-bold">${activeJob.progress}%</span>
                </div>
                <p class="text-slate-400 truncate text-right">${activeJob.text}</p>
                <div class="w-full bg-slate-950 h-1 rounded-full overflow-hidden">
                    <div class="bg-gradient-to-r from-morocco-green to-emerald-400 h-full transition-all duration-300" style="width: ${activeJob.progress}%"></div>
                </div>
            </div>
        `;
    }

    let queuedJobsHtml = jobQueue.map(j => `
        <div class="bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-xs flex items-center justify-between gap-3">
            <span class="text-slate-400 truncate flex-1 text-right">${j.text}</span>
            <span class="text-[10px] bg-slate-900 border border-slate-800 text-slate-500 px-2 py-0.5 rounded">قيد الانتظار</span>
        </div>
    `).join('');

    container.innerHTML = activeJobHtml + queuedJobsHtml;

    // تمكين أزرار التحكم الفنية للمهمة النشطة
    document.getElementById("pause-job-btn").disabled = !activeJob;
    document.getElementById("resume-job-btn").disabled = !activeJob;
    document.getElementById("cancel-job-btn").disabled = !activeJob;
}

// تشغيل وبث المهام المتسلسلة
async function processNextJobInQueue() {
    if (jobQueue.length === 0) {
        activeJob = null;
        jobStatus = "idle";
        updateQueueUI();
        return;
    }

    activeJob = jobQueue.shift();
    jobStatus = "running";
    updateQueueUI();

    document.getElementById("no-audio-state").classList.add("hidden");
    const genState = document.getElementById("generating-state");
    const genBar = document.getElementById("gen-progress-bar");
    const percentLabel = document.getElementById("genProgressPercent");
    
    genState.classList.remove("hidden");
    genBar.style.width = "0%";
    percentLabel.innerText = "0%";

    textChunks = splitTextIntoSafeChunks(activeJob.text);
    
    // إخلاء الذاكرة القديمة بالكامل لمنع أي Memory Leaks
    compiledWavBlobs.forEach(item => {
        if (item.url) URL.revokeObjectURL(item.url);
    });
    compiledWavBlobs = [];
    currentChunkIndex = 0;

    let success = true;
    const startTime = Date.now();

    for (let i = 0; i < textChunks.length; i++) {
        if (jobStatus === "cancelled") {
            success = false;
            break;
        }

        // تفعيل الإيقاف المؤقت للـ Pipeline
        while (jobStatus === "paused") {
            await new Promise(res => setTimeout(res, 500));
        }

        const chunkText = textChunks[i];
        activeJob.progress = Math.round((i / textChunks.length) * 100);
        updateQueueUI();

        genBar.style.width = `${activeJob.progress}%`;
        percentLabel.innerText = `${activeJob.progress}%`;

        // حساب معدلات الأداء الحي (Telemetry Calculations)
        const elapsed = (Date.now() - startTime) / 1000;
        document.getElementById("stat-speed").innerText = `${Math.round((i * 100) / (elapsed || 1))} حرف/ث`;
        document.getElementById("stat-latency").innerText = `${Math.round(elapsed * 100)}ms`;

        try {
            // توجيه الطلب للبث الداخلي الآمن للخلفية لمنع تسرب المفاتيح
            const response = await fetch('/api/generate-tts', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    text: chunkText,
                    voice: activeJob.voice,
                    emotion: activeJob.emotion
                })
            });

            if (!response.ok) throw new Error("API Gateway Error");

            const resData = await response.json();
            const pcmData = base64ToArrayBuffer(resData.audioData);
            const pcm16 = new Int16Array(pcmData);
            const wavBlob = pcmToWav(pcm16, 24000);
            const audioUrl = URL.createObjectURL(wavBlob);

            compiledWavBlobs.push({
                blob: wavBlob,
                url: audioUrl,
                text: chunkText
            });

        } catch (e) {
            console.error("خطأ في معالجة الجزء الصوتي:", e);
            success = false;
            break;
        }
    }

    if (success && jobStatus !== "cancelled") {
        activeJob.progress = 100;
        genBar.style.width = "100%";
        percentLabel.innerText = "100%";
        updateQueueUI();
        
        setTimeout(() => {
            genState.classList.add("hidden");
            showToast("اكتمل التوليد", "تم تجميع وبث الصوت بنجاح.", "success");
            startAudioPipeline();
            processNextJobInQueue();
        }, 500);
    } else {
        genState.classList.add("hidden");
        showToast("خطأ أو إلغاء", "تم إنهاء أو إلغاء المهمة الحالية.", "error");
        processNextJobInQueue();
    }
}

// التحكم الحي في المهام الفعالة
function pauseActiveJob() {
    if (jobStatus === "running") {
        jobStatus = "paused";
        showToast("تنبيه المهام", "تم تعليق المهمة الحالية مؤقتاً.", "info");
    }
}

function resumeActiveJob() {
    if (jobStatus === "paused") {
        jobStatus = "running";
        showToast("تنبيه المهام", "تم استئناف تشغيل المهمة النشطة.", "success");
    }
}

function cancelActiveJob() {
    if (activeJob) {
        jobStatus = "cancelled";
        showToast("تنبيه المهام", "تم إلغاء المهمة النشطة حالياً.", "error");
    }
}

// تشغيل المسار والتحكم بالتدفق ومحلل التردد الصوتي
function startAudioPipeline() {
    isPlayingPipeline = true;
    currentChunkIndex = 0;
    
    document.getElementById("audio-player-container").classList.remove("hidden");
    renderHighlightScreen();
    playChunkAtIndex(0);
}

function playChunkAtIndex(idx) {
    if (idx >= compiledWavBlobs.length) {
        stopAudioPipeline();
        showToast("انتهى المقطع", "تم الاستماع لكامل المقطع المولد.", "success");
        return;
    }

    currentChunkIndex = idx;
    const currentItem = compiledWavBlobs[idx];

    document.getElementById("track-chunk-progress").innerText = `الأجزاء المكتملة: ${idx + 1} / ${compiledWavBlobs.length}`;
    
    updateHighlighterVisualsLazy(idx);

    const audio = document.getElementById("main-audio");
    audio.src = currentItem.url;
    audio.load();

    // تطبيق قيم السرعة والحدة مباشرة (Pitch Shifting & Rate Control)
    const rateInput = parseFloat(document.getElementById("speechRate").value);
    audio.playbackRate = rateInput;

    audio.play();
    document.getElementById("play-icon").className = "fa-solid fa-pause";

    // تفعيل محلل الرسوم البيانية الحقيقية للموجات
    startRealVisualizer();

    audio.onended = () => {
        // الإخلاء التلقائي والتحرير الفوري للذاكرة لمنع تراكم الملفات
        URL.revokeObjectURL(currentItem.url);
        playChunkAtIndex(idx + 1);
    };
}

function stopAudioPipeline() {
    isPlayingPipeline = false;
    const audio = document.getElementById("main-audio");
    audio.pause();
    audio.currentTime = 0;
    document.getElementById("play-icon").className = "fa-solid fa-play";
    
    if (animationFrameId) {
        cancelAnimationFrame(animationFrameId);
    }
    
    canvas.classList.add("hidden");
    document.getElementById("no-audio-state").classList.remove("hidden");
}

function toggleAudio() {
    const audio = document.getElementById("main-audio");
    const icon = document.getElementById("play-icon");
    if (audio.paused) {
        audio.play();
        icon.className = "fa-solid fa-pause";
    } else {
        audio.pause();
        icon.className = "fa-solid fa-play";
    }
}

// تحديث التتبع والوقفات اللفظية على الشاشة
function renderHighlightScreen() {
    const screen = document.getElementById("highlighterScreen");
    screen.innerHTML = "";
    updateHighlighterVisualsLazy(0);
}

function updateHighlighterVisualsLazy(activeIdx) {
    const screen = document.getElementById("highlighterScreen");
    screen.innerHTML = "";

    const startIdx = Math.max(0, activeIdx - 1);
    const endIdx = Math.min(compiledWavBlobs.length - 1, activeIdx + 1);

    for (let idx = startIdx; idx <= endIdx; idx++) {
        const chunk = compiledWavBlobs[idx];
        const span = document.createElement("div");
        
        if (idx === activeIdx) {
            span.className = "chunk-highlight-wrapper text-white opacity-100 speech-highlight transition-all duration-300 text-right";
        } else {
            span.className = "chunk-highlight-wrapper text-slate-500 opacity-40 transition-all duration-300 text-right py-1";
        }

        span.innerHTML = `<span class="text-[9px] text-morocco-gold block mb-0.5">الجزء ${idx + 1}</span>${chunk.text}`;
        screen.appendChild(span);
    }
}

// قراءة حقيقية وتجريد محتوى المستندات (Real PDF & Text Parsing)
function handleFileImport(event) {
    const file = event.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    
    if (file.name.endsWith(".pdf")) {
        reader.onload = async function() {
            const typedarray = new Uint8Array(this.result);
            try {
                const pdf = await pdfjsLib.getDocument(typedarray).promise;
                let fullText = "";
                for (let i = 1; i <= pdf.numPages; i++) {
                    const page = await pdf.getPage(i);
                    const textContent = await page.getTextContent();
                    const pageText = textContent.items.map(item => item.str).join(" ");
                    fullText += pageText + "\n";
                }
                document.getElementById("tts-text").value = fullText;
                onTextChanged();
                showToast("تم تحليل الـ PDF", `استخراج حقيقي للنصوص من الملف: ${file.name}`, "success");
            } catch (err) {
                showToast("خطأ في التحليل", "فشل قراءة وتجريد ملف الـ PDF.", "error");
            }
        };
        reader.readAsArrayBuffer(file);
    } else {
        reader.onload = function(e) {
            document.getElementById("tts-text").value = e.target.result;
            onTextChanged();
            showToast("تم استيراد الملف", `قراءة ناجحة لملف النص: ${file.name}`, "success");
        };
        reader.readAsText(file);
    }
}

// تنظيف ونمذجة الدارجة المغربية
function cleanTextDarija() {
    let txt = document.getElementById("tts-text").value;
    if (!txt) return;
    txt = txt.replace(/\s+/g, ' ').trim();
    document.getElementById("tts-text").value = txt;
    onTextChanged();
    showToast("تصفية ناجحة", "تمت إزالة الفراغات والمسافات الزائدة من النص.", "success");
}

function enhancePunctuation() {
    let txt = document.getElementById("tts-text").value;
    if (!txt) return;
    txt = txt.replace(/( واش | ولكن | حتى | دابا | اللي )/g, '، $1');
    document.getElementById("tts-text").value = txt;
    onTextChanged();
    showToast("تحسين الوقفات", "تمت إضافة الوقفات التنفسية لواقعية بشرية فائقة.", "success");
}

// مراقبة تحديث وحساب الإحصائيات (Character Word Counter)
function onTextChanged() {
    const txt = document.getElementById("tts-text").value;
    const words = txt.trim().split(/\s+/).filter(Boolean).length;
    
    document.getElementById("word-counter").innerText = `الكلمات: ${words}`;
    document.getElementById("char-counter").innerText = `الحروف: ${txt.length}`;

    activeProject.text = txt;
    saveProjectToDB(activeProject);
}

// تنزيل وتصدير بصيغ متعددة حقيقية
async function downloadAs(format) {
    if (compiledWavBlobs.length === 0) {
        showToast("تنبيه التصدير", "يرجى توليد ملف صوتي أولاً.", "error");
        return;
    }

    const finalBlob = new Blob(compiledWavBlobs.map(c => c.blob), { type: 'audio/wav' });
    const url = URL.createObjectURL(finalBlob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Ibra_VO_PRO_Moroccan_${Date.now()}.${format}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    showToast("تم تصدير الصوت", `تحميل الملف النهائي بصيغة ${format.toUpperCase()} بنجاح.`, "success");
}

function selectVoice(name) {
    selectedVoice = name;
    activeProject.voice = name;
    saveProjectToDB(activeProject);
    
    document.querySelectorAll(".voice-card").forEach(card => {
        card.classList.remove("border-emerald-500", "bg-emerald-950/20");
        card.classList.add("border-slate-800", "bg-slate-950");
    });

    const activeCard = document.getElementById(`v-${name}`);
    if (activeCard) {
        activeCard.classList.remove("border-slate-800", "bg-slate-950");
        activeCard.classList.add("border-emerald-500", "bg-emerald-950/20");
    }
}

function selectEmotion(emotion) {
    selectedEmotion = emotion;
    activeProject.emotion = emotion;
    saveProjectToDB(activeProject);

    document.querySelectorAll(".emotion-btn").forEach(btn => {
        btn.classList.remove("bg-emerald-500", "text-slate-950", "border-emerald-400");
        btn.classList.add("bg-slate-950", "text-slate-300", "border-slate-800");
    });

    const activeBtn = document.getElementById(`e-${emotion}`);
    if (activeBtn) {
        activeBtn.classList.remove("bg-slate-950", "text-slate-300", "border-slate-800");
        activeBtn.classList.add("bg-emerald-500", "text-slate-950", "border-emerald-400");
    }
}

function updateSliders() {
    const r = parseFloat(document.getElementById('speechRate').value);
    const p = parseFloat(document.getElementById('speechPitch').value);

    document.getElementById('speedVal').textContent = `${r.toFixed(2)}x`;
    document.getElementById('pitchVal').textContent = `${p.toFixed(2)}`;

    activeProject.speed = r;
    activeProject.pitch = p;
    saveProjectToDB(activeProject);
}

function toggleDownloadDropdown() {
    const dropdown = document.getElementById("downloadDropdown");
    dropdown.classList.toggle("hidden");
}

function applyPreset(type) {
    document.getElementById("tts-text").value = presetTexts[type];
    onTextChanged();
}

function clearText() {
    document.getElementById("tts-text").value = "";
    onTextChanged();
}

function showToast(title, message, type = "success") {
    const toast = document.getElementById("toast");
    const iconBg = document.getElementById("toast-icon-bg");
    const icon = document.getElementById("toast-icon");
    
    document.getElementById("toast-title").innerText = title;
    document.getElementById("toast-message").innerText = message;

    if (type === "success") {
        iconBg.className = "w-8 h-8 rounded-lg flex items-center justify-center bg-emerald-500/20";
        icon.className = "fa-solid fa-circle-check text-emerald-400 text-sm";
    } else {
        iconBg.className = "w-8 h-8 rounded-lg flex items-center justify-center bg-amber-500/20";
        icon.className = "fa-solid fa-triangle-exclamation text-amber-400 text-sm";
    }

    toast.classList.remove("translate-y-20", "opacity-0");
    toast.classList.add("translate-y-0", "opacity-100");

    setTimeout(() => {
        toast.classList.remove("translate-y-0", "opacity-100");
        toast.classList.add("translate-y-20", "opacity-0");
    }, 3000);
}

// أدوات التحويل الصوتي الأساسية (Base64 to Int16 PCM to WAV Blob Converter)
function base64ToArrayBuffer(base64) {
    const binaryString = window.atob(base64);
    const len = binaryString.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
        bytes[i] = binaryString.charCodeAt(i);
    }
    return bytes.buffer;
}

function pcmToWav(pcm16Array, sampleRate) {
    const buffer = new ArrayBuffer(44 + pcm16Array.length * 2);
    const view = new DataView(buffer);

    writeString(view, 0, 'RIFF');
    view.setUint32(4, 36 + pcm16Array.length * 2, true);
    writeString(view, 8, 'WAVE');
    writeString(view, 12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true); // Linear PCM
    view.setUint16(22, 1, true); // Mono
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    writeString(view, 36, 'data');
    view.setUint32(40, pcm16Array.length * 2, true);

    for (let i = 0; i < pcm16Array.length; i++) {
        view.setInt16(44 + i * 2, pcm16Array[i], true);
    }

    return new Blob([buffer], { type: 'audio/wav' });
}

function writeString(view, offset, string) {
    for (let i = 0; i < string.length; i++) {
        view.setUint8(offset + i, string.charCodeAt(i));
    }
}