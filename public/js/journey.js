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
// END-OF-JOURNEY GRADUATION SUMMARY, TROPHY CASE & 3-PATH TRANSITION
// -----------------------------------------------------------------------------
window.selectedRaceFeelingChip = null;

window.selectRaceFeelingChip = function (chipLabel) {
    window.selectedRaceFeelingChip = chipLabel;
    document.querySelectorAll('[data-race-feeling]').forEach(btn => {
        const isSel = btn.getAttribute('data-race-feeling') === chipLabel;
        btn.className = isSel
            ? 'px-3 py-1.5 rounded-full bg-amber-500 text-slate-950 font-black text-[11px] shadow cursor-pointer transition-all'
            : 'px-3 py-1.5 rounded-full bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-700 font-bold text-[11px] cursor-pointer transition-all';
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
            saveBtn.innerHTML = '<i class="fa-solid fa-check"></i> Saved to Trophy Case';
            saveBtn.className = 'px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-bold text-[11px]';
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
    const wrappedWithoutRace = Boolean(options.wrappedWithoutRace);

    let historyWorkouts = [];
    if (userId && typeof getOrFetchHistoryWorkouts === 'function') {
        historyWorkouts = await getOrFetchHistoryWorkouts(userId);
    }
    const activeWorkouts = typeof activePhaseWorkouts !== 'undefined' && Array.isArray(activePhaseWorkouts) ? activePhaseWorkouts : [];
    const stats = typeof calculateJourneyAccomplishmentStats === 'function'
        ? calculateJourneyAccomplishmentStats(historyWorkouts, activeWorkouts, userProfileData)
        : { totalWorkouts: 0, runCount: 0, strengthCount: 0, recoveryCount: 0, totalMiles: 0, totalMinutes: 0, avgConsistency: 100, consistentBlocksCount: 0, flowStateBlocksCount: 0, totalBlocksCount: 0, comebacksCount: 0 };

    const title = userProfileData.journeyTitle || 'Your Flow Journey';
    const why = userProfileData.whyMotivation || userProfileData.why || 'Build a sustainable, guilt-free fitness habit.';
    const startPace = userProfileData.baseline5k || null;
    const endPace = options.racePaceLogged || userProfileData.currentEstimated5k || userProfileData.activeAdjustedGoal || null;
    const startWeight = userProfileData.startingWeight || (Array.isArray(userProfileData.bmiHistory) && userProfileData.bmiHistory[0]?.weight) || null;
    const endWeight = userProfileData.weight || null;
    const totalHours = (stats.totalMinutes / 60).toFixed(1);

    // Persist enriched archive & mark journey completed (idempotent, skipped in preview mode)
    if (!previewOnly && userId && db && userProfileData.journeyStatus !== 'completed') {
        const archiveEntry = {
            journeyStartDate: userProfileData.journeyStartDate || null,
            journeyEndDate: new Date().toISOString(),
            journeyTitle: title,
            why: why,
            primaryGoal: userProfileData.primaryGoal || 'race',
            wrappedWithoutRace: wrappedWithoutRace,
            startingWeight: startWeight,
            endingWeight: endWeight,
            baselinePace: startPace,
            endingPace: endPace,
            ...stats
        };

        try {
            const existing = Array.isArray(userProfileData.historicalJourneys) ? userProfileData.historicalJourneys : [];
            const alreadyArchived = existing.some(h => h.journeyStartDate === archiveEntry.journeyStartDate && h.journeyTitle === archiveEntry.journeyTitle);
            const updates = { journeyStatus: 'completed' };
            if (!alreadyArchived) {
                updates.historicalJourneys = firebase.firestore.FieldValue.arrayUnion(archiveEntry);
            }
            await db.collection('users').doc(userId).update(updates);
            userProfileData.journeyStatus = 'completed';
            if (!alreadyArchived) {
                userProfileData.historicalJourneys = [...existing, archiveEntry];
            }
        } catch (err) {
            console.warn('Graduation archive write warning:', err);
        }
    }

    const isChallengeUser = userId === 'bkas724' || userId === 'acap1600';
    const consistencyHeadline = stats.totalBlocksCount > 0
        ? `${stats.consistentBlocksCount} of ${stats.totalBlocksCount} blocks at 80%+ consistency`
        : `${stats.avgConsistency}% Journey Flow`;

    body.innerHTML = `
        <div class="text-center space-y-2">
            <div class="w-16 h-16 mx-auto rounded-3xl bg-gradient-to-br from-amber-500/25 to-emerald-500/25 border border-amber-400/40 text-amber-400 flex items-center justify-center text-3xl shadow-xl">
                <i class="fa-solid fa-trophy"></i>
            </div>
            <span class="inline-block text-[10px] font-black uppercase tracking-widest px-3 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30">
                ${previewOnly ? 'Preview Mode • Accomplishment Summary' : (wrappedWithoutRace ? 'Training Cycle Celebrated' : 'Journey Accomplished!')}
            </span>
            <h2 class="text-2xl font-black text-white tracking-tight">${title}</h2>
            <p class="text-xs text-slate-300 italic max-w-md mx-auto">"${why}"</p>
        </div>

        <!-- Key Outcome & Consistency Highlights -->
        <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center">
            <div class="bg-slate-950/80 border border-slate-800 rounded-2xl p-3">
                <span class="block text-[9px] font-bold uppercase text-slate-500">Workouts Done</span>
                <span class="text-xl font-black text-white">${stats.totalWorkouts}</span>
                <span class="block text-[9px] text-slate-400 mt-0.5">${stats.runCount} Run • ${stats.strengthCount} Str</span>
            </div>
            <div class="bg-slate-950/80 border border-slate-800 rounded-2xl p-3">
                <span class="block text-[9px] font-bold uppercase text-slate-500">Total Volume</span>
                <span class="text-xl font-black text-emerald-400">${stats.totalMiles} mi</span>
                <span class="block text-[9px] text-slate-400 mt-0.5">${totalHours} Active Hrs</span>
            </div>
            <div class="bg-slate-950/80 border border-slate-800 rounded-2xl p-3">
                <span class="block text-[9px] font-bold uppercase text-slate-500">Consistency</span>
                <span class="text-xl font-black text-indigo-400">${stats.avgConsistency}%</span>
                <span class="block text-[9px] text-slate-400 mt-0.5">${stats.consistentBlocksCount}/${Math.max(1, stats.totalBlocksCount)} Strong Blks</span>
            </div>
            <div class="bg-slate-950/80 border border-slate-800 rounded-2xl p-3">
                <span class="block text-[9px] font-bold uppercase text-slate-500">Resilience</span>
                <span class="text-xl font-black text-amber-400">${stats.comebacksCount}</span>
                <span class="block text-[9px] text-slate-400 mt-0.5">${stats.comebacksCount === 1 ? 'Comeback' : 'Comebacks'}</span>
            </div>
        </div>

        <div class="bg-slate-950/70 border border-slate-800 rounded-2xl p-3.5 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
                <span class="text-[10px] font-bold uppercase tracking-wider text-emerald-400 block">Consistency & Progression Highlight</span>
                <span class="text-slate-200 font-semibold">${consistencyHeadline}${stats.comebacksCount > 0 ? ` • Picked back up ${stats.comebacksCount}× after life pauses — zero quit!` : ' • Rock-solid rhythm from start to finish!'}</span>
            </div>
            ${userProfileData.primaryGoal === 'race' && startPace && endPace ? `
            <div class="shrink-0 bg-indigo-950/60 border border-indigo-500/30 px-3 py-1.5 rounded-xl font-mono text-xs font-black text-indigo-200">
                ${startPace} ➔ ${endPace} /mi
            </div>` : (startWeight && endWeight ? `
            <div class="shrink-0 bg-emerald-950/60 border border-emerald-500/30 px-3 py-1.5 rounded-xl font-mono text-xs font-black text-emerald-300">
                ${startWeight} ➔ ${endWeight} lbs
            </div>` : '')}
        </div>

        <!-- Race Finish Feeling & Memory Capture -->
        <div class="bg-slate-950/60 border border-slate-800 rounded-2xl p-3.5 space-y-2.5 text-left">
            <span class="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">Save a Trophy Case Memory (Optional)</span>
            <div class="flex flex-wrap gap-1.5">
                ${['🔥 Crushed It', '💪 Gritty Finish', '🌧️ Survived Conditions', '📚 Learned a Lot'].map(chip => `
                    <button type="button" data-race-feeling="${chip}" onclick="selectRaceFeelingChip('${chip}')" class="px-3 py-1.5 rounded-full bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-700 font-bold text-[11px] cursor-pointer transition-all">${chip}</button>
                `).join('')}
            </div>
            <div class="flex gap-2">
                <input type="text" id="grad-race-memory" placeholder="One line you want to remember from today..." class="flex-1 bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-500">
                <button type="button" id="grad-save-memory-btn" onclick="saveGraduationReflection()" class="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-amber-500 hover:text-slate-950 text-slate-200 font-bold text-[11px] cursor-pointer shrink-0">Save</button>
            </div>
        </div>

        ${isChallengeUser ? `
        <div class="p-3 rounded-xl bg-amber-950/30 border border-amber-500/30 flex items-center justify-between gap-2 text-xs">
            <span class="text-amber-200 font-semibold"><i class="fa-solid fa-trophy mr-1.5 text-amber-400"></i>Ready to post your official time to the Turkey Trot Challenge?</span>
            <button onclick="closeJourneyGraduationModal(); switchTab('turkey-trot');" class="px-3 py-1.5 rounded-lg bg-amber-500 text-slate-950 font-black text-[11px] cursor-pointer shrink-0">Open Challenge</button>
        </div>` : ''}

        <!-- 3-Path Decompression Transition -->
        <div class="space-y-2 pt-2 border-t border-slate-800">
            <span class="text-[10px] font-black uppercase tracking-widest text-slate-400 block text-center">Choose Your Next Path (Zero Pressure)</span>
            <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-left">
                <button onclick="startVictoryLapBlock()" class="p-3.5 rounded-2xl bg-emerald-950/40 hover:bg-emerald-900/50 border border-emerald-500/40 transition-all cursor-pointer space-y-1">
                    <span class="text-[9px] font-black uppercase px-2 py-0.5 rounded-full bg-emerald-500 text-slate-950">Recommended</span>
                    <span class="block text-sm font-black text-white pt-1">🌿 1-Week Victory Lap</span>
                    <span class="block text-[11px] text-slate-300 leading-snug">Ultra-light recovery, mobility & walks while you decide what's next.</span>
                </button>
                <button onclick="startNextQuestFromGraduation()" class="p-3.5 rounded-2xl bg-indigo-950/40 hover:bg-indigo-900/50 border border-indigo-500/40 transition-all cursor-pointer space-y-1">
                    <span class="text-[9px] font-black uppercase px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">Level Up</span>
                    <span class="block text-sm font-black text-white pt-1">🚀 Start Next Quest</span>
                    <span class="block text-[11px] text-slate-300 leading-snug">Pre-filled with your updated pace, weight & equipment.</span>
                </button>
                <button onclick="enterMaintenanceFlow()" class="p-3.5 rounded-2xl bg-slate-950/70 hover:bg-slate-800 border border-slate-700 transition-all cursor-pointer space-y-1">
                    <span class="text-[9px] font-black uppercase px-2 py-0.5 rounded-full bg-slate-800 text-slate-300">Open-Ended</span>
                    <span class="block text-sm font-black text-white pt-1">♾️ Maintenance Flow</span>
                    <span class="block text-[11px] text-slate-400 leading-snug">Relaxed weekly health rhythm with no race deadline.</span>
                </button>
            </div>
        </div>
    `;

    modal.classList.remove('hidden');
    modal.classList.add('flex');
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

window.enterMaintenanceFlow = async function () {
    if (!userId || !db) return;
    closeJourneyGraduationModal();
    try {
        await db.collection('users').doc(userId).update({
            primaryGoal: 'health',
            journeyTitle: 'Maintenance Flow',
            targetDate: firebase.firestore.FieldValue.delete(),
            'dynamicGoalData.targetDate': firebase.firestore.FieldValue.delete(),
            raceWeekPlaybook: firebase.firestore.FieldValue.delete(),
            journeyStatus: 'active',
            journeyComments: 'Transitioned into relaxed Maintenance Flow — consistent movement with zero deadline pressure.'
        });
        if (typeof proceedToNextPhase === 'function') {
            proceedToNextPhase();
        }
    } catch (err) {
        console.error('Maintenance flow error:', err);
        alert('Could not switch to Maintenance Flow: ' + err.message);
    }
};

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
                        ${j.totalWorkouts ? `<span class="px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-slate-200">${j.totalWorkouts} Workouts</span>` : ''}
                        ${j.totalMiles ? `<span class="px-2 py-0.5 rounded bg-emerald-500/10 border border-emerald-500/25 text-emerald-300">${j.totalMiles} mi</span>` : ''}
                        ${j.avgConsistency ? `<span class="px-2 py-0.5 rounded bg-indigo-500/10 border border-indigo-500/25 text-indigo-300">${j.avgConsistency}% Consistency</span>` : ''}
                        ${j.baselinePace && j.endingPace ? `<span class="px-2 py-0.5 rounded bg-amber-500/10 border border-amber-500/25 text-amber-300">${j.baselinePace} ➔ ${j.endingPace}/mi</span>` : ''}
                        ${j.raceFeelingChip ? `<span class="px-2 py-0.5 rounded bg-amber-500/20 text-amber-200">${j.raceFeelingChip}</span>` : ''}
                    </div>
                    ${j.raceMemory ? `<p class="text-[11px] text-amber-200/90 bg-amber-950/20 border border-amber-500/20 rounded-xl p-2">"${j.raceMemory}"</p>` : ''}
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
