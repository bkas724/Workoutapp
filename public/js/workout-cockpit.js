// =========================================================================
// YOURFLOW: WORKOUT COCKPIT ENGINE (Phase 2 - 50/50 Split Execution Player)
// Fluid Dynamic Scaling across Mobile, Tablet, Desktop, and 4K Displays
// =========================================================================

window.workoutCockpitState = window.workoutCockpitState || {};

const COCKPIT_STORAGE_PREFIX = 'yf_cockpit_progress_v1';
const COCKPIT_STORAGE_TTL_MS = 48 * 60 * 60 * 1000; // 48 hours

function getCockpitStorageKey(stepId) {
    const uid = (typeof userId !== 'undefined' && userId) ? String(userId) : 'anon';
    return `${COCKPIT_STORAGE_PREFIX}:${uid}:${stepId}`;
}

function hasCockpitProgress(state) {
    if (!state) return false;
    if (state.completedActivities && state.completedActivities.size > 0) return true;
    if (state.currentCircuitRound && state.currentCircuitRound > 1) return true;
    if (state.completedSets) {
        for (const key of Object.keys(state.completedSets)) {
            const setObj = state.completedSets[key];
            if (setObj && setObj.size > 0) return true;
        }
    }
    if (state.sideState) {
        for (const key of Object.keys(state.sideState)) {
            if (Number(state.sideState[key]) > 1) return true;
        }
    }
    return false;
}

function getCockpitResumeIndex(state) {
    if (!state || !Array.isArray(state.activities) || state.activities.length === 0) return 0;
    const maxIdx = state.activities.length - 1;
    const currentIdx = Math.max(0, Math.min(Number(state.activeIdx) || 0, maxIdx));
    if (!state.completedActivities.has(currentIdx)) {
        return currentIdx;
    }

    // Find next uncompleted activity in natural phase order
    const prepIndices = getPrepActivityIndices(state);
    const workIndices = getWorkActivityIndices(state);
    const coolIndices = getCoolActivityIndices(state);

    // If all work for this circuit round is done and more rounds remain, resume into next round's first work movement
    if (state.isCircuit && state.circuitRounds > 1 && state.currentCircuitRound < state.circuitRounds && workIndices.length > 0 && workIndices.every(i => state.completedActivities.has(i))) {
        return workIndices[0];
    }

    const ordered = state.isCircuit && state.circuitRounds > 1
        ? [...prepIndices, ...workIndices, ...coolIndices]
        : state.activities.map((_, i) => i);

    const nextUncompleted = ordered.find(idx => !state.completedActivities.has(idx));
    return nextUncompleted !== undefined ? nextUncompleted : currentIdx;
}

function saveCockpitProgress(stepId) {
    const state = window.workoutCockpitState[stepId];
    if (!state) return;
    try {
        const key = getCockpitStorageKey(stepId);
        if (!hasCockpitProgress(state)) {
            localStorage.removeItem(key);
        } else {
            const serializedSets = {};
            if (state.completedSets) {
                Object.keys(state.completedSets).forEach(idx => {
                    const s = state.completedSets[idx];
                    if (s && s.size > 0) serializedSets[idx] = Array.from(s);
                });
            }
            const payload = {
                v: 1,
                updatedAt: Date.now(),
                activityCount: Array.isArray(state.activities) ? state.activities.length : 0,
                activeIdx: getCockpitResumeIndex(state),
                completedActivities: Array.from(state.completedActivities || []),
                completedSets: serializedSets,
                currentCircuitRound: state.currentCircuitRound || 1,
                sideState: state.sideState || {}
            };
            localStorage.setItem(key, JSON.stringify(payload));
        }
    } catch (err) {
        console.warn('Could not persist workout cockpit progress:', err);
    }
    syncWorkoutListProgressUI(stepId);
}

function loadCockpitProgress(stepId, activityCount) {
    try {
        const key = getCockpitStorageKey(stepId);
        const raw = localStorage.getItem(key);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (!parsed || parsed.v !== 1) return null;
        if (parsed.updatedAt && (Date.now() - parsed.updatedAt) > COCKPIT_STORAGE_TTL_MS) {
            localStorage.removeItem(key);
            return null;
        }
        if (typeof activityCount === 'number' && activityCount > 0 && parsed.activityCount !== activityCount) {
            localStorage.removeItem(key);
            return null;
        }
        return parsed;
    } catch (err) {
        return null;
    }
}

function clearCockpitProgress(stepId) {
    try {
        localStorage.removeItem(getCockpitStorageKey(stepId));
    } catch (err) {
        // Ignore storage errors
    }
    const state = window.workoutCockpitState[stepId];
    if (state) {
        state.activeIdx = 0;
        state.completedActivities = new Set();
        state.completedSets = {};
        state.currentCircuitRound = 1;
        state.sideState = {};
        state.isTransitioning = false;
    }
    syncWorkoutListProgressUI(stepId);
}

function restartCockpitSession(stepId) {
    if (window.workoutTimer) {
        window.workoutTimer.stop();
    }
    clearCockpitProgress(stepId);
    const cockpitView = document.getElementById(`workout-cockpit-view-${stepId}`);
    if (cockpitView && !cockpitView.classList.contains('hidden')) {
        renderCockpitHeroStage(stepId);
        renderCockpitPlaylist(stepId);
        updateCockpitProgressBar(stepId);
    }
}

function syncWorkoutListProgressUI(stepId) {
    const state = window.workoutCockpitState[stepId];
    if (!state || !Array.isArray(state.activities)) return;

    const inProgress = hasCockpitProgress(state);
    const resumeIdx = getCockpitResumeIndex(state);
    const prepIndices = getPrepActivityIndices(state);
    const workIndices = getWorkActivityIndices(state);
    const coolIndices = getCoolActivityIndices(state);

    const isEntireComplete =
        prepIndices.every(i => state.completedActivities.has(i)) &&
        workIndices.every(i => state.completedActivities.has(i)) &&
        coolIndices.every(i => state.completedActivities.has(i)) &&
        (!state.isCircuit || state.currentCircuitRound >= state.circuitRounds);

    // 1. Update each movement row in Overview list
    state.activities.forEach((act, idx) => {
        const row = document.getElementById(`workout-list-item-${stepId}-${idx}`);
        const badge = document.getElementById(`workout-list-badge-${stepId}-${idx}`);
        const cta = document.getElementById(`workout-list-cta-${stepId}-${idx}`);
        if (!row) return;

        const isDone = state.completedActivities.has(idx);
        const doneSets = state.completedSets && state.completedSets[idx] ? state.completedSets[idx].size : 0;
        const isPartialSets = !isDone && doneSets > 0 && act.sets > 1 && !state.isCircuit;
        const isResumeTarget = inProgress && !isEntireComplete && idx === resumeIdx;
        const isWork = act.type === 'work';

        if (isDone) {
            row.className = 'flex flex-col gap-1 p-3.5 sm:p-4 rounded-2xl border bg-slate-900/35 border-teal-500/30 opacity-75 transition-all cursor-pointer group hover:opacity-100 hover:border-teal-400/50 active:scale-98 shadow-sm';
            if (badge) {
                badge.className = 'w-6 h-6 rounded-full bg-teal-500/20 text-teal-400 border border-teal-500/40 flex items-center justify-center text-[11px] font-black shrink-0';
                badge.innerHTML = '<i class="fa-solid fa-check text-[10px]"></i>';
            }
            if (cta) {
                cta.className = 'text-[11px] font-bold text-teal-400 shrink-0 flex items-center gap-1';
                cta.innerHTML = 'Done <i class="fa-solid fa-check text-[9px]"></i>';
            }
        } else if (isResumeTarget) {
            row.className = 'flex flex-col gap-1 p-3.5 sm:p-4 rounded-2xl border bg-indigo-950/35 border-indigo-500/60 transition-all cursor-pointer group hover:bg-indigo-950/50 active:scale-98 shadow-sm';
            if (badge) {
                badge.className = 'w-6 h-6 rounded-full bg-indigo-500 text-white border border-indigo-400 flex items-center justify-center text-[10px] font-black shrink-0';
                badge.innerHTML = '<i class="fa-solid fa-play ml-0.5 text-[8px]"></i>';
            }
            if (cta) {
                cta.className = 'text-[11px] font-bold text-indigo-300 shrink-0 flex items-center gap-1';
                cta.innerHTML = isPartialSets
                    ? `Set ${doneSets + 1}/${act.sets} <i class="fa-solid fa-play text-[8px]"></i>`
                    : 'Resume <i class="fa-solid fa-play text-[8px]"></i>';
            }
        } else {
            row.className = `flex flex-col gap-1 p-3.5 sm:p-4 rounded-2xl border ${isWork ? 'bg-slate-900/80 border-slate-800 hover:border-indigo-500/60' : 'bg-slate-900/30 border-slate-800/40 border-dashed'} transition-all cursor-pointer group hover:bg-slate-800/60 active:scale-98 shadow-sm`;
            if (badge) {
                badge.className = `w-6 h-6 rounded-full ${isWork ? 'bg-slate-800 text-indigo-300 border border-slate-700' : 'bg-slate-800/50 text-slate-500'} flex items-center justify-center text-[11px] font-black font-mono shrink-0`;
                badge.textContent = String(idx + 1);
            }
            if (cta) {
                cta.className = 'text-[11px] font-bold text-indigo-400 group-hover:text-indigo-300 shrink-0 flex items-center gap-1';
                cta.innerHTML = isPartialSets
                    ? `${doneSets}/${act.sets} sets <i class="fa-solid fa-play text-[8px]"></i>`
                    : 'Start <i class="fa-solid fa-play text-[8px]"></i>';
            }
        }
    });

    // 2. Update primary bottom CTA & optional Restart button
    const startBtn = document.getElementById(`workout-list-start-btn-${stepId}`);
    const restartBtn = document.getElementById(`workout-list-restart-btn-${stepId}`);
    if (startBtn) {
        if (isEntireComplete && inProgress) {
            startBtn.innerHTML = `<i class="fa-solid fa-check text-xs text-emerald-200"></i> Finish`;
            startBtn.className = 'flex-1 h-12 px-6 bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-sm rounded-full shadow-[0_0_20px_rgba(16,185,129,0.35)] transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-95 whitespace-nowrap';
        } else if (inProgress) {
            startBtn.innerHTML = `<i class="fa-solid fa-play text-xs text-indigo-200"></i> Resume`;
            startBtn.className = 'flex-1 h-12 px-6 bg-indigo-600 hover:bg-indigo-500 text-white font-extrabold text-sm rounded-full shadow-[0_0_20px_rgba(99,102,241,0.35)] transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-95 whitespace-nowrap';
        } else {
            startBtn.innerHTML = `<i class="fa-solid fa-play text-xs text-indigo-200"></i> Start`;
            startBtn.className = 'flex-1 h-12 px-6 bg-indigo-600 hover:bg-indigo-500 text-white font-extrabold text-sm rounded-full shadow-[0_0_20px_rgba(99,102,241,0.35)] transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-95 whitespace-nowrap';
        }
    }
    if (restartBtn) {
        restartBtn.classList.toggle('hidden', !inProgress);
        restartBtn.classList.toggle('flex', inProgress);
    }

    // 3. Keep the Overview top progress bar & dots graphic synced with live progress
    updateCockpitProgressBar(stepId);
}

/**
 * Activity category helpers
 */
function getPrepActivityIndices(state) {
    if (!state || !state.activities) return [];
    return state.activities
        .map((act, idx) => ({ act, idx }))
        .filter(({ act }) => act.type === 'prep' || (!act.type && /warm|prep|dynamic/i.test(act.name)))
        .map(({ idx }) => idx);
}

function getWorkActivityIndices(state) {
    if (!state || !state.activities) return [];
    return state.activities
        .map((act, idx) => ({ act, idx }))
        .filter(({ act }) => act.type === 'work' || (!act.type && !/warm|prep|dynamic|cool|stretch|flush/i.test(act.name)))
        .map(({ idx }) => idx);
}

function getCoolActivityIndices(state) {
    if (!state || !state.activities) return [];
    return state.activities
        .map((act, idx) => ({ act, idx }))
        .filter(({ act }) => act.type === 'cool' || (!act.type && /cool|stretch|flush/i.test(act.name)))
        .map(({ idx }) => idx);
}

/**
 * Deterministically calculates rest duration based on sport science rules
 */
function getDeterministicRestSeconds(workoutState, activity) {
    if (activity && typeof activity.restSeconds === 'number' && activity.restSeconds > 0) {
        return Math.max(5, Math.round(activity.restSeconds / 5) * 5);
    }

    const profile = typeof userProfileData !== 'undefined' ? userProfileData : null;
    const fitnessLevel = (profile && profile.fitnessLevel) ? profile.fitnessLevel.toLowerCase() : 'intermediate';
    const isCircuit = !!(workoutState && workoutState.isCircuit);
    const rpe = (workoutState && workoutState.targetRPE) ? workoutState.targetRPE : 3;

    // 1. CIRCUIT STRENGTH TRANSITION
    if (isCircuit) {
        if (fitnessLevel === 'beginner') return 25;
        if (fitnessLevel === 'advanced') return 10;
        return 15; // Intermediate default
    }

    // 2. RUNNING / SPEED / INTERVAL REST
    const title = (workoutState && workoutState.workoutTitle ? workoutState.workoutTitle : '').toLowerCase();
    const actName = (activity && activity.name ? activity.name : '').toLowerCase();
    if (/interval|tempo|speed|track|hill|stride|repeat/i.test(title) || /interval|speed|repeat|surge/i.test(actName)) {
        if (rpe >= 4 || /sprint|hill|400m|800m/i.test(actName)) return 120; // 2:00 for hard speed repeats
        return 60; // 1:00 for tempo float
    }

    // 3. STRAIGHT-SET STRENGTH
    if (activity && activity.sets && activity.sets > 1) {
        return rpe >= 4 ? 45 : 30;
    }

    return 15; // Standard transition default
}

/**
 * Deterministically calculates circuit round recovery duration
 */
function getDeterministicRoundRestSeconds(workoutState) {
    if (workoutState && typeof workoutState.circuitRestSeconds === 'number' && workoutState.circuitRestSeconds > 0) {
        return Math.max(15, Math.round(workoutState.circuitRestSeconds / 5) * 5);
    }
    const profile = typeof userProfileData !== 'undefined' ? userProfileData : null;
    const fitnessLevel = (profile && profile.fitnessLevel) ? profile.fitnessLevel.toLowerCase() : 'intermediate';
    const rpe = (workoutState && workoutState.targetRPE) ? workoutState.targetRPE : 3;

    if (fitnessLevel === 'beginner' || rpe >= 4) return 45;
    if (fitnessLevel === 'advanced' && rpe <= 3) return 25;
    return 30; // Intermediate default
}


/**
 * Initialize or retrieve the cockpit session state for a given workout
 * Automatically hydrates saved in-progress state from localStorage if available.
 */
function getOrCreateCockpitState(stepId, workoutTitle, activities, isCircuit, circuitRounds, isWorkoutCompleted = false) {
    if (isWorkoutCompleted) {
        clearCockpitProgress(stepId);
    }

    if (!window.workoutCockpitState[stepId]) {
        const safeActivities = activities || [];
        const saved = isWorkoutCompleted ? null : loadCockpitProgress(stepId, safeActivities.length);
        const restoredSets = {};
        if (saved && saved.completedSets) {
            Object.keys(saved.completedSets).forEach(idx => {
                if (Array.isArray(saved.completedSets[idx])) {
                    restoredSets[idx] = new Set(saved.completedSets[idx]);
                }
            });
        }

        const maxRounds = typeof circuitRounds === 'number' && circuitRounds > 0 ? circuitRounds : (isCircuit ? 3 : 1);
        const restoredRound = saved && typeof saved.currentCircuitRound === 'number'
            ? Math.max(1, Math.min(saved.currentCircuitRound, maxRounds))
            : 1;

        window.workoutCockpitState[stepId] = {
            stepId: stepId,
            workoutTitle: workoutTitle || 'Workout',
            activities: safeActivities,
            activeIdx: saved && typeof saved.activeIdx === 'number'
                ? Math.max(0, Math.min(saved.activeIdx, Math.max(0, safeActivities.length - 1)))
                : 0,
            completedActivities: new Set(saved && Array.isArray(saved.completedActivities) ? saved.completedActivities : []),
            completedSets: restoredSets, // { [actIdx]: Set([setIndices]) }
            isCircuit: !!isCircuit,
            circuitRounds: maxRounds,
            currentCircuitRound: restoredRound,
            sideState: (saved && saved.sideState && typeof saved.sideState === 'object') ? saved.sideState : {}, // { [actIdx]: 1 | 2 }
            isTransitioning: false
        };
    } else {
        const s = window.workoutCockpitState[stepId];
        s.workoutTitle = workoutTitle || s.workoutTitle;
        if (activities && activities.length > 0) s.activities = activities;
        s.isCircuit = !!isCircuit;
        if (typeof circuitRounds === 'number' && circuitRounds > 0) {
            s.circuitRounds = circuitRounds;
        } else if (isCircuit && s.circuitRounds <= 1) {
            s.circuitRounds = 3;
        }
    }
    return window.workoutCockpitState[stepId];
}

/**
 * Launch the 50/50 Workout Cockpit
 * When startIdx is omitted/null, automatically resumes at the user's saved position.
 */
function startWorkoutCockpit(stepId, startIdx = null) {
    const state = window.workoutCockpitState[stepId];
    if (!state || !state.activities || state.activities.length === 0) return;

    // 1. Initialize Audio & WakeLock via timer-utils
    if (window.workoutTimer) {
        window.workoutTimer.initAudio();
        window.workoutTimer.requestWakeLock();
    }

    // 2. Set active index (smart resume when omitted)
    const workIndices = getWorkActivityIndices(state);
    const isPendingNextCircuitRound =
        (startIdx === null || startIdx === undefined) &&
        state.isCircuit &&
        state.circuitRounds > 1 &&
        state.currentCircuitRound < state.circuitRounds &&
        workIndices.length > 0 &&
        workIndices.every(i => state.completedActivities.has(i));

    if (isPendingNextCircuitRound) {
        state.currentCircuitRound++;
        workIndices.forEach(idx => {
            state.completedActivities.delete(idx);
            delete state.completedSets[idx];
            delete state.sideState[idx];
        });
        state.activeIdx = workIndices[0];
        saveCockpitProgress(stepId);
    } else {
        const targetIdx = (typeof startIdx === 'number' && !isNaN(startIdx))
            ? startIdx
            : getCockpitResumeIndex(state);
        state.activeIdx = Math.max(0, Math.min(targetIdx, state.activities.length - 1));
    }
    state.isTransitioning = false;

    // 3. Switch View
    const listView = document.getElementById(`workout-list-view-${stepId}`);
    const cockpitView = document.getElementById(`workout-cockpit-view-${stepId}`);
    if (listView) listView.classList.add('hidden');
    if (cockpitView) {
        cockpitView.classList.remove('hidden');
        cockpitView.classList.add('flex');
    }

    // 4. Render Cockpit Components
    toggleCockpitQueueDrawer(stepId, false);
    renderCockpitHeroStage(stepId);
    renderCockpitPlaylist(stepId);
    updateCockpitProgressBar(stepId);
}

/**
 * Exit Cockpit back to the clean Workout List (Overview)
 */
function exitWorkoutCockpit(stepId) {
    if (window.workoutTimer) {
        window.workoutTimer.stop();
    }
    toggleCockpitQueueDrawer(stepId, false);
    const state = window.workoutCockpitState[stepId];
    if (state) {
        state.isTransitioning = false;
        saveCockpitProgress(stepId);
    }

    const listView = document.getElementById(`workout-list-view-${stepId}`);
    const cockpitView = document.getElementById(`workout-cockpit-view-${stepId}`);
    if (cockpitView) {
        cockpitView.classList.add('hidden');
        cockpitView.classList.remove('flex');
    }
    if (listView) {
        listView.classList.remove('hidden');
    }
}

/**
 * Open or close the slide-up Workout Queue Drawer (allows jumping to any exercise)
 */
function toggleCockpitQueueDrawer(stepId, forceOpen = null) {
    const drawer = document.getElementById(`cockpit-queue-drawer-${stepId}`);
    if (!drawer) return;

    const shouldOpen = forceOpen === null ? drawer.classList.contains('hidden') : !!forceOpen;
    if (shouldOpen) {
        renderCockpitPlaylist(stepId);
        drawer.classList.remove('hidden');
        drawer.classList.add('flex');
        const state = window.workoutCockpitState[stepId];
        const container = document.getElementById(`cockpit-playlist-${stepId}`);
        if (state && container) {
            setTimeout(() => {
                const activeItem = document.getElementById(`cockpit-item-${stepId}-${state.activeIdx}`);
                if (activeItem) {
                    container.scrollTo({
                        top: Math.max(0, activeItem.offsetTop - container.offsetTop - 16),
                        behavior: 'smooth'
                    });
                }
            }, 30);
        }
    } else {
        drawer.classList.add('hidden');
        drawer.classList.remove('flex');
    }
}

/**
 * Determine the next upcoming exercise for the quiet bottom Up-Next bar
 */
function getNextUpcomingActivity(state) {
    if (!state || !Array.isArray(state.activities) || state.activities.length === 0) return null;
    const activeIdx = state.activeIdx;
    const prepIndices = getPrepActivityIndices(state);
    const workIndices = getWorkActivityIndices(state);
    const coolIndices = getCoolActivityIndices(state);

    const pickNext = (indices) => {
        const after = indices.find(i => i > activeIdx && !state.completedActivities.has(i));
        if (after !== undefined) return after;
        const anyOther = indices.find(i => i !== activeIdx && !state.completedActivities.has(i));
        return anyOther !== undefined ? anyOther : null;
    };

    if (!state.isCircuit || state.circuitRounds <= 1) {
        const allIndices = state.activities.map((_, i) => i);
        const nextIdx = pickNext(allIndices);
        return nextIdx !== null ? { idx: nextIdx, name: state.activities[nextIdx].name } : null;
    }

    if (prepIndices.includes(activeIdx)) {
        const nextPrep = pickNext(prepIndices);
        if (nextPrep !== null) return { idx: nextPrep, name: state.activities[nextPrep].name };
        if (workIndices.length > 0) return { idx: workIndices[0], name: state.activities[workIndices[0]].name };
        return null;
    }

    if (workIndices.includes(activeIdx)) {
        const nextWork = pickNext(workIndices);
        if (nextWork !== null) return { idx: nextWork, name: state.activities[nextWork].name };
        if (state.currentCircuitRound < state.circuitRounds && workIndices.length > 0) {
            return { idx: workIndices[0], name: `Round ${state.currentCircuitRound + 1}: ${state.activities[workIndices[0]].name}` };
        }
        const nextCool = coolIndices.find(i => !state.completedActivities.has(i));
        return nextCool !== undefined ? { idx: nextCool, name: state.activities[nextCool].name } : null;
    }

    if (coolIndices.includes(activeIdx)) {
        const nextCool = pickNext(coolIndices);
        return nextCool !== null ? { idx: nextCool, name: state.activities[nextCool].name } : null;
    }

    return null;
}

/**
 * Render the quiet bottom Up-Next / Queue trigger strip
 */
function renderCockpitUpNextBar(stepId) {
    const state = window.workoutCockpitState[stepId];
    const bar = document.getElementById(`cockpit-upnext-bar-${stepId}`);
    if (!state || !bar) return;

    const prepIndices = getPrepActivityIndices(state);
    const workIndices = getWorkActivityIndices(state);
    const coolIndices = getCoolActivityIndices(state);
    const isEntireComplete =
        prepIndices.every(i => state.completedActivities.has(i)) &&
        workIndices.every(i => state.completedActivities.has(i)) &&
        coolIndices.every(i => state.completedActivities.has(i)) &&
        (!state.isCircuit || state.currentCircuitRound >= state.circuitRounds);

    if (isEntireComplete) {
        bar.classList.add('hidden');
        return;
    }
    bar.classList.remove('hidden');

    const totalCount = state.activities.length;
    const currentPos = Math.min(totalCount, (state.activeIdx || 0) + 1);
    const upcoming = getNextUpcomingActivity(state);

    let eyebrow = 'Up Next';
    let title = upcoming ? upcoming.name : 'Final Movement';
    if (state.isTransitioning) {
        eyebrow = 'Workout Queue';
        title = 'Jump to any exercise';
    } else if (!upcoming) {
        eyebrow = 'Final Movement';
        title = 'View full workout queue';
    }

    bar.innerHTML = `
        <button type="button" onclick="toggleCockpitQueueDrawer('${stepId}', true)" class="w-full max-w-lg mx-auto flex items-center justify-between gap-3 px-3.5 py-2 rounded-2xl bg-slate-950/70 hover:bg-slate-800/70 border border-slate-800/80 transition-all cursor-pointer active:scale-99 group">
            <div class="flex items-center gap-2.5 min-w-0">
                <span class="text-[10px] font-bold uppercase tracking-wider text-indigo-400 shrink-0">${eyebrow}</span>
                <span class="text-xs sm:text-sm font-bold text-slate-200 group-hover:text-white truncate">${title}</span>
            </div>
            <div class="flex items-center gap-2 shrink-0 text-[11px] font-bold text-slate-400 group-hover:text-slate-200">
                <span class="font-mono">${currentPos}/${totalCount}</span>
                <i class="fa-solid fa-chevron-up text-[10px] text-slate-500 group-hover:text-indigo-400 transition-colors"></i>
            </div>
        </button>
    `;
}

/**
 * Render the Visual Progress Dots & 2px Emerald Volume Line in Header
 */
function updateCockpitProgressBar(stepId) {
    const state = window.workoutCockpitState[stepId];
    if (!state || !state.activities) return;

    const prepIndices = getPrepActivityIndices(state);
    const workIndices = getWorkActivityIndices(state);
    const coolIndices = getCoolActivityIndices(state);

    // Calculate dynamic total expected volume
    let totalExpectedVolume = state.activities.length;
    let completedVolume = state.completedActivities.size;

    if (state.isCircuit && state.circuitRounds > 1) {
        const completedPrepCount = prepIndices.filter(i => state.completedActivities.has(i)).length;
        const completedWorkThisRound = workIndices.filter(i => state.completedActivities.has(i)).length;
        const completedCoolCount = coolIndices.filter(i => state.completedActivities.has(i)).length;

        totalExpectedVolume = prepIndices.length + (workIndices.length * state.circuitRounds) + coolIndices.length;
        completedVolume = completedPrepCount + ((state.currentCircuitRound - 1) * workIndices.length) + completedWorkThisRound + completedCoolCount;
    }

    const pct = totalExpectedVolume > 0 ? (completedVolume / totalExpectedVolume) * 100 : 0;
    const bar = document.getElementById(`cockpit-progress-bar-${stepId}`);
    if (bar) bar.style.width = `${pct}%`;
    const listBar = document.getElementById(`workout-list-progress-bar-${stepId}`);
    if (listBar) listBar.style.width = `${pct}%`;

    // Visual Dot Groupings in Header (synced across both Cockpit and Overview landing page)
    const dotsContainer = document.getElementById(`cockpit-progress-dots-${stepId}`);
    const listDotsContainer = document.getElementById(`workout-list-progress-dots-${stepId}`);
    if ((!dotsContainer && !listDotsContainer) || state.activities.length === 0) return;

    let dotsMarkup = '';
    if (state.isCircuit && state.circuitRounds > 1) {
        // CIRCUIT ACCORDION: Focus dots on the work activities for each round
        const isAllWorkDone = workIndices.every(idx => state.completedActivities.has(idx));
        const isAllWorkoutDone = isAllWorkDone && state.currentCircuitRound >= state.circuitRounds && coolIndices.every(idx => state.completedActivities.has(idx));

        for (let r = 1; r <= state.circuitRounds; r++) {
            const isPastRound = r < state.currentCircuitRound;
            const isCurrentRound = r === state.currentCircuitRound;
            const isCurrentRoundCompleted = isCurrentRound && isAllWorkDone;

            if (isPastRound || (isCurrentRoundCompleted && isAllWorkoutDone)) {
                // COMPACT COMPLETED ROUND BADGE (Green Checkmark)
                dotsMarkup += `
                    <div class="w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-emerald-950/60 border border-emerald-500/50 flex items-center justify-center text-emerald-400 shadow-[0_0_8px_rgba(16,185,129,0.25)] shrink-0 transition-all duration-300" title="Round ${r} Complete">
                        <i class="fa-solid fa-check text-[10px] sm:text-xs"></i>
                    </div>
                `;
            } else if (isCurrentRound && !isAllWorkoutDone) {
                // EXPANDED ACTIVE ROUND CAPSULE (Dots for work activities in this round)
                const targetActs = workIndices.length > 0 ? workIndices.map(i => state.activities[i]) : state.activities;
                const dotsHtml = targetActs.map((_, dotIdx) => {
                    const actualActIdx = workIndices.length > 0 ? workIndices[dotIdx] : dotIdx;
                    let dotClass = 'bg-slate-700';
                    if (state.completedActivities.has(actualActIdx)) {
                        dotClass = 'bg-emerald-400 shadow-[0_0_5px_rgba(52,211,153,0.8)]';
                    } else if (actualActIdx === state.activeIdx) {
                        dotClass = 'bg-amber-400 scale-125 animate-pulse shadow-[0_0_6px_rgba(251,191,36,0.9)]';
                    }
                    return `<span class="w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full transition-all duration-300 ${dotClass}"></span>`;
                }).join('');

                dotsMarkup += `
                    <div class="bg-slate-900/95 border border-amber-500/50 shadow-[0_0_12px_rgba(245,158,11,0.25)] ring-1 ring-amber-400/30 px-2.5 py-1 sm:px-3 sm:py-1.5 rounded-full flex items-center gap-1.5 sm:gap-2 transition-all duration-300 shrink-0" title="Active Round ${r}">
                        ${dotsHtml}
                    </div>
                `;
            } else {
                // COMPACT UPCOMING ROUND BADGE (Muted Number)
                dotsMarkup += `
                    <div class="w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-slate-900/80 border border-slate-800 flex items-center justify-center text-slate-500 font-bold text-[10px] sm:text-xs shrink-0 transition-all duration-300 opacity-60" title="Upcoming Round ${r}">
                        ${r}
                    </div>
                `;
            }
        }
    } else {
        // LINEAR / SET-BASED: Single sleek capsule containing 1 dot per movement
        const dotsHtml = state.activities.map((act, idx) => {
            let dotClass = 'bg-slate-700';
            if (state.completedActivities.has(idx)) {
                dotClass = 'bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.8)]';
            } else if (idx === state.activeIdx) {
                dotClass = 'bg-indigo-400 scale-125 animate-pulse ring-2 ring-indigo-400/30 shadow-[0_0_8px_rgba(99,102,241,0.9)]';
            }
            return `<span class="w-2 h-2 sm:w-2.5 sm:h-2.5 rounded-full transition-all duration-300 ${dotClass}" title="${act.name}"></span>`;
        }).join('');

        dotsMarkup = `
            <div class="bg-slate-900/90 border border-slate-800/90 px-3 py-1.5 sm:px-3.5 sm:py-1.5 rounded-full flex items-center gap-1.5 sm:gap-2 shadow-inner">
                ${dotsHtml}
            </div>
        `;
    }

    if (dotsContainer) dotsContainer.innerHTML = dotsMarkup;
    if (listDotsContainer) listDotsContainer.innerHTML = dotsMarkup;
}

/**
 * Jump to any exercise in the session (e.g. Gym Machine occupied)
 */
function jumpToCockpitExercise(stepId, targetIdx) {
    const state = window.workoutCockpitState[stepId];
    if (!state || targetIdx < 0 || targetIdx >= state.activities.length) return;

    if (window.workoutTimer) {
        window.workoutTimer.stop();
    }

    toggleCockpitQueueDrawer(stepId, false);
    state.isTransitioning = false;
    state.activeIdx = targetIdx;
    saveCockpitProgress(stepId);
    renderCockpitHeroStage(stepId);
    renderCockpitPlaylist(stepId);
    updateCockpitProgressBar(stepId);
}

/**
 * Reset Active Timer / Re-do current hold (preserves current side on per-side holds)
 */
function resetActiveCockpitTimer(stepId) {
    const state = window.workoutCockpitState[stepId];
    if (!state) return;

    if (window.workoutTimer) {
        window.workoutTimer.stop();
    }

    state.isTransitioning = false;
    renderCockpitHeroStage(stepId);
}

/**
 * Render the Hero Stage
 */
function renderCockpitHeroStage(stepId) {
    const state = window.workoutCockpitState[stepId];
    const stage = document.getElementById(`cockpit-hero-stage-${stepId}`);
    if (!state || !stage) return;

    // If currently showing transition timer, do not override
    if (state.isTransitioning) return;

    const prepIndices = getPrepActivityIndices(state);
    const workIndices = getWorkActivityIndices(state);
    const coolIndices = getCoolActivityIndices(state);

    const isAllPrepDone = prepIndices.every(idx => state.completedActivities.has(idx));
    const isAllWorkDone = workIndices.every(idx => state.completedActivities.has(idx));
    const isAllCoolDone = coolIndices.every(idx => state.completedActivities.has(idx));

    // Check for full workout completion
    const isEntireWorkoutComplete = isAllPrepDone && isAllWorkDone && isAllCoolDone && (!state.isCircuit || state.currentCircuitRound >= state.circuitRounds);

    if (isEntireWorkoutComplete) {
        updateCockpitProgressBar(stepId);
        renderCockpitUpNextBar(stepId);

        const funnyQuotes = [
            "See? That wasn't so bad, was it?",
            "Boom. Done. You survived.",
            "Look at you, actually following through.",
            "And you almost talked yourself into staying on the couch.",
            "The hardest rep was getting off the couch. Mission accomplished.",
            "Honestly? We both know you wanted to skip today. Proud of you.",
            "Done! Your future self officially owes you one.",
            "You showed up, did the thing, and didn't die. 10/10.",
            "Workout complete. Permission to collapse granted.",
            "That wasn't so terrible. Now go take all the credit.",
            "Done! Now you can complain about being sore tomorrow.",
            "Workout over. You may resume horizontal living.",
            "Tell everyone you worked out today. You earned the bragging rights.",
            "That was 90% mental bargaining and 10% movement. Done!",
            "That's it. Now go drink some water."
        ];
        const randomQuote = funnyQuotes[Math.floor(Math.random() * funnyQuotes.length)];

        stage.innerHTML = `
            <div class="flex flex-col items-center text-center p-6 animate-fade-in w-full my-auto">
                <div class="w-20 h-20 sm:w-24 sm:h-24 md:w-28 md:h-28 rounded-full bg-emerald-500/20 border-2 border-emerald-500/40 flex items-center justify-center text-emerald-400 text-4xl sm:text-5xl md:text-6xl mb-4 shadow-[0_0_40px_rgba(16,185,129,0.35)] animate-pulse">
                    <i class="fa-solid fa-trophy"></i>
                </div>
                <h3 style="font-size: clamp(1.75rem, min(4.5vw, 4.5vh), 3.5rem); line-height: 1.15;" class="font-black text-white tracking-tight">Workout Complete!</h3>
                <p style="font-size: clamp(1rem, min(2vw, 2.2vh), 1.35rem);" class="text-slate-300 mt-2 max-w-md font-medium">
                    ${randomQuote}
                </p>
                <button onclick="document.getElementById('workout-modal-${stepId}').classList.add('hidden'); toggleGatekeeper('${stepId}', true)" style="font-size: clamp(1rem, min(2vw, 2.2vh), 1.35rem); padding: clamp(0.85rem, 1.8vh, 1.25rem) clamp(1.5rem, 3vw, 3rem);" class="mt-6 w-full sm:w-auto min-w-[260px] bg-emerald-600 hover:bg-emerald-500 text-white font-black rounded-2xl shadow-[0_0_30px_rgba(16,185,129,0.45)] transition-all flex items-center justify-center gap-3 cursor-pointer active:scale-98">
                    🚀 Log & Complete Workout
                </button>
            </div>
        `;
        return;
    }

    const act = state.activities[state.activeIdx];
    if (!act) return;

    // Context Eyebrow (e.g. "Round 2 of 3 • 2 of 5" or "Exercise 2 of 5")
    const totalActs = state.activities.length;
    const currentNum = Math.min(totalActs, (state.activeIdx || 0) + 1);
    const contextEyebrow = (state.isCircuit && state.circuitRounds > 1)
        ? `Round ${state.currentCircuitRound} of ${state.circuitRounds} • ${currentNum} of ${totalActs}`
        : `Exercise ${currentNum} of ${totalActs}`;

    // Target metric formatting
    const targetDisplay = (typeof formatTargetDisplay === 'function')
        ? formatTargetDisplay(act, { includeSets: !state.isCircuit, isCircuit: state.isCircuit, short: false })
        : (act.repsDistanceTime || '1 set');

    const hasEquipment = act.equipmentRequired && act.equipmentRequired !== 'Bodyweight' && act.equipmentRequired !== 'None';
    const eqPillHtml = hasEquipment
        ? `<span class="inline-flex items-center px-3 py-1 rounded-full bg-slate-900 border border-slate-800 text-xs sm:text-sm font-bold text-slate-300 tracking-tight">${act.equipmentRequired}</span>`
        : '';

    const cueText = act.coachingCue || act.description || '';

    // Build Center Interactive Area & Conforming Bottom Thumb-Zone Action Dock
    let centerExtraHtml = '';
    let bottomDockHtml = '';

    if (act.targetType === 'seconds' && act.targetValue) {
        // TIMED HOLD (e.g. Plank, Wall Sit) — keeps the Start -> Tick Dial jump
        const isPerSide = !!act.isPerSide || (act.repsDistanceTime && act.repsDistanceTime.toLowerCase().includes('side'));
        const currentSide = state.sideState[state.activeIdx] || 1;
        const sideToRun = (isPerSide && currentSide === 2) ? 2 : 1;
        const sideLabel = isPerSide ? `Side ${sideToRun}` : 'Start';

        centerExtraHtml = `<div id="cockpit-hold-timer-${stepId}" class="hidden flex-col items-center justify-center w-full mt-2"></div>`;
        bottomDockHtml = `
            <div id="cockpit-hold-dock-${stepId}" class="w-full flex items-center justify-center pb-1">
                <button id="cockpit-start-hold-btn-${stepId}" onclick="startCockpitTimedHold('${stepId}', ${state.activeIdx}, ${act.targetValue}, ${isPerSide}, ${sideToRun})" class="w-[88px] h-[88px] rounded-full bg-indigo-600 hover:bg-indigo-500 text-white flex flex-col items-center justify-center gap-0.5 transition-all shadow-[0_0_28px_rgba(99,102,241,0.45)] active:scale-95 cursor-pointer" title="Start ${isPerSide ? 'Side ' + sideToRun : 'Hold'} (${act.targetValue}s)">
                    <i class="fa-solid fa-play text-2xl ml-0.5"></i>
                    <span class="text-[11px] font-extrabold uppercase tracking-wider text-indigo-100">${sideLabel}</span>
                </button>
            </div>
        `;
    } else if (act.sets && act.sets > 1 && !state.isCircuit) {
        // MULTI-SET STRENGTH MOVEMENT (Straight Sets Only)
        if (!state.completedSets[state.activeIdx]) {
            state.completedSets[state.activeIdx] = new Set();
        }
        const doneSets = state.completedSets[state.activeIdx];

        centerExtraHtml = `
            <div class="flex flex-col items-center gap-4 mt-3 w-full">
                <div class="flex items-center justify-center gap-3.5 sm:gap-5 py-1">
                    ${Array.from({ length: act.sets }).map((_, s) => {
                        const isDone = doneSets.has(s);
                        const isNextTarget = !isDone && (s === 0 || doneSets.has(s - 1));
                        const activeBorder = isNextTarget ? 'border-indigo-400 shadow-[0_0_24px_rgba(99,102,241,0.55)] scale-105 ring-4 ring-indigo-500/20' : 'border-slate-700';
                        const bgClass = isDone ? 'bg-teal-500 border-teal-500 text-white shadow-[0_0_18px_rgba(20,184,166,0.4)]' : 'bg-slate-900 text-slate-300 hover:border-teal-400/50';

                        return `
                            <button onclick="handleCockpitSetClick('${stepId}', ${state.activeIdx}, ${s})" style="width: clamp(56px, min(14vw, 9vh), 80px); height: clamp(56px, min(14vw, 9vh), 80px); font-size: clamp(1.15rem, min(3vw, 2.6vh), 1.65rem);" class="rounded-2xl sm:rounded-3xl border-2 ${activeBorder} ${bgClass} flex items-center justify-center font-black transition-all active:scale-95 cursor-pointer shrink-0" title="Set ${s + 1}">
                                ${isDone ? '<i class="fa-solid fa-check"></i>' : s + 1}
                            </button>
                        `;
                    }).join('')}
                </div>
                <div id="cockpit-rest-box-${stepId}" class="hidden flex-col items-center gap-2 w-full animate-fade-in"></div>
            </div>
        `;
        bottomDockHtml = `
            <div id="cockpit-rest-dock-${stepId}" class="w-full flex items-center justify-center min-h-[56px]">
                <span class="text-xs sm:text-sm font-semibold text-slate-500">Tap each set bubble as you complete it</span>
            </div>
        `;
    } else {
        // SINGLE-SET REPS / CIRCUIT MOVEMENT
        const isDone = state.completedActivities.has(state.activeIdx);
        bottomDockHtml = `
            <div class="w-full flex items-center justify-center pb-1">
                <button onclick="handleCockpitSingleComplete('${stepId}', ${state.activeIdx})" class="w-[88px] h-[88px] rounded-full ${isDone ? 'bg-teal-500 hover:bg-teal-400 text-white shadow-[0_0_26px_rgba(20,184,166,0.4)]' : 'bg-indigo-600 hover:bg-indigo-500 text-white shadow-[0_0_28px_rgba(99,102,241,0.45)]'} transition-all flex flex-col items-center justify-center gap-0.5 cursor-pointer active:scale-95" title="${isDone ? 'Tap to redo exercise' : 'Mark exercise done'}">
                    <i class="fa-solid ${isDone ? 'fa-rotate-left text-xl' : 'fa-check text-2xl'}"></i>
                    <span class="text-[11px] font-extrabold uppercase tracking-wider ${isDone ? 'text-teal-50' : 'text-indigo-100'}">${isDone ? 'Redo' : 'Done'}</span>
                </button>
            </div>
        `;
    }

    stage.innerHTML = `
        <div class="min-h-full w-full max-w-md mx-auto flex flex-col justify-between py-3 sm:py-5 gap-5 animate-fade-in">
            <!-- Upper / Center Hero Focus Content -->
            <div class="flex-1 flex flex-col items-center justify-center text-center gap-3 sm:gap-4">
                <span class="text-[11px] sm:text-xs font-bold uppercase tracking-widest text-slate-400/90">
                    ${contextEyebrow}
                </span>

                <h2 style="font-size: clamp(2.15rem, min(8.5vw, 5.2vh), 3.6rem); line-height: 1.08;" class="font-black text-white tracking-tight">
                    ${act.name}
                </h2>

                <div class="flex flex-col items-center gap-2 mt-0.5">
                    <span style="font-size: clamp(1.25rem, min(4.5vw, 2.9vh), 1.85rem);" class="font-extrabold text-indigo-300 leading-tight">
                        ${targetDisplay}
                    </span>
                    ${eqPillHtml}
                </div>

                ${cueText ? `
                <button type="button" onclick="this.querySelector('.cockpit-cue-text').classList.toggle('line-clamp-3')" class="mt-2 px-3 py-1.5 rounded-xl hover:bg-slate-800/40 text-sm sm:text-base text-slate-300/90 flex items-start justify-center gap-2 max-w-sm transition-colors cursor-pointer" title="Tap to expand or collapse tip">
                    <i class="fa-regular fa-lightbulb text-amber-400/85 text-sm shrink-0 mt-1"></i>
                    <span class="cockpit-cue-text line-clamp-3 leading-relaxed font-medium text-left">${cueText}</span>
                </button>
                ` : ''}

                ${centerExtraHtml}
            </div>

            <!-- Conforming Bottom Thumb-Zone Action Dock -->
            <div class="w-full shrink-0 pt-2">
                ${bottomDockHtml}
            </div>
        </div>
    `;
    renderCockpitUpNextBar(stepId);
}

/**
 * Activity completion hub: routes to transition timers, round rest, or complete
 */
function handleCockpitActivityFinished(stepId, actIdx) {
    const state = window.workoutCockpitState[stepId];
    if (!state) return;

    state.completedActivities.add(actIdx);
    if (window.workoutTimer) window.workoutTimer.stop();

    const act = state.activities[actIdx];
    const prepIndices = getPrepActivityIndices(state);
    const workIndices = getWorkActivityIndices(state);
    const coolIndices = getCoolActivityIndices(state);

    if (!state.isCircuit || state.circuitRounds <= 1) {
        // LINEAR WORKOUT: Always transition through a rest card showing UP NEXT before the next exercise
        let nextUncompleted = -1;
        for (let i = 0; i < state.activities.length; i++) {
            if (!state.completedActivities.has(i)) {
                nextUncompleted = i;
                break;
            }
        }
        if (nextUncompleted !== -1) {
            state.activeIdx = nextUncompleted;
            saveCockpitProgress(stepId);
            const isPrepOrCool = prepIndices.includes(actIdx) || coolIndices.includes(actIdx);
            const restSec = isPrepOrCool ? 15 : getDeterministicRestSeconds(state, act);
            const nextAct = state.activities[nextUncompleted];
            startCockpitTransitionTimer(stepId, restSec, nextAct ? nextAct.name : 'Next Exercise', nextUncompleted);
        } else {
            saveCockpitProgress(stepId);
            renderCockpitHeroStage(stepId);
        }
        renderCockpitPlaylist(stepId);
        updateCockpitProgressBar(stepId);
        return;
    }

    // ==========================================
    // CIRCUIT WORKOUT LIFECYCLE
    // ==========================================
    const isPrep = prepIndices.includes(actIdx);
    const isWork = workIndices.includes(actIdx);
    const isCool = coolIndices.includes(actIdx);

    if (isPrep) {
        // 1. WARMUP PHASE (Outside circuit loop)
        const uncompletedPrep = prepIndices.find(idx => !state.completedActivities.has(idx));
        if (uncompletedPrep !== undefined) {
            state.activeIdx = uncompletedPrep;
            saveCockpitProgress(stepId);
            const nextAct = state.activities[uncompletedPrep];
            startCockpitTransitionTimer(stepId, 15, nextAct ? nextAct.name : 'Next Warm-up', uncompletedPrep);
        } else {
            // Warmup finished -> Transition into Circuit Round 1!
            const firstWorkIdx = workIndices[0] !== undefined ? workIndices[0] : 0;
            state.activeIdx = firstWorkIdx;
            saveCockpitProgress(stepId);
            const nextAct = state.activities[firstWorkIdx];
            startCockpitTransitionTimer(stepId, 15, nextAct ? nextAct.name : 'Round 1', firstWorkIdx, 'Warm-up Complete • Starting Round 1');
        }
    } else if (isWork) {
        // 2. CIRCUIT ROUND WORK PHASE
        const uncompletedWork = workIndices.find(idx => !state.completedActivities.has(idx));

        if (uncompletedWork !== undefined) {
            // Deterministic inter-activity rest
            state.activeIdx = uncompletedWork;
            saveCockpitProgress(stepId);
            const restSec = getDeterministicRestSeconds(state, act);
            const nextAct = state.activities[uncompletedWork];
            const workCompletedCount = workIndices.filter(idx => state.completedActivities.has(idx)).length;
            startCockpitTransitionTimer(stepId, restSec, nextAct ? nextAct.name : 'Next Exercise', uncompletedWork, `Exercise ${workCompletedCount} of ${workIndices.length} Done`);
        } else {
            // All work activities completed for THIS round!
            if (state.currentCircuitRound < state.circuitRounds) {
                // Post-Round Recovery (Rest between rounds)
                saveCockpitProgress(stepId);
                renderCockpitRoundRecovery(stepId);
            } else {
                // Final round finished! Check if there are cool-down activities
                const uncompletedCool = coolIndices.find(idx => !state.completedActivities.has(idx));
                if (uncompletedCool !== undefined) {
                    state.activeIdx = uncompletedCool;
                    saveCockpitProgress(stepId);
                    const nextAct = state.activities[uncompletedCool];
                    startCockpitTransitionTimer(stepId, 15, nextAct ? nextAct.name : 'Cool-down', uncompletedCool, 'All Rounds Done • Heading to Cool-down');
                } else {
                    // Entire workout complete!
                    saveCockpitProgress(stepId);
                    renderCockpitHeroStage(stepId);
                }
            }
        }
    } else if (isCool) {
        // 3. COOLDOWN PHASE (Outside circuit loop)
        const uncompletedCool = coolIndices.find(idx => !state.completedActivities.has(idx));
        if (uncompletedCool !== undefined) {
            state.activeIdx = uncompletedCool;
            saveCockpitProgress(stepId);
            const nextAct = state.activities[uncompletedCool];
            startCockpitTransitionTimer(stepId, 15, nextAct ? nextAct.name : 'Next Cool-down', uncompletedCool);
        } else {
            // Entire workout complete!
            saveCockpitProgress(stepId);
            renderCockpitHeroStage(stepId);
        }
    }

    renderCockpitPlaylist(stepId);
    updateCockpitProgressBar(stepId);
}

/**
 * =========================================================================
 * RADIAL TICK TIMER DIAL (Clock-Bezel Style)
 * Fixed 60-tick seamless clock bezel that unshades discrete ticks clockwise
 * from 12 o'clock based on the exact fractional elapsed time (e.g. 1/4s per
 * tick on a 15s timer, 1/2s per tick on 30s, 1s per tick on 60s).
 * =========================================================================
 */
const COCKPIT_DIAL_TICKS = 60;

function formatCockpitTimerValue(sec) {
    const safeSec = Math.max(0, Math.round(sec));
    const m = Math.floor(safeSec / 60);
    const s = safeSec % 60;
    return m > 0 ? `${m}:${s < 10 ? '0' + s : s}` : `${s}`;
}

function formatCockpitTotalLabel(sec) {
    const safeSec = Math.max(1, Math.round(sec));
    const m = Math.floor(safeSec / 60);
    const s = safeSec % 60;
    if (m === 0) return `${s}s`;
    return s === 0 ? `${m}m` : `${m}m ${s}s`;
}

function getCockpitTickCount() {
    return COCKPIT_DIAL_TICKS;
}

function getCockpitLitTickCount(elapsedFraction, totalTicks = COCKPIT_DIAL_TICKS) {
    const clamped = Math.min(1, Math.max(0, Number(elapsedFraction) || 0));
    if (clamped >= 1) return 0;
    const elapsedTicks = Math.min(totalTicks, Math.floor(clamped * totalTicks));
    return Math.max(0, totalTicks - elapsedTicks);
}

function getCockpitAccentTheme(accent) {
    if (accent === 'amber') {
        return {
            litColor: '#fbbf24',
            urgentColor: '#fb7185',
            pausedColor: 'rgba(251, 191, 36, 0.45)',
            dimColor: 'rgba(148, 163, 184, 0.16)',
            glow: 'drop-shadow(0 0 14px rgba(245, 158, 11, 0.22))',
            iconClass: 'text-amber-400',
            textClass: 'text-amber-100'
        };
    }
    return {
        litColor: '#818cf8',
        urgentColor: '#fbbf24',
        pausedColor: 'rgba(129, 140, 248, 0.45)',
        dimColor: 'rgba(148, 163, 184, 0.16)',
        glow: 'drop-shadow(0 0 14px rgba(99, 102, 241, 0.24))',
        iconClass: 'text-indigo-400',
        textClass: 'text-white'
    };
}

function buildCockpitTicksMarkup(totalTicks, litCount, theme, isUrgent, isPaused) {
    const cx = 80;
    const cy = 80;
    const rInner = 61;
    const rOuter = 71;
    const strokeWidth = 2.0;
    const elapsedCount = Math.max(0, totalTicks - litCount);
    const activeStroke = isPaused ? theme.pausedColor : (isUrgent ? theme.urgentColor : theme.litColor);

    let lines = '';
    for (let i = 0; i < totalTicks; i++) {
        // Start cleanly at 12 o'clock (-90 deg) and progress clockwise
        const angleRad = ((i / totalTicks) * 360 - 90) * (Math.PI / 180);
        const cosA = Math.cos(angleRad);
        const sinA = Math.sin(angleRad);
        const x1 = (cx + rInner * cosA).toFixed(2);
        const y1 = (cy + rInner * sinA).toFixed(2);
        const x2 = (cx + rOuter * cosA).toFixed(2);
        const y2 = (cy + rOuter * sinA).toFixed(2);
        const isLit = i >= elapsedCount;
        lines += `<line data-tick-idx="${i}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${isLit ? activeStroke : theme.dimColor}" stroke-width="${strokeWidth}" stroke-linecap="round" />`;
    }
    return lines;
}

function renderCockpitTickDialHtml(dialId, durationSec, accent = 'indigo', sizeClamp = 'clamp(132px, min(32vw, 22vh), 172px)', stepId = '') {
    const theme = getCockpitAccentTheme(accent);
    const totalTicks = COCKPIT_DIAL_TICKS;
    const ticksMarkup = buildCockpitTicksMarkup(totalTicks, totalTicks, theme, false, false);
    const formattedInitial = formatCockpitTimerValue(durationSec);
    const totalLabel = formatCockpitTotalLabel(durationSec);

    return `
        <div id="${dialId}"
             data-accent="${accent}"
             data-tick-count="${totalTicks}"
             data-last-lit="${totalTicks}"
             data-last-fraction="0"
             data-last-sec="${Math.round(durationSec)}"
             data-total-sec="${Math.round(durationSec)}"
             data-paused="false"
             style="width: ${sizeClamp}; height: ${sizeClamp};"
             class="relative flex items-center justify-center shrink-0 cursor-pointer group select-none"
             title="Tap to pause or resume"
             onclick="event.stopPropagation(); toggleCockpitTimer('${stepId}', '${dialId}');">
            <svg class="w-full h-full overflow-visible" style="filter: ${theme.glow};" viewBox="0 0 160 160">
                <!-- Clean matte inner circular face (Clock aesthetic) -->
                <circle cx="80" cy="80" r="53" fill="#111827" stroke="rgba(148, 163, 184, 0.16)" stroke-width="1" />
                <!-- Seamless 60-tick radial bezel starting at 12 o'clock -->
                <g id="${dialId}-ticks">
                    ${ticksMarkup}
                </g>
            </svg>
            <div class="absolute inset-0 flex flex-col items-center justify-center pointer-events-none px-4">
                <span id="${dialId}-total" class="text-[11px] sm:text-xs font-semibold text-slate-400/90 tracking-wide leading-none mb-1.5">${totalLabel}</span>
                <span id="${dialId}-text" style="font-size: clamp(2.15rem, min(7vw, 5vh), 3.25rem); font-variant-numeric: tabular-nums;" class="font-extrabold ${theme.textClass} tracking-tight leading-none">${formattedInitial}</span>
                <span id="${dialId}-status" class="mt-2 flex items-center gap-1 text-[10px] sm:text-[11px] font-bold uppercase tracking-wider ${theme.iconClass} opacity-80 group-hover:opacity-100 transition-opacity">
                    <i id="${dialId}-icon" class="fa-solid fa-pause text-[10px]"></i>
                </span>
            </div>
        </div>
    `;
}

function updateCockpitTickDial(dialId, remainingSec, elapsedFraction, totalDuration, forcePaint = false) {
    const dialEl = document.getElementById(dialId);
    if (!dialEl) return;

    const accent = dialEl.dataset.accent || 'indigo';
    const theme = getCockpitAccentTheme(accent);
    const isPaused = dialEl.dataset.paused === 'true';
    const safeTotal = Math.max(1, Math.round(totalDuration || Number(dialEl.dataset.totalSec) || 1));
    const safeRemaining = Math.max(0, Math.round(remainingSec));
    const safeFraction = Math.min(1, Math.max(0, Number(elapsedFraction) || 0));

    const totalTicks = COCKPIT_DIAL_TICKS;
    const litCount = safeRemaining <= 0 ? 0 : getCockpitLitTickCount(safeFraction, totalTicks);

    const isUrgent = safeRemaining > 0 && safeRemaining <= 3 && safeTotal > 5;
    const strokeMode = isPaused ? 'paused' : (isUrgent ? 'urgent' : 'normal');
    const prevSec = Number(dialEl.dataset.lastSec);
    const prevLit = Number(dialEl.dataset.lastLit);
    const prevTotal = Number(dialEl.dataset.totalSec);
    const prevMode = dialEl.dataset.strokeMode || 'normal';

    dialEl.dataset.lastFraction = String(safeFraction);

    if (prevSec !== safeRemaining) {
        const textEl = document.getElementById(`${dialId}-text`);
        if (textEl) textEl.textContent = formatCockpitTimerValue(safeRemaining);
        dialEl.dataset.lastSec = String(safeRemaining);
    }

    if (prevTotal !== safeTotal) {
        const totalEl = document.getElementById(`${dialId}-total`);
        if (totalEl) totalEl.textContent = formatCockpitTotalLabel(safeTotal);
        dialEl.dataset.totalSec = String(safeTotal);
    }

    const ticksGroup = document.getElementById(`${dialId}-ticks`);
    if (!ticksGroup) return;

    if (forcePaint || prevLit !== litCount || prevMode !== strokeMode) {
        const elapsedCount = Math.max(0, totalTicks - litCount);
        const activeStroke = isPaused ? theme.pausedColor : (isUrgent ? theme.urgentColor : theme.litColor);
        const lines = ticksGroup.children;
        for (let i = 0; i < lines.length; i++) {
            const desiredStroke = i >= elapsedCount ? activeStroke : theme.dimColor;
            if (lines[i].getAttribute('stroke') !== desiredStroke) {
                lines[i].setAttribute('stroke', desiredStroke);
            }
        }
        dialEl.dataset.lastLit = String(litCount);
        dialEl.dataset.strokeMode = strokeMode;
    }
}

/**
 * Start Inter-Activity Transition Rest Timer (15s Default)
 * Eye-Level "UP NEXT" Preview Card on Top, Radial Tick Timer in Center, Clean Thumb Controls on Bottom
 */
function startCockpitTransitionTimer(stepId, durationSec, nextName, nextIdx, badgeText) {
    const state = window.workoutCockpitState[stepId];
    const stage = document.getElementById(`cockpit-hero-stage-${stepId}`);
    if (!state || !stage || !window.workoutTimer) return;

    state.isTransitioning = true;
    const nextAct = state.activities[nextIdx];
    const dialId = `cockpit-trans-dial-${stepId}`;

    const nextTargetDisplay = (nextAct && typeof formatTargetDisplay === 'function')
        ? formatTargetDisplay(nextAct, { includeSets: !state.isCircuit, isCircuit: state.isCircuit, short: false })
        : (nextAct?.repsDistanceTime || '');

    const nextEq = nextAct && nextAct.equipmentRequired && nextAct.equipmentRequired !== 'Bodyweight' && nextAct.equipmentRequired !== 'None'
        ? ` • ${nextAct.equipmentRequired}` : '';

    stage.innerHTML = `
        <div class="min-h-full w-full max-w-md mx-auto flex flex-col justify-between py-3 sm:py-5 gap-5 animate-fade-in">
            <!-- Upper / Center Rest Content -->
            <div class="flex-1 flex flex-col items-center justify-center text-center gap-6 sm:gap-7">
                <!-- Prominent UP NEXT Preview Card -->
                <div class="w-full bg-slate-900/75 border border-slate-800 rounded-2xl px-5 py-4 shadow-md flex flex-col items-center gap-1">
                    <span class="text-[11px] font-bold text-indigo-400 uppercase tracking-widest">Up Next</span>
                    <h3 style="font-size: clamp(1.45rem, min(5.2vw, 3.6vh), 2.15rem);" class="font-black text-white tracking-tight leading-tight">
                        ${nextAct ? nextAct.name : nextName}
                    </h3>
                    ${(nextTargetDisplay || nextEq) ? `
                    <span class="text-sm sm:text-base text-slate-300 font-semibold mt-0.5">
                        ${nextTargetDisplay}${nextEq}
                    </span>` : ''}
                </div>

                <!-- Large Central 60-Tick Countdown Dial (Tap to Play/Pause) -->
                ${renderCockpitTickDialHtml(dialId, durationSec, 'indigo', 'clamp(178px, min(48vw, 29vh), 224px)', stepId)}
            </div>

            <!-- Conforming Circular Thumb-Zone Controls -->
            <div class="w-full shrink-0 pt-2 pb-1 flex items-center justify-center gap-10 sm:gap-12">
                <button onclick="event.stopPropagation(); if(window.workoutTimer) window.workoutTimer.addTime(15);" class="w-[74px] h-[74px] bg-slate-800/90 hover:bg-slate-700 text-slate-100 border border-slate-700/70 rounded-full font-extrabold text-sm transition-all flex items-center justify-center active:scale-95 cursor-pointer shrink-0" title="Add 15 Seconds">
                    +15s
                </button>
                <button onclick="skipCockpitTransition('${stepId}', ${nextIdx})" class="w-[84px] h-[84px] bg-indigo-600 hover:bg-indigo-500 text-white rounded-full shadow-[0_0_26px_rgba(99,102,241,0.45)] transition-all flex flex-col items-center justify-center gap-0.5 cursor-pointer active:scale-95 shrink-0" title="Start Next Exercise">
                    <i class="fa-solid fa-play text-xl ml-0.5"></i>
                    <span class="text-[11px] font-extrabold uppercase tracking-wider text-indigo-100">Start</span>
                </button>
            </div>
        </div>
    `;

    window.workoutTimer.start(durationSec,
        (remainingSec, fraction, totalSec) => {
            updateCockpitTickDial(dialId, remainingSec, fraction, totalSec || durationSec);
        },
        () => {
            skipCockpitTransition(stepId, nextIdx);
        }
    );
}

/**
 * Skip transition timer and load next activity
 */
function skipCockpitTransition(stepId, nextIdx) {
    const state = window.workoutCockpitState[stepId];
    if (!state) return;
    if (window.workoutTimer) window.workoutTimer.stop();
    state.isTransitioning = false;
    state.activeIdx = nextIdx;
    saveCockpitProgress(stepId);
    renderCockpitHeroStage(stepId);
    renderCockpitPlaylist(stepId);
    updateCockpitProgressBar(stepId);
}

/**
 * Render Post-Round Recovery Stage (Rest between circuit rounds)
 * Eye-Level "UP NEXT" Preview Card on Top, Radial Tick Timer in Center, Clean Thumb Controls on Bottom
 */
function renderCockpitRoundRecovery(stepId) {
    const state = window.workoutCockpitState[stepId];
    const stage = document.getElementById(`cockpit-hero-stage-${stepId}`);
    if (!state || !stage || !window.workoutTimer) return;

    state.isTransitioning = true;
    const workIndices = getWorkActivityIndices(state);
    const firstWorkAct = workIndices.length > 0 ? state.activities[workIndices[0]] : null;
    const nextActName = firstWorkAct ? firstWorkAct.name : 'Circuit';
    const dialId = `cockpit-circuit-dial-${stepId}`;

    const nextTargetDisplay = (firstWorkAct && typeof formatTargetDisplay === 'function')
        ? formatTargetDisplay(firstWorkAct, { includeSets: !state.isCircuit, isCircuit: state.isCircuit, short: false })
        : (firstWorkAct?.repsDistanceTime || '');

    const nextEq = firstWorkAct && firstWorkAct.equipmentRequired && firstWorkAct.equipmentRequired !== 'Bodyweight' && firstWorkAct.equipmentRequired !== 'None'
        ? ` • ${firstWorkAct.equipmentRequired}` : '';

    // Deterministic round recovery break
    const roundRestDuration = getDeterministicRoundRestSeconds(state);

    stage.innerHTML = `
        <div class="min-h-full w-full max-w-md mx-auto flex flex-col justify-between py-3 sm:py-5 gap-5 animate-fade-in">
            <!-- Upper / Center Round Recovery Content -->
            <div class="flex-1 flex flex-col items-center justify-center text-center gap-6 sm:gap-7">
                <!-- Prominent UP NEXT Preview Card -->
                <div class="w-full bg-slate-900/75 border border-amber-500/25 rounded-2xl px-5 py-4 shadow-md flex flex-col items-center gap-1">
                    <span class="text-[11px] font-bold text-amber-400 uppercase tracking-widest">Round ${state.currentCircuitRound} Done • Up Next</span>
                    <h3 style="font-size: clamp(1.45rem, min(5.2vw, 3.6vh), 2.15rem);" class="font-black text-white tracking-tight leading-tight">
                        Round ${state.currentCircuitRound + 1}: ${nextActName}
                    </h3>
                    ${(nextTargetDisplay || nextEq) ? `
                    <span class="text-sm sm:text-base text-slate-300 font-semibold mt-0.5">
                        ${nextTargetDisplay}${nextEq}
                    </span>` : ''}
                </div>

                <!-- Large Central 60-Tick Countdown Dial (Tap to Play/Pause) -->
                ${renderCockpitTickDialHtml(dialId, roundRestDuration, 'amber', 'clamp(178px, min(48vw, 29vh), 224px)', stepId)}
            </div>

            <!-- Conforming Circular Thumb-Zone Controls -->
            <div class="w-full shrink-0 pt-2 pb-1 flex items-center justify-center gap-10 sm:gap-12">
                <button onclick="event.stopPropagation(); if(window.workoutTimer) window.workoutTimer.addTime(15);" class="w-[74px] h-[74px] bg-slate-800/90 hover:bg-slate-700 text-slate-100 border border-slate-700/70 rounded-full font-extrabold text-sm transition-all flex items-center justify-center active:scale-95 cursor-pointer shrink-0" title="Add 15 Seconds">
                    +15s
                </button>
                <button onclick="advanceCircuitRound('${stepId}')" class="w-[84px] h-[84px] bg-indigo-600 hover:bg-indigo-500 text-white rounded-full shadow-[0_0_26px_rgba(99,102,241,0.45)] transition-all flex flex-col items-center justify-center gap-0.5 cursor-pointer active:scale-95 shrink-0" title="Start Round ${state.currentCircuitRound + 1}">
                    <i class="fa-solid fa-play text-xl ml-0.5"></i>
                    <span class="text-[11px] font-extrabold uppercase tracking-wider text-indigo-100">Rd ${state.currentCircuitRound + 1}</span>
                </button>
            </div>
        </div>
    `;

    window.workoutTimer.start(roundRestDuration,
        (remainingSec, fraction, totalSec) => {
            updateCockpitTickDial(dialId, remainingSec, fraction, totalSec || roundRestDuration);
        },
        () => {
            advanceCircuitRound(stepId);
        }
    );
}

/**
 * Handle Multi-Set Bubble Click (Straight sets)
 */
function handleCockpitSetClick(stepId, actIdx, setIdx) {
    const state = window.workoutCockpitState[stepId];
    if (!state) return;

    if (!state.completedSets[actIdx]) {
        state.completedSets[actIdx] = new Set();
    }
    const doneSets = state.completedSets[actIdx];
    const act = state.activities[actIdx];

    if (doneSets.has(setIdx)) {
        // UNCHECK SET
        doneSets.delete(setIdx);
        state.completedActivities.delete(actIdx);
        if (window.workoutTimer) window.workoutTimer.stop();
        saveCockpitProgress(stepId);
        renderCockpitHeroStage(stepId);
        renderCockpitPlaylist(stepId);
        updateCockpitProgressBar(stepId);
        return;
    }

    // CHECK SET
    doneSets.add(setIdx);
    const isFinalSet = doneSets.size >= act.sets;

    if (isFinalSet) {
        handleCockpitActivityFinished(stepId, actIdx);
    } else {
        const restSec = getDeterministicRestSeconds(state, act);
        saveCockpitProgress(stepId);
        renderCockpitHeroStage(stepId);
        renderCockpitPlaylist(stepId);
        updateCockpitProgressBar(stepId);
        startCockpitRestTimer(stepId, actIdx, setIdx, restSec);
    }
}

/**
 * Start Inter-Set Rest Countdown with Clean Radial Tick Dial (3-Column layout)
 */
function startCockpitRestTimer(stepId, actIdx, currentSetIdx, durationSec) {
    const state = window.workoutCockpitState[stepId];
    const act = state ? state.activities[actIdx] : null;
    if (!act || !window.workoutTimer) return;

    const restBox = document.getElementById(`cockpit-rest-box-${stepId}`);
    if (!restBox) return;

    const nextSetNum = currentSetIdx + 2;
    const eqLabel = act.equipmentRequired && act.equipmentRequired !== 'Bodyweight' && act.equipmentRequired !== 'None'
        ? ` • ${act.equipmentRequired}` : '';
    const dialId = `cockpit-rest-dial-${stepId}`;

    restBox.innerHTML = `
        <div class="flex flex-col items-center gap-3 w-full pt-1">
            <!-- Subtle Runway Label -->
            <span class="text-xs font-bold text-indigo-300/90 uppercase tracking-wider">
                Rest • Next: Set ${nextSetNum}${eqLabel}
            </span>
            ${renderCockpitTickDialHtml(dialId, durationSec, 'indigo', 'clamp(158px, min(42vw, 24vh), 196px)', stepId)}
        </div>
    `;
    restBox.classList.remove('hidden');
    restBox.classList.add('flex');

    const restDock = document.getElementById(`cockpit-rest-dock-${stepId}`);
    if (restDock) {
        restDock.innerHTML = `
            <div class="flex items-center justify-center gap-7 sm:gap-9 w-full pb-1">
                <button onclick="event.stopPropagation(); startCockpitRestTimer('${stepId}', ${actIdx}, ${currentSetIdx}, ${durationSec});" class="w-14 h-14 shrink-0 bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-white border border-slate-800 rounded-full flex items-center justify-center transition-all active:scale-95 cursor-pointer" title="Restart Rest Timer">
                    <i class="fa-solid fa-rotate-left text-sm"></i>
                </button>
                <button onclick="event.stopPropagation(); if(window.workoutTimer) window.workoutTimer.skip();" class="w-[84px] h-[84px] shrink-0 bg-emerald-600 hover:bg-emerald-500 text-white rounded-full shadow-[0_0_24px_rgba(16,185,129,0.4)] transition-all flex flex-col items-center justify-center gap-0.5 active:scale-95 cursor-pointer" title="Done / Next Set">
                    <i class="fa-solid fa-check text-2xl"></i>
                    <span class="text-[11px] font-extrabold uppercase tracking-wider text-emerald-50">Next</span>
                </button>
                <button onclick="event.stopPropagation(); if(window.workoutTimer) window.workoutTimer.addTime(15);" class="w-14 h-14 shrink-0 bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-800 rounded-full font-bold text-xs transition-all flex items-center justify-center active:scale-95 cursor-pointer" title="Add 15 Seconds">
                    +15s
                </button>
            </div>
        `;
    }

    window.workoutTimer.start(durationSec,
        (remainingSec, fraction, totalSec) => {
            updateCockpitTickDial(dialId, remainingSec, fraction, totalSec || durationSec);
        },
        () => {
            renderCockpitHeroStage(stepId);
        }
    );
}

/**
 * Start Timed Hold Countdown (e.g. Plank)
 */
function startCockpitTimedHold(stepId, actIdx, durationSec, isPerSide, sideNum) {
    const state = window.workoutCockpitState[stepId];
    if (!state || !window.workoutTimer) return;

    const timerBox = document.getElementById(`cockpit-hold-timer-${stepId}`);
    if (!timerBox) return;

    const dialId = `cockpit-hold-dial-${stepId}`;

    timerBox.innerHTML = `
        <div class="flex flex-col items-center justify-center py-2">
            ${renderCockpitTickDialHtml(dialId, durationSec, 'indigo', 'clamp(174px, min(46vw, 27vh), 218px)', stepId)}
        </div>
    `;
    timerBox.classList.remove('hidden');
    timerBox.classList.add('flex');

    const holdDock = document.getElementById(`cockpit-hold-dock-${stepId}`);
    if (holdDock) {
        holdDock.innerHTML = `
            <div class="flex items-center justify-center gap-7 sm:gap-9 w-full pb-1">
                <button onclick="event.stopPropagation(); resetActiveCockpitTimer('${stepId}');" class="w-14 h-14 shrink-0 bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-white border border-slate-800 rounded-full flex items-center justify-center transition-all active:scale-95 cursor-pointer" title="Reset Timer">
                    <i class="fa-solid fa-rotate-left text-sm"></i>
                </button>
                <button onclick="event.stopPropagation(); if(window.workoutTimer) window.workoutTimer.skip();" class="w-[84px] h-[84px] shrink-0 bg-emerald-600 hover:bg-emerald-500 text-white rounded-full shadow-[0_0_24px_rgba(16,185,129,0.4)] transition-all flex flex-col items-center justify-center gap-0.5 active:scale-95 cursor-pointer" title="Complete / Next">
                    <i class="fa-solid fa-check text-2xl"></i>
                    <span class="text-[11px] font-extrabold uppercase tracking-wider text-emerald-50">Done</span>
                </button>
                <button onclick="event.stopPropagation(); if(window.workoutTimer) window.workoutTimer.addTime(15);" class="w-14 h-14 shrink-0 bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-800 rounded-full font-bold text-xs transition-all flex items-center justify-center active:scale-95 cursor-pointer" title="Add 15 Seconds">
                    +15s
                </button>
            </div>
        `;
    }

    window.workoutTimer.start(durationSec,
        (remainingSec, fraction, totalSec) => {
            updateCockpitTickDial(dialId, remainingSec, fraction, totalSec || durationSec);
        },
        () => {
            if (isPerSide && sideNum === 1) {
                state.sideState[actIdx] = 2;
                saveCockpitProgress(stepId);
                renderCockpitHeroStage(stepId);
            } else {
                handleCockpitActivityFinished(stepId, actIdx);
            }
        }
    );
}

/**
 * Handle Single-set Movement Complete
 */
function handleCockpitSingleComplete(stepId, actIdx) {
    const state = window.workoutCockpitState[stepId];
    if (!state) return;

    if (state.completedActivities.has(actIdx)) {
        // Redo / Uncheck
        state.completedActivities.delete(actIdx);
        saveCockpitProgress(stepId);
        renderCockpitHeroStage(stepId);
        renderCockpitPlaylist(stepId);
        updateCockpitProgressBar(stepId);
    } else {
        handleCockpitActivityFinished(stepId, actIdx);
    }
}

/**
 * Advance to next Circuit Round
 */
function advanceCircuitRound(stepId) {
    const state = window.workoutCockpitState[stepId];
    if (!state) return;

    if (window.workoutTimer) {
        window.workoutTimer.stop();
    }

    state.currentCircuitRound++;
    state.isTransitioning = false;

    // Reset completion for WORK activities ONLY (Warmup stays marked as completed!)
    const workIndices = getWorkActivityIndices(state);
    workIndices.forEach(idx => {
        state.completedActivities.delete(idx);
        delete state.completedSets[idx];
        delete state.sideState[idx];
    });

    state.activeIdx = workIndices[0] !== undefined ? workIndices[0] : 0;
    saveCockpitProgress(stepId);

    renderCockpitHeroStage(stepId);
    renderCockpitPlaylist(stepId);
    updateCockpitProgressBar(stepId);
}

/**
 * Render the Expandable Workout Queue Drawer List & sync Bottom Up-Next Bar
 */
function renderCockpitPlaylist(stepId) {
    const state = window.workoutCockpitState[stepId];
    renderCockpitUpNextBar(stepId);
    const container = document.getElementById(`cockpit-playlist-${stepId}`);
    if (!state || !container) return;

    const prepIndices = getPrepActivityIndices(state);
    const coolIndices = getCoolActivityIndices(state);

    container.innerHTML = state.activities.map((act, idx) => {
        const isCompleted = state.completedActivities.has(idx);
        const isActive = idx === state.activeIdx;
        const isPrep = prepIndices.includes(idx);
        const isCool = coolIndices.includes(idx);

        let rowStyle = 'bg-slate-950/60 border-slate-800/80 text-slate-200 hover:bg-slate-800/60 hover:border-slate-700';
        let statusIcon = `<span class="w-6 h-6 rounded-full bg-slate-800 border border-slate-700 flex items-center justify-center text-[11px] text-slate-400 font-bold font-mono shrink-0">${idx + 1}</span>`;

        if (isCompleted) {
            rowStyle = 'bg-slate-950/30 border-slate-800/40 opacity-60 text-slate-400 hover:opacity-90';
            statusIcon = `<span class="w-6 h-6 rounded-full bg-teal-500/20 border border-teal-500/40 flex items-center justify-center text-[11px] text-teal-400 font-bold shrink-0"><i class="fa-solid fa-check"></i></span>`;
        } else if (isActive) {
            rowStyle = 'bg-indigo-950/50 border-indigo-500/60 text-white';
            statusIcon = `<span class="w-6 h-6 rounded-full bg-indigo-500 border border-indigo-400 flex items-center justify-center text-[9px] text-white font-bold shrink-0"><i class="fa-solid fa-play ml-0.5"></i></span>`;
        }

        // Tag label for prep / cool
        let tagBadge = '';
        if (isPrep) {
            tagBadge = `<span class="text-[9px] text-amber-400/90 font-extrabold uppercase bg-amber-500/10 px-1.5 py-0.5 rounded border border-amber-500/20 mr-1.5 shrink-0">Warm-up</span>`;
        } else if (isCool) {
            tagBadge = `<span class="text-[9px] text-teal-400/90 font-extrabold uppercase bg-teal-500/10 px-1.5 py-0.5 rounded border border-teal-500/20 mr-1.5 shrink-0">Cool-down</span>`;
        }

        // Subtitle
        const targetText = (typeof formatTargetDisplay === 'function')
            ? formatTargetDisplay(act, { includeSets: !state.isCircuit, isCircuit: state.isCircuit, short: true })
            : (act.repsDistanceTime || '');

        return `
            <div id="cockpit-item-${stepId}-${idx}" onclick="jumpToCockpitExercise('${stepId}', ${idx})" class="flex items-center justify-between px-3.5 py-3 rounded-2xl border ${rowStyle} transition-all cursor-pointer active:scale-99 shrink-0">
                <div class="flex items-center gap-3 min-w-0 flex-1">
                    ${statusIcon}
                    <div class="flex flex-col min-w-0 flex-1">
                        <div class="flex items-center min-w-0">
                            ${tagBadge}
                            <span class="text-xs sm:text-sm font-bold truncate ${isActive ? 'text-indigo-200' : ''}">${act.name}</span>
                        </div>
                        <span class="text-[11px] text-slate-400 font-medium truncate">${targetText}${act.equipmentRequired && act.equipmentRequired !== 'Bodyweight' && act.equipmentRequired !== 'None' ? ' • ' + act.equipmentRequired : ''}</span>
                    </div>
                </div>
                ${isActive
                    ? `<span class="text-[10px] font-extrabold uppercase tracking-wider text-indigo-400 shrink-0 ml-2">Now</span>`
                    : `<i class="fa-solid fa-chevron-right text-[10px] text-slate-600 shrink-0 ml-2"></i>`}
            </div>
        `;
    }).join('');
}

/**
 * Toggle Timer Play/Pause with visual icon & tick dial update
 */
function toggleCockpitTimer(stepId, dialId) {
    if (!window.workoutTimer) return;
    const dialEl = document.getElementById(dialId);
    const statusEl = document.getElementById(`${dialId}-status`);
    const accent = dialEl ? (dialEl.dataset.accent || 'indigo') : 'indigo';
    const theme = getCockpitAccentTheme(accent);

    if (window.workoutTimer.isPaused) {
        window.workoutTimer.resume();
        if (dialEl) {
            dialEl.dataset.paused = 'false';
            updateCockpitTickDial(dialId, Number(dialEl.dataset.lastSec) || 0, Number(dialEl.dataset.lastFraction) || 0, Number(dialEl.dataset.totalSec) || 1, true);
        }
        if (statusEl) {
            statusEl.className = `mt-1.5 flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider ${theme.iconClass} opacity-80 group-hover:opacity-100 transition-opacity`;
            statusEl.innerHTML = `<i id="${dialId}-icon" class="fa-solid fa-pause text-[10px]"></i>`;
        }
    } else {
        window.workoutTimer.pause();
        if (dialEl) {
            dialEl.dataset.paused = 'true';
            updateCockpitTickDial(dialId, Number(dialEl.dataset.lastSec) || 0, Number(dialEl.dataset.lastFraction) || 0, Number(dialEl.dataset.totalSec) || 1, true);
        }
        if (statusEl) {
            statusEl.className = `mt-1.5 flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-amber-400 opacity-95 transition-opacity`;
            statusEl.innerHTML = `<i id="${dialId}-icon" class="fa-solid fa-play text-[9px]"></i> Paused`;
        }
    }
}
