// =========================================================================
// PHASE 3: 2-TIER COACH MEMORY, 1-5 HYBRID INJURY TRACKING & COACH TAB
// =========================================================================

const RECOVERY_SCALE_META = {
    1: { score: 1, short: "Can't Train", desc: "Sharp pain — offload completely", pill: "border-rose-500/60 bg-rose-500/20 text-rose-300", idle: "text-rose-400" },
    2: { score: 2, short: "Painful", desc: "Limited — non-impact / mobility only", pill: "border-orange-500/60 bg-orange-500/20 text-orange-300", idle: "text-orange-400" },
    3: { score: 3, short: "Nagging", desc: "Easy volume ok — skip speed & plyo", pill: "border-amber-500/60 bg-amber-500/20 text-amber-300", idle: "text-amber-400" },
    4: { score: 4, short: "Mild", desc: "Mostly good — ease into intensity", pill: "border-sky-500/60 bg-sky-500/20 text-sky-300", idle: "text-sky-400" },
    5: { score: 5, short: "100% ✓", desc: "Feels great — clears active tweak", pill: "border-emerald-500/60 bg-emerald-500/20 text-emerald-300", idle: "text-emerald-400" }
};
window.RECOVERY_SCALE_META = RECOVERY_SCALE_META;

let pendingCoachResponseState = null;
let pendingNotebookImportProposal = null;
let pendingToastIssueSuggestion = null;
let activeCoachSubTab = 'ask';

function getCoachTodayYMD() {
    const d = typeof getAppNow === 'function' ? getAppNow() : new Date();
    if (typeof formatLocalDateYYYYMMDD === 'function') return formatLocalDateYYYYMMDD(d);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function daysBetweenYMD(startYmd, endYmd) {
    if (!startYmd || !endYmd) return 0;
    const d1 = typeof parseLocalDate === 'function' ? parseLocalDate(startYmd) : new Date(startYmd);
    const d2 = typeof parseLocalDate === 'function' ? parseLocalDate(endYmd) : new Date(endYmd);
    if (isNaN(d1.getTime()) || isNaN(d2.getTime())) return 0;
    const m1 = new Date(d1.getFullYear(), d1.getMonth(), d1.getDate());
    const m2 = new Date(d2.getFullYear(), d2.getMonth(), d2.getDate());
    return Math.round((m2.getTime() - m1.getTime()) / 86400000);
}

function getNormalizedCoachMemory(profile) {
    const p = profile || (typeof userProfileData !== 'undefined' ? userProfileData : {}) || {};
    const raw = (p.coachMemory && typeof p.coachMemory === 'object') ? p.coachMemory : null;
    const trimCap = (s, max) => (typeof s === 'string' ? s.trim().slice(0, max) : '');

    if (raw) {
        const dp = (raw.durableProfile && typeof raw.durableProfile === 'object') ? raw.durableProfile : {};
        const activeIssues = Array.isArray(raw.activeIssues)
            ? raw.activeIssues.filter(i => i && i.area).slice(0, 3).map((i, idx) => {
                const rating = Math.min(4, Math.max(1, Math.round(Number(i.recoveryRating) || 3)));
                const lowest = Math.min(rating, Math.max(1, Math.round(Number(i.lowestRating !== undefined ? i.lowestRating : rating) || rating)));
                return {
                    id: trimCap(i.id, 40) || `iss_${Date.now()}_${idx}`,
                    area: trimCap(i.area, 60),
                    recoveryRating: rating,
                    lowestRating: lowest,
                    notes: trimCap(i.notes, 140),
                    firstLogged: String(i.firstLogged || getCoachTodayYMD()).slice(0, 10),
                    lastCheckedIn: String(i.lastCheckedIn || i.firstLogged || getCoachTodayYMD()).slice(0, 10),
                    occurrences: Math.max(1, Math.round(Number(i.occurrences) || 1)),
                    ratingHistory: Array.isArray(i.ratingHistory) ? i.ratingHistory.slice(-5) : [{ date: String(i.firstLogged || getCoachTodayYMD()).slice(0, 10), score: rating }]
                };
            })
            : [];
        const monthlySummaries = Array.isArray(raw.monthlySummaries)
            ? raw.monthlySummaries.filter(m => m && m.month).map(m => ({
                month: String(m.month).slice(0, 7),
                stats: trimCap(m.stats, 140),
                summary: trimCap(m.summary, 160)
            }))
            : [];
        return {
            activeIssues,
            recentFocus: trimCap(raw.recentFocus, 240),
            durableProfile: {
                bodyHistory: trimCap(dp.bodyHistory, 220),
                fuelAndRecovery: trimCap(dp.fuelAndRecovery, 220),
                trainingIdentity: trimCap(dp.trainingIdentity, 220),
                gearAndEnvironment: trimCap(dp.gearAndEnvironment, 220)
            },
            monthlySummaries,
            lastMonthlyRollupMonth: trimCap(raw.lastMonthlyRollupMonth, 7) || null
        };
    }

    // Automatic one-time non-destructive seeding from legacy profile fields
    const todayStr = getCoachTodayYMD();
    const seededIssues = [];
    const legacyAcute = trimCap(p.acuteInjuries, 140);
    if (legacyAcute) {
        seededIssues.push({
            id: 'iss_legacy_1',
            area: legacyAcute.length <= 36 ? legacyAcute : 'Reported Tweak',
            recoveryRating: 3,
            lowestRating: 3,
            notes: legacyAcute,
            firstLogged: todayStr,
            lastCheckedIn: todayStr,
            occurrences: 1,
            ratingHistory: [{ date: todayStr, score: 3 }]
        });
    }

    const legacyChronic = trimCap(p.chronicLimitations, 220);
    const legacyNotes = trimCap(p.userBaselineNotes, 220);
    const equipArr = Array.isArray(p.equipmentList) ? p.equipmentList : [];
    const seededGear = equipArr.length > 0 ? trimCap(`Equipment: ${equipArr.join(', ')}`, 220) : '';

    return {
        activeIssues: seededIssues,
        recentFocus: '',
        durableProfile: {
            bodyHistory: legacyChronic,
            fuelAndRecovery: trimCap(p.dietaryPreferences, 220),
            trainingIdentity: legacyNotes,
            gearAndEnvironment: seededGear
        },
        monthlySummaries: [],
        lastMonthlyRollupMonth: null
    };
}
window.getNormalizedCoachMemory = getNormalizedCoachMemory;

function buildCoachMemoryPayloadForAI(profile) {
    const mem = getNormalizedCoachMemory(profile);
    return {
        activeIssues: mem.activeIssues.slice(0, 3),
        recentFocus: mem.recentFocus,
        durableProfile: mem.durableProfile,
        // Tier 2 Rolling 12-Month Cap for prompts (all months remain persisted in Firestore)
        monthlySummaries: mem.monthlySummaries.slice(-12),
        lastMonthlyRollupMonth: mem.lastMonthlyRollupMonth
    };
}
window.buildCoachMemoryPayloadForAI = buildCoachMemoryPayloadForAI;

async function persistCoachMemory(mem, options = {}) {
    const sanitized = getNormalizedCoachMemory({ coachMemory: mem });
    sanitized.updatedAt = new Date().toISOString();

    if (typeof userProfileData !== 'undefined' && userProfileData) {
        userProfileData.coachMemory = sanitized;
        userProfileData.acuteInjuries = sanitized.activeIssues
            .map(i => `${i.area} (${i.recoveryRating}/5${i.notes ? ': ' + i.notes : ''})`)
            .join(' | ');
        if (options.syncBodyHistoryToChronic !== false && sanitized.durableProfile.bodyHistory) {
            userProfileData.chronicLimitations = sanitized.durableProfile.bodyHistory;
        }
    }

    if (typeof db !== 'undefined' && db && typeof userId !== 'undefined' && userId) {
        const updates = {
            coachMemory: sanitized,
            acuteInjuries: sanitized.activeIssues
                .map(i => `${i.area} (${i.recoveryRating}/5${i.notes ? ': ' + i.notes : ''})`)
                .join(' | ')
        };
        if (options.syncBodyHistoryToChronic !== false) {
            updates.chronicLimitations = sanitized.durableProfile.bodyHistory || '';
        }
        try {
            await db.collection('users').doc(userId).update(updates);
        } catch (err) {
            console.error('Failed to persist coachMemory:', err);
        }
    }

    renderCoachNotebook(userProfileData);
    renderHomeInjuryCheckInBanner(userProfileData);
    return sanitized;
}
window.persistCoachMemory = persistCoachMemory;

// =========================================================================
// 1-5 HYBRID INJURY TRACKING & LIFECYCLE
// =========================================================================
async function upsertActiveIssue({ area, recoveryRating = 3, notes = '' }) {
    const cleanArea = String(area || '').trim().slice(0, 60);
    if (!cleanArea) return null;

    const score = Math.min(4, Math.max(1, Math.round(Number(recoveryRating) || 3)));
    const cleanNotes = String(notes || '').trim().slice(0, 140);
    const todayStr = getCoachTodayYMD();
    const mem = getNormalizedCoachMemory(userProfileData);

    const existingIdx = mem.activeIssues.findIndex(i => i.area.toLowerCase() === cleanArea.toLowerCase());
    if (existingIdx !== -1) {
        const ex = mem.activeIssues[existingIdx];
        ex.recoveryRating = score;
        ex.lowestRating = Math.min(ex.lowestRating || score, score);
        if (cleanNotes) ex.notes = cleanNotes;
        ex.lastCheckedIn = todayStr;
        ex.occurrences = (ex.occurrences || 1) + 1;
        ex.ratingHistory = [...(ex.ratingHistory || []), { date: todayStr, score }].slice(-5);
    } else {
        if (mem.activeIssues.length >= 3) {
            alert('You can track up to 3 active tweaks at once. Mark a healed tweak as 5/5 in My Notebook to free a slot.');
            return null;
        }
        mem.activeIssues.push({
            id: 'iss_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
            area: cleanArea,
            recoveryRating: score,
            lowestRating: score,
            notes: cleanNotes,
            firstLogged: todayStr,
            lastCheckedIn: todayStr,
            occurrences: 1,
            ratingHistory: [{ date: todayStr, score }]
        });
    }

    return await persistCoachMemory(mem);
}
window.upsertActiveIssue = upsertActiveIssue;

async function rateActiveIssue(issueId, scoreVal, options = {}) {
    const score = Math.min(5, Math.max(1, Math.round(Number(scoreVal) || 3)));
    const mem = getNormalizedCoachMemory(userProfileData);
    const idx = mem.activeIssues.findIndex(i => i.id === issueId);
    if (idx === -1) return null;

    const issue = mem.activeIssues[idx];
    const todayStr = getCoachTodayYMD();

    if (score === 5) {
        // Auto-clear on 5/5 (Feels 100%) — Prune brief mild soreness vs graduate longer/notable issues to bodyHistory
        const durationDays = Math.max(0, daysBetweenYMD(issue.firstLogged, todayStr));
        const shouldGraduate = durationDays >= 7 || (issue.lowestRating || issue.recoveryRating) <= 3 || (issue.occurrences || 1) >= 2;
        mem.activeIssues.splice(idx, 1);

        if (shouldGraduate) {
            const dObj = typeof parseLocalDate === 'function' ? parseLocalDate(todayStr) : new Date();
            const monYear = dObj.toLocaleDateString(undefined, { month: 'short', year: '2-digit' });
            const gradNote = `${issue.area} (${monYear}, hit ${issue.lowestRating || issue.recoveryRating}/5${issue.notes ? ' — ' + issue.notes.slice(0, 45) : ''})`;
            const curHist = (mem.durableProfile.bodyHistory || '').trim();
            if (!curHist.toLowerCase().includes(issue.area.toLowerCase())) {
                const combined = curHist ? `${curHist}; ${gradNote}` : gradNote;
                mem.durableProfile.bodyHistory = combined.slice(0, 220);
            }
        }
        await persistCoachMemory(mem);
        return { resolved: true, graduated: shouldGraduate };
    }

    // Ratings 1..4: update active issue + check-in trajectory
    issue.recoveryRating = score;
    issue.lowestRating = Math.min(issue.lowestRating || score, score);
    issue.lastCheckedIn = todayStr;
    issue.ratingHistory = [...(issue.ratingHistory || []), { date: todayStr, score }].slice(-5);
    await persistCoachMemory(mem);

    if (options.fromHomeBanner && score <= 2) {
        const banner = document.getElementById('home-injury-checkin-banner');
        if (banner) {
            banner.classList.remove('hidden');
            banner.innerHTML = `
                <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 w-full">
                    <div class="text-xs text-amber-100">
                        <span class="font-black text-rose-300">Got it (${issue.area}: ${score}/5).</span> Coach will protect this area. Want to lighten today's session?
                    </div>
                    <div class="flex items-center gap-2 shrink-0">
                        <button type="button" onclick="askCoachToLightenToday('${issue.area.replace(/'/g, "\\'")}', ${score})"
                            class="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-extrabold text-[11px] cursor-pointer">
                            Ask Coach to Adapt Today
                        </button>
                        <button type="button" onclick="document.getElementById('home-injury-checkin-banner').classList.add('hidden')"
                            class="px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-[11px] font-bold cursor-pointer">
                            Dismiss
                        </button>
                    </div>
                </div>`;
        }
    }
    return { resolved: false, score };
}
window.rateActiveIssue = rateActiveIssue;

async function deleteActiveIssue(issueId) {
    const mem = getNormalizedCoachMemory(userProfileData);
    const next = mem.activeIssues.filter(i => i.id !== issueId);
    if (next.length === mem.activeIssues.length) return;
    mem.activeIssues = next;
    await persistCoachMemory(mem);
}
window.deleteActiveIssue = deleteActiveIssue;

function askCoachToLightenToday(area, score) {
    const banner = document.getElementById('home-injury-checkin-banner');
    if (banner) banner.classList.add('hidden');
    if (typeof switchTab === 'function') switchTab('coach');
    switchCoachSubTab('ask');
    const input = document.getElementById('ask-coach-input');
    if (input) {
        input.value = `My ${area} is feeling ${score}/5 today. Should I adjust or lighten today's planned workout?`;
        input.focus();
    }
}
window.askCoachToLightenToday = askCoachToLightenToday;

// =========================================================================
// PROACTIVE 3-5 DAY HOME CHECK-IN BANNER (RESPECTS 1-BANNER LAUNCH BUDGET)
// =========================================================================
function findDueCheckInIssue(profile) {
    const mem = getNormalizedCoachMemory(profile);
    if (!mem.activeIssues.length) return null;
    const todayStr = getCoachTodayYMD();

    for (const issue of mem.activeIssues) {
        const thresholdDays = issue.recoveryRating <= 3 ? 3 : 5;
        const elapsed = daysBetweenYMD(issue.lastCheckedIn || issue.firstLogged, todayStr);
        if (elapsed >= thresholdDays) return issue;
    }
    return null;
}
window.findDueCheckInIssue = findDueCheckInIssue;

function renderHomeInjuryCheckInBanner(profile) {
    const banner = document.getElementById('home-injury-checkin-banner');
    if (!banner) return false;

    // 1-Banner Launch Budget: Race Day Live Checklist takes priority #1
    const raceDayEl = document.getElementById('race-day-live-checklist-container');
    if (raceDayEl && !raceDayEl.classList.contains('hidden')) {
        banner.classList.add('hidden');
        return false;
    }

    const dueIssue = findDueCheckInIssue(profile);
    if (!dueIssue) {
        banner.classList.add('hidden');
        return false;
    }

    const safeArea = dueIssue.area.replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const lastMeta = RECOVERY_SCALE_META[dueIssue.recoveryRating] || RECOVERY_SCALE_META[3];

    banner.innerHTML = `
        <div class="flex flex-col gap-2.5 w-full">
            <div class="flex items-start justify-between gap-2">
                <div class="text-xs text-slate-200 leading-snug">
                    <span class="inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-wider text-amber-400 mr-1.5">
                        <i class="fa-solid fa-stethoscope"></i> Coach Check-In
                    </span>
                    How's your <strong class="text-white">${safeArea}</strong> feeling? <span class="text-slate-400">(Last: ${dueIssue.recoveryRating}/5 • ${lastMeta.short})</span>
                </div>
                <button type="button" onclick="document.getElementById('home-injury-checkin-banner').classList.add('hidden')"
                    class="text-slate-500 hover:text-white text-xs cursor-pointer shrink-0 p-0.5" title="Ask later">
                    <i class="fa-solid fa-xmark"></i>
                </button>
            </div>
            <div class="grid grid-cols-5 gap-1.5">
                ${[1, 2, 3, 4, 5].map(n => {
                    const m = RECOVERY_SCALE_META[n];
                    return `
                        <button type="button" data-checkin-score="${n}" onclick="rateActiveIssue('${dueIssue.id}', ${n}, { fromHomeBanner: true })"
                            class="py-2 px-1 rounded-xl border border-slate-700/80 bg-slate-950/90 hover:border-indigo-400 text-center transition-all cursor-pointer active:scale-95">
                            <span class="block text-xs font-black ${m.idle}">${n}${n === 5 ? ' ✓' : ''}</span>
                            <span class="block text-[9px] text-slate-400 truncate">${m.short}</span>
                        </button>`;
                }).join('')}
            </div>
        </div>
    `;
    banner.classList.remove('hidden');

    // Enforce 1-Banner Launch Budget: hide lower-priority banners (Race Week Entry / Weight / Mindset) while Check-In is visible
    const rwEntryBanner = document.getElementById('race-week-entry-banner');
    if (rwEntryBanner) {
        rwEntryBanner.classList.add('hidden');
        rwEntryBanner.classList.remove('flex', 'block');
    }
    const weightBanner = document.getElementById('home-weight-reminder-banner');
    if (weightBanner) {
        weightBanner.classList.add('hidden');
        weightBanner.classList.remove('flex', 'block');
    }
    const motivEl = document.getElementById('motivation-block-container');
    if (motivEl) motivEl.style.display = 'none';
    return true;
}
window.renderHomeInjuryCheckInBanner = renderHomeInjuryCheckInBanner;

// =========================================================================
// LAZY MONTHLY ROLLUP (TIER 2 MONTHLY LEDGER)
// =========================================================================
function computePendingMonthlyRollup(profile, historyWorkouts = []) {
    const mem = getNormalizedCoachMemory(profile);
    const now = typeof getAppNow === 'function' ? getAppNow() : new Date();
    const prevMonthDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const prevMonthKey = `${prevMonthDate.getFullYear()}-${String(prevMonthDate.getMonth() + 1).padStart(2, '0')}`;

    if (mem.lastMonthlyRollupMonth === prevMonthKey) return null;
    if (mem.monthlySummaries.some(m => m.month === prevMonthKey)) return null;

    const monthWorkouts = (Array.isArray(historyWorkouts) ? historyWorkouts : []).filter(w =>
        w && w.completed && w.dateExecuted && String(w.dateExecuted).startsWith(prevMonthKey) && w.type !== 'rest'
    );
    if (monthWorkouts.length < 2) return null;

    let totalMiles = 0;
    let totalMins = 0;
    const highlights = [];
    monthWorkouts.forEach(w => {
        const dist = parseFloat(w.actualLoggedDistance || w.targetDistance || 0);
        if (!isNaN(dist) && dist > 0) totalMiles += dist;
        const dur = parseFloat(w.actualLoggedDuration || w.targetDuration || 0);
        if (!isNaN(dur) && dur > 0) totalMins += dur;
        if (w.type === 'race' || w.isRaceDay) {
            highlights.push(`Race: ${w.workoutTitle} (${w.actualLoggedPace || ''}/mi)`);
        } else if (w.userWorkoutNotes) {
            highlights.push(`${w.workoutTitle}: "${String(w.userWorkoutNotes).slice(0, 70)}"`);
        }
    });

    const estPace = profile?.currentEstimated5k ? ` · Est ${profile.currentEstimated5k}/mi` : '';
    const milesBit = totalMiles > 0 ? ` · ${totalMiles.toFixed(1)} mi` : '';
    const hrsBit = totalMins > 0 ? ` · ${(totalMins / 60).toFixed(1)} hrs` : '';
    const stats = `${monthWorkouts.length} workouts${milesBit}${hrsBit}${estPace}`;

    return {
        month: prevMonthKey,
        stats,
        highlights: highlights.slice(0, 10)
    };
}
window.computePendingMonthlyRollup = computePendingMonthlyRollup;

async function persistMonthlySummaryIfReturned(newMonthlySummary) {
    if (!newMonthlySummary || !newMonthlySummary.month) return null;
    const mem = getNormalizedCoachMemory(userProfileData);
    if (!mem.monthlySummaries.some(m => m.month === newMonthlySummary.month)) {
        mem.monthlySummaries.push({
            month: String(newMonthlySummary.month).slice(0, 7),
            stats: String(newMonthlySummary.stats || '').slice(0, 140),
            summary: String(newMonthlySummary.summary || '').slice(0, 160)
        });
        mem.monthlySummaries.sort((a, b) => a.month.localeCompare(b.month));
    }
    mem.lastMonthlyRollupMonth = String(newMonthlySummary.month).slice(0, 7);
    return await persistCoachMemory(mem, { syncBodyHistoryToChronic: false });
}
window.persistMonthlySummaryIfReturned = persistMonthlySummaryIfReturned;

// =========================================================================
// COACH TAB: SUB-TABS, ASK COACH & 1-TAP ACTION PILLS
// =========================================================================
function switchCoachSubTab(subTab) {
    activeCoachSubTab = subTab === 'notebook' ? 'notebook' : 'ask';
    const askBtn = document.getElementById('coach-subtab-ask');
    const nbBtn = document.getElementById('coach-subtab-notebook');
    const askPane = document.getElementById('coach-pane-ask');
    const nbPane = document.getElementById('coach-pane-notebook');

    if (activeCoachSubTab === 'notebook') {
        if (nbBtn) nbBtn.className = 'flex-1 py-2.5 px-3 rounded-xl text-xs font-black bg-indigo-600 text-white transition-all cursor-pointer';
        if (askBtn) askBtn.className = 'flex-1 py-2.5 px-3 rounded-xl text-xs font-extrabold text-slate-400 hover:text-white transition-all cursor-pointer';
        if (nbPane) nbPane.classList.remove('hidden');
        if (askPane) askPane.classList.add('hidden');
        renderCoachNotebook(userProfileData);
    } else {
        if (askBtn) askBtn.className = 'flex-1 py-2.5 px-3 rounded-xl text-xs font-black bg-indigo-600 text-white transition-all cursor-pointer';
        if (nbBtn) nbBtn.className = 'flex-1 py-2.5 px-3 rounded-xl text-xs font-extrabold text-slate-400 hover:text-white transition-all cursor-pointer';
        if (askPane) askPane.classList.remove('hidden');
        if (nbPane) nbPane.classList.add('hidden');
    }
}
window.switchCoachSubTab = switchCoachSubTab;

function setAskCoachPrompt(text) {
    const input = document.getElementById('ask-coach-input');
    if (input) {
        input.value = text;
        input.focus();
    }
}
window.setAskCoachPrompt = setAskCoachPrompt;

async function submitAskCoachQuestion() {
    const input = document.getElementById('ask-coach-input');
    const question = (input?.value || '').trim();
    if (!question) {
        alert('Type a quick question or pick a starter chip above.');
        return;
    }

    const submitBtn = document.getElementById('btn-ask-coach-submit');
    const resultCard = document.getElementById('ask-coach-response-card');
    const loadingEl = document.getElementById('ask-coach-loading');
    const answerWrap = document.getElementById('ask-coach-answer-wrap');

    const origBtnHtml = submitBtn ? submitBtn.innerHTML : '';
    if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.innerHTML = `<i class="fa-solid fa-circle-notch animate-spin"></i> Thinking...`;
    }
    if (resultCard) resultCard.classList.remove('hidden');
    if (loadingEl) loadingEl.classList.remove('hidden');
    if (answerWrap) answerWrap.classList.add('hidden');

    try {
        let profilePayload = userProfileData || {};
        let recentHistory = [];
        let trainingMetrics = null;
        if (typeof buildEliteCoachPayload === 'function' && db && userId) {
            const elite = await buildEliteCoachPayload(db.collection('users').doc(userId), activePhaseWorkouts || [], userProfileData || {});
            if (elite?.cleanProfile) profilePayload = elite.cleanProfile;
            if (Array.isArray(elite?.cleanHistory)) recentHistory = elite.cleanHistory;
            if (elite?.trainingMetrics) trainingMetrics = elite.trainingMetrics;
        }
        profilePayload.coachMemory = buildCoachMemoryPayloadForAI(userProfileData);

        const pendingRollup = computePendingMonthlyRollup(userProfileData, typeof cachedHistoryWorkouts !== 'undefined' ? cachedHistoryWorkouts : recentHistory);
        const askFn = firebase.functions().httpsCallable('askCoach', { timeout: 60000 });
        const resp = await askFn({
            profile: profilePayload,
            question,
            activeWorkouts: (activePhaseWorkouts || []).map(w => ({
                id: w.id,
                sequenceOrder: w.sequenceOrder,
                workoutTitle: w.workoutTitle,
                type: w.type,
                targetDuration: w.targetDuration || null,
                targetDistance: w.targetDistance || null,
                targetRPE: w.targetRPE || 2,
                completed: Boolean(w.completed)
            })),
            recentHistory,
            trainingMetrics,
            pendingMonthlyRollup: pendingRollup
        });

        const data = resp?.data || { answer: "Coach couldn't build a response right now." };
        pendingCoachResponseState = data;

        if (data.newMonthlySummary) {
            await persistMonthlySummaryIfReturned(data.newMonthlySummary);
        }

        renderAskCoachResponse(data);
    } catch (err) {
        console.error('askCoach failed:', err);
        renderAskCoachResponse({
            answer: `Coach couldn't be reached right now (${err.message || 'network error'}). Try again in a moment.`
        });
    } finally {
        if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.innerHTML = origBtnHtml;
        }
    }
}
window.submitAskCoachQuestion = submitAskCoachQuestion;

function renderAskCoachResponse(data) {
    const loadingEl = document.getElementById('ask-coach-loading');
    const answerWrap = document.getElementById('ask-coach-answer-wrap');
    const answerText = document.getElementById('ask-coach-answer-text');
    const actionsRow = document.getElementById('ask-coach-action-pills');

    if (loadingEl) loadingEl.classList.add('hidden');
    if (answerWrap) answerWrap.classList.remove('hidden');
    if (answerText) answerText.innerText = data?.answer || '';

    if (!actionsRow) return;
    const pills = [];

    if (data?.suggestedPlanPatch && data.suggestedPlanPatch.action) {
        const sum = (data.suggestedPlanPatch.summary || 'Apply Coach plan adjustment').replace(/</g, '&lt;');
        pills.push(`
            <div id="coach-patch-pill-wrap" class="p-3 rounded-xl bg-indigo-950/50 border border-indigo-500/35 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div class="text-xs text-indigo-100"><strong class="text-indigo-300">Flow Adjustment:</strong> ${sum}</div>
                <button type="button" id="btn-apply-coach-patch" onclick="applyCoachPlanPatch()"
                    class="shrink-0 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-black text-[11px] cursor-pointer transition-all">
                    <i class="fa-solid fa-check mr-1"></i> Apply Plan Patch
                </button>
            </div>`);
    }

    if (data?.suggestedIssueTrack && data.suggestedIssueTrack.area) {
        const iss = data.suggestedIssueTrack;
        const safeArea = iss.area.replace(/</g, '&lt;');
        pills.push(`
            <button type="button" id="btn-accept-issue-track" onclick="acceptSuggestedIssueTrack()"
                class="w-full sm:w-auto px-3.5 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-200 font-extrabold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition-all">
                <i class="fa-solid fa-bandage text-amber-400"></i> + Track "${safeArea}" (${iss.recoveryRating || 3}/5) in My Notebook
            </button>`);
    }

    if (data?.suggestedMemoryUpdate && data.suggestedMemoryUpdate.field && data.suggestedMemoryUpdate.value) {
        const mu = data.suggestedMemoryUpdate;
        const safeReason = (mu.reason || mu.value).replace(/</g, '&lt;');
        pills.push(`
            <button type="button" id="btn-accept-memory-update" onclick="acceptSuggestedMemoryUpdate()"
                class="w-full sm:w-auto px-3.5 py-2 rounded-xl bg-teal-500/15 hover:bg-teal-500/25 border border-teal-500/40 text-teal-200 font-extrabold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition-all">
                <i class="fa-solid fa-book-bookmark text-teal-400"></i> + Save Note to My Notebook (${safeReason.slice(0, 48)})
            </button>`);
    }

    actionsRow.innerHTML = pills.join('');
    actionsRow.classList.toggle('hidden', pills.length === 0);
}

async function acceptSuggestedIssueTrack() {
    const iss = pendingCoachResponseState?.suggestedIssueTrack;
    if (!iss || !iss.area) return;
    const saved = await upsertActiveIssue(iss);
    if (saved) {
        const btn = document.getElementById('btn-accept-issue-track');
        if (btn) {
            btn.disabled = true;
            btn.className = 'w-full sm:w-auto px-3.5 py-2 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 font-extrabold text-xs flex items-center justify-center gap-1.5';
            btn.innerHTML = `<i class="fa-solid fa-check"></i> Tracked "${iss.area.replace(/</g, '&lt;')}" in My Notebook`;
        }
    }
}
window.acceptSuggestedIssueTrack = acceptSuggestedIssueTrack;

async function acceptSuggestedMemoryUpdate() {
    const mu = pendingCoachResponseState?.suggestedMemoryUpdate;
    if (!mu || !mu.field || !mu.value) return;
    const mem = getNormalizedCoachMemory(userProfileData);
    if (mu.field === 'recentFocus') {
        mem.recentFocus = String(mu.value).trim().slice(0, 240);
    } else if (['bodyHistory', 'fuelAndRecovery', 'trainingIdentity', 'gearAndEnvironment'].includes(mu.field)) {
        mem.durableProfile[mu.field] = String(mu.value).trim().slice(0, 220);
    }
    await persistCoachMemory(mem);
    const btn = document.getElementById('btn-accept-memory-update');
    if (btn) {
        btn.disabled = true;
        btn.className = 'w-full sm:w-auto px-3.5 py-2 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 font-extrabold text-xs flex items-center justify-center gap-1.5';
        btn.innerHTML = `<i class="fa-solid fa-check"></i> Saved to My Notebook`;
    }
}
window.acceptSuggestedMemoryUpdate = acceptSuggestedMemoryUpdate;

async function applyCoachPlanPatch() {
    const patch = pendingCoachResponseState?.suggestedPlanPatch;
    if (!patch || !patch.action || !db || !userId) return;

    const btn = document.getElementById('btn-apply-coach-patch');
    if (btn) { btn.disabled = true; btn.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> Applying...`; }

    try {
        if (patch.action === 'convert_today_recovery') {
            if (typeof convertTodayToRecovery === 'function') {
                await convertTodayToRecovery();
            }
        } else if (patch.action === 'modify_today' && patch.replacementWorkout) {
            const target = (activePhaseWorkouts || []).find(w => !w.completed && w.id === patch.targetWorkoutId)
                || (activePhaseWorkouts || []).find(w => !w.completed);
            if (target) {
                const rep = patch.replacementWorkout;
                const fallbackDur = Number(userProfileData?.desiredWorkoutLength) || Number(target.targetDuration) || 45;
                const resolvedDur = Number(rep.targetDuration) > 0 ? Math.round(Number(rep.targetDuration)) : fallbackDur;
                const resolvedIsCircuit = Boolean(rep.isCircuit || (typeof rep.circuitRounds === 'number' && rep.circuitRounds > 1));
                const resolvedRounds = resolvedIsCircuit ? Math.max(2, Number(rep.circuitRounds) || 3) : 0;
                const updated = {
                    ...target,
                    workoutTitle: rep.workoutTitle || target.workoutTitle,
                    type: rep.type || target.type,
                    workoutCategory: rep.workoutCategory || target.workoutCategory || 'cross_training',
                    isCircuit: resolvedIsCircuit,
                    circuitRounds: resolvedRounds,
                    isSpeedWorkout: Boolean(rep.isSpeedWorkout),
                    isBenchmark: Boolean(rep.isBenchmark),
                    intervalRepCount: rep.intervalRepCount !== undefined ? rep.intervalRepCount : null,
                    intervalType: rep.intervalType !== undefined ? rep.intervalType : null,
                    intervalWorkValue: rep.intervalWorkValue !== undefined ? rep.intervalWorkValue : null,
                    intervalWorkUnit: rep.intervalWorkUnit !== undefined ? rep.intervalWorkUnit : null,
                    intervalRestSeconds: rep.intervalRestSeconds !== undefined ? rep.intervalRestSeconds : null,
                    intervalTargetPace: rep.intervalTargetPace !== undefined ? rep.intervalTargetPace : null,
                    targetDistance: rep.targetDistance !== undefined ? rep.targetDistance : null,
                    targetDuration: resolvedDur,
                    targetRPE: rep.targetRPE || 2,
                    targetPaceZone: rep.targetPaceZone !== undefined ? rep.targetPaceZone : null,
                    distanceDuration: rep.distanceDuration || (rep.targetDistance ? `${rep.targetDistance} mi` : `${resolvedDur} mins`),
                    targetInstructions: rep.targetInstructions || target.targetInstructions,
                    jitPreparationTip: rep.jitPreparationTip || target.jitPreparationTip || '',
                    strengthGuideReference: rep.strengthGuideReference !== undefined ? rep.strengthGuideReference : null,
                    activities: Array.isArray(rep.activities) ? rep.activities : []
                };
                if (typeof clearCockpitProgress === 'function') {
                    clearCockpitProgress(target.id);
                }
                Object.assign(target, updated);
                await db.collection('users').doc(userId).collection('active_phase').doc(target.id).set(updated);
            }
        } else if (patch.action === 'swap_days' && patch.targetWorkoutId && patch.swapTargetDay) {
            const src = (activePhaseWorkouts || []).find(w => !w.completed && w.id === patch.targetWorkoutId);
            const destSeq = Number(patch.swapTargetDay);
            if (src && destSeq && destSeq !== Number(src.sequenceOrder)) {
                const srcSeq = Number(src.sequenceOrder);
                const destGroup = activePhaseWorkouts.filter(w => !w.completed && Number(w.sequenceOrder) === destSeq);
                if (destGroup.length > 0) {
                    const batch = db.batch();
                    const phaseRef = db.collection('users').doc(userId).collection('active_phase');
                    const srcGroup = activePhaseWorkouts.filter(w => !w.completed && Number(w.sequenceOrder) === srcSeq);
                    srcGroup.forEach(w => { w.sequenceOrder = destSeq; batch.update(phaseRef.doc(w.id), { sequenceOrder: destSeq }); });
                    destGroup.forEach(w => { w.sequenceOrder = srcSeq; batch.update(phaseRef.doc(w.id), { sequenceOrder: srcSeq }); });
                    await batch.commit();
                    activePhaseWorkouts.sort((a, b) => (Number(a.sequenceOrder) || 1) - (Number(b.sequenceOrder) || 1));
                }
            }
        }

        if (typeof renderNextActivityCard === 'function') renderNextActivityCard();
        if (typeof buildActivePhaseHTML === 'function') buildActivePhaseHTML();

        if (btn) {
            btn.className = 'shrink-0 px-3.5 py-2 rounded-xl bg-emerald-600/20 border border-emerald-500/40 text-emerald-300 font-black text-[11px]';
            btn.innerHTML = `<i class="fa-solid fa-check mr-1"></i> Applied to Flow ✓`;
        }
    } catch (err) {
        console.error('applyCoachPlanPatch error:', err);
        alert('Could not apply plan adjustment: ' + (err.message || 'Unknown error'));
        if (btn) { btn.disabled = false; btn.innerHTML = `<i class="fa-solid fa-check mr-1"></i> Apply Plan Patch`; }
    }
}
window.applyCoachPlanPatch = applyCoachPlanPatch;

// =========================================================================
// OPTION B TOAST CONFIRMATION PILL (AI SWAP / MODIFY)
// =========================================================================
function showSwapIssueTrackSuggestion(suggestedIssue) {
    if (!suggestedIssue || !suggestedIssue.area) return;
    pendingToastIssueSuggestion = suggestedIssue;
    const toast = document.getElementById('coach-issue-suggestion-toast');
    const textEl = document.getElementById('coach-issue-toast-text');
    if (!toast || !textEl) return;

    textEl.innerText = `Track "${suggestedIssue.area}" (${suggestedIssue.recoveryRating || 3}/5) in My Notebook so Coach checks in?`;
    toast.classList.remove('hidden');
}
window.showSwapIssueTrackSuggestion = showSwapIssueTrackSuggestion;

async function acceptToastIssueTrack() {
    if (!pendingToastIssueSuggestion) return;
    await upsertActiveIssue(pendingToastIssueSuggestion);
    pendingToastIssueSuggestion = null;
    const toast = document.getElementById('coach-issue-suggestion-toast');
    if (toast) toast.classList.add('hidden');
}
window.acceptToastIssueTrack = acceptToastIssueTrack;

function dismissToastIssueTrack() {
    pendingToastIssueSuggestion = null;
    const toast = document.getElementById('coach-issue-suggestion-toast');
    if (toast) toast.classList.add('hidden');
}
window.dismissToastIssueTrack = dismissToastIssueTrack;

// =========================================================================
// MY NOTEBOOK RENDERING, INLINE EDITORS & EXPLICIT LOG MODAL
// =========================================================================
function renderCoachNotebook(profile) {
    const mem = getNormalizedCoachMemory(profile);

    // 1. Active Tweaks & Injuries (1-5 Recovery Scale)
    const issuesContainer = document.getElementById('notebook-active-issues-list');
    const addIssueBtn = document.getElementById('btn-notebook-add-issue');
    if (addIssueBtn) {
        const atLimit = mem.activeIssues.length >= 3;
        addIssueBtn.disabled = atLimit;
        addIssueBtn.classList.toggle('opacity-40', atLimit);
        addIssueBtn.classList.toggle('cursor-not-allowed', atLimit);
    }

    if (issuesContainer) {
        if (mem.activeIssues.length === 0) {
            issuesContainer.innerHTML = `<p class="text-xs text-slate-500 italic">No active tweaks or injuries tracked. Tap "+ Log Soreness / Tweak" anytime something flares up.</p>`;
        } else {
            issuesContainer.innerHTML = mem.activeIssues.map(iss => {
                const safeArea = iss.area.replace(/</g, '&lt;').replace(/>/g, '&gt;');
                const safeNotes = (iss.notes || '').replace(/</g, '&lt;').replace(/>/g, '&gt;');
                const meta = RECOVERY_SCALE_META[iss.recoveryRating] || RECOVERY_SCALE_META[3];
                const trendStr = iss.ratingHistory && iss.ratingHistory.length > 1
                    ? `<span class="text-[10px] font-mono text-slate-400">Trend: ${iss.ratingHistory.map(h => h.score).join('➔')}</span>`
                    : '';
                return `
                    <div class="p-3.5 rounded-xl bg-slate-900/90 border border-slate-800 space-y-2.5">
                        <div class="flex items-start justify-between gap-2">
                            <div class="min-w-0">
                                <div class="flex items-center gap-2 flex-wrap">
                                    <span class="text-xs font-black text-white">${safeArea}</span>
                                    <span class="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full border ${meta.pill}">${iss.recoveryRating}/5 • ${meta.short}</span>
                                    ${trendStr}
                                </div>
                                ${safeNotes ? `<p class="text-[11px] text-slate-400 mt-1">${safeNotes}</p>` : ''}
                            </div>
                            <button type="button" onclick="deleteActiveIssue('${iss.id}')" class="text-slate-500 hover:text-rose-400 text-xs cursor-pointer p-1 shrink-0" title="Remove accidental entry">
                                <i class="fa-solid fa-xmark"></i>
                            </button>
                        </div>
                        <div>
                            <span class="block text-[9px] font-bold uppercase tracking-wider text-slate-500 mb-1">Update How It Feels (5 = Feels 100%, Clears Automatically)</span>
                            <div class="grid grid-cols-5 gap-1.5">
                                ${[1, 2, 3, 4, 5].map(n => {
                                    const m = RECOVERY_SCALE_META[n];
                                    const isActive = iss.recoveryRating === n;
                                    return `
                                        <button type="button" onclick="rateActiveIssue('${iss.id}', ${n})"
                                            class="py-1.5 px-1 rounded-lg border text-center transition-all cursor-pointer ${isActive ? m.pill + ' ring-1 ring-white/20' : 'border-slate-800 bg-slate-950 hover:border-slate-600'}">
                                            <span class="block text-[11px] font-black ${isActive ? '' : m.idle}">${n}${n === 5 ? ' ✓' : ''}</span>
                                            <span class="block text-[8px] text-slate-400 truncate">${m.short}</span>
                                        </button>`;
                                }).join('')}
                            </div>
                        </div>
                    </div>`;
            }).join('');
        }
    }

    // 2. Durable Profile Fields & Recent Focus
    const fieldMap = [
        ['nb-recent-focus', mem.recentFocus, 240],
        ['nb-body-history', mem.durableProfile.bodyHistory, 220],
        ['nb-fuel-recovery', mem.durableProfile.fuelAndRecovery, 220],
        ['nb-training-identity', mem.durableProfile.trainingIdentity, 220],
        ['nb-gear-env', mem.durableProfile.gearAndEnvironment, 220]
    ];
    fieldMap.forEach(([id, val, max]) => {
        const el = document.getElementById(id);
        if (el && document.activeElement !== el) el.value = val || '';
        updateNotebookCharCounter(id, max);
    });

    // 3. Monthly Ledger
    const monthlyEl = document.getElementById('notebook-monthly-ledger');
    if (monthlyEl) {
        if (mem.monthlySummaries.length === 0) {
            monthlyEl.innerHTML = `<p class="text-xs text-slate-500 italic">Monthly digests appear automatically at the turn of each new month (rolling last 12 months guide Coach).</p>`;
        } else {
            monthlyEl.innerHTML = [...mem.monthlySummaries].reverse().map(m => {
                const safeStats = (m.stats || '').replace(/</g, '&lt;');
                const safeSum = (m.summary || '').replace(/</g, '&lt;');
                return `
                    <div class="p-3 rounded-xl bg-slate-950/80 border border-slate-800 flex items-start justify-between gap-2">
                        <div class="min-w-0">
                            <div class="flex items-center gap-2 flex-wrap">
                                <span class="text-[10px] font-mono font-black text-indigo-300 bg-indigo-500/15 border border-indigo-500/30 px-2 py-0.5 rounded">${m.month}</span>
                                <span class="text-[11px] font-bold text-slate-300">${safeStats}</span>
                            </div>
                            ${safeSum ? `<p class="text-[11px] text-slate-400 mt-1">${safeSum}</p>` : ''}
                        </div>
                        <button type="button" onclick="deleteMonthlySummary('${m.month}')" class="text-slate-600 hover:text-rose-400 text-xs cursor-pointer p-1 shrink-0" title="Remove month">
                            <i class="fa-solid fa-trash-can"></i>
                        </button>
                    </div>`;
            }).join('');
        }
    }
}
window.renderCoachNotebook = renderCoachNotebook;

function updateNotebookCharCounter(inputId, max) {
    const el = document.getElementById(inputId);
    const counter = document.getElementById(`${inputId}-count`);
    if (el && counter) {
        counter.innerText = `${(el.value || '').length}/${max}`;
    }
}
window.updateNotebookCharCounter = updateNotebookCharCounter;

async function saveDurableProfileFromNotebook() {
    const mem = getNormalizedCoachMemory(userProfileData);
    const readCap = (id, max) => (document.getElementById(id)?.value || '').trim().slice(0, max);

    mem.recentFocus = readCap('nb-recent-focus', 240);
    mem.durableProfile.bodyHistory = readCap('nb-body-history', 220);
    mem.durableProfile.fuelAndRecovery = readCap('nb-fuel-recovery', 220);
    mem.durableProfile.trainingIdentity = readCap('nb-training-identity', 220);
    mem.durableProfile.gearAndEnvironment = readCap('nb-gear-env', 220);

    await persistCoachMemory(mem);
    const status = document.getElementById('notebook-save-status');
    if (status) {
        status.classList.remove('hidden');
        setTimeout(() => status.classList.add('hidden'), 1800);
    }
}
window.saveDurableProfileFromNotebook = saveDurableProfileFromNotebook;

async function deleteMonthlySummary(monthKey) {
    if (!confirm(`Remove the ${monthKey} monthly summary from Coach Memory?`)) return;
    const mem = getNormalizedCoachMemory(userProfileData);
    mem.monthlySummaries = mem.monthlySummaries.filter(m => m.month !== monthKey);
    await persistCoachMemory(mem, { syncBodyHistoryToChronic: false });
}
window.deleteMonthlySummary = deleteMonthlySummary;

// Explicit "+ Log Soreness / Tweak" Modal
function openLogIssueModal() {
    const areaInput = document.getElementById('log-issue-area');
    const notesInput = document.getElementById('log-issue-notes');
    if (areaInput) areaInput.value = '';
    if (notesInput) notesInput.value = '';
    selectLogIssueRating(3);
    const modal = document.getElementById('log-issue-modal');
    if (modal) modal.classList.remove('hidden');
}
window.openLogIssueModal = openLogIssueModal;

function closeLogIssueModal() {
    const modal = document.getElementById('log-issue-modal');
    if (modal) modal.classList.add('hidden');
}
window.closeLogIssueModal = closeLogIssueModal;

function selectLogIssueAreaChip(label) {
    const areaInput = document.getElementById('log-issue-area');
    if (areaInput) areaInput.value = label;
}
window.selectLogIssueAreaChip = selectLogIssueAreaChip;

function selectLogIssueRating(score) {
    const s = Math.min(4, Math.max(1, Number(score) || 3));
    const hidden = document.getElementById('log-issue-rating');
    if (hidden) hidden.value = String(s);

    document.querySelectorAll('.log-issue-rating-pill').forEach(btn => {
        const bn = Number(btn.getAttribute('data-score'));
        const meta = RECOVERY_SCALE_META[bn];
        btn.className = `log-issue-rating-pill py-2 px-1 rounded-xl border text-center transition-all cursor-pointer ${
            bn === s ? (meta.pill + ' ring-1 ring-white/25') : 'border-slate-800 bg-slate-950 hover:border-slate-600'
        }`;
    });
}
window.selectLogIssueRating = selectLogIssueRating;

async function submitLogIssueModal() {
    const area = (document.getElementById('log-issue-area')?.value || '').trim();
    const rating = parseInt(document.getElementById('log-issue-rating')?.value, 10) || 3;
    const notes = (document.getElementById('log-issue-notes')?.value || '').trim();

    if (!area) {
        alert('Please choose or type a body area (e.g., Left Hamstring, Right Knee).');
        return;
    }
    const saved = await upsertActiveIssue({ area, recoveryRating: rating, notes });
    if (saved) closeLogIssueModal();
}
window.submitLogIssueModal = submitLogIssueModal;

// =========================================================================
// GEMINI CONTEXT BRIDGE: IMPORT NOTES & COPY ATHLETE BRIEF
// =========================================================================
function openImportNotebookModal() {
    pendingNotebookImportProposal = null;
    const rawEl = document.getElementById('import-notebook-raw-text');
    const previewWrap = document.getElementById('import-notebook-preview-wrap');
    const previewList = document.getElementById('import-notebook-preview-list');
    const applyBtn = document.getElementById('btn-apply-notebook-import');
    if (rawEl) rawEl.value = '';
    if (previewWrap) previewWrap.classList.add('hidden');
    if (previewList) previewList.innerHTML = '';
    if (applyBtn) applyBtn.classList.add('hidden');
    const modal = document.getElementById('import-notebook-modal');
    if (modal) modal.classList.remove('hidden');
}
window.openImportNotebookModal = openImportNotebookModal;

function closeImportNotebookModal() {
    pendingNotebookImportProposal = null;
    const modal = document.getElementById('import-notebook-modal');
    if (modal) modal.classList.add('hidden');
}
window.closeImportNotebookModal = closeImportNotebookModal;

async function runDistillNotebookImport() {
    const rawNotes = (document.getElementById('import-notebook-raw-text')?.value || '').trim();
    if (!rawNotes) {
        alert('Paste your notes or external Gemini chat excerpt first.');
        return;
    }

    const btn = document.getElementById('btn-distill-notebook-import');
    const origHtml = btn ? btn.innerHTML : '';
    if (btn) {
        btn.disabled = true;
        btn.innerHTML = `<i class="fa-solid fa-circle-notch animate-spin"></i> Distilling...`;
    }

    try {
        const distillFn = firebase.functions().httpsCallable('distillCoachNotebookImport', { timeout: 60000 });
        const resp = await distillFn({
            rawNotes,
            existingMemory: getNormalizedCoachMemory(userProfileData),
            profile: {
                fitnessLevel: userProfileData?.fitnessLevel,
                primaryGoal: userProfileData?.primaryGoal,
                journeyTitle: userProfileData?.journeyTitle
            }
        });
        const prop = resp?.data;
        if (!prop) throw new Error('Empty response from Coach.');
        pendingNotebookImportProposal = prop;
        renderImportNotebookPreview(prop);
    } catch (err) {
        console.error('distillCoachNotebookImport error:', err);
        alert('Could not distill notes right now: ' + (err.message || 'Unknown error'));
    } finally {
        if (btn) {
            btn.disabled = false;
            btn.innerHTML = origHtml;
        }
    }
}
window.runDistillNotebookImport = runDistillNotebookImport;

function renderImportNotebookPreview(prop) {
    const wrap = document.getElementById('import-notebook-preview-wrap');
    const summaryEl = document.getElementById('import-notebook-summary');
    const listEl = document.getElementById('import-notebook-preview-list');
    const applyBtn = document.getElementById('btn-apply-notebook-import');
    if (!wrap || !listEl) return;

    if (summaryEl) summaryEl.innerText = prop.summary || 'Review proposed Notebook updates below:';
    const items = [];
    const labels = {
        bodyHistory: 'Body & Injury History',
        fuelAndRecovery: 'Fuel & Recovery',
        trainingIdentity: 'Training Identity',
        gearAndEnvironment: 'Gear & Environment'
    };

    const pdp = prop.proposedDurableProfile || {};
    Object.keys(labels).forEach(k => {
        if (pdp[k]) {
            const safeVal = pdp[k].replace(/</g, '&lt;');
            items.push(`
                <label class="flex items-start gap-2.5 p-2.5 rounded-xl bg-slate-950 border border-slate-800 cursor-pointer">
                    <input type="checkbox" checked data-import-kind="durable" data-import-key="${k}" class="import-preview-cb mt-0.5 rounded bg-slate-900 border-indigo-500 text-indigo-500 cursor-pointer">
                    <div class="text-xs min-w-0">
                        <span class="font-bold text-indigo-300 block">${labels[k]}</span>
                        <span class="text-slate-300">${safeVal}</span>
                    </div>
                </label>`);
        }
    });

    if (prop.proposedRecentFocus) {
        const safeFocus = prop.proposedRecentFocus.replace(/</g, '&lt;');
        items.push(`
            <label class="flex items-start gap-2.5 p-2.5 rounded-xl bg-slate-950 border border-slate-800 cursor-pointer">
                <input type="checkbox" checked data-import-kind="recentFocus" data-import-key="recentFocus" class="import-preview-cb mt-0.5 rounded bg-slate-900 border-indigo-500 text-indigo-500 cursor-pointer">
                <div class="text-xs min-w-0">
                    <span class="font-bold text-teal-300 block">Recent Coaching Focus</span>
                    <span class="text-slate-300">${safeFocus}</span>
                </div>
            </label>`);
    }

    (Array.isArray(prop.proposedIssues) ? prop.proposedIssues : []).forEach((iss, idx) => {
        const safeArea = (iss.area || '').replace(/</g, '&lt;');
        const safeNote = (iss.notes || '').replace(/</g, '&lt;');
        items.push(`
            <label class="flex items-start gap-2.5 p-2.5 rounded-xl bg-amber-950/25 border border-amber-500/30 cursor-pointer">
                <input type="checkbox" checked data-import-kind="issue" data-import-key="${idx}" class="import-preview-cb mt-0.5 rounded bg-slate-900 border-amber-500 text-amber-500 cursor-pointer">
                <div class="text-xs min-w-0">
                    <span class="font-bold text-amber-300 block">Active Tweak: ${safeArea} (${iss.recoveryRating || 3}/5)</span>
                    ${safeNote ? `<span class="text-slate-300">${safeNote}</span>` : ''}
                </div>
            </label>`);
    });

    if (items.length === 0) {
        listEl.innerHTML = `<p class="text-xs text-slate-400 italic">No durable updates or active tweaks found in those notes.</p>`;
        if (applyBtn) applyBtn.classList.add('hidden');
    } else {
        listEl.innerHTML = items.join('');
        if (applyBtn) applyBtn.classList.remove('hidden');
    }
    wrap.classList.remove('hidden');
}

async function applyImportedNotebookSelection() {
    if (!pendingNotebookImportProposal) return;
    const prop = pendingNotebookImportProposal;
    const mem = getNormalizedCoachMemory(userProfileData);
    const todayStr = getCoachTodayYMD();

    document.querySelectorAll('.import-preview-cb:checked').forEach(cb => {
        const kind = cb.getAttribute('data-import-kind');
        const key = cb.getAttribute('data-import-key');
        if (kind === 'durable' && prop.proposedDurableProfile?.[key]) {
            mem.durableProfile[key] = String(prop.proposedDurableProfile[key]).trim().slice(0, 220);
        } else if (kind === 'recentFocus' && prop.proposedRecentFocus) {
            mem.recentFocus = String(prop.proposedRecentFocus).trim().slice(0, 240);
        } else if (kind === 'issue') {
            const iss = prop.proposedIssues?.[Number(key)];
            if (iss && iss.area && mem.activeIssues.length < 3 && !mem.activeIssues.some(x => x.area.toLowerCase() === iss.area.toLowerCase())) {
                const sc = Math.min(4, Math.max(1, Math.round(Number(iss.recoveryRating) || 3)));
                mem.activeIssues.push({
                    id: 'iss_imp_' + Date.now().toString(36) + '_' + key,
                    area: String(iss.area).trim().slice(0, 60),
                    recoveryRating: sc,
                    lowestRating: sc,
                    notes: String(iss.notes || '').trim().slice(0, 140),
                    firstLogged: todayStr,
                    lastCheckedIn: todayStr,
                    occurrences: 1,
                    ratingHistory: [{ date: todayStr, score: sc }]
                });
            }
        }
    });

    await persistCoachMemory(mem);
    closeImportNotebookModal();
}
window.applyImportedNotebookSelection = applyImportedNotebookSelection;

function buildAthleteBriefMarkdown(profile, activeWorkouts = [], historyWorkouts = []) {
    const p = profile || userProfileData || {};
    const mem = getNormalizedCoachMemory(p);
    const todayStr = getCoachTodayYMD();

    const lines = [
        `# YourFlow Athlete Brief (${todayStr})`,
        '',
        '## Profile & Current Mode',
        `- **Mode / Goal**: ${p.journeyStatus === 'open_flow' || p.primaryGoal === 'open_flow' ? 'Open Flow (No Deadline)' : `${p.journeyTitle || 'Active Goal'} (${p.primaryGoal || 'health'})`}${p.targetDate ? ` | Target Date: ${p.targetDate}` : ''}`,
        `- **Fitness Level**: ${p.fitnessLevel || 'intermediate'} | **Est. 5K Pace**: ${p.currentEstimated5k || p.baseline5k || 'N/A'}/mi${p.activeAdjustedGoal && p.primaryGoal === 'race' ? ` | **Goal Pace**: ${p.activeAdjustedGoal}/mi` : ''}`,
        `- **Cadence**: ${p.daysAvailable || 4} days/wk · ${p.desiredWorkoutLength || 45} mins/day${p.weight ? ` | **Weight**: ${p.weight} lbs${p.targetWeight ? ` (Target: ${p.targetWeight} lbs)` : ''}` : ''}`,
        `- **Athlete Why**: ${p.whyMotivation || p.why || 'N/A'}`
    ];

    if (p.secondaryGoal && p.secondaryGoal.enabled && p.secondaryGoal.label) {
        lines.push(`- **Ongoing Secondary Goal**: ${p.secondaryGoal.label}${p.secondaryGoal.notes ? ` (${p.secondaryGoal.notes})` : ''}`);
    }

    const activeAnchors = (Array.isArray(p.recurringAnchors) ? p.recurringAnchors : []).filter(a => a && a.active !== false);
    if (activeAnchors.length > 0) {
        lines.push(`- **Recurring Weekly Anchors**: ${activeAnchors.map(a => `${a.weekday} ${a.title} (${a.estimatedDurationMins}m, Z-${a.expectedEffortZone})`).join('; ')}`);
    }

    lines.push('', '## Active Tweaks / Injuries (1-5 Recovery Scale)');
    if (mem.activeIssues.length === 0) {
        lines.push('- None currently active.');
    } else {
        mem.activeIssues.forEach(i => {
            lines.push(`- **${i.area}**: ${i.recoveryRating}/5 (${(RECOVERY_SCALE_META[i.recoveryRating] || {}).short || ''})${i.notes ? ` — ${i.notes}` : ''} [Logged ${i.firstLogged}]`);
        });
    }

    lines.push('', '## Coach Notebook');
    if (mem.recentFocus) lines.push(`- **Recent Focus**: ${mem.recentFocus}`);
    if (mem.durableProfile.bodyHistory) lines.push(`- **Body History**: ${mem.durableProfile.bodyHistory}`);
    if (mem.durableProfile.fuelAndRecovery) lines.push(`- **Fuel & Recovery**: ${mem.durableProfile.fuelAndRecovery}`);
    if (mem.durableProfile.trainingIdentity) lines.push(`- **Training Identity**: ${mem.durableProfile.trainingIdentity}`);
    if (mem.durableProfile.gearAndEnvironment) lines.push(`- **Gear & Environment**: ${mem.durableProfile.gearAndEnvironment}`);

    const recentCompleted = [...(Array.isArray(historyWorkouts) ? historyWorkouts : []), ...(Array.isArray(activeWorkouts) ? activeWorkouts : [])]
        .filter(w => w && w.completed && w.dateExecuted)
        .sort((a, b) => String(a.dateExecuted).localeCompare(String(b.dateExecuted)))
        .slice(-14);

    if (recentCompleted.length > 0) {
        lines.push('', '## Last 14 Completed Workouts');
        recentCompleted.forEach(w => {
            const dist = w.actualLoggedDistance ? ` ${w.actualLoggedDistance}mi` : '';
            const pace = w.actualLoggedPace ? ` @ ${w.actualLoggedPace}/mi` : '';
            const dur = w.actualLoggedDuration ? ` ${w.actualLoggedDuration}m` : '';
            lines.push(`- [${w.dateExecuted}] ${w.workoutTitle} (${w.type}${dist}${pace}${dur}, Z-${w.effortZone || w.targetRPE || '?'})`);
        });
    }

    const last6Months = mem.monthlySummaries.slice(-6);
    if (last6Months.length > 0) {
        lines.push('', '## Recent Monthly Summaries');
        last6Months.forEach(m => {
            lines.push(`- **${m.month}**: ${m.stats}${m.summary ? ` — ${m.summary}` : ''}`);
        });
    }

    return lines.join('\n');
}
window.buildAthleteBriefMarkdown = buildAthleteBriefMarkdown;

async function copyAthleteBriefToClipboard() {
    const md = buildAthleteBriefMarkdown(
        userProfileData,
        typeof activePhaseWorkouts !== 'undefined' ? activePhaseWorkouts : [],
        typeof cachedHistoryWorkouts !== 'undefined' ? cachedHistoryWorkouts : []
    );

    try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
            await navigator.clipboard.writeText(md);
        } else {
            const ta = document.createElement('textarea');
            ta.value = md;
            document.body.appendChild(ta);
            ta.select();
            document.execCommand('copy');
            document.body.removeChild(ta);
        }
        const btn = document.getElementById('btn-copy-athlete-brief');
        if (btn) {
            const orig = btn.innerHTML;
            btn.innerHTML = `<i class="fa-solid fa-check text-emerald-400"></i> Copied Brief ✓`;
            setTimeout(() => { btn.innerHTML = orig; }, 2200);
        }
        return md;
    } catch (err) {
        console.error('Clipboard copy failed:', err);
        alert('Could not copy automatically. Your brief has been logged to console.');
        return md;
    }
}
window.copyAthleteBriefToClipboard = copyAthleteBriefToClipboard;
