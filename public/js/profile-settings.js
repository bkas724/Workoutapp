function openProfileModal() {
            if (userProfileData) {
                const byEl = document.getElementById('modal-birthyear');
                if (byEl) {
                    if (userProfileData.birthYear) byEl.value = userProfileData.birthYear;
                    else if (userProfileData.age) byEl.value = new Date().getFullYear() - userProfileData.age;
                    else byEl.value = "";
                }
                const wEl = document.getElementById('modal-weight');
                if (wEl) wEl.value = userProfileData.weight || "";
                const twEl = document.getElementById('modal-target-weight');
                if (twEl) twEl.value = userProfileData.targetWeight || "";
                const sexEl = document.getElementById('modal-sex');
                if (sexEl) sexEl.value = userProfileData.sex || "male";
                const ftEl = document.getElementById('modal-height-ft');
                const inEl = document.getElementById('modal-height-in');
                if (ftEl && inEl) {
                    if (userProfileData.heightInches) {
                        ftEl.value = Math.floor(userProfileData.heightInches / 12);
                        inEl.value = userProfileData.heightInches % 12;
                    } else {
                        ftEl.value = "";
                        inEl.value = "";
                    }
                }
                const lenEl = document.getElementById('modal-workout-length');
                if (lenEl) lenEl.value = userProfileData.desiredWorkoutLength || 45;
                const daysEl = document.getElementById('modal-days-available');
                if (daysEl) daysEl.value = userProfileData.daysAvailable || 4;
                const strEl = document.getElementById('modal-include-strength');
                if (strEl) strEl.value = userProfileData.strengthType || "runner_specific";
                const whyEl = document.getElementById('modal-why-notes');
                if (whyEl) whyEl.value = userProfileData.why || "";
                const modalBaselineEl = document.getElementById('modal-baseline-notes');
                if (modalBaselineEl) modalBaselineEl.value = userProfileData.userBaselineNotes || "";

                let chronic = userProfileData.chronicLimitations || "";
                if (chronic === (userProfileData.userBaselineNotes || "")) {
                    chronic = "";
                }
                const modalChronicEl = document.getElementById('modal-chronic-limitations');
                if (modalChronicEl) modalChronicEl.value = chronic;
                const modalAcuteEl = document.getElementById('modal-acute-injuries');
                if (modalAcuteEl) modalAcuteEl.value = userProfileData.acuteInjuries || "";

                if (document.getElementById('modal-equipment-bubbles')) {
                    const hwChecked = userProfileData.equipmentList || [];
                    window.selectedEquipment = new Set(hwChecked);
                    if (window.renderBubbles) window.renderBubbles('modal-equipment-bubbles');
                }

                modalGPXCleared = false;
                tempModalGPXData = null;

                const notifToggle = document.getElementById('modal-weight-notifications-toggle');
                if (notifToggle) {
                    notifToggle.checked = !!(userProfileData && userProfileData.notificationsEnabled);
                }

                const pmToggle = document.getElementById('modal-prescriptive-meals-toggle');
                const dietaryNotesEl = document.getElementById('modal-dietary-notes');
                if (pmToggle) {
                    const isChecked = !!(userProfileData && userProfileData.prescriptiveMeals);
                    pmToggle.checked = isChecked;
                    if (typeof window.toggleDietaryNotes === 'function') window.toggleDietaryNotes(isChecked);
                }
                if (dietaryNotesEl) {
                    dietaryNotesEl.value = (userProfileData && userProfileData.dietaryPreferences) || "";
                }
            }
            const modal = document.getElementById('profile-edit-modal');
            if (modal) modal.classList.remove('hidden');
        }

function closeProfileModal() {
            const modal = document.getElementById('profile-edit-modal');
            if (modal) modal.classList.add('hidden');
        }

function saveProfileModal() {
            const ftEl = document.getElementById('modal-height-ft');
            const inEl = document.getElementById('modal-height-in');
            const ftVal = ftEl ? (parseInt(ftEl.value) || 0) : 0;
            const inVal = inEl ? (parseInt(inEl.value) || 0) : 0;
            const heightInchesVal = (ftEl || inEl) && ((ftVal * 12) + inVal > 0) ? (ftVal * 12) + inVal : null;

            const lenEl = document.getElementById('modal-workout-length');
            const weightEl = document.getElementById('modal-weight');
            const targetWeightEl = document.getElementById('modal-target-weight');
            const daysEl = document.getElementById('modal-days-available');
            const strengthEl = document.getElementById('modal-include-strength');
            const whyEl = document.getElementById('modal-why-notes');
            const baselineEl = document.getElementById('modal-baseline-notes');
            const chronicEl = document.getElementById('modal-chronic-limitations');
            const acuteEl = document.getElementById('modal-acute-injuries');
            const notifToggle = document.getElementById('modal-weight-notifications-toggle');
            const pmToggle = document.getElementById('modal-prescriptive-meals-toggle');
            const dietaryNotesEl = document.getElementById('modal-dietary-notes');

            const notificationsEnabledVal = notifToggle ? notifToggle.checked : Boolean(userProfileData?.notificationsEnabled);

            if (db && userId) {
                const updates = {
                    notificationsEnabled: notificationsEnabledVal
                };
                if (ftEl || inEl) updates.heightInches = heightInchesVal;
                if (lenEl) updates.desiredWorkoutLength = parseInt(lenEl.value) || 45;
                if (weightEl) updates.weight = parseFloat(weightEl.value) || null;
                if (targetWeightEl && parseFloat(targetWeightEl.value)) updates.targetWeight = parseFloat(targetWeightEl.value);
                if (daysEl) updates.daysAvailable = parseInt(daysEl.value) || 4;
                if (strengthEl) {
                    updates.includeStrength = strengthEl.value !== 'none';
                    updates.strengthType = strengthEl.value;
                }
                if (whyEl) updates.why = whyEl.value.trim();
                if (baselineEl) updates.userBaselineNotes = baselineEl.value.trim();
                if (chronicEl) updates.chronicLimitations = chronicEl.value.trim();
                if (acuteEl) updates.acuteInjuries = acuteEl.value.trim();
                if (document.getElementById('modal-equipment-bubbles') && window.selectedEquipment) {
                    updates.equipmentList = Array.from(window.selectedEquipment);
                }
                if (pmToggle) updates.prescriptiveMeals = pmToggle.checked;
                if (dietaryNotesEl) updates.dietaryPreferences = dietaryNotesEl.value.trim();

                if (userProfileData) {
                    Object.assign(userProfileData, updates);
                }
                if (typeof checkWeightReminderBanner === 'function') checkWeightReminderBanner(userProfileData);

                db.collection("users").doc(userId).update(updates).then(() => {
                    console.log("Account preferences updated successfully in Firestore.");
                    if (typeof calculateTargetPaces === 'function') calculateTargetPaces();
                    closeProfileModal();
                }).catch(err => {
                    console.error("Failed to update profile constraints:", err);
                    alert("Error saving updates to Firestore.");
                });
            } else {
                closeProfileModal();
            }
        }

// =========================================================================
// SLICE 4.2: DEDICATED FUELING & MEAL PREFERENCES MINI-MODAL
// =========================================================================
function openFuelingPrefsModal() {
            const p = typeof userProfileData !== 'undefined' ? userProfileData : null;
            const toggle = document.getElementById('fuel-modal-prescriptive-toggle');
            const notes = document.getElementById('fuel-modal-dietary-notes');
            const isChecked = Boolean(p && p.prescriptiveMeals);
            if (toggle) toggle.checked = isChecked;
            if (notes) notes.value = (p && p.dietaryPreferences) || '';
            toggleFuelingModalNotes(isChecked);
            const modal = document.getElementById('fueling-prefs-modal');
            if (modal) modal.classList.remove('hidden');
        }
window.openFuelingPrefsModal = openFuelingPrefsModal;

function closeFuelingPrefsModal() {
            const modal = document.getElementById('fueling-prefs-modal');
            if (modal) modal.classList.add('hidden');
        }
window.closeFuelingPrefsModal = closeFuelingPrefsModal;

function toggleFuelingModalNotes(isChecked) {
            const wrap = document.getElementById('fuel-modal-dietary-wrap');
            if (!wrap) return;
            wrap.classList.toggle('opacity-60', !isChecked);
        }
window.toggleFuelingModalNotes = toggleFuelingModalNotes;

async function saveFuelingPrefsModal(alsoRefresh = true) {
            const toggle = document.getElementById('fuel-modal-prescriptive-toggle');
            const notes = document.getElementById('fuel-modal-dietary-notes');
            const btn = document.getElementById('btn-save-fueling-prefs');
            const prescriptiveMeals = Boolean(toggle && toggle.checked);
            const dietaryPreferences = notes ? notes.value.trim() : '';

            const origHtml = btn ? btn.innerHTML : '';
            if (btn) {
                btn.disabled = true;
                btn.innerHTML = `<i class="fa-solid fa-circle-notch fa-spin text-[10px]"></i> ${alsoRefresh ? 'Saving & Refreshing...' : 'Saving...'}`;
            }

            try {
                if (typeof userProfileData !== 'undefined' && userProfileData) {
                    userProfileData.prescriptiveMeals = prescriptiveMeals;
                    userProfileData.dietaryPreferences = dietaryPreferences;
                }
                if (typeof db !== 'undefined' && db && typeof userId !== 'undefined' && userId) {
                    await db.collection('users').doc(userId).update({
                        prescriptiveMeals,
                        dietaryPreferences
                    });
                }
                if (alsoRefresh && typeof window.refreshNutritionOnly === 'function') {
                    await window.refreshNutritionOnly(null);
                }
                closeFuelingPrefsModal();
            } catch (err) {
                console.error('Failed to save fueling preferences:', err);
                alert('Could not save fueling preferences: ' + (err.message || 'Unknown error'));
            } finally {
                if (btn) {
                    btn.disabled = false;
                    btn.innerHTML = origHtml;
                }
            }
        }
window.saveFuelingPrefsModal = saveFuelingPrefsModal;

// =========================================================================
// SLICE 4.2: PLAN-TAB TRAINING SETUP & INLINE TARGET DATE
// =========================================================================
function syncPlanTrainingSetupUI(profile) {
            const p = profile || (typeof userProfileData !== 'undefined' ? userProfileData : null);
            if (!p) return;

            const daysEl = document.getElementById('plan-setup-days');
            const lenEl = document.getElementById('plan-setup-length');
            const strEl = document.getElementById('plan-setup-strength');
            const sumEl = document.getElementById('plan-setup-summary-text');

            const daysVal = Number(p.daysAvailable) || 4;
            const lenVal = Number(p.desiredWorkoutLength) || 45;
            const strVal = p.strengthType || 'runner_specific';
            const equipArr = Array.isArray(p.equipmentList) ? p.equipmentList : [];

            if (daysEl && document.activeElement !== daysEl) daysEl.value = daysVal;
            if (lenEl && document.activeElement !== lenEl) lenEl.value = lenVal;
            if (strEl && document.activeElement !== strEl) strEl.value = strVal;

            if (document.getElementById('plan-setup-equipment-bubbles')) {
                window.selectedEquipment = new Set(equipArr);
                if (typeof window.renderBubbles === 'function') window.renderBubbles('plan-setup-equipment-bubbles');
            }

            if (sumEl) {
                const strLabels = { runner_specific: 'Running Specific', full_body: 'Full Body', none: 'No Strength' };
                const gearBit = equipArr.length > 0 ? ` · ${equipArr.length} gear` : '';
                sumEl.innerText = `${daysVal} days/wk · ${lenVal} mins · ${strLabels[strVal] || strVal}${gearBit}`;
            }

            // Goal & Athlete Why 1-line summary preview
            const whySumEl = document.getElementById('journey-why-summary-text');
            if (whySumEl) {
                const isOF = p.journeyStatus === 'open_flow' || p.primaryGoal === 'open_flow';
                const isVL = p.journeyStatus === 'recovery_lap';
                const whyTxt = (p.whyMotivation || p.why || '').trim();
                const goalBit = (!isOF && !isVL && p.journeyTitle) ? p.journeyTitle : '';
                const parts = [];
                if (goalBit) parts.push(goalBit);
                if (whyTxt) parts.push(`"${whyTxt}"`);
                whySumEl.innerText = parts.length > 0 ? parts.join(' · ') : 'Tap to edit your Why, Goal Title, or Target Date';
            }

            // Target Date inline editor (shown on active goals, hidden in Open Flow / Victory Lap)
            const tdWrap = document.getElementById('journey-target-date-wrap');
            const tdInput = document.getElementById('journey-target-date-input');
            const tdClear = document.getElementById('journey-target-date-clear-btn');
            const isOpenFlow = p.journeyStatus === 'open_flow' || p.primaryGoal === 'open_flow';
            const isVictoryLap = p.journeyStatus === 'recovery_lap';
            if (tdWrap) {
                tdWrap.classList.toggle('hidden', isOpenFlow || isVictoryLap);
                if (!isOpenFlow && !isVictoryLap) {
                    const resolvedDate = (typeof getProfileTargetDate === 'function' ? getProfileTargetDate(p) : p.targetDate) || '';
                    if (tdInput && document.activeElement !== tdInput) tdInput.value = resolvedDate;
                    if (tdClear) tdClear.classList.toggle('hidden', p.primaryGoal !== 'health' || !resolvedDate);
                }
            }
        }
window.syncPlanTrainingSetupUI = syncPlanTrainingSetupUI;

async function savePlanTrainingSetup() {
            const daysVal = Math.min(7, Math.max(1, parseInt(document.getElementById('plan-setup-days')?.value, 10) || 4));
            const lenVal = Math.min(180, Math.max(15, parseInt(document.getElementById('plan-setup-length')?.value, 10) || 45));
            const strVal = document.getElementById('plan-setup-strength')?.value || 'runner_specific';
            const hardwareList = window.selectedEquipment ? Array.from(window.selectedEquipment) : (userProfileData?.equipmentList || []);

            const updates = {
                daysAvailable: daysVal,
                desiredWorkoutLength: lenVal,
                includeStrength: strVal !== 'none',
                strengthType: strVal,
                equipmentList: hardwareList
            };

            if (typeof userProfileData !== 'undefined' && userProfileData) {
                Object.assign(userProfileData, updates);
            }
            if (typeof db !== 'undefined' && db && typeof userId !== 'undefined' && userId) {
                try {
                    await db.collection('users').doc(userId).update(updates);
                } catch (err) {
                    console.error('Failed to save training setup:', err);
                    alert('Could not save Training Setup: ' + (err.message || 'Unknown error'));
                    return;
                }
            }
            syncPlanTrainingSetupUI(userProfileData);
            const st = document.getElementById('plan-setup-save-status');
            if (st) {
                st.classList.remove('hidden');
                setTimeout(() => st.classList.add('hidden'), 1800);
            }
        }
window.savePlanTrainingSetup = savePlanTrainingSetup;

async function saveGoalTargetDateFromPlan(clearDate = false) {
            const tdInput = document.getElementById('journey-target-date-input');
            const newDate = clearDate ? null : ((tdInput?.value || '').trim() || null);
            if (clearDate && tdInput) tdInput.value = '';

            if (typeof userProfileData !== 'undefined' && userProfileData) {
                userProfileData.targetDate = newDate;
                if (userProfileData.dynamicGoalData) userProfileData.dynamicGoalData.targetDate = newDate;
            }
            if (typeof db !== 'undefined' && db && typeof userId !== 'undefined' && userId) {
                try {
                    await db.collection('users').doc(userId).update({
                        targetDate: newDate,
                        "dynamicGoalData.targetDate": newDate
                    });
                } catch (err) {
                    console.error('Failed to update target date:', err);
                    alert('Could not update target date: ' + (err.message || 'Unknown error'));
                    return;
                }
            }
            if (typeof syncRaceWeekNavAndBanners === 'function') syncRaceWeekNavAndBanners();
            syncPlanTrainingSetupUI(userProfileData);
            const st = document.getElementById('journey-why-save-status');
            if (st) {
                st.classList.remove('hidden');
                setTimeout(() => st.classList.add('hidden'), 1800);
            }
        }
window.saveGoalTargetDateFromPlan = saveGoalTargetDateFromPlan;

window.toggleDietaryNotes = function (checked) {
            const container = document.getElementById('modal-dietary-notes-container');
            if (container) {
                if (checked) {
                    container.classList.remove('hidden');
                    container.classList.add('flex');
                } else {
                    container.classList.add('hidden');
                    container.classList.remove('flex');
                }
            }
        }

async function refreshAIInsights() {
            try {
                const btn = document.getElementById('btn-refresh-insights');
                if (btn) {
                    btn.innerHTML = `<i class="fa-solid fa-circle-notch fa-spin"></i> Refreshing...`;
                    btn.disabled = true;
                }
                const backfillAIInsights = firebase.functions().httpsCallable('backfillAIInsights');
                const cleanProfile = JSON.parse(JSON.stringify(userProfileData));
                const result = await backfillAIInsights({
                    profile: cleanProfile,
                    history: [],
                    activeWorkouts: activePhaseWorkouts
                });

                const data = result.data;
                if (!data || !data.healthInsights) throw new Error("Invalid response from AI");

                // Batch write to Firestore
                const batch = db.batch();

                // 1. Update Profile (Non-Destructive Enrichment)
                const profileRef = db.collection("users").doc(userId);
                let profileUpdates = {
                    healthInsights: data.healthInsights
                };
                if (data.macrocyclePlan) profileUpdates.macrocyclePlan = data.macrocyclePlan;
                batch.update(profileRef, profileUpdates);

                // Update local memory so we don't need a hard refresh
                if (data.macrocyclePlan) userProfileData.macrocyclePlan = data.macrocyclePlan;
                if (data.workoutTips && Array.isArray(data.workoutTips)) {
                    data.workoutTips.forEach(tip => {
                        if (tip.id && tip.jitPreparationTip) {
                            const workoutRef = db.collection("users").doc(userId).collection("active_phase").doc(tip.id);
                            batch.update(workoutRef, {
                                jitPreparationTip: tip.jitPreparationTip
                            });
                        }
                    });
                }

                await batch.commit();

                closeProfileModal();
                alert("AI Insights successfully refreshed! Loading latest data...");
                location.reload();
            } catch (err) {
                console.error("Failed to refresh AI Insights:", err);
                alert("Failed to refresh AI Insights.");
                const btn = document.getElementById('btn-refresh-insights');
                if (btn) {
                    btn.innerHTML = `<i class="fa-solid fa-wand-magic-sparkles"></i> Refresh AI Insights`;
                    btn.disabled = false;
                }
            }
        }

async function refreshAITimelineDetails() {
            try {
                const btn = document.getElementById('btn-refresh-timeline');
                if (btn) {
                    btn.innerHTML = `<i class="fa-solid fa-circle-notch fa-spin"></i> Refreshing...`;
                    btn.disabled = true;
                }

                const existingPlan = (userProfileData && Array.isArray(userProfileData.macrocyclePlan)) ? userProfileData.macrocyclePlan : [];
                const isGenericFallback = existingPlan.length === 0 || existingPlan.some(p =>
                    p && (p.theme === 'Foundation & Consistency' || p.theme === 'Speed Induction Foundations')
                );

                let data = null;
                if (isGenericFallback) {
                    const generateMacrocyclePlan = firebase.functions().httpsCallable('generateMacrocyclePlan', { timeout: 90000 });
                    const cleanProfile = JSON.parse(JSON.stringify(userProfileData || {}));
                    const result = await generateMacrocyclePlan({ profile: cleanProfile });
                    data = result.data;
                } else {
                    const upgradeMacrocycleDescriptions = firebase.functions().httpsCallable('upgradeMacrocycleDescriptions');
                    const result = await upgradeMacrocycleDescriptions({
                        macrocyclePlan: existingPlan
                    });
                    data = result.data;
                }

                if (!data || !Array.isArray(data.macrocyclePlan) || data.macrocyclePlan.length === 0) {
                    throw new Error("Invalid response from AI");
                }

                const normalizedPlan = data.macrocyclePlan.map((stage, idx) => ({
                    ...stage,
                    phase: stage.phase || (idx + 1),
                    description: stage.description || stage.detailedDescription || stage.simpleDescription || ''
                }));

                const profileRef = db.collection("users").doc(userId);
                const updates = { macrocyclePlan: normalizedPlan };
                if (data.overarchingTheme) updates.overarchingTheme = data.overarchingTheme;
                if (Array.isArray(data.processGoals)) updates.processGoals = data.processGoals;
                if (Array.isArray(data.letsBeReal)) updates.letsBeReal = data.letsBeReal;

                await profileRef.update(updates);

                userProfileData.macrocyclePlan = normalizedPlan;
                if (data.overarchingTheme) userProfileData.overarchingTheme = data.overarchingTheme;
                updateTimelineView(userProfileData.currentPhaseIndex || 1);

                alert("AI Timeline Phases successfully refreshed!");
                if (btn) {
                    btn.innerHTML = `<i class="fa-solid fa-rotate text-[11px]"></i>`;
                    btn.disabled = false;
                }
            } catch (err) {
                console.error("Failed to refresh AI Timeline Details:", err);
                alert("Failed to refresh AI Timeline Details: " + (err.message || "Unknown error"));
                const btn = document.getElementById('btn-refresh-timeline');
                if (btn) {
                    btn.innerHTML = `<i class="fa-solid fa-rotate text-[11px]"></i>`;
                    btn.disabled = false;
                }
            }
        }

window.switchNutritionTab = function (tier) {
                const tabs = ['rest', 'light', 'hard'];
                tabs.forEach(t => {
                    const activeClass = "px-2.5 py-1 text-[11px] font-bold rounded-lg bg-slate-800 text-white transition-all cursor-pointer";
                    const inactiveClass = "px-2.5 py-1 text-[11px] font-bold rounded-lg text-slate-400 hover:text-slate-200 transition-all cursor-pointer";

                    // Tab 2 Elements
                    const tabEl = document.getElementById(`tab-nut-${t}`);
                    const insightEl = document.getElementById(`insight-nut-${t}`);
                    if (tabEl && insightEl) {
                        tabEl.className = t === tier ? activeClass : inactiveClass;
                        insightEl.className = t === tier ? "block" : "hidden";
                    }

                    // Home Tab Elements
                    const homeTabEl = document.getElementById(`home-tab-nut-${t}`);
                    const homeInsightEl = document.getElementById(`home-insight-nut-${t}`);
                    if (homeTabEl && homeInsightEl) {
                        homeTabEl.className = t === tier ? activeClass : inactiveClass;
                        homeInsightEl.className = t === tier ? "block" : "hidden";
                    }
                });
            }

window.openFullJourneyModal = function () {
                document.getElementById('full-journey-modal').classList.remove('hidden');
                if (userProfileData) {
                    // Triggers the chart to draw in the full-journey-chart context
                    console.log("openFullJourneyModal clicked!", userProfileData);
                    setTimeout(() => {
                        try {
                            updateDashboardBMI(userProfileData, true);
                        } catch (e) {
                            console.error("Crash in updateDashboardBMI:", e);
                            alert("Chart Error: " + e.message);
                        }
                    }, 100); // Wait for modal layout to render before initializing chart
                } else {
                    console.warn("userProfileData is undefined!");
                }
            }

window.closeFullJourneyModal = function () {
                document.getElementById('full-journey-modal').classList.add('hidden');
                // Re-draw normal dashboard chart
                if (userProfileData) updateDashboardBMI(userProfileData, false);
            }



window.refreshNutritionOnly = async function (btnElement) {
            let icon = null;
            if (btnElement) {
                icon = btnElement.querySelector('i');
                if (icon) icon.className = "fa-solid fa-rotate fa-spin text-emerald-400";
                btnElement.disabled = true;
            }
            try {
                const cleanProfile = JSON.parse(JSON.stringify(userProfileData || {}));
                let nutritionHeuristics = null;

                // 1. Try dedicated endpoint first
                try {
                    const fn = firebase.functions().httpsCallable('refreshNutritionOnly');
                    const result = await fn({ profile: cleanProfile });
                    if (result && result.data && result.data.nutritionHeuristics) {
                        nutritionHeuristics = result.data.nutritionHeuristics;
                    }
                } catch (e) {
                    console.warn("refreshNutritionOnly endpoint not deployed or reachable, falling back to backfillAIInsights:", e);
                }

                // 2. Fallback to existing deployed backfillAIInsights function if dedicated endpoint is not deployed yet
                if (!nutritionHeuristics) {
                    const backfillFn = firebase.functions().httpsCallable('backfillAIInsights');
                    const activeWorkouts = typeof activePhaseWorkouts !== 'undefined' ? activePhaseWorkouts : [];
                    const result = await backfillFn({
                        profile: cleanProfile,
                        history: [],
                        activeWorkouts: activeWorkouts
                    });
                    if (result && result.data && result.data.healthInsights && result.data.healthInsights.nutritionHeuristics) {
                        nutritionHeuristics = result.data.healthInsights.nutritionHeuristics;
                    }
                }

                if (nutritionHeuristics) {
                    if (!userProfileData.healthInsights) userProfileData.healthInsights = {};
                    userProfileData.healthInsights.nutritionHeuristics = nutritionHeuristics;

                    if (db && userId) {
                        await db.collection("users").doc(userId).update({
                            "healthInsights.nutritionHeuristics": nutritionHeuristics
                        });
                    }

                    if (typeof updateAIInsightsDisplay === 'function') {
                        updateAIInsightsDisplay(userProfileData);
                    }
                } else {
                    throw new Error("No nutrition recommendations returned.");
                }
            } catch (err) {
                console.error("Failed to refresh nutrition guidance:", err);
                alert("Failed to refresh nutrition recommendations. Please try again.");
            } finally {
                if (btnElement) {
                    if (icon) icon.className = "fa-solid fa-rotate";
                    btnElement.disabled = false;
                }
            }
        }