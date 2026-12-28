window.syncChallengeBannerVisibility = function (idOverride) {
    const slimBar = document.getElementById('turkey-trot-slim-bar');
    if (!slimBar) return;
    const activeId = (idOverride !== undefined ? idOverride : (typeof userId !== 'undefined' ? userId : '')).trim();
    const isGuest = typeof isTurkeyTrotGuest !== 'undefined' && Boolean(isTurkeyTrotGuest);
    const isParticipant = activeId === 'bkas724' || activeId === 'acap1600' || isGuest;
    if (isParticipant) {
        slimBar.classList.remove('hidden');
    } else {
        slimBar.classList.add('hidden');
    }
};

async function setupProfileSync(profileId) {
    const syncBadge = document.getElementById('sync-badge');
    if (!db) {
        console.warn("Sync Offline: Firestore unreachable.");
        if (syncBadge) {
            syncBadge.className = "inline-flex items-center gap-1.5 bg-rose-500/10 text-rose-400 border border-rose-500/20 px-2.5 py-1 rounded-full text-[10px] font-bold tracking-wider uppercase";
            syncBadge.innerHTML = `<span class="w-1.5 h-1.5 rounded-full bg-rose-500"></span> <span class="hidden sm:inline">Offline</span>`;
            syncBadge.title = "Sync Status: Offline";
        }
        return;
    }

    // Show loading feedback
    showAutopilotLoader();

    // Show immediate syncing state feedback on the badge
    if (syncBadge) {
        syncBadge.className = "inline-flex items-center gap-1.5 bg-amber-500/10 text-amber-400 border border-amber-500/20 px-2.5 py-1 rounded-full text-[10px] font-bold tracking-wider uppercase";
        syncBadge.innerHTML = `<span class="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse"></span> <span class="hidden sm:inline">Syncing...</span>`;
        syncBadge.title = "Sync Status: Syncing...";
    }

    // Unsubscribe existing snapshot streams
    if (activeUserListener) {
        activeUserListener();
        activeUserListener = null;
    }
    if (activeWorkoutsListener) {
        activeWorkoutsListener();
        activeWorkoutsListener = null;
    }

    userId = profileId.trim();
    localStorage.setItem('yf_active_profile', userId);

    const profileDisplay = document.getElementById('active-athlete-id-display');
    if (profileDisplay) profileDisplay.innerText = userId;

    console.log("Syncing database channel: users/", userId);
    const userDocRef = db.collection("users").doc(userId);

    // Start connection timeout (30 seconds)
    const connectionTimeout = setTimeout(() => {
        console.warn("Sync Timeout: Connection delayed for profile:", userId);
        if (syncBadge) {
            syncBadge.className = "inline-flex items-center gap-1.5 bg-rose-500/10 text-rose-400 border border-rose-500/20 px-2.5 py-1 rounded-full text-[10px] font-bold tracking-wider uppercase";
            syncBadge.innerHTML = `<span class="w-1.5 h-1.5 rounded-full bg-rose-500"></span> <span class="hidden sm:inline">Timeout</span>`;
            syncBadge.title = "Sync Status: Timeout";
        }
        document.getElementById('timeout-error-modal').classList.remove('hidden');
        hideAutopilotLoader();
    }, 30000);

    // Bind real-time listener to user profile
    activeUserListener = userDocRef.onSnapshot((docSnapshot) => {
        clearTimeout(connectionTimeout);
        hideAutopilotLoader();
        if (docSnapshot.exists) {
            console.log("☁️ User profile change detected.");
            const data = docSnapshot.data();
            userProfileData = data;
            if (data && (data.hasCompletedTour || data.tourCompleted)) {
                localStorage.setItem('myflow_tour_completed', 'true');
            }

            if (data.journeyStatus === 'pending_review') {
                // Render Review Panel
                document.getElementById('onboarding-modal').classList.remove('hidden');
                document.getElementById('profile-lookup-panel').classList.add('hidden');
                document.getElementById('medical-disclaimer-panel').classList.add('hidden');
                document.getElementById('onboarding-form-panel').classList.add('hidden');
                document.getElementById('macrocycle-review-panel').classList.remove('hidden');

                document.getElementById('review-overarching-theme').innerText = data.overarchingTheme || "Your Training Goal";

                const reviewTwBadge = document.getElementById('review-target-weight-badge');
                const reviewTwInput = document.getElementById('review-target-weight-input');
                if (reviewTwBadge) {
                    if (data.targetWeight) {
                        reviewTwBadge.classList.remove('hidden');
                        if (reviewTwInput) reviewTwInput.value = data.targetWeight;
                    } else {
                        reviewTwBadge.classList.add('hidden');
                    }
                }

                const stagesContainer = document.getElementById('review-macrocycle-stages');
                stagesContainer.innerHTML = '';
                let planToRender = [];
                if (data.macrocyclePlan && data.macrocyclePlan.length > 0) {
                    planToRender = data.macrocyclePlan;
                }

                let currentAccumulatedDate = data.journeyStartDate ? new Date(data.journeyStartDate) : new Date();

                planToRender.forEach((stage, index) => {
                    let dateBadge = '';
                    if (stage.expectedDurationWeeks) {
                        currentAccumulatedDate.setDate(currentAccumulatedDate.getDate() + (stage.expectedDurationWeeks * 7));
                        const options = { month: 'short', day: 'numeric' };
                        dateBadge = `<span class="bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 text-[9px] px-2 py-0.5 rounded-md whitespace-nowrap">Target: ${currentAccumulatedDate.toLocaleDateString(undefined, options)}</span>`;
                    }

                    const stageDesc = stage.detailedDescription || stage.simpleDescription || stage.description || '';
                    stagesContainer.innerHTML += `
                                <div class="bg-slate-950 border border-slate-800 p-4 rounded-xl flex flex-col gap-1 text-left">
                                    <div class="flex items-center justify-between w-full">
                                        <span class="text-[10px] font-bold text-indigo-400 uppercase tracking-widest">Phase ${stage.phase || (index + 1)}</span>
                                        ${dateBadge}
                                    </div>
                                    <span class="text-sm font-bold text-white">${stage.theme || 'Phase ' + (index + 1)}</span>
                                    ${stageDesc ? `<span class="text-xs text-slate-400 mt-1">${stageDesc}</span>` : ''}
                                </div>
                            `;
                });
                return; // Halt rendering of the dashboard
            } else {
                // Ensure modal is closed
                document.getElementById('onboarding-modal').classList.add('hidden');
            }

            // Update UI text views and Journey/Plan inline Why inputs if not currently being edited
            syncHomeHeaderTitle(data);

            const whyTitleInput = document.getElementById('journey-why-title-input');
            const whyDescInput = document.getElementById('journey-why-desc-input');
            const resolvedWhy = data.whyMotivation || data.journeyDescription || "";

            if (whyTitleInput && document.activeElement !== whyTitleInput) {
                whyTitleInput.value = data.journeyTitle || "";
            }
            if (whyDescInput && document.activeElement !== whyDescInput) {
                whyDescInput.value = resolvedWhy;
            }

            if (typeof syncChallengeBannerVisibility === 'function') {
                syncChallengeBannerVisibility(userId);
            }

            // Set remaining days display (supports both root targetDate and dynamicGoalData.targetDate + dev simulator)
            const isOpenFlowProfile = data.journeyStatus === 'open_flow' || data.primaryGoal === 'open_flow';
            const isVictoryLapProfile = data.journeyStatus === 'recovery_lap';
            const resolvedDays = typeof getDaysUntilRace === 'function' ? getDaysUntilRace(data) : null;
            const displayEl = document.getElementById('days-remaining-display');
            if (displayEl) {
                if (isOpenFlowProfile) {
                    displayEl.innerText = '♾️ Open Flow';
                } else if (isVictoryLapProfile) {
                    displayEl.innerText = '🌿 Victory Lap';
                } else if (resolvedDays !== null) {
                    if (resolvedDays > 0) displayEl.innerText = `${resolvedDays} Days to go`;
                    else if (resolvedDays === 0) displayEl.innerText = data.primaryGoal === 'race' ? 'Race Day!' : 'Target Day! 🎯';
                    else displayEl.innerText = data.primaryGoal === 'race' ? 'Race Horizon Reached' : 'Target Day Reached 🎯';
                } else {
                    displayEl.innerText = data.primaryGoal === 'health' ? '12-Week Flow' : 'Active Goal';
                }
            }

            if (typeof renderSecondaryGoalCard === 'function') {
                renderSecondaryGoalCard(data);
            }
            if (typeof renderRecurringAnchorsCard === 'function') {
                renderRecurringAnchorsCard(data);
            }

            if (typeof syncRaceWeekNavAndBanners === 'function') {
                syncRaceWeekNavAndBanners();
            }
            if (typeof renderCoachNotebook === 'function') {
                renderCoachNotebook(data);
            }
            if (typeof renderHomeInjuryCheckInBanner === 'function') {
                renderHomeInjuryCheckInBanner(data);
            }

            // Set modal profile stats and coach comments
            const modalBaselineEl = document.getElementById('modal-baseline-pace');
            if (modalBaselineEl) modalBaselineEl.innerText = data.baseline5k || "-";

            const modalGoalEl = document.getElementById('modal-goal-pace');
            if (modalGoalEl) modalGoalEl.innerText = data.activeAdjustedGoal || "-";

            const modalTierEl = document.getElementById('modal-tier');
            if (modalTierEl) modalTierEl.innerText = data.challengeTier || "-";

            const coachCommentsEl = document.getElementById('drawer-coach-comments');
            if (coachCommentsEl) coachCommentsEl.innerText = data.journeyComments || "-";

            const isSimpleChecked = document.getElementById('simple-mode-toggle') && document.getElementById('simple-mode-toggle').checked;
            let guidesToRender = (isSimpleChecked && data.simpleStrengthGuides) ? data.simpleStrengthGuides : data.currentStrengthGuides;

            if (!guidesToRender || guidesToRender.length === 0) {
                guidesToRender = getDefaultStrengthGuides();
            }

            if (guidesToRender) {
                renderStrengthGuides(guidesToRender);
                if (guidesToRender.length > 0) {
                    switchStrength('A');
                }
            }

            // Auto-sync pace constraints
            const baselinePace = data.currentEstimated5k || data.baseline5k;
            if (baselinePace) {
                const minSec = baselinePace.split(':');
                if (minSec.length === 2) {
                    const inMin = document.getElementById('input-min');
                    const inSec = document.getElementById('input-sec');
                    if (inMin) inMin.value = parseInt(minSec[0]);
                    if (inSec) inSec.value = parseInt(minSec[1]);

                    const minDisp = document.getElementById('input-min-display');
                    const secDisp = document.getElementById('input-sec-display');
                    if (minDisp) minDisp.innerText = parseInt(minSec[0]);
                    if (secDisp) secDisp.innerText = minSec[1];
                }
            }

            if (data.primaryGoal === 'race') {
                document.getElementById('pace-chart-card').style.display = '';
                if (typeof updatePaceAndVolumeHub === 'function') {
                    updatePaceAndVolumeHub(data);
                }
            } else {
                document.getElementById('pace-chart-card').style.display = 'none';
            }

            // Render GPX Baseline card dynamically
            renderGPXBaselineCard(data);

            if (typeof window.updateDashboardBMI === 'function') {
                window.updateDashboardBMI(data);
            }

            // Hide onboarding modal
            hideOnboardingModal();
            calculateTargetPaces();
            updateTimelineView(data.currentPhaseIndex || 1);

            if (syncBadge) {
                syncBadge.className = "hidden items-center gap-1.5 bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 px-2.5 py-1 rounded-full text-[10px] font-bold tracking-wider uppercase";
                syncBadge.innerHTML = `<span class="w-1.5 h-1.5 rounded-full bg-emerald-500"></span> <span class="hidden sm:inline">Synced</span>`;
                syncBadge.title = "Sync Status: Synced";
            }
        } else {
            console.log("Profile empty. Displaying lookup panel.");
            if (syncBadge) {
                syncBadge.className = "inline-flex items-center gap-1.5 bg-indigo-500/10 text-indigo-400 border border-emerald-500/20 px-2.5 py-1 rounded-full text-[10px] font-bold tracking-wider uppercase";
                syncBadge.innerHTML = `<span class="w-1.5 h-1.5 rounded-full bg-indigo-500"></span> <span class="hidden sm:inline">Onboarding</span>`;
                syncBadge.title = "Sync Status: Onboarding";
            }
            showProfileLookupPanel(userId);
            const errorEl = document.getElementById('lookup-error');
            if (errorEl && userId) {
                errorEl.innerText = `Athlete ID "${userId}" not found.`;
                errorEl.classList.remove('hidden');
            }
        }
    }, (error) => {
        clearTimeout(connectionTimeout);
        hideAutopilotLoader();
        console.error("Profile channel sync error: ", error);
        if (syncBadge) {
            syncBadge.className = "inline-flex items-center gap-1.5 bg-rose-500/10 text-rose-400 border border-rose-500/20 px-2.5 py-1 rounded-full text-[10px] font-bold tracking-wider uppercase";
            syncBadge.innerHTML = `<span class="w-1.5 h-1.5 rounded-full bg-rose-500"></span> <span class="hidden sm:inline">Error</span>`;
            syncBadge.title = "Sync Status: Error";
        }
    });

    // Bind real-time listener to active phase workouts
    activeWorkoutsListener = userDocRef.collection("active_phase").orderBy("sequenceOrder").onSnapshot(async (querySnapshot) => {
        activePhaseWorkouts = [];
        querySnapshot.forEach((doc) => {
            activePhaseWorkouts.push(doc.data());
        });

        console.log("☁️ Workout snapshot updated: ", activePhaseWorkouts.length);
        if (typeof autoSatisfyMissedRestDays === 'function') {
            await autoSatisfyMissedRestDays();
        }
        buildActivePhaseHTML();
        renderNextActivityCard();
        updateOverallProgressMeter();
        checkPhaseCompletion();
        if (userProfileData && typeof updatePaceAndVolumeHub === 'function') {
            updatePaceAndVolumeHub(userProfileData);
        }
        setTimeout(() => {
            if (typeof startAppTour === 'function') startAppTour();
        }, 800);
    }, (error) => {
        console.error("Workouts channel sync error: ", error);
    });
}

function syncHomeHeaderTitle(data) {
    if (!data) return;
    const titleEl = document.getElementById('plan-title');
    const descEl = document.getElementById('plan-desc');
    const ctaBtn = document.getElementById('home-start-new-goal-btn');

    const isOpenFlow = data.journeyStatus === 'open_flow' || data.primaryGoal === 'open_flow';
    const isVictoryLap = data.journeyStatus === 'recovery_lap';
    const isCompleted = data.journeyStatus === 'completed';

    let resolvedTitle = data.journeyTitle || "Your Goal";
    if (isVictoryLap) {
        const curWk = Number(data.victoryLapCurrentWeek) || 1;
        const totWk = Number(data.victoryLapTotalWeeks) || 1;
        resolvedTitle = totWk > 1 ? `Victory Lap • Wk ${curWk}/${totWk}` : "Victory Lap";
    } else if (isOpenFlow) {
        resolvedTitle = "Open Flow";
    } else if (isCompleted) {
        const pendingRace = data.primaryGoal === 'race'
            && !data.raceSkippedForCurrentJourney
            && typeof hasLoggedRaceForCurrentJourney === 'function'
            && !hasLoggedRaceForCurrentJourney(data, typeof activePhaseWorkouts !== 'undefined' ? activePhaseWorkouts : []);
        resolvedTitle = pendingRace ? (data.journeyTitle || "Goal Complete") : "Goal Complete";
    }

    if (titleEl && document.activeElement !== titleEl) {
        titleEl.innerText = resolvedTitle;
    }
    if (descEl && document.activeElement !== descEl) {
        descEl.innerText = data.whyMotivation || data.why || data.journeyDescription || "";
    }
    if (ctaBtn) {
        const showCta = isVictoryLap || isCompleted;
        ctaBtn.classList.toggle('hidden', !showCta);
        ctaBtn.classList.toggle('flex', showCta);
    }
}
window.syncHomeHeaderTitle = syncHomeHeaderTitle;

function getActivePhaseTheme(phaseIndex) {
    if (phaseIndex === 2) return "Speed Endurance";
    if (phaseIndex === 3) return "Peak & Taper";
    return "Speed Induction";
}

// 2. Medical Shield & Onboarding Modal Toggles
let isRestartingJourney = false;
let currentOnboardingStep = 1;

function goToOnboardingStep(step) {
    // Validation before moving forward
    if (step > currentOnboardingStep) {
        if (!validateOnboardingStep(currentOnboardingStep)) return;
    }
    currentOnboardingStep = step;

    // UI Stepper Updates
    for (let i = 1; i <= 3; i++) {
        const ind = document.getElementById('step-ind-' + i);
        const panel = document.getElementById('onboarding-step-' + i);
        const label = document.getElementById('step-label-' + i);
        const check = document.getElementById('step-check-' + i);
        if (ind) {
            if (i <= step) {
                ind.classList.remove('bg-slate-800');
                ind.classList.add('bg-indigo-500');
            } else {
                ind.classList.add('bg-slate-800');
                ind.classList.remove('bg-indigo-500');
            }
        }
        if (label) {
            if (i === step) {
                label.classList.remove('text-slate-500', 'text-indigo-300/80');
                label.classList.add('text-indigo-400', 'font-black');
            } else if (i < step) {
                label.classList.remove('text-slate-500', 'text-indigo-400');
                label.classList.add('text-indigo-300/80', 'font-bold');
            } else {
                label.classList.remove('text-indigo-400', 'text-indigo-300/80', 'font-black');
                label.classList.add('text-slate-500', 'font-extrabold');
            }
        }
        if (check) {
            if (i < step) {
                check.classList.remove('hidden');
            } else {
                check.classList.add('hidden');
            }
        }
        if (panel) {
            if (i === step) {
                panel.classList.remove('hidden');
            } else {
                panel.classList.add('hidden');
            }
        }
    }

    // Footer buttons logic
    const backBtn = document.getElementById('btn-onboarding-back');
    const nextBtn = document.getElementById('btn-onboarding-next');
    const submitBtn = document.getElementById('btn-build-plan');

    if (backBtn) backBtn.classList.toggle('hidden', step === 1);
    if (nextBtn) nextBtn.classList.toggle('hidden', step === 3);
    if (submitBtn) submitBtn.classList.toggle('hidden', step !== 3);
}

function nextOnboardingStep() {
    if (currentOnboardingStep < 3) {
        goToOnboardingStep(currentOnboardingStep + 1);
    }
}

function prevOnboardingStep() {
    if (currentOnboardingStep > 1) {
        goToOnboardingStep(currentOnboardingStep - 1);
    }
}

function validateOnboardingStep(step) {
    if (step === 1) {
        const goal = document.getElementById('intake-primary-goal').value;
        const titleInput = document.getElementById('intake-title');
        if (goal === 'open_flow' && titleInput && !titleInput.value.trim()) {
            titleInput.value = 'Open Flow';
        }
        const title = titleInput ? titleInput.value.trim() : '';
        if (!goal || (goal !== 'open_flow' && !title)) {
            alert("Please select a goal type and provide a Goal Title.");
            return false;
        }
    } else if (step === 2) {
        const age = document.getElementById('intake-birthyear').value;
        const fitness = document.getElementById('intake-fitness-level').value;
        const trackWeight = document.getElementById('intake-track-weight')?.value === 'on';
        const weight = document.getElementById('intake-weight').value;

        if (!age || !fitness) {
            alert("Please fill out Birth Year and Fitness Level.");
            return false;
        }
        if (trackWeight && !weight) {
            alert("Please enter your Current Weight or turn Weight Tracking off.");
            return false;
        }
    }
    return true;
}

function promptRestartJourney() {
    const confirmed = window.confirm("Are you sure you want to start a new journey? This will archive your current journey and allow you to design a fresh, new one.");
    if (confirmed) {
        restartJourney();
    }
}

function generateJourneyId(dateStrOverride = null) {
    const dStr = (dateStrOverride || (typeof formatLocalDateYYYYMMDD === 'function'
        ? formatLocalDateYYYYMMDD(typeof getAppNow === 'function' ? getAppNow() : new Date())
        : new Date().toISOString().split('T')[0])).replace(/-/g, '');
    return `j_${dStr}_${Math.random().toString(36).slice(2, 7)}`;
}
window.generateJourneyId = generateJourneyId;

function cancelRestartJourney() {
    isRestartingJourney = false;
    const cancelBtn = document.getElementById('onboarding-cancel-restart-btn');
    if (cancelBtn) cancelBtn.classList.add('hidden');
    const headingEl = document.getElementById('onboarding-form-heading');
    const subtextEl = document.getElementById('onboarding-form-subtext');
    if (headingEl) headingEl.innerText = 'Set Up Your Goal';
    if (subtextEl) subtextEl.innerText = "Share your target and routine—we'll build your Phases and Flows";
    const modal = document.getElementById('onboarding-modal');
    if (modal) modal.classList.add('hidden');
}
window.cancelRestartJourney = cancelRestartJourney;

function restartJourney() {
    isRestartingJourney = true;
    closeProfileModal();
    goToOnboardingStep(1); // Reset to step 1

    const cancelBtn = document.getElementById('onboarding-cancel-restart-btn');
    if (cancelBtn) cancelBtn.classList.remove('hidden');
    const headingEl = document.getElementById('onboarding-form-heading');
    const subtextEl = document.getElementById('onboarding-form-subtext');
    if (headingEl) headingEl.innerText = 'Start Your Next Goal';
    if (subtextEl) subtextEl.innerText = 'Your athlete profile is saved — update anything that changed and set your next target.';

    if (userProfileData) {
        document.getElementById('intake-athlete-id').value = userId;
        // Clear previous goal-specific title & description, but preserve enduring Athlete Why
        document.getElementById('intake-title').value = "";
        const goalDescEl = document.getElementById('intake-goal-desc');
        if (goalDescEl) goalDescEl.value = "";
        document.getElementById('intake-why').value = userProfileData.whyMotivation || userProfileData.why || "";

        const notesStr = userProfileData.userBaselineNotes || "";
        document.getElementById('intake-general').value = "";
        document.getElementById('intake-goals').value = "";
        document.getElementById('intake-limitations').value = userProfileData.chronicLimitations || "";

        if (notesStr) {
            const sections = notesStr.split(" | ");
            sections.forEach(sec => {
                if (sec.startsWith("General: ")) {
                    document.getElementById('intake-general').value = sec.replace("General: ", "").trim();
                } else if (sec.startsWith("Goals: ")) {
                    // Leave goal-specific notes fresh for the new goal
                    document.getElementById('intake-goals').value = "";
                } else if (sec.startsWith("Limitations: ")) {
                    document.getElementById('intake-limitations').value = sec.replace("Limitations: ", "").trim();
                } else {
                    const current = document.getElementById('intake-general').value;
                    document.getElementById('intake-general').value = current ? current + " " + sec : sec;
                }
            });
        }

        if (userProfileData.birthYear) {
            document.getElementById('intake-birthyear').value = userProfileData.birthYear;
        } else if (userProfileData.age) {
            document.getElementById('intake-birthyear').value = new Date().getFullYear() - userProfileData.age;
        } else {
            document.getElementById('intake-birthyear').value = "";
        }
        if (userProfileData.weight) {
            document.getElementById('intake-weight').value = userProfileData.weight;
        } else {
            document.getElementById('intake-weight').value = "";
        }

        if (userProfileData.weight || userProfileData.targetWeight) {
            toggleWeightTracking(true);
            document.getElementById('intake-target-weight').value = userProfileData.targetWeight || "";
        } else {
            toggleWeightTracking(false);
            document.getElementById('intake-target-weight').value = "";
        }
        if (userProfileData.sex) {
            selectSex(userProfileData.sex);
        } else {
            selectSex('male');
        }
        if (userProfileData.heightInches) {
            document.getElementById('intake-height-ft').value = Math.floor(userProfileData.heightInches / 12);
            document.getElementById('intake-height-in').value = userProfileData.heightInches % 12;
        } else {
            document.getElementById('intake-height-ft').value = "";
            document.getElementById('intake-height-in').value = "";
        }
        setTimeout(updateBMIVisual, 100);

        if (userProfileData.fitnessLevel) {
            selectFitness(userProfileData.fitnessLevel);
        }

        if (userProfileData.primaryGoal) {
            selectGoal(userProfileData.primaryGoal);
            document.getElementById('intake-days-available').value = userProfileData.daysAvailable || 4;
            if (userProfileData.desiredWorkoutLength) {
                const minsEl = document.getElementById('intake-mins-available');
                if (minsEl) minsEl.value = userProfileData.desiredWorkoutLength;
                const legacyLen = document.getElementById('intake-workout-length');
                if (legacyLen) legacyLen.value = userProfileData.desiredWorkoutLength;
            }
            if (userProfileData.strengthType) {
                selectStrength(userProfileData.strengthType);
            } else {
                selectStrength('runner_specific');
            }
        }

        const healthDateInput = document.getElementById('intake-health-target-date');
        if (healthDateInput) healthDateInput.value = "";
        const healthTwInput = document.getElementById('intake-health-target-weight');
        if (healthTwInput) healthTwInput.value = userProfileData.targetWeight || "";
        const healthProposals = document.getElementById('health-weight-proposals');
        if (healthProposals) {
            healthProposals.innerHTML = '';
            healthProposals.classList.add('hidden');
        }

        if (userProfileData.equipmentList && Array.isArray(userProfileData.equipmentList)) {
            window.selectedEquipment = new Set(userProfileData.equipmentList);
            if (typeof renderEquipmentBadges === 'function') renderEquipmentBadges();
        }

        if (userProfileData.dynamicGoalData) {
            if (userProfileData.primaryGoal === 'race') {
                document.getElementById('intake-target-distance').value = userProfileData.dynamicGoalData.targetDistance || "";
                // Clear expired past race date & previous goal pace so athlete sets their new race target cleanly
                document.getElementById('intake-date').value = "";
                const latestPace = (userProfileData.lastLoggedRaceResult && userProfileData.lastLoggedRaceResult.pace)
                    || userProfileData.currentEstimated5k
                    || userProfileData.dynamicGoalData.currentPace
                    || "";
                document.getElementById('intake-current-pace').value = latestPace;
                document.getElementById('intake-goal-pace').value = "";
                const zipEl = document.getElementById('intake-race-zip');
                if (zipEl) zipEl.value = userProfileData.raceZipCode || "";
                const timeEl = document.getElementById('intake-race-time');
                if (timeEl) timeEl.value = userProfileData.raceStartTime || "08:00";
            } else if (userProfileData.primaryGoal === 'recovery') {
                document.getElementById('intake-recovery-nature').value = userProfileData.dynamicGoalData.natureOfBreak || "injury";
                document.getElementById('intake-recovery-phase').value = userProfileData.dynamicGoalData.currentPhase || "just_starting";
            }
        }
    }

    document.getElementById('onboarding-modal').classList.remove('hidden');
    document.getElementById('profile-lookup-panel').classList.add('hidden');
    document.getElementById('medical-disclaimer-panel').classList.add('hidden');
    document.getElementById('onboarding-form-panel').classList.remove('hidden');

    // Hide Athlete ID field on restart completely or make it read-only prominently
    const idInputContainer = document.getElementById('intake-athlete-id').closest('.space-y-1');
    if (idInputContainer) {
        idInputContainer.classList.add('hidden');
    }
    document.getElementById('intake-athlete-id').disabled = true;
}
window.restartJourney = restartJourney;

async function startFlow() {
    if (!userId) return;
    const userDocRef = db.collection("users").doc(userId);
    try {
        await userDocRef.update({ journeyStatus: "active" });
    } catch (e) {
        console.error("Failed to start flow", e);
        alert("Failed to start flow. Please check connection.");
    }
}

function signOut() {
    localStorage.removeItem('yf_active_profile');
    window.location.reload();
}

function randomizeGatewayBadge() {
    const badges = [
        'Train At Your Own Pace',
        'Fitness Made Simple',
        'Smart Meal & Fuel Guides',
        'Zero Guesswork',
        'Your goals, your pace',
        'Simple daily activities',
        'Target-Driven Roadmap',
        'Zero Overwhelm',
        'Tailored daily tips',
        'Paced For Success'
    ];
    const badgeEl = document.getElementById('gateway-random-badge');
    if (badgeEl) {
        const picked = badges[Math.floor(Math.random() * badges.length)];
        badgeEl.innerText = picked;
    }
}

function showProfileLookupPanel(prefilledId) {
    document.getElementById('onboarding-modal').classList.remove('hidden');
    document.getElementById('profile-lookup-panel').classList.remove('hidden');
    document.getElementById('medical-disclaimer-panel').classList.add('hidden');
    document.getElementById('onboarding-form-panel').classList.add('hidden');
    const errorEl = document.getElementById('lookup-error');
    if (errorEl) errorEl.classList.add('hidden');
    randomizeGatewayBadge();
    const inputEl = document.getElementById('lookup-athlete-id');
    if (inputEl) inputEl.value = prefilledId || "";
}

function startNewProfileOnboarding() {
    document.getElementById('profile-lookup-panel').classList.add('hidden');
    document.getElementById('create-id-panel').classList.remove('hidden');
    const errorEl = document.getElementById('create-id-error');
    if (errorEl) errorEl.classList.add('hidden');

    const createIdInput = document.getElementById('create-athlete-id');
    const lookupVal = document.getElementById('lookup-athlete-id').value.trim();
    if (createIdInput) createIdInput.value = lookupVal;
}

function cancelCreateId() {
    document.getElementById('create-id-panel').classList.add('hidden');
    document.getElementById('profile-lookup-panel').classList.remove('hidden');
}

async function verifyAndReserveId() {
    const inputVal = document.getElementById('create-athlete-id').value;
    const errorEl = document.getElementById('create-id-error');
    const cleanId = inputVal.replace(/[^a-zA-Z0-9_]/g, '').trim();

    if (!cleanId) {
        errorEl.innerText = "Athlete ID must contain alphanumeric characters or underscores.";
        errorEl.classList.remove('hidden');
        return;
    }

    errorEl.classList.add('hidden');
    showAutopilotLoader();

    try {
        const doc = await db.collection("users").doc(cleanId).get();
        if (doc.exists) {
            hideAutopilotLoader();
            errorEl.innerText = `The Athlete ID "${cleanId}" is already taken. Please choose another.`;
            errorEl.classList.remove('hidden');
        } else {
            hideAutopilotLoader();

            // Route to medical disclaimer
            document.getElementById('create-id-panel').classList.add('hidden');
            document.getElementById('medical-disclaimer-panel').classList.remove('hidden');
            document.getElementById('medical-ack').checked = false;
            toggleDisclaimerNextBtn();

            // Prep the main intake form ID field
            const intakeAthleteId = document.getElementById('intake-athlete-id');
            if (intakeAthleteId) {
                intakeAthleteId.value = cleanId;
            }
        }
    } catch (err) {
        console.error("ID verification error:", err);
        hideAutopilotLoader();
        errorEl.innerText = "Connection error verifying ID. Please try again.";
        errorEl.classList.remove('hidden');
    }
}

async function submitProfileLookup() {
    const input = document.getElementById('lookup-athlete-id');
    const errorEl = document.getElementById('lookup-error');
    const val = input.value.trim();
    if (!val) {
        if (errorEl) {
            errorEl.innerText = "Please enter an Athlete ID.";
            errorEl.classList.remove('hidden');
        }
        return;
    }

    if (errorEl) errorEl.classList.add('hidden');
    showAutopilotLoader();

    try {
        const doc = await db.collection("users").doc(val).get();
        if (doc.exists) {
            hideAutopilotLoader();
            hideOnboardingModal();
            setupProfileSync(val);
        } else {
            hideAutopilotLoader();
            if (errorEl) {
                errorEl.innerText = `Athlete ID "${val}" not found. Please check spelling or create a new profile.`;
                errorEl.classList.remove('hidden');
            }
        }
    } catch (err) {
        console.error("Lookup failure: ", err);
        hideAutopilotLoader();
        if (errorEl) {
            errorEl.innerText = "Connection error. Please try again.";
            errorEl.classList.remove('hidden');
        }
    }
}

function showOnboardingModal(profileId) {
    showProfileLookupPanel(profileId);
}

function hideOnboardingModal() {
    document.getElementById('onboarding-modal').classList.add('hidden');
}

function toggleDisclaimerNextBtn() {
    const checked = document.getElementById('medical-ack').checked;
    const btn = document.getElementById('btn-disclaimer-next');
    if (checked) {
        btn.disabled = false;
        btn.className = "w-full bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 text-white py-3 rounded-xl font-bold transition-all shadow-lg cursor-pointer text-xs";
    } else {
        btn.disabled = true;
        btn.className = "w-full bg-slate-850 text-slate-500 py-3 rounded-xl font-bold transition-all cursor-not-allowed text-xs";
    }
}

async function acceptMedicalDisclaimer() {
    document.getElementById('medical-disclaimer-panel').classList.add('hidden');
    document.getElementById('onboarding-form-panel').classList.remove('hidden');
    goToOnboardingStep(1);

    const cleanId = document.getElementById('intake-athlete-id').value;
    if (cleanId) {
        try {
            await db.collection('legal_agreements').doc(cleanId).set({
                athleteId: cleanId,
                timestamp: firebase.firestore.FieldValue.serverTimestamp(),
                userAgent: navigator.userAgent,
                acceptedLiabilityDisclaimer: true
            });
            console.log("Logged medical disclaimer acceptance.");
        } catch (e) {
            console.warn("Could not log legal agreement immediately", e);
        }
    }
}

function calculateOnboardingGoalPace(baselineMin, baselineSec, targetDateStr, tier) {
    const baselineSeconds = (baselineMin * 60) + baselineSec;
    const targetDate = new Date(targetDateStr);
    const currentDate = new Date();
    const diffTime = targetDate - currentDate;
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    const W = Math.max(1, Math.ceil(diffDays / 7));

    let pScale = 0;
    if (tier === 'recreational') {
        pScale = Math.min(0.50 * W, 10);
    } else if (tier === 'progressive') {
        pScale = Math.min(1.00 * W, 15);
    } else if (tier === 'ambitious') {
        pScale = Math.min(1.25 * W, 22.5);
    } else if (tier === 'elite') {
        pScale = Math.min(1.50 * W, 30);
    }

    const targetSeconds = Math.floor(baselineSeconds * (1 - (pScale / 100)));
    const targetMin = Math.floor(targetSeconds / 60);
    const targetSec = targetSeconds % 60;
    return `${targetMin}:${targetSec < 10 ? '0' : ''}${targetSec}`;
}
let parsedIntakeWorkout = null;

async function handleIntakeFileUpload(input) {
    const statusEl = document.getElementById('intake-file-status');
    const previewEl = document.getElementById('intake-file-preview');

    if (!input.files || input.files.length === 0) {
        parsedIntakeWorkout = null;
        if (statusEl) {
            statusEl.innerText = "";
            statusEl.classList.add('hidden');
        }
        if (previewEl) previewEl.classList.add('hidden');
        return;
    }

    const file = input.files[0];
    if (statusEl) {
        statusEl.innerText = "Parsing workout file...";
        statusEl.classList.remove('hidden');
    }

    try {
        const parsed = await parseWorkoutFile(file);
        parsedIntakeWorkout = {
            fileName: parsed.fileName,
            format: parsed.format,
            distance: parsed.distance,
            duration: parsed.duration,
            pace: parsed.pace,
            avgCadence: parsed.avgCadence,
            avgHeartRate: parsed.avgHeartRate,
            maxHeartRate: parsed.maxHeartRate,
            elevationGain: parsed.elevationGain,
            avgGradient: parsed.avgGradient,
            uploadedAt: new Date().toISOString()
        };

        if (statusEl) {
            statusEl.className = "text-[10px] text-emerald-450 font-bold mt-2";
            statusEl.innerText = `Successfully parsed: ${parsed.fileName}`;
        }

        // Auto-populate manual entry fields
        const minInput = document.getElementById('intake-pace-min');
        const secInput = document.getElementById('intake-pace-sec');
        const distanceInput = document.getElementById('intake-distance');

        if (parsed.pace) {
            const parts = parsed.pace.split(':');
            if (parts.length === 2) {
                if (minInput) minInput.value = parseInt(parts[0]);
                if (secInput) secInput.value = parseInt(parts[1]);
            }
        }

        if (parsed.distance && distanceInput) {
            distanceInput.value = parsed.distance;
        }

        // Show dynamic workout preview
        if (previewEl) {
            previewEl.innerHTML = `
                        <div class="font-bold text-indigo-400 uppercase tracking-widest text-[9px] mb-1.5 flex items-center gap-1">
                            <i class="fa-solid fa-square-poll-vertical text-[10px]"></i> Coach Insights: Parsed Workout Baseline
                        </div>
                        <div class="grid grid-cols-2 gap-x-4 gap-y-1.5 text-[11px] text-slate-350">
                            <div><span class="text-slate-500 font-semibold uppercase tracking-wider text-[9px]">Distance:</span> <strong class="text-slate-100 font-mono font-bold">${parsed.distance} mi</strong></div>
                            <div><span class="text-slate-500 font-semibold uppercase tracking-wider text-[9px]">Avg Pace:</span> <strong class="text-slate-100 font-mono font-bold">${parsed.pace} /mi</strong></div>
                            <div><span class="text-slate-500 font-semibold uppercase tracking-wider text-[9px]">Cadence:</span> <strong class="text-slate-100 font-mono font-bold">${parsed.avgCadence ? parsed.avgCadence + ' spm' : 'N/A'}</strong></div>
                            <div><span class="text-slate-500 font-semibold uppercase tracking-wider text-[9px]">Avg / Max HR:</span> <strong class="text-slate-100 font-mono font-bold">${parsed.avgHeartRate ? parsed.avgHeartRate + ' / ' + parsed.maxHeartRate + ' bpm' : 'N/A'}</strong></div>
                            <div><span class="text-slate-500 font-semibold uppercase tracking-wider text-[9px]">Elevation Gain:</span> <strong class="text-slate-100 font-mono font-bold">${parsed.elevationGain ? parsed.elevationGain + ' ft' : 'N/A'}</strong></div>
                            <div><span class="text-slate-500 font-semibold uppercase tracking-wider text-[9px]">Avg Gradient:</span> <strong class="text-slate-100 font-mono font-bold">${parsed.avgGradient ? parsed.avgGradient + '%' : 'N/A'}</strong></div>
                        </div>
                    `;
            previewEl.classList.remove('hidden');
        }
    } catch (err) {
        console.error("Intake GPX parsing error: ", err);
        parsedIntakeWorkout = null;
        if (statusEl) {
            statusEl.className = "text-[10px] text-rose-450 font-bold mt-2";
            statusEl.innerText = `Error parsing file: ${err.message}`;
        }
        if (previewEl) previewEl.classList.add('hidden');
    }
}

function selectFitness(level) {
    document.getElementById('intake-fitness-level').value = level;

    document.getElementById('fit-brand_new').classList.remove('border-green-500', 'bg-green-900/50');
    document.getElementById('fit-returning').classList.remove('border-teal-500', 'bg-teal-900/50');
    document.getElementById('fit-intermediate').classList.remove('border-blue-500', 'bg-blue-900/50');
    document.getElementById('fit-advanced').classList.remove('border-purple-500', 'bg-purple-900/50');

    document.getElementById('fit-brand_new').classList.add('border-slate-700', 'bg-slate-900');
    document.getElementById('fit-returning').classList.add('border-slate-700', 'bg-slate-900');
    document.getElementById('fit-intermediate').classList.add('border-slate-700', 'bg-slate-900');
    document.getElementById('fit-advanced').classList.add('border-slate-700', 'bg-slate-900');

    if (level === 'brand_new') {
        document.getElementById('fit-brand_new').classList.remove('border-slate-700', 'bg-slate-900');
        document.getElementById('fit-brand_new').classList.add('border-green-500', 'bg-green-900/50');
        document.getElementById('training-focus-container').classList.add('hidden');
    } else if (level === 'returning') {
        document.getElementById('fit-returning').classList.remove('border-slate-700', 'bg-slate-900');
        document.getElementById('fit-returning').classList.add('border-teal-500', 'bg-teal-900/50');
        document.getElementById('training-focus-container').classList.add('hidden');
    } else if (level === 'intermediate') {
        document.getElementById('fit-intermediate').classList.remove('border-slate-700', 'bg-slate-900');
        document.getElementById('fit-intermediate').classList.add('border-blue-500', 'bg-blue-900/50');
        document.getElementById('training-focus-container').classList.remove('hidden');
    } else if (level === 'advanced') {
        document.getElementById('fit-advanced').classList.remove('border-slate-700', 'bg-slate-900');
        document.getElementById('fit-advanced').classList.add('border-purple-500', 'bg-purple-900/50');
        document.getElementById('training-focus-container').classList.remove('hidden');
    }
}

function selectStrength(type) {
    document.getElementById('intake-strength').value = type;

    const opts = ['runner_specific', 'full_body', 'none'];
    opts.forEach(opt => {
        const el = document.getElementById('strength-' + opt);
        if(el) {
            el.classList.remove('bg-indigo-600', 'text-white', 'shadow-lg', 'shadow-indigo-500/20', 'font-bold');
            el.classList.add('bg-transparent', 'text-slate-400', 'font-medium', 'hover:bg-slate-800/50', 'hover:text-slate-200');
        }
    });

    const sel = document.getElementById('strength-' + type);
    if(sel) {
        sel.classList.remove('bg-transparent', 'text-slate-400', 'font-medium', 'hover:bg-slate-800/50', 'hover:text-slate-200');
        sel.classList.add('bg-indigo-600', 'text-white', 'shadow-lg', 'shadow-indigo-500/20', 'font-bold');
    }
}

function toggleWeightTracking(enabled) {
    const input = document.getElementById('intake-track-weight');
    const container = document.getElementById('target-weight-container');
    const btnOff = document.getElementById('weight-track-off');
    const btnOn = document.getElementById('weight-track-on');

    if (enabled) {
        if (input) input.value = "on";
        if (container) container.classList.remove('hidden');
        if (btnOn) {
            btnOn.classList.remove('bg-transparent', 'text-slate-400', 'font-medium');
            btnOn.classList.add('bg-indigo-600', 'text-white', 'shadow-md', 'font-bold');
        }
        if (btnOff) {
            btnOff.classList.remove('bg-indigo-600', 'text-white', 'shadow-md', 'font-bold');
            btnOff.classList.add('bg-transparent', 'text-slate-400', 'font-medium');
        }
        if (typeof updateBMIVisual === 'function') updateBMIVisual();
    } else {
        if (input) input.value = "off";
        if (container) container.classList.add('hidden');
        if (btnOff) {
            btnOff.classList.remove('bg-transparent', 'text-slate-400', 'font-medium');
            btnOff.classList.add('bg-indigo-600', 'text-white', 'shadow-md', 'font-bold');
        }
        if (btnOn) {
            btnOn.classList.remove('bg-indigo-600', 'text-white', 'shadow-md', 'font-bold');
            btnOn.classList.add('bg-transparent', 'text-slate-400', 'font-medium');
        }
        const targetInput = document.getElementById('intake-target-weight');
        if (targetInput) targetInput.value = '';
    }
}

function selectSex(val) {
    const input = document.getElementById('intake-sex');
    if (input) input.value = val;

    const m = document.getElementById('sex-m');
    const f = document.getElementById('sex-f');

    if (val === 'male' || val === 'm') {
        if (m) {
            m.classList.remove('bg-transparent', 'text-slate-400', 'font-medium');
            m.classList.add('bg-indigo-600', 'text-white', 'shadow-lg', 'shadow-indigo-500/20', 'font-bold');
        }
        if (f) {
            f.classList.remove('bg-indigo-600', 'text-white', 'shadow-lg', 'shadow-indigo-500/20', 'font-bold');
            f.classList.add('bg-transparent', 'text-slate-400', 'font-medium');
        }
    } else {
        if (f) {
            f.classList.remove('bg-transparent', 'text-slate-400', 'font-medium');
            f.classList.add('bg-indigo-600', 'text-white', 'shadow-lg', 'shadow-indigo-500/20', 'font-bold');
        }
        if (m) {
            m.classList.remove('bg-indigo-600', 'text-white', 'shadow-lg', 'shadow-indigo-500/20', 'font-bold');
            m.classList.add('bg-transparent', 'text-slate-400', 'font-medium');
        }
    }
    if (typeof updateBMIVisual === 'function') updateBMIVisual();
}

function selectGoal(goal) {
    document.getElementById('intake-primary-goal').value = goal;

    const healthCard = document.getElementById('goal-health');
    const raceCard = document.getElementById('goal-race');
    const openFlowCard = document.getElementById('goal-open_flow');

    if (healthCard) {
        healthCard.classList.remove('border-emerald-500', 'bg-emerald-900/50');
        healthCard.classList.add('border-slate-700', 'bg-slate-900');
    }
    if (raceCard) {
        raceCard.classList.remove('border-amber-500', 'bg-amber-900/50');
        raceCard.classList.add('border-slate-700', 'bg-slate-900');
    }
    if (openFlowCard) {
        openFlowCard.classList.remove('border-teal-500', 'bg-teal-900/50');
        openFlowCard.classList.add('border-slate-700', 'bg-slate-900');
    }

    const raceForm = document.getElementById('dynamic-form-race');
    const healthForm = document.getElementById('dynamic-form-health');
    const openFlowForm = document.getElementById('dynamic-form-open-flow');
    const strengthForm = document.getElementById('dynamic-form-strength');
    const titleWrap = document.getElementById('intake-title-wrap');
    const descWrap = document.getElementById('intake-goal-desc-wrap');
    const buildBtn = document.getElementById('btn-build-plan');

    if (raceForm) raceForm.classList.add('hidden');
    if (healthForm) healthForm.classList.add('hidden');
    if (openFlowForm) openFlowForm.classList.add('hidden');
    if (strengthForm) strengthForm.classList.add('hidden');
    if (titleWrap) titleWrap.classList.remove('hidden');
    if (descWrap) descWrap.classList.remove('hidden');

    const descBrandNew = document.getElementById('desc-brand_new');
    const descReturning = document.getElementById('desc-returning');
    const descIntermediate = document.getElementById('desc-intermediate');
    const descAdvanced = document.getElementById('desc-advanced');

    if (goal === 'health') {
        if (healthCard) {
            healthCard.classList.remove('border-slate-700', 'bg-slate-900');
            healthCard.classList.add('border-emerald-500', 'bg-emerald-900/50');
        }
        if (healthForm) healthForm.classList.remove('hidden');
        if (buildBtn) buildBtn.innerHTML = `<i class="fa-solid fa-wand-magic-sparkles"></i> Build My Plan`;
        updateHealthWeightCalculatorVisibility();

        if (descBrandNew) descBrandNew.innerText = "Starting fresh. Focusing on building a consistent habit and learning the basics.";
        if (descReturning) descReturning.innerText = "Returning to build consistency after time off.";
        if (descIntermediate) descIntermediate.innerText = "Occasionally active. Looking to build strength and improve overall health.";
        if (descAdvanced) descAdvanced.innerText = "Consistently active. Seeking a balanced, well-rounded fitness regimen.";

    } else if (goal === 'race') {
        if (raceCard) {
            raceCard.classList.remove('border-slate-700', 'bg-slate-900');
            raceCard.classList.add('border-amber-500', 'bg-amber-900/50');
        }
        if (raceForm) raceForm.classList.remove('hidden');
        if (strengthForm) strengthForm.classList.remove('hidden');
        if (buildBtn) buildBtn.innerHTML = `<i class="fa-solid fa-wand-magic-sparkles"></i> Build My Plan`;

        if (descBrandNew) descBrandNew.innerText = "Completely new to running. Needs to start with the fundamentals.";
        if (descReturning) descReturning.innerText = "Returning / refresh after a long break.";
        if (descIntermediate) descIntermediate.innerText = "Runs regularly, building endurance or speed.";
        if (descAdvanced) descAdvanced.innerText = "High mileage, training for specific time goals.";
    } else if (goal === 'open_flow') {
        if (openFlowCard) {
            openFlowCard.classList.remove('border-slate-700', 'bg-slate-900');
            openFlowCard.classList.add('border-teal-500', 'bg-teal-900/50');
        }
        if (openFlowForm) openFlowForm.classList.remove('hidden');
        if (strengthForm) strengthForm.classList.remove('hidden');
        if (descWrap) descWrap.classList.add('hidden');
        const titleInput = document.getElementById('intake-title');
        if (titleInput && !titleInput.value.trim()) titleInput.value = 'Open Flow';
        if (buildBtn) buildBtn.innerHTML = `<i class="fa-solid fa-infinity"></i> Launch Open Flow`;

        if (descBrandNew) descBrandNew.innerText = "Starting fresh at an easy, repeatable weekly rhythm.";
        if (descReturning) descReturning.innerText = "Rebuilding steady movement after time away.";
        if (descIntermediate) descIntermediate.innerText = "Maintaining & building fitness with balanced running and strength.";
        if (descAdvanced) descAdvanced.innerText = "Keeping a strong base and working on athletic secondary goals.";
    }
}

function syncHealthTargetWeightInput(val) {
    const step2Target = document.getElementById('intake-target-weight');
    if (step2Target) step2Target.value = val;
    if (val && document.getElementById('intake-track-weight')?.value !== 'on') {
        toggleWeightTracking(true);
    }
}
window.syncHealthTargetWeightInput = syncHealthTargetWeightInput;

function updateHealthWeightCalculatorVisibility() {
    const step2Tw = document.getElementById('intake-target-weight')?.value || '';
    const step3Tw = document.getElementById('intake-health-target-weight');
    if (step3Tw && !step3Tw.value && step2Tw) {
        step3Tw.value = step2Tw;
    }
}
window.updateHealthWeightCalculatorVisibility = updateHealthWeightCalculatorVisibility;

async function proposeHealthWeightGoals() {
    const weightVal = parseFloat(document.getElementById('intake-weight')?.value);
    const ft = parseInt(document.getElementById('intake-height-ft')?.value) || 0;
    const inch = parseInt(document.getElementById('intake-height-in')?.value) || 0;
    const heightInches = (ft * 12) + inch;
    const targetDate = (document.getElementById('intake-health-target-date')?.value || '').trim();
    const fitness = document.getElementById('intake-fitness-level')?.value || 'intermediate';
    const daysAvailable = parseInt(document.getElementById('intake-days-available')?.value) || 4;
    const minsAvailable = parseInt(document.getElementById('intake-mins-available')?.value || document.getElementById('intake-workout-length')?.value) || 45;
    const birthYearVal = parseInt(document.getElementById('intake-birthyear')?.value);
    const ageVal = isNaN(birthYearVal) ? null : (new Date().getFullYear() - birthYearVal);
    const sexVal = document.getElementById('intake-sex')?.value || null;
    const whyVal = (document.getElementById('intake-why')?.value || '').trim();
    const notesVal = [
        document.getElementById('intake-general')?.value?.trim(),
        document.getElementById('intake-goals')?.value?.trim(),
        document.getElementById('intake-limitations')?.value?.trim()
    ].filter(Boolean).join(' | ');

    if (!weightVal || isNaN(weightVal)) {
        alert('Please enter your Current Weight in Step 2 (Body) first so Coach can calculate safe weight tiers.');
        return;
    }
    if (!targetDate) {
        alert('Please choose a Target Milestone Date first so Coach can calculate safe weekly tiers.');
        return;
    }

    const spinner = document.getElementById('weight-goal-spinner');
    const btn = document.getElementById('btn-propose-weight-goals');
    if (spinner) { spinner.classList.remove('fa-hexagon-nodes-bolt'); spinner.classList.add('fa-spinner', 'fa-spin'); }
    if (btn) btn.disabled = true;

    try {
        const proposeFn = firebase.functions().httpsCallable('proposeWeightGoals');
        const result = await proposeFn({
            age: ageVal,
            weight: weightVal,
            heightInches: heightInches > 0 ? heightInches : null,
            sex: sexVal,
            fitnessLevel: fitness,
            targetDate: targetDate,
            daysAvailable: daysAvailable,
            desiredWorkoutLength: minsAvailable,
            notes: notesVal,
            why: whyVal
        });

        const container = document.getElementById('health-weight-proposals');
        if (container && result?.data && Array.isArray(result.data.tiers) && result.data.tiers.length > 0) {
            const tierColors = [
                'border-emerald-500/40 text-emerald-300',
                'border-teal-500/40 text-teal-300',
                'border-amber-500/40 text-amber-300',
                'border-fuchsia-500/40 text-fuchsia-300'
            ];
            container.innerHTML = result.data.tiers.slice(0, 4).map((t, idx) => {
                const colorCls = tierColors[idx] || tierColors[1];
                const deltaStr = t.deltaLbs === 0 ? 'Maintain' : `${t.deltaLbs > 0 ? '+' : ''}${t.deltaLbs} lbs`;
                const safeRat = (t.rationale || '').replace(/"/g, '&quot;').replace(/</g, '&lt;');
                return `
                    <button type="button" onclick="selectProposedWeightTier(${t.targetWeight}, this)"
                        class="weight-tier-card text-left cursor-pointer border border-slate-700 bg-slate-900 hover:bg-slate-800 p-2.5 rounded-xl transition-all flex flex-col justify-between gap-1"
                        title="${safeRat}">
                        <span class="text-[9px] uppercase font-black tracking-wider text-slate-400">${t.tier || 'Tier ' + (idx + 1)}</span>
                        <span class="font-mono font-black text-base ${colorCls.split(' ')[1]}">${t.targetWeight} <span class="text-[10px] font-bold">lbs</span></span>
                        <span class="text-[10px] font-bold text-slate-300">${deltaStr} • ${t.weeklyRate || ''}</span>
                        <span class="text-[9px] text-slate-500 leading-tight line-clamp-2">${safeRat}</span>
                    </button>
                `;
            }).join('');
            container.classList.remove('hidden');
        }
    } catch (err) {
        console.error('proposeWeightGoals failed:', err);
        alert('Could not propose target weights right now: ' + (err.message || 'Unknown error'));
    } finally {
        if (spinner) { spinner.classList.remove('fa-spinner', 'fa-spin'); spinner.classList.add('fa-hexagon-nodes-bolt'); }
        if (btn) btn.disabled = false;
    }
}
window.proposeHealthWeightGoals = proposeHealthWeightGoals;

function selectProposedWeightTier(targetWeight, btnEl) {
    const step3Input = document.getElementById('intake-health-target-weight');
    const step2Input = document.getElementById('intake-target-weight');
    if (step3Input) step3Input.value = targetWeight;
    if (step2Input) step2Input.value = targetWeight;
    if (document.getElementById('intake-track-weight')?.value !== 'on') {
        toggleWeightTracking(true);
    }
    document.querySelectorAll('.weight-tier-card').forEach(el => {
        el.classList.remove('ring-2', 'ring-emerald-400', 'border-emerald-400', 'bg-emerald-950/30');
    });
    if (btnEl) {
        btnEl.classList.add('ring-2', 'ring-emerald-400', 'border-emerald-400', 'bg-emerald-950/30');
    }
}
window.selectProposedWeightTier = selectProposedWeightTier;


async function getGoalPaces() {
    const fitness = document.getElementById('intake-fitness-level').value;
    const targetDistance = document.getElementById('intake-target-distance').value;
    const targetDate = document.getElementById('intake-date').value;
    const currentPace = document.getElementById('intake-current-pace').value;
    const daysAvailable = document.getElementById('intake-days-available').value;
    const generalStr = document.getElementById('intake-general').value.trim();
    const goalsStr = document.getElementById('intake-goals').value.trim();
    const limStr = document.getElementById('intake-limitations').value.trim();

    let combinedNotes = "";
    if (generalStr) combinedNotes += `General: ${generalStr}\n`;
    if (goalsStr) combinedNotes += `Goals: ${goalsStr}\n`;
    if (limStr) combinedNotes += `Limitations: ${limStr}\n`;
    const notes = combinedNotes.trim();
    const why = document.getElementById('intake-why').value;

    if (!fitness || !targetDate || !currentPace) {
        alert("Please fill out Fitness Level, Target Date, and Current Pace first.");
        return;
    }

    const btnIcon = document.getElementById('goal-pace-spinner');
    btnIcon.classList.remove('fa-wand-magic-sparkles');
    btnIcon.classList.add('fa-spinner', 'fa-spin');

    try {
        const proposeGoalPaces = firebase.functions().httpsCallable('proposeGoalPaces');

        let birthYearVal = parseInt(document.getElementById('intake-birthyear').value);
        let ageVal = isNaN(birthYearVal) ? null : new Date().getFullYear() - birthYearVal;

        const result = await proposeGoalPaces({
            age: ageVal,
            weight: document.getElementById('intake-weight').value || null,
            sex: document.getElementById('intake-sex').value || null,
            fitnessLevel: fitness,
            targetDistance: targetDistance,
            targetDate: targetDate,
            currentPace: currentPace,
            daysAvailable: daysAvailable,
            notes: notes,
            why: why
        });

        const container = document.getElementById('goal-pace-proposals');
        container.innerHTML = '';

        if (result.data && result.data.paces) {
            const tiers = ['Elite', 'Aggressive', 'Progressive', 'Consistent'];
            const colors = ['border-fuchsia-500 text-fuchsia-400', 'border-red-500 text-red-400', 'border-amber-500 text-amber-400', 'border-emerald-500 text-emerald-400'];

            tiers.forEach((tier, i) => {
                const pace = result.data.paces[tier] || 'N/A';
                container.innerHTML += `
                            <div onclick="document.getElementById('intake-goal-pace').value = '${pace}'" class="cursor-pointer border border-slate-700 bg-slate-900 hover:bg-slate-800 p-2 rounded-xl text-center transition-all">
                                <div class="text-[10px] uppercase font-bold text-slate-500">${tier}</div>
                                <div class="font-bold text-sm ${colors[i].split(' ')[1]} mt-0.5">${pace}</div>
                            </div>
                        `;
            });
            container.classList.remove('hidden');
        }
    } catch (err) {
        console.error(err);
        alert('Error proposing paces');
    }

    btnIcon.classList.remove('fa-spinner', 'fa-spin');
    btnIcon.classList.add('fa-wand-magic-sparkles');
}

async function submitOnboardingForm() {
    const intakeAthleteId = document.getElementById('intake-athlete-id').value.trim();
    const title = document.getElementById('intake-title').value.trim();
    const why = document.getElementById('intake-why').value.trim();
    const goalDescStr = (document.getElementById('intake-goal-desc')?.value || '').trim();
    const generalStr = document.getElementById('intake-general').value.trim();
    const goalsStr = document.getElementById('intake-goals').value.trim();
    const limitationsStr = document.getElementById('intake-limitations').value.trim();

    const fitnessLevel = document.getElementById('intake-fitness-level')?.value || 'intermediate';
    const primaryGoal = document.getElementById('intake-primary-goal')?.value || 'race';
    const daysAvailable = parseInt(document.getElementById('intake-days-available')?.value) || 4;
    const minsAvailable = parseInt(document.getElementById('intake-mins-available')?.value || document.getElementById('intake-workout-length')?.value) || 45;
    const strength = document.getElementById('intake-strength')?.value || 'runner_specific';
    const isOpenFlowGoal = primaryGoal === 'open_flow';
    const resolvedTitle = title || (isOpenFlowGoal ? 'Open Flow' : '');

    const combinedGoalNotes = [goalDescStr, goalsStr].filter(Boolean).join(' — ');
    let notesParts = [];
    if (generalStr) notesParts.push(`General: ${generalStr}`);
    if (combinedGoalNotes) notesParts.push(`Goals: ${combinedGoalNotes}`);
    if (limitationsStr) notesParts.push(`Limitations: ${limitationsStr}`);
    const notes = notesParts.join(" | ");

    const birthYear = parseInt(document.getElementById('intake-birthyear').value);
    const currentYear = new Date().getFullYear();
    const age = birthYear ? (currentYear - birthYear) : null;
    const trackWeight = document.getElementById('intake-track-weight')?.value === 'on';
    const rawWeight = document.getElementById('intake-weight').value;
    const sex = document.getElementById('intake-sex').value;
    const ft = parseInt(document.getElementById('intake-height-ft').value) || 0;
    const inch = parseInt(document.getElementById('intake-height-in').value) || 0;
    const heightInches = (ft * 12) + inch;

    let weight = rawWeight ? parseFloat(rawWeight) : null;
    if (!trackWeight) weight = null;
    let targetWeight = null;

    const healthStep3Tw = (document.getElementById('intake-health-target-weight')?.value || '').trim();
    const step2Tw = (document.getElementById('intake-target-weight')?.value || '').trim();
    const chosenTwRaw = (primaryGoal === 'health' && healthStep3Tw) ? healthStep3Tw : step2Tw;

    if (chosenTwRaw && !isNaN(parseFloat(chosenTwRaw))) {
        const parsedTw = parseFloat(chosenTwRaw);
        const minSafeTw = heightInches > 0 ? Math.ceil((18.5 * heightInches * heightInches) / 703) : 80;
        if (parsedTw >= minSafeTw) {
            targetWeight = parsedTw;
            if (!weight && rawWeight) weight = parseFloat(rawWeight);
        }
    }

    const equipmentList = Array.from(window.selectedEquipment);

    let trainingFocusRatio = "auto";
    if (fitnessLevel !== 'brand_new' && fitnessLevel !== 'returning') {
        const sliderVal = document.getElementById('intake-training-focus')?.value;
        if (sliderVal) trainingFocusRatio = parseInt(sliderVal);
    }

    if (!intakeAthleteId) {
        alert("Please specify a unique Athlete ID.");
        return;
    }

    const cleanId = intakeAthleteId.replace(/[^a-zA-Z0-9_]/g, '').trim();
    if (!cleanId) {
        alert("Athlete ID must contain alphanumeric characters or underscores.");
        return;
    }

    if (!age || !fitnessLevel || !primaryGoal || !daysAvailable || !resolvedTitle) {
        alert("Please fill out all required base fields (Age, Fitness, Goal, Days, Title).");
        return;
    }
    if (trackWeight && !weight) {
        alert("Please enter your current weight.");
        return;
    }

    // Collect dynamic fields
    let dynamicData = {};
    let activeAdjustedGoal = "10:00"; // fallback

    if (primaryGoal === 'race') {
        const raceZipVal = (document.getElementById('intake-race-zip')?.value || "").trim();
        const raceTimeVal = (document.getElementById('intake-race-time')?.value || "08:00").trim();
        dynamicData = {
            targetDistance: document.getElementById('intake-target-distance').value,
            targetDate: document.getElementById('intake-date').value,
            currentPace: document.getElementById('intake-current-pace').value,
            goalPace: document.getElementById('intake-goal-pace').value,
            raceZipCode: raceZipVal || null,
            raceStartTime: raceTimeVal || "08:00"
        };
        if (!dynamicData.targetDate) {
            alert("Please select a target date for your race goal.");
            return;
        }
        activeAdjustedGoal = dynamicData.goalPace || dynamicData.currentPace || "10:00";
    } else if (primaryGoal === 'health') {
        const healthTargetDateVal = (document.getElementById('intake-health-target-date')?.value || "").trim();
        dynamicData = {
            targetDate: healthTargetDateVal || null,
            targetWeight: targetWeight || null
        };
    } else if (primaryGoal === 'open_flow') {
        dynamicData = {};
    }

    showAutopilotLoader();

    const userDocRef = db.collection("users").doc(cleanId);
    userId = cleanId;
    localStorage.setItem('yf_active_profile', userId);

    const todayStr = typeof formatLocalDateYYYYMMDD === 'function'
        ? formatLocalDateYYYYMMDD(typeof getAppNow === 'function' ? getAppNow() : new Date())
        : new Date().toISOString().split('T')[0];
    const newJourneyId = isOpenFlowGoal
        ? `open_${todayStr.replace(/-/g, '')}_${Math.random().toString(36).slice(2, 7)}`
        : generateJourneyId(todayStr);

    let coachJourneyComments = isOpenFlowGoal
        ? `Welcome to Open Flow — rolling weekly sessions tailored to your Why, ability (${fitnessLevel}), and ${daysAvailable} days/week schedule.`
        : `Welcome to your training plan. Your goal is set to ${primaryGoal.toUpperCase()}. We have tailored your first Flow to your fitness level (${fitnessLevel}).`;

    const computedBmi = (weight && heightInches > 0)
        ? parseFloat(((weight / (heightInches * heightInches)) * 703).toFixed(1))
        : null;
    const newBmiPoint = (weight && !isNaN(weight))
        ? { date: new Date().toISOString(), weight: weight, bmi: computedBmi }
        : null;
    const existingBmiHistory = (isRestartingJourney && userProfileData && Array.isArray(userProfileData.bmiHistory))
        ? userProfileData.bmiHistory
        : [];
    const preservedBmiHistory = newBmiPoint
        ? [...existingBmiHistory, newBmiPoint]
        : existingBmiHistory;

    const existingBaselinePace = (isRestartingJourney && userProfileData && (userProfileData.currentEstimated5k || userProfileData.baseline5k))
        ? (userProfileData.currentEstimated5k || userProfileData.baseline5k)
        : "10:00";

    const profilePayload = {
        currentJourneyId: newJourneyId,
        activeAdjustedGoal: primaryGoal === 'race' ? activeAdjustedGoal : existingBaselinePace,
        userBaselineNotes: notes,
        chronicLimitations: limitationsStr || null,
        title: resolvedTitle,
        why: why,
        desiredWorkoutLength: minsAvailable,
        journeyTitle: resolvedTitle,
        journeyDescription: isOpenFlowGoal ? 'Rolling weekly Flows tailored to your Athlete Why and schedule.' : (goalDescStr || goalsStr || null),
        whyMotivation: why,
        journeyStartDate: todayStr,
        startingWeight: weight,
        targetDate: dynamicData.targetDate || null,
        raceZipCode: dynamicData.raceZipCode || null,
        raceStartTime: dynamicData.raceStartTime || "08:00",
        blocksCompletedInPhase: 0,
        ...(isOpenFlowGoal ? { openFlowBlocksCompleted: 0, macrocyclePlan: [] } : {}),
        birthYear: birthYear,
        age: age,
        weight: weight,
        heightInches: heightInches > 0 ? heightInches : null,
        sex: sex,
        fitnessLevel: fitnessLevel,
        primaryGoal: primaryGoal,
        dynamicGoalData: dynamicData,
        trainingFocusRatio: trainingFocusRatio,
        daysAvailable: daysAvailable,
        targetWeight: targetWeight,
        includeStrength: strength !== 'none',
        strengthType: strength,
        equipmentList: equipmentList,
        baseline5k: dynamicData.currentPace || existingBaselinePace,
        currentEstimated5k: dynamicData.currentPace || existingBaselinePace,
        paceHistory: [
            { phase: 1, pace: dynamicData.currentPace || existingBaselinePace, date: todayStr, label: "Start", index: 0, journeyId: newJourneyId }
        ],
        bmiHistory: preservedBmiHistory,
        medicalAcknowledge: true,
        journeyComments: coachJourneyComments,
        currentPhaseIndex: 1,
        journeyStatus: isOpenFlowGoal ? "open_flow" : "pending_review"
    };

    let restartPreviousGoalContext = null;
    if (!isOpenFlowGoal) {
        try {
            const ticker = document.getElementById('autopilot-loading-ticker');
            if (ticker) ticker.innerText = "Designing macrocycle roadmap...";
            const generateMacrocyclePlan = firebase.functions().httpsCallable('generateMacrocyclePlan');
            const cleanProfilePayload = JSON.parse(JSON.stringify(profilePayload));
            if (userProfileData?.secondaryGoal) cleanProfilePayload.secondaryGoal = userProfileData.secondaryGoal;
            if (typeof buildCoachMemoryPayloadForAI === 'function') {
                cleanProfilePayload.coachMemory = buildCoachMemoryPayloadForAI(userProfileData || profilePayload);
            }
            if (isRestartingJourney && userProfileData) {
                const pastList = Array.isArray(userProfileData.historicalJourneys) ? userProfileData.historicalJourneys : [];
                const lastPast = pastList.length > 0 ? pastList[pastList.length - 1] : null;
                const lastRace = userProfileData.lastLoggedRaceResult || null;
                const debrief = (lastRace && lastRace.raceDebrief) || (lastPast && lastPast.raceDebrief) || null;
                restartPreviousGoalContext = {
                    journeyId: (lastPast && lastPast.journeyId) || userProfileData.currentJourneyId || null,
                    journeyTitle: (lastPast && lastPast.journeyTitle) || userProfileData.journeyTitle || null,
                    raceDistanceLabel: (lastRace && lastRace.raceDistanceLabel) || (lastPast && lastPast.raceDistanceLabel) || null,
                    baselinePace: (lastPast && lastPast.baselinePace) || userProfileData.baseline5k || null,
                    endingPace: (lastRace && lastRace.pace) || (lastPast && lastPast.endingPace) || userProfileData.currentEstimated5k || null,
                    raceFinishTime: (lastRace && lastRace.finishTimeFormatted) || (lastPast && lastPast.raceFinishTime) || null,
                    weatherSummary: (lastRace && lastRace.weatherSnapshot && lastRace.weatherSnapshot.summaryText) || (lastPast && lastPast.raceWeatherSummary) || null,
                    debriefHeadline: debrief ? debrief.headline : null,
                    forNextTime: debrief && Array.isArray(debrief.forNextTime) ? debrief.forNextTime : [],
                    nextGoalFocus: debrief ? debrief.nextGoalFocus : null,
                    raceMemory: (lastPast && lastPast.raceMemory) || null
                };
                cleanProfilePayload.previousGoalContext = restartPreviousGoalContext;
            }
            const planResult = await generateMacrocyclePlan({ profile: cleanProfilePayload });
            const reviewBadgeEl = document.getElementById('review-target-weight-badge');
            const reviewInputEl = document.getElementById('review-target-weight-input');
            const reviewValEl = document.getElementById('review-target-weight-val');
            if (reviewBadgeEl) {
                if (targetWeight) {
                    reviewBadgeEl.classList.remove('hidden');
                    if (reviewInputEl) reviewInputEl.value = targetWeight;
                    if (reviewValEl) reviewValEl.innerText = targetWeight;
                } else {
                    reviewBadgeEl.classList.add('hidden');
                }
            }

            if (planResult.data && Array.isArray(planResult.data.macrocyclePlan) && planResult.data.macrocyclePlan.length > 0) {
                profilePayload.macrocyclePlan = planResult.data.macrocyclePlan.map((stage, idx) => ({
                    ...stage,
                    phase: stage.phase || (idx + 1),
                    description: stage.description || stage.detailedDescription || stage.simpleDescription || ''
                }));
                profilePayload.overarchingTheme = planResult.data.overarchingTheme || "Your Training Goal";
                if (Array.isArray(planResult.data.processGoals)) profilePayload.processGoals = planResult.data.processGoals;
                if (Array.isArray(planResult.data.letsBeReal)) profilePayload.letsBeReal = planResult.data.letsBeReal;
            } else {
                throw new Error("Invalid format");
            }
        } catch (err) {
            console.warn("Failed to generate AI macrocycle, falling back to default.", err);
            profilePayload.macrocyclePlan = [
                { phase: 1, theme: "Foundation & Consistency", description: "Building steady weekly rhythm and aerobic foundations.", simpleDescription: "Building steady weekly rhythm.", detailedDescription: "Building steady weekly rhythm and aerobic foundations.", expectedDurationWeeks: 4 },
                { phase: 2, theme: "Progressive Build", description: "Expanding steady endurance, strength, and sustainable intensity.", simpleDescription: "Expanding volume and strength.", detailedDescription: "Expanding steady endurance, strength, and sustainable intensity.", expectedDurationWeeks: 4 },
                { phase: 3, theme: "Peak & Finish Strong", description: "Sharpening capacity and arriving fresh for your target.", simpleDescription: "Sharpening for your target.", detailedDescription: "Sharpening capacity and arriving fresh for your target.", expectedDurationWeeks: 4 }
            ];
            profilePayload.overarchingTheme = "Your Training Goal";
        }
    }

    if (parsedIntakeWorkout) {
        profilePayload.parsedBaselineWorkout = parsedIntakeWorkout;
    }

    try {
        const prevJourneyId = (isRestartingJourney && userProfileData) ? (userProfileData.currentJourneyId || null) : null;
        if (isRestartingJourney) {
            // Create archive object from previous goal unless it was Open Flow or already archived
            const wasOpenFlow = userProfileData && (userProfileData.journeyStatus === 'open_flow' || userProfileData.primaryGoal === 'open_flow');
            const existingHistory = Array.isArray(userProfileData?.historicalJourneys) ? userProfileData.historicalJourneys : [];
            const alreadyArchived = existingHistory.some(h =>
                (prevJourneyId && h.journeyId === prevJourneyId) ||
                (h.journeyStartDate === (userProfileData?.journeyStartDate || null) && h.journeyTitle === (userProfileData?.journeyTitle || null))
            );
            if (userProfileData && !wasOpenFlow && userProfileData.journeyStatus !== 'completed' && userProfileData.journeyStatus !== 'recovery_lap' && !alreadyArchived) {
                const archiveObject = {
                    journeyId: prevJourneyId,
                    journeyStartDate: userProfileData.journeyStartDate || null,
                    journeyEndDate: new Date().toISOString(),
                    journeyTitle: userProfileData.journeyTitle || null,
                    why: userProfileData.whyMotivation || userProfileData.why || null,
                    primaryGoal: userProfileData.primaryGoal || null,
                    startingWeight: userProfileData.startingWeight || userProfileData.weight || null,
                    endingWeight: weight,
                    baselinePace: userProfileData.baseline5k || null,
                    endingPace: userProfileData.currentEstimated5k || activeAdjustedGoal || null,
                    paceHistory: Array.isArray(userProfileData.paceHistory) ? userProfileData.paceHistory : []
                };
                profilePayload.historicalJourneys = firebase.firestore.FieldValue.arrayUnion(archiveObject);
            }
            // Clear stale previous-goal state from root doc (all preserved in historicalJourneys & history/)
            profilePayload.lastLoggedRaceResult = firebase.firestore.FieldValue.delete();
            profilePayload.raceSkippedForCurrentJourney = firebase.firestore.FieldValue.delete();
            profilePayload.victoryLapTotalWeeks = firebase.firestore.FieldValue.delete();
            profilePayload.victoryLapCurrentWeek = firebase.firestore.FieldValue.delete();
            profilePayload.raceWeekPlaybook = firebase.firestore.FieldValue.delete();
            profilePayload.raceWeekChecklistState = firebase.firestore.FieldValue.delete();
            profilePayload.raceDayChecklistState = firebase.firestore.FieldValue.delete();
            profilePayload.emergencyOverrideNotes = firebase.firestore.FieldValue.delete();
            profilePayload.gatewayOverrideNotes = firebase.firestore.FieldValue.delete();

            await userDocRef.update(profilePayload);
            const batchArchive = db.batch();
            const activePhaseSnapshot = await userDocRef.collection("active_phase").get();
            activePhaseSnapshot.forEach(doc => {
                const w = doc.data();
                if (w.completed) {
                    const archivedDoc = (!w.journeyId && prevJourneyId) ? { ...w, journeyId: prevJourneyId } : w;
                    batchArchive.set(userDocRef.collection("history").doc(w.id), archivedDoc);
                }
                batchArchive.delete(userDocRef.collection("active_phase").doc(w.id));
            });
            await batchArchive.commit();
        } else {
            await userDocRef.set(profilePayload);
        }

        let p1Workouts = [];
        try {
            const ticker = document.getElementById('autopilot-loading-ticker');
            if (ticker) ticker.innerText = isOpenFlowGoal ? "Designing your first Open Flow..." : "Designing your first Flow...";
            const generateWorkoutBlock = firebase.functions().httpsCallable('generateWorkoutBlock');

            let blockProfile = JSON.parse(JSON.stringify(profilePayload));
            if (userProfileData?.secondaryGoal) blockProfile.secondaryGoal = userProfileData.secondaryGoal;
            if (Array.isArray(userProfileData?.recurringAnchors)) blockProfile.recurringAnchors = userProfileData.recurringAnchors;
            if (typeof buildCoachMemoryPayloadForAI === 'function') {
                blockProfile.coachMemory = buildCoachMemoryPayloadForAI(userProfileData || profilePayload);
            }
            let blockHistory = [];
            let blockMetrics = null;

            if (isRestartingJourney && typeof buildEliteCoachPayload === 'function') {
                const prevBits = [];
                if (restartPreviousGoalContext?.journeyTitle) prevBits.push(`Previous goal: "${restartPreviousGoalContext.journeyTitle}"`);
                if (restartPreviousGoalContext?.raceFinishTime) prevBits.push(`Last race: ${restartPreviousGoalContext.raceDistanceLabel || 'Race'} in ${restartPreviousGoalContext.raceFinishTime} (${restartPreviousGoalContext.endingPace || ''}/mi)`);
                if (restartPreviousGoalContext?.raceMemory) prevBits.push(`Reflection: "${restartPreviousGoalContext.raceMemory}"`);
                const transitionNote = isOpenFlowGoal
                    ? `Starting Open Flow. Review recent workout history dates and keep a sustainable weekly rhythm.`
                    : `New Goal Week 1 launch. ${prevBits.join(' • ')}. Review recent workout history dates and ease Week 1 back in safely if the athlete took a break since their last activity.`;
                const eliteCtx = await buildEliteCoachPayload(userDocRef, [], blockProfile, transitionNote);
                blockProfile = eliteCtx.cleanProfile;
                if (restartPreviousGoalContext) blockProfile.previousGoalContext = restartPreviousGoalContext;
                blockHistory = eliteCtx.cleanHistory || [];
                blockMetrics = eliteCtx.trainingMetrics || null;
            }

            const nowApp = typeof getAppNow === 'function' ? getAppNow() : new Date();
            const scheduledAnchors = typeof projectAnchorsForBlock === 'function'
                ? projectAnchorsForBlock(blockProfile.recurringAnchors || [], nowApp, 7, [])
                : [];

            const aiResult = await generateWorkoutBlock({
                phaseIndex: 1,
                profile: blockProfile,
                history: blockHistory,
                isOpenFlow: isOpenFlowGoal,
                openFlowFocus: isOpenFlowGoal ? 'balanced' : null,
                scheduledAnchors: scheduledAnchors,
                ...(blockMetrics ? { trainingMetrics: blockMetrics } : {})
            });
            p1Workouts = aiResult.data.workouts || getPhase1DefaultWorkouts();
            const strengthGuides = aiResult.data.strengthGuides || [];
            let updatePayload = {};
            if (strengthGuides.length > 0) {
                updatePayload.currentStrengthGuides = strengthGuides;
                updatePayload.simpleStrengthGuides = firebase.firestore.FieldValue.delete();
                const simpleToggle = document.getElementById('simple-mode-toggle');
                if (simpleToggle) simpleToggle.checked = false;
            }

            if (Object.keys(updatePayload).length > 0) {
                await userDocRef.update(updatePayload);
            }
        } catch (error) {
            console.error("Failed to generate AI initial workouts, falling back to defaults.", error);
            p1Workouts = getPhase1DefaultWorkouts();
        }

        const batch = db.batch();
        p1Workouts.forEach((w) => {
            const stamped = { ...w, journeyId: newJourneyId, isOpenFlow: isOpenFlowGoal };
            batch.set(userDocRef.collection("active_phase").doc(w.id), stamped);
        });
        await batch.commit();
        isRestartingJourney = false;

        setTimeout(() => {
            hideAutopilotLoader();
            setupProfileSync(userId);
        }, 3000);
    } catch (err) {
        console.error("Onboarding setup failure: ", err);
        hideAutopilotLoader();
        alert("Firestore error seeding plan.");
    }
}

// 3. Render checklist UI to Flat JIT Layout
