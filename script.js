// ========== تطبيق شريك حفظ القرآن – النسخة النهائية الذهبية ==========
// صنع من قبل آمنة سلام الشكري – جميع الحقوق محفوظة 2026
// =====================================================================

// ---------- 1. إعداد Firebase ----------
firebase.initializeApp({
    databaseURL: "https://quran-memorization-partner-default-rtdb.asia-southeast1.firebasedatabase.app"
});
const database = firebase.database();

// ---------- 2. بيانات التطبيق ----------
const appData = {
    currentUser: null,
    currentPage: 'groups',
    currentQuranPage: 1,
    testInProgress: false,
    testPaused: false,
    micPermission: false,
    speechSupported: false,
    testData: {
        currentWordIndex: 0,
        totalWords: 0,
        correctWords: 0,
        incorrectWords: 0,
        startTime: null,
        words: [],
        pageText: '',
        pageNumber: 1,
        juzInfo: '',
        wordTimestamps: [],
        speakingRate: 0
    },
    joinedGroups: [],
    currentGroupChat: null,
    speechRecognition: null,
    isListening: false,
    correctionMode: 'moderate',
    testInterval: null,
    microphoneSensitivity: 5,
    audioPlayers: [],
    chatListener: null,
    groupsListener: null
};

// ---------- 3. بدء التشغيل ----------
document.addEventListener('DOMContentLoaded', function() {
    document.addEventListener('touchstart', (e) => { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });

    if ('webkitSpeechRecognition' in window || 'SpeechRecognition' in window) {
        appData.speechSupported = true;
    } else {
        showNotification('❌ متصفحك لا يدعم التعرف الصوتي. اختبار الحفظ لن يعمل.', 'error');
    }

    initAuthScreen();
    initAppUI();
    initAudioPlayers();
    initAI();
    initEvents();
    initSpeechRecognition();

    checkSavedLogin();
});

// ---------- 4. التحقق من تسجيل الدخول – حماية قصوى ----------
function checkSavedLogin() {
    const saved = localStorage.getItem('quranAppUser') || sessionStorage.getItem('quranAppUser');
    if (saved) {
        try {
            appData.currentUser = JSON.parse(saved);
            document.getElementById('login-screen').classList.remove('active');
            const appScreen = document.getElementById('app-screen');
            appScreen.style.display = 'flex';
            appScreen.classList.add('active');
            document.getElementById('sidebar-username').textContent = appData.currentUser.name;
            loadGroupsFromFirebase();
            loadQuranPage(1);
        } catch (e) {}
    }
}

// ---------- 5. نظام تسجيل الدخول وإنشاء الحساب ----------
function initAuthScreen() {
    const loginBtn = document.getElementById('login-btn');
    const registerBtn = document.getElementById('register-btn');
    const showRegister = document.getElementById('show-register');
    const showLogin = document.getElementById('show-login');
    const forgot = document.getElementById('forgot-password');

    loginBtn.addEventListener('click', (e) => {
        e.preventDefault();
        const username = document.getElementById('username').value.trim();
        const password = document.getElementById('password').value.trim();
        const remember = document.getElementById('remember').checked;
        if (!username || !password) return showNotification('❌ أدخل اسم المستخدم وكلمة المرور', 'warning');
        const users = JSON.parse(localStorage.getItem('quranAppUsers') || '[]');
        const user = users.find(u => u.username === username && u.password === password);
        if (user) {
            appData.currentUser = { id: user.id, name: user.username, level: 'مبتدئ' };
            if (remember) localStorage.setItem('quranAppUser', JSON.stringify(appData.currentUser));
            else sessionStorage.setItem('quranAppUser', JSON.stringify(appData.currentUser));

            document.getElementById('login-screen').classList.remove('active');
            const appScreen = document.getElementById('app-screen');
            appScreen.style.display = 'flex';
            appScreen.classList.add('active');
            document.getElementById('sidebar-username').textContent = appData.currentUser.name;
            loadGroupsFromFirebase();
            loadQuranPage(1);
            showNotification(`✅ مرحباً ${username}!`, 'success');
        } else showNotification('❌ اسم مستخدم أو كلمة مرور غير صحيحة', 'error');
    });

    registerBtn.addEventListener('click', (e) => {
        e.preventDefault();
        const username = document.getElementById('reg-username').value.trim();
        const password = document.getElementById('reg-password').value.trim();
        const confirm = document.getElementById('reg-confirm').value.trim();
        if (!username || !password || !confirm) return showNotification('❌ املأ جميع الحقول', 'warning');
        if (password !== confirm) return showNotification('❌ كلمة المرور غير متطابقة', 'error');
        if (password.length < 6) return showNotification('❌ كلمة المرور 6 أحرف على الأقل', 'warning');
        const users = JSON.parse(localStorage.getItem('quranAppUsers') || '[]');
        if (users.some(u => u.username === username)) return showNotification('❌ اسم المستخدم موجود', 'error');
        const newUser = { id: 'user_' + Date.now(), username, password, createdAt: new Date().toISOString() };
        users.push(newUser);
        localStorage.setItem('quranAppUsers', JSON.stringify(users));
        showNotification('✅ تم إنشاء الحساب! سجل دخولك', 'success');
        document.getElementById('register-form-container').style.display = 'none';
        document.getElementById('login-form-container').style.display = 'block';
        document.getElementById('reg-username').value = '';
        document.getElementById('reg-password').value = '';
        document.getElementById('reg-confirm').value = '';
    });

    showRegister.addEventListener('click', (e) => { e.preventDefault();
        document.getElementById('login-form-container').style.display = 'none';
        document.getElementById('register-form-container').style.display = 'block';
    });
    showLogin.addEventListener('click', (e) => { e.preventDefault();
        document.getElementById('register-form-container').style.display = 'none';
        document.getElementById('login-form-container').style.display = 'block';
    });
    forgot.addEventListener('click', (e) => { e.preventDefault();
        showNotification('📧 تواصل مع الدعم: support@quranapp.com', 'info');
    });
}

// ---------- 6. واجهة التطبيق والقائمة الجانبية ----------
function initAppUI() {
    const menuToggle = document.getElementById('menu-toggle');
    const closeSidebar = document.getElementById('close-sidebar');
    const overlay = document.getElementById('sidebar-overlay');
    const logoutBtn = document.getElementById('logout-btn');
    const sidebar = document.getElementById('sidebar');

    menuToggle.addEventListener('click', () => {
        if (!appData.currentUser) return;
        sidebar.classList.add('active');
        overlay.classList.add('active');
        document.body.style.overflow = 'hidden';
    });

    function closeSidebarFunc() {
        sidebar.classList.remove('active');
        overlay.classList.remove('active');
        document.body.style.overflow = 'auto';
    }
    closeSidebar.addEventListener('click', closeSidebarFunc);
    overlay.addEventListener('click', closeSidebarFunc);

    document.querySelectorAll('.nav-item').forEach(item => {
        item.addEventListener('click', function(e) {
            e.preventDefault();
            if (!appData.currentUser) return;
            const page = this.dataset.page;
            document.querySelectorAll('.nav-item').forEach(i => i.classList.remove('active'));
            this.classList.add('active');
            switchPage(page);
            if (window.innerWidth <= 768) closeSidebarFunc();
        });
    });

    logoutBtn.addEventListener('click', () => {
        if (!appData.currentUser) return;
        if (confirm('تسجيل الخروج؟')) {
            localStorage.removeItem('quranAppUser');
            sessionStorage.removeItem('quranAppUser');
            appData.currentUser = null;
            closeSidebarFunc();
            const appScreen = document.getElementById('app-screen');
            appScreen.style.display = 'none';
            appScreen.classList.remove('active');
            document.getElementById('login-screen').classList.add('active');
            if (appData.groupsListener) appData.groupsListener.off();
            showNotification('تم تسجيل الخروج', 'success');
        }
    });
}

function switchPage(page) {
    document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
    const el = document.getElementById(page + '-page');
    if (el) {
        el.classList.add('active');
        appData.currentPage = page;
        const titles = {
            groups: 'المجموعات',
            'quran-audio': 'الاستماع للقرآن',
            'quran-pages': 'القرآن بصفحات',
            'test-memorization': 'اختبار الحفظ',
            'ai-assistant': 'المساعد الذكي',
            settings: 'الإعدادات'
        };
        document.querySelector('.app-title').textContent = titles[page] || page;
    }
}

// ---------- 7. المجموعات و Firebase ----------
function loadGroupsFromFirebase() {
    if (!appData.currentUser) return;
    if (appData.groupsListener) appData.groupsListener.off();
    const groupsRef = database.ref('groups');
    appData.groupsListener = groupsRef.on('value', (snapshot) => {
        const data = snapshot.val() || {};
        const defaultGroups = ['الأجزاء الأولى', 'الأجزاء الوسطى', 'الأجزاء الأخيرة', 'مجموعة الأحكام'];
        let updates = {};
        defaultGroups.forEach(g => {
            if (!data[g]) {
                updates[g] = {
                    name: g, description: getGroupDesc(g), members: [],
                    messages: [{ id: 'welcome_' + Date.now(), type: 'system', text: `مرحباً بكم في مجموعة ${g}!`, timestamp: new Date().toISOString() }],
                    createdAt: new Date().toISOString(), lastActivity: new Date().toISOString()
                };
            }
        });
        if (Object.keys(updates).length) groupsRef.update(updates);
        renderGroupsCards(data);
        if (appData.joinedGroups.length > 0) updateJoinedGroupsList(data);
    });
}

function getGroupDesc(name) {
    const map = {
        'الأجزاء الأولى': 'لحفظة الأجزاء من 1 إلى 10',
        'الأجزاء الوسطى': 'لحفظة الأجزاء من 11 إلى 20',
        'الأجزاء الأخيرة': 'لحفظة الأجزاء من 21 إلى 30',
        'مجموعة الأحكام': 'لمن يريد إتقان أحكام التلاوة'
    };
    return map[name] || name;
}

function renderGroupsCards(groupsData) {
    const container = document.getElementById('groups-container');
    if (!container) return;
    const groups = ['الأجزاء الأولى', 'الأجزاء الوسطى', 'الأجزاء الأخيرة', 'مجموعة الأحكام'];
    let html = '';
    groups.forEach(g => {
        const grp = groupsData[g] || { members: [], messages: [] };
        const members = (grp.members?.length || 0) + 5;
        const messages = grp.messages?.length || 0;
        html += `
            <div class="group-card" data-group="${g}">
                <div class="group-icon"><i class="fas fa-${g === 'الأجزاء الأولى' ? 'star' : g === 'الأجزاء الوسطى' ? 'adjust' : g === 'الأجزاء الأخيرة' ? 'moon' : 'gavel'}"></i></div>
                <h4>${g}</h4>
                <p class="group-desc">${getGroupDesc(g)}</p>
                <div class="group-stats">
                    <span><i class="fas fa-users"></i> ${members} عضو</span>
                    <span><i class="fas fa-comments"></i> ${messages} رسالة</span>
                </div>
                <button class="btn-join" data-group="${g}">انضم الآن</button>
            </div>
        `;
    });
    container.innerHTML = html;
    document.querySelectorAll('.btn-join').forEach(btn => {
        btn.addEventListener('click', (e) => { e.stopPropagation(); joinGroup(btn.dataset.group); });
    });
    document.querySelectorAll('.group-card').forEach(card => {
        card.addEventListener('click', (e) => {
            if (e.target.classList.contains('btn-join')) return;
            const group = card.dataset.group;
            if (appData.joinedGroups.some(g => g.name === group)) openGroupChat(group);
            else showNotification('انضم للمجموعة أولاً', 'info');
        });
    });
}

function joinGroup(groupName) {
    if (!appData.currentUser) return showNotification('سجل الدخول أولاً', 'warning');
    const groupRef = database.ref(`groups/${groupName}`);
    groupRef.once('value').then(snap => {
        const group = snap.val() || {};
        const members = group.members || [];
        if (members.some(m => m.id === appData.currentUser.id)) {
            showNotification('أنت منضم بالفعل', 'info');
            openGroupChat(groupName);
            return;
        }
        members.push({ id: appData.currentUser.id, name: appData.currentUser.name, joinDate: new Date().toISOString() });
        const messages = group.messages || [];
        messages.push({ id: 'msg_' + Date.now(), type: 'system', text: `انضم ${appData.currentUser.name} إلى المجموعة`, timestamp: new Date().toISOString() });
        groupRef.set({ ...group, members, messages, lastActivity: new Date().toISOString() });
        if (!appData.joinedGroups.some(g => g.name === groupName)) {
            appData.joinedGroups.push({ name: groupName, joinDate: new Date().toISOString() });
            localStorage.setItem('quranAppJoinedGroups', JSON.stringify(appData.joinedGroups));
        }
        showNotification(`✅ تم الانضمام إلى ${groupName}`, 'success');
        openGroupChat(groupName);
    });
}

function leaveGroup(groupName) {
    if (!confirm(`مغادرة ${groupName}؟`)) return;
    const groupRef = database.ref(`groups/${groupName}`);
    groupRef.once('value').then(snap => {
        const group = snap.val() || {};
        group.members = (group.members || []).filter(m => m.id !== appData.currentUser.id);
        group.messages = group.messages || [];
        group.messages.push({ id: 'msg_' + Date.now(), type: 'system', text: `غادر ${appData.currentUser.name} المجموعة`, timestamp: new Date().toISOString() });
        groupRef.set(group);
        appData.joinedGroups = appData.joinedGroups.filter(g => g.name !== groupName);
        localStorage.setItem('quranAppJoinedGroups', JSON.stringify(appData.joinedGroups));
        if (appData.currentGroupChat === groupName) closeGroupChat();
        showNotification(`غادرت ${groupName}`, 'success');
    });
}

function updateJoinedGroupsList(groupsData) {
    const container = document.getElementById('groups-list');
    if (!container) return;
    container.innerHTML = '';
    if (appData.joinedGroups.length === 0) {
        container.innerHTML = '<p style="color: var(--gray-500); padding: 20px; text-align: center;">لم تنضم لأي مجموعة بعد</p>';
        return;
    }
    appData.joinedGroups.forEach(g => {
        const grp = groupsData?.[g.name];
        if (!grp) return;
        const item = document.createElement('div');
        item.className = 'group-item';
        item.innerHTML = `
            <div class="group-info">
                <h5>${g.name}</h5>
                <p>${grp.description || getGroupDesc(g.name)}</p>
            </div>
            <div>
                <button class="btn-chat" data-group="${g.name}"><i class="fas fa-comments"></i> دردشة</button>
                <button class="btn-leave" data-group="${g.name}"><i class="fas fa-sign-out-alt"></i> مغادرة</button>
            </div>
        `;
        container.appendChild(item);
    });
    document.querySelectorAll('.btn-chat').forEach(btn => {
        btn.addEventListener('click', (e) => { e.stopPropagation(); openGroupChat(btn.dataset.group); });
    });
    document.querySelectorAll('.btn-leave').forEach(btn => {
        btn.addEventListener('click', (e) => { e.stopPropagation(); leaveGroup(btn.dataset.group); });
    });
}

// ---------- 8. الدردشة الجماعية ----------
function openGroupChat(groupName) {
    if (!appData.currentUser) return showNotification('سجل الدخول أولاً', 'warning');
    if (appData.chatListener) appData.chatListener.off();
    appData.currentGroupChat = groupName;
    document.getElementById('chat-group-title').textContent = groupName;
    document.getElementById('chat-modal').classList.add('active');
    document.body.style.overflow = 'hidden';

    database.ref(`groups/${groupName}/messages`).once('value').then(snap => {
        const msgs = snap.val() || {};
        const msgsArray = Object.values(msgs).sort((a,b) => (a.timestamp || '').localeCompare(b.timestamp || ''));
        const container = document.getElementById('chat-messages');
        container.innerHTML = '';
        msgsArray.forEach(msg => addMessageToChat(msg));
        setTimeout(() => container.scrollTop = container.scrollHeight, 100);
    });

    database.ref(`groups/${groupName}`).once('value').then(snap => {
        const group = snap.val() || {};
        const total = (group.members?.length || 0) + 5;
        const online = Math.floor(total * 0.7);
        document.getElementById('chat-online-count').textContent = `${online} من ${total} متصل`;
    });

    appData.chatListener = database.ref(`groups/${groupName}/messages`).on('child_added', (snap) => {
        if (appData.currentGroupChat === groupName) {
            const msg = snap.val();
            const container = document.getElementById('chat-messages');
            if (!container.querySelector(`[data-message-id="${msg.id}"]`)) {
                addMessageToChat(msg);
                setTimeout(() => container.scrollTop = container.scrollHeight, 50);
            }
        }
    });

    document.getElementById('chat-input').focus();
}

function addMessageToChat(msg) {
    const container = document.getElementById('chat-messages');
    const div = document.createElement('div');
    div.setAttribute('data-message-id', msg.id || '');
    if (msg.type === 'system') {
        div.className = 'system-message';
        div.textContent = msg.text;
        div.style.cssText = 'text-align:center;color:var(--gray-600);padding:8px;font-style:italic;';
    } else {
        const isSent = msg.senderId === appData.currentUser?.id;
        div.className = `message ${isSent ? 'user' : 'assistant'}`;
        div.innerHTML = `<div class="bubble">${msg.text}</div><span class="time">${formatTime(msg.timestamp)}</span>`;
    }
    container.appendChild(div);
}

function sendGroupMessage() {
    const input = document.getElementById('chat-input');
    const text = input.value.trim();
    if (!text || !appData.currentGroupChat || !appData.currentUser) return;
    const msg = {
        id: 'msg_' + Date.now() + '_' + Math.random().toString(36).substr(2, 6),
        type: 'user',
        text: text,
        senderId: appData.currentUser.id,
        senderName: appData.currentUser.name,
        timestamp: new Date().toISOString()
    };
    database.ref(`groups/${appData.currentGroupChat}/messages`).push().set(msg);
    database.ref(`groups/${appData.currentGroupChat}`).update({ lastActivity: new Date().toISOString() });
    input.value = '';
}

function closeGroupChat() {
    document.getElementById('chat-modal').classList.remove('active');
    document.body.style.overflow = 'auto';
    if (appData.chatListener) appData.chatListener.off();
    appData.currentGroupChat = null;
}

function formatTime(iso) {
    const d = new Date(iso);
    const diff = Math.floor((Date.now() - d) / 60000);
    if (diff < 1) return 'الآن';
    if (diff < 60) return `منذ ${diff} دقيقة`;
    return d.toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' });
}

// ---------- 🎤 التعرف الصوتي المتقدم – يدعم الترتيل الكامل ----------
function initSpeechRecognition() {
    if (!appData.speechSupported) return;
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    appData.speechRecognition = new SpeechRecognition();
    appData.speechRecognition.lang = 'ar';
    appData.speechRecognition.continuous = true;
    appData.speechRecognition.interimResults = false;
    appData.speechRecognition.maxAlternatives = 2;

    appData.speechRecognition.onstart = () => {
        appData.isListening = true;
        document.getElementById('listening-indicator').style.display = 'inline-flex';
        document.getElementById('test-status').textContent = '🎤 استمع...';
    };

    appData.speechRecognition.onresult = (event) => {
        if (!appData.testInProgress || appData.testPaused) return;
        for (let i = event.resultIndex; i < event.results.length; i++) {
            if (event.results[i].isFinal) {
                const spoken = event.results[i][0].transcript.trim();
                if (spoken) processSpokenText(spoken);
            }
        }
    };

    appData.speechRecognition.onerror = (e) => {
        console.warn('Speech error:', e.error);
        if (e.error === 'not-allowed') {
            showNotification('❌ لم يتم منح إذن الميكروفون', 'error');
            appData.micPermission = false;
            document.getElementById('start-test-btn').disabled = true;
        }
    };

    appData.speechRecognition.onend = () => {
        appData.isListening = false;
        document.getElementById('listening-indicator').style.display = 'none';
        if (appData.testInProgress && !appData.testPaused && appData.micPermission) {
            try { appData.speechRecognition.start(); } catch (e) {}
        }
    };
}

// طلب إذن الميكروفون
async function requestMicrophonePermission() {
    if (!appData.speechSupported) {
        showNotification('❌ متصفحك لا يدعم التعرف الصوتي', 'error');
        return false;
    }
    try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        stream.getTracks().forEach(t => t.stop());
        appData.micPermission = true;
        showNotification('✅ الميكروفون جاهز', 'success');
        document.getElementById('start-test-btn').disabled = false;
        return true;
    } catch (err) {
        showNotification('❌ لا يمكن الوصول للميكروفون', 'error');
        appData.micPermission = false;
        return false;
    }
}

// ========== 🚀 خوارزمية مطابقة الترتيل ==========
function alignSpokenWithExpected(spoken, expectedWords, startIndex) {
    const spokenWords = spoken.split(' ').filter(w => w.trim() !== '');
    if (spokenWords.length === 0) return 0;
    
    let matched = 0;
    for (let i = 0; i < spokenWords.length; i++) {
        if (startIndex + i >= expectedWords.length) break;
        const expected = expectedWords[startIndex + i].text;
        const similarity = calculateSimilarity(spokenWords[i], expected);
        if (similarity >= getThreshold()) {
            matched++;
        } else {
            break;
        }
    }
    return matched;
}

function calculateSimilarity(s1, s2) {
    const normalize = (s) => {
        return s
            .replace(/[ًٌٍَُِّْ]/g, '')
            .replace(/[إأآا]/g, 'ا')
            .replace(/[ؤئء]/g, 'ء')
            .replace(/[ة]/g, 'ه')
            .replace(/[ى]/g, 'ي')
            .replace(/\s+/g, ' ')
            .trim();
    };
    const a = normalize(s1);
    const b = normalize(s2);
    if (a === b) return 1.0;
    if (a.includes(b) || b.includes(a)) return 0.8;
    let matches = 0;
    for (let i = 0; i < Math.min(a.length, b.length); i++) {
        if (a[i] === b[i]) matches++;
    }
    return matches / Math.max(a.length, b.length);
}

function getThreshold() {
    const mode = document.getElementById('correction-mode').value;
    return { strict: 0.7, moderate: 0.5, lenient: 0.35 }[mode] || 0.5;
}

function processSpokenText(spoken) {
    const startIdx = appData.testData.currentWordIndex;
    if (startIdx >= appData.testData.totalWords) return;
    
    const expectedWords = appData.testData.words;
    const numMatched = alignSpokenWithExpected(spoken, expectedWords, startIdx);
    
    if (numMatched > 0) {
        const spokenWords = spoken.split(' ').filter(w => w.trim() !== '');
        for (let i = 0; i < numMatched; i++) {
            const idx = startIdx + i;
            const wordData = expectedWords[idx];
            if (!wordData.isRevealed) {
                const spokenWord = spokenWords[i] || wordData.text;
                const similarity = calculateSimilarity(spokenWord, wordData.text);
                revealWord(idx, true, spokenWord, similarity);
            }
        }
        appData.testData.currentWordIndex += numMatched;
        updateNextCurrentWord();
    } else {
        showNotification('🗣️ لم نتمكن من مطابقة القراءة، حاول مجدداً', 'warning');
    }
    
    updateTestStatistics();
    if (appData.testData.currentWordIndex >= appData.testData.totalWords) {
        setTimeout(() => finishTest(false), 800);
    }
}

function revealWord(index, isCorrect, spoken, similarity = 1) {
    const el = document.querySelector(`[data-word-index="${index}"]`);
    const word = appData.testData.words[index];
    if (!el || !word || word.isRevealed) return;

    word.isRevealed = true;
    word.isCorrect = isCorrect;

    if (isCorrect) {
        appData.testData.correctWords++;
        el.classList.add('correct');
        el.classList.remove('current');
        el.style.opacity = '1';
        document.getElementById('current-word-display').textContent = word.text;
        document.getElementById('current-accuracy').textContent = Math.round(similarity * 100) + '%';
    } else {
        appData.testData.incorrectWords++;
        el.classList.add('incorrect');
        el.classList.remove('current');
        el.style.opacity = '1';
        document.getElementById('current-word-display').textContent = word.text + ' ❌';
        document.getElementById('current-accuracy').textContent = Math.round(similarity * 100) + '%';
        showNotification(`❌ النطق: "${spoken}"`, 'error');
    }

    updateProgressBar();
    calculateSpeakingRate();
}

function updateNextCurrentWord() {
    if (appData.testData.currentWordIndex < appData.testData.totalWords) {
        const nextEl = document.querySelector(`[data-word-index="${appData.testData.currentWordIndex}"]`);
        document.querySelectorAll('.word-highlight.current').forEach(el => el.classList.remove('current'));
        if (nextEl) {
            nextEl.classList.add('current');
            nextEl.style.opacity = '0.4';
        }
    }
}

function updateProgressBar() {
    const p = ((appData.testData.correctWords + appData.testData.incorrectWords) / appData.testData.totalWords) * 100;
    document.getElementById('overall-progress').style.width = p + '%';
    document.getElementById('progress-text').textContent = Math.round(p) + '%';
}

function calculateSpeakingRate() {
    if (appData.testData.wordTimestamps.length < 2) return;
    const first = appData.testData.wordTimestamps[0].time;
    const last = appData.testData.wordTimestamps[appData.testData.wordTimestamps.length - 1].time;
    const sec = (last - first) / 1000;
    appData.testData.speakingRate = sec > 0 ? Math.round((appData.testData.wordTimestamps.length / sec) * 60) : 0;
}

// ---------- التحكم بالاختبار ----------
function startTest() {
    if (!appData.testData.pageText) return showNotification('حمّل صفحة أولاً', 'warning');
    if (!appData.micPermission) {
        requestMicrophonePermission().then(granted => { if (granted) startTest(); });
        return;
    }

    appData.testInProgress = true;
    appData.testPaused = false;
    appData.testData.startTime = new Date();
    appData.testData.currentWordIndex = 0;
    appData.testData.correctWords = 0;
    appData.testData.incorrectWords = 0;
    appData.testData.wordTimestamps = [];

    document.getElementById('start-test-btn').disabled = true;
    document.getElementById('pause-test-btn').disabled = false;
    document.getElementById('stop-test-btn').disabled = false;
    document.getElementById('test-stats').style.display = 'block';

    document.querySelectorAll('.word-highlight').forEach(el => {
        el.style.opacity = '0';
        el.classList.remove('correct', 'incorrect', 'current');
    });
    const firstEl = document.querySelector('[data-word-index="0"]');
    if (firstEl) {
        firstEl.classList.add('current');
        firstEl.style.opacity = '0.4';
    }

    if (appData.speechSupported && appData.speechRecognition) {
        try { appData.speechRecognition.start(); } catch (e) {}
    }

    startTestTimer();
    showNotification('🚀 ابدأ القراءة...', 'success');
}

function pauseTest() {
    if (!appData.testInProgress) return;
    appData.testPaused = !appData.testPaused;
    if (appData.testPaused) {
        document.getElementById('pause-test-btn').innerHTML = '<i class="fas fa-play"></i> استئناف';
        document.getElementById('test-status').textContent = '⏸ متوقف مؤقتاً';
        if (appData.speechRecognition && appData.isListening) appData.speechRecognition.stop();
    } else {
        document.getElementById('pause-test-btn').innerHTML = '<i class="fas fa-pause"></i> إيقاف مؤقت';
        document.getElementById('test-status').textContent = '🎤 استمع...';
        if (appData.speechSupported && appData.speechRecognition && appData.micPermission) {
            try { appData.speechRecognition.start(); } catch (e) {}
        }
    }
}

function stopTest() { if (appData.testInProgress) finishTest(true); }

function finishTest(stopped) {
    appData.testInProgress = false;
    appData.testPaused = false;
    if (appData.speechRecognition && appData.isListening) appData.speechRecognition.stop();
    if (appData.testInterval) clearInterval(appData.testInterval);

    document.getElementById('start-test-btn').disabled = false;
    document.getElementById('pause-test-btn').disabled = true;
    document.getElementById('stop-test-btn').disabled = true;
    document.getElementById('listening-indicator').style.display = 'none';
    document.getElementById('test-status').textContent = stopped ? '🛑 تم الإيقاف' : '🏁 تم الانتهاء';
    showNotification(stopped ? 'تم إيقاف الاختبار' : 'أحسنت! 🎉', stopped ? 'info' : 'success');
    showDetailedFeedback();
}

function resetTestUI() {
    appData.testData.currentWordIndex = 0;
    appData.testData.correctWords = 0;
    appData.testData.incorrectWords = 0;
    appData.testData.startTime = null;
    appData.testData.wordTimestamps = [];
    appData.testData.speakingRate = 0;

    document.getElementById('test-status').textContent = '⚪ جاهز';
    document.getElementById('current-word-display').textContent = '---';
    document.getElementById('current-accuracy').textContent = '0%';
    document.getElementById('overall-progress').style.width = '0%';
    document.getElementById('progress-text').textContent = '0%';
    document.getElementById('listening-indicator').style.display = 'none';
    document.getElementById('start-test-btn').disabled = !appData.micPermission;
    document.getElementById('pause-test-btn').disabled = true;
    document.getElementById('stop-test-btn').disabled = true;
    document.getElementById('test-stats').style.display = 'none';

    document.querySelectorAll('.word-highlight').forEach(el => {
        el.style.opacity = '0';
        el.classList.remove('correct', 'incorrect', 'current');
    });
    const firstEl = document.querySelector('[data-word-index="0"]');
    if (firstEl) {
        firstEl.classList.add('current');
        firstEl.style.opacity = '0.4';
    }

    appData.testInProgress = false;
    appData.testPaused = false;
}

function startTestTimer() {
    if (appData.testInterval) clearInterval(appData.testInterval);
    appData.testInterval = setInterval(() => {
        if (appData.testInProgress && !appData.testPaused) updateTestStatistics();
    }, 1000);
}

function updateTestStatistics() {
    if (!appData.testData.startTime) return;
    const elapsed = Math.floor((Date.now() - appData.testData.startTime) / 1000);
    const mins = Math.floor(elapsed / 60), secs = elapsed % 60;
    const total = appData.testData.correctWords + appData.testData.incorrectWords;
    const acc = total > 0 ? Math.round((appData.testData.correctWords / total) * 100) : 0;

    document.getElementById('accuracy-stat').textContent = acc + '%';
    document.getElementById('correct-words').textContent = appData.testData.correctWords + '/' + total;
    document.getElementById('incorrect-words').textContent = appData.testData.incorrectWords;
    document.getElementById('time-elapsed').textContent = `${mins.toString().padStart(2,'0')}:${secs.toString().padStart(2,'0')}`;
    document.getElementById('reading-speed').textContent = appData.testData.speakingRate + ' ك/د';
    document.getElementById('current-accuracy').textContent = acc + '%';

    let level = 'مبتدئ';
    if (acc >= 80) level = 'متميز';
    else if (acc >= 60) level = 'جيد جداً';
    else if (acc >= 40) level = 'جيد';
    else if (acc >= 20) level = 'مقبول';
    document.getElementById('performance-level').textContent = level;
}

function showDetailedFeedback() {
    const total = appData.testData.correctWords + appData.testData.incorrectWords;
    const acc = total > 0 ? Math.round((appData.testData.correctWords / total) * 100) : 0;
    let feedback = '';
    if (acc >= 70) feedback = '<strong>🌟 حفظ ممتاز</strong><br>أنت في الطريق الصحيح.';
    else if (acc >= 50) feedback = '<strong>📘 أداء جيد</strong><br>راجع الكلمات الخاطئة.';
    else if (acc >= 30) feedback = '<strong>📖 يحتاج مراجعة</strong><br>كرر قراءة الصفحة.';
    else feedback = '<strong>🔄 مزيد من التدريب</strong><br>استمع ثم حاول مجدداً.';
    document.getElementById('detailed-feedback').innerHTML = feedback;
}

// ---------- تحميل صفحات القرآن ----------
async function loadQuranPage(page) {
    if (!page || page < 1 || page > 604) return showNotification('رقم الصفحة من 1 إلى 604', 'warning');
    document.getElementById('page-loading').style.display = 'block';
    document.getElementById('quran-page-container').style.display = 'none';
    try {
        const res = await fetch(`https://api.alquran.cloud/v1/page/${page}/ar.quran-simple`);
        if (!res.ok) throw new Error();
        const data = await res.json();
        if (data.code === 200 && data.data?.ayahs) {
            let html = '';
            data.data.ayahs.forEach(a => html += `<p class="quran-verse">${a.text} <span class="verse-number">${a.numberInSurah}</span></p>`);
            const juz = Math.ceil(page / 20), hizb = Math.ceil(page / 10);
            document.getElementById('quran-text').innerHTML = html;
            document.getElementById('page-number').textContent = `الصفحة ${page}`;
            document.getElementById('page-number-end').textContent = `الجزء ${juz} - الحزب ${hizb}`;
            document.getElementById('current-page').textContent = page;
            appData.currentQuranPage = page;
        }
    } catch (e) {
        document.getElementById('quran-text').innerHTML = '<p class="quran-verse">بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ <span class="verse-number">1</span></p>';
        document.getElementById('page-number-end').textContent = 'الجزء 1 - الحزب 1';
    }
    setTimeout(() => {
        document.getElementById('page-loading').style.display = 'none';
        document.getElementById('quran-page-container').style.display = 'block';
    }, 300);
    return true;
}

// ---------- تحميل صفحة الاختبار ----------
async function loadTestPage() {
    const page = parseInt(document.getElementById('page-input-test').value);
    if (!page || page < 1 || page > 604) return showNotification('أدخل رقم صفحة صحيح', 'warning');
    const btn = document.getElementById('load-page-btn');
    btn.disabled = true;
    btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> جاري...';
    try {
        await loadQuranPage(page);
        const verses = document.querySelectorAll('.quran-verse');
        let full = '';
        verses.forEach(v => {
            let txt = v.textContent.replace(/[٠-٩]/g, '').replace(/\d+/g, '').trim();
            full += txt + ' ';
        });
        full = full.replace(/\s+/g, ' ').trim();
        appData.testData.pageText = full;
        appData.testData.pageNumber = page;
        appData.testData.juzInfo = document.getElementById('page-number-end').textContent;
        document.getElementById('test-page-number').textContent = `الصفحة ${page}`;
        document.getElementById('test-juz-info').textContent = appData.testData.juzInfo;
        prepareTestText(full);
        showNotification(`✅ تم تحميل الصفحة ${page}`, 'success');
        document.getElementById('start-test-btn').disabled = !appData.micPermission;
        resetTestUI();
    } catch (e) {
        showNotification('❌ فشل التحميل', 'error');
    } finally {
        btn.disabled = false;
        btn.innerHTML = 'تحميل';
    }
}

function prepareTestText(text) {
    const container = document.getElementById('test-text-container');
    container.innerHTML = '';
    const words = text.split(' ').filter(w => w.trim() !== '');
    appData.testData.words = words.map((w,i) => ({ text: w, index: i, isRevealed: false, isCorrect: null, timestamp: null }));
    appData.testData.totalWords = words.length;
    appData.testData.currentWordIndex = 0;
    words.forEach((w,i) => {
        const span = document.createElement('span');
        span.className = 'word-highlight';
        span.dataset.wordIndex = i;
        span.textContent = w;
        span.style.opacity = '0';
        container.appendChild(span);
        container.appendChild(document.createTextNode(' '));
    });
    const firstEl = document.querySelector('[data-word-index="0"]');
    if (firstEl) {
        firstEl.classList.add('current');
        firstEl.style.opacity = '0.4';
    }
}

// ---------- مشغل الصوت ----------
function initAudioPlayers() {
    document.querySelectorAll('.btn-play').forEach(btn => {
        btn.addEventListener('click', function(e) {
            e.preventDefault();
            const wrapper = this.closest('.audio-player-wrapper');
            const audio = wrapper.querySelector('.audio-instance');
            if (!audio.src) audio.src = this.dataset.src;
            if (audio.paused) {
                document.querySelectorAll('.audio-instance').forEach(p => { if (p !== audio) p.pause(); });
                audio.play();
                this.classList.add('playing');
                this.innerHTML = '<i class="fas fa-pause"></i>';
            } else {
                audio.pause();
                this.classList.remove('playing');
                this.innerHTML = '<i class="fas fa-play"></i>';
            }
            audio.onended = () => {
                this.classList.remove('playing');
                this.innerHTML = '<i class="fas fa-play"></i>';
            };
        });
    });
}

// ---------- المساعد الذكي ----------
function initAI() {
    const sendBtn = document.getElementById('ai-send-btn');
    const input = document.getElementById('ai-input');
    const container = document.getElementById('ai-messages');

    sendBtn.addEventListener('click', () => {
        const text = input.value.trim();
        if (!text) return;
        const userMsg = document.createElement('div');
        userMsg.className = 'message user';
        userMsg.innerHTML = `<div class="bubble">${text}</div><span class="time">الآن</span>`;
        container.appendChild(userMsg);
        container.scrollTop = container.scrollHeight;
        input.value = '';

        setTimeout(() => {
            const replies = [
                '🎯 خصص 15 دقيقة يومياً للحفظ.',
                '📖 استمع للآية قبل الحفظ.',
                '🔄 راجع المحفوظ أولاً بأول.',
                '🤲 الدعاء يسهل الحفظ.',
                '✍️ كتابة الآيات تثبت الحفظ.',
                '🎙️ سجل صوتك واستمع إليه.'
            ];
            const reply = replies[Math.floor(Math.random() * replies.length)];
            const assistantMsg = document.createElement('div');
            assistantMsg.className = 'message assistant';
            assistantMsg.innerHTML = `<div class="bubble">${reply}</div><span class="time">الآن</span>`;
            container.appendChild(assistantMsg);
            container.scrollTop = container.scrollHeight;
        }, 600);
    });

    input.addEventListener('keypress', (e) => { if (e.key === 'Enter') sendBtn.click(); });
}

// ---------- الإشعارات والإعدادات ----------
function loadSettings() {
    const sens = localStorage.getItem('quranAppMicSensitivity');
    if (sens) {
        appData.microphoneSensitivity = parseInt(sens);
        document.getElementById('microphone-sensitivity').value = sens;
    }
}

function showNotification(msg, type = 'info') {
    const area = document.getElementById('notification-area');
    const notif = document.createElement('div');
    notif.className = `notification ${type}`;
    notif.innerHTML = `<i class="fas ${type==='success'?'fa-check-circle':type==='error'?'fa-exclamation-circle':type==='warning'?'fa-exclamation-triangle':'fa-info-circle'}"></i>
                       <p>${msg}</p>
                       <button class="notification-close"><i class="fas fa-times"></i></button>`;
    area.appendChild(notif);
    notif.querySelector('.notification-close').addEventListener('click', () => notif.remove());
    setTimeout(() => notif.remove(), 4000);
}

function initEvents() {
    document.getElementById('prev-page').addEventListener('click', () => {
        if (!appData.currentUser) return;
        if (appData.currentQuranPage > 1) loadQuranPage(appData.currentQuranPage - 1);
    });
    document.getElementById('next-page').addEventListener('click', () => {
        if (!appData.currentUser) return;
        if (appData.currentQuranPage < 604) loadQuranPage(appData.currentQuranPage + 1);
    });
    document.getElementById('jump-btn').addEventListener('click', () => {
        if (!appData.currentUser) return;
        const p = parseInt(document.getElementById('jump-to-page').value);
        if (p && p >=1 && p<=604) loadQuranPage(p);
        else showNotification('رقم غير صحيح', 'warning');
    });
    document.getElementById('jump-to-page').addEventListener('keypress', (e) => {
        if (e.key === 'Enter' && appData.currentUser) document.getElementById('jump-btn').click();
    });

    document.getElementById('load-page-btn').addEventListener('click', () => { if (appData.currentUser) loadTestPage(); });
    document.getElementById('page-input-test').addEventListener('keypress', (e) => { if (e.key === 'Enter' && appData.currentUser) loadTestPage(); });
    document.getElementById('request-mic-btn').addEventListener('click', () => { if (appData.currentUser) requestMicrophonePermission(); });
    document.getElementById('start-test-btn').addEventListener('click', () => { if (appData.currentUser) startTest(); });
    document.getElementById('pause-test-btn').addEventListener('click', () => { if (appData.currentUser) pauseTest(); });
    document.getElementById('stop-test-btn').addEventListener('click', () => { if (appData.currentUser) stopTest(); });
    document.getElementById('reset-test-btn').addEventListener('click', () => { if (appData.currentUser) resetTestUI(); });
    document.getElementById('correction-mode').addEventListener('change', (e) => { appData.correctionMode = e.target.value; });

    document.getElementById('chat-send').addEventListener('click', () => { if (appData.currentUser) sendGroupMessage(); });
    document.getElementById('chat-input').addEventListener('keypress', (e) => { if (e.key === 'Enter' && appData.currentUser) sendGroupMessage(); });
    document.getElementById('close-chat').addEventListener('click', closeGroupChat);

    document.getElementById('change-name-btn').addEventListener('click', () => {
        if (!appData.currentUser) return;
        const newName = prompt('الاسم الجديد:', appData.currentUser.name);
        if (newName && newName.trim()) {
            appData.currentUser.name = newName.trim();
            document.getElementById('sidebar-username').textContent = newName.trim();
            localStorage.setItem('quranAppUser', JSON.stringify(appData.currentUser));
            showNotification('✅ تم تغيير الاسم', 'success');
        }
    });
    document.getElementById('microphone-sensitivity').addEventListener('input', (e) => {
        appData.microphoneSensitivity = e.target.value;
        localStorage.setItem('quranAppMicSensitivity', e.target.value);
    });
    document.getElementById('contact-btn').addEventListener('click', () => {
        showNotification('📧 amna@quranapp.com', 'info');
    });

    const savedGroups = localStorage.getItem('quranAppJoinedGroups');
    if (savedGroups) { try { appData.joinedGroups = JSON.parse(savedGroups); } catch(e) {} }
}

loadSettings();