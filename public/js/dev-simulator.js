// -----------------------------------------------------------------------------
// DEV TIME, CLOCK, WEATHER SIMULATOR & SANDBOX PROFILE SEEDER
// Only activates on ?dev=true, ?debug=true, or localhost / 127.0.0.1
// -----------------------------------------------------------------------------
(function initDevSimulator() {
    function isDevEnvironment() {
        try {
            const params = new URLSearchParams(window.location.search);
            return params.get('dev') === 'true' ||
                params.get('debug') === 'true' ||
                window.location.hostname === 'localhost' ||
                window.location.hostname === '127.0.0.1';
        } catch (e) {
            return false;
        }
    }

    if (!isDevEnvironment()) return;

    window.__yfDevOverrides = {
        daysUntilRace: null,
        clockTime: null,
        mockWeatherShift: false
    };

    let isPanelOpen = false;

    function refreshSimulatedViews() {
        try {
            // Update days remaining display in Journey header
            const data = typeof userProfileData !== 'undefined' ? userProfileData : null;
            if (data) {
                const days = typeof getDaysUntilRace === 'function' ? getDaysUntilRace(data) : null;
                const displayEl = document.getElementById('days-remaining-display');
                if (displayEl && days !== null) {
                    if (days > 0) displayEl.innerText = `${days} Days to go`;
                    else if (days === 0) displayEl.innerText = 'Race Day!';
                    else displayEl.innerText = 'Goal Horizon Reached';
                }
            }

            if (typeof syncRaceWeekNavAndBanners === 'function') syncRaceWeekNavAndBanners();
            if (typeof renderNextActivityCard === 'function') renderNextActivityCard();
            if (typeof renderRaceDayLiveChecklist === 'function') renderRaceDayLiveChecklist();
            if (typeof renderRaceWeekHub === 'function') renderRaceWeekHub();
            if (typeof renderJourneyAnchorCard === 'function') renderJourneyAnchorCard();
            if (typeof updateTimelineView === 'function' && data) updateTimelineView(data.currentPhaseIndex || 1);
            if (typeof updateJITConsistencyBadge === 'function') updateJITConsistencyBadge();
        } catch (err) {
            console.warn('Dev simulator refresh warning:', err);
        }
        renderDevPanelState();
    }
    window.refreshDevSimulatedUI = refreshSimulatedViews;

    window.devSetDaysUntilRace = function (val) {
        window.__yfDevOverrides.daysUntilRace = val;
        refreshSimulatedViews();
    };

    window.devSetClockTime = function (timeStr) {
        window.__yfDevOverrides.clockTime = timeStr;
        refreshSimulatedViews();
    };

    window.devToggleWeatherShift = function () {
        window.__yfDevOverrides.mockWeatherShift = !window.__yfDevOverrides.mockWeatherShift;
        refreshSimulatedViews();
    };

    window.devResetAll = function () {
        window.__yfDevOverrides.daysUntilRace = null;
        window.__yfDevOverrides.clockTime = null;
        window.__yfDevOverrides.mockWeatherShift = false;
        refreshSimulatedViews();
    };

    window.devPreviewGraduation = function () {
        if (typeof openJourneyGraduationModal === 'function') {
            openJourneyGraduationModal({ previewOnly: true });
        } else {
            alert('Graduation Modal will be enabled in Step 5.');
        }
    };

    window.devPreviewProgressiveReview = function (mode = 'race') {
        if (typeof showProgressiveReviewPanel !== 'function') {
            alert('Progressive Review panel helpers are not loaded yet.');
            return;
        }
        // Close dev panel so the Review modal is unobstructed
        isPanelOpen = false;
        const devPanel = document.getElementById('yf-dev-sim-panel');
        if (devPanel) devPanel.classList.add('hidden');

        // Clear any prior preview timers
        if (window.__yfOnboardingBuild && Array.isArray(window.__yfOnboardingBuild._previewTimers)) {
            window.__yfOnboardingBuild._previewTimers.forEach(t => clearTimeout(t));
        }

        const now = new Date();
        const futureDate = (daysAhead) => {
            const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + daysAhead);
            return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        };
        const todayYMD = futureDate(0);
        const real = (typeof userProfileData !== 'undefined' && userProfileData) ? userProfileData : {};
        const isOpenFlow = mode === 'open_flow';
        const isHealth = mode === 'health';

        const sampleData = isOpenFlow ? {
            primaryGoal: 'open_flow',
            journeyStatus: 'pending_review',
            journeyTitle: 'Get healthy, stay strong & move every week',
            journeyDescription: '',
            journeyStartDate: todayYMD,
            fitnessLevel: real.fitnessLevel || 'intermediate',
            daysAvailable: real.daysAvailable || 4,
            desiredWorkoutLength: real.desiredWorkoutLength || 45,
            includeStrength: true,
            strengthType: real.strengthType || 'full_body',
            equipmentList: (Array.isArray(real.equipmentList) && real.equipmentList.length > 0)
                ? real.equipmentList
                : ['Adjustable Dumbbells', 'Resistance Bands', 'Yoga Mat'],
            weight: real.weight || 193,
            targetWeight: null,
            currentEstimated5k: real.currentEstimated5k || '7:40',
            whyMotivation: real.whyMotivation || real.why || 'Stay strong, energized, and consistent every week without race stress.'
        } : (isHealth ? {
            primaryGoal: 'health',
            journeyStatus: 'pending_review',
            journeyTitle: 'Summer Fitness Reset',
            journeyStartDate: todayYMD,
            targetDate: futureDate(84),
            fitnessLevel: 'returning',
            daysAvailable: 4,
            desiredWorkoutLength: 45,
            includeStrength: true,
            strengthType: 'full_body',
            equipmentList: ['Dumbbells', 'Resistance Bands', 'Yoga Mat'],
            weight: 205,
            targetWeight: 188,
            whyMotivation: 'Build steady energy for my family and feel confident by summer.',
            overarchingTheme: '12-Week Sustainable Strength & Aerobic Rebuild',
            macrocyclePlan: [
                { phase: 1, theme: 'Habit Rhythm & Joint Prep', simpleDescription: 'Establish 4 guilt-free weekly sessions mixing brisk walks, easy movement, and foundational strength.', detailedDescription: 'Focuses on neuromuscular coordination, tendon prep, and repeatable 45-minute consistency without excessive soreness so momentum sticks.', expectedDurationWeeks: 4 },
                { phase: 2, theme: 'Metabolic Engine & Lean Strength', simpleDescription: 'Step up full-body strength volume and steady Zone 2 cardio to drive sustainable body composition shifts.', detailedDescription: 'Elevates weekly aerobic capacity and progressive dumbbell resistance while keeping recovery days intentional and well-fueled.', expectedDurationWeeks: 4 },
                { phase: 3, theme: 'Momentum & Milestone Finish', simpleDescription: 'Consolidate your strength gains and finish strong right into your target date.', detailedDescription: 'Balances progressive cardio intervals with crisp full-body circuits so you arrive at your milestone energized rather than depleted.', expectedDurationWeeks: 4 }
            ],
            processGoals: [
                'Complete 4 intentional 45-minute Flows every week (modify if busy—never zero).',
                'Hit 7,500+ easy steps on recovery days to support steady fat loss.',
                'Prioritize lean protein and hydration on both lift and cardio days.'
            ]
        } : {
            primaryGoal: 'race',
            journeyStatus: 'pending_review',
            journeyTitle: real.journeyTitle || 'Thanksgiving 5K',
            journeyStartDate: todayYMD,
            targetDate: futureDate(98),
            fitnessLevel: real.fitnessLevel || 'intermediate',
            daysAvailable: real.daysAvailable || 4,
            desiredWorkoutLength: real.desiredWorkoutLength || 45,
            includeStrength: true,
            strengthType: real.strengthType || 'full_body',
            equipmentList: (Array.isArray(real.equipmentList) && real.equipmentList.length > 0)
                ? real.equipmentList
                : ['Adjustable Dumbbells', 'Resistance Bands', 'Bicycle', 'Yoga Mat'],
            weight: real.weight || 193,
            targetWeight: real.targetWeight || 185,
            dynamicGoalData: {
                targetDistance: '5K',
                targetDate: futureDate(98),
                currentPace: real.currentEstimated5k || '7:40',
                goalPace: '7:05'
            },
            baseline5k: real.currentEstimated5k || '7:40',
            activeAdjustedGoal: '7:05',
            whyMotivation: real.whyMotivation || real.why || 'Stay healthy for my wife and kids and get into my best physical shape.',
            overarchingTheme: '14-Week Sub-22 5K Build — Smart Durability & Speed',
            macrocyclePlan: [
                { phase: 1, theme: 'Aerobic Foundation & Durability', simpleDescription: 'Rebuild smooth Zone 2 running rhythm alongside 45-min full-body strength to bullet-proof legs and hips.', detailedDescription: 'Increases mitochondrial density, capillary perfusion, and tendon stiffness with conversational mileage and controlled dumbbell strength before introducing sharp speed.', expectedDurationWeeks: 5 },
                { phase: 2, theme: 'Lactate Threshold & Cruise Tempo', simpleDescription: 'Introduce sustained threshold intervals to raise the pace you can hold comfortably for 20+ minutes.', detailedDescription: 'Uses structured cruise intervals and tempo blocks anchored to your demonstrated ability so your body clears lactate efficiently without redlining.', expectedDurationWeeks: 5 },
                { phase: 3, theme: 'VO2max Sharpening & Race Taper', simpleDescription: 'Dial in goal 5K turnover, then trim volume during Race Week so you toe the line springy and fresh.', detailedDescription: 'Combines race-specific 400m/800m repeats with a strategic 40–60% final-week taper for full glycogen supercompensation on Race Day.', expectedDurationWeeks: 4 }
            ],
            processGoals: [
                'Keep easy runs genuinely conversational (Zone 2) so hard days stay sharp.',
                'Complete every 45-min strength session to protect calves, glutes, and posture.',
                `Fuel recovery days cleanly to support steady progress toward ${real.targetWeight || 185} lbs.`
            ]
        });

        const timers = [];
        window.__yfOnboardingBuild = {
            active: true,
            previewOnly: true,
            journeyId: 'preview_' + Date.now(),
            isOpenFlow: isOpenFlow,
            stage: isOpenFlow ? 'week1' : 'roadmap',
            week1Promise: null,
            autoStartOnReady: false,
            retryFn: null,
            errorMsg: null,
            _previewTimers: timers
        };

        showProgressiveReviewPanel(sampleData, window.__yfOnboardingBuild.stage);

        if (isOpenFlow) {
            timers.push(setTimeout(() => {
                if (!window.__yfOnboardingBuild || !window.__yfOnboardingBuild.previewOnly) return;
                window.__yfOnboardingBuild.stage = 'ready';
                updateReviewBuildFooterUI();
                if (window.__yfOnboardingBuild.autoStartOnReady && typeof startFlow === 'function') {
                    startFlow();
                }
            }, 3000));
        } else {
            // Step 1 -> Step 2 (Roadmap reveals after 2.8s while Week 1 buffers)
            timers.push(setTimeout(() => {
                if (!window.__yfOnboardingBuild || !window.__yfOnboardingBuild.previewOnly) return;
                window.__yfOnboardingBuild.stage = 'week1';
                renderReviewRoadmapContent(sampleData);
                updateReviewBuildFooterUI();
            }, 2800));

            // Step 2 -> Ready (Week 1 finishes after 6.0s total)
            timers.push(setTimeout(() => {
                if (!window.__yfOnboardingBuild || !window.__yfOnboardingBuild.previewOnly) return;
                window.__yfOnboardingBuild.stage = 'ready';
                updateReviewBuildFooterUI();
                if (window.__yfOnboardingBuild.autoStartOnReady && typeof startFlow === 'function') {
                    startFlow();
                }
            }, 6000));
        }
    };

    window.devSeedTestRaceProfile = async function () {
        if (!window.db) {
            alert('Firestore not initialized.');
            return;
        }
        const confirmed = window.confirm('Seed or reset the isolated sandbox profile "test_race_sim" (6 days before a 5K race with 3 weeks of sample history)? Your real profile will NOT be modified.');
        if (!confirmed) return;

        const btn = document.getElementById('dev-seed-btn');
        if (btn) {
            btn.disabled = true;
            btn.innerHTML = '<i class="fa-solid fa-circle-notch animate-spin"></i> Seeding...';
        }

        try {
            const simId = 'test_race_sim';
            const now = new Date();
            const addDays = (base, delta) => {
                const d = new Date(base.getFullYear(), base.getMonth(), base.getDate() + delta);
                return formatLocalDateYYYYMMDD(d);
            };

            const journeyStartDate = addDays(now, -50);
            const targetDate = addDays(now, 6);

            const userDocRef = window.db.collection('users').doc(simId);

            // Clear existing subcollections on test_race_sim
            const [oldActive, oldHistory] = await Promise.all([
                userDocRef.collection('active_phase').get(),
                userDocRef.collection('history').get()
            ]);
            const deleteBatch = window.db.batch();
            oldActive.forEach(doc => deleteBatch.delete(doc.ref));
            oldHistory.forEach(doc => deleteBatch.delete(doc.ref));
            await deleteBatch.commit();

            // Write realistic Race Profile
            const profilePayload = {
                journeyTitle: 'Turkey Trot 5K Sim',
                journeyGoalTitle: 'Turkey Trot 5K Sim',
                title: 'Turkey Trot 5K Sim',
                journeyDescription: 'Break 23 minutes on the hilly New Cumberland course.',
                why: 'Break 23:00 on the hilly New Cumberland 5K and stay consistent all fall.',
                whyMotivation: 'Break 23:00 on the hilly New Cumberland 5K and stay consistent all fall.',
                userBaselineNotes: 'Prefer morning runs. Play volleyball Monday nights.',
                journeyStartDate: journeyStartDate,
                targetDate: targetDate,
                raceZipCode: '17070',
                raceStartTime: '08:00',
                raceWeekNotes: 'Monday night volleyball at 9 PM.',
                birthYear: 1990,
                age: 36,
                weight: 178,
                startingWeight: 184,
                targetWeight: 175,
                heightInches: 70,
                sex: 'male',
                fitnessLevel: 'intermediate',
                primaryGoal: 'race',
                challengeTier: 'progressive',
                daysAvailable: 5,
                desiredWorkoutLength: 45,
                includeStrength: true,
                strengthType: 'runner_specific',
                equipmentList: ['Dumbbells', 'Bodyweight'],
                dietaryPreferences: 'No heavy dairy right before runs; love sourdough toast + PB + banana',
                prescriptiveMeals: true,
                baseline5k: '8:15',
                currentEstimated5k: '7:18',
                activeAdjustedGoal: '7:15',
                currentPhaseIndex: 3,
                blocksCompletedInPhase: 2,
                journeyStatus: 'active',
                medicalAcknowledge: true,
                overarchingTheme: 'Peak & Taper for Sub-23 5K',
                journeyComments: 'Sandbox profile seeded for Race Week & Graduation testing.',
                macrocyclePlan: [
                    { phase: 1, theme: 'Aerobic Base & Form', simpleDescription: 'Build easy mileage and running durability.', detailedDescription: 'Build easy mileage and running durability with steady Z2 aerobic runs and hip stability.', expectedDurationWeeks: 3 },
                    { phase: 2, theme: 'Threshold & Speed Endurance', simpleDescription: 'Raise lactate threshold with tempo intervals.', detailedDescription: 'Raise lactate threshold using cruise intervals and 400m/800m track repeats.', expectedDurationWeeks: 3 },
                    { phase: 3, theme: 'Peak Capacity & Race Taper', simpleDescription: 'Sharpen race pace and freshen legs for race day.', detailedDescription: 'Sharpen race pace and cut volume during race week for peak supercompensation.', expectedDurationWeeks: 2 }
                ],
                paceHistory: [
                    { phase: 1, pace: '8:15', date: journeyStartDate, label: 'Start', index: 0 },
                    { phase: 2, pace: '7:42', date: addDays(now, -28), label: 'P2 Mid', index: 3 },
                    { phase: 3, pace: '7:18', date: addDays(now, -10), label: 'P3 Mid', index: 5 }
                ],
                bmiHistory: [
                    { date: new Date(now.getTime() - 45 * 86400000).toISOString(), weight: 184, bmi: 26.4 },
                    { date: new Date(now.getTime() - 25 * 86400000).toISOString(), weight: 181, bmi: 26.0 },
                    { date: new Date(now.getTime() - 5 * 86400000).toISOString(), weight: 178, bmi: 25.5 }
                ],
                healthInsights: {
                    movementTip: 'Keep cadence crisp (175+ spm) and include dynamic leg swings before every run.',
                    hydrationRecovery: 'Target 70–85 oz water daily plus electrolytes after speed or evening cross-training.',
                    nutritionHeuristics: {
                        restDay: { calorieTarget: '2,050 kcal', description: 'Balanced lean protein and complex carbs.', meals: { breakfast: 'Greek yogurt & berries', lunch: 'Grilled chicken rice bowl', dinner: 'Salmon, roasted potatoes & greens', snack: 'Apple & almonds' } },
                        lightActivity: { calorieTarget: '2,250 kcal', description: 'Moderate carbs for steady aerobic recovery.', meals: { breakfast: 'Sourdough toast, PB & banana', lunch: 'Turkey wrap & pretzels', dinner: 'Chicken stir-fry with jasmine rice', snack: 'Core Power shake' } },
                        hardActivity: { calorieTarget: '2,450 kcal', description: 'Higher fast-digesting carbs around key sessions.', meals: { breakfast: 'Oatmeal with honey & banana', lunch: 'Pasta with lean marinara & chicken', dinner: 'Rice bowl with teriyaki chicken', snack: 'Pretzels & yogurt' } }
                    }
                },
                currentStrengthGuides: [
                    {
                        id: 'A',
                        title: 'Runner Stability & Core',
                        exercises: [
                            { name: 'Single-Leg Glute Bridge', exerciseKey: 'single_leg_glute_bridge', targetType: 'reps', targetValue: 12, minimumViableTarget: 8, isPerSide: true, sets: 2, restSeconds: 15, circuitRestSeconds: 30, equipmentRequired: 'Bodyweight', coachingCue: 'Drive through heel and keep hips level.', description: 'Activates glutes and protects hamstrings.', setsReps: '12 reps' },
                            { name: 'Forearm Plank', exerciseKey: 'plank', targetType: 'seconds', targetValue: 45, minimumViableTarget: 25, isPerSide: false, sets: 2, restSeconds: 15, circuitRestSeconds: 30, equipmentRequired: 'Bodyweight', coachingCue: 'Brace ribs down and squeeze glutes.', description: 'Core stability for late-race posture.', setsReps: '45s' }
                        ]
                    }
                ]
            };

            await userDocRef.set(profilePayload);

            // Seed 21 historical workouts across 3 blocks (including a 4-day comeback gap in Block 2!)
            const histBatch = window.db.batch();
            const blockOffsets = [
                { blockId: 'blk-sim-1', startOffset: -30, daysStep: [0, 1, 2, 3, 4, 5, 6] },     // 7/7 = 100%
                { blockId: 'blk-sim-2', startOffset: -22, daysStep: [0, 1, 2, 6, 7, 8, 9] },     // Comeback gap (4 days off!) -> 7/10 = 70%
                { blockId: 'blk-sim-3', startOffset: -11, daysStep: [0, 1, 2, 3, 4, 5, 6] }      // 7/7 = 100%
            ];

            const templates = [
                { title: 'Easy Base Run', type: 'easy', cat: 'continuous_run', dist: 3.5, dur: 30, pace: '8:35', hr: 142, zone: 2 },
                { title: 'Runner Stability & Core', type: 'strength', cat: 'strength', dist: null, dur: 25, pace: null, hr: null, zone: 3 },
                { title: 'Threshold Cruise Intervals', type: 'tempo', cat: 'intervals', dist: 4.0, dur: 31, pace: '7:22', hr: 168, zone: 4 },
                { title: 'Active Recovery', type: 'rest', cat: 'rest', dist: null, dur: 15, pace: null, hr: null, zone: 1 },
                { title: 'Aerobic Flush + Strides', type: 'easy', cat: 'continuous_run', dist: 3.0, dur: 26, pace: '8:40', hr: 140, zone: 2 },
                { title: '5K Pace Track Repeats', type: 'fast', cat: 'intervals', dist: 3.2, dur: 24, pace: '7:12', hr: 174, zone: 5 },
                { title: 'Steady Long Run', type: 'long', cat: 'continuous_run', dist: 6.0, dur: 51, pace: '8:30', hr: 148, zone: 2 }
            ];

            blockOffsets.forEach((blk, bIdx) => {
                blk.daysStep.forEach((dayDelta, idx) => {
                    const tpl = templates[idx];
                    const id = `hist-sim-${bIdx + 1}-${idx + 1}`;
                    histBatch.set(userDocRef.collection('history').doc(id), {
                        id,
                        blockId: blk.blockId,
                        expectedBlockLength: 7,
                        phaseNumber: bIdx < 2 ? 2 : 3,
                        sequenceOrder: idx + 1,
                        workoutTitle: tpl.title,
                        type: tpl.type,
                        workoutCategory: tpl.cat,
                        targetDistance: tpl.dist,
                        targetDuration: tpl.dur,
                        actualLoggedDistance: tpl.dist,
                        actualLoggedDuration: tpl.dur,
                        actualLoggedPace: tpl.pace,
                        actualHeartRate: tpl.hr,
                        effortZone: tpl.zone,
                        rpeScore: tpl.zone,
                        isSpeedWorkout: tpl.type === 'fast' || tpl.type === 'tempo',
                        isBenchmark: tpl.type === 'fast',
                        completed: true,
                        dateExecuted: addDays(now, blk.startOffset + dayDelta),
                        targetInstructions: 'Seeded historical training session.'
                    });
                });
            });
            await histBatch.commit();

            // Seed current active 7-day build block (3 completed, 4 remaining — perfect for testing Taper Override Banner at 6d!)
            const activeBatch = window.db.batch();
            const activeBlockId = 'blk-sim-active';
            templates.forEach((tpl, idx) => {
                const id = `act-sim-${idx + 1}`;
                const done = idx < 3;
                activeBatch.set(userDocRef.collection('active_phase').doc(id), {
                    id,
                    blockId: activeBlockId,
                    expectedBlockLength: 7,
                    phaseNumber: 3,
                    sequenceOrder: idx + 1,
                    workoutTitle: tpl.title,
                    type: tpl.type,
                    workoutCategory: tpl.cat,
                    targetDistance: tpl.dist,
                    targetDuration: tpl.dur,
                    actualLoggedDistance: done ? tpl.dist : null,
                    actualLoggedDuration: done ? tpl.dur : null,
                    actualLoggedPace: done ? tpl.pace : null,
                    actualHeartRate: done ? tpl.hr : null,
                    effortZone: done ? tpl.zone : null,
                    rpeScore: done ? tpl.zone : null,
                    targetRPE: tpl.zone,
                    targetPaceZone: tpl.pace || null,
                    isSpeedWorkout: tpl.type === 'fast' || tpl.type === 'tempo',
                    isBenchmark: tpl.type === 'fast',
                    completed: done,
                    dateExecuted: done ? addDays(now, -(3 - idx)) : null,
                    targetInstructions: 'Peak phase workout — ready to transition to Race Week Taper.',
                    jitPreparationTip: 'Hydrate steadily and get 8 hours of sleep.'
                });
            });
            await activeBatch.commit();

            // Reset any dev overrides and switch straight into test_race_sim
            window.__yfDevOverrides = { daysUntilRace: null, clockTime: null, mockWeatherShift: false };
            if (typeof setupProfileSync === 'function') {
                setupProfileSync(simId);
            } else {
                localStorage.setItem('yf_active_profile', simId);
                window.location.reload();
            }
        } catch (err) {
            console.error('Failed to seed test_race_sim:', err);
            alert('Error seeding test_race_sim: ' + err.message);
        } finally {
            if (btn) {
                btn.disabled = false;
                btn.innerHTML = '<i class="fa-solid fa-flask"></i> Seed test_race_sim';
            }
        }
    };

    function renderDevPanelState() {
        const o = window.__yfDevOverrides;
        const summaryEl = document.getElementById('dev-sim-status-pill');
        if (summaryEl) {
            const parts = [];
            if (o.daysUntilRace !== null) parts.push(`${o.daysUntilRace}d`);
            if (o.clockTime) parts.push(o.clockTime);
            if (o.mockWeatherShift) parts.push('RainShift');
            summaryEl.innerText = parts.length > 0 ? `SIM: ${parts.join(' • ')}` : 'DEV SIM';
        }

        document.querySelectorAll('[data-dev-days]').forEach(btn => {
            const raw = btn.getAttribute('data-dev-days');
            const val = raw === 'null' ? null : parseInt(raw, 10);
            const active = o.daysUntilRace === val;
            btn.className = active
                ? 'px-2 py-1 rounded-lg bg-amber-500 text-slate-950 font-black text-[10px] cursor-pointer'
                : 'px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-[10px] cursor-pointer';
        });

        document.querySelectorAll('[data-dev-clock]').forEach(btn => {
            const raw = btn.getAttribute('data-dev-clock');
            const val = raw === 'null' ? null : raw;
            const active = o.clockTime === val;
            btn.className = active
                ? 'px-2 py-1 rounded-lg bg-indigo-500 text-white font-black text-[10px] cursor-pointer'
                : 'px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-[10px] cursor-pointer';
        });

        const weatherBtn = document.getElementById('dev-weather-shift-btn');
        if (weatherBtn) {
            weatherBtn.className = o.mockWeatherShift
                ? 'w-full py-1.5 px-2.5 rounded-lg bg-sky-500 text-slate-950 font-black text-[10px] flex items-center justify-center gap-1.5 cursor-pointer'
                : 'w-full py-1.5 px-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-sky-300 border border-sky-500/30 font-bold text-[10px] flex items-center justify-center gap-1.5 cursor-pointer';
            weatherBtn.innerHTML = o.mockWeatherShift
                ? '<i class="fa-solid fa-cloud-showers-heavy"></i> Weather Shift Active (38°F Rain)'
                : '<i class="fa-solid fa-cloud-sun-rain"></i> Simulate Weather Shift';
        }
    }

    function mountDevWidget() {
        if (document.getElementById('yf-dev-sim-root')) return;
        const root = document.createElement('div');
        root.id = 'yf-dev-sim-root';
        root.className = 'fixed bottom-20 md:bottom-5 right-4 z-[90] flex flex-col items-end gap-2 select-none';
        root.innerHTML = `
            <div id="yf-dev-sim-panel" class="hidden w-72 bg-slate-950/95 backdrop-blur-md border border-amber-500/40 rounded-2xl p-3.5 shadow-2xl space-y-3 text-xs">
                <div class="flex items-center justify-between border-b border-slate-800 pb-2">
                    <span class="font-black text-amber-400 uppercase tracking-wider text-[10px] flex items-center gap-1.5">
                        <i class="fa-solid fa-sliders"></i> Race Week Dev Simulator
                    </span>
                    <button onclick="devResetAll()" class="text-[10px] text-slate-400 hover:text-white font-bold cursor-pointer">Reset</button>
                </div>

                <div class="space-y-1.5">
                    <span class="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">Days Until Race Override</span>
                    <div class="flex flex-wrap gap-1">
                        <button data-dev-days="null" onclick="devSetDaysUntilRace(null)">Real</button>
                        <button data-dev-days="15" onclick="devSetDaysUntilRace(15)">15d</button>
                        <button data-dev-days="12" onclick="devSetDaysUntilRace(12)">12d (Bridge)</button>
                        <button data-dev-days="6" onclick="devSetDaysUntilRace(6)">6d (RW)</button>
                        <button data-dev-days="0" onclick="devSetDaysUntilRace(0)">0d (Race)</button>
                    </div>
                </div>

                <div class="space-y-1.5">
                    <span class="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">Race-Morning Clock</span>
                    <div class="flex flex-wrap gap-1">
                        <button data-dev-clock="null" onclick="devSetClockTime(null)">Real</button>
                        <button data-dev-clock="06:05" onclick="devSetClockTime('06:05')">6:05 AM</button>
                        <button data-dev-clock="07:25" onclick="devSetClockTime('07:25')">7:25 AM</button>
                        <button data-dev-clock="07:50" onclick="devSetClockTime('07:50')">7:50 AM</button>
                        <button data-dev-clock="08:05" onclick="devSetClockTime('08:05')">8:05 AM</button>
                    </div>
                </div>

                <div class="space-y-1.5 pt-1 border-t border-slate-800/80">
                    <span class="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">Preview Review UI (0 API Cost)</span>
                    <div class="grid grid-cols-3 gap-1">
                        <button onclick="devPreviewProgressiveReview('race')" class="py-1.5 px-1.5 rounded-lg bg-indigo-500/15 hover:bg-indigo-500/25 text-indigo-300 border border-indigo-500/30 font-bold text-[10px] cursor-pointer">
                            Race
                        </button>
                        <button onclick="devPreviewProgressiveReview('health')" class="py-1.5 px-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/30 font-bold text-[10px] cursor-pointer">
                            Health
                        </button>
                        <button onclick="devPreviewProgressiveReview('open_flow')" class="py-1.5 px-1.5 rounded-lg bg-teal-500/15 hover:bg-teal-500/25 text-teal-300 border border-teal-500/30 font-bold text-[10px] cursor-pointer">
                            Open Flow
                        </button>
                    </div>
                </div>

                <div class="space-y-1.5 pt-1 border-t border-slate-800/80">
                    <button id="dev-weather-shift-btn" onclick="devToggleWeatherShift()"></button>
                    <div class="grid grid-cols-2 gap-1.5">
                        <button id="dev-seed-btn" onclick="devSeedTestRaceProfile()" class="py-1.5 px-2 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/30 font-bold text-[10px] flex items-center justify-center gap-1 cursor-pointer">
                            <i class="fa-solid fa-flask"></i> Seed Sim
                        </button>
                        <button onclick="devPreviewGraduation()" class="py-1.5 px-2 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/30 font-bold text-[10px] flex items-center justify-center gap-1 cursor-pointer">
                            <i class="fa-solid fa-trophy"></i> Graduation
                        </button>
                    </div>
                </div>
            </div>
            <button id="yf-dev-sim-toggle" class="px-3 py-1.5 rounded-full bg-slate-950/95 border border-amber-500/50 text-amber-300 hover:bg-slate-900 shadow-xl text-[10px] font-black tracking-wider uppercase flex items-center gap-1.5 cursor-pointer">
                <i class="fa-solid fa-flask text-amber-400"></i>
                <span id="dev-sim-status-pill">DEV SIM</span>
            </button>
        `;
        document.body.appendChild(root);

        document.getElementById('yf-dev-sim-toggle').addEventListener('click', () => {
            isPanelOpen = !isPanelOpen;
            const panel = document.getElementById('yf-dev-sim-panel');
            if (panel) panel.classList.toggle('hidden', !isPanelOpen);
        });

        renderDevPanelState();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', mountDevWidget);
    } else {
        mountDevWidget();
    }
})();
