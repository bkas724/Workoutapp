let currentAddActivityDay = null;
let lastLoggedOwnGpxData = null;
let pendingExternalActivityRec = null;
let pendingExternalActivitySource = null;

function getLocalTodayYYYYMMDD() {
    const d = typeof getAppNow === 'function' ? getAppNow() : new Date();
    if (typeof formatLocalDateYYYYMMDD === 'function') return formatLocalDateYYYYMMDD(d);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function getActiveBlockAndJourneyMeta() {
    const activeJourneyId = (typeof userProfileData !== 'undefined' && userProfileData && userProfileData.currentJourneyId)
        ? userProfileData.currentJourneyId
        : null;
    const activeBlockId = (typeof activePhaseWorkouts !== 'undefined' && Array.isArray(activePhaseWorkouts))
        ? (activePhaseWorkouts.find(w => w.blockId)?.blockId || null)
        : null;
    const isOpenFlow = Boolean(
        (typeof userProfileData !== 'undefined' && userProfileData && (userProfileData.journeyStatus === 'open_flow' || userProfileData.primaryGoal === 'open_flow')) ||
        (Array.isArray(activePhaseWorkouts) && activePhaseWorkouts.some(w => w.isOpenFlow))
    );
    const phaseNumber = (Array.isArray(activePhaseWorkouts) && activePhaseWorkouts.length > 0)
        ? (activePhaseWorkouts[0].phaseNumber || 1)
        : 1;
    return { activeJourneyId, activeBlockId, isOpenFlow, phaseNumber };
}

function openAddActivityModal(dayOrder, options = {}) {
    currentAddActivityDay = Number(dayOrder) || 1;
    lastLoggedOwnGpxData = null;
    pendingExternalActivityRec = null;
    pendingExternalActivitySource = null;

    const modal = document.getElementById('add-activity-modal');
    if (!modal) return;

    const subtitle = document.getElementById('add-activity-modal-subtitle');
    if (subtitle) {
        subtitle.innerText = `Day ${currentAddActivityDay} • Works on any day, including Recovery Days`;
    }

    // Reset views
    const tabsBar = document.getElementById('add-activity-tabs-bar');
    const impactView = document.getElementById('add-activity-impact-view');
    if (tabsBar) tabsBar.classList.remove('hidden');
    if (impactView) impactView.classList.add('hidden');

    // Reset Log Activity form
    const logType = document.getElementById('log-activity-type');
    if (logType) logType.value = options.defaultType || 'sport';
    const logTitle = document.getElementById('log-activity-title');
    if (logTitle) logTitle.value = '';
    const logDur = document.getElementById('log-activity-duration');
    if (logDur) logDur.value = '';
    const logDist = document.getElementById('log-activity-distance');
    if (logDist) logDist.value = '';
    const logHr = document.getElementById('log-activity-hr');
    if (logHr) logHr.value = '';
    const logNotes = document.getElementById('log-activity-notes');
    if (logNotes) logNotes.value = '';
    const gpxInput = document.getElementById('log-activity-gpx');
    if (gpxInput) gpxInput.value = '';
    const gpxStatus = document.getElementById('log-activity-gpx-status');
    if (gpxStatus) {
        gpxStatus.className = 'text-[10px] text-slate-500 truncate block';
        gpxStatus.innerText = 'Optional — auto-fills distance, time & HR';
    }
    selectLogActivityZone(3);
    handleLogActivityTypeChange();

    // Check if there are uncompleted workouts on this day or later to offer Coach Rebalancer
    const hasUncompletedInBlock = Array.isArray(activePhaseWorkouts) && activePhaseWorkouts.some(
        w => !w.completed && Number(w.sequenceOrder) >= currentAddActivityDay
    );
    const askCoachWrap = document.getElementById('log-activity-ask-coach-wrap');
    const askCoachBox = document.getElementById('log-activity-ask-coach');
    if (askCoachWrap && askCoachBox) {
        if (hasUncompletedInBlock) {
            askCoachWrap.classList.remove('hidden');
            askCoachBox.checked = options.askCoach !== undefined ? Boolean(options.askCoach) : true;
        } else {
            askCoachWrap.classList.add('hidden');
            askCoachBox.checked = false;
        }
    }

    // Reset Coach Build form
    const typeSelect = document.getElementById('add-activity-type');
    if (typeSelect) {
        typeSelect.value = '';
        Array.from(typeSelect.options).forEach(opt => {
            if (opt.value) {
                opt.disabled = false;
                opt.text = opt.text.replace(' (Already scheduled)', '');
            }
        });
    }
    const coachNotes = document.getElementById('coach-build-notes');
    if (coachNotes) coachNotes.value = '';

    const dynArea = document.getElementById('add-activity-dynamic-area');
    const manForm = document.getElementById('add-activity-manual-form');
    const aiForm = document.getElementById('add-activity-ai-form');
    const loadingEl = document.getElementById('add-activity-loading');
    const genBtn = document.getElementById('btn-ai-generate');
    const closeBtn = document.getElementById('close-add-modal-btn');

    if (dynArea) dynArea.classList.add('hidden');
    if (manForm) manForm.classList.add('hidden');
    if (aiForm) { aiForm.classList.add('hidden'); aiForm.classList.remove('flex'); }
    if (loadingEl) { loadingEl.classList.add('hidden'); loadingEl.classList.remove('flex'); }
    if (genBtn) genBtn.classList.remove('hidden');
    if (closeBtn) closeBtn.disabled = false;

    const btnQuickRun = document.getElementById('btn-quick-run');
    const btnQuickStrength = document.getElementById('btn-quick-strength');
    const btnQuickRoutine = document.getElementById('btn-quick-routine');
    if (btnQuickRun) btnQuickRun.classList.add('hidden');
    if (btnQuickStrength) btnQuickStrength.classList.add('hidden');
    if (btnQuickRoutine) btnQuickRoutine.classList.add('hidden');

    const durLegacy = document.getElementById('add-activity-duration');
    const distLegacy = document.getElementById('add-activity-distance');
    const notesLegacy = document.getElementById('add-activity-notes');
    if (durLegacy) durLegacy.value = '';
    if (distLegacy) distLegacy.value = '';
    if (notesLegacy) notesLegacy.value = '';

    switchAddActivityTab(options.defaultTab === 'coach' ? 'coach' : 'log');
    modal.classList.remove('hidden');
}

function closeAddActivityModal() {
    const modal = document.getElementById('add-activity-modal');
    if (modal) modal.classList.add('hidden');
    pendingExternalActivityRec = null;
    pendingExternalActivitySource = null;
}

function switchAddActivityTab(tab) {
    const logBtn = document.getElementById('add-tab-log');
    const coachBtn = document.getElementById('add-tab-coach');
    const logPane = document.getElementById('add-activity-log-pane');
    const coachPane = document.getElementById('add-activity-coach-pane');
    const impactView = document.getElementById('add-activity-impact-view');

    if (impactView) impactView.classList.add('hidden');

    if (tab === 'coach') {
        if (coachBtn) coachBtn.className = 'py-2 px-3 rounded-lg text-xs font-extrabold bg-indigo-600 text-white transition-all cursor-pointer';
        if (logBtn) logBtn.className = 'py-2 px-3 rounded-lg text-xs font-extrabold text-slate-400 hover:text-white transition-all cursor-pointer';
        if (coachPane) coachPane.classList.remove('hidden');
        if (logPane) logPane.classList.add('hidden');
    } else {
        if (logBtn) logBtn.className = 'py-2 px-3 rounded-lg text-xs font-extrabold bg-indigo-600 text-white transition-all cursor-pointer';
        if (coachBtn) coachBtn.className = 'py-2 px-3 rounded-lg text-xs font-extrabold text-slate-400 hover:text-white transition-all cursor-pointer';
        if (logPane) logPane.classList.remove('hidden');
        if (coachPane) coachPane.classList.add('hidden');
    }
}

function selectLogActivityZone(zone) {
    const z = Math.min(5, Math.max(1, Number(zone) || 3));
    const hiddenInput = document.getElementById('log-activity-zone');
    if (hiddenInput) hiddenInput.value = String(z);

    const activeStyles = {
        1: 'border-blue-500/60 bg-blue-500/15 text-blue-300 ring-1 ring-blue-500/40',
        2: 'border-emerald-500/60 bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/40',
        3: 'border-amber-500/60 bg-amber-500/15 text-amber-300 ring-1 ring-amber-500/40',
        4: 'border-orange-500/60 bg-orange-500/15 text-orange-300 ring-1 ring-orange-500/40',
        5: 'border-rose-500/60 bg-rose-500/15 text-rose-300 ring-1 ring-rose-500/40'
    };
    const inactiveColors = {
        1: 'text-blue-400',
        2: 'text-emerald-400',
        3: 'text-amber-400',
        4: 'text-orange-400',
        5: 'text-rose-400'
    };

    document.querySelectorAll('.log-zone-pill').forEach(btn => {
        const bz = Number(btn.getAttribute('data-zone'));
        btn.className = `log-zone-pill py-2 rounded-xl border text-[11px] font-black cursor-pointer transition-all ${
            bz === z ? activeStyles[bz] : `border-slate-800 bg-slate-950 ${inactiveColors[bz]}`
        }`;
    });
}

function handleLogActivityTypeChange() {
    const type = document.getElementById('log-activity-type')?.value || 'sport';
    const titleInput = document.getElementById('log-activity-title');
    const distWrap = document.getElementById('log-activity-distance-container');

    const placeholders = {
        sport: 'e.g. Wednesday Volleyball',
        run: 'e.g. Neighborhood Jog',
        walk: 'e.g. Lunchtime Walk / Hike',
        bike: 'e.g. Outdoor Ride / Peloton',
        swim: 'e.g. Lap Swim',
        strength: 'e.g. Upper Body Lift',
        yoga: 'e.g. 20m Vinyasa Mobility',
        stretching: 'e.g. Hip & Hamstring Stretch',
        custom: 'e.g. Pickup Basketball / Skiing'
    };
    if (titleInput) titleInput.placeholder = placeholders[type] || 'e.g. Extra Activity';
    if (distWrap) {
        const showDist = ['run', 'walk', 'bike', 'swim', 'custom'].includes(type);
        distWrap.classList.toggle('opacity-50', !showDist);
    }
}

async function handleLogActivityGpxUpload(input) {
    const statusEl = document.getElementById('log-activity-gpx-status');
    if (!input || !input.files || input.files.length === 0) return;

    const file = input.files[0];
    if (statusEl) {
        statusEl.className = 'text-[10px] text-amber-400 font-semibold italic animate-pulse truncate block';
        statusEl.innerText = 'Parsing file...';
    }
    try {
        if (typeof parseWorkoutFile !== 'function') throw new Error('GPX parser unavailable');
        const parsed = await parseWorkoutFile(file);
        lastLoggedOwnGpxData = parsed;

        const durInput = document.getElementById('log-activity-duration');
        const distInput = document.getElementById('log-activity-distance');
        const hrInput = document.getElementById('log-activity-hr');

        if (parsed.duration && durInput) durInput.value = Math.round(parsed.duration);
        if (parsed.distance && distInput) distInput.value = parsed.distance;
        if (parsed.avgHeartRate && hrInput) hrInput.value = Math.round(parsed.avgHeartRate);

        if (statusEl) {
            statusEl.className = 'text-[10px] text-emerald-400 font-bold truncate block';
            statusEl.innerText = `✓ ${parsed.fileName} (${parsed.distance || '?'} mi${parsed.avgHeartRate ? ' • ' + Math.round(parsed.avgHeartRate) + ' BPM' : ''})`;
        }
    } catch (err) {
        console.error('GPX upload parse error:', err);
        if (statusEl) {
            statusEl.className = 'text-[10px] text-rose-400 font-bold truncate block';
            statusEl.innerText = 'Parse failed: ' + (err.message || 'Invalid file');
        }
    }
}

async function submitLoggedOwnActivity() {
    const rawType = document.getElementById('log-activity-type')?.value || 'sport';
    const type = rawType === 'custom' ? 'sport' : rawType;
    const customTitle = (document.getElementById('log-activity-title')?.value || '').trim();
    const durationVal = parseFloat(document.getElementById('log-activity-duration')?.value);
    const distanceVal = parseFloat(document.getElementById('log-activity-distance')?.value);
    const hrVal = parseInt(document.getElementById('log-activity-hr')?.value, 10);
    const zoneVal = parseInt(document.getElementById('log-activity-zone')?.value, 10) || 3;
    const notesVal = (document.getElementById('log-activity-notes')?.value || '').trim();
    const askCoach = Boolean(document.getElementById('log-activity-ask-coach')?.checked);

    if (isNaN(durationVal) || durationVal <= 0) {
        alert('Please enter how many minutes the activity lasted.');
        return;
    }

    const defaultLabels = {
        sport: 'Sport Activity',
        run: 'Logged Run',
        walk: 'Walk / Hike',
        bike: 'Bike Session',
        swim: 'Swim Session',
        strength: 'Strength Session',
        yoga: 'Yoga / Mobility',
        stretching: 'Stretching & Recovery'
    };
    const title = customTitle || defaultLabels[type] || 'Logged Activity';
    const todayStr = getLocalTodayYYYYMMDD();
    const { activeJourneyId, activeBlockId, isOpenFlow, phaseNumber } = getActiveBlockAndJourneyMeta();
    const newId = 'ext_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

    const hasDist = !isNaN(distanceVal) && distanceVal > 0;
    let computedPace = lastLoggedOwnGpxData?.pace || null;
    if (!computedPace && hasDist && ['run', 'walk'].includes(type)) {
        const paceDec = durationVal / distanceVal;
        let pMin = Math.floor(paceDec);
        let pSec = Math.round((paceDec - pMin) * 60);
        if (pSec >= 60) { pMin += 1; pSec = 0; }
        computedPace = `${pMin}:${String(pSec).padStart(2, '0')}`;
    }

    const distDur = hasDist
        ? `${distanceVal} mi in ${Math.round(durationVal)} mins`
        : `${Math.round(durationVal)} mins`;

    const newWorkout = {
        id: newId,
        phaseNumber: phaseNumber,
        sequenceOrder: Number(currentAddActivityDay) || 1,
        workoutTitle: title,
        type: type,
        workoutCategory: type === 'strength' ? 'strength' : (type === 'run' ? 'continuous_run' : 'cross_training'),
        distanceDuration: distDur,
        targetDuration: Math.round(durationVal),
        targetDistance: hasDist ? distanceVal : null,
        targetRPE: zoneVal,
        isSpeedWorkout: false,
        isBenchmark: false,
        isExternalActivity: true,
        isOpenFlow: isOpenFlow,
        completed: true,
        dateExecuted: todayStr,
        actualActivityType: type,
        actualLoggedDuration: Math.round(durationVal),
        actualLoggedDistance: hasDist ? distanceVal : null,
        actualLoggedPace: computedPace,
        actualHeartRate: (!isNaN(hrVal) && hrVal > 0) ? hrVal : (lastLoggedOwnGpxData?.avgHeartRate ? Math.round(lastLoggedOwnGpxData.avgHeartRate) : null),
        effortZone: zoneVal,
        rpeScore: zoneVal * 2,
        targetInstructions: notesVal || `Logged ${title} (${distDur}, Zone ${zoneVal}).`,
        userWorkoutNotes: notesVal || null,
        ...(lastLoggedOwnGpxData ? { uploadedWorkoutFile: { ...lastLoggedOwnGpxData, uploadedAt: new Date().toISOString() } } : {}),
        ...(activeJourneyId ? { journeyId: activeJourneyId } : {}),
        ...(activeBlockId ? { blockId: activeBlockId } : {})
    };

    const submitBtn = document.getElementById('btn-submit-logged-own');
    const origBtnHtml = submitBtn ? submitBtn.innerHTML : '';
    if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> Saving...`;
    }

    try {
        await db.collection('users').doc(userId).collection('active_phase').doc(newId).set(newWorkout);
        if (Array.isArray(activePhaseWorkouts) && !activePhaseWorkouts.some(w => w.id === newId)) {
            activePhaseWorkouts.push(newWorkout);
        }
        if (typeof renderNextActivityCard === 'function') renderNextActivityCard();
        if (typeof buildActivePhaseHTML === 'function') buildActivePhaseHTML();

        // Check if we should evaluate Coach impact on today's/remaining uncompleted workouts
        const hasUncompleted = Array.isArray(activePhaseWorkouts) && activePhaseWorkouts.some(
            w => !w.completed && w.id !== newId && Number(w.sequenceOrder) >= Number(newWorkout.sequenceOrder)
        );
        if (askCoach && hasUncompleted) {
            await evaluateExternalActivityAndPrompt(newWorkout);
        } else {
            closeAddActivityModal();
        }
    } catch (err) {
        console.error('Error saving logged activity:', err);
        alert('Failed to save activity: ' + (err.message || 'Unknown error'));
    } finally {
        if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.innerHTML = origBtnHtml;
        }
    }
}

async function evaluateExternalActivityAndPrompt(externalActivity) {
    pendingExternalActivitySource = externalActivity;
    pendingExternalActivityRec = null;

    const modal = document.getElementById('add-activity-modal');
    const tabsBar = document.getElementById('add-activity-tabs-bar');
    const logPane = document.getElementById('add-activity-log-pane');
    const coachPane = document.getElementById('add-activity-coach-pane');
    const impactView = document.getElementById('add-activity-impact-view');
    const loadingEl = document.getElementById('impact-loading-state');
    const resultEl = document.getElementById('impact-result-state');

    if (modal) modal.classList.remove('hidden');
    if (tabsBar) tabsBar.classList.add('hidden');
    if (logPane) logPane.classList.add('hidden');
    if (coachPane) coachPane.classList.add('hidden');
    if (impactView) impactView.classList.remove('hidden');
    if (loadingEl) loadingEl.classList.remove('hidden');
    if (resultEl) resultEl.classList.add('hidden');

    const seq = Number(externalActivity.sequenceOrder) || 1;
    const todayWorkouts = (activePhaseWorkouts || []).filter(
        w => !w.completed && w.id !== externalActivity.id && Number(w.sequenceOrder) === seq
    );
    const remainingBlockWorkouts = (activePhaseWorkouts || []).filter(
        w => !w.completed && w.id !== externalActivity.id && Number(w.sequenceOrder) > seq
    );

    try {
        let profilePayload = userProfileData || {};
        let historyPayload = [];
        if (typeof buildEliteCoachPayload === 'function' && db && userId) {
            try {
                const elite = await buildEliteCoachPayload(db.collection('users').doc(userId), activePhaseWorkouts || [], userProfileData || {});
                if (elite && elite.cleanProfile) profilePayload = elite.cleanProfile;
                if (elite && Array.isArray(elite.cleanHistory)) historyPayload = elite.cleanHistory;
            } catch (payloadErr) {
                console.warn('Elite coach payload fallback:', payloadErr);
            }
        }

        const evalFn = firebase.functions().httpsCallable('evaluateExternalActivityImpact');
        const resp = await evalFn({
            profile: profilePayload,
            externalActivity: {
                id: externalActivity.id,
                title: externalActivity.workoutTitle,
                type: externalActivity.type,
                duration: externalActivity.actualLoggedDuration || externalActivity.targetDuration,
                distance: externalActivity.actualLoggedDistance || null,
                effortZone: externalActivity.effortZone || externalActivity.targetRPE || 3,
                avgHeartRate: externalActivity.actualHeartRate || null,
                notes: externalActivity.userWorkoutNotes || ''
            },
            todayWorkouts: todayWorkouts.map(w => ({
                id: w.id,
                sequenceOrder: w.sequenceOrder,
                workoutTitle: w.workoutTitle,
                type: w.type,
                targetDistance: w.targetDistance || null,
                targetDuration: w.targetDuration || null,
                targetRPE: w.targetRPE || 2,
                completed: Boolean(w.completed)
            })),
            remainingBlockWorkouts: remainingBlockWorkouts.map(w => ({
                id: w.id,
                sequenceOrder: w.sequenceOrder,
                workoutTitle: w.workoutTitle,
                type: w.type,
                targetDistance: w.targetDistance || null,
                targetDuration: w.targetDuration || null,
                targetRPE: w.targetRPE || 2
            })),
            history: historyPayload
        });

        const rec = resp?.data || {
            verdict: 'keep_as_is',
            todayAction: 'keep',
            headline: 'Your Flow still looks balanced',
            explanation: 'Your logged activity fits cleanly alongside your scheduled plan.'
        };
        pendingExternalActivityRec = rec;
        renderExternalActivityImpactResult(rec, todayWorkouts, remainingBlockWorkouts);
    } catch (err) {
        console.error('evaluateExternalActivityImpact failed:', err);
        renderExternalActivityImpactResult({
            verdict: 'keep_as_is',
            todayAction: 'keep',
            headline: 'Activity Saved!',
            explanation: 'Coach could not be reached right now, so your original Flow remains unchanged. You can always swap or adjust from Today\'s card.'
        }, todayWorkouts, remainingBlockWorkouts);
    }
}

function renderExternalActivityImpactResult(rec, todayWorkouts = [], remainingBlockWorkouts = []) {
    const loadingEl = document.getElementById('impact-loading-state');
    const resultEl = document.getElementById('impact-result-state');
    const badgeEl = document.getElementById('impact-verdict-badge');
    const headlineEl = document.getElementById('impact-headline');
    const expEl = document.getElementById('impact-explanation');
    const previewBox = document.getElementById('impact-preview-box');
    const applyBtn = document.getElementById('btn-apply-impact-rec');
    const keepBtn = document.getElementById('btn-keep-original-plan');

    if (loadingEl) loadingEl.classList.add('hidden');
    if (resultEl) resultEl.classList.remove('hidden');

    const verdictMeta = {
        keep_as_is: { label: 'Keep Today As-Is', cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35' },
        reduce_today: { label: 'Lighter Alternative', cls: 'bg-amber-500/15 text-amber-300 border-amber-500/35' },
        satisfy_today: { label: "Today's Goal Satisfied", cls: 'bg-teal-500/15 text-teal-300 border-teal-500/35' },
        rebalance_later_jit: { label: 'Flow Rebalance Suggested', cls: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/35' }
    };
    const meta = verdictMeta[rec.verdict] || verdictMeta.keep_as_is;

    if (badgeEl) {
        badgeEl.className = `text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded-full border ${meta.cls}`;
        badgeEl.innerText = meta.label;
    }
    if (headlineEl) headlineEl.innerText = rec.headline || meta.label;
    if (expEl) expEl.innerText = rec.explanation || '';

    const previewItems = [];
    const targetToday = todayWorkouts.find(w => w.id === rec.targetTodayWorkoutId) || todayWorkouts[0] || null;

    if (rec.verdict === 'reduce_today' || (rec.verdict === 'rebalance_later_jit' && rec.todayAction === 'reduce')) {
        const rep = rec.todayReplacement;
        if (rep) {
            previewItems.push(`
                <div class="flex items-start gap-2">
                    <span class="text-amber-400 font-black shrink-0">Today:</span>
                    <span class="text-slate-200">Adjust <strong>${targetToday ? targetToday.workoutTitle : 'today\'s workout'}</strong> ➔ <strong class="text-amber-300">${rep.workoutTitle}</strong> (${rep.targetDuration ? rep.targetDuration + 'm' : ''}${rep.targetRPE ? ' • Z-' + rep.targetRPE : ''})</span>
                </div>`);
        }
    } else if (rec.verdict === 'satisfy_today' || (rec.verdict === 'rebalance_later_jit' && rec.todayAction === 'satisfy')) {
        previewItems.push(`
            <div class="flex items-start gap-2">
                <span class="text-teal-400 font-black shrink-0">Today:</span>
                <span class="text-slate-200">Mark <strong>${targetToday ? targetToday.workoutTitle : 'today\'s planned session'}</strong> complete &amp; satisfied by your logged activity (guilt-free).</span>
            </div>`);
    }

    if (rec.verdict === 'rebalance_later_jit' && rec.laterDayAdjustment) {
        const laterTarget = remainingBlockWorkouts.find(w => w.id === rec.laterDayAdjustment.targetWorkoutId);
        const dayTag = laterTarget ? `Day ${laterTarget.sequenceOrder} (${laterTarget.workoutTitle})` : 'Later in Flow';
        previewItems.push(`
            <div class="flex items-start gap-2">
                <span class="text-indigo-400 font-black shrink-0">${dayTag}:</span>
                <span class="text-slate-200">${rec.laterDayAdjustment.summary || 'Rebalance later session for optimal recovery.'}</span>
            </div>`);
    }

    if (previewBox) {
        if (previewItems.length > 0) {
            previewBox.innerHTML = previewItems.join('');
            previewBox.classList.remove('hidden');
        } else {
            previewBox.innerHTML = '';
            previewBox.classList.add('hidden');
        }
    }

    if (applyBtn && keepBtn) {
        if (rec.verdict === 'keep_as_is') {
            applyBtn.classList.add('hidden');
            keepBtn.innerText = 'Got It — Keep Plan';
            keepBtn.className = 'w-full py-3 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-black text-xs cursor-pointer transition-colors';
        } else {
            applyBtn.classList.remove('hidden');
            keepBtn.innerText = 'Keep Original Plan';
            keepBtn.className = 'sm:w-auto px-4 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs border border-slate-700 cursor-pointer transition-colors';
        }
    }
}

async function applyExternalActivityRecommendation() {
    const rec = pendingExternalActivityRec;
    const source = pendingExternalActivitySource;
    if (!rec || rec.verdict === 'keep_as_is') {
        closeAddActivityModal();
        return;
    }

    const applyBtn = document.getElementById('btn-apply-impact-rec');
    const origHtml = applyBtn ? applyBtn.innerHTML : '';
    if (applyBtn) {
        applyBtn.disabled = true;
        applyBtn.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> Applying...`;
    }

    try {
        const batch = db.batch();
        const phaseRef = db.collection('users').doc(userId).collection('active_phase');
        const todayStr = getLocalTodayYYYYMMDD();
        const sourceSeq = source ? Number(source.sequenceOrder) : Number(currentAddActivityDay || 1);

        const todayUncompleted = (activePhaseWorkouts || []).filter(
            w => !w.completed && (!source || w.id !== source.id) && Number(w.sequenceOrder) === sourceSeq
        );
        const targetToday = todayUncompleted.find(w => w.id === rec.targetTodayWorkoutId) || todayUncompleted[0] || null;

        // 1. Apply today's action
        const todayAction = rec.todayAction || (rec.verdict === 'reduce_today' ? 'reduce' : (rec.verdict === 'satisfy_today' ? 'satisfy' : 'keep'));

        if (todayAction === 'satisfy' && targetToday) {
            const patch = {
                completed: true,
                dateExecuted: todayStr,
                satisfiedByExternalActivity: true,
                actualActivityType: source?.type || targetToday.type,
                effortZone: source?.effortZone || targetToday.targetRPE || 2,
                userWorkoutNotes: `Satisfied by ${source?.workoutTitle || 'external activity'}`
            };
            Object.assign(targetToday, patch);
            batch.update(phaseRef.doc(targetToday.id), patch);
        } else if (todayAction === 'reduce' && targetToday && rec.todayReplacement) {
            const rep = rec.todayReplacement;
            const resolvedIsCircuit = Boolean(rep.isCircuit || (typeof rep.circuitRounds === 'number' && rep.circuitRounds > 1));
            const updatedDoc = {
                ...targetToday,
                workoutTitle: rep.workoutTitle || targetToday.workoutTitle,
                type: rep.type || targetToday.type,
                workoutCategory: rep.workoutCategory || targetToday.workoutCategory || 'cross_training',
                isCircuit: resolvedIsCircuit,
                circuitRounds: resolvedIsCircuit ? Math.max(2, Number(rep.circuitRounds) || 3) : 0,
                isSpeedWorkout: false,
                isBenchmark: false,
                intervalRepCount: null,
                intervalType: null,
                intervalWorkValue: null,
                intervalWorkUnit: null,
                intervalRestSeconds: null,
                intervalTargetPace: null,
                targetDistance: rep.targetDistance !== undefined ? rep.targetDistance : null,
                targetDuration: rep.targetDuration || 20,
                targetRPE: rep.targetRPE || 2,
                targetPaceZone: rep.targetPaceZone !== undefined ? rep.targetPaceZone : 'easy',
                distanceDuration: rep.distanceDuration || (rep.targetDistance ? `${rep.targetDistance} mi` : `${rep.targetDuration || 20} mins`),
                targetInstructions: rep.targetInstructions || 'Lighter recovery-friendly effort after your earlier activity.',
                jitPreparationTip: rep.jitPreparationTip || targetToday.jitPreparationTip || 'Keep it relaxed and hydrated.',
                strengthGuideReference: null,
                activities: Array.isArray(rep.activities) ? rep.activities : [],
                adaptedByExternalActivity: true
            };
            if (typeof clearCockpitProgress === 'function') {
                clearCockpitProgress(targetToday.id);
            }
            Object.assign(targetToday, updatedDoc);
            batch.set(phaseRef.doc(targetToday.id), updatedDoc);
        }

        // 2. Apply optional later-day rebalance
        if (rec.verdict === 'rebalance_later_jit' && rec.laterDayAdjustment) {
            const adj = rec.laterDayAdjustment;
            const laterTarget = (activePhaseWorkouts || []).find(w => !w.completed && w.id === adj.targetWorkoutId);
            if (laterTarget) {
                if (adj.action === 'soften') {
                    const soft = adj.softenedWorkout || {};
                    const softPatch = {
                        workoutTitle: soft.workoutTitle || `Easy ${laterTarget.workoutTitle}`,
                        type: soft.type || (laterTarget.type === 'fast' || laterTarget.type === 'interval' || laterTarget.type === 'tempo' ? 'easy' : laterTarget.type),
                        isSpeedWorkout: false,
                        targetRPE: soft.targetRPE || Math.max(1, Math.min(2, (Number(laterTarget.targetRPE) || 3) - 1)),
                        targetDuration: soft.targetDuration || (laterTarget.targetDuration ? Math.max(15, Math.round(laterTarget.targetDuration * 0.75)) : 25),
                        targetDistance: soft.targetDistance !== undefined ? soft.targetDistance : (laterTarget.targetDistance ? parseFloat((laterTarget.targetDistance * 0.75).toFixed(1)) : null),
                        targetInstructions: soft.targetInstructions || adj.summary || 'Dialed back for recovery after your extra activity.',
                        rebalancedByCoach: true
                    };
                    Object.assign(laterTarget, softPatch);
                    batch.update(phaseRef.doc(laterTarget.id), softPatch);
                } else if (adj.action === 'swap_with_next_easy_or_rest') {
                    const targetSeq = Number(laterTarget.sequenceOrder);
                    const swapPartner = (activePhaseWorkouts || [])
                        .filter(w => !w.completed && Number(w.sequenceOrder) > targetSeq)
                        .sort((a, b) => Number(a.sequenceOrder) - Number(b.sequenceOrder))
                        .find(w => w.type === 'rest' || w.type === 'easy' || w.type === 'recovery' || w.type === 'walk' || (Number(w.targetRPE) || 2) <= 2);

                    if (swapPartner) {
                        const partnerSeq = Number(swapPartner.sequenceOrder);
                        const targetGroup = activePhaseWorkouts.filter(w => !w.completed && Number(w.sequenceOrder) === targetSeq);
                        const partnerGroup = activePhaseWorkouts.filter(w => !w.completed && Number(w.sequenceOrder) === partnerSeq);
                        targetGroup.forEach(w => {
                            w.sequenceOrder = partnerSeq;
                            batch.update(phaseRef.doc(w.id), { sequenceOrder: partnerSeq });
                        });
                        partnerGroup.forEach(w => {
                            w.sequenceOrder = targetSeq;
                            batch.update(phaseRef.doc(w.id), { sequenceOrder: targetSeq });
                        });
                    } else {
                        // No later easy/rest slot — gracefully soften in place
                        const fallbackPatch = {
                            isSpeedWorkout: false,
                            targetRPE: Math.max(1, Math.min(2, (Number(laterTarget.targetRPE) || 3) - 1)),
                            targetInstructions: adj.summary || 'Dialed back slightly to give your legs extra recovery.',
                            rebalancedByCoach: true
                        };
                        Object.assign(laterTarget, fallbackPatch);
                        batch.update(phaseRef.doc(laterTarget.id), fallbackPatch);
                    }
                }
            }
        }

        await batch.commit();
        if (Array.isArray(activePhaseWorkouts)) {
            activePhaseWorkouts.sort((a, b) => (Number(a.sequenceOrder) || 1) - (Number(b.sequenceOrder) || 1));
        }
        closeAddActivityModal();
        if (typeof renderNextActivityCard === 'function') renderNextActivityCard();
        if (typeof buildActivePhaseHTML === 'function') buildActivePhaseHTML();
    } catch (err) {
        console.error('Failed to apply Coach recommendation:', err);
        alert('Could not apply Coach recommendation: ' + (err.message || 'Unknown error'));
    } finally {
        if (applyBtn) {
            applyBtn.disabled = false;
            applyBtn.innerHTML = origHtml;
        }
    }
}

function handleAddActivityTypeChange() {
    const type = document.getElementById('add-activity-type')?.value;
    const dynamicArea = document.getElementById('add-activity-dynamic-area');
    const manualForm = document.getElementById('add-activity-manual-form');
    const aiForm = document.getElementById('add-activity-ai-form');

    const btnQuickRun = document.getElementById('btn-quick-run');
    const btnQuickStrength = document.getElementById('btn-quick-strength');
    const btnQuickRoutine = document.getElementById('btn-quick-routine');
    if (btnQuickRun) btnQuickRun.classList.add('hidden');
    if (btnQuickStrength) btnQuickStrength.classList.add('hidden');
    if (btnQuickRoutine) btnQuickRoutine.classList.add('hidden');

    if (!type) return;
    if (dynamicArea) dynamicArea.classList.remove('hidden');
    if (manualForm) manualForm.classList.add('hidden');
    if (aiForm) {
        aiForm.classList.remove('hidden');
        aiForm.classList.add('flex');
    }

    if (type === 'run' && btnQuickRun) {
        btnQuickRun.classList.remove('hidden');
    } else if (type === 'strength' && btnQuickStrength) {
        btnQuickStrength.classList.remove('hidden');
    } else if ((type === 'core' || type === 'yoga' || type === 'stretching') && btnQuickRoutine) {
        btnQuickRoutine.classList.remove('hidden');
        const textSpan = document.getElementById('quick-routine-text');
        if (textSpan) {
            if (type === 'core') textSpan.innerText = 'Quick Preset: 15m Core Routine';
            else if (type === 'yoga') textSpan.innerText = 'Quick Preset: 15m Yoga Flow';
            else if (type === 'stretching') textSpan.innerText = 'Quick Preset: 15m Stretching';
        }
    }
}

async function submitManualSecondaryWorkout() {
    const type = document.getElementById('add-activity-type')?.value || 'sport';
    const duration = document.getElementById('add-activity-duration')?.value;
    const distance = document.getElementById('add-activity-distance')?.value;
    const notes = document.getElementById('add-activity-notes')?.value;

    if (!duration) {
        alert('Please enter a duration.');
        return;
    }

    const { phaseNumber } = getActiveBlockAndJourneyMeta();
    const newId = 'sec_' + Date.now().toString(36) + Math.random().toString(36).substr(2);

    let title = type.charAt(0).toUpperCase() + type.slice(1);
    if (type === 'sport') title = 'Sport Activity';

    let distDur = duration ? `${duration} mins` : '';
    if (distance && (type === 'walk' || type === 'bike' || type === 'swim' || type === 'run')) {
        distDur = `${distance} mi in ${duration} mins`;
    }

    const newWorkout = {
        id: newId,
        phaseNumber: phaseNumber,
        sequenceOrder: Number(currentAddActivityDay),
        workoutTitle: title,
        type: type,
        distanceDuration: distDur,
        targetDuration: parseFloat(duration) || null,
        targetDistance: distance ? parseFloat(distance) : null,
        targetRPE: 2,
        isSpeedWorkout: false,
        isBenchmark: false,
        completed: false,
        dateExecuted: null,
        targetInstructions: notes || 'Focus on consistency and feel.',
        targetPaceZone: null,
        actualLoggedPace: null,
        rpeScore: null
    };

    await saveSecondaryWorkout(newWorkout);
}

async function submitQuickRun() {
    const { phaseNumber } = getActiveBlockAndJourneyMeta();
    const newId = 'sec_' + Date.now().toString(36) + Math.random().toString(36).substr(2);

    const newWorkout = {
        id: newId,
        phaseNumber: phaseNumber,
        sequenceOrder: Number(currentAddActivityDay),
        workoutTitle: 'Easy Recovery Run',
        type: 'run',
        distanceDuration: '2.0 mi in 20 mins',
        targetDistance: 2.0,
        targetDuration: 20,
        targetRPE: 2,
        isSpeedWorkout: false,
        isBenchmark: false,
        completed: false,
        dateExecuted: null,
        targetInstructions: 'Easy conversational effort. Focus on keeping heart rate low.',
        targetPaceZone: 'easy',
        jitPreparationTip: 'Hydrate well and keep it light.',
        actualLoggedPace: null,
        rpeScore: null
    };

    await saveSecondaryWorkout(newWorkout);
}

async function submitQuickStrength() {
    const { phaseNumber } = getActiveBlockAndJourneyMeta();
    const newId = 'sec_' + Date.now().toString(36) + Math.random().toString(36).substr(2);

    const newWorkout = {
        id: newId,
        phaseNumber: phaseNumber,
        sequenceOrder: Number(currentAddActivityDay),
        workoutTitle: 'Full Body Bodyweight',
        type: 'strength',
        distanceDuration: '15 mins',
        targetDuration: 15,
        targetRPE: 3,
        isSpeedWorkout: false,
        isBenchmark: false,
        completed: false,
        dateExecuted: null,
        targetInstructions: 'Simple bodyweight routine. 3 rounds.',
        targetPaceZone: null,
        jitPreparationTip: 'Find a clear space on the floor.',
        activities: [
            { name: 'Push Ups', exerciseKey: 'push_ups', type: 'work', sets: 1, targetType: 'reps', targetValue: 12, minimumViableTarget: 6, restSeconds: 30, circuitRestSeconds: 90, equipmentRequired: 'Bodyweight', coachingCue: 'Keep core tight and elbows at 45 degrees.', repsDistanceTime: '12 reps', isCircuit: true, circuitRounds: 3 },
            { name: 'Bodyweight Squats', exerciseKey: 'bodyweight_squats', type: 'work', sets: 1, targetType: 'reps', targetValue: 15, minimumViableTarget: 8, restSeconds: 30, circuitRestSeconds: 90, equipmentRequired: 'Bodyweight', coachingCue: 'Keep chest tall and weight in heels.', repsDistanceTime: '15 reps', isCircuit: true, circuitRounds: 3 },
            { name: 'Alternating Lunges', exerciseKey: 'alternating_lunges', type: 'work', sets: 1, targetType: 'reps', targetValue: 10, minimumViableTarget: 5, isPerSide: true, restSeconds: 30, circuitRestSeconds: 90, equipmentRequired: 'Bodyweight', coachingCue: 'Step forward cleanly with front heel grounded.', repsDistanceTime: '10 per leg', isCircuit: true, circuitRounds: 3 },
            { name: 'Situps', exerciseKey: 'situps', type: 'work', sets: 1, targetType: 'reps', targetValue: 15, minimumViableTarget: 8, restSeconds: 30, circuitRestSeconds: 90, equipmentRequired: 'Bodyweight', coachingCue: 'Engage core and avoid pulling neck.', repsDistanceTime: '15 reps', isCircuit: true, circuitRounds: 3 }
        ],
        actualLoggedPace: null,
        rpeScore: null
    };

    await saveSecondaryWorkout(newWorkout);
}

async function submitQuickRoutine() {
    const type = document.getElementById('add-activity-type')?.value || 'stretching';
    const { phaseNumber } = getActiveBlockAndJourneyMeta();
    const newId = 'sec_' + Date.now().toString(36) + Math.random().toString(36).substr(2);

    let title = 'Basic Routine';
    let exerciseName = 'Exercises';

    if (type === 'core') {
        title = 'Core Workout';
        exerciseName = 'Core Exercises';
    } else if (type === 'yoga') {
        title = 'Yoga Flow';
        exerciseName = 'Yoga Exercises';
    } else if (type === 'stretching') {
        title = 'Stretching Routine';
        exerciseName = 'Stretching Exercises';
    }

    const newWorkout = {
        id: newId,
        phaseNumber: phaseNumber,
        sequenceOrder: Number(currentAddActivityDay),
        workoutTitle: title,
        type: type,
        distanceDuration: '15 mins',
        targetDuration: 15,
        targetRPE: 1,
        isSpeedWorkout: false,
        isBenchmark: false,
        completed: false,
        dateExecuted: null,
        targetInstructions: 'Basic routine. Log your specific exercises in the notes.',
        targetPaceZone: null,
        jitPreparationTip: 'Find a clear space on the floor.',
        activities: [
            { name: exerciseName, type: 'work', sets: 1, repsDistanceTime: '15 mins', isCircuit: false, circuitRounds: 0 }
        ],
        actualLoggedPace: null,
        rpeScore: null
    };

    await saveSecondaryWorkout(newWorkout);
}

async function submitAISecondaryWorkout() {
    const type = document.getElementById('add-activity-type')?.value;
    if (!type) {
        alert('Please choose an activity type first.');
        return;
    }
    const generateBtn = document.getElementById('btn-ai-generate');
    const loadingArea = document.getElementById('add-activity-loading');
    const closeBtn = document.getElementById('close-add-modal-btn');
    const userRequestNotes = (document.getElementById('coach-build-notes')?.value || '').trim();

    if (generateBtn) generateBtn.classList.add('hidden');
    if (loadingArea) { loadingArea.classList.remove('hidden'); loadingArea.classList.add('flex'); }
    if (closeBtn) closeBtn.disabled = true;

    const { phaseNumber } = getActiveBlockAndJourneyMeta();

    try {
        let fullProfile = userProfileData || {};
        let recentHistory = [];
        if (typeof buildEliteCoachPayload === 'function' && db && userId) {
            try {
                const elite = await buildEliteCoachPayload(db.collection('users').doc(userId), activePhaseWorkouts || [], userProfileData || {});
                if (elite?.cleanProfile) fullProfile = elite.cleanProfile;
                if (Array.isArray(elite?.cleanHistory)) recentHistory = elite.cleanHistory;
            } catch (e) {
                console.warn('Secondary workout full profile fallback:', e);
            }
        }

        const generateSecondary = firebase.functions().httpsCallable('generateSecondaryWorkout');
        const response = await generateSecondary({
            targetType: type,
            sequenceOrder: currentAddActivityDay,
            currentPhaseIndex: phaseNumber,
            fullProfile: fullProfile,
            recentHistory: recentHistory,
            userRequestNotes: userRequestNotes,
            profileContext: {
                goal: userProfileData?.activeAdjustedGoal || userProfileData?.primaryGoal || 'general fitness',
                currentBlock: (activePhaseWorkouts || []).map(w => ({ type: w.type, title: w.workoutTitle, day: w.sequenceOrder, rpe: w.targetRPE || 2, completed: !!w.completed }))
            }
        });

        if (response.data && response.data.workout) {
            const newWorkout = response.data.workout;
            newWorkout.id = 'sec_' + Date.now().toString(36) + Math.random().toString(36).substr(2);
            newWorkout.phaseNumber = phaseNumber;
            newWorkout.sequenceOrder = Number(currentAddActivityDay);
            newWorkout.completed = false;
            newWorkout.dateExecuted = null;

            await saveSecondaryWorkout(newWorkout);
        } else {
            throw new Error('Invalid response from Coach.');
        }
    } catch (err) {
        console.error('AI Generation failed:', err);
        alert("Coach couldn't generate a workout right now. Try again later.");
        if (generateBtn) generateBtn.classList.remove('hidden');
        if (loadingArea) { loadingArea.classList.add('hidden'); loadingArea.classList.remove('flex'); }
        if (closeBtn) closeBtn.disabled = false;
    }
}

async function saveSecondaryWorkout(newWorkout) {
    try {
        closeAddActivityModal();
        const userDocRef = db.collection('users').doc(userId);
        const { activeJourneyId, activeBlockId, isOpenFlow } = getActiveBlockAndJourneyMeta();
        const payload = {
            ...newWorkout,
            isOpenFlow: newWorkout.isOpenFlow !== undefined ? Boolean(newWorkout.isOpenFlow) : isOpenFlow,
            ...(activeJourneyId && !newWorkout.journeyId ? { journeyId: activeJourneyId } : {}),
            ...(activeBlockId && !newWorkout.blockId ? { blockId: activeBlockId } : {})
        };
        await userDocRef.collection('active_phase').doc(payload.id).set(payload);
        if (Array.isArray(activePhaseWorkouts) && !activePhaseWorkouts.some(w => w.id === payload.id)) {
            activePhaseWorkouts.push(payload);
            if (typeof renderNextActivityCard === 'function') renderNextActivityCard();
            if (typeof buildActivePhaseHTML === 'function') buildActivePhaseHTML();
        }
    } catch (err) {
        console.error('Error saving secondary workout:', err);
        alert('Failed to save workout.');
    }
}

async function removeSecondaryWorkout(activityId) {
    if (!confirm('Are you sure you want to remove this activity?')) return;

    try {
        await db.collection('users').doc(userId).collection('active_phase').doc(activityId).delete();
        if (Array.isArray(activePhaseWorkouts)) {
            activePhaseWorkouts = activePhaseWorkouts.filter(w => w.id !== activityId);
            if (typeof renderNextActivityCard === 'function') renderNextActivityCard();
            if (typeof buildActivePhaseHTML === 'function') buildActivePhaseHTML();
        }
    } catch (err) {
        console.error('Error removing workout:', err);
        alert('Failed to remove workout.');
    }
}

window.openAddActivityModal = openAddActivityModal;
window.closeAddActivityModal = closeAddActivityModal;
window.switchAddActivityTab = switchAddActivityTab;
window.selectLogActivityZone = selectLogActivityZone;
window.handleLogActivityTypeChange = handleLogActivityTypeChange;
window.handleLogActivityGpxUpload = handleLogActivityGpxUpload;
window.submitLoggedOwnActivity = submitLoggedOwnActivity;
window.evaluateExternalActivityAndPrompt = evaluateExternalActivityAndPrompt;
window.applyExternalActivityRecommendation = applyExternalActivityRecommendation;
window.submitAISecondaryWorkout = submitAISecondaryWorkout;
window.saveSecondaryWorkout = saveSecondaryWorkout;
window.removeSecondaryWorkout = removeSecondaryWorkout;
