function openStartNewJourneyModal() {
    if (typeof closeProfileModal === 'function') closeProfileModal();

    if (userProfileData && userId) {
        document.getElementById('confirm-new-journey-input').value = '';
        window.validateConfirmNewJourney();
        document.getElementById('confirm-new-journey-modal').classList.remove('hidden');
        document.getElementById('confirm-new-journey-modal').style.display = 'flex';
    } else {
        showProfileLookupPanel();
    }
}

function renderJourneyAnchorCard() {
            const anchorTitle = document.getElementById('journey-anchor-title');
            const anchorHorizon = document.getElementById('journey-anchor-horizon');
            const anchorWhy = document.getElementById('journey-anchor-why');
            const anchorMetrics = document.getElementById('journey-anchor-metrics');

            if (!anchorTitle || !anchorMetrics) return;

            const data = userProfileData || {};
            const dynData = data.dynamicGoalData || {};

            const titleToDisplay = data.journeyGoalTitle || data.journeyTitle || dynData.journeyTitle || "My Flow Quest";
            anchorTitle.innerText = titleToDisplay;

            if (anchorWhy) {
                const whyToDisplay = data.whyMotivation || data.why || data.journeyDescription || data.userBaselineNotes || "Achieve my fitness targets with consistency and zero guilt.";
                anchorWhy.innerText = whyToDisplay;
            }

            // Target Date calculation
            const targetDateStr = data.targetDate || dynData.targetDate;
            if (targetDateStr) {
                const target = new Date(targetDateStr);
                const now = new Date();
                const diffTime = target - now;
                if (diffTime > 0) {
                    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
                    const diffWeeks = Math.ceil(diffDays / 7);
                    if (anchorHorizon) anchorHorizon.innerText = `${diffWeeks} Weeks Remaining`;
                } else {
                    if (anchorHorizon) anchorHorizon.innerText = "Goal Horizon Reached";
                }
            } else {
                if (anchorHorizon) anchorHorizon.innerText = "12-Week Horizon";
            }

            const primaryGoal = data.primaryGoal || 'race';
            anchorMetrics.innerHTML = '';

            if (primaryGoal === 'race') {
                const basePace = data.baseline5k || data.currentEstimated5k || dynData.currentPace || "25:00";
                const goalPace = data.activeAdjustedGoal || dynData.goalPace || "22:30";
                const tier = data.challengeTier || "Progressive";

                anchorMetrics.innerHTML = `
                    <div class="space-y-0.5">
                        <span class="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">Baseline Pace</span>
                        <span class="text-xs font-black text-slate-200">${basePace} /mi</span>
                    </div>
                    <div class="space-y-0.5">
                        <span class="text-[9px] font-bold text-indigo-400 uppercase tracking-wider block">Target Goal Pace</span>
                        <span class="text-xs font-black text-indigo-300">${goalPace} /mi</span>
                    </div>
                    <div class="space-y-0.5 col-span-2 sm:col-span-1">
                        <span class="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">Progression Tier</span>
                        <span class="text-xs font-bold text-emerald-400 capitalize">${tier}</span>
                    </div>
                `;
            } else {
                const weeklyVolume = data.goalMetrics?.weeklyVolumeMiles || data.weeklyVolumeMiles || "4.5";
                const startWeight = data.startingWeight || data.weight;
                const hasTargetWeight = data.targetWeight != null && parseFloat(data.targetWeight) > 0;

                anchorMetrics.innerHTML = `
                    <div class="space-y-0.5">
                        <span class="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">Weekly Target</span>
                        <span class="text-xs font-black text-indigo-300">${weeklyVolume} Active Miles</span>
                    </div>
                    <div class="space-y-0.5">
                        <span class="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">${hasTargetWeight ? 'Weight Horizon' : 'Primary Focus'}</span>
                        <span class="text-xs font-black text-emerald-400">${hasTargetWeight ? `${startWeight || ''} ➔ ${data.targetWeight} lbs` : 'Fitness & Habit Building'}</span>
                    </div>
                    <div class="space-y-0.5 col-span-2 sm:col-span-1">
                        <span class="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">Weekly Days</span>
                        <span class="text-xs font-bold text-slate-200">${data.daysAvailable || 4} Days / Week</span>
                    </div>
                `;
            }
        }

function openDetailedPlanModal() {
            const modal = document.getElementById('detailed-plan-modal');
            if (!modal) return;
            renderDetailedPlanStages();
            modal.classList.remove('hidden');
        }

function renderDetailedPlanStages() {
            const container = document.getElementById('detailed-plan-stages');
            const toggle = document.getElementById('detailed-plan-toggle');
            if (!container) return;

            const isDetailed = toggle ? toggle.checked : true;
            container.innerHTML = '';

            let plan = [];
            if (userProfileData && userProfileData.macrocyclePlan && userProfileData.macrocyclePlan.length > 0) {
                plan = userProfileData.macrocyclePlan;
            } else {
                plan = [
                    { theme: "Speed Induction", simpleDescription: "Neuromuscular speed coordination.", detailedDescription: "Neuromuscular speed coordination. Alternating explosive 400m intervals with targeted glute/heel stability." },
                    { theme: "Speed Endurance", simpleDescription: "Aerobic threshold development.", detailedDescription: "Aerobic threshold development. Extending speed efforts to 1000m blocks and posterior hamstring deadlifts." },
                    { theme: "Peak & Taper", simpleDescription: "Maximum capacity and recovery.", detailedDescription: "Maximum capacity and recovery. Testing 1-mile repetitions before backing off volume for supercompensation." }
                ];
            }

            let currentAccumulatedDate = userProfileData && userProfileData.journeyStartDate ? new Date(userProfileData.journeyStartDate) : new Date();

            plan.forEach((stage, idx) => {
                let dateBadge = '';
                if (stage.expectedDurationWeeks) {
                    currentAccumulatedDate.setDate(currentAccumulatedDate.getDate() + (stage.expectedDurationWeeks * 7));
                    const options = { month: 'short', day: 'numeric' };
                    dateBadge = `<span class="bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 text-[9px] px-2 py-0.5 rounded-md whitespace-nowrap">Target: ${currentAccumulatedDate.toLocaleDateString(undefined, options)}</span>`;
                }

                const descToShow = isDetailed
                    ? (stage.detailedDescription || stage.description || 'No detailed description available.')
                    : (stage.simpleDescription || stage.description || 'No description available.');

                container.innerHTML += `
                    <div class="bg-slate-950/50 p-4 rounded-xl border border-slate-800 flex items-start gap-3 text-left">
                        <div class="w-6 h-6 rounded-full bg-slate-900 border border-slate-700 text-slate-400 flex items-center justify-center text-[10px] font-bold flex-shrink-0 mt-0.5">
                            ${idx + 1}
                        </div>
                        <div class="w-full">
                            <div class="flex items-center justify-between gap-2">
                                <h4 class="text-sm font-bold text-slate-200">${stage.theme || 'Phase ' + (idx + 1)}</h4>
                                ${dateBadge}
                            </div>
                            <p class="text-xs text-slate-500 leading-relaxed mt-1">${descToShow}</p>
                        </div>
                    </div>
                `;
            });
        }

function closeDetailedPlanModal() {
            const modal = document.getElementById('detailed-plan-modal');
            if (modal) modal.classList.add('hidden');

            // Force redraw of the timeline to prevent browser rendering bugs or missing states
            if (typeof userProfileData !== 'undefined' && userProfileData) {
                updateTimelineView(userProfileData.currentPhaseIndex || 1);
            } else {
                updateTimelineView(1);
            }
        }





function closeConfirmNewJourneyModal() {
    const modal = document.getElementById('confirm-new-journey-modal');
    if (modal) {
        modal.classList.add('hidden');
        modal.style.display = 'none';
    }
}
window.closeConfirmNewJourneyModal = closeConfirmNewJourneyModal;

window.validateConfirmNewJourney = function() {
    const input = document.getElementById('confirm-new-journey-input').value.trim().toUpperCase();
    const btn = document.getElementById('confirm-new-journey-btn');
    if (input === 'NEW') {
        btn.disabled = false;
        btn.classList.remove('bg-rose-500/50', 'cursor-not-allowed');
        btn.classList.add('bg-rose-500', 'hover:bg-rose-600', 'shadow-lg', 'shadow-rose-500/30', 'cursor-pointer');
    } else {
        btn.disabled = true;
        btn.classList.remove('bg-rose-500', 'hover:bg-rose-600', 'shadow-lg', 'shadow-rose-500/30', 'cursor-pointer');
        btn.classList.add('bg-rose-500/50', 'cursor-not-allowed');
    }
}

window.proceedToNewJourney = function() {
    closeConfirmNewJourneyModal();
    if (typeof window.restartJourney === 'function') {
        window.restartJourney();
    } else {
        document.getElementById('onboarding-modal').classList.remove('hidden');
        document.getElementById('profile-lookup-panel').classList.add('hidden');
        document.getElementById('create-id-panel').classList.add('hidden');
        document.getElementById('medical-disclaimer-panel').classList.remove('hidden');
    }
}

// -----------------------------------------------------------------------------
// STRUCTURED RACE RESULTS MODAL (AUTO-FILL + GPX FIRST-DISTANCE TRIM)
// -----------------------------------------------------------------------------
window.__yfRaceGpxParsed = null;
window.__yfRaceGpxTrimActive = true;
window.__yfRaceGpxTargetInfo = null;
window.selectedVictoryLapWeeks = 1;

function parsePaceStringToSeconds(paceStr) {
    if (!paceStr || typeof paceStr !== 'string') return null;
    const m = paceStr.match(/(\d+):(\d{2})/);
    if (!m) return null;
    return parseInt(m[1], 10) * 60 + parseInt(m[2], 10);
}

window.openRaceResultsModal = function () {
    const modal = document.getElementById('race-results-modal');
    if (!modal || !userProfileData) return;

    window.__yfRaceGpxParsed = null;
    window.__yfRaceGpxTrimActive = true;

    const raceInfo = typeof getStandardRaceDistanceInfo === 'function'
        ? getStandardRaceDistanceInfo(userProfileData)
        : { label: '5K', miles: 3.11, meters: 5000, showHours: false, defaultVictoryWeeks: 1 };
    window.__yfRaceGpxTargetInfo = raceInfo;

    const subEl = document.getElementById('race-results-subtitle');
    if (subEl) subEl.innerText = `Log your ${raceInfo.label} finish to store your race and view progression`;

    const titleEl = document.getElementById('race-results-title');
    if (titleEl) {
        const jt = (userProfileData.journeyTitle || '').trim();
        titleEl.value = jt && /race|5k|10k|half|marathon|trot/i.test(jt) ? jt : `${raceInfo.label} Race`;
    }

    const distEl = document.getElementById('race-results-distance');
    if (distEl) distEl.value = raceInfo.miles;

    const dateEl = document.getElementById('race-results-date');
    if (dateEl) {
        const targetDate = userProfileData.targetDate || userProfileData.dynamicGoalData?.targetDate;
        const fallbackToday = typeof formatLocalDateYYYYMMDD === 'function'
            ? formatLocalDateYYYYMMDD(typeof getAppNow === 'function' ? getAppNow() : new Date())
            : new Date().toISOString().split('T')[0];
        dateEl.value = (targetDate && /^\d{4}-\d{2}-\d{2}$/.test(targetDate)) ? targetDate : fallbackToday;
    }

    const hrsEl = document.getElementById('race-results-hrs');
    const minsEl = document.getElementById('race-results-mins');
    const secsEl = document.getElementById('race-results-secs');
    const hrEl = document.getElementById('race-results-hr');
    const notesEl = document.getElementById('race-results-notes');
    const gpxInput = document.getElementById('race-results-gpx-input');
    const gpxStatus = document.getElementById('race-results-gpx-status');
    const warnEl = document.getElementById('race-results-warn');

    if (hrsEl) hrsEl.value = '';
    if (minsEl) minsEl.value = '';
    if (secsEl) secsEl.value = '';
    if (hrEl) hrEl.value = '';
    if (notesEl) notesEl.value = '';
    if (gpxInput) gpxInput.value = '';
    if (gpxStatus) {
        gpxStatus.classList.add('hidden');
        gpxStatus.innerHTML = '';
    }
    if (warnEl) warnEl.classList.add('hidden');

    updateRaceResultsLivePace();
    modal.classList.remove('hidden');
    modal.classList.add('flex');
};

window.closeRaceResultsModal = function () {
    const modal = document.getElementById('race-results-modal');
    if (modal) {
        modal.classList.add('hidden');
        modal.classList.remove('flex');
    }
};

window.updateRaceResultsLivePace = function () {
    const dist = parseFloat(document.getElementById('race-results-distance')?.value);
    const hrs = parseInt(document.getElementById('race-results-hrs')?.value || '0', 10) || 0;
    const mins = parseInt(document.getElementById('race-results-mins')?.value || '0', 10) || 0;
    const secs = parseInt(document.getElementById('race-results-secs')?.value || '0', 10) || 0;
    const paceEl = document.getElementById('race-results-live-pace');
    if (!paceEl) return;

    const totalSecs = (hrs * 3600) + (mins * 60) + secs;
    if (dist > 0 && totalSecs > 0) {
        const paceDec = (totalSecs / 60) / dist;
        let pm = Math.floor(paceDec);
        let ps = Math.round((paceDec - pm) * 60);
        if (ps >= 60) { pm += 1; ps = 0; }
        paceEl.innerText = `Avg Pace: ${pm}:${ps < 10 ? '0' + ps : ps} /mi`;
    } else {
        paceEl.innerText = '';
    }
};

function applyRaceGpxDataToForm(useTrimmed) {
    const parsed = window.__yfRaceGpxParsed;
    const raceInfo = window.__yfRaceGpxTargetInfo || { label: '5K', miles: 3.11, meters: 5000 };
    const statusEl = document.getElementById('race-results-gpx-status');
    if (!parsed) return;

    const hasTrim = Boolean(parsed.trimmed);
    const activeTrim = Boolean(useTrimmed && hasTrim);
    window.__yfRaceGpxTrimActive = activeTrim;
    const stats = activeTrim ? parsed.trimmed : parsed;

    const distEl = document.getElementById('race-results-distance');
    const hrsEl = document.getElementById('race-results-hrs');
    const minsEl = document.getElementById('race-results-mins');
    const secsEl = document.getElementById('race-results-secs');
    const hrEl = document.getElementById('race-results-hr');
    const dateEl = document.getElementById('race-results-date');

    if (distEl && stats.distance) distEl.value = stats.distance;
    if (stats.duration > 0) {
        const total = Math.round(stats.duration);
        const h = Math.floor(total / 3600);
        const m = Math.floor((total % 3600) / 60);
        const s = total % 60;
        if (hrsEl) hrsEl.value = h > 0 ? h : '';
        if (minsEl) minsEl.value = m;
        if (secsEl) secsEl.value = s < 10 ? '0' + s : s;
    }
    if (hrEl && stats.avgHeartRate) hrEl.value = Math.round(stats.avgHeartRate);
    if (dateEl && parsed.activityDate) dateEl.value = parsed.activityDate;

    updateRaceResultsLivePace();

    if (statusEl) {
        const fullTime = typeof formatFinishTimeSeconds === 'function' ? formatFinishTimeSeconds(parsed.duration) : `${Math.round(parsed.duration / 60)}m`;
        const trimTime = hasTrim && typeof formatFinishTimeSeconds === 'function' ? formatFinishTimeSeconds(parsed.trimmed.duration) : '';
        if (hasTrim) {
            statusEl.innerHTML = activeTrim
                ? `<div class="flex items-center justify-between gap-2 flex-wrap">
                       <span class="text-emerald-300 font-bold"><i class="fa-solid fa-scissors mr-1"></i>Trimmed to first ${raceInfo.label} (${parsed.trimmed.distance} mi • ${trimTime})</span>
                       <button type="button" onclick="toggleRaceGpxTrimMode()" class="text-[10px] font-bold text-indigo-300 hover:text-white underline cursor-pointer shrink-0">Use full ${parsed.distance} mi</button>
                   </div>`
                : `<div class="flex items-center justify-between gap-2 flex-wrap">
                       <span class="text-indigo-300 font-bold"><i class="fa-solid fa-circle-check mr-1"></i>Using full GPX (${parsed.distance} mi • ${fullTime})</span>
                       <button type="button" onclick="toggleRaceGpxTrimMode()" class="text-[10px] font-bold text-emerald-300 hover:text-white underline cursor-pointer shrink-0">Trim to first ${raceInfo.label}</button>
                   </div>`;
        } else {
            statusEl.innerHTML = `<span class="text-emerald-300 font-bold"><i class="fa-solid fa-circle-check mr-1"></i>Parsed ${parsed.fileName} (${parsed.distance} mi • ${fullTime})</span>`;
        }
        statusEl.classList.remove('hidden');
    }
}

window.toggleRaceGpxTrimMode = function () {
    applyRaceGpxDataToForm(!window.__yfRaceGpxTrimActive);
};

window.handleRaceResultsGpxUpload = async function (input) {
    const statusEl = document.getElementById('race-results-gpx-status');
    if (!input.files || input.files.length === 0) return;
    const file = input.files[0];

    if (statusEl) {
        statusEl.innerHTML = `<span class="text-amber-300 italic animate-pulse">Parsing ${file.name}...</span>`;
        statusEl.classList.remove('hidden');
    }

    try {
        const raceInfo = window.__yfRaceGpxTargetInfo || (typeof getStandardRaceDistanceInfo === 'function'
            ? getStandardRaceDistanceInfo(userProfileData)
            : { label: '5K', miles: 3.11, meters: 5000 });
        const parsed = await parseWorkoutFile(file, { trimToMeters: raceInfo.meters });
        window.__yfRaceGpxParsed = parsed;
        applyRaceGpxDataToForm(Boolean(parsed.trimmed));
    } catch (err) {
        console.error('Race GPX parse error:', err);
        if (statusEl) {
            statusEl.innerHTML = `<span class="text-rose-400 font-bold">Could not parse file: ${err.message}</span>`;
            statusEl.classList.remove('hidden');
        }
    }
};

window.saveRaceResultsAndGraduate = async function () {
    const warnEl = document.getElementById('race-results-warn');
    const saveBtn = document.getElementById('race-results-save-btn');
    if (!userId || !db || !userProfileData) return;

    const raceInfo = window.__yfRaceGpxTargetInfo || (typeof getStandardRaceDistanceInfo === 'function'
        ? getStandardRaceDistanceInfo(userProfileData)
        : { label: '5K', miles: 3.11, meters: 5000 });

    const title = (document.getElementById('race-results-title')?.value || '').trim() || `${raceInfo.label} Race`;
    const dist = parseFloat(document.getElementById('race-results-distance')?.value);
    const dateVal = document.getElementById('race-results-date')?.value || (typeof formatLocalDateYYYYMMDD === 'function'
        ? formatLocalDateYYYYMMDD(typeof getAppNow === 'function' ? getAppNow() : new Date())
        : new Date().toISOString().split('T')[0]);
    const hrs = parseInt(document.getElementById('race-results-hrs')?.value || '0', 10) || 0;
    const mins = parseInt(document.getElementById('race-results-mins')?.value || '0', 10) || 0;
    const secs = parseInt(document.getElementById('race-results-secs')?.value || '0', 10) || 0;
    const avgHr = parseInt(document.getElementById('race-results-hr')?.value || '', 10) || null;
    const notes = (document.getElementById('race-results-notes')?.value || '').trim() || null;

    const totalSecs = (hrs * 3600) + (mins * 60) + secs;
    if (!dist || isNaN(dist) || dist <= 0 || totalSecs <= 0) {
        if (warnEl) {
            warnEl.innerText = 'Please enter your race distance and finish time (or upload a GPX file).';
            warnEl.classList.remove('hidden');
        }
        return;
    }
    if (warnEl) warnEl.classList.add('hidden');

    const paceDec = (totalSecs / 60) / dist;
    let pm = Math.floor(paceDec);
    let ps = Math.round((paceDec - pm) * 60);
    if (ps >= 60) { pm += 1; ps = 0; }
    const paceStr = `${pm}:${ps < 10 ? '0' + ps : ps}`;
    const finishTimeFormatted = typeof formatFinishTimeSeconds === 'function'
        ? formatFinishTimeSeconds(totalSecs)
        : (hrs > 0 ? `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}` : `${mins}:${String(secs).padStart(2, '0')}`);

    const parsedGpx = window.__yfRaceGpxParsed;
    const activeGpxStats = parsedGpx ? (window.__yfRaceGpxTrimActive && parsedGpx.trimmed ? parsedGpx.trimmed : parsedGpx) : null;
    const uploadedSummary = parsedGpx ? {
        fileName: parsedGpx.fileName,
        format: parsedGpx.format,
        distance: activeGpxStats.distance,
        totalDistanceMeters: activeGpxStats.totalDistanceMeters || Math.round(dist * 1609.344),
        duration: activeGpxStats.duration,
        pace: activeGpxStats.pace,
        avgPace: activeGpxStats.pace,
        avgHeartRate: activeGpxStats.avgHeartRate || avgHr,
        maxHeartRate: activeGpxStats.maxHeartRate || null,
        avgCadence: activeGpxStats.avgCadence || null,
        elevationGain: activeGpxStats.elevationGain != null ? activeGpxStats.elevationGain : null,
        elevationLoss: activeGpxStats.elevationLoss != null ? activeGpxStats.elevationLoss : null,
        splits: Array.isArray(activeGpxStats.splits) ? activeGpxStats.splits : [],
        pacingSummary: activeGpxStats.pacingSummary || null,
        startLat: parsedGpx.startLat != null ? parsedGpx.startLat : null,
        startLon: parsedGpx.startLon != null ? parsedGpx.startLon : null,
        startLocalTime: parsedGpx.startLocalTime || null,
        startTimestamp: parsedGpx.startTimestamp || null,
        trimmedToRaceDistance: Boolean(window.__yfRaceGpxTrimActive && parsedGpx.trimmed),
        fullGpxDistance: parsedGpx.distance,
        uploadedAt: new Date().toISOString()
    } : null;

    const raceDocId = `race_${dateVal.replace(/-/g, '')}_${Date.now().toString(36)}`;
    const raceDoc = {
        id: raceDocId,
        journeyId: userProfileData.currentJourneyId || null,
        workoutTitle: title,
        type: 'race',
        actualActivityType: 'race',
        workoutCategory: 'race',
        isRaceDay: true,
        isBenchmark: true,
        completed: true,
        dateExecuted: dateVal,
        raceDistanceLabel: raceInfo.label,
        targetDistance: raceInfo.miles,
        actualLoggedDistance: parseFloat(dist.toFixed(2)),
        actualLoggedDuration: parseFloat((totalSecs / 60).toFixed(2)),
        raceFinishSeconds: totalSecs,
        raceFinishTimeFormatted: finishTimeFormatted,
        actualLoggedPace: paceStr,
        actualHeartRate: avgHr,
        effortZone: 5,
        rpeScore: 5,
        userWorkoutNotes: notes,
        trimmedToRaceDistance: Boolean(uploadedSummary && uploadedSummary.trimmedToRaceDistance),
        ...(uploadedSummary ? { uploadedWorkoutFile: uploadedSummary } : {})
    };

    const origBtn = saveBtn ? saveBtn.innerHTML : '';
    if (saveBtn) {
        saveBtn.disabled = true;
        saveBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Saving Race...';
    }

    try {
        const userDocRef = db.collection('users').doc(userId);
        await userDocRef.collection('history').doc(raceDocId).set(raceDoc);

        // If an uncompleted Race Day exists in active_phase, mark it done too
        if (Array.isArray(activePhaseWorkouts)) {
            const activeRace = activePhaseWorkouts.find(w => w.isRaceDay && !w.completed);
            if (activeRace) {
                await userDocRef.collection('active_phase').doc(activeRace.id).update({
                    completed: true,
                    type: 'race',
                    actualActivityType: 'race',
                    dateExecuted: dateVal,
                    actualLoggedDistance: raceDoc.actualLoggedDistance,
                    actualLoggedDuration: raceDoc.actualLoggedDuration,
                    raceFinishTimeFormatted: finishTimeFormatted,
                    actualLoggedPace: paceStr,
                    actualHeartRate: avgHr,
                    effortZone: 5,
                    userWorkoutNotes: notes
                });
            }
        }

        const preRaceEstimated5k = (typeof getCurrentAbilityRacePace === 'function'
            ? getCurrentAbilityRacePace(userProfileData)
            : null) || userProfileData.currentEstimated5k || userProfileData.baseline5k || null;

        const raceResultSummary = {
            raceActivityId: raceDocId,
            journeyId: userProfileData.currentJourneyId || null,
            workoutTitle: title,
            raceDistanceLabel: raceInfo.label,
            distanceMiles: raceDoc.actualLoggedDistance,
            finishTimeFormatted: finishTimeFormatted,
            finishSeconds: totalSecs,
            pace: paceStr,
            preRaceEstimated5k: preRaceEstimated5k,
            dateExecuted: dateVal,
            avgHeartRate: avgHr || (uploadedSummary ? uploadedSummary.avgHeartRate : null),
            maxHeartRate: uploadedSummary ? uploadedSummary.maxHeartRate : null,
            avgCadence: uploadedSummary ? uploadedSummary.avgCadence : null,
            elevationGain: uploadedSummary ? uploadedSummary.elevationGain : null,
            elevationLoss: uploadedSummary ? uploadedSummary.elevationLoss : null,
            splits: uploadedSummary ? uploadedSummary.splits : [],
            pacingSummary: uploadedSummary ? uploadedSummary.pacingSummary : null,
            startLat: uploadedSummary ? uploadedSummary.startLat : null,
            startLon: uploadedSummary ? uploadedSummary.startLon : null,
            startLocalTime: uploadedSummary ? uploadedSummary.startLocalTime : null,
            startTimestamp: uploadedSummary ? uploadedSummary.startTimestamp : null,
            notes: notes,
            trimmedToRaceDistance: raceDoc.trimmedToRaceDistance,
            journeyStartDate: userProfileData.journeyStartDate || null
        };

        const profilePatch = {
            lastLoggedRaceResult: raceResultSummary,
            currentEstimated5k: paceStr,
            raceSkippedForCurrentJourney: firebase.firestore.FieldValue.delete()
        };

        // If this journey was already archived in historicalJourneys without a race, enrich that Trophy Case entry too
        if (Array.isArray(userProfileData.historicalJourneys) && userProfileData.historicalJourneys.length > 0) {
            const updatedHistory = [...userProfileData.historicalJourneys];
            const idx = updatedHistory.findIndex(h =>
                h.journeyStartDate === (userProfileData.journeyStartDate || null) &&
                h.journeyTitle === (userProfileData.journeyTitle || 'Your Flow Journey')
            );
            if (idx !== -1) {
                updatedHistory[idx] = {
                    ...updatedHistory[idx],
                    wrappedWithoutRace: false,
                    endingPace: paceStr,
                    raceActivityId: raceDocId,
                    raceDistanceLabel: raceInfo.label,
                    raceFinishTime: finishTimeFormatted,
                    racePace: paceStr,
                    raceDate: dateVal
                };
                profilePatch.historicalJourneys = updatedHistory;
                userProfileData.historicalJourneys = updatedHistory;
            }
        }

        await userDocRef.update(profilePatch);
        userProfileData.lastLoggedRaceResult = raceResultSummary;
        userProfileData.currentEstimated5k = paceStr;
        delete userProfileData.raceSkippedForCurrentJourney;

        if (typeof cachedHistoryWorkouts !== 'undefined' && Array.isArray(cachedHistoryWorkouts)) {
            cachedHistoryWorkouts.push(raceDoc);
        }

        closeRaceResultsModal();
        await openJourneyGraduationModal({ raceResult: raceResultSummary, racePaceLogged: paceStr });
    } catch (err) {
        console.error('Failed to save race result:', err);
        if (warnEl) {
            warnEl.innerText = 'Could not save race result: ' + (err.message || 'Unknown error');
            warnEl.classList.remove('hidden');
        }
    } finally {
        if (saveBtn) {
            saveBtn.disabled = false;
            saveBtn.innerHTML = origBtn;
        }
    }
};

window.skipRaceAndViewSummary = function () {
    closeRaceResultsModal();
    if (typeof closeRaceRescheduleModal === 'function') closeRaceRescheduleModal();
    openJourneyGraduationModal({ wrappedWithoutRace: true });
};

window.selectVictoryLapWeeks = function (wks, ev) {
    if (ev) ev.stopPropagation();
    window.selectedVictoryLapWeeks = wks;
    [1, 2, 3].forEach(n => {
        const btn = document.getElementById(`vl-wk-pill-${n}`);
        if (!btn) return;
        btn.className = n === wks
            ? 'px-2 py-0.5 rounded-md bg-emerald-500 text-slate-950 font-black text-[10px] cursor-pointer transition-all'
            : 'px-2 py-0.5 rounded-md bg-slate-900 text-slate-300 hover:text-white border border-slate-700 font-bold text-[10px] cursor-pointer transition-all';
    });
    const titleEl = document.getElementById('vl-card-title');
    if (titleEl) titleEl.innerText = `${wks}-Week Victory Lap`;
};

// -----------------------------------------------------------------------------
// END-OF-GOAL GRADUATION SUMMARY, RACE ANALYZER, TROPHY CASE & 3-PATH TRANSITION
// -----------------------------------------------------------------------------
window.selectedRaceFeelingChip = null;
window.__yfGradActiveRace = null;
window.__yfGradWeatherSnapshot = null;

function gradEscapeHtml(str) {
    return String(str == null ? '' : str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function gradWmoCodeToCondition(code) {
    const c = Number(code);
    if (c === 0) return 'Clear';
    if (c === 1) return 'Mostly Clear';
    if (c === 2) return 'Partly Cloudy';
    if (c === 3) return 'Overcast';
    if (c === 45 || c === 48) return 'Fog';
    if (c >= 51 && c <= 55) return 'Drizzle';
    if (c === 56 || c === 57) return 'Freezing Drizzle';
    if (c === 61) return 'Light Rain';
    if (c === 63) return 'Rain';
    if (c === 65) return 'Heavy Rain';
    if (c === 66 || c === 67) return 'Freezing Rain';
    if (c >= 71 && c <= 77) return 'Snow';
    if (c >= 80 && c <= 82) return 'Showers';
    if (c >= 85 && c <= 86) return 'Snow Showers';
    if (c >= 95) return 'Thunderstorm';
    return 'Mixed Conditions';
}

function gradWindDegToCompass(deg) {
    if (typeof deg !== 'number' || isNaN(deg)) return '';
    const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
    return dirs[Math.round(((deg % 360) / 45)) % 8];
}

function formatPaceDeltaLabel(deltaSec) {
    const abs = Math.abs(Math.round(deltaSec || 0));
    if (abs >= 60) {
        return `${Math.floor(abs / 60)}m ${abs % 60}s/mi`;
    }
    return `${abs}s/mi`;
}

async function fetchRaceDayWeatherSnapshot(raceRes, profile) {
    if (!raceRes || !raceRes.dateExecuted || !/^\d{4}-\d{2}-\d{2}$/.test(String(raceRes.dateExecuted))) {
        return null;
    }

    const raceDate = String(raceRes.dateExecuted);
    const startTimeStr = raceRes.startLocalTime || (profile && profile.raceStartTime) || '08:00';
    let lat = raceRes.startLat != null ? parseFloat(raceRes.startLat) : null;
    let lon = raceRes.startLon != null ? parseFloat(raceRes.startLon) : null;
    let locationLabel = '';

    // Fallback to profile zip code / city if GPX coordinates weren't attached
    if ((lat === null || lon === null || isNaN(lat) || isNaN(lon)) && profile && profile.raceZipCode) {
        const rawLoc = String(profile.raceZipCode).trim();
        try {
            if (/^\d{5}$/.test(rawLoc)) {
                const zRes = await fetch(`https://api.zippopotam.us/us/${rawLoc}`);
                if (zRes.ok) {
                    const zData = await zRes.json();
                    const place = zData.places && zData.places[0];
                    if (place) {
                        lat = parseFloat(place.latitude);
                        lon = parseFloat(place.longitude);
                        locationLabel = `${place['place name']}, ${place['state abbreviation']}`;
                    }
                }
            }
            if ((lat === null || lon === null || isNaN(lat) || isNaN(lon)) && rawLoc) {
                const gRes = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(rawLoc)}&count=1&language=en&format=json`);
                if (gRes.ok) {
                    const gData = await gRes.json();
                    const hit = gData.results && gData.results[0];
                    if (hit) {
                        lat = hit.latitude;
                        lon = hit.longitude;
                        locationLabel = [hit.name, hit.admin1].filter(Boolean).join(', ');
                    }
                }
            }
        } catch (geoErr) {
            console.warn('Race weather geocode skipped:', geoErr);
        }
    }

    if (lat === null || lon === null || isNaN(lat) || isNaN(lon)) {
        return null;
    }

    const [ry, rm, rd] = raceDate.split('-').map(Number);
    const raceUtc = Date.UTC(ry, rm - 1, rd);
    const now = new Date();
    const todayUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
    const diffDays = Math.round((raceUtc - todayUtc) / 86400000);
    if (diffDays > 15) return null;

    const baseHost = diffDays < -5
        ? 'https://archive-api.open-meteo.com/v1/archive'
        : 'https://api.open-meteo.com/v1/forecast';

    const url = `${baseHost}?latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}` +
        `&hourly=temperature_2m,apparent_temperature,relative_humidity_2m,precipitation,weather_code,wind_speed_10m,wind_direction_10m` +
        `&temperature_unit=fahrenheit&wind_speed_unit=mph&precipitation_unit=inch&timezone=auto` +
        `&start_date=${raceDate}&end_date=${raceDate}`;

    try {
        const resp = await fetch(url);
        if (!resp.ok) return null;
        const data = await resp.json();
        const h = data && data.hourly;
        if (!h || !Array.isArray(h.time) || h.time.length === 0) return null;

        const m = String(startTimeStr).match(/^(\d{1,2}):(\d{2})/);
        const startHour = m ? Math.max(0, Math.min(23, parseInt(m[1], 10))) : 8;
        const startMin = m ? Math.max(0, Math.min(59, parseInt(m[2], 10))) : 0;
        const h0 = Math.min(h.time.length - 1, startHour);
        const h1 = Math.min(h.time.length - 1, h0 + 1);
        const frac = startMin / 60;
        const lerp = (arr) => {
            if (!Array.isArray(arr)) return null;
            const v0 = Number(arr[h0]);
            const v1 = Number(arr[h1]);
            if (isNaN(v0)) return null;
            if (isNaN(v1)) return v0;
            return v0 + (v1 - v0) * frac;
        };
        const nearIdx = frac < 0.5 ? h0 : h1;
        const tempF = Math.round(lerp(h.temperature_2m));
        const feelsLikeF = Math.round(lerp(h.apparent_temperature));
        const humidity = Math.round(lerp(h.relative_humidity_2m));
        const windMph = Math.round(lerp(h.wind_speed_10m));
        const windDir = gradWindDegToCompass(Number(h.wind_direction_10m && h.wind_direction_10m[nearIdx]));
        const precipIn = parseFloat((lerp(h.precipitation) || 0).toFixed(2));
        const condition = gradWmoCodeToCondition(h.weather_code && h.weather_code[nearIdx]);

        const feelsPart = Math.abs(tempF - feelsLikeF) >= 3 ? ` (Feels ${feelsLikeF}°F)` : '';
        const windPart = windMph > 0 ? `${windMph} mph${windDir ? ' ' + windDir : ''} wind` : 'Calm wind';
        const summaryText = `${tempF}°F${feelsPart} • ${humidity}% Humidity • ${windPart} • ${condition}`;

        return {
            available: true,
            source: diffDays < -5 ? 'archive' : 'forecast',
            raceDate,
            startTime: startTimeStr,
            locationLabel,
            tempF,
            feelsLikeF,
            humidity,
            windMph,
            windDir,
            precipIn,
            condition,
            summaryText
        };
    } catch (err) {
        console.warn('Race weather fetch warning:', err);
        return null;
    }
}

function buildPaceProgressionHtml({ startPace, endPace, goalPace, hasRace }) {
    const startSec = typeof parsePaceStringToSeconds === 'function' ? parsePaceStringToSeconds(startPace) : null;
    const endSec = typeof parsePaceStringToSeconds === 'function' ? parsePaceStringToSeconds(endPace) : null;
    const goalSec = typeof parsePaceStringToSeconds === 'function' ? parsePaceStringToSeconds(goalPace) : null;

    if (!endSec) return '';

    const paceGainSec = (startSec && endSec < startSec) ? (startSec - endSec) : 0;
    const hasFasterGoal = Boolean(startSec && goalSec && goalSec < startSec);
    const progressRatio = hasFasterGoal ? ((startSec - endSec) / (startSec - goalSec)) : null;

    const endLabel = hasRace ? 'Race Pace' : 'Current Pace';

    // Case 1: Beat or Hit Goal (>= 100%)
    if (progressRatio !== null && progressRatio >= 1.0) {
        const gainText = paceGainSec >= 3 ? `-${formatPaceDeltaLabel(paceGainSec)}` : 'Goal Matched';
        const beatBySec = Math.max(0, goalSec - endSec);
        const goalMarkerPct = beatBySec > 2 ? Math.max(62, Math.min(86, Math.round(((startSec - goalSec) / Math.max(1, startSec - endSec)) * 100))) : 100;

        return `
            <div class="space-y-2.5">
                <div class="flex items-end justify-between gap-3">
                    <div>
                        <span class="block text-[10px] font-semibold uppercase tracking-wider text-slate-500">Day 1</span>
                        <span class="block text-xl sm:text-2xl font-mono font-bold text-slate-400 tabular-nums leading-tight">${startPace}</span>
                    </div>
                    <div class="text-center pb-0.5">
                        <span class="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-amber-500/15 border border-amber-400/40 text-amber-300 font-mono font-black text-lg sm:text-2xl tabular-nums leading-none">
                            <i class="fa-solid fa-check text-xs"></i> ${gainText}
                        </span>
                    </div>
                    <div class="text-right">
                        <span class="block text-[10px] font-semibold uppercase tracking-wider text-amber-400">${endLabel}</span>
                        <span class="block text-2xl sm:text-3xl font-mono font-black text-white tabular-nums leading-tight">${endPace}<span class="text-xs font-sans font-semibold text-slate-400"> /mi</span></span>
                    </div>
                </div>

                <div class="relative pt-1 pb-4">
                    <div class="h-2.5 w-full rounded-full bg-slate-800/90 overflow-hidden">
                        <div class="h-full w-full rounded-full bg-gradient-to-r from-emerald-500 via-emerald-400 to-amber-400"></div>
                    </div>
                    ${beatBySec > 2 ? `
                    <div class="absolute top-0 -translate-x-1/2 flex flex-col items-center" style="left: ${goalMarkerPct}%">
                        <div class="w-0.5 h-4 bg-amber-300 rounded-full"></div>
                        <span class="mt-0.5 text-[10px] font-mono font-bold text-amber-300 whitespace-nowrap">Goal ${goalPace} Hit</span>
                    </div>` : `
                    <div class="flex justify-center mt-1">
                        <span class="text-[11px] font-mono font-semibold text-amber-300/90">Goal ${goalPace} /mi achieved</span>
                    </div>`}
                </div>
            </div>
        `;
    }

    // Case 2: Within Striking Distance of Goal (75% - 99%)
    if (progressRatio !== null && progressRatio >= 0.75 && progressRatio < 1.0) {
        const fillPct = Math.max(75, Math.min(91, Math.round(progressRatio * 100)));
        const shySec = Math.max(1, endSec - goalSec);
        const gainText = paceGainSec >= 3 ? `-${formatPaceDeltaLabel(paceGainSec)}` : '';

        return `
            <div class="space-y-2.5">
                ${gainText ? `
                <div class="flex justify-center">
                    <span class="inline-flex items-baseline gap-1 px-3 py-1 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 font-mono font-black text-lg sm:text-2xl tabular-nums leading-none">
                        ${gainText}<span class="text-[11px] font-sans font-bold text-emerald-300/80">faster</span>
                    </span>
                </div>` : ''}

                <div class="flex items-end justify-between gap-2">
                    <div>
                        <span class="block text-[10px] font-semibold uppercase tracking-wider text-slate-500">Day 1</span>
                        <span class="block text-lg sm:text-xl font-mono font-bold text-slate-400 tabular-nums leading-tight">${startPace}</span>
                    </div>
                    <div class="text-center">
                        <span class="block text-[10px] font-semibold uppercase tracking-wider text-emerald-400">${endLabel}</span>
                        <span class="block text-2xl sm:text-3xl font-mono font-black text-white tabular-nums leading-tight">${endPace}<span class="text-xs font-sans font-semibold text-slate-400"> /mi</span></span>
                    </div>
                    <div class="text-right">
                        <span class="block text-[10px] font-semibold uppercase tracking-wider text-slate-400">Goal</span>
                        <span class="block text-lg sm:text-xl font-mono font-bold text-slate-300 tabular-nums leading-tight">${goalPace}</span>
                    </div>
                </div>

                <div class="relative pt-1 pb-1">
                    <div class="h-2.5 w-full rounded-full bg-slate-800/90 relative overflow-hidden">
                        <div class="h-full rounded-full bg-gradient-to-r from-emerald-600 to-emerald-400" style="width: ${fillPct}%"></div>
                    </div>
                    <div class="absolute top-0 -translate-x-1/2 w-4 h-4 rounded-full bg-emerald-400 border-2 border-slate-950 shadow-md shadow-emerald-500/40" style="left: ${fillPct}%"></div>
                    <div class="absolute top-0.5 right-0 w-3 h-3 rounded-full bg-slate-950 border-2 border-slate-400"></div>
                </div>

                <p class="text-[11px] text-slate-300 text-center">
                    Only <span class="font-mono font-bold text-emerald-300">${formatPaceDeltaLabel(shySec)}</span> from your <span class="font-mono font-semibold text-white">${goalPace}</span> goal &mdash; right in range for your next Flow.
                </p>
            </div>
        `;
    }

    // Case 3: < 75% to Goal OR No Goal Set — hide Goal pin completely (Guilt-Free!)
    if (startSec && paceGainSec >= 5) {
        return `
            <div class="grid grid-cols-[auto_1fr_auto] items-end gap-3 sm:gap-5 pt-1">
                <div>
                    <span class="block text-[10px] font-semibold uppercase tracking-wider text-slate-500">Day 1</span>
                    <span class="block text-xl sm:text-2xl font-mono font-bold text-slate-400 tabular-nums leading-tight">${startPace}</span>
                </div>
                <div class="flex flex-col items-center gap-2 pb-1.5">
                    <span class="inline-flex items-baseline gap-1 px-3 py-1 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 font-mono font-black text-xl sm:text-2xl tabular-nums leading-none whitespace-nowrap">
                        -${formatPaceDeltaLabel(paceGainSec)}<span class="text-[11px] font-sans font-bold text-emerald-300/80 hidden sm:inline">faster</span>
                    </span>
                    <div class="w-full flex items-center gap-1">
                        <div class="w-2 h-2 rounded-full bg-slate-500 shrink-0"></div>
                        <div class="h-1.5 flex-1 rounded-full bg-gradient-to-r from-slate-600 via-emerald-500 to-emerald-400"></div>
                        <i class="fa-solid fa-caret-right text-emerald-400 text-sm -ml-1.5 shrink-0"></i>
                    </div>
                </div>
                <div class="text-right">
                    <span class="block text-[10px] font-semibold uppercase tracking-wider text-emerald-400">${endLabel}</span>
                    <span class="block text-2xl sm:text-3xl font-mono font-black text-white tabular-nums leading-tight">${endPace}<span class="text-xs font-sans font-semibold text-slate-400"> /mi</span></span>
                </div>
            </div>
        `;
    }

    // Case 4: Steady / No pace drop (hills, heat, or health build) — clean single-focus pace without negative deltas
    return `
        <div class="flex items-center justify-between gap-3">
            <div>
                <span class="block text-[10px] font-bold uppercase tracking-widest text-slate-400">${endLabel}</span>
                <span class="block text-2xl font-mono font-black text-white tabular-nums">${endPace}<span class="text-xs font-sans font-semibold text-slate-400"> /mi</span></span>
            </div>
            ${startPace ? `
            <div class="text-right">
                <span class="block text-[10px] font-semibold uppercase tracking-wider text-slate-500">Day 1 Baseline</span>
                <span class="block text-sm font-mono font-bold text-slate-400 tabular-nums">${startPace} /mi</span>
            </div>` : ''}
        </div>
    `;
}

function buildRaceSplitsHtml(splits, pacingSummary) {
    if (!Array.isArray(splits) || splits.length === 0) return '';

    const fullSplits = splits.filter(s => !s.isPartial);
    const refSplits = fullSplits.length > 0 ? fullSplits : splits;
    const minSec = Math.min(...refSplits.map(s => s.paceSeconds));
    const maxSec = Math.max(...refSplits.map(s => s.paceSeconds));
    const spread = Math.max(1, maxSec - minSec);
    const hasEle = splits.some(s => s.netElevationFt !== 0 || s.elevationGainFt > 0);
    const hasHr = splits.some(s => s.avgHeartRate != null);

    return `
        <div class="space-y-1.5 pt-2">
            <div class="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-slate-500 px-1">
                <span>Mile Splits</span>
                <span>${hasEle && hasHr ? 'Pace / Elev / HR' : (hasEle ? 'Pace / Elev' : (hasHr ? 'Pace / HR' : 'Pace'))}</span>
            </div>
            <div class="space-y-1.5">
                ${splits.map(s => {
                    // Faster pace = longer, brighter emerald bar so your strongest miles stand out visually
                    const normFast = spread > 2 ? (maxSec - s.paceSeconds) / spread : 0.7;
                    const barPct = Math.max(42, Math.min(100, Math.round(45 + normFast * 55)));
                    const isFastest = !s.isPartial && pacingSummary && pacingSummary.fastestMile === s.mile && fullSplits.length > 1;
                    const barColor = isFastest
                        ? 'bg-emerald-400'
                        : (s.isPartial ? 'bg-slate-600/80' : 'bg-emerald-500/60');
                    const eleStr = hasEle
                        ? `<span class="w-12 text-right font-mono text-[10px] ${s.netElevationFt >= 15 ? 'text-amber-300/90' : (s.netElevationFt <= -15 ? 'text-emerald-300/80' : 'text-slate-500')}">${s.netElevationFt >= 0 ? '+' : ''}${s.netElevationFt}ft</span>`
                        : '';
                    const hrStr = hasHr
                        ? `<span class="w-12 text-right font-mono text-[10px] text-slate-400">${s.avgHeartRate ? `${s.avgHeartRate}` : '--'}</span>`
                        : '';

                    return `
                        <div class="flex items-center gap-2 text-xs px-1">
                            <span class="w-10 font-mono text-[11px] font-bold ${isFastest ? 'text-emerald-300' : 'text-slate-400'} shrink-0">${gradEscapeHtml(s.shortLabel || `M${s.mile}`)}</span>
                            <div class="flex-1 h-2 rounded-full bg-slate-900 overflow-hidden">
                                <div class="h-full rounded-full ${barColor}" style="width: ${barPct}%"></div>
                            </div>
                            <span class="w-11 text-right font-mono font-bold ${isFastest ? 'text-white' : 'text-slate-200'} tabular-nums">${gradEscapeHtml(s.pace)}</span>
                            ${eleStr}
                            ${hrStr}
                        </div>
                    `;
                }).join('')}
            </div>
        </div>
    `;
}

function buildCoachDebriefBodyHtml(debrief) {
    if (!debrief) {
        return `
            <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2.5 border-t border-slate-800/80">
                <div class="text-left">
                    <span class="block text-xs font-bold text-slate-200">Coach Race Debrief</span>
                    <span class="block text-[11px] text-slate-400">Get positive &amp; constructive feedback from your splits, effort, and race-day weather.</span>
                </div>
                <button type="button" id="grad-analyze-race-btn" onclick="runCoachRaceDebrief()"
                    class="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-emerald-500 hover:text-slate-950 border border-slate-700 hover:border-emerald-400 text-white font-bold text-xs transition-all cursor-pointer shrink-0 flex items-center justify-center gap-1.5">
                    <i class="fa-solid fa-magnifying-glass-chart"></i> Analyze My Race
                </button>
            </div>
        `;
    }

    const wentWell = Array.isArray(debrief.wentWell) ? debrief.wentWell : [];
    const forNextTime = Array.isArray(debrief.forNextTime) ? debrief.forNextTime : [];

    return `
        <div class="pt-3 border-t border-slate-800/80 space-y-3 text-left">
            <div class="flex items-start justify-between gap-2">
                <p class="text-xs sm:text-[13px] font-semibold text-white leading-snug">${gradEscapeHtml(debrief.headline || '')}</p>
                <button type="button" onclick="runCoachRaceDebrief(true)" title="Re-run Coach Debrief"
                    class="text-[10px] font-semibold text-slate-500 hover:text-slate-200 cursor-pointer shrink-0">Refresh</button>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                ${wentWell.length > 0 ? `
                <div class="p-3 rounded-xl bg-emerald-950/20 border border-emerald-500/20 space-y-1.5">
                    <span class="block text-[10px] font-bold uppercase tracking-wider text-emerald-400">What Went Well</span>
                    <ul class="space-y-1.5 text-[11px] text-slate-200 leading-relaxed">
                        ${wentWell.map(item => `<li class="flex items-start gap-1.5"><span class="text-emerald-400 mt-0.5">&bull;</span><span>${gradEscapeHtml(item)}</span></li>`).join('')}
                    </ul>
                </div>` : ''}

                ${forNextTime.length > 0 ? `
                <div class="p-3 rounded-xl bg-slate-900/90 border border-slate-800 space-y-1.5">
                    <span class="block text-[10px] font-bold uppercase tracking-wider text-amber-400">For Next Time</span>
                    <ul class="space-y-1.5 text-[11px] text-slate-300 leading-relaxed">
                        ${forNextTime.map(item => `<li class="flex items-start gap-1.5"><span class="text-amber-400 mt-0.5">&bull;</span><span>${gradEscapeHtml(item)}</span></li>`).join('')}
                    </ul>
                </div>` : ''}
            </div>

            ${debrief.nextGoalFocus ? `
            <p class="text-[11px] text-slate-400 bg-slate-900/60 border border-slate-800/80 rounded-xl px-3 py-2">
                <span class="font-bold text-slate-300">Carried into Next Goal:</span> ${gradEscapeHtml(debrief.nextGoalFocus)}
            </p>` : ''}
        </div>
    `;
}

function buildRaceAnalyzerCardHtml(raceRes) {
    if (!raceRes) return '';

    const splits = Array.isArray(raceRes.splits) ? raceRes.splits : [];
    const pacing = raceRes.pacingSummary || null;
    const weather = raceRes.weatherSnapshot || window.__yfGradWeatherSnapshot || null;
    const debrief = raceRes.raceDebrief || null;

    const strategyCls = pacing
        ? (pacing.strategyLabel === 'Negative Split'
            ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
            : (pacing.strategyLabel === 'Even Pacing'
                ? 'bg-slate-800 text-slate-200 border-slate-700'
                : 'bg-amber-500/15 text-amber-300 border-amber-500/30'))
        : '';

    const metaBits = [];
    if (raceRes.elevationGain != null && raceRes.elevationGain > 0) {
        metaBits.push(`+${Math.round(raceRes.elevationGain)} ft${raceRes.elevationLoss ? ` / -${Math.round(raceRes.elevationLoss)} ft` : ''}`);
    }
    if (raceRes.avgHeartRate) {
        metaBits.push(`${Math.round(raceRes.avgHeartRate)} bpm avg${raceRes.maxHeartRate ? ` (${Math.round(raceRes.maxHeartRate)} max)` : ''}`);
    }

    const weatherLine = weather && weather.summaryText
        ? `<span class="text-slate-300"><i class="fa-solid fa-cloud-sun text-slate-400 mr-1.5"></i>${gradEscapeHtml(weather.summaryText)}</span>`
        : `<span class="text-slate-500 italic"><i class="fa-solid fa-cloud-sun mr-1.5"></i>Checking race-day weather...</span>`;

    return `
        <div id="grad-race-analyzer-card" class="bg-slate-950/75 border border-slate-800 rounded-2xl p-4 space-y-3 text-left">
            <div class="flex items-center justify-between gap-2 flex-wrap">
                <div class="flex items-center gap-2">
                    <span class="text-[10px] font-bold uppercase tracking-widest text-slate-400">Race Breakdown</span>
                    ${pacing ? `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold border ${strategyCls}">${gradEscapeHtml(pacing.strategyLabel)}</span>` : ''}
                </div>
                ${splits.length === 0 ? `
                <label class="text-[11px] font-semibold text-emerald-400 hover:text-emerald-300 cursor-pointer flex items-center gap-1">
                    <i class="fa-solid fa-upload text-[10px]"></i> Attach GPX for splits
                    <input type="file" accept=".gpx,.tcx" class="hidden" onchange="attachGpxInGraduationModal(this)">
                </label>` : ''}
            </div>

            <div id="grad-race-weather-strip" class="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-[11px] bg-slate-900/70 border border-slate-800/80 rounded-xl px-3 py-2">
                <div id="grad-race-weather-text">${weatherLine}</div>
                ${metaBits.length > 0 ? `<span class="font-mono text-[10px] text-slate-400">${metaBits.join(' &bull; ')}</span>` : ''}
            </div>

            ${splits.length > 0 ? buildRaceSplitsHtml(splits, pacing) : ''}

            <div id="grad-coach-debrief-section">
                ${buildCoachDebriefBodyHtml(debrief)}
            </div>
        </div>
    `;
}

async function persistRaceAnalyzerData(patchFields) {
    if (!userId || !db || !userProfileData || window.__yfGradPreviewOnly) return;
    try {
        const updates = {};
        if (userProfileData.lastLoggedRaceResult) {
            userProfileData.lastLoggedRaceResult = {
                ...userProfileData.lastLoggedRaceResult,
                ...patchFields
            };
            updates.lastLoggedRaceResult = userProfileData.lastLoggedRaceResult;
        }
        if (Array.isArray(userProfileData.historicalJourneys) && userProfileData.historicalJourneys.length > 0) {
            const list = [...userProfileData.historicalJourneys];
            const curStart = userProfileData.journeyStartDate || null;
            const curTitle = userProfileData.journeyTitle || 'Your Flow Goal';
            let targetIdx = list.findIndex(h => h.journeyStartDate === curStart && h.journeyTitle === curTitle);
            if (targetIdx === -1 && userProfileData.journeyStatus === 'completed') {
                targetIdx = list.length - 1;
            }
            if (targetIdx !== -1) {
                list[targetIdx] = {
                    ...list[targetIdx],
                    ...(patchFields.weatherSnapshot ? { raceWeatherSummary: patchFields.weatherSnapshot.summaryText } : {}),
                    ...(patchFields.raceDebrief ? { raceDebrief: patchFields.raceDebrief } : {})
                };
                userProfileData.historicalJourneys = list;
                updates.historicalJourneys = list;
            }
        }
        if (Object.keys(updates).length > 0) {
            await db.collection('users').doc(userId).update(updates);
        }
        const actId = window.__yfGradActiveRace && window.__yfGradActiveRace.raceActivityId;
        if (actId) {
            const docPatch = {};
            if (patchFields.weatherSnapshot) docPatch.weatherSnapshot = patchFields.weatherSnapshot;
            if (patchFields.raceDebrief) docPatch.raceDebrief = patchFields.raceDebrief;
            if (Array.isArray(patchFields.splits) && patchFields.splits.length > 0) {
                docPatch['uploadedWorkoutFile.splits'] = patchFields.splits;
                docPatch['uploadedWorkoutFile.pacingSummary'] = patchFields.pacingSummary || null;
            }
            if (Object.keys(docPatch).length > 0) {
                await db.collection('users').doc(userId).collection('history').doc(actId).update(docPatch).catch(() => {});
            }
        }
    } catch (err) {
        console.warn('Could not persist race analyzer data:', err);
    }
}

window.attachGpxInGraduationModal = async function (input) {
    if (!input || !input.files || !input.files[0] || !window.__yfGradActiveRace) return;
    const file = input.files[0];
    const card = document.getElementById('grad-race-analyzer-card');
    try {
        const raceInfo = typeof getStandardRaceDistanceInfo === 'function'
            ? getStandardRaceDistanceInfo(userProfileData)
            : { label: '5K', miles: 3.11, meters: 5000 };
        const parsed = await parseWorkoutFile(file, { trimToMeters: raceInfo.meters });
        const stats = parsed.trimmed || parsed;

        const patch = {
            splits: Array.isArray(stats.splits) ? stats.splits : [],
            pacingSummary: stats.pacingSummary || null,
            elevationGain: stats.elevationGain != null ? stats.elevationGain : window.__yfGradActiveRace.elevationGain,
            elevationLoss: stats.elevationLoss != null ? stats.elevationLoss : window.__yfGradActiveRace.elevationLoss,
            avgHeartRate: stats.avgHeartRate || window.__yfGradActiveRace.avgHeartRate,
            maxHeartRate: stats.maxHeartRate || window.__yfGradActiveRace.maxHeartRate,
            avgCadence: stats.avgCadence || window.__yfGradActiveRace.avgCadence,
            startLat: parsed.startLat != null ? parsed.startLat : window.__yfGradActiveRace.startLat,
            startLon: parsed.startLon != null ? parsed.startLon : window.__yfGradActiveRace.startLon,
            startLocalTime: parsed.startLocalTime || window.__yfGradActiveRace.startLocalTime,
            startTimestamp: parsed.startTimestamp || window.__yfGradActiveRace.startTimestamp
        };
        window.__yfGradActiveRace = { ...window.__yfGradActiveRace, ...patch };
        await persistRaceAnalyzerData(patch);

        if (card) {
            card.outerHTML = buildRaceAnalyzerCardHtml(window.__yfGradActiveRace);
        }
        // Re-fetch exact race-location weather with GPS coordinates
        hydrateGraduationWeather(window.__yfGradActiveRace);
    } catch (err) {
        console.error('GPX attach error in graduation modal:', err);
        alert('Could not parse GPX file: ' + (err.message || 'Unknown error'));
    }
};

async function hydrateGraduationWeather(raceRes) {
    if (!raceRes) return;
    const textEl = document.getElementById('grad-race-weather-text');
    if (raceRes.weatherSnapshot && raceRes.weatherSnapshot.summaryText) {
        window.__yfGradWeatherSnapshot = raceRes.weatherSnapshot;
        if (textEl) {
            textEl.innerHTML = `<span class="text-slate-300"><i class="fa-solid fa-cloud-sun text-slate-400 mr-1.5"></i>${gradEscapeHtml(raceRes.weatherSnapshot.summaryText)}</span>`;
        }
        return;
    }

    const wx = await fetchRaceDayWeatherSnapshot(raceRes, userProfileData);
    window.__yfGradWeatherSnapshot = wx;
    const liveEl = document.getElementById('grad-race-weather-text');
    if (wx && wx.summaryText) {
        if (window.__yfGradActiveRace) {
            window.__yfGradActiveRace.weatherSnapshot = wx;
        }
        if (liveEl) {
            liveEl.innerHTML = `<span class="text-slate-300"><i class="fa-solid fa-cloud-sun text-slate-400 mr-1.5"></i>${gradEscapeHtml(wx.summaryText)}</span>`;
        }
        persistRaceAnalyzerData({ weatherSnapshot: wx });
    } else if (liveEl) {
        liveEl.innerHTML = `<span class="text-slate-500"><i class="fa-solid fa-cloud-sun mr-1.5"></i>Race-day weather unavailable (add race zip or GPX for conditions)</span>`;
    }
}

window.runCoachRaceDebrief = async function (forceRefresh = false) {
    const raceRes = window.__yfGradActiveRace;
    const container = document.getElementById('grad-coach-debrief-section');
    if (!raceRes || !container) return;

    if (!forceRefresh && raceRes.raceDebrief) {
        container.innerHTML = buildCoachDebriefBodyHtml(raceRes.raceDebrief);
        return;
    }

    container.innerHTML = `
        <div class="pt-3 border-t border-slate-800/80 flex items-center gap-2.5 text-xs text-slate-300">
            <i class="fa-solid fa-circle-notch animate-spin text-emerald-400"></i>
            <span>Coach is reviewing your race splits, effort, and conditions...</span>
        </div>
    `;

    try {
        const weather = raceRes.weatherSnapshot || window.__yfGradWeatherSnapshot || await fetchRaceDayWeatherSnapshot(raceRes, userProfileData);
        const memInput = document.getElementById('grad-race-memory');
        const notesCombined = [raceRes.notes, memInput ? memInput.value.trim() : ''].filter(Boolean).join(' | ') || null;

        const preRaceEst = raceRes.preRaceEstimated5k
            || (typeof getCurrentAbilityRacePace === 'function' ? getCurrentAbilityRacePace(userProfileData) : null)
            || userProfileData?.currentEstimated5k
            || userProfileData?.baseline5k
            || null;

        const analyzeFn = firebase.functions().httpsCallable('analyzeRacePerformance', { timeout: 60000 });
        const resp = await analyzeFn({
            profile: {
                journeyTitle: userProfileData?.journeyTitle || 'Race Goal',
                age: userProfileData?.age || null,
                sex: userProfileData?.sex || null,
                baseline5k: userProfileData?.baseline5k || null,
                preRaceEstimated5k: preRaceEst
            },
            raceResult: {
                raceDistanceLabel: raceRes.raceDistanceLabel,
                distanceMiles: raceRes.distanceMiles,
                finishTimeFormatted: raceRes.finishTimeFormatted,
                pace: raceRes.pace,
                dateExecuted: raceRes.dateExecuted,
                avgHeartRate: raceRes.avgHeartRate,
                maxHeartRate: raceRes.maxHeartRate,
                avgCadence: raceRes.avgCadence,
                elevationGain: raceRes.elevationGain,
                elevationLoss: raceRes.elevationLoss
            },
            splits: Array.isArray(raceRes.splits) ? raceRes.splits : [],
            pacingSummary: raceRes.pacingSummary || null,
            weather: weather || null,
            raceNotes: notesCombined,
            feelingChip: window.selectedRaceFeelingChip || null
        });

        const debrief = resp && resp.data ? resp.data : null;
        if (!debrief || !debrief.headline) {
            throw new Error('Empty debrief response from coach.');
        }

        window.__yfGradActiveRace.raceDebrief = debrief;
        if (weather) window.__yfGradActiveRace.weatherSnapshot = weather;
        container.innerHTML = buildCoachDebriefBodyHtml(debrief);
        await persistRaceAnalyzerData({ raceDebrief: debrief, ...(weather ? { weatherSnapshot: weather } : {}) });
    } catch (err) {
        console.error('Coach Race Debrief error:', err);
        container.innerHTML = `
            <div class="pt-3 border-t border-slate-800/80 space-y-2">
                <p class="text-xs text-rose-400">Could not run Coach Debrief right now: ${gradEscapeHtml(err.message || 'Check your connection or local GEMINI_API_KEY.')}</p>
                <button type="button" onclick="runCoachRaceDebrief(true)"
                    class="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-[11px] cursor-pointer">Try Again</button>
            </div>
        `;
    }
};

window.selectRaceFeelingChip = function (chipLabel) {
    window.selectedRaceFeelingChip = chipLabel;
    document.querySelectorAll('[data-race-feeling]').forEach(btn => {
        const isSel = btn.getAttribute('data-race-feeling') === chipLabel;
        btn.className = isSel
            ? 'px-3 py-1 rounded-full bg-amber-500 text-slate-950 font-bold text-[11px] cursor-pointer transition-all'
            : 'px-3 py-1 rounded-full bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-700/80 font-medium text-[11px] cursor-pointer transition-all';
    });
};

window.saveGraduationReflection = async function () {
    if (!userProfileData || !userId || !db) return;
    const memInput = document.getElementById('grad-race-memory');
    const memory = memInput ? memInput.value.trim() : '';
    const feeling = window.selectedRaceFeelingChip || null;
    if (!memory && !feeling) return;

    try {
        const list = Array.isArray(userProfileData.historicalJourneys) ? [...userProfileData.historicalJourneys] : [];
        if (list.length > 0) {
            list[list.length - 1] = {
                ...list[list.length - 1],
                raceFeelingChip: feeling || list[list.length - 1].raceFeelingChip || null,
                raceMemory: memory || list[list.length - 1].raceMemory || null
            };
            await db.collection('users').doc(userId).update({ historicalJourneys: list });
            userProfileData.historicalJourneys = list;
        }
        const saveBtn = document.getElementById('grad-save-memory-btn');
        if (saveBtn) {
            saveBtn.innerHTML = '<i class="fa-solid fa-check"></i> Saved';
            saveBtn.className = 'px-3 py-1.5 rounded-xl bg-emerald-600 text-white font-bold text-[11px] shrink-0';
        }
    } catch (e) {
        console.warn('Could not save reflection:', e);
    }
};

window.openJourneyGraduationModal = async function (options = {}) {
    const modal = document.getElementById('journey-graduation-modal');
    const body = document.getElementById('graduation-modal-body');
    if (!modal || !body || !userProfileData) return;

    const previewOnly = Boolean(options.previewOnly);
    window.__yfGradPreviewOnly = previewOnly;
    const wrappedWithoutRace = Boolean(options.wrappedWithoutRace);

    let historyWorkouts = [];
    if (userId && typeof getOrFetchHistoryWorkouts === 'function') {
        historyWorkouts = await getOrFetchHistoryWorkouts(userId);
    }
    const activeWorkouts = typeof activePhaseWorkouts !== 'undefined' && Array.isArray(activePhaseWorkouts) ? activePhaseWorkouts : [];
    const stats = typeof calculateJourneyAccomplishmentStats === 'function'
        ? calculateJourneyAccomplishmentStats(historyWorkouts, activeWorkouts, userProfileData)
        : { totalWorkouts: 0, runCount: 0, strengthCount: 0, recoveryCount: 0, totalMiles: 0, totalMinutes: 0, avgConsistency: 100, consistentBlocksCount: 0, strongBlocks85Count: 0, flowStateBlocksCount: 0, totalBlocksCount: 0, comebacksCount: 0, jitTimelineItems: [], journeyStartMonth: '', journeyEndMonth: '', loggedRaceWorkout: null };

    const raceInfo = typeof getStandardRaceDistanceInfo === 'function'
        ? getStandardRaceDistanceInfo(userProfileData)
        : { label: '5K', miles: 3.11, defaultVictoryWeeks: 1 };
    window.selectedVictoryLapWeeks = raceInfo.defaultVictoryWeeks || 1;

    // Resolve official Race Result from options, profile, or logged workout
    let raceRes = options.raceResult || null;
    if (!raceRes && !wrappedWithoutRace) {
        if (userProfileData.lastLoggedRaceResult && userProfileData.lastLoggedRaceResult.journeyStartDate === (userProfileData.journeyStartDate || null)) {
            raceRes = { ...userProfileData.lastLoggedRaceResult };
        } else if (stats.loggedRaceWorkout) {
            const rw = stats.loggedRaceWorkout;
            const uf = rw.uploadedWorkoutFile || {};
            raceRes = {
                raceActivityId: rw.id || null,
                workoutTitle: rw.workoutTitle || `${raceInfo.label} Race`,
                raceDistanceLabel: rw.raceDistanceLabel || raceInfo.label,
                distanceMiles: rw.actualLoggedDistance || rw.targetDistance || raceInfo.miles,
                finishTimeFormatted: rw.raceFinishTimeFormatted || (rw.actualLoggedDuration && typeof formatFinishTimeSeconds === 'function' ? formatFinishTimeSeconds(rw.actualLoggedDuration * 60) : null),
                pace: rw.actualLoggedPace || null,
                dateExecuted: rw.dateExecuted || null,
                avgHeartRate: rw.actualHeartRate || uf.avgHeartRate || null,
                maxHeartRate: uf.maxHeartRate || null,
                avgCadence: uf.avgCadence || null,
                elevationGain: uf.elevationGain != null ? uf.elevationGain : null,
                elevationLoss: uf.elevationLoss != null ? uf.elevationLoss : null,
                splits: Array.isArray(uf.splits) ? uf.splits : [],
                pacingSummary: uf.pacingSummary || null,
                startLat: uf.startLat != null ? uf.startLat : null,
                startLon: uf.startLon != null ? uf.startLon : null,
                startLocalTime: uf.startLocalTime || null,
                startTimestamp: uf.startTimestamp || null,
                notes: rw.userWorkoutNotes || null,
                weatherSnapshot: rw.weatherSnapshot || null,
                raceDebrief: rw.raceDebrief || null,
                trimmedToRaceDistance: Boolean(rw.trimmedToRaceDistance)
            };
        }
    }

    window.__yfGradActiveRace = raceRes ? { ...raceRes } : null;
    window.__yfGradWeatherSnapshot = (raceRes && raceRes.weatherSnapshot) || null;

    const title = userProfileData.journeyTitle || 'Your Flow Goal';
    const why = userProfileData.whyMotivation || userProfileData.why || '';
    const startPace = userProfileData.baseline5k || null;
    const goalPace = userProfileData.activeAdjustedGoal || (userProfileData.dynamicGoalData && userProfileData.dynamicGoalData.goalPace) || null;
    const endPace = (raceRes && raceRes.pace) || options.racePaceLogged || userProfileData.currentEstimated5k || null;
    const startWeight = userProfileData.startingWeight || (Array.isArray(userProfileData.bmiHistory) && userProfileData.bmiHistory[0]?.weight) || null;
    const endWeight = userProfileData.weight || null;
    const totalHours = (stats.totalMinutes / 60).toFixed(1);

    // Persist enriched archive & mark goal completed (idempotent, skipped in preview mode or when race result is still pending)
    const canFinalizeGoal = (userProfileData.primaryGoal !== 'race') || Boolean(raceRes) || wrappedWithoutRace;
    if (!previewOnly && canFinalizeGoal && userId && db && userProfileData.journeyStatus !== 'completed') {
        const archiveEntry = {
            journeyId: userProfileData.currentJourneyId || null,
            journeyStartDate: userProfileData.journeyStartDate || null,
            journeyEndDate: new Date().toISOString(),
            journeyTitle: title,
            why: why || null,
            primaryGoal: userProfileData.primaryGoal || 'race',
            wrappedWithoutRace: wrappedWithoutRace || !raceRes,
            startingWeight: startWeight,
            endingWeight: endWeight,
            baselinePace: startPace,
            goalPace: goalPace,
            endingPace: endPace,
            paceHistory: Array.isArray(userProfileData.paceHistory) ? userProfileData.paceHistory : [],
            raceActivityId: raceRes ? raceRes.raceActivityId : null,
            raceDistanceLabel: raceRes ? raceRes.raceDistanceLabel : null,
            raceFinishTime: raceRes ? raceRes.finishTimeFormatted : null,
            racePace: raceRes ? raceRes.pace : null,
            raceDate: raceRes ? raceRes.dateExecuted : null,
            raceWeatherSummary: (raceRes && raceRes.weatherSnapshot && raceRes.weatherSnapshot.summaryText) || null,
            raceDebrief: (raceRes && raceRes.raceDebrief) || null,
            totalWorkouts: stats.totalWorkouts,
            runCount: stats.runCount,
            strengthCount: stats.strengthCount,
            recoveryCount: stats.recoveryCount,
            totalMiles: stats.totalMiles,
            totalMinutes: stats.totalMinutes,
            avgConsistency: stats.avgConsistency,
            consistentBlocksCount: stats.consistentBlocksCount,
            strongBlocks85Count: stats.strongBlocks85Count || 0,
            totalBlocksCount: stats.totalBlocksCount,
            comebacksCount: stats.comebacksCount
        };

        try {
            const existing = Array.isArray(userProfileData.historicalJourneys) ? userProfileData.historicalJourneys : [];
            const alreadyArchived = existing.some(h => h.journeyStartDate === archiveEntry.journeyStartDate && h.journeyTitle === archiveEntry.journeyTitle);
            const updates = {
                journeyStatus: 'completed',
                ...(wrappedWithoutRace ? { raceSkippedForCurrentJourney: true } : {})
            };
            if (!alreadyArchived) {
                updates.historicalJourneys = firebase.firestore.FieldValue.arrayUnion(archiveEntry);
            }
            await db.collection('users').doc(userId).update(updates);
            userProfileData.journeyStatus = 'completed';
            if (wrappedWithoutRace) {
                userProfileData.raceSkippedForCurrentJourney = true;
            }
            if (!alreadyArchived) {
                userProfileData.historicalJourneys = [...existing, archiveEntry];
            }
        } catch (err) {
            console.warn('Graduation archive write warning:', err);
        }
    }

    // Build Subtle JIT Rhythm Strip HTML (KEPT EXACTLY AS-IS)
    const timelineItems = Array.isArray(stats.jitTimelineItems) ? stats.jitTimelineItems : [];
    const rhythmStripHtml = timelineItems.length > 0 ? `
        <div class="pt-3 border-t border-slate-800/80 space-y-1.5">
            <div class="flex items-center justify-between text-[10px]">
                <span class="font-bold uppercase tracking-wider text-slate-400">Flow Consistency</span>
                <span class="font-bold text-emerald-400">
                    ${(stats.strongBlocks85Count || 0) > 0
                        ? `${stats.strongBlocks85Count} Strong ${stats.strongBlocks85Count === 1 ? 'Flow' : 'Flows'} (85%+)`
                        : `${stats.totalBlocksCount} ${stats.totalBlocksCount === 1 ? 'Flow' : 'Flows'} Logged`}
                </span>
            </div>
            <div class="flex items-center gap-1.5 w-full">
                ${timelineItems.map(item => {
                    if (item.kind === 'race') {
                        return `<div class="h-3.5 w-5 rounded-md bg-amber-400 shadow-sm shadow-amber-400/40 shrink-0 flex items-center justify-center text-[8px] text-slate-950 font-black" title="${item.tooltip}">★</div>`;
                    }
                    if (item.kind === 'pause') {
                        return `<div class="h-2 w-2.5 rounded-sm bg-slate-800/90 border border-slate-700/60 shrink-0" title="${item.tooltip}"></div>`;
                    }
                    const colorCls = item.tier === 'strong'
                        ? 'bg-emerald-500 shadow-sm shadow-emerald-500/30'
                        : 'bg-emerald-500/35 border border-emerald-500/30';
                    return `<div class="h-3.5 flex-1 min-w-[10px] max-w-[36px] rounded-md ${colorCls} transition-transform hover:scale-110" title="${item.tooltip}"></div>`;
                }).join('')}
            </div>
            ${stats.journeyStartMonth && stats.journeyEndMonth ? `
            <div class="flex items-center justify-between text-[9px] text-slate-500 font-mono">
                <span>${stats.journeyStartMonth}</span>
                <span class="flex items-center gap-2">
                    <span class="inline-flex items-center gap-1"><span class="w-2 h-2 rounded-sm bg-emerald-500 inline-block"></span>85%+ Flow</span>
                    <span class="inline-flex items-center gap-1"><span class="w-2 h-2 rounded-sm bg-emerald-500/35 inline-block"></span>Steady</span>
                    <span class="inline-flex items-center gap-1"><span class="w-2 h-1.5 rounded-sm bg-slate-800 border border-slate-700 inline-block"></span>Pause</span>
                </span>
                <span>${stats.journeyEndMonth}</span>
            </div>` : ''}
        </div>` : '';

    const paceProgressionHtml = (userProfileData.primaryGoal === 'race' || Boolean(raceRes))
        ? buildPaceProgressionHtml({
            startPace,
            endPace,
            goalPace,
            hasRace: Boolean(raceRes)
        })
        : '';

    const isChallengeUser = userId === 'bkas724' || userId === 'acap1600';
    const defWks = window.selectedVictoryLapWeeks;

    body.innerHTML = `
        <!-- 1. CLEAN ATHLETIC HERO + OFFICIAL RACE RESULT -->
        <div class="space-y-3 pt-1">
            <div class="text-center space-y-1">
                <span class="inline-block text-[10px] font-bold uppercase tracking-[0.2em] ${raceRes ? 'text-amber-400' : 'text-emerald-400'}">
                    ${raceRes ? `${gradEscapeHtml(raceRes.raceDistanceLabel || raceInfo.label)} &bull; Goal Complete` : 'Goal Complete'}
                </span>
                <h2 class="text-2xl sm:text-3xl font-black text-white tracking-tight">${gradEscapeHtml(title)}</h2>
                ${why ? `<p class="text-xs text-slate-400 max-w-md mx-auto">"${gradEscapeHtml(why)}"</p>` : ''}
            </div>

            ${raceRes ? `
            <div class="bg-slate-950/90 border border-amber-500/30 rounded-2xl px-5 py-4 text-center space-y-1.5">
                <div class="flex items-baseline justify-center gap-3 flex-wrap">
                    <span class="text-4xl sm:text-5xl font-mono font-black text-white tracking-tight tabular-nums">${gradEscapeHtml(raceRes.finishTimeFormatted || '--:--')}</span>
                    ${raceRes.pace ? `<span class="text-lg sm:text-xl font-mono font-bold text-amber-400 tabular-nums">${gradEscapeHtml(raceRes.pace)} /mi</span>` : ''}
                </div>
                <div class="flex items-center justify-center gap-2 text-xs font-semibold text-slate-400 flex-wrap">
                    <span>${gradEscapeHtml(raceRes.raceDistanceLabel || raceInfo.label)}</span>
                    ${raceRes.dateExecuted ? `<span>&bull;</span><span class="font-mono">${gradEscapeHtml(raceRes.dateExecuted)}</span>` : ''}
                    ${raceRes.trimmedToRaceDistance ? `<span>&bull;</span><span class="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 text-[10px]">First ${gradEscapeHtml(raceRes.raceDistanceLabel || '5K')}</span>` : ''}
                </div>
            </div>` : ''}
        </div>

        <!-- 2. PACE PROGRESSION + WORK STRIP + JIT RHYTHM -->
        <div class="bg-slate-950/75 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">
            ${paceProgressionHtml}

            <div class="grid grid-cols-3 divide-x divide-slate-800/80 text-center ${paceProgressionHtml ? 'pt-3.5 border-t border-slate-800/80' : ''}">
                <div class="px-2">
                    <span class="block text-xl sm:text-2xl font-black text-white tabular-nums leading-tight">${stats.totalWorkouts}</span>
                    <span class="block text-[10px] font-semibold uppercase tracking-wider text-slate-400 mt-0.5">Sessions</span>
                </div>
                <div class="px-2">
                    <span class="block text-xl sm:text-2xl font-black text-white tabular-nums leading-tight">${stats.totalMiles}</span>
                    <span class="block text-[10px] font-semibold uppercase tracking-wider text-slate-400 mt-0.5">Miles</span>
                </div>
                <div class="px-2">
                    <span class="block text-xl sm:text-2xl font-black text-white tabular-nums leading-tight">${totalHours}</span>
                    <span class="block text-[10px] font-semibold uppercase tracking-wider text-slate-400 mt-0.5">Active Hrs</span>
                </div>
            </div>

            ${rhythmStripHtml}
        </div>

        <!-- 3. RACE ANALYZER & ON-DEMAND COACH DEBRIEF -->
        ${raceRes ? buildRaceAnalyzerCardHtml(raceRes) : ''}

        <!-- 4. COMPACT MEMORY SAVER -->
        <div class="bg-slate-950/50 border border-slate-800/80 rounded-2xl p-3.5 space-y-2.5 text-left">
            <div class="flex flex-wrap items-center gap-1.5">
                ${['Strong Finish', 'Gritty Effort', 'Tough Conditions', 'Good Lessons'].map(chip => `
                    <button type="button" data-race-feeling="${chip}" onclick="selectRaceFeelingChip('${chip}')" class="px-3 py-1 rounded-full bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-700/80 font-medium text-[11px] cursor-pointer transition-all">${chip}</button>
                `).join('')}
            </div>
            <div class="flex gap-2">
                <input type="text" id="grad-race-memory" placeholder="Save a quick note or memory for your Trophy Case (optional)..." class="flex-1 bg-slate-900 border border-slate-700/80 rounded-xl px-3 py-1.5 text-xs text-white focus:outline-none focus:border-amber-500">
                <button type="button" id="grad-save-memory-btn" onclick="saveGraduationReflection()" class="px-3.5 py-1.5 rounded-xl bg-slate-800 hover:bg-amber-500 hover:text-slate-950 text-slate-200 font-bold text-xs cursor-pointer shrink-0 transition-colors">Save</button>
            </div>
        </div>

        ${isChallengeUser ? `
        <div class="px-3.5 py-2.5 rounded-xl bg-slate-950/70 border border-amber-500/25 flex items-center justify-between gap-2 text-xs">
            <span class="text-slate-200 font-medium">Post your result to the Turkey Trot Challenge?</span>
            <button onclick="closeJourneyGraduationModal(); switchTab('turkey-trot');" class="px-3 py-1 rounded-lg bg-amber-500 text-slate-950 font-bold text-[11px] cursor-pointer shrink-0">Open Challenge</button>
        </div>` : ''}

        <!-- 5. CHOOSE YOUR NEXT PATH -->
        <div class="space-y-2.5 pt-2 border-t border-slate-800/80">
            <span class="text-[10px] font-bold uppercase tracking-widest text-slate-400 block text-center">What&rsquo;s Next</span>
            ${(() => {
                const daysAgo = typeof getDaysSinceRaceCompleted === 'function'
                    ? getDaysSinceRaceCompleted(userProfileData, activeWorkouts, historyWorkouts)
                    : null;
                const isPostBreak = daysAgo !== null && daysAgo >= 14;
                const vlSubtitle = isPostBreak
                    ? `Race was ~${Math.round(daysAgo / 7)} wks ago — gentle ease-back Flow to wake up your legs before your next Goal.`
                    : 'Light recovery Flow while you decide your next Goal.';
                return `
            <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-left">
                <div onclick="startVictoryLapBlock(window.selectedVictoryLapWeeks)" class="p-3.5 rounded-2xl bg-slate-950/80 hover:bg-emerald-950/35 border border-emerald-500/35 transition-all cursor-pointer space-y-1.5">
                    <div class="flex items-center justify-between gap-1">
                        <span class="text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300">${isPostBreak ? 'Ease Back' : 'Recommended'}</span>
                        <div class="flex items-center gap-1" onclick="event.stopPropagation()">
                            ${[1, 2, 3].map(n => `
                                <button type="button" id="vl-wk-pill-${n}" onclick="selectVictoryLapWeeks(${n}, event)" class="${n === defWks ? 'px-2 py-0.5 rounded-md bg-emerald-500 text-slate-950 font-black text-[10px] cursor-pointer transition-all' : 'px-2 py-0.5 rounded-md bg-slate-900 text-slate-300 hover:text-white border border-slate-700 font-bold text-[10px] cursor-pointer transition-all'}">${n}w</button>
                            `).join('')}
                        </div>
                    </div>
                    <span id="vl-card-title" class="block text-sm font-bold text-white">${defWks}-Week Victory Lap</span>
                    <span class="block text-[11px] text-slate-400 leading-snug">${vlSubtitle}</span>
                </div>
                <button onclick="startNextQuestFromGraduation()" class="p-3.5 rounded-2xl bg-slate-950/80 hover:bg-slate-800/90 border ${isPostBreak ? 'border-indigo-500/50' : 'border-slate-700'} hover:border-indigo-400 transition-all cursor-pointer space-y-1.5 text-left">
                    <span class="inline-block text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full ${isPostBreak ? 'bg-indigo-500/20 text-indigo-300' : 'bg-slate-800 text-slate-300'}">${isPostBreak ? 'Recommended' : 'Next Target'}</span>
                    <span class="block text-sm font-bold text-white">Start Next Goal</span>
                    <span class="block text-[11px] text-slate-400 leading-snug">Pre-filled with your updated fitness &amp; race debrief.</span>
                </button>
                <button onclick="enterOpenFlow()" class="p-3.5 rounded-2xl bg-slate-950/80 hover:bg-teal-950/30 border border-slate-800 hover:border-teal-500/40 transition-all cursor-pointer space-y-1.5 text-left">
                    <span class="inline-block text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-teal-500/15 text-teal-300 border border-teal-500/30">Open-Ended</span>
                    <span class="block text-sm font-bold text-white">Open Flow</span>
                    <span class="block text-[11px] text-slate-400 leading-snug">Rolling weekly Flows tailored to your Why, ability &amp; schedule — no deadline.</span>
                </button>
            </div>`;
            })()}
        </div>
    `;

    modal.classList.remove('hidden');
    modal.classList.add('flex');

    // Hydrate race-day weather asynchronously without blocking modal open
    if (raceRes) {
        hydrateGraduationWeather(window.__yfGradActiveRace);
    }
};

window.closeJourneyGraduationModal = function () {
    const modal = document.getElementById('journey-graduation-modal');
    if (modal) {
        modal.classList.add('hidden');
        modal.classList.remove('flex');
    }
    if (typeof renderNextActivityCard === 'function') renderNextActivityCard();
    if (typeof syncRaceWeekNavAndBanners === 'function') syncRaceWeekNavAndBanners();
};

window.startNextQuestFromGraduation = function () {
    closeJourneyGraduationModal();
    if (typeof window.restartJourney === 'function') {
        window.restartJourney();
    }
};

window.enterOpenFlow = async function (steeringFocus = 'balanced') {
    if (!userId || !db) return;
    closeJourneyGraduationModal();
    const todayStr = typeof formatLocalDateYYYYMMDD === 'function'
        ? formatLocalDateYYYYMMDD(typeof getAppNow === 'function' ? getAppNow() : new Date())
        : new Date().toISOString().split('T')[0];
    const newJourneyId = `open_${todayStr.replace(/-/g, '')}_${Math.random().toString(36).slice(2, 7)}`;

    const firestoreUpdates = {
        currentJourneyId: newJourneyId,
        journeyStartDate: todayStr,
        primaryGoal: 'open_flow',
        journeyStatus: 'open_flow',
        journeyTitle: 'Open Flow',
        journeyDescription: 'Rolling weekly Flows tailored to your Athlete Why and schedule.',
        macrocyclePlan: [],
        openFlowBlocksCompleted: 0,
        currentPhaseIndex: 1,
        blocksCompletedInPhase: 0,
        targetDate: firebase.firestore.FieldValue.delete(),
        'dynamicGoalData.targetDate': firebase.firestore.FieldValue.delete(),
        raceWeekPlaybook: firebase.firestore.FieldValue.delete(),
        raceWeekChecklistState: firebase.firestore.FieldValue.delete(),
        raceDayChecklistState: firebase.firestore.FieldValue.delete(),
        lastLoggedRaceResult: firebase.firestore.FieldValue.delete(),
        raceSkippedForCurrentJourney: firebase.firestore.FieldValue.delete(),
        victoryLapTotalWeeks: firebase.firestore.FieldValue.delete(),
        victoryLapCurrentWeek: firebase.firestore.FieldValue.delete(),
        journeyComments: 'Open Flow active — rolling weekly sessions tailored to your Athlete Why, ability, schedule, and weekly rhythm.'
    };

    try {
        await db.collection('users').doc(userId).update(firestoreUpdates);

        // Sync in-memory profile immediately so generateOpenFlowBlock uses clean Open Flow state
        if (typeof userProfileData !== 'undefined' && userProfileData) {
            userProfileData.currentJourneyId = newJourneyId;
            userProfileData.journeyStartDate = todayStr;
            userProfileData.primaryGoal = 'open_flow';
            userProfileData.journeyStatus = 'open_flow';
            userProfileData.journeyTitle = 'Open Flow';
            userProfileData.journeyDescription = 'Rolling weekly Flows tailored to your Athlete Why and schedule.';
            userProfileData.macrocyclePlan = [];
            userProfileData.openFlowBlocksCompleted = 0;
            userProfileData.currentPhaseIndex = 1;
            userProfileData.blocksCompletedInPhase = 0;
            delete userProfileData.targetDate;
            if (userProfileData.dynamicGoalData) delete userProfileData.dynamicGoalData.targetDate;
            delete userProfileData.lastLoggedRaceResult;
            delete userProfileData.raceSkippedForCurrentJourney;
            delete userProfileData.victoryLapTotalWeeks;
            delete userProfileData.victoryLapCurrentWeek;
        }

        if (typeof syncHomeHeaderTitle === 'function') {
            syncHomeHeaderTitle(userProfileData);
        }
        if (typeof updateTimelineView === 'function') {
            updateTimelineView(1);
        }
        if (typeof generateOpenFlowBlock === 'function') {
            await generateOpenFlowBlock(steeringFocus);
        } else if (typeof proceedToNextPhase === 'function') {
            proceedToNextPhase();
        }
    } catch (err) {
        console.error('Open Flow transition error:', err);
        alert('Could not switch to Open Flow: ' + err.message);
    }
};
window.enterMaintenanceFlow = window.enterOpenFlow;

window.openPastJourneysModal = function () {
    const modal = document.getElementById('past-journeys-modal');
    const listEl = document.getElementById('past-journeys-list');
    if (!modal || !listEl) return;

    const past = (userProfileData && Array.isArray(userProfileData.historicalJourneys))
        ? [...userProfileData.historicalJourneys].reverse()
        : [];

    if (past.length === 0) {
        listEl.innerHTML = `<div class="p-6 text-center text-xs text-slate-400">Completed journeys will appear here as your permanent Trophy Case!</div>`;
    } else {
        listEl.innerHTML = past.map(j => {
            const endStr = j.journeyEndDate ? j.journeyEndDate.split('T')[0] : '';
            return `
                <div class="p-4 rounded-2xl bg-slate-950/80 border border-slate-800 space-y-2 text-left">
                    <div class="flex items-center justify-between gap-2">
                        <h4 class="text-sm font-black text-white">${j.journeyTitle || 'Completed Journey'}</h4>
                        <span class="text-[10px] font-mono text-slate-400">${endStr}</span>
                    </div>
                    ${j.why ? `<p class="text-[11px] text-slate-400 italic">"${j.why}"</p>` : ''}
                    <div class="flex flex-wrap gap-2 text-[10px] font-bold">
                        ${j.raceFinishTime ? `<span class="px-2 py-0.5 rounded bg-amber-500/20 border border-amber-400/40 text-amber-200 font-mono">🏁 ${j.raceDistanceLabel || 'Race'} • ${j.raceFinishTime}${j.racePace ? ` (${j.racePace}/mi)` : ''}</span>` : ''}
                        ${j.totalWorkouts ? `<span class="px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-slate-200">${j.totalWorkouts} Sessions</span>` : ''}
                        ${j.totalMiles ? `<span class="px-2 py-0.5 rounded bg-emerald-500/10 border border-emerald-500/25 text-emerald-300">${j.totalMiles} mi</span>` : ''}
                        ${j.strongBlocks85Count ? `<span class="px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/30 text-emerald-300">🟢 ${j.strongBlocks85Count} Strong ${j.strongBlocks85Count === 1 ? 'Flow' : 'Flows'}</span>` : ''}
                        ${j.baselinePace && j.endingPace ? `<span class="px-2 py-0.5 rounded bg-indigo-500/10 border border-indigo-500/25 text-indigo-300 font-mono">${j.baselinePace} ➔ ${j.endingPace}/mi</span>` : ''}
                        ${j.raceFeelingChip ? `<span class="px-2 py-0.5 rounded bg-amber-500/20 text-amber-200">${j.raceFeelingChip}</span>` : ''}
                    </div>
                    ${j.raceDebrief && j.raceDebrief.headline ? `<p class="text-[11px] text-slate-300 bg-slate-900/80 border border-slate-800 rounded-xl p-2"><span class="font-bold text-emerald-400">Coach Debrief:</span> ${gradEscapeHtml(j.raceDebrief.headline)}</p>` : ''}
                    ${j.raceMemory ? `<p class="text-[11px] text-amber-200/90 bg-amber-950/20 border border-amber-500/20 rounded-xl p-2">"${gradEscapeHtml(j.raceMemory)}"</p>` : ''}
                </div>
            `;
        }).join('');
    }

    modal.classList.remove('hidden');
    modal.classList.add('flex');
};

window.closePastJourneysModal = function () {
    const modal = document.getElementById('past-journeys-modal');
    if (modal) {
        modal.classList.add('hidden');
        modal.classList.remove('flex');
    }
};

window.openRaceRescheduleModal = function () {
    const modal = document.getElementById('race-reschedule-modal');
    if (!modal) return;
    const dateInput = document.getElementById('reschedule-new-date');
    if (dateInput) {
        const d = new Date(Date.now() + 14 * 86400000);
        dateInput.value = typeof formatLocalDateYYYYMMDD === 'function' ? formatLocalDateYYYYMMDD(d) : d.toISOString().split('T')[0];
    }
    modal.classList.remove('hidden');
    modal.classList.add('flex');
};

window.closeRaceRescheduleModal = function () {
    const modal = document.getElementById('race-reschedule-modal');
    if (modal) {
        modal.classList.add('hidden');
        modal.classList.remove('flex');
    }
};

window.confirmRaceReschedule = function () {
    const val = document.getElementById('reschedule-new-date')?.value;
    if (!val) return;
    closeRaceRescheduleModal();
    if (typeof rescheduleRaceDate === 'function') rescheduleRaceDate(val);
};

window.wrapUpJourneyWithoutRace = function () {
    closeRaceRescheduleModal();
    openJourneyGraduationModal({ wrappedWithoutRace: true });
};
