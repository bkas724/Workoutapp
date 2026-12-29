function triggerEmergencyAdaptation() {
            document.getElementById('emergency-adapt-modal').classList.remove('hidden');
            document.getElementById('emergency-override-notes').value = "";
        }

function closeEmergencyModal() {
            document.getElementById('emergency-adapt-modal').classList.add('hidden');
        }

async function buildEliteCoachPayload(userDocRef, activeWorkouts, userProfile, gatewayOverrideNotes = "") {
    // 1. Fetch recent history (pull up to 28 completed workouts to cover the last month of activity)
    let historySnapshot = null;
    try {
        historySnapshot = await userDocRef.collection("history")
            .orderBy("dateExecuted", "desc")
            .limit(28)
            .get();
    } catch (e) {
        console.warn("History fetch warning:", e);
    }

    const allCompletedMap = new Map();

    // Add past history items
    if (historySnapshot) {
        historySnapshot.forEach(doc => {
            const data = doc.data();
            if (data && (data.completed || data.dateExecuted)) {
                allCompletedMap.set(data.id || doc.id, { ...data, id: data.id || doc.id });
            }
        });
    }

    // Add/override active phase completed workouts
    if (Array.isArray(activeWorkouts)) {
        activeWorkouts.forEach(w => {
            if (w && w.completed) {
                allCompletedMap.set(w.id, w);
            }
        });
    }

    const allCompletedList = Array.from(allCompletedMap.values());
    // Sort chronologically (oldest to newest)
    allCompletedList.sort((a, b) => {
        const timeA = a.dateExecuted ? parseLocalDate(a.dateExecuted).getTime() : 0;
        const timeB = b.dateExecuted ? parseLocalDate(b.dateExecuted).getTime() : 0;
        return timeA - timeB;
    });

    // Take the most recent 14 completed workouts (representing the last 2 completed training blocks)
    const recentCompleted = allCompletedList.slice(-14);

    // 2. Extract clean, lightweight, ground-truth workout summaries (strip DOM, trackpoints, heavy exercise arrays)
    const sanitizedHistory = recentCompleted.map(w => {
        const type = (w.type || w.actualActivityType || 'run').toLowerCase();
        const workoutCategory = w.workoutCategory || (type === 'strength' ? 'strength' : (type === 'rest' ? 'rest' : 'continuous_run'));

        // Distance & duration resolution
        let actualDist = null;
        if (w.actualLoggedDistance !== null && w.actualLoggedDistance !== undefined && w.actualLoggedDistance !== "") {
            actualDist = parseFloat(w.actualLoggedDistance);
        } else if (w.uploadedWorkoutFile && w.uploadedWorkoutFile.totalDistanceMeters) {
            actualDist = parseFloat((w.uploadedWorkoutFile.totalDistanceMeters / 1609.344).toFixed(2));
        }

        let actualDur = null;
        if (w.actualLoggedDuration !== null && w.actualLoggedDuration !== undefined && w.actualLoggedDuration !== "") {
            actualDur = parseFloat(w.actualLoggedDuration);
        } else if (w.uploadedWorkoutFile && w.uploadedWorkoutFile.duration) {
            actualDur = Math.round(parseFloat(w.uploadedWorkoutFile.duration) / 60);
        }

        // Heart rate & zone
        const avgHr = (w.uploadedWorkoutFile && w.uploadedWorkoutFile.avgHeartRate) || w.actualHeartRate || w.rawHr || null;

        return {
            id: w.id,
            dateExecuted: w.dateExecuted || null,
            workoutTitle: w.workoutTitle || "Workout",
            type: type,
            workoutCategory: workoutCategory,
            actualLoggedPace: w.actualLoggedPace || (w.uploadedWorkoutFile && w.uploadedWorkoutFile.avgPace) || null,
            actualLoggedDistance: actualDist,
            targetDistance: w.targetDistance ? parseFloat(w.targetDistance) : null,
            actualLoggedDuration: actualDur,
            targetDuration: w.targetDuration ? parseFloat(w.targetDuration) : null,
            avgHeartRate: avgHr ? Math.round(avgHr) : null,
            effortZone: w.effortZone || null,
            rpeScore: w.rpeScore ? parseInt(w.rpeScore) : null,
            intervalRepCount: w.intervalRepCount ? parseInt(w.intervalRepCount) : null,
            intervalWorkValue: w.intervalWorkValue ? parseFloat(w.intervalWorkValue) : null,
            intervalWorkUnit: w.intervalWorkUnit || null,
            intervalRestSeconds: w.intervalRestSeconds ? parseInt(w.intervalRestSeconds) : null,
            repSplits: Array.isArray(w.repSplits) ? w.repSplits : null,
            circuitRounds: w.circuitRounds ? parseInt(w.circuitRounds) : null,
            isCircuit: Boolean(w.isCircuit),
            userWorkoutNotes: w.userWorkoutNotes ? String(w.userWorkoutNotes).trim().slice(0, 150) : null
        };
    });

    // 3. Compute Aggregate Training Metrics
    // A. Rolling JIT Consistency & Block Completion timeframe
    let jitScore = 100;
    if (typeof calculateRollingJITConsistency === 'function') {
        jitScore = calculateRollingJITConsistency(Array.from(allCompletedMap.values()), activeWorkouts);
    }

    let daysElapsedForLastBlock = null;
    let lastBlockWorkoutCount = 0;
    let totalSpanDays = null;

    if (recentCompleted.length > 0) {
        const lastBlock = recentCompleted.slice(-7);
        lastBlockWorkoutCount = lastBlock.length;
        const firstDateLastBlock = lastBlock[0].dateExecuted ? parseLocalDate(lastBlock[0].dateExecuted) : null;
        const lastDateLastBlock = lastBlock[lastBlock.length - 1].dateExecuted ? parseLocalDate(lastBlock[lastBlock.length - 1].dateExecuted) : null;
        if (firstDateLastBlock && lastDateLastBlock && !isNaN(firstDateLastBlock.getTime()) && !isNaN(lastDateLastBlock.getTime())) {
            daysElapsedForLastBlock = Math.max(1, Math.ceil(Math.abs(lastDateLastBlock - firstDateLastBlock) / (1000 * 60 * 60 * 24)) + 1);
        }

        const overallFirstDate = recentCompleted[0].dateExecuted ? parseLocalDate(recentCompleted[0].dateExecuted) : null;
        const overallLastDate = recentCompleted[recentCompleted.length - 1].dateExecuted ? parseLocalDate(recentCompleted[recentCompleted.length - 1].dateExecuted) : null;
        if (overallFirstDate && overallLastDate && !isNaN(overallFirstDate.getTime()) && !isNaN(overallLastDate.getTime())) {
            totalSpanDays = Math.max(1, Math.ceil(Math.abs(overallLastDate - overallFirstDate) / (1000 * 60 * 60 * 24)) + 1);
        }
    }

    const jitRating = jitScore >= 90 ? "High (100% on-schedule)" : (jitScore >= 70 ? "Moderate" : "Extended spacing / Deload pace");

    // B. Weekly Volume aggregates for last 2 blocks
    const weeklyVolume = [];
    const block1Workouts = recentCompleted.slice(0, Math.max(0, recentCompleted.length - 7));
    const block2Workouts = recentCompleted.slice(-7);

    const aggregateBlockVolume = (workouts, label) => {
        let totalMiles = 0;
        let totalMins = 0;
        let runCount = 0;
        let strengthCount = 0;

        workouts.forEach(w => {
            const isRun = w.type === 'run' || w.type === 'easy' || w.type === 'fast' || w.type === 'tempo' || w.type === 'interval' || w.type === 'long';
            const isStrength = w.type === 'strength';

            if (isRun) {
                runCount++;
                if (w.actualLoggedDistance) totalMiles += w.actualLoggedDistance;
                else if (w.targetDistance) totalMiles += w.targetDistance;
            }
            if (isStrength) {
                strengthCount++;
            }

            if (w.actualLoggedDuration) totalMins += w.actualLoggedDuration;
            else if (w.targetDuration) totalMins += w.targetDuration;
            else if (isStrength) totalMins += 30;
            else if (isRun) totalMins += 30;
        });

        return {
            label,
            totalMiles: parseFloat(totalMiles.toFixed(1)),
            totalMinutes: Math.round(totalMins),
            runCount,
            strengthCount
        };
    };

    if (block1Workouts.length > 0) {
        weeklyVolume.push(aggregateBlockVolume(block1Workouts, "Prior Block"));
    }
    if (block2Workouts.length > 0) {
        weeklyVolume.push(aggregateBlockVolume(block2Workouts, "Most Recent Block"));
    }

    let volumeDeltaPct = null;
    if (weeklyVolume.length === 2 && weeklyVolume[0].totalMiles > 0) {
        const delta = ((weeklyVolume[1].totalMiles - weeklyVolume[0].totalMiles) / weeklyVolume[0].totalMiles) * 100;
        volumeDeltaPct = parseFloat(delta.toFixed(1));
    }

    // C. Biometric Weight Trend (Current Weight + 7-14 day delta)
    let weightTrend = null;
    const currentWeight = userProfile?.weight ? parseFloat(userProfile.weight) : null;
    if (currentWeight) {
        let previousWeight = null;
        let daysElapsed = 14;
        const bmiHist = userProfile?.bmiHistory;
        if (Array.isArray(bmiHist) && bmiHist.length > 1) {
            const now = new Date().getTime();
            const olderEntries = bmiHist.filter(entry => {
                if (!entry.date) return false;
                const entryTime = new Date(entry.date).getTime();
                const diffDays = (now - entryTime) / (1000 * 60 * 60 * 24);
                return diffDays >= 6;
            });
            if (olderEntries.length > 0) {
                const targetOldEntry = olderEntries[olderEntries.length - 1];
                previousWeight = parseFloat(targetOldEntry.weight);
                const oldTime = new Date(targetOldEntry.date).getTime();
                daysElapsed = Math.max(1, Math.round((now - oldTime) / (1000 * 60 * 60 * 24)));
            }
        }
        weightTrend = {
            currentWeight: currentWeight,
            previousWeight: previousWeight,
            deltaLbs: previousWeight ? parseFloat((currentWeight - previousWeight).toFixed(1)) : null,
            daysElapsed: daysElapsed
        };
    }

    const trainingMetrics = {
        recentJITConsistency: {
            score: jitScore,
            daysElapsedForLastBlock: daysElapsedForLastBlock,
            workoutCount: lastBlockWorkoutCount,
            rating: jitRating
        },
        weeklyVolume: weeklyVolume,
        volumeDeltaPct: volumeDeltaPct,
        weightTrend: weightTrend
    };

    // 4. Slim down profile payload (strip bmiHistory, paceHistory, large GPX blobs)
    const resolvedTargetDate = typeof getProfileTargetDate === 'function' ? getProfileTargetDate(userProfile) : (userProfile?.targetDate || userProfile?.dynamicGoalData?.targetDate || null);
    const resolvedDaysUntilRace = typeof getDaysUntilRace === 'function' ? getDaysUntilRace(userProfile) : null;

    const cleanProfile = {
        age: userProfile?.age,
        weight: userProfile?.weight,
        heightInches: userProfile?.heightInches,
        sex: userProfile?.sex,
        fitnessLevel: userProfile?.fitnessLevel,
        primaryGoal: userProfile?.primaryGoal,
        journeyStatus: userProfile?.journeyStatus || 'active',
        journeyTitle: userProfile?.journeyTitle,
        journeyDescription: userProfile?.journeyDescription || null,
        daysAvailable: userProfile?.daysAvailable,
        desiredWorkoutLength: userProfile?.desiredWorkoutLength,
        includeStrength: userProfile?.includeStrength,
        strengthType: userProfile?.strengthType || null,
        trainingFocusRatio: userProfile?.trainingFocusRatio,
        equipmentList: userProfile?.equipmentList,
        why: userProfile?.why || userProfile?.whyMotivation,
        whyMotivation: userProfile?.whyMotivation || userProfile?.why,
        secondaryGoal: userProfile?.secondaryGoal || null,
        recurringAnchors: Array.isArray(userProfile?.recurringAnchors) ? userProfile.recurringAnchors : [],
        targetWeight: userProfile?.targetWeight || null,
        openFlowBlocksCompleted: userProfile?.openFlowBlocksCompleted || 0,
        userBaselineNotes: userProfile?.userBaselineNotes,
        chronicLimitations: userProfile?.chronicLimitations,
        acuteInjuries: userProfile?.acuteInjuries,
        coachMemory: typeof buildCoachMemoryPayloadForAI === 'function'
            ? buildCoachMemoryPayloadForAI(userProfile)
            : (userProfile?.coachMemory || null),
        emergencyOverrideNotes: userProfile?.emergencyOverrideNotes,
        gatewayOverrideNotes: (gatewayOverrideNotes || userProfile?.gatewayOverrideNotes || "").trim() || null,
        prescriptiveMeals: userProfile?.prescriptiveMeals,
        dietaryPreferences: userProfile?.dietaryPreferences,
        activeAdjustedGoal: userProfile?.activeAdjustedGoal,
        currentEstimated5k: (typeof getCurrentAbilityRacePace === 'function' ? getCurrentAbilityRacePace(userProfile) : null) || userProfile?.currentEstimated5k || userProfile?.baseline5k,
        baseline5k: userProfile?.baseline5k,
        macrocyclePlan: userProfile?.macrocyclePlan,
        journeyStartDate: userProfile?.journeyStartDate,
        targetDate: resolvedTargetDate,
        targetDistance: userProfile?.dynamicGoalData?.targetDistance || userProfile?.targetDistance || null,
        daysUntilRace: resolvedDaysUntilRace,
        raceZipCode: userProfile?.raceZipCode || null,
        raceStartTime: userProfile?.raceStartTime || "08:00",
        raceWeekNotes: userProfile?.raceWeekNotes || null
    };

    // Remove undefined/null/NaN
    const sanitizeObj = (obj) => {
        if (obj === null || obj === undefined) return obj;
        if (typeof obj === 'number' && isNaN(obj)) return null;
        if (Array.isArray(obj)) return obj.map(sanitizeObj);
        if (typeof obj === 'object') {
            const newObj = {};
            for (let k in obj) {
                if (obj[k] !== undefined) {
                    newObj[k] = sanitizeObj(obj[k]);
                }
            }
            return newObj;
        }
        return obj;
    };

    return {
        cleanProfile: sanitizeObj(cleanProfile),
        cleanHistory: sanitizeObj(sanitizedHistory),
        trainingMetrics: sanitizeObj(trainingMetrics)
    };
}

async function submitEmergencyAdaptation() {
            if (window.isGeneratingBlock) {
                console.warn("Block generation already in progress.");
                return;
            }
            window.isGeneratingBlock = true;

            const emergencyBtn = document.getElementById('emergency-submit-btn');
            if (emergencyBtn) {
                emergencyBtn.disabled = true;
                emergencyBtn.innerHTML = `<i class="fa-solid fa-circle-notch animate-spin"></i> Adapting...`;
                emergencyBtn.classList.add('opacity-60', 'cursor-not-allowed');
            }

            const notes = document.getElementById('emergency-override-notes').value.trim();
            closeEmergencyModal();
            showAutopilotLoader();

            const userDocRef = db.collection("users").doc(userId);

            try {
                const currentPhaseIndex = userProfileData.currentPhaseIndex || 1;

                // 1. Update Profile with new Acute Injury locally first (so it gets sent to AI)
                let newAcute = (userProfileData.acuteInjuries || "").trim();
                if (notes) {
                    newAcute = newAcute ? newAcute + " | " + notes : notes;
                }
                userProfileData.acuteInjuries = newAcute;

                // 2. Build streamlined 2-week history, training metrics, and slim profile
                const { cleanProfile, cleanHistory, trainingMetrics } = await buildEliteCoachPayload(userDocRef, activePhaseWorkouts, userProfileData);

                // 3. Call the AI API BEFORE wiping active_phase
                const generateWorkoutBlock = firebase.functions().httpsCallable('generateWorkoutBlock', { timeout: 120000 });
                const aiResult = await generateWorkoutBlock({
                    phaseIndex: currentPhaseIndex,
                    profile: cleanProfile,
                    history: cleanHistory,
                    trainingMetrics: trainingMetrics
                });

                let newWorkouts = aiResult.data.workouts || [];

                // 4. If AI succeeds, NOW we safely wipe the uncompleted workouts in active_phase 
                // and archive the completed ones.
                const batchArchive = db.batch();
                activePhaseWorkouts.forEach((w) => {
                    if (w.completed) {
                        batchArchive.set(userDocRef.collection("history").doc(w.id), w);
                    }
                });

                // Fetch fresh active docs to ensure we don't miss any orphans during wipe
                const activeDocs = await userDocRef.collection("active_phase").get();
                activeDocs.forEach(doc => {
                    batchArchive.delete(doc.ref);
                });
                await batchArchive.commit();

                // 5. Save the new AI-generated workouts
                const activeJourneyId = userProfileData?.currentJourneyId || null;
                const batchWrite = db.batch();
                newWorkouts.forEach((w) => {
                    const stamped = activeJourneyId ? { ...w, journeyId: activeJourneyId } : w;
                    batchWrite.set(userDocRef.collection("active_phase").doc(w.id), stamped);
                });
                await batchWrite.commit();

                // 6. Update root user profile document
                await userDocRef.update({
                    acuteInjuries: newAcute, // Save the appended acute injury
                    journeyComments: `Adapted plan dynamically. Notes: "${notes}".`
                });

                if (notes && typeof showSwapIssueTrackSuggestion === 'function') {
                    const candidateArea = notes.split(/[.,;!]/)[0].trim().slice(0, 45) || 'Recent Tweak';
                    showSwapIssueTrackSuggestion({ area: candidateArea, recoveryRating: 2, notes: notes.slice(0, 140) });
                }

                console.log("Emergency adaptation applied via AI.");
                setTimeout(() => {
                    hideAutopilotLoader();
                }, 3000);

            } catch (err) {
                console.error("Emergency adaptation failure: ", err);
                hideAutopilotLoader();
                alert("Failed to adapt plan using AI. Your current workouts were kept safe. Error: " + err.message);
            } finally {
                window.isGeneratingBlock = false;
            }
        }

function computeNextBlockConfig(profile, explicitDaysUntilRace) {
    const isRace = profile && profile.primaryGoal === 'race';
    const days = typeof explicitDaysUntilRace === 'number'
        ? explicitDaysUntilRace
        : (typeof getDaysUntilRace === 'function' ? getDaysUntilRace(profile) : null);

    if (!isRace || days === null || days < 0) {
        return { blockLengthDays: 7, isRaceWeek: false, isBridgeBlock: false, daysUntilRace: days };
    }

    // 0-9 days out: route straight into exact N-day Race Week Taper block ending on Race Day
    if (days <= 9) {
        return {
            blockLengthDays: Math.max(1, days),
            isRaceWeek: true,
            isBridgeBlock: false,
            daysUntilRace: days
        };
    }

    // 10-13 days out (3-6 days before Race Week): generate exact (days - 7) Bridge Block so user lands cleanly at 7d out
    if (days <= 13) {
        return {
            blockLengthDays: days - 7,
            isRaceWeek: false,
            isBridgeBlock: true,
            daysUntilRace: days
        };
    }

    return { blockLengthDays: 7, isRaceWeek: false, isBridgeBlock: false, daysUntilRace: days };
}
window.computeNextBlockConfig = computeNextBlockConfig;

function hasLoggedRaceForCurrentJourney(profile, activeWorkouts, historyWorkouts) {
    if (!profile) return false;
    const curJourneyId = profile.currentJourneyId || null;
    const journeyStartMs = profile.journeyStartDate && typeof parseLocalDate === 'function'
        ? parseLocalDate(profile.journeyStartDate).getTime() - (24 * 60 * 60 * 1000)
        : 0;

    if (profile.lastLoggedRaceResult) {
        if (curJourneyId && profile.lastLoggedRaceResult.journeyId) {
            if (profile.lastLoggedRaceResult.journeyId === curJourneyId) return true;
        } else if (profile.lastLoggedRaceResult.journeyStartDate === (profile.journeyStartDate || null)) {
            return true;
        }
    }

    const checkList = (arr) => Array.isArray(arr) && arr.some(w => {
        if (!w || !w.completed) return false;
        const isRace = Boolean(w.isRaceDay) || (w.type || '').toLowerCase() === 'race' || (w.actualActivityType || '').toLowerCase() === 'race';
        if (!isRace) return false;
        if (curJourneyId && w.journeyId) {
            return w.journeyId === curJourneyId;
        }
        if (!journeyStartMs || !w.dateExecuted || typeof parseLocalDate !== 'function') return true;
        return parseLocalDate(w.dateExecuted).getTime() >= journeyStartMs;
    });

    if (checkList(activeWorkouts)) return true;
    const hist = Array.isArray(historyWorkouts)
        ? historyWorkouts
        : (typeof cachedHistoryWorkouts !== 'undefined' && Array.isArray(cachedHistoryWorkouts) ? cachedHistoryWorkouts : []);
    return checkList(hist);
}
window.hasLoggedRaceForCurrentJourney = hasLoggedRaceForCurrentJourney;

function isPastRaceDayPendingResult(profile, activeWorkouts, historyWorkouts) {
    if (!profile || profile.primaryGoal !== 'race') return false;
    if (profile.journeyStatus === 'completed' || profile.journeyStatus === 'recovery_lap') return false;
    const days = typeof getDaysUntilRace === 'function' ? getDaysUntilRace(profile) : null;
    if (days === null || days >= 0) return false;
    return !hasLoggedRaceForCurrentJourney(profile, activeWorkouts, historyWorkouts);
}
window.isPastRaceDayPendingResult = isPastRaceDayPendingResult;

function projectAnchorsForBlock(anchors, startDate = null, blockLengthDays = 7, skippedAnchorIds = []) {
    if (!Array.isArray(anchors) || anchors.length === 0) return [];
    const weekdayMap = { sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6 };
    const skipSet = new Set(Array.isArray(skippedAnchorIds) ? skippedAnchorIds : []);
    const baseDate = startDate instanceof Date && !isNaN(startDate.getTime())
        ? startDate
        : (typeof getAppNow === 'function' ? getAppNow() : new Date());
    const startDow = baseDate.getDay();
    const len = Math.max(1, Number(blockLengthDays) || 7);

    const projected = [];
    anchors.forEach(anc => {
        if (!anc || anc.active === false) return;
        if (anc.id && skipSet.has(anc.id)) return;
        const wkKey = String(anc.weekday || '').toLowerCase().slice(0, 3);
        const targetDow = weekdayMap[wkKey];
        if (targetDow === undefined) return;
        const offset = (targetDow - startDow + 7) % 7;
        const seq = offset + 1;
        if (seq > len) return;
        projected.push({
            anchorId: anc.id || null,
            weekday: anc.weekday,
            sequenceOrder: seq,
            title: anc.title || 'Scheduled Activity',
            type: anc.type || 'sport',
            estimatedDurationMins: Number(anc.estimatedDurationMins) || 60,
            expectedEffortZone: Number(anc.expectedEffortZone) || 3,
            defaultDistance: anc.defaultDistance ? parseFloat(anc.defaultDistance) : null,
            impactProfile: anc.impactProfile || 'lower_moderate',
            notes: anc.notes || ''
        });
    });

    projected.sort((a, b) => a.sequenceOrder - b.sequenceOrder);
    return projected;
}
window.projectAnchorsForBlock = projectAnchorsForBlock;

function renderAnchorsPreviewCheckboxes(containerId, wrapId, profile) {
    const container = document.getElementById(containerId);
    const wrap = document.getElementById(wrapId);
    if (!container || !wrap) return;

    const activeAnchors = (Array.isArray(profile?.recurringAnchors) ? profile.recurringAnchors : []).filter(a => a && a.active !== false);
    if (activeAnchors.length === 0) {
        wrap.classList.add('hidden');
        container.innerHTML = '';
        return;
    }

    wrap.classList.remove('hidden');
    container.innerHTML = activeAnchors.map(anc => {
        const safeTitle = (anc.title || 'Scheduled Activity').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        return `
            <label class="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-950 border border-slate-800 hover:border-teal-500/40 cursor-pointer transition-colors">
                <div class="flex items-center gap-2 min-w-0">
                    <input type="checkbox" data-anchor-id="${anc.id}" checked class="anchor-include-checkbox rounded bg-slate-900 border-teal-500 text-teal-500 focus:ring-teal-500 cursor-pointer">
                    <span class="text-[10px] font-black uppercase text-teal-300 bg-teal-500/15 px-1.5 py-0.5 rounded">${anc.weekday || 'Wed'}</span>
                    <span class="text-xs font-bold text-white truncate">${safeTitle}</span>
                </div>
                <span class="text-[10px] font-mono text-slate-400 shrink-0">${anc.estimatedDurationMins || 60}m • Z-${anc.expectedEffortZone || 3}</span>
            </label>
        `;
    }).join('');
}
window.renderAnchorsPreviewCheckboxes = renderAnchorsPreviewCheckboxes;

function getSkippedAnchorIdsFromContainer(containerId) {
    const container = document.getElementById(containerId);
    if (!container) return [];
    const skipped = [];
    container.querySelectorAll('.anchor-include-checkbox').forEach(cb => {
        if (!cb.checked) {
            const id = cb.getAttribute('data-anchor-id');
            if (id) skipped.push(id);
        }
    });
    return skipped;
}
window.getSkippedAnchorIdsFromContainer = getSkippedAnchorIdsFromContainer;

function selectOpenFlowFocus(focusKey) {
    const val = focusKey || 'balanced';
    const hidden = document.getElementById('gateway-open-flow-focus');
    if (hidden) hidden.value = val;
    document.querySelectorAll('.of-focus-chip').forEach(btn => {
        const isSel = btn.getAttribute('data-focus') === val;
        btn.className = isSel
            ? 'of-focus-chip p-2.5 rounded-xl border border-teal-500/60 bg-teal-500/15 text-teal-200 font-bold text-left cursor-pointer transition-all'
            : 'of-focus-chip p-2.5 rounded-xl border border-slate-800 bg-slate-950 text-slate-300 font-bold text-left cursor-pointer transition-all';
    });
}
window.selectOpenFlowFocus = selectOpenFlowFocus;

function openCheckoutGatewayModal() {
    const modal = document.getElementById('checkout-gateway-modal');
    if (!modal) return;
    const isOpenFlow = Boolean(userProfileData && (userProfileData.journeyStatus === 'open_flow' || userProfileData.primaryGoal === 'open_flow'));

    const weightEl = document.getElementById('gateway-weight');
    if (weightEl && userProfileData?.weight) weightEl.value = userProfileData.weight;

    const acuteSection = document.getElementById('gateway-acute-injury-section');
    const acuteInput = document.getElementById('gateway-acute-injury-notes');
    if (acuteSection && acuteInput) {
        if (userProfileData?.acuteInjuries) {
            acuteSection.classList.remove('hidden');
            acuteInput.value = userProfileData.acuteInjuries;
        } else {
            acuteSection.classList.add('hidden');
            acuteInput.value = '';
        }
    }

    const focusWrap = document.getElementById('gateway-open-flow-focus-wrap');
    if (focusWrap) {
        focusWrap.classList.toggle('hidden', !isOpenFlow);
        if (isOpenFlow) selectOpenFlowFocus('balanced');
    }

    const titleEl = document.getElementById('gateway-modal-title');
    const subEl = document.getElementById('gateway-modal-subtitle');
    if (titleEl) titleEl.innerText = isOpenFlow ? 'Ready for Your Next Open Flow?' : 'Flow Complete!';
    if (subEl) {
        subEl.innerText = isOpenFlow
            ? 'Your rolling Flow adapts to your Why, ability, schedule, and weekly rhythm — no deadline required.'
            : "You've completed every activity in this Flow. Let's set up your next Flow.";
    }

    renderAnchorsPreviewCheckboxes('gateway-anchors-preview', 'gateway-anchors-preview-wrap', userProfileData);
    modal.classList.remove('hidden');
}
window.openCheckoutGatewayModal = openCheckoutGatewayModal;

function closeRegenerateConfirmModal() {
    const modal = document.getElementById('regenerate-confirm-modal');
    if (modal) modal.classList.add('hidden');
}
window.closeRegenerateConfirmModal = closeRegenerateConfirmModal;

function isFinalJourneyBlockComplete(profile, activeWorkouts) {
    if (!profile) return false;
    if (profile.journeyStatus === 'open_flow' || profile.primaryGoal === 'open_flow') {
        return false;
    }
    if (profile.journeyStatus === 'recovery_lap') {
        const curWk = Number(profile.victoryLapCurrentWeek) || 1;
        const totalWks = Number(profile.victoryLapTotalWeeks) || 1;
        return curWk >= totalWks;
    }
    const plan = Array.isArray(profile.macrocyclePlan) && profile.macrocyclePlan.length > 0 ? profile.macrocyclePlan : null;
    const currentPhase = profile.currentPhaseIndex || 1;

    // Race plan: graduate only once an official Race Day activity has actually been logged for this journey
    if (profile.primaryGoal === 'race') {
        return hasLoggedRaceForCurrentJourney(profile, activeWorkouts);
    }

    // Date-based Non-Race / Health Milestone Goal: graduate once targetDate has arrived (days <= 0)
    const targetDateStr = typeof getProfileTargetDate === 'function' ? getProfileTargetDate(profile) : (profile.targetDate || profile.dynamicGoalData?.targetDate || null);
    if (targetDateStr && typeof getDaysUntilRace === 'function') {
        const daysLeft = getDaysUntilRace(profile);
        if (daysLeft !== null && daysLeft <= 0) return true;
    }

    // Non-race / Health plan: graduating after finishing expected weeks of the final macrocycle phase
    if (plan && currentPhase >= plan.length) {
        const finalPhaseObj = plan[plan.length - 1] || {};
        const expectedBlocks = finalPhaseObj.expectedDurationWeeks || 4;
        const blocksDone = (profile.blocksCompletedInPhase || 0) + 1;
        return blocksDone >= expectedBlocks;
    }
    return false;
}
window.isFinalJourneyBlockComplete = isFinalJourneyBlockComplete;

async function proceedToNextPhase() {
            if (window.isGeneratingBlock) {
                console.warn("Block generation already in progress.");
                return;
            }
            window.isGeneratingBlock = true;

            if (!userProfileData || !userProfileData.primaryGoal || !userProfileData.fitnessLevel || !userProfileData.daysAvailable) {
                alert("Your profile is missing essential details! Please go to the Profile tab and fill out all categories before generating a new Flow.");
                document.getElementById('checkout-gateway-modal').classList.add('hidden');
                switchTab('profile');
                window.isGeneratingBlock = false;
                return;
            }

            const homeGenBtn = document.getElementById('gen-next-phase-btn-home');
            const checklistGenBtn = document.getElementById('gen-next-phase-btn-checklist');
            const gatewayBtn = document.getElementById('gateway-submit-btn');
            const regenBtn = document.getElementById('regenerate-block-btn');

            if (homeGenBtn) {
                homeGenBtn.disabled = true;
                homeGenBtn.className = "shrink-0 bg-slate-800 text-slate-500 border border-slate-700 px-6 py-3 rounded-xl text-xs font-bold transition-all cursor-not-allowed opacity-60 flex items-center gap-2 whitespace-nowrap";
                homeGenBtn.innerHTML = `<i class="fa-solid fa-circle-notch animate-spin text-indigo-400"></i> Generating Next Flow...`;
            }
            if (checklistGenBtn) {
                checklistGenBtn.disabled = true;
                checklistGenBtn.className = "shrink-0 bg-slate-800 text-slate-500 border border-slate-700 px-6 py-3 rounded-xl text-xs font-bold transition-all cursor-not-allowed opacity-60 flex items-center gap-2 whitespace-nowrap";
                checklistGenBtn.innerHTML = `<i class="fa-solid fa-circle-notch animate-spin text-indigo-400"></i> Generating Next Flow...`;
            }
            if (gatewayBtn) {
                gatewayBtn.disabled = true;
                gatewayBtn.innerHTML = `<i class="fa-solid fa-circle-notch animate-spin"></i> Generating...`;
                gatewayBtn.classList.add('opacity-60', 'cursor-not-allowed');
            }
            if (regenBtn) {
                regenBtn.disabled = true;
                regenBtn.innerHTML = `<i class="fa-solid fa-circle-notch animate-spin"></i> Regenerating...`;
                regenBtn.classList.add('opacity-60', 'cursor-not-allowed');
            }

            try {
                if (firebase.auth().currentUser) {
                    await firebase.auth().currentUser.getIdToken(true); // Force token refresh if backgrounded overnight
                }
            } catch (e) {
                console.warn("Token refresh failed:", e);
            }

            const notesEl = document.getElementById('gateway-override-notes');
            const notes = notesEl ? notesEl.value.trim() : "";
            const acuteEl = document.getElementById('gateway-acute-injury-notes');
            const acuteNotes = acuteEl ? acuteEl.value.trim() : "";
            const weightEl = document.getElementById('gateway-weight');
            const newWeightStr = weightEl ? weightEl.value : "";
            let newWeight = parseFloat(newWeightStr);
            let bmiHistoryUpdate = null;
            if (newWeight && !isNaN(newWeight) && userProfileData && userProfileData.heightInches) {
                const bmi = (newWeight / (userProfileData.heightInches * userProfileData.heightInches)) * 703;
                userProfileData.weight = newWeight;
                bmiHistoryUpdate = firebase.firestore.FieldValue.arrayUnion({
                    date: new Date().toISOString(),
                    weight: newWeight,
                    bmi: parseFloat(bmi.toFixed(1))
                });
            } else if (newWeight && !isNaN(newWeight)) {
                userProfileData.weight = newWeight;
            }

            userProfileData.acuteInjuries = acuteNotes;

            const gatewayModal = document.getElementById('checkout-gateway-modal');
            if (gatewayModal) gatewayModal.classList.add('hidden');
            showAutopilotLoader();

            const userDocRef = db.collection("users").doc(userId);
            const previousPhaseIndex = userProfileData.currentPhaseIndex || 1;

            // Fetch completed history count to evaluate block progression
            let historyCount = 0;
            try {
                const historySnap = await userDocRef.collection("history").get();
                historyCount = historySnap.size;
            } catch (e) {
                console.warn("Could not fetch history count for phase calculation", e);
            }

            const nextPhaseIndex = calculateTargetPhase(userProfileData, historyCount);

            document.getElementById('jit-checklist-container').innerHTML = `
                <div class="text-center py-8 text-slate-500 text-xs">
                    <i class="fa-solid fa-circle-notch animate-spin text-lg mb-2 block text-indigo-500"></i>
                    Generating your next Flow...
                </div>`;

            try {
                // Compute average RPE score of this phase block to show token optimization
                const completedWithRPE = activePhaseWorkouts.filter(w => w.completed && w.rpeScore);
                const avgRpe = completedWithRPE.length ? (completedWithRPE.reduce((sum, w) => sum + w.rpeScore, 0) / completedWithRPE.length).toFixed(1) : null;

                // Prioritize the most recent GPX file from the latest completed speed workout in the active phase
                const workoutsWithFiles = activePhaseWorkouts
                    .filter(w => w.completed && w.uploadedWorkoutFile && w.uploadedWorkoutFile.avgCadence)
                    .sort((a, b) => {
                        if (a.dateExecuted && b.dateExecuted) {
                            return parseLocalDate(b.dateExecuted) - parseLocalDate(a.dateExecuted);
                        }
                        return b.sequenceOrder - a.sequenceOrder;
                    });

                let sourceLabel = "";
                let targetCadence = null;

                if (workoutsWithFiles.length > 0) {
                    const latestWorkout = workoutsWithFiles[0];
                    targetCadence = latestWorkout.uploadedWorkoutFile.avgCadence;
                    sourceLabel = `your latest speed workout (${latestWorkout.uploadedWorkoutFile.fileName})`;
                } else if (userProfileData && userProfileData.parsedBaselineWorkout && userProfileData.parsedBaselineWorkout.avgCadence) {
                    targetCadence = userProfileData.parsedBaselineWorkout.avgCadence;
                    sourceLabel = `your baseline workout file (${userProfileData.parsedBaselineWorkout.fileName})`;
                }

                // Personalize journey comments based on cadence analysis
                let coachComments = notes ? `Next Flow overrides: "${notes}". ` : "";
                if (targetCadence) {
                    coachComments += `Your Flow AICoach analyzed ${sourceLabel}. Your cadence was ${targetCadence} spm. We've customized your Phase ${nextPhaseIndex} activities to build on this, helping you scale up cadence toward 170-180 spm for your sub-20 minute run.`;
                } else {
                    coachComments += `Generating a new Flow for Phase ${nextPhaseIndex}. Keep moving through your activities with steady pacing.`;
                }

                // Fetch streamlined 2-week history, training metrics, and slim profile
                const isOpenFlowMode = Boolean(userProfileData && (userProfileData.journeyStatus === 'open_flow' || userProfileData.primaryGoal === 'open_flow'));
                const openFlowFocus = isOpenFlowMode ? (document.getElementById('gateway-open-flow-focus')?.value || 'balanced') : null;
                const skippedGatewayAnchors = getSkippedAnchorIdsFromContainer('gateway-anchors-preview');

                const { cleanProfile, cleanHistory, trainingMetrics } = await buildEliteCoachPayload(userDocRef, activePhaseWorkouts, userProfileData, notes);
                const blockConfig = isOpenFlowMode
                    ? { blockLengthDays: 7, isRaceWeek: false, isBridgeBlock: false, daysUntilRace: null }
                    : computeNextBlockConfig(userProfileData);
                const weatherSummary = userProfileData?.raceWeekPlaybook?.weatherSnapshot?.summaryText || null;

                // Project active recurring anchors relative to next block start date (tomorrow if user completed a workout today, else today)
                const nowApp = typeof getAppNow === 'function' ? getAppNow() : new Date();
                const todayYMD = typeof formatLocalDateYYYYMMDD === 'function'
                    ? formatLocalDateYYYYMMDD(nowApp)
                    : `${nowApp.getFullYear()}-${String(nowApp.getMonth() + 1).padStart(2, '0')}-${String(nowApp.getDate()).padStart(2, '0')}`;
                const completedSomethingToday = Array.isArray(activePhaseWorkouts) && activePhaseWorkouts.some(w => w.completed && w.dateExecuted === todayYMD);
                const blockStartDate = new Date(nowApp.getFullYear(), nowApp.getMonth(), nowApp.getDate() + (completedSomethingToday ? 1 : 0));
                const scheduledAnchors = blockConfig.isRaceWeek
                    ? []
                    : projectAnchorsForBlock(userProfileData?.recurringAnchors || [], blockStartDate, blockConfig.blockLengthDays, skippedGatewayAnchors);

                // Call Firebase Cloud Function to generate AI workouts BEFORE wiping
                let nextWorkouts = [];
                try {
                    const pendingMonthlyRollup = typeof computePendingMonthlyRollup === 'function'
                        ? computePendingMonthlyRollup(userProfileData, typeof cachedHistoryWorkouts !== 'undefined' ? cachedHistoryWorkouts : cleanHistory)
                        : null;
                    const generateWorkoutBlock = firebase.functions().httpsCallable('generateWorkoutBlock', { timeout: 120000 });
                    const aiResult = await generateWorkoutBlock({
                        phaseIndex: isOpenFlowMode ? 1 : nextPhaseIndex,
                        profile: cleanProfile,
                        history: cleanHistory,
                        trainingMetrics: trainingMetrics,
                        blockLengthDays: blockConfig.blockLengthDays,
                        isRaceWeek: blockConfig.isRaceWeek,
                        isBridgeBlock: blockConfig.isBridgeBlock,
                        isOpenFlow: isOpenFlowMode,
                        openFlowFocus: openFlowFocus,
                        scheduledAnchors: scheduledAnchors,
                        daysUntilRace: blockConfig.daysUntilRace,
                        targetDistance: cleanProfile.targetDistance,
                        raceWeatherContext: weatherSummary,
                        pendingMonthlyRollup: pendingMonthlyRollup
                    });
                    if (aiResult?.data?.newMonthlySummary && typeof persistMonthlySummaryIfReturned === 'function') {
                        await persistMonthlySummaryIfReturned(aiResult.data.newMonthlySummary);
                    }
                    nextWorkouts = aiResult.data.workouts || [];
                    const strengthGuides = aiResult.data.strengthGuides || [];
                    const healthInsights = aiResult.data.healthInsights || null;
                    let profileUpdates = {};

                    if (isOpenFlowMode) {
                        profileUpdates.currentPhaseIndex = 1;
                        profileUpdates.journeyStatus = "open_flow";
                        profileUpdates.openFlowBlocksCompleted = (userProfileData.openFlowBlocksCompleted || 0) + 1;
                    } else {
                        profileUpdates.currentPhaseIndex = nextPhaseIndex;
                        profileUpdates.blocksCompletedInPhase = nextPhaseIndex > previousPhaseIndex
                            ? 0
                            : ((userProfileData.blocksCompletedInPhase || 0) + 1);
                        if (blockConfig.isRaceWeek) {
                            profileUpdates.journeyStatus = "race_week";
                        } else if (userProfileData.journeyStatus === "recovery_lap") {
                            profileUpdates.journeyStatus = "active";
                        }
                    }
                    profileUpdates.lastPhaseComments = notes;
                    profileUpdates.lastPhaseAverageRPE = avgRpe ? parseFloat(avgRpe) : null;
                    profileUpdates.journeyComments = blockConfig.isRaceWeek
                        ? `Race Week Taper unlocked (${blockConfig.blockLengthDays} days to Race Day)! Trust the taper and keep legs snappy.`
                        : (blockConfig.isBridgeBlock
                            ? `Pre-Race Bridge Flow (${blockConfig.blockLengthDays} activities) tailored to land you right at the start of Race Week.`
                            : coachComments);
                    profileUpdates.acuteInjuries = acuteNotes;

                    if (newWeight && !isNaN(newWeight)) {
                        profileUpdates.weight = newWeight;
                    }
                    if (bmiHistoryUpdate) {
                        profileUpdates.bmiHistory = bmiHistoryUpdate;
                    }

                    if (strengthGuides.length > 0) {
                        profileUpdates.currentStrengthGuides = strengthGuides;
                        profileUpdates.simpleStrengthGuides = firebase.firestore.FieldValue.delete();
                        const simpleToggle = document.getElementById('simple-mode-toggle');
                        if (simpleToggle) simpleToggle.checked = false;
                    }
                    if (healthInsights) {
                        profileUpdates.healthInsights = healthInsights;
                    }

                    await userDocRef.update(profileUpdates);

                } catch (error) {
                    console.error("Failed to generate AI workouts.", error);
                    const useFallback = confirm("AI Generation Error: " + error.message + "\n\nWould you like to fall back to a default offline template based on your fitness level? (Click Cancel to try AI regeneration again)");
                    if (useFallback) {
                        nextWorkouts = getDefaultWorkouts(userProfileData.fitnessLevel);
                        nextWorkouts = nextWorkouts.map(w => ({
                            ...w,
                            id: userDocRef.collection("active_phase").doc().id,
                            phaseNumber: nextPhaseIndex
                        }));
                    } else {
                        throw new Error("AI Generation Error: " + error.message);
                    }
                }

                // Only if AI succeeds do we wipe active_phase
                const batchArchive = db.batch();
                activePhaseWorkouts.forEach((w) => {
                    if (w.completed) {
                        batchArchive.set(userDocRef.collection("history").doc(w.id), w);
                    }
                });

                const activeDocs = await userDocRef.collection("active_phase").get();
                activeDocs.forEach(doc => {
                    batchArchive.delete(doc.ref);
                });
                await batchArchive.commit();

                const activeJourneyId = userProfileData?.currentJourneyId || null;
                const batchWrite = db.batch();
                nextWorkouts.forEach((w) => {
                    const stamped = {
                        ...w,
                        isOpenFlow: isOpenFlowMode,
                        ...(activeJourneyId ? { journeyId: activeJourneyId } : {})
                    };
                    batchWrite.set(userDocRef.collection("active_phase").doc(w.id), stamped);
                });

                try {
                    await batchWrite.commit();
                } catch (e) {
                    throw new Error("Batch Write Next Workouts Error: " + e.message);
                }

                console.log(`Successfully advanced to ${isOpenFlowMode ? 'next Open Flow' : 'Phase ' + nextPhaseIndex}`);
                setTimeout(() => {
                    hideAutopilotLoader();
                    window.isGeneratingBlock = false;

                    if (!isOpenFlowMode && nextPhaseIndex > previousPhaseIndex) {
                        showPhaseTransitionModal(previousPhaseIndex, nextPhaseIndex);
                    }
                }, 3000);

            } catch (err) {
                console.error("Gateway transition failure: ", err);
                hideAutopilotLoader();
                alert("Checkout Failed: " + err.message + "\n\nPlease try to generate your next phase again.");
                window.isGeneratingBlock = false;

                const homeGenBtn = document.getElementById('gen-next-phase-btn-home');
                const checklistGenBtn = document.getElementById('gen-next-phase-btn-checklist');
                const gatewayBtn = document.getElementById('gateway-submit-btn');
                const regenBtn = document.getElementById('regenerate-block-btn');

                if (homeGenBtn) {
                    homeGenBtn.disabled = false;
                    homeGenBtn.className = "shrink-0 bg-emerald-600 hover:bg-emerald-500 text-white font-bold py-3 px-6 rounded-xl transition-all shadow-md flex items-center gap-2 cursor-pointer whitespace-nowrap";
                    homeGenBtn.innerHTML = `<i class="fa-solid fa-wand-magic-sparkles"></i> Generate Next Flow`;
                }
                if (checklistGenBtn) {
                    checklistGenBtn.disabled = false;
                    checklistGenBtn.className = "shrink-0 bg-emerald-600 hover:bg-emerald-500 text-white font-bold py-3 px-6 rounded-xl transition-all shadow-md flex items-center gap-2 cursor-pointer whitespace-nowrap";
                    checklistGenBtn.innerHTML = `<i class="fa-solid fa-wand-magic-sparkles"></i> Generate Next Flow`;
                }
                if (gatewayBtn) {
                    gatewayBtn.disabled = false;
                    gatewayBtn.innerHTML = `Generate Next Flow`;
                    gatewayBtn.classList.remove('opacity-60', 'cursor-not-allowed');
                }
                if (regenBtn) {
                    regenBtn.disabled = false;
                    regenBtn.innerHTML = `<i class="fa-solid fa-rotate-right mr-1"></i> Regenerate Flow`;
                }
            }
        }

async function retryAIBlockGeneration() {
            if (window.isGeneratingBlock) {
                console.warn("Block generation already in progress.");
                return;
            }

            if (!userProfileData || !userId) {
                console.warn("User profile or ID not loaded.");
                return;
            }

            const currentWeek = getISOWeekString();
            let regenCount = userProfileData.regenerationCount || 0;
            const lastRegenWeek = userProfileData.lastRegenerationWeek;

            if (lastRegenWeek !== currentWeek) {
                regenCount = 0;
            }

            if (regenCount >= 3) {
                alert("You've hit your limit of 3 AI regenerations this week. Try to stick to the plan or use the Adapt Plan feature if needed!");
                return;
            }

            // Open Regenerate Confirm Modal so user can uncheck any Scheduled Activities for just this Flow
            const modal = document.getElementById('regenerate-confirm-modal');
            if (modal) {
                const remEl = document.getElementById('regen-modal-remaining');
                if (remEl) remEl.innerText = String(Math.max(0, 3 - regenCount));
                renderAnchorsPreviewCheckboxes('regen-anchors-preview', 'regen-anchors-preview-wrap', userProfileData);
                modal.classList.remove('hidden');
                return;
            }

            const confirmed = window.confirm("Are you sure you want to regenerate this Flow? This will replace your current uncompleted activities with a new AI-generated Flow.");
            if (!confirmed) return;
            return executeAIBlockRegeneration();
        }

async function executeAIBlockRegeneration() {
            closeRegenerateConfirmModal();
            if (window.isGeneratingBlock || !userProfileData || !userId) return;

            const currentWeek = getISOWeekString();
            let regenCount = userProfileData.regenerationCount || 0;
            if (userProfileData.lastRegenerationWeek !== currentWeek) {
                regenCount = 0;
            }
            if (regenCount >= 3) {
                alert("You've hit your limit of 3 AI regenerations this week.");
                return;
            }

            const skippedRegenAnchors = getSkippedAnchorIdsFromContainer('regen-anchors-preview');

            window.isGeneratingBlock = true;

            // Increment and save regeneration count
            regenCount++;
            userProfileData.regenerationCount = regenCount;
            userProfileData.lastRegenerationWeek = currentWeek;

            const regenBtn = document.getElementById('regenerate-block-btn');
            if (regenBtn) {
                regenBtn.disabled = true;
                regenBtn.innerHTML = `<i class="fa-solid fa-circle-notch animate-spin"></i> Regenerating...`;
                regenBtn.classList.add('opacity-60', 'cursor-not-allowed');
            }

            showAutopilotLoader();

            try {
                await db.collection("users").doc(userId).update({
                    regenerationCount: regenCount,
                    lastRegenerationWeek: currentWeek
                });
            } catch (err) {
                console.error("Failed to update regeneration count", err);
            }

            const userDocRef = db.collection("users").doc(userId);
            const currentPhaseIndex = userProfileData.currentPhaseIndex || 1;
            const isOpenFlowMode = Boolean(userProfileData.journeyStatus === 'open_flow' || userProfileData.primaryGoal === 'open_flow');

            try {
                if (firebase.auth().currentUser) {
                    await firebase.auth().currentUser.getIdToken(true);
                }
            } catch (e) {
                console.warn("Token refresh failed:", e);
            }

            try {
                // Build streamlined history, training metrics, and slim profile
                const { cleanProfile, cleanHistory, trainingMetrics } = await buildEliteCoachPayload(userDocRef, activePhaseWorkouts, userProfileData);
                const nowApp = typeof getAppNow === 'function' ? getAppNow() : new Date();
                const scheduledAnchors = projectAnchorsForBlock(userProfileData?.recurringAnchors || [], nowApp, 7, skippedRegenAnchors);

                const pendingMonthlyRollup = typeof computePendingMonthlyRollup === 'function'
                    ? computePendingMonthlyRollup(userProfileData, typeof cachedHistoryWorkouts !== 'undefined' ? cachedHistoryWorkouts : cleanHistory)
                    : null;
                const generateWorkoutBlock = firebase.functions().httpsCallable('generateWorkoutBlock', { timeout: 120000 });
                const aiResult = await generateWorkoutBlock({
                    phaseIndex: isOpenFlowMode ? 1 : currentPhaseIndex,
                    profile: cleanProfile,
                    history: cleanHistory,
                    trainingMetrics: trainingMetrics,
                    isOpenFlow: isOpenFlowMode,
                    scheduledAnchors: scheduledAnchors,
                    pendingMonthlyRollup: pendingMonthlyRollup
                });
                if (aiResult?.data?.newMonthlySummary && typeof persistMonthlySummaryIfReturned === 'function') {
                    await persistMonthlySummaryIfReturned(aiResult.data.newMonthlySummary);
                }

                const newWorkouts = aiResult.data.workouts || [];
                const strengthGuides = aiResult.data.strengthGuides || [];
                const healthInsights = aiResult.data.healthInsights || null;

                let profileUpdates = {};
                if (strengthGuides.length > 0) {
                    profileUpdates.currentStrengthGuides = strengthGuides;
                    profileUpdates.simpleStrengthGuides = firebase.firestore.FieldValue.delete();
                }
                if (healthInsights) {
                    profileUpdates.healthInsights = healthInsights;
                }
                if (Object.keys(profileUpdates).length > 0) {
                    await userDocRef.update(profileUpdates);
                }

                // Archive completed workouts and remove uncompleted from active_phase
                const batchArchive = db.batch();
                if (Array.isArray(activePhaseWorkouts)) {
                    activePhaseWorkouts.forEach(w => {
                        if (w && w.completed) {
                            batchArchive.set(userDocRef.collection("history").doc(w.id), w);
                        }
                    });
                }

                const activeDocs = await userDocRef.collection("active_phase").get();
                activeDocs.forEach(doc => {
                    batchArchive.delete(doc.ref);
                });
                await batchArchive.commit();

                // Save new workouts to active_phase
                const activeJourneyId = userProfileData?.currentJourneyId || null;
                const batchWrite = db.batch();
                newWorkouts.forEach(w => {
                    const stamped = {
                        ...w,
                        isOpenFlow: isOpenFlowMode,
                        ...(activeJourneyId ? { journeyId: activeJourneyId } : {})
                    };
                    batchWrite.set(userDocRef.collection("active_phase").doc(w.id), stamped);
                });
                await batchWrite.commit();

                console.log(`Successfully regenerated block for Phase ${currentPhaseIndex}`);
                setTimeout(() => {
                    hideAutopilotLoader();
                    window.isGeneratingBlock = false;
                }, 2000);

            } catch (err) {
                console.error("Block regeneration failure:", err);
                hideAutopilotLoader();
                alert("Failed to regenerate Flow: " + err.message);
                window.isGeneratingBlock = false;
                if (regenBtn) {
                    regenBtn.disabled = false;
                    const left = Math.max(0, 3 - regenCount);
                    regenBtn.innerHTML = `<i class="fa-solid fa-rotate-right"></i> Regenerate\n(${left} Left)`;
                    regenBtn.classList.remove('opacity-60', 'cursor-not-allowed');
                }
            }
        }
window.executeAIBlockRegeneration = executeAIBlockRegeneration;

async function generateOpenFlowBlock(steeringFocus = 'balanced', skippedAnchorIds = []) {
    if (window.isGeneratingBlock) return;
    if (!db || !userId || !userProfileData) return;

    window.isGeneratingBlock = true;
    showAutopilotLoader('Building your tailored Open Flow...');

    const userDocRef = db.collection("users").doc(userId);
    try {
        const { cleanProfile, cleanHistory, trainingMetrics } = await buildEliteCoachPayload(userDocRef, activePhaseWorkouts || [], userProfileData);
        const nowApp = typeof getAppNow === 'function' ? getAppNow() : new Date();
        const scheduledAnchors = projectAnchorsForBlock(userProfileData?.recurringAnchors || [], nowApp, 7, skippedAnchorIds);

        const pendingMonthlyRollup = typeof computePendingMonthlyRollup === 'function'
            ? computePendingMonthlyRollup(userProfileData, typeof cachedHistoryWorkouts !== 'undefined' ? cachedHistoryWorkouts : cleanHistory)
            : null;
        const generateWorkoutBlock = firebase.functions().httpsCallable('generateWorkoutBlock', { timeout: 120000 });
        const aiResult = await generateWorkoutBlock({
            phaseIndex: 1,
            profile: cleanProfile,
            history: cleanHistory,
            trainingMetrics: trainingMetrics,
            blockLengthDays: 7,
            isRaceWeek: false,
            isBridgeBlock: false,
            isOpenFlow: true,
            openFlowFocus: steeringFocus || 'balanced',
            scheduledAnchors: scheduledAnchors,
            pendingMonthlyRollup: pendingMonthlyRollup
        });
        if (aiResult?.data?.newMonthlySummary && typeof persistMonthlySummaryIfReturned === 'function') {
            await persistMonthlySummaryIfReturned(aiResult.data.newMonthlySummary);
        }

        const nextWorkouts = aiResult?.data?.workouts || [];
        const strengthGuides = aiResult?.data?.strengthGuides || [];
        const healthInsights = aiResult?.data?.healthInsights || null;

        const batchArchive = db.batch();
        if (Array.isArray(activePhaseWorkouts)) {
            activePhaseWorkouts.forEach(w => {
                if (w && w.completed) batchArchive.set(userDocRef.collection("history").doc(w.id), w);
            });
        }
        const activeDocs = await userDocRef.collection("active_phase").get();
        activeDocs.forEach(doc => batchArchive.delete(doc.ref));
        await batchArchive.commit();

        const activeJourneyId = userProfileData.currentJourneyId || null;
        const batchWrite = db.batch();
        nextWorkouts.forEach(w => {
            const stamped = {
                ...w,
                isOpenFlow: true,
                ...(activeJourneyId ? { journeyId: activeJourneyId } : {})
            };
            batchWrite.set(userDocRef.collection("active_phase").doc(w.id), stamped);
        });
        await batchWrite.commit();

        const updates = {
            journeyStatus: 'open_flow',
            primaryGoal: 'open_flow',
            currentPhaseIndex: 1,
            openFlowBlocksCompleted: (userProfileData.openFlowBlocksCompleted || 0) + 1,
            journeyComments: 'Open Flow active — rolling weekly sessions adapted to your Why, ability, schedule, and weekly rhythm.'
        };
        if (strengthGuides.length > 0) updates.currentStrengthGuides = strengthGuides;
        if (healthInsights) updates.healthInsights = healthInsights;
        await userDocRef.update(updates);

        setTimeout(() => {
            hideAutopilotLoader();
            window.isGeneratingBlock = false;
            if (typeof switchTab === 'function') switchTab('home');
        }, 1200);
    } catch (err) {
        console.error("Failed to generate Open Flow block:", err);
        hideAutopilotLoader();
        window.isGeneratingBlock = false;
        alert("Could not generate Open Flow right now: " + (err.message || 'Unknown error'));
    }
}
window.generateOpenFlowBlock = generateOpenFlowBlock;

function getDefaultWorkouts(fitnessLevel) {
    let level = (fitnessLevel || "").toLowerCase();
    
    // Higher end athlete in a training cycle
    if (level.includes("advanced") || level.includes("elite") || level.includes("competitive") || level.includes("pro") || level.includes("ambitious")) {
        return [
            { id: "act-1", phaseNumber: 1, sequenceOrder: 1, workoutTitle: "Aerobic Base Run", type: "easy", distanceDuration: "6 Miles", isSpeedWorkout: false, isBenchmark: false, completed: false, dateExecuted: null, targetInstructions: "Steady aerobic state. Focus on maintaining a quick turnover.", targetPaceZone: "easy", actualLoggedPace: null, rpeScore: null },
            { id: "act-2", phaseNumber: 1, sequenceOrder: 2, workoutTitle: "Strength: Power Output", type: "strength", distanceDuration: "45 mins", isSpeedWorkout: false, isBenchmark: false, completed: false, dateExecuted: null, targetInstructions: "Heavy posterior chain loading and plyometric elasticity.", targetPaceZone: null, actualLoggedPace: null, rpeScore: null, strengthGuideReference: "A" },
            { id: "act-3", phaseNumber: 1, sequenceOrder: 3, workoutTitle: "Speed: Threshold Intervals", type: "fast", distanceDuration: "50 mins", isSpeedWorkout: true, isBenchmark: true, completed: false, dateExecuted: null, targetInstructions: "6 x 1000m at Threshold Pace with 90s jog recovery.", targetPaceZone: "tempo", actualLoggedPace: null, rpeScore: null },
            { id: "act-4", phaseNumber: 1, sequenceOrder: 4, workoutTitle: "Active Recovery", type: "rest", distanceDuration: "As Needed", isSpeedWorkout: false, isBenchmark: false, completed: false, dateExecuted: null, targetInstructions: "Light mobility and dynamic stretching to aid fiber repair.", targetPaceZone: null, actualLoggedPace: null, rpeScore: null },
            { id: "act-5", phaseNumber: 1, sequenceOrder: 5, workoutTitle: "Easy Base + Strides", type: "easy", distanceDuration: "5 Miles", isSpeedWorkout: false, isBenchmark: false, completed: false, dateExecuted: null, targetInstructions: "Easy miles followed by 6x100m strides to flush legs.", targetPaceZone: "easy", actualLoggedPace: null, rpeScore: null },
            { id: "act-6", phaseNumber: 1, sequenceOrder: 6, workoutTitle: "Strength: Core & Stability", type: "strength", distanceDuration: "30 mins", isSpeedWorkout: false, isBenchmark: false, completed: false, dateExecuted: null, targetInstructions: "Anti-rotational core stability and hip mechanics.", targetPaceZone: null, actualLoggedPace: null, rpeScore: null, strengthGuideReference: "C" },
            { id: "act-7", phaseNumber: 1, sequenceOrder: 7, workoutTitle: "Long Run Simulation", type: "easy", distanceDuration: "12 Miles", isSpeedWorkout: false, isBenchmark: true, completed: false, dateExecuted: null, targetInstructions: "Sustained long run. Practice race-day nutrition.", targetPaceZone: "long", actualLoggedPace: null, rpeScore: null }
        ];
    }
    // Average athlete
    else if (level.includes("intermediate") || level.includes("average") || level.includes("progressive")) {
        return [
            { id: "act-1", phaseNumber: 1, sequenceOrder: 1, workoutTitle: "Easy Recovery Run", type: "easy", distanceDuration: "3 Miles", isSpeedWorkout: false, isBenchmark: false, completed: false, dateExecuted: null, targetInstructions: "Highly relaxed base building. Keep your breathing perfectly controlled.", targetPaceZone: "easy", actualLoggedPace: null, rpeScore: null },
            { id: "act-2", phaseNumber: 1, sequenceOrder: 2, workoutTitle: "Strength Workout A", type: "strength", distanceDuration: "30 mins", isSpeedWorkout: false, isBenchmark: false, completed: false, dateExecuted: null, targetInstructions: "Hip stability and front heel lunge force from your strength library.", targetPaceZone: null, actualLoggedPace: null, rpeScore: null, strengthGuideReference: "A" },
            { id: "act-3", phaseNumber: 1, sequenceOrder: 3, workoutTitle: "Easy Base Run", type: "easy", distanceDuration: "4 Miles", isSpeedWorkout: false, isBenchmark: false, completed: false, dateExecuted: null, targetInstructions: "Smooth and steady. Focus on keeping contact time on ground minimal.", targetPaceZone: "easy", actualLoggedPace: null, rpeScore: null },
            { id: "act-4", phaseNumber: 1, sequenceOrder: 4, workoutTitle: "Speed Session: 8 x 400m", type: "fast", distanceDuration: "35 mins", isSpeedWorkout: true, isBenchmark: true, completed: false, dateExecuted: null, targetInstructions: "8x400m intervals on Track (90s rest). Strive for a steady cadence.", targetPaceZone: "goal", actualLoggedPace: null, rpeScore: null },
            { id: "act-5", phaseNumber: 1, sequenceOrder: 5, workoutTitle: "Active Recovery Rest Day", type: "rest", distanceDuration: "As Needed", isSpeedWorkout: false, isBenchmark: false, completed: false, dateExecuted: null, targetInstructions: "Recommended rest to allow muscle fibers to adapt and rebuild.", targetPaceZone: null, actualLoggedPace: null, rpeScore: null },
            { id: "act-6", phaseNumber: 1, sequenceOrder: 6, workoutTitle: "Strength Workout C", type: "strength", distanceDuration: "30 mins", isSpeedWorkout: false, isBenchmark: false, completed: false, dateExecuted: null, targetInstructions: "Stride elasticity and Achilles tendon rigidity. Use bands/calf raises.", targetPaceZone: null, actualLoggedPace: null, rpeScore: null, strengthGuideReference: "C" },
            { id: "act-7", phaseNumber: 1, sequenceOrder: 7, workoutTitle: "Long Run", type: "easy", distanceDuration: "6 Miles", isSpeedWorkout: false, isBenchmark: true, completed: false, dateExecuted: null, targetInstructions: "Comfortable long run. Focus on time on feet.", targetPaceZone: "long", actualLoggedPace: null, rpeScore: null }
        ];
    }
    // Get healthy / lower end athlete / beginner
    else {
        return [
            { id: "act-1", phaseNumber: 1, sequenceOrder: 1, workoutTitle: "Walk/Jog Intervals", type: "easy", distanceDuration: "20 mins", isSpeedWorkout: false, isBenchmark: false, completed: false, dateExecuted: null, targetInstructions: "2 min walk, 1 min jog. Keep it very easy and strictly conversational.", targetPaceZone: "easy", actualLoggedPace: null, rpeScore: null },
            { id: "act-2", phaseNumber: 1, sequenceOrder: 2, workoutTitle: "Mobility & Core", type: "strength", distanceDuration: "20 mins", isSpeedWorkout: false, isBenchmark: false, completed: false, dateExecuted: null, targetInstructions: "Basic bodyweight squats, glute bridges, and plank holds.", targetPaceZone: null, actualLoggedPace: null, rpeScore: null, strengthGuideReference: "A" },
            { id: "act-3", phaseNumber: 1, sequenceOrder: 3, workoutTitle: "Rest Day", type: "rest", distanceDuration: "As Needed", isSpeedWorkout: false, isBenchmark: false, completed: false, dateExecuted: null, targetInstructions: "Full rest. Focus on hydration and getting 8 hours of sleep.", targetPaceZone: null, actualLoggedPace: null, rpeScore: null },
            { id: "act-4", phaseNumber: 1, sequenceOrder: 4, workoutTitle: "Walk/Jog Intervals", type: "easy", distanceDuration: "25 mins", isSpeedWorkout: false, isBenchmark: false, completed: false, dateExecuted: null, targetInstructions: "3 min walk, 2 min jog. Gradually build your aerobic capacity.", targetPaceZone: "easy", actualLoggedPace: null, rpeScore: null },
            { id: "act-5", phaseNumber: 1, sequenceOrder: 5, workoutTitle: "Rest Day", type: "rest", distanceDuration: "As Needed", isSpeedWorkout: false, isBenchmark: false, completed: false, dateExecuted: null, targetInstructions: "Full rest. Gentle stretching if feeling tight.", targetPaceZone: null, actualLoggedPace: null, rpeScore: null },
            { id: "act-6", phaseNumber: 1, sequenceOrder: 6, workoutTitle: "Light Strength & Balance", type: "strength", distanceDuration: "20 mins", isSpeedWorkout: false, isBenchmark: false, completed: false, dateExecuted: null, targetInstructions: "Single leg balances, calf raises, and core stabilization.", targetPaceZone: null, actualLoggedPace: null, rpeScore: null, strengthGuideReference: "C" },
            { id: "act-7", phaseNumber: 1, sequenceOrder: 7, workoutTitle: "Continuous Easy Run/Walk", type: "easy", distanceDuration: "1.5 Miles", isSpeedWorkout: false, isBenchmark: true, completed: false, dateExecuted: null, targetInstructions: "Try to jog as much as possible, taking walk breaks only when needed.", targetPaceZone: "easy", actualLoggedPace: null, rpeScore: null }
        ];
    }
}


function calculateTargetPhase(userProfileData, completedHistoryCount = 0) {
    if (!userProfileData) return 1;
    const currentPhase = userProfileData.currentPhaseIndex || 1;
    const macroPlan = userProfileData.macrocyclePlan;

    if (!macroPlan || !Array.isArray(macroPlan) || macroPlan.length === 0) {
        return currentPhase;
    }

    const totalPhases = macroPlan.length;

    // Calculate total completed 7-workout blocks (plus the 1 block just completed/checked out)
    const completedBlocks = Math.floor((completedHistoryCount || 0) / 7) + 1;

    let cumulativeWeeks = 0;
    let targetPhase = 1;

    for (let i = 0; i < totalPhases; i++) {
        const phaseObj = macroPlan[i];
        const phaseDuration = phaseObj.expectedDurationWeeks || 4;
        cumulativeWeeks += phaseDuration;

        if (completedBlocks > (cumulativeWeeks - phaseDuration)) {
            targetPhase = phaseObj.phase || (i + 1);
        }
    }

    // Check calendar target date milestone for current phase
    if (userProfileData.journeyStartDate) {
        const startDate = new Date(userProfileData.journeyStartDate);
        const now = new Date();
        const elapsedWeeks = Math.floor((now - startDate) / (7 * 24 * 60 * 60 * 1000));

        let accumulatedTargetWeeks = 0;
        for (let i = 0; i < currentPhase; i++) {
            const phaseObj = macroPlan[i] || {};
            accumulatedTargetWeeks += (phaseObj.expectedDurationWeeks || 4);
        }

        if (elapsedWeeks >= accumulatedTargetWeeks && currentPhase < totalPhases) {
            targetPhase = Math.max(targetPhase, currentPhase + 1);
        }
    }

    const calculatedIndex = Math.min(totalPhases, Math.max(1, targetPhase));

    // Clamp advancement to at most +1 phase per block generation cycle to prevent skipping
    if (calculatedIndex > currentPhase) {
        return currentPhase + 1;
    }

    return currentPhase;
}

// -----------------------------------------------------------------------------
// GUILT-FREE RACE WEEK OVERRIDE, VICTORY LAP & RESCHEDULE HELPERS
// -----------------------------------------------------------------------------
async function enterRaceWeekNow() {
    if (window.isGeneratingBlock) return;
    if (!userProfileData || !userId || !db) return;

    const days = typeof getDaysUntilRace === 'function' ? getDaysUntilRace(userProfileData) : 7;
    const blockDays = Math.max(1, Math.min(9, days !== null && days >= 0 ? days : 7));

    window.isGeneratingBlock = true;
    showAutopilotLoader(`Building your ${blockDays}-day Race Week Taper...`);

    const userDocRef = db.collection("users").doc(userId);
    try {
        const totalPhases = (userProfileData.macrocyclePlan && userProfileData.macrocyclePlan.length) || 3;
        const { cleanProfile, cleanHistory, trainingMetrics } = await buildEliteCoachPayload(userDocRef, activePhaseWorkouts, userProfileData);
        const weatherSummary = userProfileData?.raceWeekPlaybook?.weatherSnapshot?.summaryText || null;

        const generateWorkoutBlock = firebase.functions().httpsCallable('generateWorkoutBlock', { timeout: 120000 });
        const aiResult = await generateWorkoutBlock({
            phaseIndex: totalPhases,
            profile: cleanProfile,
            history: cleanHistory,
            trainingMetrics: trainingMetrics,
            blockLengthDays: blockDays,
            isRaceWeek: true,
            isBridgeBlock: false,
            daysUntilRace: days,
            targetDistance: cleanProfile.targetDistance,
            raceWeatherContext: weatherSummary
        });

        const nextWorkouts = aiResult.data.workouts || [];
        const healthInsights = aiResult.data.healthInsights || null;

        // Archive completed workouts from the partial build block with fair-consistency flag
        const batchArchive = db.batch();
        const partialBlockId = (activePhaseWorkouts.find(w => w.blockId) || {}).blockId || ("blk-partial-" + Date.now());
        activePhaseWorkouts.forEach(w => {
            if (w.completed) {
                batchArchive.set(userDocRef.collection("history").doc(w.id), {
                    ...w,
                    blockId: w.blockId || partialBlockId,
                    blockTruncatedForRaceWeek: true
                });
            }
        });
        const activeDocs = await userDocRef.collection("active_phase").get();
        activeDocs.forEach(doc => batchArchive.delete(doc.ref));
        await batchArchive.commit();

        const activeJourneyId = userProfileData?.currentJourneyId || null;
        const batchWrite = db.batch();
        nextWorkouts.forEach(w => {
            const stamped = activeJourneyId ? { ...w, journeyId: activeJourneyId } : w;
            batchWrite.set(userDocRef.collection("active_phase").doc(w.id), stamped);
        });
        await batchWrite.commit();

        const profileUpdates = {
            currentPhaseIndex: totalPhases,
            journeyStatus: "race_week",
            journeyComments: `Entered Race Week Taper (${blockDays} days out). Focus on sleep, hydration, and crisp legs!`
        };
        if (healthInsights) profileUpdates.healthInsights = healthInsights;
        await userDocRef.update(profileUpdates);

        setTimeout(() => {
            hideAutopilotLoader();
            window.isGeneratingBlock = false;
            if (typeof syncRaceWeekNavAndBanners === 'function') syncRaceWeekNavAndBanners();
            if (typeof switchTab === 'function') switchTab('race-week');
        }, 1200);
    } catch (err) {
        console.error("Failed to enter Race Week:", err);
        hideAutopilotLoader();
        window.isGeneratingBlock = false;
        alert("Could not generate Race Week Taper: " + err.message);
    }
}
window.enterRaceWeekNow = enterRaceWeekNow;

function getDaysSinceRaceCompleted(profile, activeWorkouts = [], historyWorkouts = []) {
    if (!profile) return null;
    let raceDateStr = profile?.lastLoggedRaceResult?.dateExecuted || null;

    if (!raceDateStr) {
        const curJourneyId = profile.currentJourneyId || null;
        const pool = [...(Array.isArray(activeWorkouts) ? activeWorkouts : []), ...(Array.isArray(historyWorkouts) ? historyWorkouts : [])];
        const loggedRaces = pool.filter(w => {
            if (!w || !w.completed || !w.dateExecuted) return false;
            const isRace = Boolean(w.isRaceDay) || (w.type || '').toLowerCase() === 'race' || (w.actualActivityType || '').toLowerCase() === 'race';
            if (!isRace) return false;
            if (curJourneyId && w.journeyId && w.journeyId !== curJourneyId) return false;
            return true;
        }).sort((a, b) => String(b.dateExecuted).localeCompare(String(a.dateExecuted)));
        if (loggedRaces.length > 0) raceDateStr = loggedRaces[0].dateExecuted;
    }

    if (!raceDateStr) {
        raceDateStr = typeof getProfileTargetDate === 'function'
            ? getProfileTargetDate(profile)
            : (profile.targetDate || profile.dynamicGoalData?.targetDate || null);
    }
    if (!raceDateStr) return null;

    const raceDate = typeof parseLocalDate === 'function' ? parseLocalDate(raceDateStr) : new Date(raceDateStr);
    if (!raceDate || isNaN(raceDate.getTime())) return null;
    const now = typeof getAppNow === 'function' ? getAppNow() : new Date();
    const raceMid = new Date(raceDate.getFullYear(), raceDate.getMonth(), raceDate.getDate());
    const nowMid = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const diff = Math.round((nowMid.getTime() - raceMid.getTime()) / 86400000);
    return diff >= 0 ? diff : 0;
}
window.getDaysSinceRaceCompleted = getDaysSinceRaceCompleted;

async function startVictoryLapBlock(selectedWeeks = null, weekIndex = 1) {
    if (window.isGeneratingBlock) return;
    if (!userProfileData || !userId || !db) return;

    const raceInfo = typeof getStandardRaceDistanceInfo === 'function'
        ? getStandardRaceDistanceInfo(userProfileData)
        : { defaultVictoryWeeks: 1 };
    const totalWeeks = Math.max(1, Math.min(3, Number(selectedWeeks || window.selectedVictoryLapWeeks || raceInfo.defaultVictoryWeeks || 1)));
    const curWeek = Math.max(1, Math.min(totalWeeks, Number(weekIndex || 1)));
    const daysSinceRace = getDaysSinceRaceCompleted(
        userProfileData,
        activePhaseWorkouts,
        typeof cachedHistoryWorkouts !== 'undefined' ? cachedHistoryWorkouts : []
    );

    window.isGeneratingBlock = true;
    if (typeof closeJourneyGraduationModal === 'function') closeJourneyGraduationModal();
    const isReturnFlow = daysSinceRace !== null && daysSinceRace >= 14;
    const wkLabel = totalWeeks === 1
        ? (isReturnFlow ? '1-Week Return-to-Rhythm Lap' : '1-Week Victory Lap')
        : `Week ${curWeek} of ${totalWeeks} Victory Lap`;
    showAutopilotLoader(`Crafting your guilt-free ${wkLabel}...`);

    const userDocRef = db.collection("users").doc(userId);
    try {
        const lapNote = isReturnFlow
            ? `Return-to-Rhythm Victory Lap (Week ${curWeek} of ${totalWeeks}): Athlete finished their race ${daysSinceRace} days (~${Math.round(daysSinceRace / 7)} weeks) ago, so acute race soreness has cleared. Build a smooth ease-back week of conversational aerobic runs/walks and light mobility/strength to wake up legs without pressure.`
            : (daysSinceRace !== null && daysSinceRace >= 7
                ? `Post-race Transition Victory Lap (Week ${curWeek} of ${totalWeeks}, ${daysSinceRace} days post-race): acute soreness has subsided; blend easy conversational runs, light core/mobility, and rest days.`
                : `Post-race Victory Lap (Week ${curWeek} of ${totalWeeks}${daysSinceRace !== null ? `, ${daysSinceRace} days post-race` : ''}): ultra-light recovery, mobility, walks, and easy conversational movement with zero pace pressure.`);
        const { cleanProfile, cleanHistory, trainingMetrics } = await buildEliteCoachPayload(userDocRef, activePhaseWorkouts, userProfileData, lapNote);
        const nowApp = typeof getAppNow === 'function' ? getAppNow() : new Date();
        const scheduledAnchors = typeof projectAnchorsForBlock === 'function'
            ? projectAnchorsForBlock(userProfileData?.recurringAnchors || [], nowApp, 7, [])
            : [];
        const generateWorkoutBlock = firebase.functions().httpsCallable('generateWorkoutBlock', { timeout: 120000 });
        const aiResult = await generateWorkoutBlock({
            phaseIndex: userProfileData.currentPhaseIndex || 1,
            profile: cleanProfile,
            history: cleanHistory,
            trainingMetrics: trainingMetrics,
            blockLengthDays: 7,
            isRaceWeek: false,
            isVictoryLap: true,
            daysSinceRace: daysSinceRace,
            scheduledAnchors: scheduledAnchors
        });

        const nextWorkouts = aiResult.data.workouts || [];
        const strengthGuides = aiResult.data.strengthGuides || [];
        const healthInsights = aiResult.data.healthInsights || null;

        const batchArchive = db.batch();
        activePhaseWorkouts.forEach(w => {
            if (w.completed) batchArchive.set(userDocRef.collection("history").doc(w.id), w);
        });
        const activeDocs = await userDocRef.collection("active_phase").get();
        activeDocs.forEach(doc => batchArchive.delete(doc.ref));
        await batchArchive.commit();

        const activeJourneyId = userProfileData?.currentJourneyId || null;
        const batchWrite = db.batch();
        nextWorkouts.forEach(w => {
            const stamped = activeJourneyId ? { ...w, journeyId: activeJourneyId } : w;
            batchWrite.set(userDocRef.collection("active_phase").doc(w.id), stamped);
        });
        await batchWrite.commit();

        const updates = {
            journeyStatus: "recovery_lap",
            victoryLapTotalWeeks: totalWeeks,
            victoryLapCurrentWeek: curWeek,
            journeyComments: isReturnFlow
                ? `Welcome back! Since your race was ${daysSinceRace} days ago, this ${wkLabel} gently wakes up your legs and rhythm before your next Goal.`
                : `Enjoy your ${wkLabel}! Easy movement, mobility, and zero pace pressure while your body absorbs the training.`
        };
        if (strengthGuides.length > 0) updates.currentStrengthGuides = strengthGuides;
        if (healthInsights) updates.healthInsights = healthInsights;
        await userDocRef.update(updates);

        if (userProfileData) {
            userProfileData.journeyStatus = "recovery_lap";
            userProfileData.victoryLapTotalWeeks = totalWeeks;
            userProfileData.victoryLapCurrentWeek = curWeek;
        }
        if (typeof syncHomeHeaderTitle === 'function') syncHomeHeaderTitle(userProfileData);
        if (typeof updateTimelineView === 'function') updateTimelineView(userProfileData?.currentPhaseIndex || 1);

        setTimeout(() => {
            hideAutopilotLoader();
            window.isGeneratingBlock = false;
            if (typeof switchTab === 'function') switchTab('home');
        }, 1200);
    } catch (err) {
        console.error("Victory Lap generation failed:", err);
        hideAutopilotLoader();
        window.isGeneratingBlock = false;
        alert("Failed to start Victory Lap: " + err.message);
    }
}
window.startVictoryLapBlock = startVictoryLapBlock;

window.startNextVictoryLapWeek = function () {
    const total = Number(userProfileData?.victoryLapTotalWeeks) || 2;
    const nextWk = (Number(userProfileData?.victoryLapCurrentWeek) || 1) + 1;
    return startVictoryLapBlock(total, nextWk);
};

async function rescheduleRaceDate(newDateStr) {
    if (!newDateStr || !/^\d{4}-\d{2}-\d{2}$/.test(newDateStr)) {
        alert("Please select a valid future date (YYYY-MM-DD).");
        return;
    }
    if (!userId || !db) return;
    try {
        await db.collection("users").doc(userId).update({
            targetDate: newDateStr,
            "dynamicGoalData.targetDate": newDateStr,
            raceSkippedForCurrentJourney: firebase.firestore.FieldValue.delete(),
            journeyStatus: "active",
            journeyComments: `Race date rescheduled to ${newDateStr}. Zero guilt—your plan adjusts smoothly with you!`
        });
        alert(`Race date updated to ${newDateStr}. When you're ready for a fresh Flow, tap Generate Next Flow or Modify Plan.`);
    } catch (err) {
        console.error("Failed to reschedule race date:", err);
        alert("Error rescheduling race date: " + err.message);
    }
}
window.rescheduleRaceDate = rescheduleRaceDate;


