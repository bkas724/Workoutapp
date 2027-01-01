function getEffortZoneInfo(workout) {
    let rpe = workout ? workout.targetRPE : null;
    if (!rpe || typeof rpe !== 'number' || rpe < 1 || rpe > 5) {
        if (workout) {
            if (workout.type === 'fast' || workout.isSpeedWorkout || workout.isBenchmark) rpe = 4;
            else if (workout.type === 'strength') rpe = 3;
            else if (workout.type === 'rest') rpe = 1;
            else rpe = 2;
        } else {
            rpe = 2;
        }
    }

    const zones = {
        1: { zone: 1, name: "Z-1", modalLabel: "Zone - 1 • Recovery", desc: "Recovery", color: "text-blue-400", bg: "bg-blue-500/10 border-blue-500/30" },
        2: { zone: 2, name: "Z-2", modalLabel: "Zone - 2 • Easy", desc: "Easy", color: "text-emerald-400", bg: "bg-emerald-500/10 border-emerald-500/30" },
        3: { zone: 3, name: "Z-3", modalLabel: "Zone - 3 • Moderate", desc: "Moderate", color: "text-amber-400", bg: "bg-amber-500/10 border-amber-500/30" },
        4: { zone: 4, name: "Z-4", modalLabel: "Zone - 4 • Hard", desc: "Hard", color: "text-orange-400", bg: "bg-orange-500/10 border-orange-500/30" },
        5: { zone: 5, name: "Z-5", modalLabel: "Zone - 5 • Max Effort", desc: "Max Effort", color: "text-rose-400", bg: "bg-rose-500/10 border-rose-500/30" }
    };

    return zones[rpe] || zones[2];
}

function toggleFlowRowExpand(stepId) {
    const targetDrawer = document.getElementById(`flow-drawer-${stepId}`);
    if (!targetDrawer) return;
    const willOpen = targetDrawer.classList.contains('hidden');

    // Accordion: collapse any other open row in the active checklist
    document.querySelectorAll('#jit-checklist-container [data-flow-drawer]').forEach(el => {
        if (el.id !== `flow-drawer-${stepId}`) {
            el.classList.add('hidden');
        }
    });
    document.querySelectorAll('#jit-checklist-container [data-flow-chevron]').forEach(el => {
        if (el.id !== `flow-chevron-${stepId}`) {
            el.classList.remove('rotate-180', 'text-indigo-400');
        }
    });

    targetDrawer.classList.toggle('hidden', !willOpen);
    const chevron = document.getElementById(`flow-chevron-${stepId}`);
    if (chevron) {
        chevron.classList.toggle('rotate-180', willOpen);
        chevron.classList.toggle('text-indigo-400', willOpen);
    }
}
window.toggleFlowRowExpand = toggleFlowRowExpand;

function buildActivePhaseHTML() {
    const container = document.getElementById('jit-checklist-container');
    container.innerHTML = "";

    if (!activePhaseWorkouts || activePhaseWorkouts.length === 0) {
        container.innerHTML = `
                    <div class="flex flex-col items-center justify-center p-10 bg-slate-900/50 rounded-2xl border border-slate-800 text-center gap-4">
                        <div class="w-16 h-16 rounded-full bg-indigo-500/10 flex items-center justify-center mb-2">
                            <i class="fa-solid fa-flag-checkered text-2xl text-indigo-400"></i>
                        </div>
                        <h3 class="text-white font-bold text-lg">Flow Complete</h3>
                        <p class="text-slate-400 text-sm max-w-sm">You have no active activities. Generate your next Flow to keep moving toward your goal.</p>
                        <button onclick="openCheckoutGatewayModal()" class="mt-2 bg-indigo-500 hover:bg-indigo-400 text-white font-bold py-3 px-6 rounded-xl transition-all shadow-[0_0_20px_rgba(99,102,241,0.2)] cursor-pointer">
                            <i class="fa-solid fa-wand-magic-sparkles mr-2"></i> Generate Next Flow
                        </button>
                    </div>
                `;
        return;
    }

    // Toggle Regenerate Button visibility
    const regenBtn = document.getElementById('regenerate-block-btn');
    if (regenBtn) {
        const anyCompleted = activePhaseWorkouts.some(w => w.completed);
        if (anyCompleted) {
            regenBtn.classList.add('hidden');
        } else {
            regenBtn.classList.remove('hidden');

            if (userProfileData) {
                const currentWeek = getISOWeekString();
                let count = userProfileData.regenerationCount || 0;
                if (userProfileData.lastRegenerationWeek !== currentWeek) {
                    count = 0;
                }
                const left = Math.max(0, 3 - count);
                regenBtn.innerHTML = `<i class="fa-solid fa-rotate-right w-4 text-center"></i> Regenerate (${left} Left)`;

                if (left === 0) {
                    regenBtn.classList.add('opacity-50', 'cursor-not-allowed');
                } else {
                    regenBtn.classList.remove('opacity-50', 'cursor-not-allowed');
                }
            }
        }
    }

    // Group by sequenceOrder
    const groupedWorkouts = {};
    activePhaseWorkouts.forEach(step => {
        const day = step.sequenceOrder || 1;
        if (!groupedWorkouts[day]) {
            groupedWorkouts[day] = [];
        }
        groupedWorkouts[day].push(step);
    });

    const sortedDays = Object.keys(groupedWorkouts).sort((a, b) => Number(a) - Number(b));
    const sortedIncomplete = [...activePhaseWorkouts].sort((a, b) => (Number(a.sequenceOrder) || 1) - (Number(b.sequenceOrder) || 1));
    const currentTodaySeq = sortedIncomplete.find(w => !w.completed)?.sequenceOrder || null;

    const completedDays = [];
    const activeDays = [];

    sortedDays.forEach(day => {
        const dayWorkouts = groupedWorkouts[day];
        // Sort day workouts: non-strength (run/rest) first, strength second
        dayWorkouts.sort((a, b) => {
            if (a.type === 'strength' && b.type !== 'strength') return 1;
            if (a.type !== 'strength' && b.type === 'strength') return -1;
            return 0;
        });
        if (dayWorkouts.every(w => Boolean(w.completed))) {
            completedDays.push({ day, dayWorkouts });
        } else {
            activeDays.push({ day, dayWorkouts });
        }
    });

    const renderDayRowHTML = (day, dayWorkouts, stripeIndex, isCompletedSection) => {
        const canAddSecondary = dayWorkouts.length < 3;
        const isTodayDay = !isCompletedSection && currentTodaySeq !== null && Number(day) === Number(currentTodaySeq);

        const rowToneClass = isTodayDay
            ? 'bg-teal-500/[0.07] border-l-2 border-l-teal-400'
            : isCompletedSection
                ? (stripeIndex % 2 === 0 ? 'bg-slate-950/35' : 'bg-slate-900/35')
                : (stripeIndex % 2 === 0 ? 'bg-slate-900/45' : 'bg-slate-950/60');

        const railNumberHTML = isTodayDay
            ? `<span class="text-xs font-black text-teal-300 leading-none">${day}</span>`
            : isCompletedSection
                ? `<span class="text-[11px] font-bold text-emerald-400/70 leading-none">${day}</span>`
                : `<span class="text-xs font-bold text-slate-500 leading-none">${day}</span>`;

        let activitiesHTML = '';
        dayWorkouts.forEach((step, idx) => {
            const iconSVG = icons[step.type] || icons.easy;
            const showDeleteButton = dayWorkouts.length > 1 && !step.completed;
            const showDoTodayButton = !step.completed && currentTodaySeq !== null && Number(step.sequenceOrder) !== Number(currentTodaySeq);

            const plannedBits = [];
            const actualBits = [];

            if (!step.completed) {
                if (step.targetDistance) {
                    plannedBits.push(`${step.targetDistance} mi`);
                } else if (step.distanceDuration && (step.distanceDuration.includes('mi') || step.distanceDuration.includes('Mile'))) {
                    plannedBits.push(step.distanceDuration);
                }

                if (step.intervalTargetPace || step.targetPaceZone) {
                    const rawPace = step.intervalTargetPace || step.targetPaceZone;
                    const midPace = typeof parsePaceToMidpoint === 'function' ? parsePaceToMidpoint(rawPace) : rawPace;
                    if (midPace === 'easy') plannedBits.push("Easy Pace");
                    else if (midPace === 'long') plannedBits.push("Long Pace");
                    else if (midPace === 'tempo') plannedBits.push("Tempo Pace");
                    else if (midPace === 'goal') plannedBits.push(`Goal: ~${userProfileData ? userProfileData.activeAdjustedGoal : "6:26"} /mi`);
                    else if (midPace && midPace.includes(':')) plannedBits.push(`~${midPace} /mi`);
                    else if (midPace) plannedBits.push(midPace);
                }

                if (step.targetDuration) {
                    plannedBits.push(`${step.targetDuration} mins`);
                } else if (getDisplayDuration(step) && !getDisplayDuration(step).includes('mi') && !getDisplayDuration(step).includes('Mile')) {
                    plannedBits.push(getDisplayDuration(step));
                } else if (step.distanceDuration && !step.distanceDuration.includes('mi') && !step.distanceDuration.includes('Mile')) {
                    plannedBits.push(step.distanceDuration);
                }
            } else {
                if (step.actualLoggedDistance) actualBits.push(`${step.actualLoggedDistance} mi`);
                if (step.actualLoggedPace) actualBits.push(`${step.actualLoggedPace} /mi`);
                if (step.actualLoggedDuration) actualBits.push(`${step.actualLoggedDuration} min`);
                const loggedHr = step.actualHeartRate || (step.uploadedWorkoutFile && step.uploadedWorkoutFile.avgHeartRate);
                if (loggedHr) actualBits.push(`${loggedHr} BPM`);
                if (step.effortZone) actualBits.push(`Z-${step.effortZone}`);
                else if (step.rpeScore) actualBits.push(`RPE ${step.rpeScore}/10`);
            }

            const metricsLine = !step.completed
                ? (plannedBits.length > 0 ? `<p class="text-[11px] font-mono font-bold text-indigo-300/90 mt-0.5">${plannedBits.join(' <span class="text-slate-600">·</span> ')}</p>` : '')
                : (actualBits.length > 0 ? `<p class="text-[11px] font-mono font-bold text-emerald-400/90 mt-0.5">${actualBits.join(' <span class="text-slate-600">·</span> ')}</p>` : '');

            const noteText = step.userWorkoutNotes || step.userNotes || step.notes || step.workoutNotes;
            const showAddOnThisRow = idx === dayWorkouts.length - 1 && canAddSecondary;

            activitiesHTML += `
                <div class="relative overflow-hidden px-3.5 py-2.5 cursor-pointer hover:bg-white/[0.025] transition-colors"
                     onclick="if(!event.target.closest('button, input, [data-flow-drawer-stop]')) toggleFlowRowExpand('${step.id}')"
                     data-flow-item="${step.id}">
                    <!-- Subtle Background Watermark Icon (Top-Right, matching Home) -->
                    <div class="absolute top-1.5 right-2.5 w-14 h-14 sm:w-16 sm:h-16 pointer-events-none select-none z-0 flex items-center justify-center ${step.completed ? 'opacity-[0.09]' : 'opacity-[0.14]'} [&>div]:!w-full [&>div]:!h-full [&>svg]:!w-full [&>svg]:!h-full [&>i]:!text-[44px] sm:[&>i]:!text-[52px]">
                        ${iconSVG}
                    </div>

                    <div class="relative z-10">
                        <!-- Layer 1 (Always Visible): Compact Title + 1-Line Metrics -->
                        <div class="flex items-center justify-between gap-2">
                            <div class="min-w-0 flex-1">
                                <h4 class="text-sm font-extrabold text-slate-100 leading-snug ${step.completed ? 'opacity-80' : ''}" title="${step.workoutTitle}">
                                    ${step.workoutTitle}
                                </h4>
                                ${metricsLine}
                            </div>
                            <i id="flow-chevron-${step.id}" data-flow-chevron class="fa-solid fa-chevron-down text-[10px] text-slate-600 transition-transform duration-200 shrink-0"></i>
                        </div>

                        <!-- Layer 2 (Progressive Reveal on Tap): Full Details + Slot Actions -->
                        <div id="flow-drawer-${step.id}" data-flow-drawer class="hidden mt-2.5 pt-2.5 border-t border-slate-800/60 space-y-2.5">
                            ${!step.completed ? `
                                ${step.targetInstructions ? `<p class="text-xs text-slate-300/90 leading-relaxed">${step.targetInstructions}</p>` : ''}
                            ` : `
                                ${noteText ? `
                                <div class="bg-indigo-950/40 border border-indigo-500/20 px-2.5 py-1.5 rounded-lg text-[11px] text-indigo-200/90 italic flex items-center gap-1.5">
                                    <i class="fa-regular fa-comment-dots text-indigo-400 not-italic shrink-0 text-[10px]"></i>
                                    <span>"${noteText}"</span>
                                </div>` : ''}
                                ${step.repSplits && step.repSplits.length > 0 ? `
                                <div class="w-full" data-flow-drawer-stop>
                                    <button type="button" onclick="event.stopPropagation(); toggleRepSplitsDrawer('${step.id}')" class="text-[10px] text-indigo-400 hover:text-indigo-300 font-bold flex items-center gap-1 transition-colors cursor-pointer select-none">
                                        <i class="fa-solid fa-stopwatch text-[9px]"></i> View ${step.repSplits.length} Rep Splits <i class="fa-solid fa-chevron-down text-[8px] transition-transform duration-200" id="rep-chevron-${step.id}"></i>
                                    </button>
                                    <div id="rep-drawer-${step.id}" class="hidden mt-1.5 p-2 bg-slate-950/90 rounded-xl border border-slate-800 grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                                        ${step.repSplits.map((split, rIdx) => `
                                        <div class="text-[10px] font-mono text-slate-300 bg-slate-900 px-2 py-1 rounded-lg border border-slate-800 flex justify-between items-center">
                                            <span class="text-slate-500 font-bold">R${rIdx + 1}:</span>
                                            <span class="font-bold text-emerald-400">${split}</span>
                                        </div>
                                        `).join('')}
                                    </div>
                                </div>` : ''}
                                ${step.dateExecuted ? `
                                <div class="flex items-center gap-2" data-flow-drawer-stop>
                                    <span class="text-[10px] text-slate-500 font-semibold">Completed:</span>
                                    <input type="date" value="${step.dateExecuted}" onchange="updateWorkoutDate('${step.id}', this.value)" class="bg-slate-950 border border-slate-800 text-slate-300 text-[10px] px-2 py-0.5 rounded-lg focus:outline-none focus:border-indigo-500 cursor-pointer font-mono select-none">
                                </div>` : ''}
                            `}

                            <!-- Revealed Action Bar (Only Visible on the Single Tapped Row) -->
                            <div class="flex items-center flex-wrap gap-1.5 pt-0.5" data-flow-drawer-stop>
                                ${!step.completed ? `
                                    ${showDoTodayButton ? `
                                    <button type="button" onclick="pullWorkoutToToday('${step.id}')" class="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-teal-500/15 hover:bg-teal-500/25 active:scale-95 border border-teal-500/30 text-teal-300 hover:text-white text-[11px] font-bold transition-all cursor-pointer select-none">
                                        <i class="fa-solid fa-bolt text-[10px]"></i> Do Today
                                    </button>` : ''}
                                    <button type="button" onclick="openSwapModifyModal('${step.id}')" class="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-800/90 hover:bg-indigo-500/20 active:scale-95 border border-slate-700/80 hover:border-indigo-500/40 text-slate-200 hover:text-white text-[11px] font-bold transition-all cursor-pointer select-none">
                                        <i class="fa-solid fa-sliders text-[10px]"></i> Modify
                                    </button>
                                ` : `
                                    <button type="button" onclick="openEditWorkoutModal('${step.id}')" class="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-800/90 hover:bg-indigo-500/20 active:scale-95 border border-slate-700/80 hover:border-indigo-500/40 text-slate-200 hover:text-indigo-200 text-[11px] font-bold transition-all cursor-pointer select-none">
                                        <i class="fa-solid fa-pen-to-square text-[10px]"></i> Edit Log
                                    </button>
                                `}
                                ${showAddOnThisRow ? `
                                <button type="button" onclick="openAddActivityModal(${day})" class="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-800/50 hover:bg-indigo-500/15 active:scale-95 border border-slate-800 hover:border-indigo-500/30 text-slate-300 hover:text-indigo-200 text-[11px] font-bold transition-all cursor-pointer select-none">
                                    <i class="fa-solid fa-plus text-[10px]"></i> Add Activity
                                </button>` : ''}
                                ${showDeleteButton ? `
                                <button type="button" onclick="removeSecondaryWorkout('${step.id}')" class="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-slate-800/40 hover:bg-rose-500/15 active:scale-95 border border-slate-800 hover:border-rose-500/30 text-slate-400 hover:text-rose-300 text-[11px] font-bold transition-all cursor-pointer select-none" title="Remove Secondary Activity">
                                    <i class="fa-solid fa-xmark text-[11px]"></i>
                                </button>` : ''}
                            </div>
                        </div>
                    </div>
                </div>`;
        });

        return `
            <div class="flex items-stretch ${rowToneClass} transition-colors" data-flow-slot="${day}">
                <!-- Ultra-Slim Bare-Number Left Rail (Groups all activities for this slot) -->
                <div class="w-8 shrink-0 border-r border-slate-800/60 flex items-center justify-center py-3 select-none">
                    ${railNumberHTML}
                </div>
                <!-- Slot Activities -->
                <div class="flex-1 min-w-0 divide-y divide-slate-800/50">
                    ${activitiesHTML}
                </div>
            </div>`;
    };

    let finalHTML = '';

    // Collapsible Completed Section (collapsed by default while active days remain)
    if (completedDays.length > 0) {
        const completedTitles = completedDays
            .flatMap(d => d.dayWorkouts.map(w => w.workoutTitle))
            .filter(Boolean)
            .join(' · ');
        const completedRowsHTML = completedDays
            .map((entry, i) => renderDayRowHTML(entry.day, entry.dayWorkouts, i, true))
            .join('');
        const openByDefault = activeDays.length === 0 ? 'open' : '';

        finalHTML += `
            <details id="completed-flow-section" ${openByDefault} class="${activeDays.length > 0 ? 'border-b border-slate-800/90' : ''} group">
                <summary class="px-3.5 py-2.5 bg-emerald-950/20 hover:bg-emerald-950/30 flex items-center justify-between gap-2 cursor-pointer list-none select-none transition-colors">
                    <div class="flex items-center gap-2 min-w-0">
                        <span class="w-5 h-5 rounded-full bg-emerald-500/20 border border-emerald-500/40 text-emerald-400 flex items-center justify-center shrink-0">
                            <i class="fa-solid fa-check text-[9px]"></i>
                        </span>
                        <span class="text-xs font-extrabold text-emerald-300 shrink-0">${completedDays.length} Completed</span>
                        ${completedTitles ? `<span class="text-[11px] text-slate-400 truncate">${completedTitles}</span>` : ''}
                    </div>
                    <i class="fa-solid fa-chevron-down text-[10px] text-slate-500 group-open:rotate-180 transition-transform shrink-0"></i>
                </summary>
                <div class="divide-y divide-slate-800/70 border-t border-slate-800/70">
                    ${completedRowsHTML}
                </div>
            </details>`;
    }

    if (activeDays.length > 0) {
        const activeRowsHTML = activeDays
            .map((entry, i) => renderDayRowHTML(entry.day, entry.dayWorkouts, i, false))
            .join('');
        finalHTML += `
            <div id="active-flow-rows" class="divide-y divide-slate-800/80">
                ${activeRowsHTML}
            </div>`;
    }

    container.innerHTML = finalHTML;
}

function renderNextActivityCard() {
    lastUploadedWorkoutFile = null; // Reset uploaded workout file state for a fresh card
    const container = document.getElementById('focus-content');

    const d = typeof getAppNow === 'function' ? getAppNow() : new Date();
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    const todayLocalStr = `${year}-${month}-${day}`;

    // Persistent Journey Complete Celebration State (if user dismissed Graduation Modal to decide later)
    if (userProfileData && userProfileData.journeyStatus === 'completed') {
        const raceInfo = typeof getStandardRaceDistanceInfo === 'function'
            ? getStandardRaceDistanceInfo(userProfileData)
            : { label: 'Race', defaultVictoryWeeks: 1 };
        const defLapWks = raceInfo.defaultVictoryWeeks || 1;
        const missingRaceLog = userProfileData.primaryGoal === 'race'
            && typeof hasLoggedRaceForCurrentJourney === 'function'
            && !hasLoggedRaceForCurrentJourney(userProfileData, activePhaseWorkouts);
        if (missingRaceLog && !userProfileData.raceSkippedForCurrentJourney) {
            container.innerHTML = `
                <div class="p-5 md:p-6 bg-gradient-to-br from-slate-900 via-slate-900 to-amber-950/35 border border-amber-500/40 rounded-2xl shadow-xl space-y-4">
                    <div class="flex flex-col md:flex-row md:items-center justify-between gap-4">
                        <div class="flex items-center gap-4">
                            <div class="w-12 h-12 rounded-2xl bg-amber-500/20 text-amber-400 border border-amber-500/35 flex items-center justify-center text-xl shrink-0">
                                <i class="fa-solid fa-flag-checkered"></i>
                            </div>
                            <div>
                                <span class="text-[10px] font-black uppercase tracking-widest text-amber-400">Race Results Pending</span>
                                <h2 class="text-xl font-black text-white tracking-tight">${userProfileData.journeyTitle || 'Log Your Race'}</h2>
                                <p class="text-xs text-slate-300 mt-0.5">Record your official ${raceInfo.label} finish time to lock in your Race Pace and unlock your Goal Summary.</p>
                            </div>
                        </div>
                        <button onclick="openRaceResultsModal()" class="shrink-0 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black py-3 px-6 rounded-xl transition-all shadow-md whitespace-nowrap flex items-center justify-center gap-2 cursor-pointer">
                            <i class="fa-solid fa-flag-checkered"></i> Log Race Results
                        </button>
                    </div>
                    <div class="flex items-center justify-end gap-3 pt-2 border-t border-slate-800/80 text-xs">
                        <button onclick="skipRaceAndViewSummary()" class="px-3 py-1.5 rounded-lg text-slate-300 hover:text-emerald-300 hover:bg-emerald-500/10 font-bold transition-colors cursor-pointer">
                            Skip Race
                        </button>
                        <button onclick="openRaceRescheduleModal()" class="px-3 py-1.5 rounded-lg text-slate-400 hover:text-indigo-300 hover:bg-indigo-500/10 font-bold transition-colors cursor-pointer">
                            Reschedule
                        </button>
                    </div>
                </div>`;
            updateJITConsistencyBadge();
            return;
        }
        container.innerHTML = `
            <div class="p-6 bg-gradient-to-br from-emerald-950/60 via-slate-900 to-amber-950/30 border border-amber-500/40 rounded-2xl shadow-xl space-y-4">
                <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div class="flex items-center gap-3.5">
                        <div class="w-12 h-12 rounded-2xl bg-amber-500/20 border border-amber-400/40 text-amber-400 flex items-center justify-center text-2xl shrink-0">
                            <i class="fa-solid fa-trophy"></i>
                        </div>
                        <div>
                            <span class="text-[10px] font-black uppercase tracking-widest text-amber-400">Goal Accomplished</span>
                            <h2 class="text-xl font-black text-white">${userProfileData.journeyTitle || 'Goal Complete!'}</h2>
                            <p class="text-xs text-slate-300 mt-0.5">Take a breath and celebrate. Choose your next path whenever you're ready.</p>
                        </div>
                    </div>
                    <div class="flex items-center gap-2 shrink-0 flex-wrap">
                        ${missingRaceLog ? `
                        <button onclick="openRaceResultsModal()" class="px-4 py-2.5 rounded-xl bg-indigo-500/20 hover:bg-indigo-500/30 text-indigo-200 border border-indigo-400/40 font-black text-xs cursor-pointer shrink-0">
                            <i class="fa-solid fa-flag-checkered mr-1"></i> Log Race Results
                        </button>` : ''}
                        <button onclick="openJourneyGraduationModal({ previewOnly: true })" class="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs cursor-pointer shrink-0">
                            <i class="fa-solid fa-award mr-1"></i> View Goal Summary
                        </button>
                    </div>
                </div>
                <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2 border-t border-slate-800/80 text-xs">
                    <button onclick="startVictoryLapBlock(${defLapWks})" class="p-3 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-emerald-300 font-extrabold text-left cursor-pointer">
                        <span class="block text-sm">🌿 ${defLapWks}-Week Victory Lap</span>
                        <span class="text-[10px] text-slate-400 font-normal">Ultra-light recovery & mobility</span>
                    </button>
                    <button onclick="startNextQuestFromGraduation()" class="p-3 rounded-xl bg-indigo-500/15 hover:bg-indigo-500/25 border border-indigo-500/35 text-indigo-300 font-extrabold text-left cursor-pointer">
                        <span class="block text-sm">🚀 Start Next Goal</span>
                        <span class="text-[10px] text-slate-400 font-normal">Pre-filled with your new fitness</span>
                    </button>
                    <button onclick="enterOpenFlow()" class="p-3 rounded-xl bg-teal-500/10 hover:bg-teal-500/20 border border-teal-500/30 text-teal-200 font-extrabold text-left cursor-pointer">
                        <span class="block text-sm">♾️ Open Flow</span>
                        <span class="text-[10px] text-slate-400 font-normal">Rolling Flows, no deadline</span>
                    </button>
                </div>
            </div>`;
        updateJITConsistencyBadge();
        return;
    }

    const buildBlockCompleteCardHTML = (isSameDayCompletion = false) => {
        const pendingRaceResult = typeof isPastRaceDayPendingResult === 'function'
            && isPastRaceDayPendingResult(userProfileData, activePhaseWorkouts);

        if (pendingRaceResult) {
            const raceInfo = typeof getStandardRaceDistanceInfo === 'function'
                ? getStandardRaceDistanceInfo(userProfileData)
                : { label: 'Race' };
            return `
                <div class="${isSameDayCompletion ? 'mt-6 ' : ''}p-5 md:p-6 bg-gradient-to-br from-slate-900 via-slate-900 to-amber-950/35 border border-amber-500/40 rounded-2xl shadow-xl space-y-4">
                    <div class="flex flex-col md:flex-row md:items-center justify-between gap-4">
                        <div class="flex items-center gap-4">
                            <div class="w-12 h-12 rounded-2xl bg-amber-500/20 text-amber-400 border border-amber-500/35 flex items-center justify-center text-xl shrink-0">
                                <i class="fa-solid fa-flag-checkered"></i>
                            </div>
                            <div>
                                <h2 class="text-xl font-black text-white tracking-tight">Race Results</h2>
                                <p class="text-xs text-slate-300 mt-0.5">Record your ${raceInfo.label} finish to store your race and view your goal progression.</p>
                            </div>
                        </div>
                        <button onclick="openRaceResultsModal()" class="shrink-0 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black py-3 px-6 rounded-xl transition-all shadow-md whitespace-nowrap flex items-center justify-center gap-2 cursor-pointer">
                            <i class="fa-solid fa-flag-checkered"></i> Log Race Results
                        </button>
                    </div>
                    <div class="flex items-center justify-end gap-3 pt-2 border-t border-slate-800/80 text-xs">
                        <button onclick="skipRaceAndViewSummary()" class="px-3 py-1.5 rounded-lg text-slate-300 hover:text-emerald-300 hover:bg-emerald-500/10 font-bold transition-colors cursor-pointer">
                            Skip Race
                        </button>
                        <button onclick="openRaceRescheduleModal()" class="px-3 py-1.5 rounded-lg text-slate-400 hover:text-indigo-300 hover:bg-indigo-500/10 font-bold transition-colors cursor-pointer">
                            Reschedule
                        </button>
                    </div>
                </div>`;
        }

        if (userProfileData && userProfileData.journeyStatus === 'recovery_lap') {
            const curWk = Number(userProfileData.victoryLapCurrentWeek) || 1;
            const totalWks = Number(userProfileData.victoryLapTotalWeeks) || 1;
            if (curWk < totalWks) {
                return `
                    <div class="${isSameDayCompletion ? 'mt-6 ' : ''}p-5 md:p-6 bg-gradient-to-br from-slate-900 to-emerald-950/35 border border-emerald-500/40 rounded-2xl shadow-xl flex flex-col md:flex-row items-center justify-between gap-4">
                        <div class="flex items-center gap-4">
                            <div class="w-12 h-12 rounded-2xl bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 flex items-center justify-center text-xl shrink-0">
                                <i class="fa-solid fa-leaf"></i>
                            </div>
                            <div>
                                <h2 class="text-xl font-extrabold text-white tracking-tight">Victory Lap Week ${curWk} Complete! 🌿</h2>
                                <p class="text-xs text-slate-300 mt-1">Great recovery rhythm. Ready for Week ${curWk + 1} of ${totalWks}, or jump into your next goal early.</p>
                            </div>
                        </div>
                        <div class="flex items-center gap-2 shrink-0 flex-wrap">
                            <button onclick="startNextVictoryLapWeek()" class="bg-emerald-600 hover:bg-emerald-500 text-white font-black py-2.5 px-5 rounded-xl transition-all shadow-md flex items-center gap-2 cursor-pointer text-xs">
                                <i class="fa-solid fa-leaf"></i> Start Week ${curWk + 1}
                            </button>
                            <button onclick="openJourneyGraduationModal()" class="bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 font-bold py-2.5 px-4 rounded-xl transition-all cursor-pointer text-xs">
                                Finish Early
                            </button>
                        </div>
                    </div>`;
            }
        }

        const shouldGraduate = typeof isFinalJourneyBlockComplete === 'function' && isFinalJourneyBlockComplete(userProfileData, activePhaseWorkouts);
        if (shouldGraduate) {
            if (userProfileData?.journeyStatus === 'recovery_lap') {
                return `
                    <div class="${isSameDayCompletion ? 'mt-6 ' : ''}p-5 md:p-6 bg-gradient-to-br from-slate-900 to-emerald-950/35 border border-emerald-500/40 rounded-2xl shadow-xl space-y-4">
                        <div class="flex flex-col md:flex-row items-center md:items-start justify-between gap-4">
                            <div class="flex items-center gap-4">
                                <div class="w-12 h-12 rounded-2xl bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 flex items-center justify-center text-xl shrink-0">
                                    <i class="fa-solid fa-leaf"></i>
                                </div>
                                <div>
                                    <h2 class="text-xl font-extrabold text-white tracking-tight">Victory Lap Complete! 🌿</h2>
                                    <p class="text-xs text-slate-300 mt-1">Your body is refreshed and ready. Roll into Open Flow or set your next Goal whenever you're ready.</p>
                                </div>
                            </div>
                        </div>
                        <div class="flex flex-wrap items-center gap-2.5 pt-2 border-t border-slate-800/80">
                            <button onclick="enterOpenFlow()" class="flex-1 sm:flex-initial bg-teal-600 hover:bg-teal-500 text-white font-black py-2.5 px-5 rounded-xl transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer text-xs">
                                <i class="fa-solid fa-infinity"></i> Continue in Open Flow
                            </button>
                            <button onclick="startNextQuestFromGraduation()" class="flex-1 sm:flex-initial bg-indigo-600 hover:bg-indigo-500 text-white font-black py-2.5 px-5 rounded-xl transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer text-xs">
                                <i class="fa-solid fa-bullseye"></i> Start Next Goal
                            </button>
                            <button onclick="openJourneyGraduationModal({ previewOnly: true })" class="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs border border-slate-700 cursor-pointer">
                                View Goal Summary
                            </button>
                        </div>
                    </div>`;
            }
            return `
                <div class="${isSameDayCompletion ? 'mt-6 ' : ''}flex flex-col md:flex-row items-center md:items-start justify-between w-full gap-4 p-5 md:p-6 bg-gradient-to-br from-slate-900 to-amber-950/35 border border-amber-500/40 rounded-2xl shadow-xl">
                    <div class="flex items-center gap-4">
                        <div class="w-12 h-12 rounded-2xl bg-amber-500/20 text-amber-400 border border-amber-500/30 flex items-center justify-center text-xl shrink-0">
                            <i class="fa-solid fa-trophy"></i>
                        </div>
                        <div>
                            <h2 class="text-xl font-extrabold text-white tracking-tight">Goal Complete! 🏆</h2>
                            <p class="text-xs text-slate-300 mt-1">You reached the finish line! Celebrate your progression and choose what comes next.</p>
                        </div>
                    </div>
                    <button onclick="openJourneyGraduationModal()" class="shrink-0 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black py-3 px-6 rounded-xl transition-all shadow-md whitespace-nowrap flex items-center gap-2 cursor-pointer">
                        <i class="fa-solid fa-award"></i> View Goal Summary
                    </button>
                </div>`;
        }

        return `
            <div class="${isSameDayCompletion ? 'mt-6 ' : ''}flex flex-col md:flex-row items-center md:items-start justify-between w-full gap-4 p-5 md:p-6 bg-slate-900 border border-emerald-500/35 rounded-2xl shadow-xl text-emerald-400">
                <div class="flex items-center gap-4">
                    <div class="w-12 h-12 rounded-2xl bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 flex items-center justify-center text-xl shrink-0">
                        <i class="fa-solid fa-trophy"></i>
                    </div>
                    <div>
                        <h2 class="text-xl font-extrabold text-white tracking-tight">Flow Complete! 🎉</h2>
                        <p class="text-xs text-slate-300 mt-1">${isSameDayCompletion ? 'Great job completing today\'s activity. Your next Flow will begin <strong class="text-amber-400">Tomorrow</strong>.' : 'Great job finishing your Flow. Ask Coach for your next Flow.'}</p>
                    </div>
                </div>
                <button id="gen-next-phase-btn-home" onclick="openCheckoutGatewayModal()" class="shrink-0 bg-emerald-600 hover:bg-emerald-500 text-white font-bold py-3 px-6 rounded-xl transition-all shadow-md whitespace-nowrap flex items-center gap-2 cursor-pointer">
                    <i class="fa-solid fa-wand-magic-sparkles"></i> Generate Next Flow
                </button>
            </div>`;
    };

    // Find the active sequence order
    let activeSequenceOrder = null;
    let lastCompletedStep = null;

    for (let i = 0; i < activePhaseWorkouts.length; i++) {
        if (activePhaseWorkouts[i].completed) {
            lastCompletedStep = activePhaseWorkouts[i];
        }
    }

    for (let w of activePhaseWorkouts) {
        if (!w.completed) {
            activeSequenceOrder = w.sequenceOrder;
            break;
        }
    }

    // Lock to today's completed slate unless explicitly bypassed (e.g. "Start Next Workout Today" or "Do Today")
    let renderSequenceOrder = activeSequenceOrder;
    if (lastCompletedStep && lastCompletedStep.dateExecuted === todayLocalStr && !window.__yfBypassTodayRestLock) {
        if (activeSequenceOrder === null || activeSequenceOrder > lastCompletedStep.sequenceOrder) {
            renderSequenceOrder = lastCompletedStep.sequenceOrder;
        }
    }
    window.__yfBypassTodayRestLock = false;

    if (renderSequenceOrder === null) {
        const completedBadgeEl = document.getElementById('todays-flow-completed-badge');
        if (completedBadgeEl) {
            completedBadgeEl.classList.add('hidden');
            completedBadgeEl.classList.remove('inline-flex', 'flex');
        }
        container.innerHTML = buildBlockCompleteCardHTML(false);
        updateJITConsistencyBadge();
        return;
    }

    const dailySlate = activePhaseWorkouts.filter(w => w.sequenceOrder === renderSequenceOrder);

    let allCompleted = dailySlate.length > 0 && dailySlate.every(w => w.completed);
    let isBlockFullyFinished = activeSequenceOrder === null;

    const completedBadgeEl = document.getElementById('todays-flow-completed-badge');
    if (completedBadgeEl) {
        if (allCompleted) {
            completedBadgeEl.classList.remove('hidden');
            completedBadgeEl.classList.add('inline-flex');
        } else {
            completedBadgeEl.classList.add('hidden');
            completedBadgeEl.classList.remove('inline-flex', 'flex');
        }
    }

    let htmlAccumulator = `<div class="space-y-4 w-full">`;
    if (!isBlockFullyFinished && typeof isPastRaceDayPendingResult === 'function' && isPastRaceDayPendingResult(userProfileData, activePhaseWorkouts)) {
        const raceInfo = typeof getStandardRaceDistanceInfo === 'function' ? getStandardRaceDistanceInfo(userProfileData) : { label: 'Race' };
        htmlAccumulator += `
            <div class="p-4 rounded-2xl bg-gradient-to-r from-amber-950/50 via-slate-900 to-slate-900 border border-amber-500/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div class="flex items-center gap-3">
                    <div class="w-9 h-9 rounded-xl bg-amber-500/20 text-amber-400 border border-amber-500/35 flex items-center justify-center text-sm shrink-0">
                        <i class="fa-solid fa-flag-checkered"></i>
                    </div>
                    <div>
                        <span class="text-xs font-black text-white block">Race Results (${raceInfo.label})</span>
                        <span class="text-[11px] text-slate-300">Ready to record your race and view your journey progression?</span>
                    </div>
                </div>
                <div class="flex items-center gap-2 shrink-0 flex-wrap">
                    <button onclick="openRaceResultsModal()" class="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs cursor-pointer transition-all">Log Race Results</button>
                    <button onclick="skipRaceAndViewSummary()" class="px-2.5 py-2 rounded-xl text-slate-300 hover:text-emerald-300 text-[11px] font-bold cursor-pointer">Skip Race</button>
                    <button onclick="openRaceRescheduleModal()" class="px-2.5 py-2 rounded-xl text-slate-400 hover:text-indigo-300 text-[11px] font-bold cursor-pointer">Reschedule</button>
                </div>
            </div>`;
    }
    htmlAccumulator += `<div class="flex flex-col gap-4 w-full">`;
    let modalsAccumulator = '';

    let activeFound = false;

    for (let i = 0; i < dailySlate.length; i++) {
        const nextStep = dailySlate[i];
        const isSpeed = nextStep.isSpeedWorkout;
        const isBenchmark = nextStep.isBenchmark;
        const iconSVG = icons[nextStep.type] || icons.easy;

        let isActiveCard = false;
        if (!nextStep.completed && !activeFound) {
            isActiveCard = true;
            activeFound = true;
        }

        // Calculate defaults
        let defaultDistance = nextStep.actualLoggedDistance || "";
        if (!defaultDistance && nextStep.targetDistance) {
            defaultDistance = parseFloat(nextStep.targetDistance) || "";
        }
        const distDurStr = getDisplayDuration(nextStep);
        if (!defaultDistance && distDurStr && distDurStr.toLowerCase().includes("mile")) {
            defaultDistance = parseFloat(distDurStr) || "";
        }

        let defaultDuration = nextStep.actualLoggedDuration || "";

        let targetMidDecimal = null;
        const currentMins = parseFloat(document.getElementById('input-min') ? document.getElementById('input-min').value : 8) || 8;
        const currentSecs = parseFloat(document.getElementById('input-sec') ? document.getElementById('input-sec').value : 10) || 10;
        const decimalPace = currentMins + (currentSecs / 60);

        if (nextStep.targetPaceZone === 'easy') targetMidDecimal = decimalPace + (80 / 60);
        else if (nextStep.targetPaceZone === 'long') targetMidDecimal = decimalPace + (55 / 60);
        else if (nextStep.targetPaceZone === 'tempo') targetMidDecimal = decimalPace - (57.5 / 60);
        if (nextStep.intervalTargetPace) {
            const midPace = typeof parsePaceToMidpoint === 'function' ? parsePaceToMidpoint(nextStep.intervalTargetPace) : nextStep.intervalTargetPace;
            const p = (midPace || '').split(':');
            if (p.length === 2) {
                targetMidDecimal = parseInt(p[0]) + (parseInt(p[1] || 0) / 60);
            }
        } else if (nextStep.targetPaceZone === 'goal') {
            const goalPaceStr = userProfileData ? userProfileData.activeAdjustedGoal : "6:26";
            if (goalPaceStr) {
                const p = goalPaceStr.split(':');
                targetMidDecimal = parseInt(p[0]) + (parseInt(p[1] || 0) / 60);
            }
        } else if (nextStep.targetPaceZone === 'race') targetMidDecimal = 6 + (25 / 60);
        else if (nextStep.targetPaceZone && nextStep.targetPaceZone.includes(':')) {
            const midPace = typeof parsePaceToMidpoint === 'function' ? parsePaceToMidpoint(nextStep.targetPaceZone) : nextStep.targetPaceZone;
            const p = (midPace || '').split(':');
            if (p.length === 2) {
                targetMidDecimal = parseInt(p[0]) + (parseInt(p[1] || 0) / 60);
            }
        }

        let defaultMin = "", defaultSec = "";
        if (nextStep.actualLoggedPace) {
            const parts = nextStep.actualLoggedPace.split(':');
            defaultMin = parts[0];
            defaultSec = parts[1];
        } else if (targetMidDecimal !== null) {
            defaultMin = Math.floor(targetMidDecimal);
            let sec = Math.round((targetMidDecimal - defaultMin) * 60);
            defaultSec = sec < 10 ? '0' + sec : sec;
        }

        let paceHtml = "";
        if (nextStep.intervalTargetPace || nextStep.targetPaceZone || getDisplayDuration(nextStep) || nextStep.type !== 'rest') {
            paceHtml = `<div class="mt-4 flex gap-8 flex-wrap">`;

            if (getDisplayDuration(nextStep)) {
                let label = getDisplayDuration(nextStep).toLowerCase().includes('mile') ? 'Distance' : 'Duration';
                paceHtml += `<div>
                            <span class="block text-[10px] text-indigo-300 uppercase tracking-wider mb-1 font-bold">${label}</span>
                            <span class="font-mono text-xl md:text-2xl font-black text-white">${getDisplayDuration(nextStep)}</span>
                        </div>`;
            }

            if (nextStep.intervalTargetPace || nextStep.targetPaceZone) {
                let pType = nextStep.intervalTargetPace || nextStep.targetPaceZone;
                const midPace = typeof parsePaceToMidpoint === 'function' ? parsePaceToMidpoint(pType) : pType;
                const isNumericPace = midPace && midPace.includes(':');
                paceHtml += `<div>
                            <div class="flex items-center gap-1 mb-1">
                                <span class="block text-[10px] text-indigo-300 uppercase tracking-wider font-bold">Target Pace</span>
                                <span class="inline-flex items-center justify-center w-3.5 h-3.5 rounded-full bg-slate-800 text-slate-400 text-[9px] cursor-pointer hover:bg-slate-700 hover:text-indigo-300 transition-colors" title="Target Pace window: ±15s from prescribed target">?</span>
                            </div>
                            <span class="font-mono text-xl md:text-2xl font-black text-white ${isNumericPace ? '' : 'dynamic-pace-hint'}" data-type="${pType}">${isNumericPace ? `~${midPace} /mi` : 'Computing...'}</span>
                        </div>`;
            }

            const zoneInfo = getEffortZoneInfo(nextStep);
            paceHtml += `<div>
                        <span class="block text-[10px] text-indigo-300 uppercase tracking-wider mb-1 font-bold">Target Effort</span>
                        <span class="font-mono text-xl md:text-2xl font-black ${zoneInfo.color}">${zoneInfo.modalLabel}</span>
                    </div>`;

            paceHtml += `</div>`;
        }

        const isCheckedAttr = nextStep.completed ? "checked" : "";
        const opacityClass = nextStep.completed ? "opacity-60 grayscale-[30%]" : "";

        const isComplexWorkout = nextStep.type === 'strength' ||
            Boolean(nextStep.strengthGuideReference) ||
            (nextStep.activities && nextStep.activities.filter(a => a.type === 'work').length > 1);

        const activeGlowClass = isActiveCard ? "border-indigo-500 shadow-[0_0_20px_rgba(99,102,241,0.2)] scale-[1.02]" : "border-slate-800";

        htmlAccumulator += `
                    <div id="focus-card-${nextStep.id}" class="relative ${opacityClass} transition-all duration-300 w-full ${isActiveCard ? 'z-20 my-2' : ''}">
                        <!-- Outer Card Container -->
                        <div class="w-full bg-slate-950 border rounded-2xl overflow-hidden shadow-xl relative group ${activeGlowClass}">
                            ${nextStep.completed ? `
                            <!-- CONDENSED COMPLETED STATE -->
                            <div class="p-3 md:p-4 flex flex-col gap-3">
                                <div class="flex items-center justify-between gap-4">
                                    <div class="flex items-center gap-3">
                                        <div class="w-6 h-6 shrink-0 text-slate-400">${iconSVG}</div>
                                        <h2 class="text-base md:text-lg font-bold text-white tracking-tight flex items-baseline gap-2">
                                            ${nextStep.workoutTitle}
                                        </h2>
                                    </div>
                                    <div class="flex items-center gap-2">
                                        <button type="button" onclick="openEditWorkoutModal('${nextStep.id}')" class="w-8 h-8 rounded-lg bg-slate-900 hover:bg-indigo-500/20 border border-slate-700/80 hover:border-indigo-500/40 text-slate-300 hover:text-indigo-200 flex items-center justify-center transition-all cursor-pointer active:scale-95 shrink-0" title="Edit Logged Workout" aria-label="Edit Logged Workout">
                                            <i class="fa-solid fa-pen-to-square text-xs"></i>
                                        </button>
                                        <label class="relative flex items-center justify-center cursor-pointer w-8 h-8 rounded-lg group transition-all bg-teal-500 border border-teal-500 hover:bg-rose-500 hover:border-rose-500 shrink-0" title="Unsubmit Workout">
                                            <input type="checkbox" checked onchange="handleWorkoutCheckToggle('${nextStep.id}', ${isBenchmark}, '${nextStep.type}', this)" class="peer sr-only">
                                            <svg class="w-4 h-4 text-white" fill="none" stroke="currentColor" stroke-width="3" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7"/></svg>
                                        </label>
                                    </div>
                                </div>
                                <div class="flex items-center gap-2 flex-wrap bg-slate-900/50 rounded-lg p-2 border border-slate-800/50">
                                    <div class="flex items-center gap-1 text-[10px] text-slate-400 font-bold font-mono bg-slate-800/50 px-2 py-0.5 rounded border border-slate-700/50">
                                        <i class="fa-regular fa-calendar text-slate-500"></i>
                                        <input type="date" value="${nextStep.dateExecuted}" onchange="updateWorkoutDate('${nextStep.id}', this.value)" class="bg-transparent border-none text-slate-400 hover:text-slate-300 p-0 focus:outline-none cursor-pointer select-none text-[10px] w-[80px]">
                                    </div>
                                    ${nextStep.actualActivityType && nextStep.actualActivityType !== nextStep.type ? `<span class="text-[10px] text-sky-400 font-bold font-mono bg-sky-500/10 px-2 py-0.5 rounded border border-sky-500/20 capitalize">Type: ${nextStep.actualActivityType}</span>` : ''}
                                    ${nextStep.actualLoggedDistance ? `<span class="text-[10px] text-indigo-400 font-bold font-mono bg-indigo-500/10 px-2 py-0.5 rounded border border-indigo-500/20">${nextStep.actualLoggedDistance} mi</span>` : ''}
                                    ${nextStep.actualLoggedDuration ? `<span class="text-[10px] text-indigo-400 font-bold font-mono bg-indigo-500/10 px-2 py-0.5 rounded border border-indigo-500/20">${nextStep.actualLoggedDuration} min</span>` : ''}
                                    ${nextStep.actualLoggedPace ? `<span class="text-[10px] text-emerald-400 font-bold font-mono bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20">${nextStep.actualLoggedPace} /mi</span>` : ''}
                                    ${nextStep.rpeScore ? `<span class="text-[10px] text-violet-400 font-bold font-mono bg-violet-500/10 px-2 py-0.5 rounded border border-violet-500/20">RPE: ${nextStep.rpeScore}/10</span>` : ''}
                                </div>
                                ${nextStep.repSplits && nextStep.repSplits.length > 0 ? `
                                <div class="mt-2 w-full">
                                    <button onclick="event.stopPropagation(); toggleRepSplitsDrawer('${nextStep.id}')" class="text-[10px] text-indigo-400 hover:text-indigo-300 font-bold flex items-center gap-1 transition-colors cursor-pointer select-none">
                                        <i class="fa-solid fa-stopwatch text-[9px]"></i> View ${nextStep.repSplits.length} Rep Splits <i class="fa-solid fa-chevron-down text-[8px] transition-transform duration-200" id="rep-chevron-${nextStep.id}"></i>
                                    </button>
                                    <div id="rep-drawer-${nextStep.id}" class="hidden mt-1.5 p-2 bg-slate-950/90 rounded-xl border border-slate-800 grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                                        ${nextStep.repSplits.map((split, idx) => `
                                        <div class="text-[10px] font-mono text-slate-300 bg-slate-900 px-2 py-1 rounded-lg border border-slate-800 flex justify-between items-center">
                                            <span class="text-slate-500 font-bold">R${idx + 1}:</span>
                                            <span class="font-bold text-emerald-400">${split}</span>
                                        </div>
                                        `).join('')}
                                    </div>
                                </div>
                                ` : ''}
                            </div>
                            <!-- Option B: Post-Execution Smart Button (Visible ONLY after today's workout is completed) -->
                            <button onclick="event.stopPropagation(); openAddActivityModal(${nextStep.sequenceOrder || 1});" class="mt-3 w-full py-2.5 rounded-xl bg-slate-900/90 hover:bg-indigo-500/10 text-indigo-300 hover:text-indigo-200 border-t border-slate-800 hover:border-indigo-500/30 text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer shadow-sm active:scale-98" title="Add a secondary activity to today's log">
                                <i class="fa-solid fa-plus text-xs text-indigo-400"></i> Add Secondary Activity Today
                            </button>
                            ` : `
                            <!-- NORMAL UNCOMPLETED STATE -->
                            <!-- Header Bar -->
                            <div onclick="if(!event.target.closest('input') && !event.target.closest('button') && !event.target.closest('label')) openWorkoutModal('${nextStep.id}')" class="p-4 md:p-5 bg-slate-900 border-b border-slate-800 flex flex-row items-center justify-between md:grid md:grid-cols-12 md:items-center gap-3 md:gap-4 cursor-pointer hover:bg-slate-800/80 transition-colors relative overflow-hidden group">
                                
                                <!-- Background Watermark Icon Backdrop -->
                                <div id="watermark-icon-${nextStep.id}" class="absolute top-1/2 right-4 md:right-16 -translate-y-1/2 w-40 sm:w-48 md:w-56 h-40 sm:h-48 md:h-56 pointer-events-none select-none z-0 overflow-hidden flex items-center justify-center opacity-15 md:opacity-20 transition-all duration-300 group-hover:opacity-30 group-hover:scale-105 [&>div]:!w-full [&>div]:!h-full [&>svg]:!w-full [&>svg]:!h-full [&>i]:text-[130px] md:[&>i]:text-[160px]">
                                    ${iconSVG}
                                </div>

                                <!-- Left Section: Badges, Title & Time/Zone Pill (Flex-1 on Mobile, Cols 1-9 on Desktop) -->
                                <div class="flex flex-col min-w-0 flex-1 md:col-span-9 relative z-10">
                                    <!-- Top Row (Prep Badge, Time Readout & Subtle Z-X Zone Badge) -->
                                    <div class="flex items-center gap-2 flex-wrap mb-1">
                                        ${nextStep.jitPreparationTip ? `<button id="jit-badge-${nextStep.id}" onclick="event.stopPropagation(); openPrepTipModal(event, '${nextStep.id}')" class="text-[9px] font-extrabold uppercase tracking-widest text-amber-400 bg-amber-950/60 border border-amber-500/30 px-2 py-0.5 rounded-full hover:bg-amber-900/60 transition-colors cursor-pointer ${!nextStep.hasReadJitTip ? 'pulse-slow' : ''}">🔥 Prep</button>` : ''}
                                        ${(() => {
                const zoneInfo = getEffortZoneInfo(nextStep);
                const dur = getDisplayDuration(nextStep);
                let timeStr = "";
                if (nextStep.type === 'rest') timeStr = "Rest Day";
                else if (nextStep.targetDuration) timeStr = `${nextStep.targetDuration} mins`;
                else if (dur && !dur.toLowerCase().includes('mile')) timeStr = dur;
                else if (nextStep.type === 'strength') timeStr = "35 mins";
                else timeStr = "30 mins";

                return `
                                            <span class="text-sm md:text-base font-black text-indigo-400 flex items-center gap-1">
                                                <i class="fa-regular fa-clock text-xs md:text-sm text-indigo-400"></i> ${timeStr}
                                            </span>
                                            <span class="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-mono font-black border ${zoneInfo.bg} ${zoneInfo.color}">Z-${zoneInfo.zone}</span>
                                            `;
            })()}
                                    </div>

                                    <!-- Workout Title -->
                                    <h2 class="text-lg md:text-xl font-black text-white tracking-tight leading-snug flex items-center gap-1.5" title="${nextStep.workoutTitle}">
                                        <span class="line-clamp-2">${nextStep.workoutTitle}</span>
                                        <i class="fa-solid fa-chevron-right text-xs text-slate-500 group-hover:text-indigo-300 group-hover:translate-x-0.5 transition-all shrink-0" aria-hidden="true"></i>
                                    </h2>
                                    ${(() => {
                                        let prescriptionSubtitle = "";
                                        if (nextStep.type === 'rest') {
                                            prescriptionSubtitle = "Recovery Day";
                                        } else {
                                            const intervalMeta = (typeof getIntervalMetadata === 'function') ? getIntervalMetadata(nextStep) : null;
                                            if (intervalMeta && intervalMeta.repCount && intervalMeta.repDistance) {
                                                const paceStr = intervalMeta.targetPace ? ` • Target ~${intervalMeta.targetPace}/mi` : '';
                                                prescriptionSubtitle = `${intervalMeta.repCount}x ${intervalMeta.repDistance}${paceStr}`;
                                            } else if (nextStep.targetDistance) {
                                                let paceHint = "";
                                                if (nextStep.targetPaceZone) {
                                                    const midPace = typeof parsePaceToMidpoint === 'function' ? parsePaceToMidpoint(nextStep.targetPaceZone) : nextStep.targetPaceZone;
                                                    if (midPace && midPace.includes(':')) {
                                                        paceHint = ` • Target ~${midPace}/mi`;
                                                    }
                                                }
                                                prescriptionSubtitle = `${nextStep.targetDistance} Miles${paceHint}`;
                                            } else if (nextStep.type === 'strength' || nextStep.strengthGuideReference || nextStep.workoutCategory === 'strength') {
                                                let guide = null;
                                                let guidesList = (typeof userProfileData !== 'undefined' && userProfileData) ? (userProfileData.currentStrengthGuides || []) : [];
                                                if (nextStep.strengthGuideReference && guidesList.length > 0) {
                                                    guide = guidesList.find(g => g.id && g.id.toLowerCase() === nextStep.strengthGuideReference.toString().toLowerCase().trim());
                                                }
                                                const isCirc = Boolean(nextStep.isCircuit || (guide && guide.isCircuit) || (typeof nextStep.circuitRounds === 'number' && nextStep.circuitRounds > 1) || (guide && guide.circuitRounds > 1));
                                                const rounds = (typeof nextStep.circuitRounds === 'number' && nextStep.circuitRounds > 0) ? nextStep.circuitRounds : (guide && typeof guide.circuitRounds === 'number' && guide.circuitRounds > 0 ? guide.circuitRounds : 3);
                                                
                                                if (isCirc) {
                                                    prescriptionSubtitle = `Circuit • ${rounds} Rounds`;
                                                } else if (nextStep.strengthGuideReference) {
                                                    prescriptionSubtitle = `Strength Guide ${nextStep.strengthGuideReference}`;
                                                } else {
                                                    prescriptionSubtitle = "Strength & Mobility Session";
                                                }
                                            } else if (nextStep.targetDuration) {
                                                prescriptionSubtitle = `${nextStep.targetDuration} mins prescribed`;
                                            }
                                        }

                                        return prescriptionSubtitle ? `
                                        <p class="text-[11px] sm:text-xs text-indigo-300/80 font-medium font-mono mt-0.5 truncate flex items-center gap-1.5">
                                            <span class="w-1.5 h-1.5 rounded-full bg-indigo-400 shrink-0"></span>
                                            <span>${prescriptionSubtitle}</span>
                                        </p>
                                        ` : '';
                                    })()}
                                </div>

                                <!-- Right Section: Action Controls Station (Stacked Checkbox + Log Button on Mobile, Horizontal on Desktop) -->
                                <div class="focus-action-controls-station flex flex-col md:flex-row items-center justify-center md:justify-end gap-1.5 shrink-0 relative z-10 md:col-span-3 self-center">
                                    ${nextStep.type === 'rest' ? `
                                    <button onclick="event.stopPropagation(); quickCompleteWorkout('${nextStep.id}', false, 'rest');" class="w-12 h-12 md:w-auto md:px-4 md:py-2 rounded-xl bg-teal-500/20 hover:bg-teal-500/30 text-teal-300 border-2 border-teal-500/60 font-black text-xs transition-all flex items-center justify-center gap-2 cursor-pointer shadow-md shadow-teal-950/40 active:scale-95" title="Confirm Rest Day">
                                        <i class="fa-solid fa-check text-xl md:text-sm text-teal-300"></i> <span class="hidden md:inline text-teal-200 font-extrabold">Confirm Rest</span>
                                    </button>
                                    ` : `
                                    <button id="quick-btn-${nextStep.id}" onclick="event.stopPropagation(); quickCompleteWorkout('${nextStep.id}', ${isBenchmark}, '${nextStep.type}');" class="w-12 h-12 md:w-auto md:px-4 md:py-2 rounded-xl bg-teal-500/20 hover:bg-teal-500/30 text-teal-300 border-2 border-teal-500/60 font-black text-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow-md shadow-teal-950/40 active:scale-95" title="Quick Complete (Target Defaults)">
                                        <i class="fa-solid fa-check text-xl md:text-sm text-teal-300"></i> <span class="hidden md:inline text-teal-200 font-extrabold">Quick Complete</span>
                                    </button>
                                    <button id="log-btn-${nextStep.id}" onclick="event.stopPropagation(); toggleGatekeeper('${nextStep.id}');" class="w-12 h-8 md:w-auto md:px-3.5 md:py-2 bg-slate-900/90 hover:bg-slate-800 text-slate-400 hover:text-slate-200 border border-slate-800 hover:border-slate-700 rounded-xl text-xs font-semibold transition-all cursor-pointer flex items-center justify-center gap-1 shadow-sm active:scale-95">
                                        <span class="hidden md:inline-block"><i class="fa-solid fa-sliders text-[11px] mr-1"></i></span><span>Log</span>
                                    </button>
                                    <button id="cancel-btn-${nextStep.id}" onclick="event.stopPropagation(); toggleGatekeeper('${nextStep.id}', false);" class="hidden w-12 h-7 md:w-auto md:px-3 md:py-1.5 bg-slate-800/80 hover:bg-rose-500/20 text-slate-400 hover:text-rose-300 border border-slate-700/60 rounded-xl text-[11px] font-bold transition-all flex items-center justify-center cursor-pointer active:scale-95" title="Cancel">
                                        <span class="hidden md:inline-block"><i class="fa-solid fa-xmark text-xs mr-1"></i></span><span>Cancel</span>
                                    </button>
                                    `}
                                </div>
                            </div>

                            <!-- Body: Details and Logging -->
                            <div id="card-body-${nextStep.id}" class="p-4 md:p-5 hidden">
                                <div id="activity-details-${nextStep.id}" class="hidden"></div>
                                <div id="gatekeeper-form-container-${nextStep.id}" class="flex flex-col w-full hidden">
                                    <div id="gatekeeper-form-${nextStep.id}" class="flex flex-col gap-3 relative w-full">
                                        <div class="flex items-center justify-between border-b border-slate-800/60 pb-2 mb-1">
                                            <span class="block text-xs font-black text-indigo-300 uppercase tracking-wider m-0">
                                                Log Workout Metrics
                                            </span>
                                            <div class="flex items-center gap-2">
                                                ${nextStep.type !== 'rest' ? `
                                                <button onclick="openAlternativeModal('${nextStep.id}')" class="bg-slate-800/40 hover:bg-slate-700/60 text-slate-500 hover:text-slate-400 border border-slate-800/50 hover:border-slate-700 px-2.5 py-1 rounded-lg text-[10px] font-bold transition-all flex items-center gap-1 cursor-pointer">
                                                    <i class="fa-solid fa-shuffle text-[9px]"></i> Alternative
                                                </button>
                                                ` : ''}
                                            </div>
                                        </div>

                                        ${nextStep.type !== 'rest' ? `
                                        <div class="flex flex-col gap-3">
                                            ${(nextStep.targetDistance || ['run', 'walk', 'bike', 'swim', 'easy', 'fast', 'long', 'tempo', 'interval', 'recovery', 'base', 'aerobic'].includes(nextStep.type?.toLowerCase())) ? `
                                                ${(() => {
                                                    const intervalMeta = getIntervalMetadata(nextStep);
                                                    if (intervalMeta) {
                                                        const repParts = (typeof parseRepValueAndUnit === 'function')
                                                            ? parseRepValueAndUnit(intervalMeta.repDistance, intervalMeta.intervalType)
                                                            : { val: intervalMeta.repDistance, unit: '' };

                                                        return `
                                                        <div class="flex flex-col gap-1 w-full m-0 p-0">
                                                            <!-- Table Header -->
                                                            <div class="grid grid-cols-[48px_1fr_1fr] items-center gap-2 w-full px-2 text-[9px] font-bold uppercase tracking-wider mb-1 select-none">
                                                                <span class="text-left text-amber-400/90 pl-1">Reps</span>
                                                                <span class="text-center text-slate-400">Interval</span>
                                                                <span class="text-center text-indigo-300/90">${intervalMeta.intervalType === 'time' ? 'Avg. Pace' : 'Avg. Time'}</span>
                                                            </div>

                                                            <!-- Master Summary Row -->
                                                            <div class="grid grid-cols-[48px_1fr_1fr] items-center gap-2 w-full px-2 py-0.5">
                                                                <!-- 1. Reps Column -->
                                                                <div class="flex items-center justify-start">
                                                                    <input id="interval-reps-input-${nextStep.id}" type="number" min="1" max="50" value="${intervalMeta.repCount}" oninput="recalculateIntervalPace('${nextStep.id}', true)" class="w-10 bg-amber-500/10 border border-amber-500/20 rounded-lg text-center font-bold text-amber-400 focus:outline-none focus:border-amber-400 text-xs sm:text-sm font-mono py-1" title="Editable Rep Count">
                                                                </div>

                                                                <!-- 2. Interval Column -->
                                                                <div class="flex items-center justify-center">
                                                                    <div class="flex items-center justify-center gap-0.5 bg-slate-900/60 border border-slate-800/80 rounded-lg px-2 py-1" title="Target Interval ${intervalMeta.intervalType === 'time' ? 'Duration' : 'Distance'}">
                                                                        ${intervalMeta.intervalType === 'time' ? `
                                                                            <input id="interval-dur-min-${nextStep.id}" type="number" min="0" max="120" value="${intervalMeta.defaultDurMin !== undefined ? intervalMeta.defaultDurMin : 5}" oninput="recalculateIntervalPace('${nextStep.id}', true)" class="w-7 sm:w-8 bg-transparent text-center font-bold text-white focus:outline-none text-xs sm:text-sm font-mono" title="Interval Duration Minutes">
                                                                            <span class="text-slate-500 font-bold text-xs">:</span>
                                                                            <input id="interval-dur-sec-${nextStep.id}" type="number" min="0" max="59" value="${intervalMeta.defaultDurSec !== undefined ? intervalMeta.defaultDurSec : '15'}" oninput="recalculateIntervalPace('${nextStep.id}', true)" class="w-7 sm:w-8 bg-transparent text-center font-bold text-white focus:outline-none text-xs sm:text-sm font-mono" title="Interval Duration Seconds">
                                                                            <span class="text-[9px] text-slate-400 font-bold uppercase ml-0.5 select-none">min</span>
                                                                        ` : `
                                                                            <input id="interval-dist-val-${nextStep.id}" type="number" min="0" step="any" value="${repParts.val}" oninput="recalculateIntervalPace('${nextStep.id}', true)" class="w-10 sm:w-12 bg-transparent text-center font-bold text-white focus:outline-none text-xs sm:text-sm font-mono" title="Interval Distance">
                                                                            <span class="text-[9px] text-slate-400 font-bold uppercase ml-0.5 select-none">${repParts.unit || 'm'}</span>
                                                                        `}
                                                                    </div>
                                                                </div>

                                                                <!-- 3. Avg. Pace Column -->
                                                                <div class="flex items-center justify-center">
                                                                    <div id="interval-avg-inputs-container-${nextStep.id}" class="flex items-center justify-center gap-0.5 bg-indigo-950/30 border border-indigo-500/20 rounded-lg px-2 py-1">
                                                                        <input id="interval-avg-min-${nextStep.id}" type="number" min="0" max="60" placeholder="Min" value="${intervalMeta.defaultPaceMin !== undefined ? intervalMeta.defaultPaceMin : 7}" oninput="recalculateIntervalPace('${nextStep.id}', true)" class="w-7 sm:w-8 bg-transparent text-center font-bold text-indigo-100 focus:outline-none text-xs sm:text-sm font-mono" title="Pace Minutes">
                                                                        <span class="text-indigo-400/60 font-bold text-xs">:</span>
                                                                        <input id="interval-avg-sec-${nextStep.id}" type="number" min="0" max="59" placeholder="Sec" value="${intervalMeta.defaultPaceSec !== undefined ? intervalMeta.defaultPaceSec : '15'}" oninput="recalculateIntervalPace('${nextStep.id}', true)" class="w-7 sm:w-8 bg-transparent text-center font-bold text-indigo-100 focus:outline-none text-xs sm:text-sm font-mono" title="Pace Seconds">
                                                                        <span class="text-[9px] text-indigo-400/80 font-bold uppercase ml-0.5 select-none">${intervalMeta.intervalType === 'time' ? '/mi' : ''}</span>
                                                                    </div>
                                                                    <div id="interval-avg-badge-container-${nextStep.id}" class="hidden">
                                                                        <div class="flex items-center justify-center gap-0.5 px-2 py-1">
                                                                            <span id="interval-avg-badge-display-${nextStep.id}" class="font-bold text-indigo-200 font-mono text-xs sm:text-sm">--:--</span>
                                                                            <span class="text-[9px] text-indigo-400/80 font-bold uppercase ml-0.5 select-none">${intervalMeta.intervalType === 'time' ? '/mi' : ''}</span>
                                                                        </div>
                                                                    </div>
                                                                </div>
                                                            </div>

                                                            <!-- Hidden Standard Log Inputs (populated dynamically) -->
                                                            <input id="logged-distance-${nextStep.id}" type="hidden" value="${defaultDistance}">
                                                            <input id="logged-min-${nextStep.id}" type="hidden" value="${defaultMin}">
                                                            <input id="logged-sec-${nextStep.id}" type="hidden" value="${defaultSec}">

                                                            <div id="interval-splits-container-${nextStep.id}" class="hidden flex flex-col gap-1 w-full border-t border-slate-800/40 pt-1 mt-1">
                                                                <button type="button" onclick="toggleAdvancedRepSplits('${nextStep.id}')" class="w-full flex items-center justify-between text-[11px] font-medium text-slate-500 hover:text-slate-400 transition-colors px-2 py-0.5 cursor-pointer select-none">
                                                                    <span class="text-[11px] font-medium text-slate-500 hover:text-slate-400 transition-colors" id="interval-splits-title-${nextStep.id}">
                                                                        Advanced Rep splits
                                                                    </span>
                                                                    <span class="text-[10px] text-slate-500 flex items-center gap-1">
                                                                        <span id="rep-split-count-badge-${nextStep.id}" class="hidden"></span>
                                                                        <i class="fa-solid fa-chevron-down text-[8px] transition-transform duration-200" id="rep-split-chevron-${nextStep.id}"></i>
                                                                    </span>
                                                                </button>
                                                                
                                                                <div id="advanced-rep-body-${nextStep.id}" class="hidden flex flex-col gap-1 mt-1 w-full m-0 p-0">
                                                                    <div id="rep-rows-grid-${nextStep.id}" class="flex flex-col gap-1 w-full m-0 p-0"></div>
                                                                </div>
                                                            </div>
                                                        </div>
                                                        `;
                                                    } else {
                                                        return `
                                                        <div class="flex items-center bg-slate-900 p-2 rounded-xl border border-slate-800 w-max">
                                                            <input id="logged-distance-${nextStep.id}" type="number" step="0.01" min="0" placeholder="Dist" value="${defaultDistance}" class="w-12 bg-transparent text-center font-bold text-white focus:outline-none text-xs">
                                                            <span class="text-[10px] text-slate-500 font-semibold uppercase tracking-wider ml-1 mr-3">mi</span>
                                                            
                                                            <div class="w-px h-4 bg-slate-700 mx-1"></div>
                                                            
                                                            <input id="logged-min-${nextStep.id}" type="number" min="0" max="60" placeholder="Min" value="${defaultMin}" class="w-10 bg-transparent text-center font-bold text-white focus:outline-none text-xs ml-3">
                                                            <span class="text-slate-650 font-bold text-xs">:</span>
                                                            <input id="logged-sec-${nextStep.id}" type="number" min="0" max="59" placeholder="Sec" value="${defaultSec}" class="w-10 bg-transparent text-center font-bold text-white focus:outline-none text-xs">
                                                            <span class="text-[10px] text-slate-500 font-semibold uppercase tracking-wider ml-1 mr-1">/ mi</span>
                                                        </div>
                                                        `;
                                                    }
                                                })()}
                                            ` : `
                                            <div class="flex items-center gap-1.5 bg-slate-900 p-2 rounded-xl border border-slate-800 w-max">
                                                <input id="logged-duration-${nextStep.id}" type="number" min="0" placeholder="Time" class="w-16 bg-transparent text-center font-bold text-white focus:outline-none text-xs">
                                                <span class="text-[10px] text-slate-500 font-semibold uppercase tracking-wider ml-1 mr-1">mins</span>
                                            </div>
                                            `}
                                            <div class="flex items-center gap-1.5 mt-1 w-full">
                                                ${(() => {
                                                    const selRpe = nextStep.rpeScore || nextStep.targetRPE || 2;
                                                    const defaultHr = typeof calculateHrForZone === 'function' ? calculateHrForZone(selRpe) : '';
                                                    return `
                                                    <!-- Effort Zone Selection (Compact & Truncated on Mobile, Expands on Tap) -->
                                                    <div class="flex-1 min-w-0">
                                                        <select id="logged-rpe-${nextStep.id}" class="w-full bg-slate-900 border border-slate-800/80 text-slate-200 text-xs font-bold py-2 px-2 rounded-xl focus:outline-none focus:border-indigo-500 cursor-pointer truncate" onchange="if(typeof calculateHrForZone === 'function') document.getElementById('logged-hr-${nextStep.id}').value = calculateHrForZone(this.value)" title="Effort Zone">
                                                            <option value="" disabled ${!selRpe ? 'selected' : ''}>Select Zone</option>
                                                            <option value="1" ${selRpe == '1' ? 'selected' : ''}>Zone - 1 (Recovery / Very Light)</option>
                                                            <option value="2" ${selRpe == '2' ? 'selected' : ''}>Zone - 2 (Easy / Conversational)</option>
                                                            <option value="3" ${selRpe == '3' ? 'selected' : ''}>Zone - 3 (Moderate / Steady)</option>
                                                            <option value="4" ${selRpe == '4' ? 'selected' : ''}>Zone - 4 (Hard / Threshold)</option>
                                                            <option value="5" ${selRpe == '5' ? 'selected' : ''}>Zone - 5 (Max Effort / Failure)</option>
                                                        </select>
                                                    </div>
                                                    <!-- Heart Rate (BPM) Badge -->
                                                    <div class="bg-slate-900 border border-slate-800/80 px-2 py-1.5 rounded-xl flex items-center justify-center gap-1 w-[72px] shrink-0" title="Average Heart Rate for this Effort Zone">
                                                        <input type="number" id="logged-hr-${nextStep.id}" value="${defaultHr}" class="w-9 bg-transparent text-slate-200 text-xs font-bold text-center focus:outline-none placeholder-slate-600 font-mono" placeholder="HR">
                                                        <span class="text-[9px] text-slate-500 font-bold uppercase select-none">BPM</span>
                                                    </div>
                                                    <!-- Date Picker -->
                                                    <div class="bg-slate-900 py-1.5 px-2 rounded-xl border border-slate-800/80 flex items-center justify-between w-[115px] sm:w-[130px] shrink-0">
                                                        <input id="logged-date-${nextStep.id}" type="date" value="${todayLocalStr}" class="w-full bg-transparent font-bold text-white focus:outline-none text-xs cursor-pointer select-none">
                                                    </div>
                                                    `;
                                                })()}
                                            </div>
                                            <div class="w-full mt-1">
                                                <textarea id="logged-notes-${nextStep.id}" class="w-full bg-slate-900 border border-slate-800 text-slate-200 text-xs p-3 rounded-xl focus:outline-none focus:border-indigo-500 placeholder-slate-600 resize-none h-16" placeholder="Add workout notes or splits...">${nextStep.actualLoggedNotes || ''}</textarea>
                                            </div>
                                            <!-- Optional Collapsed Tweak Capture (Option B: zero friction on normal workouts) -->
                                            <div class="w-full mt-1">
                                                <button type="button" id="log-tweak-toggle-${nextStep.id}" onclick="event.stopPropagation(); const b=document.getElementById('log-tweak-box-${nextStep.id}'); if(b) b.classList.toggle('hidden');"
                                                    class="text-[11px] font-bold text-amber-300/80 hover:text-amber-200 bg-amber-500/10 hover:bg-amber-500/15 border border-amber-500/25 px-2.5 py-1 rounded-lg transition-all cursor-pointer inline-flex items-center gap-1.5">
                                                    <i class="fa-solid fa-bandage text-[10px]"></i> Feeling a tweak? (Optional)
                                                </button>
                                                <div id="log-tweak-box-${nextStep.id}" class="hidden mt-2 p-2.5 rounded-xl bg-amber-950/25 border border-amber-500/30 flex flex-col sm:flex-row gap-2">
                                                    <input type="text" id="log-tweak-area-${nextStep.id}" maxlength="60" placeholder="Area (e.g., Left Calf, Right Knee)"
                                                        class="flex-1 bg-slate-950 border border-slate-800 focus:border-amber-500 rounded-lg px-2.5 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none">
                                                    <select id="log-tweak-rating-${nextStep.id}"
                                                        class="bg-slate-950 border border-slate-800 focus:border-amber-500 rounded-lg px-2 py-1.5 text-xs text-amber-200 font-bold focus:outline-none cursor-pointer">
                                                        <option value="4">4/5 — Mild</option>
                                                        <option value="3" selected>3/5 — Nagging</option>
                                                        <option value="2">2/5 — Painful</option>
                                                        <option value="1">1/5 — Can't Train</option>
                                                    </select>
                                                </div>
                                            </div>
                                            ${(nextStep.type !== 'rest' && nextStep.type !== 'strength') || isSpeed ? `
                                            <div class="flex items-center gap-1.5 w-full mt-1">
                                                <input type="file" id="workout-file-upload-${nextStep.id}" accept=".gpx,.tcx,.json,.txt" class="hidden" onchange="handleWorkoutFileUpload(this, '${nextStep.id}')">
                                                <button type="button" onclick="document.getElementById('workout-file-upload-${nextStep.id}').click()" class="bg-indigo-650/10 hover:bg-indigo-650/20 text-indigo-400 border border-indigo-500/20 px-3 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer w-full">
                                                    <i class="fa-solid fa-file-arrow-up"></i> Upload Run Data (GPX/TCX)
                                                </button>
                                            </div>
                                            ` : ''}
                                        </div>
                                        ` : `
                                        <!-- Rest Day Context -->
                                        <div class="flex items-center gap-1.5 bg-slate-900 p-2 rounded-xl border border-slate-800 w-max">
                                            <input id="logged-date-${nextStep.id}" type="date" value="${todayLocalStr}" class="bg-transparent font-bold text-white focus:outline-none text-xs cursor-pointer select-none">
                                        </div>
                                        `}
                                        <p id="workout-file-status-${nextStep.id}" class="text-[10px] text-slate-500 font-semibold italic ml-1 mt-2 hidden"></p>
                                        <p id="gatekeeper-warn-${nextStep.id}" class="text-[11px] text-rose-450 mt-2 font-medium hidden">⚠️ Please ensure all fields are valid before submitting.</p>
                                        
                                        <!-- Bottom Ergonomic Form Actions (Submit & Cancel) -->
                                        <div class="flex items-center gap-2 mt-2 pt-3 border-t border-slate-800/80 w-full">
                                            <button type="button" onclick="event.stopPropagation(); submitWorkout('${nextStep.id}', ${isBenchmark}, '${nextStep.type}');" class="flex-1 py-2.5 px-4 bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold rounded-xl text-xs sm:text-sm transition-all shadow-md shadow-emerald-950/40 flex items-center justify-center gap-1.5 cursor-pointer active:scale-98">
                                                <i class="fa-solid fa-check text-xs"></i> Submit Workout Metrics
                                            </button>
                                            <button type="button" onclick="event.stopPropagation(); toggleGatekeeper('${nextStep.id}', false);" class="py-2.5 px-3.5 bg-slate-800/80 hover:bg-slate-700 text-slate-400 hover:text-slate-200 border border-slate-700/60 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1 cursor-pointer active:scale-98">
                                                Cancel
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            <!-- Compact 2-Action Footer Bar (Modify | + Other) -->
                            <div class="px-3.5 py-1.5 bg-slate-900/45 border-t border-slate-800/70 flex items-center justify-between gap-2">
                                <button type="button" onclick="event.stopPropagation(); openSwapModifyModal('${nextStep.id}')" title="Modify, swap, or take a recovery day" class="px-2.5 py-1 rounded-lg bg-slate-800/60 hover:bg-slate-700/80 text-slate-300 hover:text-white border border-slate-700/60 text-[11px] font-bold transition-all inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap">
                                    <i class="fa-solid fa-sliders text-[10px] text-slate-400"></i> Modify
                                </button>
                                <button type="button" onclick="event.stopPropagation(); openAddActivityModal(${nextStep.sequenceOrder || 1}, { defaultTab: 'log', askCoach: true })" title="Log another activity you did today" class="px-2.5 py-1 rounded-lg bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-300 hover:text-white border border-indigo-500/25 text-[11px] font-bold transition-all inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap">
                                    <i class="fa-solid fa-plus text-[10px]"></i> Other
                                </button>
                            </div>
                        </div>
                        `}
                    </div>
                </div>
            `;


        // ========================================================
        // 1. NORMALIZE ACTIVITIES FOR THIS WORKOUT (COCKPIT STATE)
        // ========================================================
        let displayActivities = [];
        let guidesToSearch = [];
        if (typeof userProfileData !== 'undefined') {
            const isSimpleChecked = document.getElementById('simple-mode-toggle') && document.getElementById('simple-mode-toggle').checked;
            guidesToSearch = (isSimpleChecked && userProfileData.simpleStrengthGuides) ? userProfileData.simpleStrengthGuides : userProfileData.currentStrengthGuides;
        }
        if ((!guidesToSearch || guidesToSearch.length === 0) && typeof getDefaultStrengthGuides === 'function') {
            guidesToSearch = getDefaultStrengthGuides();
        }

        const findStrengthGuide = (guides, step, actRef) => {
            if (!guides || guides.length === 0) return null;
            
            // 1. Strict ID Match (e.g. actRef === "A")
            if (actRef) {
                const exactMatch = guides.find(g => g.id && g.id.toLowerCase() === actRef.toString().toLowerCase().trim());
                if (exactMatch) return exactMatch;
            }

            // 2. Strict ID Match from step.strengthGuideReference
            if (step && step.strengthGuideReference) {
                const stepMatch = guides.find(g => g.id && g.id.toLowerCase() === step.strengthGuideReference.toString().toLowerCase().trim());
                if (stepMatch) return stepMatch;
            }

            // 3. Fallback to first guide
            return guides[0] || null;
        };

        // Explicit Schema-Driven Circuit Identification
        let isCircuit = !!(nextStep.isCircuit || (typeof nextStep.circuitRounds === 'number' && nextStep.circuitRounds > 1));
        let circuitRounds = typeof nextStep.circuitRounds === 'number' && nextStep.circuitRounds > 0 ? nextStep.circuitRounds : 1;

        let expandedGuideForStep = false;
        const mapGuideExercisesToActivities = (guide, baseAct = {}) => {
            if (!guide || !Array.isArray(guide.exercises) || guide.exercises.length === 0) return [];
            if (typeof guide.circuitRounds === 'number' && guide.circuitRounds > 0) {
                circuitRounds = guide.circuitRounds;
            }
            if (guide.isCircuit !== undefined) {
                isCircuit = !!guide.isCircuit;
            }
            return guide.exercises.map(ex => {
                let sets = typeof ex.sets === 'number' ? ex.sets : 1;
                let extractedReps = "";
                if (ex.targetValue) {
                    extractedReps = ex.targetValue.toString();
                }

                const exTargetType = ex.targetType || 'reps';
                const exTargetUnit = ex.targetUnit || (exTargetType === 'seconds' ? 'seconds' : (exTargetType === 'time' ? 'mins' : (exTargetType === 'distance' ? 'mi' : 'reps')));

                return {
                    ...baseAct, // Inherits base styling/flags
                    name: ex.name,
                    type: 'work',
                    exerciseKey: ex.exerciseKey,
                    targetType: exTargetType,
                    targetValue: ex.targetValue || null,
                    targetUnit: exTargetUnit,
                    targetPace: null, // Ensure pace from container doesn't bleed
                    minimumViableTarget: ex.minimumViableTarget,
                    isPerSide: !!ex.isPerSide,
                    restSeconds: ex.restSeconds || null,
                    circuitRestSeconds: ex.circuitRestSeconds || null,
                    equipmentRequired: ex.equipmentRequired || 'Bodyweight',
                    coachingCue: ex.coachingCue || ex.description || '',
                    repsDistanceTime: ex.setsReps || '',
                    description: ex.coachingCue || ex.description || '',
                    sets: sets,
                    extractedReps: extractedReps,
                    isExpandedStrength: true
                };
            });
        };

        if (nextStep.activities && Array.isArray(nextStep.activities)) {
            nextStep.activities.forEach(act => {
                // Check explicit activity properties
                if (act.isCircuit || (typeof act.circuitRounds === 'number' && act.circuitRounds > 1)) {
                    isCircuit = true;
                    if (typeof act.circuitRounds === 'number' && act.circuitRounds > 1) {
                        circuitRounds = act.circuitRounds;
                    } else if (circuitRounds === 1) {
                        circuitRounds = 3;
                    }
                }

                // Protect running/cardio activities from ever being replaced by a strength guide
                const isCardioOrRun = /run|jog|walk|stride|sprint|interval|bike|swim|cycle|treadmill|rowing|warm-up|cool-down|cooldown|warmup/i.test(act.name);

                // An activity is ONLY a strength guide placeholder if:
                // 1. It is NOT a cardio/run/walk activity
                // 2. act.type === 'work'
                // 3. It explicitly specifies strengthGuideReference OR its name is a strength circuit placeholder OR the workout category is strictly strength
                const isStrengthGuidePlaceholder = !isCardioOrRun && act.type === 'work' && !expandedGuideForStep && (
                    act.strengthGuideReference ||
                    /circuit|routine|strength guide|strength circuit/i.test(act.name) ||
                    ((nextStep.workoutCategory === 'strength' || nextStep.type === 'strength') && nextStep.strengthGuideReference)
                );

                if (isStrengthGuidePlaceholder) {
                    const guideRef = act.strengthGuideReference || nextStep.strengthGuideReference || act.name;
                    const guide = findStrengthGuide(guidesToSearch, nextStep, guideRef);

                    if (guide && guide.exercises && guide.exercises.length > 0) {
                        expandedGuideForStep = true;
                        displayActivities.push(...mapGuideExercisesToActivities(guide, act));
                        return;
                    }
                }

                // Standard / Cardio / Regular Activity (Preserve intact)
                const inferredType = act.type || (/warm|prep/i.test(act.name) ? 'prep' : (/cool|stretch|walk/i.test(act.name) && !/run/i.test(act.name) ? 'cool' : 'work'));
                displayActivities.push({
                    ...act,
                    type: inferredType,
                    sets: typeof act.sets === 'number' ? act.sets : 1,
                    targetValue: typeof act.targetValue === 'number' ? act.targetValue : null,
                    targetType: act.targetType || 'reps',
                    isPerSide: !!act.isPerSide
                });
            });
        }

        // Defensive fallback: if workout links to a Strength Guide but AI omitted a 'work' placeholder (e.g., only prep + cool), expand guide exercises between prep and cool
        if (!expandedGuideForStep && nextStep.strengthGuideReference && (nextStep.type === 'strength' || nextStep.workoutCategory === 'strength')) {
            const fallbackGuide = findStrengthGuide(guidesToSearch, nextStep, nextStep.strengthGuideReference);
            const expandedFallback = mapGuideExercisesToActivities(fallbackGuide);
            if (expandedFallback.length > 0) {
                expandedGuideForStep = true;
                const firstCoolIdx = displayActivities.findIndex(a => a && a.type === 'cool');
                if (firstCoolIdx !== -1) {
                    displayActivities.splice(firstCoolIdx, 0, ...expandedFallback);
                } else {
                    displayActivities.push(...expandedFallback);
                }
            }
        }

        // If circuit was explicitly flagged, guarantee circuitRounds >= 2
        if (isCircuit && circuitRounds <= 1) {
            circuitRounds = 3;
        }

        // Initialize State in Memory (hydrates any saved localStorage progress)
        if (typeof getOrCreateCockpitState === 'function') {
            getOrCreateCockpitState(nextStep.id, nextStep.workoutTitle, displayActivities, isCircuit, circuitRounds, !!nextStep.completed);
        }

        function formatActivityReps(actItem, isCirc) {
            if (!actItem) return '';
            if (typeof formatTargetDisplay === 'function') {
                const restStr = actItem.restSeconds ? ` • ${actItem.restSeconds}s rest` : '';
                const baseStr = formatTargetDisplay(actItem, { includeSets: !isCirc, isCircuit: isCirc, short: false });
                const suffix = isCirc ? ' per round' : '';
                return `${baseStr}${suffix}${restStr}`;
            }
            let text = (actItem.repsDistanceTime || '').trim();
            if (!text && !actItem.sets) return '';
            const sets = actItem.sets && actItem.sets > 1 ? `${actItem.sets} sets × ` : '';
            return `${sets}${text}`;
        }

        const hasActivities = displayActivities.length > 0;

        // ========================================================
        // 2. ASSEMBLE 2-PHASE HTML MODAL
        // ========================================================
        modalsAccumulator += `
                <!-- FULL SCREEN MODAL FOR WORKOUT (2-PHASE: WORKOUT LIST & 50/50 COCKPIT) -->
                <div id="workout-modal-${nextStep.id}" class="fixed inset-0 z-[9999] hidden bg-slate-950 flex flex-col overflow-hidden select-none">
                    
                    <!-- VIEW 1: WORKOUT LIST (CLEAN BRIEFING OVERVIEW) -->
                    <div id="workout-list-view-${nextStep.id}" class="flex flex-col h-full w-full relative overflow-hidden">
                        <!-- 2px Top Emerald Volume Line -->
                        <div id="workout-list-progress-bar-${nextStep.id}" class="h-0.5 bg-emerald-500 transition-all duration-300 w-0 shrink-0"></div>

                        <!-- Top Header Bar -->
                        <div class="bg-slate-900/95 backdrop-blur-md border-b border-slate-800 px-4 pt-3.5 pb-3 sm:px-5 z-30 shrink-0">
                            <div class="max-w-2xl mx-auto w-full flex flex-col gap-2.5">
                                <div class="flex items-center justify-between gap-3">
                                    <div class="flex items-center gap-3 min-w-0 flex-1">
                                        <div class="w-8 h-8 shrink-0 text-indigo-400 flex items-center justify-center">${iconSVG}</div>
                                        <div class="flex flex-col min-w-0 flex-1">
                                            <h2 class="text-base sm:text-lg font-black text-white tracking-tight truncate">${nextStep.workoutTitle}</h2>
                                            <div class="flex items-center gap-2 text-[11px] font-bold text-slate-400 font-mono">
                                                <span>${displayActivities.length} Movements</span>
                                                ${isCircuit ? `<span class="text-amber-400">• ${circuitRounds} Rounds</span>` : ''}
                                            </div>
                                        </div>
                                    </div>
                                    <button onclick="document.getElementById('workout-modal-${nextStep.id}').classList.add('hidden')" class="w-8 h-8 flex items-center justify-center rounded-full bg-slate-800/90 text-slate-400 hover:text-white hover:bg-slate-700 transition-colors border border-slate-700 shrink-0 cursor-pointer">
                                        <i class="fa-solid fa-times text-sm"></i>
                                    </button>
                                </div>
                                ${hasActivities ? `
                                <div id="workout-list-progress-dots-${nextStep.id}" class="flex items-center justify-center gap-1.5 sm:gap-2"></div>
                                ` : ''}
                            </div>
                        </div>

                        <!-- Scrollable List Body (Cleanly scrolls above bottom dock) -->
                        <div class="p-4 sm:p-6 md:p-8 max-w-2xl mx-auto w-full flex-1 overflow-y-auto min-h-0">
                            ${nextStep.targetInstructions ? `
                            <div class="mb-4 bg-slate-900/50 p-3.5 sm:p-4 rounded-2xl border border-slate-800/70 shadow-sm">
                                <p class="text-xs sm:text-sm text-slate-300 leading-relaxed font-medium">${nextStep.targetInstructions}</p>
                            </div>
                            ` : ''}

                            <div class="flex flex-col gap-2.5">
                                ${displayActivities.map((act, actIdx) => {
            const cue = act.coachingCue || act.description || '';
            const isWork = act.type === 'work';
            return `
                                    <div id="workout-list-item-${nextStep.id}-${actIdx}" onclick="startWorkoutCockpit('${nextStep.id}', ${actIdx})" class="flex flex-col gap-1 p-3.5 sm:p-4 rounded-2xl border ${isWork ? 'bg-slate-900/80 border-slate-800 hover:border-indigo-500/60' : 'bg-slate-900/30 border-slate-800/40 border-dashed'} transition-all cursor-pointer group hover:bg-slate-800/60 active:scale-98 shadow-sm">
                                        <div class="flex items-center justify-between gap-3">
                                            <div class="flex items-center gap-2.5 min-w-0">
                                                <span id="workout-list-badge-${nextStep.id}-${actIdx}" class="w-6 h-6 rounded-full ${isWork ? 'bg-slate-800 text-indigo-300 border border-slate-700' : 'bg-slate-800/50 text-slate-500'} flex items-center justify-center text-[11px] font-black font-mono shrink-0">${actIdx + 1}</span>
                                                <span class="text-xs sm:text-sm md:text-base font-bold text-slate-200 group-hover:text-white transition-colors truncate">${act.name}</span>
                                            </div>
                                            <span id="workout-list-cta-${nextStep.id}-${actIdx}" class="text-[11px] font-bold text-indigo-400 group-hover:text-indigo-300 shrink-0 flex items-center gap-1">Start <i class="fa-solid fa-play text-[8px]"></i></span>
                                        </div>
                                        <div class="flex items-center justify-between text-xs text-slate-400 pl-8.5">
                                            <span>${formatActivityReps(act, isCircuit)}</span>
                                            ${act.equipmentRequired && act.equipmentRequired !== 'Bodyweight' && act.equipmentRequired !== 'None' ? `<span class="text-[10px] text-slate-400 font-semibold bg-slate-800/80 px-2 py-0.5 rounded-md border border-slate-700/50">${act.equipmentRequired}</span>` : ''}
                                        </div>
                                        ${cue ? `<p class="text-[11px] text-slate-500 italic pl-8.5 mt-0.5 line-clamp-1">${cue}</p>` : ''}
                                    </div>
                                    `;
        }).join('')}
                            </div>
                        </div>

                        <!-- Docked Ergonomic Bottom Action Bar (Simple, Single-Line Thumb Reach) -->
                        <div class="bg-slate-950/95 backdrop-blur-xl border-t border-slate-800 px-4 py-3 z-30 shrink-0 shadow-2xl">
                            <div class="max-w-2xl mx-auto w-full flex items-center gap-2.5">
                                <!-- Secondary: Log Directly -->
                                <button onclick="document.getElementById('workout-modal-${nextStep.id}').classList.add('hidden'); toggleGatekeeper('${nextStep.id}', true)" class="h-12 px-4 bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-white border border-slate-800 rounded-full font-bold text-xs sm:text-sm transition-all flex items-center justify-center gap-1.5 cursor-pointer active:scale-95 shrink-0 whitespace-nowrap" title="Log workout directly">
                                    <i class="fa-solid fa-clipboard-check text-slate-400 text-xs"></i> Log
                                </button>

                                <!-- Optional: Restart Progress (only shown when in-progress) -->
                                ${hasActivities ? `
                                <button id="workout-list-restart-btn-${nextStep.id}" onclick="restartCockpitSession('${nextStep.id}')" class="hidden h-12 w-12 shrink-0 bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-white border border-slate-800 rounded-full items-center justify-center transition-all cursor-pointer active:scale-95" title="Restart workout progress">
                                    <i class="fa-solid fa-rotate-left text-xs"></i>
                                </button>

                                <!-- Primary: Start / Resume Workout -->
                                <button id="workout-list-start-btn-${nextStep.id}" onclick="startWorkoutCockpit('${nextStep.id}')" class="flex-1 h-12 px-6 bg-indigo-600 hover:bg-indigo-500 text-white font-extrabold text-sm rounded-full shadow-[0_0_20px_rgba(99,102,241,0.35)] transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-95 whitespace-nowrap">
                                    <i class="fa-solid fa-play text-xs text-indigo-200"></i> Start
                                </button>
                                ` : ''}
                            </div>
                        </div>
                    </div>

                    <!-- VIEW 2: WORKOUT COCKPIT (FULL-SCREEN FOCUS STAGE + EXPANDABLE QUEUE) -->
                    <div id="workout-cockpit-view-${nextStep.id}" class="hidden flex flex-col h-full w-full overflow-hidden select-none relative">
                        <!-- 2px Top Emerald Volume Line -->
                        <div id="cockpit-progress-bar-${nextStep.id}" class="h-0.5 bg-emerald-500 transition-all duration-300 w-0 shrink-0"></div>

                        <!-- Cockpit Header (Top Progress Objects Preserved) -->
                        <div class="bg-slate-900/95 backdrop-blur-md border-b border-slate-800 px-4 py-2.5 flex items-center justify-between z-30 shrink-0">
                            <button onclick="exitWorkoutCockpit('${nextStep.id}')" class="text-xs font-bold text-slate-400 hover:text-white flex items-center gap-1.5 px-2.5 py-1 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer">
                                <i class="fa-solid fa-list-ul text-[11px] text-indigo-400"></i> Overview
                            </button>
                            <div id="cockpit-progress-dots-${nextStep.id}" class="flex items-center gap-1.5 sm:gap-2 justify-center"></div>
                            <button onclick="document.getElementById('workout-modal-${nextStep.id}').classList.add('hidden'); exitWorkoutCockpit('${nextStep.id}')" class="w-7 h-7 flex items-center justify-center rounded-full bg-slate-800 text-slate-400 hover:text-white hover:bg-slate-700 transition-colors border border-slate-700 text-xs cursor-pointer">
                                <i class="fa-solid fa-times"></i>
                            </button>
                        </div>

                        <!-- Full-Screen Focus Stage -->
                        <div id="cockpit-hero-stage-${nextStep.id}" class="flex-1 min-h-0 bg-slate-950/90 px-5 py-3 md:p-8 flex flex-col items-center relative overflow-y-auto">
                            <!-- Populated dynamically by renderCockpitHeroStage() -->
                        </div>

                        <!-- Quiet Bottom Up-Next / Queue Trigger Bar -->
                        <div id="cockpit-upnext-bar-${nextStep.id}" class="shrink-0 bg-slate-900/90 backdrop-blur-md border-t border-slate-800/80 px-4 py-3 z-20">
                            <!-- Populated dynamically by renderCockpitUpNextBar() -->
                        </div>

                        <!-- Expandable Queue Sheet Drawer (Tap any exercise to jump) -->
                        <div id="cockpit-queue-drawer-${nextStep.id}" class="hidden fixed inset-0 z-40 flex flex-col justify-end bg-slate-950/75 backdrop-blur-xs" onclick="if(event.target === this) toggleCockpitQueueDrawer('${nextStep.id}', false)">
                            <div class="w-full max-w-2xl mx-auto bg-slate-900 border-t border-slate-800 sm:border sm:rounded-t-3xl rounded-t-3xl shadow-2xl flex flex-col max-h-[72vh] overflow-hidden">
                                <div class="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between shrink-0">
                                    <div class="flex flex-col">
                                        <span class="text-xs font-extrabold text-white tracking-tight">Workout Queue</span>
                                        <span class="text-[11px] text-slate-400 font-medium">Tap any movement to jump right to it</span>
                                    </div>
                                    <button onclick="toggleCockpitQueueDrawer('${nextStep.id}', false)" class="w-8 h-8 flex items-center justify-center rounded-full bg-slate-800 text-slate-400 hover:text-white hover:bg-slate-700 transition-colors border border-slate-700 text-xs cursor-pointer">
                                        <i class="fa-solid fa-times"></i>
                                    </button>
                                </div>
                                <div id="cockpit-playlist-${nextStep.id}" class="flex-1 overflow-y-auto p-3.5 flex flex-col gap-1.5">
                                    <!-- Populated dynamically by renderCockpitPlaylist() -->
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
                `;
    }
    htmlAccumulator += `</div>`;

    const isSlateFullyCompleted = dailySlate.every(w => w.completed);
    if (isSlateFullyCompleted && dailySlate.length > 0 && dailySlate.every(w => w.type === 'rest') && activeSequenceOrder !== null) {
        htmlAccumulator += `
            <div class="mt-4 p-3.5 rounded-2xl bg-teal-950/25 border border-teal-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
                <div class="text-teal-200/90">
                    <span class="font-bold text-teal-300">Rest Day Confirmed.</span> Want to tackle the next session early?
                </div>
                <button type="button" onclick="window.__yfBypassTodayRestLock = true; renderNextActivityCard();" class="px-3.5 py-2 rounded-xl bg-teal-500/20 hover:bg-teal-500/30 text-teal-200 border border-teal-500/40 font-extrabold text-xs transition-all cursor-pointer shrink-0 flex items-center gap-1.5">
                    <i class="fa-solid fa-bolt text-[10px]"></i> Feeling fresh? Start Next Workout Today
                </button>
            </div>`;
    }

    // Safe Post-Completion Optional Energy Stack (ONLY after checking off the first workout following a gapDays >= 2 pause)
    if (isSlateFullyCompleted && !isBlockFullyFinished && dailySlate.length === 1 && dailySlate[0].type !== 'rest') {
        const completedToday = dailySlate[0];
        const priorGapDays = computePreTodayPauseGapDays(todayLocalStr, activePhaseWorkouts, typeof cachedHistoryWorkouts !== 'undefined' ? cachedHistoryWorkouts : []);
        if (priorGapDays >= 2) {
            const stackCandidate = findSafeEnergyStackCandidate(completedToday, activePhaseWorkouts, renderSequenceOrder);
            if (stackCandidate) {
                const durChip = stackCandidate.targetDuration ? `${stackCandidate.targetDuration}m` : (getDisplayDuration(stackCandidate) || '');
                const labelBit = durChip ? `${stackCandidate.workoutTitle} • ${durChip}` : stackCandidate.workoutTitle;
                htmlAccumulator += `
                    <div id="optional-energy-stack-chip" class="mt-4 p-3.5 rounded-2xl bg-emerald-950/25 border border-emerald-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
                        <div class="text-slate-200 leading-relaxed">
                            <span class="font-extrabold text-emerald-300">Feeling good after that one?</span> Optionally pull <strong class="text-white">${labelBit}</strong> from Day ${stackCandidate.sequenceOrder} to do today, or call it a win!
                        </div>
                        <button type="button" id="btn-energy-stack-pull" onclick="pullComplementaryWorkoutToToday('${stackCandidate.id}', ${renderSequenceOrder})"
                            class="px-3.5 py-2 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-200 border border-emerald-500/40 font-extrabold text-xs transition-all cursor-pointer shrink-0 flex items-center gap-1.5">
                            <i class="fa-solid fa-bolt text-[10px]"></i> Pull to Today
                        </button>
                    </div>`;
            }
        }
    }
    if (isSlateFullyCompleted && renderSequenceOrder === (lastCompletedStep ? lastCompletedStep.sequenceOrder : null)) {
        // Find next available sequence
        const nextSequenceOrder = activePhaseWorkouts.find(w => w.sequenceOrder > renderSequenceOrder)?.sequenceOrder;
        if (nextSequenceOrder !== undefined) {
            const nextSlate = activePhaseWorkouts.filter(w => w.sequenceOrder === nextSequenceOrder);
            htmlAccumulator += `<div class="mt-8 border-t border-slate-800/60 pt-6">
                        <h3 class="text-sm font-bold text-slate-400 uppercase tracking-wider mb-4 flex items-center gap-2"><i class="fa-solid fa-calendar-day"></i> Tomorrow's Preview</h3>
                        <div class="space-y-4">`;

            for (let n of nextSlate) {
                const nIconSVG = icons[n.type] || icons.easy;
                htmlAccumulator += `
                        <div class="bg-slate-900/50 rounded-xl p-4 border border-slate-800">
                            <div class="flex items-center justify-between mb-2">
                                <span class="text-white font-bold">${n.workoutTitle}</span>
                                ${getDisplayDuration(n) ? `<span class="text-[10px] bg-slate-800 text-slate-300 px-2 py-0.5 rounded-full font-mono">${getDisplayDuration(n)}</span>` : ''}
                            </div>
                            <div class="flex items-start gap-3 mt-3">
                                <div class="mt-1 opacity-50 shrink-0 text-slate-500">${nIconSVG}</div>
                                <div>
                                    <p class="text-xs text-slate-400 leading-relaxed">${n.targetInstructions}</p>
                                </div>
                            </div>
                            ${n.jitPreparationTip ? `
                            <div class="mt-3 bg-amber-500/5 border border-amber-500/10 rounded-lg p-3 flex gap-3 relative overflow-hidden">
                                <div class="absolute -left-2 -top-2 opacity-5 pointer-events-none"><i class="fa-solid fa-fire text-4xl text-amber-500"></i></div>
                                <div class="mt-0.5 text-amber-500/50 shrink-0 z-10"><i class="fa-solid fa-lightbulb"></i></div>
                                <div class="z-10">
                                    <span class="block text-[10px] text-amber-500/70 uppercase tracking-wider font-bold mb-0.5">Preparation</span>
                                    <p class="text-[11px] text-slate-400 leading-relaxed">${n.jitPreparationTip}</p>
                                </div>
                            </div>
                            ` : ''}
                        </div>`;
            }
            htmlAccumulator += `</div></div>`;
        }
    }



    if (isBlockFullyFinished && allCompleted) {
        htmlAccumulator += buildBlockCompleteCardHTML(true);
    }

    // Guilt-Free Race Reschedule / Wrap-Up Escape Hatch when active slate contains an uncompleted Race Day
    if (dailySlate.some(w => w.isRaceDay && !w.completed)) {
        const whyText = userProfileData && (userProfileData.whyMotivation || userProfileData.why);
        htmlAccumulator += `
            <div class="mt-3 p-3.5 rounded-2xl bg-amber-950/20 border border-amber-500/25 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
                <div class="text-amber-200/90">
                    ${whyText ? `<span class="block text-[10px] font-bold uppercase tracking-wider text-amber-400">Remember Your Why</span><span class="italic">"${whyText}"</span>` : '<span class="font-semibold">Trust your training and run your own race today!</span>'}
                </div>
                <button onclick="openRaceRescheduleModal()" class="text-[11px] font-bold text-slate-400 hover:text-white bg-slate-900/80 border border-slate-700 px-3 py-1.5 rounded-xl cursor-pointer shrink-0">
                    Postponed / Sick?
                </button>
            </div>`;
    }

    htmlAccumulator += `</div>`;
    container.innerHTML = htmlAccumulator;

    let modalsRoot = document.getElementById('modals-root');
    if (!modalsRoot) {
        modalsRoot = document.createElement('div');
        modalsRoot.id = 'modals-root';
        document.body.appendChild(modalsRoot);
    }
    modalsRoot.innerHTML = modalsAccumulator;

    // Set default date values dynamically for all generated cards
    for (let i = 0; i < dailySlate.length; i++) {
        const nextStep = dailySlate[i];
        const datePicker = document.getElementById(`date-picker-${nextStep.id}`);
        if (datePicker) datePicker.value = todayLocalStr;

        const loggedDate = document.getElementById(`logged-date-${nextStep.id}`);
        if (loggedDate) loggedDate.value = todayLocalStr;
    }

    if (typeof initTouchWheelInputs === 'function') {
        initTouchWheelInputs(container);
        if (modalsRoot) initTouchWheelInputs(modalsRoot);
    }

    calculateTargetPaces();
    updateJITConsistencyBadge();
    if (typeof syncHomeNutritionTierToWorkout === 'function') {
        syncHomeNutritionTierToWorkout(dailySlate);
    }
}

function syncHomeNutritionTierToWorkout(dailySlate) {
    if (!Array.isArray(dailySlate) || dailySlate.length === 0) return;
    const pool = dailySlate.some(w => !w.completed) ? dailySlate.filter(w => !w.completed) : dailySlate;
    const isHard = pool.some(w =>
        w.isSpeedWorkout ||
        w.isBenchmark ||
        ['fast', 'tempo', 'interval', 'race'].includes((w.type || '').toLowerCase()) ||
        Number(w.targetRPE || 0) >= 4
    );
    const isRestOnly = pool.every(w => (w.type || '').toLowerCase() === 'rest');
    const tier = isHard ? 'hard' : (isRestOnly ? 'rest' : 'light');

    if (typeof switchNutritionTab === 'function') {
        switchNutritionTab(tier);
    }
    const badge = document.getElementById('home-nut-matched-badge');
    if (badge) {
        const labels = { rest: 'Matched: Recovery Fuel', light: 'Matched: Light / Steady Fuel', hard: 'Matched: High-Output Fuel' };
        badge.innerText = labels[tier] || 'Matched to Today';
        badge.classList.remove('hidden');
    }
}

function toggleStepCheck(activityId, completed) {
    let selectedDate = null;
    const updatePayload = {
        completed: completed
    };

    if (completed) {
        const dateEl = document.getElementById(`date-picker-${activityId}`) || document.getElementById('logged-date');
        if (dateEl && dateEl.value) {
            selectedDate = dateEl.value;
        } else {
            const d = typeof getAppNow === 'function' ? getAppNow() : new Date();
            selectedDate = typeof formatLocalDateYYYYMMDD === 'function'
                ? formatLocalDateYYYYMMDD(d)
                : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        }
        updatePayload.dateExecuted = selectedDate;

        const wObj = Array.isArray(activePhaseWorkouts) ? activePhaseWorkouts.find(w => w.id === activityId) : null;
        if (wObj) {
            const wType = (wObj.type || 'easy').toLowerCase();
            updatePayload.actualActivityType = wType;
            const inferredZone = wObj.targetRPE
                ? Number(wObj.targetRPE)
                : (wType === 'rest' ? 1 : (wObj.isSpeedWorkout || wObj.isBenchmark || ['fast', 'tempo', 'interval'].includes(wType) ? 4 : (wType === 'strength' ? 3 : 2)));
            updatePayload.effortZone = inferredZone;
        }
    } else {
        updatePayload.dateExecuted = null;
        updatePayload.actualLoggedPace = null;
        updatePayload.rpeScore = null;
        if (typeof firebase !== 'undefined' && firebase.firestore) {
            updatePayload.uploadedWorkoutFile = firebase.firestore.FieldValue.delete();
        }
    }

    db.collection("users").doc(userId).collection("active_phase").doc(activityId).update(updatePayload).then(() => {
        console.log("Workout checklist item updated successfully.");
        if (completed && typeof clearCockpitProgress === 'function') {
            clearCockpitProgress(activityId);
        }
    }).catch(err => {
        console.error("Error writing checkmark to cloud: ", err);
    });
}

function toggleActivityCheck(btn, stepId, actIdx) {
    // If we are UNCHECKING a timer checkbox, reset it to the timer UI
    if (btn.classList.contains('bg-teal-500') && btn.dataset.isTimer === 'true') {
        const duration = btn.dataset.duration;
        const rest = btn.dataset.rest;
        const isPerSide = btn.dataset.perSide === 'true';

        const mount = document.getElementById(`timer-mount-${stepId}-${actIdx}`);
        if (mount) {
            mount.dataset.side = '1';
            mount.innerHTML = `
                        <button id="act-timer-btn-${stepId}-${actIdx}" onclick="event.stopPropagation(); startWorkoutTimer('${stepId}', ${actIdx}, ${duration}, ${rest}, false, ${isPerSide});" class="w-14 h-14 rounded-full border-2 border-indigo-500 bg-indigo-900/30 flex flex-col items-center justify-center transition-all hover:bg-indigo-800/50 hover:scale-110 shrink-0 relative overflow-hidden group shadow-[0_0_15px_rgba(99,102,241,0.3)]" title="Start Timer">
                            <i class="fa-solid fa-play text-indigo-400 text-[14px] ml-1 mb-0.5 group-hover:text-white transition-colors"></i>
                            <span class="text-[10px] font-bold text-indigo-300 group-hover:text-white transition-colors">${duration}s</span>
                        </button>
                        <div id="active-timer-ui-${stepId}-${actIdx}" class="hidden items-center gap-3"></div>
                    `;
        }

        // Restore container styles
        const container = document.getElementById(`act-container-${stepId}-${actIdx}`);
        if (container) {
            container.classList.remove('opacity-50', 'scale-[0.98]', 'border-slate-700/50');
            container.classList.add('shadow-[0_0_15px_rgba(79,70,229,0.1)]', 'border-indigo-500/30');
            const tip = document.getElementById(`strength-tip-${stepId}-${actIdx}`);
            if (tip) tip.classList.remove('hidden');
            const subtitle = document.getElementById(`act-subtitle-${stepId}-${actIdx}`);
            if (subtitle) subtitle.classList.remove('hidden');
            const instructions = document.getElementById(`act-instructions-${stepId}-${actIdx}`);
            if (instructions) instructions.classList.remove('hidden');
        }

        updateModalProgress(stepId);
        return;
    }

    btn.classList.toggle('bg-teal-500');
    btn.classList.toggle('border-teal-500');
    btn.classList.toggle('bg-slate-800');
    btn.classList.toggle('border-slate-600');

    const icon = btn.querySelector('i');
    if (icon) icon.classList.toggle('opacity-0');

    const isChecked = btn.classList.contains('bg-teal-500');
    const container = document.getElementById(`act-container-${stepId}-${actIdx}`);
    if (container) {
        if (isChecked) {
            container.classList.add('opacity-50', 'scale-[0.98]');
            container.classList.remove('shadow-[0_0_15px_rgba(79,70,229,0.1)]', 'border-indigo-500/30');
            container.classList.add('border-slate-700/50');
            const tip = document.getElementById(`strength-tip-${stepId}-${actIdx}`);
            if (tip) tip.classList.add('hidden');
            const caret = document.querySelector(`.coach-tip-caret-${stepId}-${actIdx}`);
            if (caret) caret.classList.remove('-rotate-180');

            const subtitle = document.getElementById(`act-subtitle-${stepId}-${actIdx}`);
            if (subtitle) subtitle.classList.add('hidden');
            const instructions = document.getElementById(`act-instructions-${stepId}-${actIdx}`);
            if (instructions) instructions.classList.add('hidden');
        } else {
            container.classList.remove('opacity-50', 'scale-[0.98]', 'border-slate-700/50');
            container.classList.add('shadow-[0_0_15px_rgba(79,70,229,0.1)]', 'border-indigo-500/30');
            const subtitle = document.getElementById(`act-subtitle-${stepId}-${actIdx}`);
            if (subtitle) subtitle.classList.remove('hidden');
            const instructions = document.getElementById(`act-instructions-${stepId}-${actIdx}`);
            if (instructions) instructions.classList.remove('hidden');
        }
    }
    updateModalProgress(stepId);
}

function updateWorkoutDate(activityId, newDate) {
    if (!newDate) return;
    db.collection("users").doc(userId).collection("active_phase").doc(activityId).update({
        dateExecuted: newDate
    }).then(() => {
        console.log("Workout date updated successfully.");
    }).catch(err => {
        console.error("Error updating workout date: ", err);
    });
}

function toggleStepCheckDirect(stepId) {
    const workout = activePhaseWorkouts.find(w => w.id === stepId);
    if (!workout) return;

    const willBeCompleted = !workout.completed;

    if (workout.isSpeedWorkout && willBeCompleted) {
        alert("🔒 Speed & Benchmark workouts require explicit pace metrics validation. Please execute and log this session within the primary 'Up Next' card.");
        return;
    }

    toggleStepCheck(stepId, willBeCompleted);
}

function toggleStrengthTip(btn, stepId, actIdx) {
    const modal = document.getElementById(`workout-modal-${stepId}`);
    if (modal) {
        // Collapse all other tips
        const allTips = modal.querySelectorAll('[id^="strength-tip-"]');
        const allCarets = modal.querySelectorAll('[class*="coach-tip-caret-"]');

        allTips.forEach(tip => {
            if (tip.id !== `strength-tip-${stepId}-${actIdx}`) {
                tip.classList.add('hidden');
            }
        });

        allCarets.forEach(caret => {
            if (!caret.classList.contains(`coach-tip-caret-${stepId}-${actIdx}`)) {
                caret.classList.remove('-rotate-180');
            }
        });
    }

    const tipDiv = document.getElementById(`strength-tip-${stepId}-${actIdx}`);
    if (tipDiv) {
        tipDiv.classList.toggle('hidden');
    }

    const caret = document.querySelector(`.coach-tip-caret-${stepId}-${actIdx}`);
    if (caret) {
        caret.classList.toggle('-rotate-180');
    }
}

function toggleCircuitRound(btn, circuitIdStr) {
    btn.classList.toggle('bg-teal-500');
    btn.classList.toggle('border-teal-500');
    btn.classList.toggle('bg-slate-800');
    btn.classList.toggle('border-slate-700');

    const isChecked = btn.classList.contains('bg-teal-500');
    if (isChecked) {
        // Uncheck all activities in this circuit to reset for the next round
        const checkboxes = document.querySelectorAll(`button[data-circuit-id="${circuitIdStr}"]`);
        checkboxes.forEach(cb => {
            cb.classList.remove('bg-teal-500', 'border-teal-500');
            cb.classList.add('bg-slate-800', 'border-slate-600');
            const icon = cb.querySelector('i');
            if (icon) icon.classList.add('opacity-0');

            const stepId = cb.getAttribute('data-step-id');
            const actIdx = cb.getAttribute('data-act-idx');
            if (stepId && actIdx) {
                const container = document.getElementById(`act-container-${stepId}-${actIdx}`);
                if (container) {
                    container.classList.remove('opacity-50', 'scale-[0.98]', 'border-slate-700/50');
                    container.classList.add('shadow-[0_0_15px_rgba(79,70,229,0.1)]', 'border-indigo-500/30');
                }
                const subtitle = document.getElementById(`act-subtitle-${stepId}-${actIdx}`);
                if (subtitle) subtitle.classList.remove('hidden');
                const instructions = document.getElementById(`act-instructions-${stepId}-${actIdx}`);
                if (instructions) instructions.classList.remove('hidden');
            }
        });
    }
}

function openWorkoutModal(stepId) {
    if (typeof syncWorkoutListProgressUI === 'function') {
        syncWorkoutListProgressUI(stepId);
    }
    const modal = document.getElementById(`workout-modal-${stepId}`);
    if (modal) modal.classList.remove('hidden');
}

async function handleWorkoutFileUpload(input, activityId) {
    const statusEl = (activityId ? document.getElementById(`workout-file-status-${activityId}`) : null) || document.getElementById('workout-file-status');
    if (!input.files || input.files.length === 0) {
        lastUploadedWorkoutFile = null;
        if (statusEl) statusEl.classList.add('hidden');
        return;
    }

    const file = input.files[0];
    if (statusEl) {
        statusEl.className = "text-[10px] text-amber-400 font-semibold italic animate-pulse ml-1 mt-2";
        statusEl.innerText = "Parsing file...";
        statusEl.classList.remove('hidden');
    }

    try {
        const parsed = await parseWorkoutFile(file);
        const totalDistanceMeters = parsed.distance ? Math.round(parsed.distance * 1609.34) : null;
        lastUploadedWorkoutFile = {
            fileName: parsed.fileName,
            format: parsed.format,
            distance: parsed.distance,
            totalDistanceMeters: totalDistanceMeters,
            duration: parsed.duration,
            pace: parsed.pace,
            avgPace: parsed.pace,
            paceDecimal: parsed.paceDecimal,
            avgCadence: parsed.avgCadence,
            avgHeartRate: parsed.avgHeartRate,
            maxHeartRate: parsed.maxHeartRate,
            elevationGain: parsed.elevationGain,
            avgGradient: parsed.avgGradient,
            uploadedAt: new Date().toISOString()
        };

        // Auto-fill suffixed workout logging fields
        const distInput = (activityId ? document.getElementById(`logged-distance-${activityId}`) : null) || document.getElementById('logged-distance');
        if (parsed.distance && distInput) {
            distInput.value = parsed.distance;
        }

        const minInput = (activityId ? document.getElementById(`logged-min-${activityId}`) : null) || document.getElementById('logged-min');
        const secInput = (activityId ? document.getElementById(`logged-sec-${activityId}`) : null) || document.getElementById('logged-sec');
        if (parsed.pace && minInput && secInput) {
            const parts = parsed.pace.split(':');
            if (parts.length === 2) {
                minInput.value = parseInt(parts[0], 10);
                secInput.value = parseInt(parts[1], 10);
            }
        }

        const hrInput = (activityId ? document.getElementById(`logged-hr-${activityId}`) : null) || document.getElementById('logged-hr');
        if (parsed.avgHeartRate && hrInput) {
            hrInput.value = Math.round(parsed.avgHeartRate);
        }

        if (statusEl) {
            statusEl.className = "text-[10px] text-emerald-400 font-bold ml-1 mt-2";
            const hrBit = parsed.avgHeartRate ? ` • ${Math.round(parsed.avgHeartRate)} BPM` : '';
            statusEl.innerHTML = `<i class="fa-solid fa-circle-check text-[9px]"></i> Parsed ${parsed.fileName} (${parsed.distance} mi at ${parsed.pace}/mi${hrBit})`;
            statusEl.classList.remove('hidden');
        }
    } catch (err) {
        console.error("Workout file parsing error:", err);
        if (statusEl) {
            statusEl.className = "text-[10px] text-rose-400 font-bold ml-1 mt-2";
            statusEl.innerText = "Error parsing file: " + err.message;
            statusEl.classList.remove('hidden');
        }
    }
}

function getISOWeekString(d = new Date()) {
    const date = new Date(d.getTime());
    date.setHours(0, 0, 0, 0);
    date.setDate(date.getDate() + 3 - (date.getDay() + 6) % 7);
    const week1 = new Date(date.getFullYear(), 0, 4);
    const weekNumber = 1 + Math.round(((date.getTime() - week1.getTime()) / 86400000 - 3 + (week1.getDay() + 6) % 7) / 7);
    return `${date.getFullYear()}-W${weekNumber}`;
}

function getDisplayDuration(step) {
    if (step.distanceDuration) return step.distanceDuration;
    if (step.targetDistance) return `${step.targetDistance} Miles`;
    if (step.targetDuration) return `${step.targetDuration} mins`;
    return "";
}

function handleWorkoutCheckToggle(activityId, isBenchmark, type, cbElement) {
    if (cbElement.checked) {
        submitWorkout(activityId, isBenchmark, type, cbElement);
    } else {
        unsubmitWorkout(activityId);
    }
}

function getCheckpointIndex(phase, activityId) {
    const phaseNum = parseInt(phase) || 1;
    if (phaseNum === 1) {
        if (activityId === 'act-4') return 1;
        if (activityId === 'act-7') return 2;
    } else if (phaseNum === 2) {
        if (activityId === 'act-4') return 3;
        if (activityId === 'act-7') return 4;
    } else if (phaseNum === 3) {
        if (activityId === 'act-3') return 5;
        if (activityId === 'act-5') return 6;
        if (activityId === 'act-7') return 7;
    }
    return -1;
}

// =========================================================================
// PHASE 2: SAFE POST-COMPLETION OPTIONAL ENERGY STACK
// =========================================================================
function computePreTodayPauseGapDays(todayLocalStr, activeWorkouts = [], historyWorkouts = []) {
    if (!todayLocalStr) return 0;
    const todayDate = typeof parseLocalDate === 'function' ? parseLocalDate(todayLocalStr) : new Date(todayLocalStr);
    if (!todayDate || isNaN(todayDate.getTime())) return 0;
    const todayMid = new Date(todayDate.getFullYear(), todayDate.getMonth(), todayDate.getDate());

    const priorDates = [];
    const collect = (list) => {
        if (!Array.isArray(list)) return;
        list.forEach(w => {
            if (!w || !w.completed || !w.dateExecuted) return;
            if (w.autoCompletedRest) return; // Don't mask the real pause with auto-checked rest days
            const dStr = String(w.dateExecuted).slice(0, 10);
            if (dStr < todayLocalStr) priorDates.push(dStr);
        });
    };
    collect(activeWorkouts);
    collect(historyWorkouts);

    if (priorDates.length === 0) return 0;
    priorDates.sort();
    const latestPriorStr = priorDates[priorDates.length - 1];
    const prevDate = typeof parseLocalDate === 'function' ? parseLocalDate(latestPriorStr) : new Date(latestPriorStr);
    if (!prevDate || isNaN(prevDate.getTime())) return 0;
    const prevMid = new Date(prevDate.getFullYear(), prevDate.getMonth(), prevDate.getDate());
    return Math.round((todayMid.getTime() - prevMid.getTime()) / 86400000);
}
window.computePreTodayPauseGapDays = computePreTodayPauseGapDays;

function findSafeEnergyStackCandidate(completedToday, activeWorkouts = [], renderSequenceOrder = 1) {
    if (!completedToday || !Array.isArray(activeWorkouts)) return null;

    // Never offer stacking after a high-effort (Z-4+) session
    const isHard = typeof isHardIntensityWorkout === 'function'
        ? isHardIntensityWorkout(completedToday)
        : (Number(completedToday.targetRPE) >= 4 || Boolean(completedToday.isSpeedWorkout) || Boolean(completedToday.isBenchmark));
    if (isHard || Number(completedToday.effortZone || 0) >= 4 || Number(completedToday.rpeScore || 0) >= 8) {
        return null;
    }

    const todayType = (completedToday.actualActivityType || completedToday.type || '').toLowerCase();
    const cardioTypes = new Set(['run', 'easy', 'long', 'recovery', 'base', 'aerobic', 'fast', 'tempo', 'interval', 'walk', 'bike', 'swim', 'sport']);
    const strengthTypes = new Set(['strength', 'core']);
    const mobilityTypes = new Set(['yoga', 'stretching']);

    const isTodayCardio = cardioTypes.has(todayType);
    const isTodayStrength = strengthTypes.has(todayType);

    const laterCandidates = activeWorkouts
        .filter(w => !w.completed && w.type !== 'rest' && Number(w.sequenceOrder) > Number(renderSequenceOrder))
        .sort((a, b) => Number(a.sequenceOrder) - Number(b.sequenceOrder));

    for (const cand of laterCandidates) {
        const candHard = typeof isHardIntensityWorkout === 'function'
            ? isHardIntensityWorkout(cand)
            : (Number(cand.targetRPE) >= 4 || Boolean(cand.isSpeedWorkout) || Boolean(cand.isBenchmark));
        if (candHard) continue; // NEVER stack a Z-4+ hard session

        const ct = (cand.type || '').toLowerCase();
        if (isTodayCardio) {
            // Cardio completed -> ONLY offer Strength or Mobility (NEVER a second run/cardio!)
            if (strengthTypes.has(ct) || mobilityTypes.has(ct)) return cand;
        } else if (isTodayStrength) {
            // Strength completed -> ONLY offer low/moderate Easy/Walk/Mobility (NEVER another strength or hard run!)
            if ((ct === 'easy' || ct === 'recovery' || ct === 'walk' || ct === 'bike' || mobilityTypes.has(ct)) && Number(cand.targetRPE || 2) <= 2) {
                return cand;
            }
        } else if (mobilityTypes.has(todayType)) {
            if ((ct === 'easy' || ct === 'walk' || ct === 'strength' || ct === 'core') && Number(cand.targetRPE || 2) <= 3) {
                return cand;
            }
        }
    }
    return null;
}
window.findSafeEnergyStackCandidate = findSafeEnergyStackCandidate;

async function pullComplementaryWorkoutToToday(workoutId, targetSeq) {
    if (!db || !userId || !Array.isArray(activePhaseWorkouts)) return;
    const cand = activePhaseWorkouts.find(w => w.id === workoutId && !w.completed);
    if (!cand) return;

    const oldSeq = Number(cand.sequenceOrder);
    const destSeq = Number(targetSeq) || 1;
    if (oldSeq === destSeq) return;

    const othersOnOldSeq = activePhaseWorkouts.filter(w => w.id !== cand.id && Number(w.sequenceOrder) === oldSeq);
    const leavesOldSeqEmpty = othersOnOldSeq.length === 0;

    try {
        const batch = db.batch();
        const phaseRef = db.collection('users').doc(userId).collection('active_phase');

        cand.sequenceOrder = destSeq;
        batch.update(phaseRef.doc(cand.id), { sequenceOrder: destSeq });

        if (leavesOldSeqEmpty) {
            activePhaseWorkouts.forEach(w => {
                if (w.id !== cand.id && Number(w.sequenceOrder) > oldSeq) {
                    const shifted = Number(w.sequenceOrder) - 1;
                    w.sequenceOrder = shifted;
                    batch.update(phaseRef.doc(w.id), { sequenceOrder: shifted });
                }
            });
        }

        await batch.commit();
        activePhaseWorkouts.sort((a, b) => (Number(a.sequenceOrder) || 1) - (Number(b.sequenceOrder) || 1));
        renderNextActivityCard();
        buildActivePhaseHTML();
    } catch (err) {
        console.error('Failed to pull complementary workout to today:', err);
        alert('Could not pull workout to today: ' + (err.message || 'Unknown error'));
    }
}
window.pullComplementaryWorkoutToToday = pullComplementaryWorkoutToToday;
