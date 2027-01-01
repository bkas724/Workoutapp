function isHardIntensityWorkout(w) {
            if (!w || w.type === 'rest') return false;
            const t = (w.type || '').toLowerCase();
            return t === 'fast' || t === 'tempo' || t === 'interval' || Boolean(w.isSpeedWorkout) || Boolean(w.isBenchmark) || (typeof w.targetRPE === 'number' && w.targetRPE >= 4);
        }

        function getBlockDayBounds() {
            const orders = Array.isArray(activePhaseWorkouts) && activePhaseWorkouts.length > 0
                ? activePhaseWorkouts.map(w => Number(w.sequenceOrder) || 1)
                : [1];
            const minDay = Math.min(...orders, 1);
            const maxDay = Math.max(...orders, 1);
            return { minDay, maxDay };
        }

        function buildDaysMap() {
            const { minDay, maxDay } = getBlockDayBounds();
            const daysMap = {};
            for (let d = minDay; d <= maxDay; d++) {
                daysMap[d] = [];
            }
            if (Array.isArray(activePhaseWorkouts)) {
                activePhaseWorkouts.forEach(w => {
                    const dayNum = Number(w.sequenceOrder) || 1;
                    if (!daysMap[dayNum]) daysMap[dayNum] = [];
                    daysMap[dayNum].push(w);
                });
            }
            return { daysMap, minDay, maxDay };
        }

        async function autoSatisfyMissedRestDays() {
            if (window.__yfAutoRestInFlight) return false;
            if (!db || !userId || !Array.isArray(activePhaseWorkouts) || activePhaseWorkouts.length === 0) return false;

            const sorted = [...activePhaseWorkouts].sort((a, b) => (Number(a.sequenceOrder) || 1) - (Number(b.sequenceOrder) || 1));
            const firstIncomplete = sorted.find(w => !w.completed);
            if (!firstIncomplete) return false;

            const activeSeq = Number(firstIncomplete.sequenceOrder) || 1;
            const priorCompletedDates = sorted
                .filter(w => w.completed && w.dateExecuted && (Number(w.sequenceOrder) || 1) < activeSeq)
                .map(w => w.dateExecuted)
                .sort();

            if (priorCompletedDates.length === 0) return false;

            const latestPriorDateStr = priorCompletedDates[priorCompletedDates.length - 1];
            const anchorDate = typeof parseLocalDate === 'function' ? parseLocalDate(latestPriorDateStr) : new Date(latestPriorDateStr);
            const now = typeof getAppNow === 'function' ? getAppNow() : new Date();
            const anchorMidnight = new Date(anchorDate.getFullYear(), anchorDate.getMonth(), anchorDate.getDate());
            const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
            const gapDays = Math.round((todayMidnight.getTime() - anchorMidnight.getTime()) / 86400000);

            if (gapDays < 2) return false;

            const { daysMap, maxDay } = buildDaysMap();
            const updates = [];
            let dayOffset = 1;

            for (let seq = activeSeq; seq <= maxDay && dayOffset < gapDays; seq++) {
                const slot = daysMap[seq] || [];
                if (slot.length === 0) continue;
                const allUncompletedRest = slot.every(w => !w.completed && w.type === 'rest' && !w.isRaceDay);
                if (!allUncompletedRest) break;

                const assignedDateObj = new Date(anchorMidnight.getFullYear(), anchorMidnight.getMonth(), anchorMidnight.getDate() + dayOffset);
                const assignedDateStr = typeof formatLocalDateYYYYMMDD === 'function'
                    ? formatLocalDateYYYYMMDD(assignedDateObj)
                    : `${assignedDateObj.getFullYear()}-${String(assignedDateObj.getMonth() + 1).padStart(2, '0')}-${String(assignedDateObj.getDate()).padStart(2, '0')}`;

                slot.forEach(w => {
                    updates.push({ workout: w, dateStr: assignedDateStr });
                });
                dayOffset++;
            }

            if (updates.length === 0) return false;

            window.__yfAutoRestInFlight = true;
            try {
                const batch = db.batch();
                const phaseRef = db.collection("users").doc(userId).collection("active_phase");
                updates.forEach(({ workout, dateStr }) => {
                    const patch = {
                        completed: true,
                        dateExecuted: dateStr,
                        actualActivityType: 'rest',
                        effortZone: 1,
                        autoCompletedRest: true
                    };
                    Object.assign(workout, patch);
                    batch.update(phaseRef.doc(workout.id), patch);
                });
                await batch.commit();
                return true;
            } catch (err) {
                console.warn("Auto-satisfy rest day failed:", err);
                return false;
            } finally {
                window.__yfAutoRestInFlight = false;
            }
        }
        window.autoSatisfyMissedRestDays = autoSatisfyMissedRestDays;

function openSwapModifyModal(workoutId) {
            activeSwapWorkoutId = workoutId;
            selectedTargetDay = null;
            const workout = activePhaseWorkouts ? activePhaseWorkouts.find(w => w.id === workoutId) : null;
            if (!workout || workout.completed) return;

            document.getElementById('swap-modify-subtitle').innerText = `Modifying: ${workout.workoutTitle}`;
            document.getElementById('swap-ai-notes').value = '';
            document.getElementById('swap-ai-warning').classList.add('hidden');
            document.getElementById('swap-order-warning').classList.add('hidden');

            const previewEl = document.getElementById('swap-action-preview');
            if (previewEl) previewEl.classList.add('hidden');

            // Populate 1-tap quick actions (Take Recovery Day / Pull Next Workout / Skip Anchor)
            const quickHost = document.getElementById('swap-modify-quick-actions');
            if (quickHost) {
                const btns = [];
                if (workout.type !== 'rest') {
                    btns.push(`
                        <button type="button" onclick="closeSwapModifyModal(); convertTodayToRecovery();"
                            class="flex-1 py-2 px-3 rounded-xl bg-teal-500/15 hover:bg-teal-500/25 border border-teal-500/35 text-teal-200 font-extrabold text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer">
                            <i class="fa-solid fa-bed text-[11px]"></i> Take Recovery Day
                        </button>`);
                } else {
                    const nextActive = (activePhaseWorkouts || []).find(w => !w.completed && w.type !== 'rest');
                    if (nextActive) {
                        btns.push(`
                            <button type="button" onclick="closeSwapModifyModal(); pullWorkoutToToday('${nextActive.id}');"
                                class="flex-1 py-2 px-3 rounded-xl bg-teal-500/15 hover:bg-teal-500/25 border border-teal-500/35 text-teal-200 font-extrabold text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer">
                                <i class="fa-solid fa-bolt text-[11px]"></i> Pull Next Workout to Today
                            </button>`);
                    }
                }
                if (workout.isRecurringAnchor) {
                    btns.push(`
                        <button type="button" onclick="closeSwapModifyModal(); handleSkippedAnchorWorkout('${workout.id}');"
                            class="flex-1 py-2 px-3 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/35 text-amber-200 font-extrabold text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer">
                            <i class="fa-solid fa-forward-step text-[11px]"></i> Skip This Week
                        </button>`);
                }
                quickHost.innerHTML = btns.join('');
            }

            renderSwapDayTiles();

            switchSwapModalTab('ai');
            const modal = document.getElementById('swap-modify-modal');
            modal.classList.remove('hidden');
            modal.classList.add('flex');
        }

function closeSwapModifyModal() {
            const modal = document.getElementById('swap-modify-modal');
            modal.classList.add('hidden');
            modal.classList.remove('flex');
            activeSwapWorkoutId = null;
            selectedTargetDay = null;
        }

function computeSwapPlan(sourceWorkout, targetDay, daysMap, minDay, maxDay) {
            const sourceDay = Number(sourceWorkout.sequenceOrder) || 1;
            const sourceWorkouts = daysMap[sourceDay] || [];
            const targetWorkouts = daysMap[targetDay] || [];
            const isTargetCompleted = targetWorkouts.length > 0 && targetWorkouts.every(w => w.completed);
            const hasCompletedInTarget = targetWorkouts.some(w => w.completed);

            if (sourceWorkout.completed || targetDay === sourceDay || isTargetCompleted || hasCompletedInTarget) {
                return { allowed: false, badge: 'Locked', badgeClass: 'text-slate-500 bg-slate-800/80 border-slate-700', description: 'Completed days are locked.' };
            }

            const typeA = sourceWorkout.type === 'strength' ? 'strength' : (sourceWorkout.type === 'rest' ? 'rest' : 'cardio');
            const targetHasRest = targetWorkouts.some(w => w.type === 'rest');
            const sameTypeMatch = targetWorkouts.find(w => {
                const typeB = w.type === 'strength' ? 'strength' : (w.type === 'rest' ? 'rest' : 'cardio');
                return typeA === typeB;
            });

            let badge = '';
            let badgeClass = '';
            let description = '';
            let mode = '';

            if (typeA === 'rest') {
                mode = 'swap_full_day';
                badge = '🔄 Swap';
                badgeClass = 'text-indigo-300 bg-indigo-500/20 border-indigo-500/40';
                const targetNames = targetWorkouts.map(w => w.workoutTitle).join(' + ') || `Day ${targetDay}`;
                description = `Will swap ${sourceWorkout.workoutTitle} with ${targetNames} (Day ${targetDay}).`;
            } else if (sameTypeMatch) {
                mode = 'swap_match';
                badge = '🔄 Swap';
                badgeClass = 'text-indigo-300 bg-indigo-500/20 border-indigo-500/40';
                description = `Will swap ${sourceWorkout.workoutTitle} with ${sameTypeMatch.workoutTitle} on Day ${targetDay}.`;
            } else if (targetHasRest) {
                if (sourceWorkouts.length === 1) {
                    mode = 'swap_with_rest';
                    badge = '🔄 Swap';
                    badgeClass = 'text-indigo-300 bg-indigo-500/20 border-indigo-500/40';
                    description = `Will swap ${sourceWorkout.workoutTitle} with Day ${targetDay}'s Recovery Day.`;
                } else {
                    mode = 'replace_rest';
                    badge = '➡️ Move';
                    badgeClass = 'text-amber-300 bg-amber-500/20 border-amber-500/40';
                    description = `Will move ${sourceWorkout.workoutTitle} to Day ${targetDay} (replaces Recovery Day on Day ${targetDay}).`;
                }
            } else if (targetWorkouts.length === 1) {
                mode = 'combine';
                badge = '➕ Combine';
                badgeClass = 'text-teal-300 bg-teal-500/20 border-teal-500/40';
                description = sourceWorkouts.length === 1
                    ? `Will pair ${sourceWorkout.workoutTitle} onto Day ${targetDay} alongside ${targetWorkouts[0].workoutTitle} and close the empty slot.`
                    : `Will pair ${sourceWorkout.workoutTitle} onto Day ${targetDay} alongside ${targetWorkouts[0].workoutTitle}.`;
            } else {
                return { allowed: false, badge: 'Full', badgeClass: 'text-slate-500 bg-slate-800/80 border-slate-700', description: `Day ${targetDay} already has 2 workouts.` };
            }

            // Simulate new sequenceOrder map to detect adjacent high-effort days
            const simulatedOrders = {};
            activePhaseWorkouts.forEach(w => {
                simulatedOrders[w.id] = Number(w.sequenceOrder) || 1;
            });

            if (mode === 'swap_full_day') {
                targetWorkouts.forEach(w => { simulatedOrders[w.id] = sourceDay; });
                simulatedOrders[sourceWorkout.id] = targetDay;
            } else if (mode === 'swap_match') {
                simulatedOrders[sourceWorkout.id] = targetDay;
                simulatedOrders[sameTypeMatch.id] = sourceDay;
            } else if (mode === 'swap_with_rest') {
                const restDoc = targetWorkouts.find(w => w.type === 'rest');
                simulatedOrders[sourceWorkout.id] = targetDay;
                if (restDoc) simulatedOrders[restDoc.id] = sourceDay;
            } else if (mode === 'replace_rest') {
                const restDoc = targetWorkouts.find(w => w.type === 'rest');
                simulatedOrders[sourceWorkout.id] = targetDay;
                if (restDoc) delete simulatedOrders[restDoc.id];
            } else if (mode === 'combine') {
                simulatedOrders[sourceWorkout.id] = targetDay;
                if (sourceWorkouts.length === 1) {
                    activePhaseWorkouts.forEach(w => {
                        if (w.id !== sourceWorkout.id && simulatedOrders[w.id] > sourceDay) {
                            simulatedOrders[w.id] = simulatedOrders[w.id] - 1;
                        }
                    });
                }
            }

            let hardWarning = null;
            const touchedDays = new Set([simulatedOrders[sourceWorkout.id], sourceDay]);
            for (let d = minDay; d < maxDay; d++) {
                if (!touchedDays.has(d) && !touchedDays.has(d + 1)) continue;
                const dHard = activePhaseWorkouts.some(w => simulatedOrders[w.id] === d && isHardIntensityWorkout(w));
                const nextHard = activePhaseWorkouts.some(w => simulatedOrders[w.id] === d + 1 && isHardIntensityWorkout(w));
                if (dHard && nextHard) {
                    hardWarning = `Recovery heads-up: this places two high-effort sessions back-to-back (Day ${d} & Day ${d + 1}).`;
                    break;
                }
            }

            return {
                allowed: true,
                mode,
                badge,
                badgeClass,
                description,
                hardWarning,
                sameTypeMatch,
                sourceWorkouts,
                targetWorkouts
            };
        }

function renderSwapDayTiles() {
            const grid = document.getElementById('swap-tiles-grid');
            const previewEl = document.getElementById('swap-action-preview');
            const previewText = document.getElementById('swap-action-preview-text');
            if (!grid) return;
            grid.innerHTML = '';

            const sourceWorkout = activePhaseWorkouts ? activePhaseWorkouts.find(w => w.id === activeSwapWorkoutId) : null;
            if (!sourceWorkout) return;

            const { daysMap, minDay, maxDay } = buildDaysMap();
            const sourceDay = Number(sourceWorkout.sequenceOrder) || 1;

            for (let d = minDay; d <= maxDay; d++) {
                const dayWorkouts = daysMap[d] || [];
                if (dayWorkouts.length === 0) continue;

                const isCurrentDay = d === sourceDay;
                const isDayCompleted = dayWorkouts.every(w => w.completed);
                const isSelected = selectedTargetDay === d;

                let plan = null;
                let badgeHtml = '';

                if (isCurrentDay) {
                    badgeHtml = `<span class="text-[9px] font-bold text-slate-400 bg-slate-800 px-1.5 py-0.5 rounded border border-slate-700">Current</span>`;
                } else if (isDayCompleted) {
                    badgeHtml = `<span class="text-[9px] font-bold text-emerald-400 bg-emerald-500/15 px-1.5 py-0.5 rounded border border-emerald-500/30">✓ Done</span>`;
                } else {
                    plan = computeSwapPlan(sourceWorkout, d, daysMap, minDay, maxDay);
                    badgeHtml = `<span class="text-[9px] font-bold px-1.5 py-0.5 rounded border ${plan.badgeClass}">${plan.badge}</span>`;
                }

                const isClickable = !isCurrentDay && !isDayCompleted && plan && plan.allowed;
                const tileBorder = isSelected
                    ? 'border-indigo-500 bg-indigo-950/80 ring-2 ring-indigo-500/60 shadow-lg'
                    : (!isClickable ? 'border-slate-800 bg-slate-950/40 opacity-50 cursor-not-allowed' : 'border-slate-800 bg-slate-950 hover:border-indigo-500/40 hover:bg-slate-900 cursor-pointer');

                const tile = document.createElement('div');
                tile.className = `p-3 rounded-2xl border transition-all flex flex-col justify-between gap-2 text-left relative ${tileBorder}`;

                let itemsSummary = dayWorkouts.map(w => {
                    const zInfo = typeof getEffortZoneInfo === 'function' ? getEffortZoneInfo(w) : null;
                    const zTag = zInfo ? `<span class="text-[8px] font-mono font-bold ${zInfo.color} ml-1">${zInfo.name}</span>` : '';
                    return `<span class="truncate block text-[10px] text-slate-300 font-medium">• ${w.workoutTitle}${zTag}</span>`;
                }).join('') || `<span class="text-[10px] text-slate-500 italic">Recovery Day</span>`;

                tile.innerHTML = `
                    <div class="flex items-center justify-between gap-1">
                        <span class="text-xs font-extrabold text-white">Day ${d}</span>
                        ${badgeHtml}
                    </div>
                    <div class="space-y-0.5">
                        ${itemsSummary}
                    </div>
                `;

                if (isClickable) {
                    tile.onclick = function () {
                        selectedTargetDay = d;
                        renderSwapDayTiles();
                        if (previewEl && previewText) {
                            previewText.innerHTML = plan.hardWarning
                                ? `${plan.description}<span class="block text-amber-300 mt-1 font-bold"><i class="fa-solid fa-triangle-exclamation mr-1"></i>${plan.hardWarning}</span>`
                                : plan.description;
                            previewEl.classList.remove('hidden');
                        }
                    };
                }

                grid.appendChild(tile);
            }
        }

function switchSwapModalTab(tab) {
            const aiTabBtn = document.getElementById('swap-tab-ai');
            const orderTabBtn = document.getElementById('swap-tab-order');
            const aiContent = document.getElementById('swap-content-ai');
            const orderContent = document.getElementById('swap-content-order');

            if (tab === 'ai') {
                aiTabBtn.className = 'flex-1 py-2 rounded-lg bg-indigo-600 text-white font-bold transition-all cursor-pointer';
                orderTabBtn.className = 'flex-1 py-2 rounded-lg text-slate-400 hover:text-white font-bold transition-all cursor-pointer';
                aiContent.classList.remove('hidden');
                orderContent.classList.add('hidden');
            } else {
                orderTabBtn.className = 'flex-1 py-2 rounded-lg bg-indigo-600 text-white font-bold transition-all cursor-pointer';
                aiTabBtn.className = 'flex-1 py-2 rounded-lg text-slate-400 hover:text-white font-bold transition-all cursor-pointer';
                orderContent.classList.remove('hidden');
                aiContent.classList.add('hidden');
                renderSwapDayTiles();
            }
        }

async function submitWorkoutOrderSwap() {
            if (!activeSwapWorkoutId) return;
            const warnEl = document.getElementById('swap-order-warning');
            const submitBtn = document.getElementById('swap-order-submit-btn');

            if (!selectedTargetDay) {
                warnEl.innerText = "Please tap a destination day tile above to swap or move this workout.";
                warnEl.classList.remove('hidden');
                return;
            }
            warnEl.classList.add('hidden');

            const sourceWorkout = activePhaseWorkouts.find(w => w.id === activeSwapWorkoutId);
            if (!sourceWorkout || sourceWorkout.completed) return;

            const { daysMap, minDay, maxDay } = buildDaysMap();
            const sourceDay = Number(sourceWorkout.sequenceOrder) || 1;
            const targetDay = selectedTargetDay;
            if (sourceDay === targetDay) return;

            const plan = computeSwapPlan(sourceWorkout, targetDay, daysMap, minDay, maxDay);
            if (!plan.allowed) {
                warnEl.innerText = plan.description;
                warnEl.classList.remove('hidden');
                return;
            }

            const origHtml = submitBtn ? submitBtn.innerHTML : '';
            if (submitBtn) {
                submitBtn.disabled = true;
                submitBtn.innerHTML = `<i class="fa-solid fa-spinner fa-spin mr-1"></i> Saving changes...`;
            }

            try {
                const batch = db.batch();
                const phaseRef = db.collection("users").doc(userId).collection("active_phase");

                if (plan.mode === 'swap_full_day') {
                    plan.targetWorkouts.forEach(w => {
                        w.sequenceOrder = sourceDay;
                        batch.update(phaseRef.doc(w.id), { sequenceOrder: sourceDay });
                    });
                    sourceWorkout.sequenceOrder = targetDay;
                    batch.update(phaseRef.doc(sourceWorkout.id), { sequenceOrder: targetDay });
                } else if (plan.mode === 'swap_match' && plan.sameTypeMatch) {
                    batch.update(phaseRef.doc(sourceWorkout.id), { sequenceOrder: targetDay });
                    batch.update(phaseRef.doc(plan.sameTypeMatch.id), { sequenceOrder: sourceDay });
                    sourceWorkout.sequenceOrder = targetDay;
                    plan.sameTypeMatch.sequenceOrder = sourceDay;
                } else if (plan.mode === 'swap_with_rest') {
                    const restOnTarget = plan.targetWorkouts.find(w => w.type === 'rest');
                    batch.update(phaseRef.doc(sourceWorkout.id), { sequenceOrder: targetDay });
                    sourceWorkout.sequenceOrder = targetDay;
                    if (restOnTarget) {
                        batch.update(phaseRef.doc(restOnTarget.id), { sequenceOrder: sourceDay });
                        restOnTarget.sequenceOrder = sourceDay;
                    }
                } else if (plan.mode === 'replace_rest') {
                    const restOnTarget = plan.targetWorkouts.find(w => w.type === 'rest');
                    batch.update(phaseRef.doc(sourceWorkout.id), { sequenceOrder: targetDay });
                    sourceWorkout.sequenceOrder = targetDay;
                    if (restOnTarget) {
                        batch.delete(phaseRef.doc(restOnTarget.id));
                        activePhaseWorkouts = activePhaseWorkouts.filter(w => w.id !== restOnTarget.id);
                    }
                } else if (plan.mode === 'combine') {
                    const leavesSourceEmpty = plan.sourceWorkouts.length === 1;
                    const finalTargetDay = (leavesSourceEmpty && targetDay > sourceDay) ? targetDay - 1 : targetDay;
                    batch.update(phaseRef.doc(sourceWorkout.id), { sequenceOrder: finalTargetDay });
                    sourceWorkout.sequenceOrder = finalTargetDay;

                    if (leavesSourceEmpty) {
                        activePhaseWorkouts.forEach(w => {
                            if (w.id !== sourceWorkout.id && Number(w.sequenceOrder) > sourceDay) {
                                const shifted = Number(w.sequenceOrder) - 1;
                                w.sequenceOrder = shifted;
                                batch.update(phaseRef.doc(w.id), { sequenceOrder: shifted });
                            }
                        });
                    }
                }

                await batch.commit();
                closeSwapModifyModal();
                renderNextActivityCard();
                buildActivePhaseHTML();
            } catch (err) {
                console.error("Error swapping/moving workout:", err);
                warnEl.innerText = "⚠️ Failed to move workout: " + (err.message || "Unknown error");
                warnEl.classList.remove('hidden');
            } finally {
                if (submitBtn) {
                    submitBtn.disabled = false;
                    submitBtn.innerHTML = origHtml;
                }
            }
        }

async function pullWorkoutToToday(workoutId) {
            if (!db || !userId || !Array.isArray(activePhaseWorkouts)) return;
            const sourceWorkout = activePhaseWorkouts.find(w => w.id === workoutId);
            if (!sourceWorkout || sourceWorkout.completed) return;

            const sorted = [...activePhaseWorkouts].sort((a, b) => (Number(a.sequenceOrder) || 1) - (Number(b.sequenceOrder) || 1));
            const firstIncomplete = sorted.find(w => !w.completed);
            if (!firstIncomplete) return;

            const todaySeq = Number(firstIncomplete.sequenceOrder) || 1;
            const sourceSeq = Number(sourceWorkout.sequenceOrder) || 1;
            if (sourceSeq === todaySeq) return;

            const todayWorkouts = activePhaseWorkouts.filter(w => Number(w.sequenceOrder) === todaySeq && !w.completed);
            if (todayWorkouts.length === 0) return;

            const sourceType = sourceWorkout.type === 'strength' ? 'strength' : (sourceWorkout.type === 'rest' ? 'rest' : 'cardio');
            const matchOnToday = todayWorkouts.find(w => {
                const t = w.type === 'strength' ? 'strength' : (w.type === 'rest' ? 'rest' : 'cardio');
                return t === sourceType;
            });

            // Warn only if pulling a high-effort workout onto Today right after a high-effort workout yesterday
            if (isHardIntensityWorkout(sourceWorkout)) {
                const prevDayHard = activePhaseWorkouts.some(w => Number(w.sequenceOrder) === todaySeq - 1 && isHardIntensityWorkout(w));
                if (prevDayHard && !confirm("Heads up: your previous slot was also a high-effort session. Pull this workout to Today anyway?")) {
                    return;
                }
            }

            try {
                const batch = db.batch();
                const phaseRef = db.collection("users").doc(userId).collection("active_phase");

                if (sourceType === 'rest') {
                    todayWorkouts.forEach(w => {
                        w.sequenceOrder = sourceSeq;
                        batch.update(phaseRef.doc(w.id), { sequenceOrder: sourceSeq });
                    });
                    sourceWorkout.sequenceOrder = todaySeq;
                    batch.update(phaseRef.doc(sourceWorkout.id), { sequenceOrder: todaySeq });
                } else if (matchOnToday) {
                    sourceWorkout.sequenceOrder = todaySeq;
                    matchOnToday.sequenceOrder = sourceSeq;
                    batch.update(phaseRef.doc(sourceWorkout.id), { sequenceOrder: todaySeq });
                    batch.update(phaseRef.doc(matchOnToday.id), { sequenceOrder: sourceSeq });
                } else if (todayWorkouts.length === 1) {
                    const target = todayWorkouts[0];
                    sourceWorkout.sequenceOrder = todaySeq;
                    target.sequenceOrder = sourceSeq;
                    batch.update(phaseRef.doc(sourceWorkout.id), { sequenceOrder: todaySeq });
                    batch.update(phaseRef.doc(target.id), { sequenceOrder: sourceSeq });
                } else {
                    // Today has 2 workouts (Cardio + Strength) and none matched? Fallback to swapping first
                    const target = todayWorkouts[0];
                    sourceWorkout.sequenceOrder = todaySeq;
                    target.sequenceOrder = sourceSeq;
                    batch.update(phaseRef.doc(sourceWorkout.id), { sequenceOrder: todaySeq });
                    batch.update(phaseRef.doc(target.id), { sequenceOrder: sourceSeq });
                }

                window.__yfBypassTodayRestLock = true;
                await batch.commit();
                renderNextActivityCard();
                buildActivePhaseHTML();
                if (typeof switchTab === 'function') switchTab('home');
            } catch (err) {
                console.error("Failed to pull workout to today:", err);
                alert("Could not move workout to today: " + (err.message || "Unknown error"));
            }
        }
        window.pullWorkoutToToday = pullWorkoutToToday;

async function convertTodayToRecovery() {
            if (!db || !userId || !Array.isArray(activePhaseWorkouts)) return;
            const sorted = [...activePhaseWorkouts].sort((a, b) => (Number(a.sequenceOrder) || 1) - (Number(b.sequenceOrder) || 1));
            const firstIncomplete = sorted.find(w => !w.completed);
            if (!firstIncomplete || firstIncomplete.type === 'rest') return;

            const todaySeq = Number(firstIncomplete.sequenceOrder) || 1;
            const upcomingRest = sorted.find(w => !w.completed && w.type === 'rest' && Number(w.sequenceOrder) > todaySeq);

            try {
                const batch = db.batch();
                const phaseRef = db.collection("users").doc(userId).collection("active_phase");
                const todayWorkouts = activePhaseWorkouts.filter(w => Number(w.sequenceOrder) === todaySeq && !w.completed);

                if (upcomingRest) {
                    const restSeq = Number(upcomingRest.sequenceOrder);
                    todayWorkouts.forEach(w => {
                        w.sequenceOrder = restSeq;
                        batch.update(phaseRef.doc(w.id), { sequenceOrder: restSeq });
                    });
                    upcomingRest.sequenceOrder = todaySeq;
                    batch.update(phaseRef.doc(upcomingRest.id), { sequenceOrder: todaySeq });
                } else {
                    // No remaining Rest Day in this block: shift uncompleted workouts +1 and insert a Recovery Day at todaySeq
                    activePhaseWorkouts.forEach(w => {
                        if (!w.completed && Number(w.sequenceOrder) >= todaySeq) {
                            const shifted = Number(w.sequenceOrder) + 1;
                            w.sequenceOrder = shifted;
                            batch.update(phaseRef.doc(w.id), { sequenceOrder: shifted });
                        }
                    });
                    const newRestId = 'rest_' + Date.now().toString(36);
                    const blockRef = activePhaseWorkouts.find(w => w.blockId)?.blockId || null;
                    const newRestDoc = {
                        id: newRestId,
                        phaseNumber: firstIncomplete.phaseNumber || 1,
                        sequenceOrder: todaySeq,
                        workoutTitle: "Recovery & Mobility Day",
                        type: "rest",
                        workoutCategory: "rest",
                        targetRPE: 1,
                        distanceDuration: "10 mins",
                        targetDuration: 10,
                        isSpeedWorkout: false,
                        isBenchmark: false,
                        completed: false,
                        dateExecuted: null,
                        targetInstructions: "Take a break from running and lifting today. Hydrate, stretch tight areas, and let your body absorb recent training.",
                        jitPreparationTip: "Prioritize 8 hours of sleep and steady hydration.",
                        blockId: blockRef
                    };
                    activePhaseWorkouts.push(newRestDoc);
                    batch.set(phaseRef.doc(newRestId), newRestDoc);
                }

                await batch.commit();
                renderNextActivityCard();
                buildActivePhaseHTML();
            } catch (err) {
                console.error("Failed to convert today to recovery:", err);
                alert("Could not switch to Recovery Day: " + (err.message || "Unknown error"));
            }
        }
        window.convertTodayToRecovery = convertTodayToRecovery;

async function submitSingleWorkoutModification() {
            if (!activeSwapWorkoutId) return;
            const currentWorkout = activePhaseWorkouts.find(w => w.id === activeSwapWorkoutId);
            const notesVal = document.getElementById('swap-ai-notes').value.trim();
            const warnEl = document.getElementById('swap-ai-warning');
            const submitBtn = document.getElementById('swap-ai-submit-btn');

            if (!notesVal) {
                warnEl.innerText = "Please describe what adjustment or replacement you need.";
                warnEl.classList.remove('hidden');
                return;
            }
            warnEl.classList.add('hidden');

            const origBtnHtml = submitBtn.innerHTML;
            submitBtn.disabled = true;
            submitBtn.innerHTML = `<i class="fa-solid fa-spinner fa-spin mr-1"></i> Coach is generating replacement...`;

            try {
                let enrichedProfile = userProfileData || {};
                let recentHistory = [];
                if (typeof buildEliteCoachPayload === 'function' && db && userId) {
                    try {
                        const elite = await buildEliteCoachPayload(db.collection("users").doc(userId), activePhaseWorkouts || [], userProfileData || {});
                        if (elite?.cleanProfile) enrichedProfile = elite.cleanProfile;
                        if (Array.isArray(elite?.cleanHistory)) recentHistory = elite.cleanHistory;
                    } catch (e) {
                        console.warn("modifySingleWorkout elite context fallback:", e);
                    }
                }

                const modifySingleWorkout = firebase.functions().httpsCallable('modifySingleWorkout');
                const result = await modifySingleWorkout({
                    profile: enrichedProfile,
                    currentWorkout: currentWorkout,
                    userNotes: notesVal,
                    surroundingWorkouts: (activePhaseWorkouts || []).map(w => ({
                        id: w.id,
                        sequenceOrder: w.sequenceOrder,
                        workoutTitle: w.workoutTitle,
                        type: w.type,
                        targetRPE: w.targetRPE || 2,
                        completed: Boolean(w.completed)
                    })),
                    recentHistory: recentHistory
                });

                if (result.data && result.data.workout) {
                    const newWorkout = {
                        ...result.data.workout,
                        ...(currentWorkout.blockId ? { blockId: currentWorkout.blockId } : {}),
                        ...(currentWorkout.expectedBlockLength ? { expectedBlockLength: currentWorkout.expectedBlockLength } : {}),
                        ...(currentWorkout.journeyId ? { journeyId: currentWorkout.journeyId } : {}),
                        ...(currentWorkout.isOpenFlow !== undefined ? { isOpenFlow: currentWorkout.isOpenFlow } : {}),
                        ...(currentWorkout.isBridgeBlock !== undefined ? { isBridgeBlock: currentWorkout.isBridgeBlock } : {}),
                        ...(currentWorkout.isRaceWeekBlock !== undefined ? { isRaceWeekBlock: currentWorkout.isRaceWeekBlock } : {}),
                        ...(currentWorkout.isVictoryLap !== undefined ? { isVictoryLap: currentWorkout.isVictoryLap } : {}),
                        strengthGuideReference: result.data.workout.strengthGuideReference !== undefined ? result.data.workout.strengthGuideReference : null
                    };
                    if (typeof clearCockpitProgress === 'function') {
                        clearCockpitProgress(activeSwapWorkoutId);
                    }
                    const workoutDocRef = db.collection("users").doc(userId).collection("active_phase").doc(activeSwapWorkoutId);
                    await workoutDocRef.set(newWorkout);

                    const idx = activePhaseWorkouts.findIndex(w => w.id === activeSwapWorkoutId);
                    if (idx !== -1) {
                        activePhaseWorkouts[idx] = newWorkout;
                    }

                    closeSwapModifyModal();
                    renderNextActivityCard();
                    buildActivePhaseHTML();
                    if (result.data.suggestedIssueTrack && typeof showSwapIssueTrackSuggestion === 'function') {
                        showSwapIssueTrackSuggestion(result.data.suggestedIssueTrack);
                    }
                } else {
                    throw new Error("Invalid response structure from AI Coach.");
                }
            } catch (err) {
                console.error("Error modifying single workout:", err);
                warnEl.innerText = "⚠️ Failed to modify workout: " + (err.message || "Unknown error");
                warnEl.classList.remove('hidden');
            } finally {
                submitBtn.disabled = false;
                submitBtn.innerHTML = origBtnHtml;
            }
        }

// =========================================================================
// PHASE 2: ATHLETE-LEVEL ONGOING SECONDARY GOAL (INTERMEDIATE / ADVANCED)
// =========================================================================
const SECONDARY_GOAL_PRESET_LABELS = {
    vertical_jump: 'Increase Vertical Jump / Explosive Power',
    upper_strength: 'Build Upper-Body Strength',
    mobility_durability: 'Mobility & Injury Resilience',
    body_recomp: 'Lean Body Composition & Power',
    custom: ''
};

function isSecondaryGoalEligible(profile) {
    const lvl = (profile?.fitnessLevel || '').toLowerCase();
    return lvl === 'intermediate' || lvl === 'advanced';
}
window.isSecondaryGoalEligible = isSecondaryGoalEligible;

function togglePlanSecondaryGoalUI(checked) {
    const fields = document.getElementById('plan-sec-goal-fields');
    if (fields) fields.classList.toggle('hidden', !checked);
    const pausedHint = document.getElementById('plan-sec-goal-paused-hint');
    if (pausedHint) pausedHint.classList.toggle('hidden', checked);
}
window.togglePlanSecondaryGoalUI = togglePlanSecondaryGoalUI;

function toggleModalSecondaryGoalUI(checked) {
    const fields = document.getElementById('modal-sec-goal-fields');
    if (fields) fields.classList.toggle('hidden', !checked);
}
window.toggleModalSecondaryGoalUI = toggleModalSecondaryGoalUI;

function handleSecondaryGoalPresetChange(prefix) {
    const presetEl = document.getElementById(`${prefix}-sec-goal-preset`);
    const labelEl = document.getElementById(`${prefix}-sec-goal-label`);
    if (!presetEl || !labelEl) return;
    const preset = presetEl.value;
    const current = labelEl.value.trim();
    const isDefaultOrEmpty = !current || Object.values(SECONDARY_GOAL_PRESET_LABELS).includes(current);
    if (isDefaultOrEmpty && SECONDARY_GOAL_PRESET_LABELS[preset]) {
        labelEl.value = SECONDARY_GOAL_PRESET_LABELS[preset];
    }
}
window.handleSecondaryGoalPresetChange = handleSecondaryGoalPresetChange;

function renderSecondaryGoalCard(profile) {
    const card = document.getElementById('journey-secondary-goal-card');
    if (!card) return;
    if (!isSecondaryGoalEligible(profile)) {
        card.classList.add('hidden');
        return;
    }
    card.classList.remove('hidden');

    const sg = profile?.secondaryGoal || {};
    const toggle = document.getElementById('plan-sec-goal-toggle');
    const preset = document.getElementById('plan-sec-goal-preset');
    const label = document.getElementById('plan-sec-goal-label');
    const notes = document.getElementById('plan-sec-goal-notes');

    const enabled = Boolean(sg.enabled);
    if (toggle) toggle.checked = enabled;
    togglePlanSecondaryGoalUI(enabled);
    if (preset && document.activeElement !== preset) preset.value = sg.preset || 'vertical_jump';
    const resolvedLabel = sg.label || SECONDARY_GOAL_PRESET_LABELS[sg.preset || 'vertical_jump'] || '';
    if (label && document.activeElement !== label) {
        label.value = resolvedLabel;
    }
    if (notes && document.activeElement !== notes) notes.value = sg.notes || '';
    const sumEl = document.getElementById('plan-sec-goal-summary-text');
    if (sumEl) {
        sumEl.innerText = enabled ? `Active · ${resolvedLabel || 'Custom Focus'}` : 'Paused — toggle on or tap to configure';
    }
}
window.renderSecondaryGoalCard = renderSecondaryGoalCard;

async function saveSecondaryGoalFromPlan() {
    if (!db || !userId) return;
    const enabled = Boolean(document.getElementById('plan-sec-goal-toggle')?.checked);
    const preset = document.getElementById('plan-sec-goal-preset')?.value || 'vertical_jump';
    const rawLabel = (document.getElementById('plan-sec-goal-label')?.value || '').trim();
    const label = rawLabel || SECONDARY_GOAL_PRESET_LABELS[preset] || 'Custom Focus';
    const notes = (document.getElementById('plan-sec-goal-notes')?.value || '').trim();

    const secondaryGoal = { enabled, preset, label, notes };
    if (userProfileData) userProfileData.secondaryGoal = secondaryGoal;
    const sumEl = document.getElementById('plan-sec-goal-summary-text');
    if (sumEl) {
        sumEl.innerText = enabled ? `Active · ${label || 'Custom Focus'}` : 'Paused — toggle on or tap to configure';
    }

    try {
        await db.collection('users').doc(userId).update({ secondaryGoal });
        const status = document.getElementById('plan-sec-goal-save-status');
        if (status) {
            status.classList.remove('hidden');
            setTimeout(() => status.classList.add('hidden'), 1800);
        }
    } catch (err) {
        console.error('Failed to save secondary goal:', err);
    }
}
window.saveSecondaryGoalFromPlan = saveSecondaryGoalFromPlan;

// =========================================================================
// PHASE 2: RECURRING WEEKLY ANCHORS (SCHEDULED ACTIVITIES)
// =========================================================================
function renderRecurringAnchorsCard(profile) {
    const listEl = document.getElementById('recurring-anchors-list');
    const addBtn = document.getElementById('btn-add-recurring-anchor');
    if (!listEl) return;

    const anchors = Array.isArray(profile?.recurringAnchors) ? profile.recurringAnchors : [];
    if (addBtn) {
        addBtn.disabled = anchors.length >= 4;
        addBtn.classList.toggle('opacity-40', anchors.length >= 4);
        addBtn.classList.toggle('cursor-not-allowed', anchors.length >= 4);
        addBtn.title = anchors.length >= 4 ? 'Maximum of 4 recurring scheduled activities' : 'Add a standing weekly activity';
    }

    if (anchors.length === 0) {
        listEl.innerHTML = `<p class="text-xs text-slate-500 italic">No standing weekly activities yet. Add major recurring sports or run clubs so Coach builds safely around them.</p>`;
        return;
    }

    const zoneColors = {
        1: 'text-blue-400 bg-blue-500/10 border-blue-500/30',
        2: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/30',
        3: 'text-amber-400 bg-amber-500/10 border-amber-500/30',
        4: 'text-orange-400 bg-orange-500/10 border-orange-500/30',
        5: 'text-rose-400 bg-rose-500/10 border-rose-500/30'
    };

    listEl.innerHTML = anchors.map(anc => {
        const isActive = anc.active !== false;
        const z = Number(anc.expectedEffortZone) || 3;
        const zCls = zoneColors[z] || zoneColors[3];
        const safeTitle = (anc.title || 'Scheduled Activity').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        const distPart = anc.defaultDistance ? ` • ${anc.defaultDistance} mi` : '';
        return `
            <div class="p-3 rounded-xl border ${isActive ? 'bg-slate-900/90 border-slate-800' : 'bg-slate-950/60 border-slate-800/50 opacity-60'} flex items-center justify-between gap-3">
                <div class="flex items-center gap-2.5 min-w-0">
                    <span class="px-2 py-1 rounded-lg bg-teal-500/15 border border-teal-500/30 text-teal-300 text-[10px] font-black uppercase shrink-0">${anc.weekday || 'Wed'}</span>
                    <div class="min-w-0">
                        <div class="flex items-center gap-1.5 flex-wrap">
                            <span class="text-xs font-extrabold text-white truncate">${safeTitle}</span>
                            <span class="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded border ${zCls}">Z-${z}</span>
                            ${!isActive ? `<span class="text-[9px] font-bold px-1.5 py-0.5 rounded bg-slate-800 text-slate-400">Paused</span>` : ''}
                        </div>
                        <p class="text-[10px] text-slate-400 truncate mt-0.5">${anc.estimatedDurationMins || 60} mins${distPart} • ${(anc.type || 'sport')}${anc.notes ? ' — ' + anc.notes.replace(/</g, '&lt;') : ''}</p>
                    </div>
                </div>
                <div class="flex items-center gap-2 shrink-0">
                    <label class="relative inline-flex items-center cursor-pointer" title="${isActive ? 'Pause for off-season' : 'Resume for active season'}">
                        <input type="checkbox" ${isActive ? 'checked' : ''} onchange="toggleRecurringAnchorActive('${anc.id}', this.checked)" class="sr-only peer">
                        <div class="w-8 h-4 bg-slate-800 rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-3 after:w-3 after:transition-all peer-checked:bg-teal-500"></div>
                    </label>
                    <button type="button" onclick="openAnchorEditorModal('${anc.id}')" class="text-slate-400 hover:text-indigo-300 text-xs cursor-pointer p-1" title="Edit"><i class="fa-solid fa-pen"></i></button>
                    <button type="button" onclick="deleteRecurringAnchor('${anc.id}')" class="text-slate-500 hover:text-rose-400 text-xs cursor-pointer p-1" title="Delete"><i class="fa-solid fa-trash-can"></i></button>
                </div>
            </div>
        `;
    }).join('');
}
window.renderRecurringAnchorsCard = renderRecurringAnchorsCard;

function openAnchorEditorModal(anchorId = null) {
    const anchors = Array.isArray(userProfileData?.recurringAnchors) ? userProfileData.recurringAnchors : [];
    const existing = anchorId ? anchors.find(a => a.id === anchorId) : null;
    if (!existing && anchors.length >= 4) {
        alert('You can save up to 4 recurring weekly scheduled activities.');
        return;
    }

    const titleEl = document.getElementById('anchor-editor-title');
    if (titleEl) titleEl.innerText = existing ? 'Edit Scheduled Activity' : 'Add Scheduled Activity';
    document.getElementById('anchor-edit-id').value = existing ? existing.id : '';
    document.getElementById('anchor-weekday').value = existing ? (existing.weekday || 'Wed') : 'Wed';
    document.getElementById('anchor-title').value = existing ? (existing.title || '') : '';
    document.getElementById('anchor-type').value = existing ? (existing.type || 'sport') : 'sport';
    document.getElementById('anchor-duration').value = existing ? (existing.estimatedDurationMins || 60) : 60;
    document.getElementById('anchor-zone').value = existing ? String(existing.expectedEffortZone || 3) : '3';
    document.getElementById('anchor-impact').value = existing ? (existing.impactProfile || 'lower_high') : 'lower_high';
    document.getElementById('anchor-distance').value = (existing && existing.defaultDistance) ? existing.defaultDistance : '';
    document.getElementById('anchor-notes').value = existing ? (existing.notes || '') : '';

    const modal = document.getElementById('anchor-editor-modal');
    if (modal) modal.classList.remove('hidden');
}
window.openAnchorEditorModal = openAnchorEditorModal;

function closeAnchorEditorModal() {
    const modal = document.getElementById('anchor-editor-modal');
    if (modal) modal.classList.add('hidden');
}
window.closeAnchorEditorModal = closeAnchorEditorModal;

async function saveRecurringAnchor() {
    const editId = document.getElementById('anchor-edit-id')?.value || '';
    const weekday = document.getElementById('anchor-weekday')?.value || 'Wed';
    const title = (document.getElementById('anchor-title')?.value || '').trim();
    const type = document.getElementById('anchor-type')?.value || 'sport';
    const estimatedDurationMins = Math.max(10, parseInt(document.getElementById('anchor-duration')?.value, 10) || 60);
    const expectedEffortZone = Math.min(5, Math.max(1, parseInt(document.getElementById('anchor-zone')?.value, 10) || 3));
    const impactProfile = document.getElementById('anchor-impact')?.value || 'lower_moderate';
    const distRaw = parseFloat(document.getElementById('anchor-distance')?.value);
    const defaultDistance = (!isNaN(distRaw) && distRaw > 0) ? distRaw : null;
    const notes = (document.getElementById('anchor-notes')?.value || '').trim();

    if (!title) {
        alert('Please give your scheduled activity a title (e.g., Wednesday Volleyball).');
        return;
    }

    const anchors = Array.isArray(userProfileData?.recurringAnchors) ? [...userProfileData.recurringAnchors] : [];
    const existingIdx = editId ? anchors.findIndex(a => a.id === editId) : -1;

    const entry = {
        id: existingIdx !== -1 ? editId : ('anc_' + Date.now().toString(36)),
        weekday,
        title,
        type,
        estimatedDurationMins,
        expectedEffortZone,
        defaultDistance,
        impactProfile,
        notes,
        active: existingIdx !== -1 ? (anchors[existingIdx].active !== false) : true
    };

    if (existingIdx !== -1) anchors[existingIdx] = entry;
    else anchors.push(entry);

    if (userProfileData) userProfileData.recurringAnchors = anchors;
    renderRecurringAnchorsCard(userProfileData);
    closeAnchorEditorModal();

    if (db && userId) {
        try {
            await db.collection('users').doc(userId).update({ recurringAnchors: anchors });
        } catch (err) {
            console.error('Failed to save recurring anchor:', err);
            alert('Could not save scheduled activity.');
        }
    }
}
window.saveRecurringAnchor = saveRecurringAnchor;

async function toggleRecurringAnchorActive(anchorId, active) {
    const anchors = Array.isArray(userProfileData?.recurringAnchors) ? [...userProfileData.recurringAnchors] : [];
    const target = anchors.find(a => a.id === anchorId);
    if (!target) return;
    target.active = Boolean(active);
    if (userProfileData) userProfileData.recurringAnchors = anchors;
    renderRecurringAnchorsCard(userProfileData);

    if (db && userId) {
        try {
            await db.collection('users').doc(userId).update({ recurringAnchors: anchors });
        } catch (err) {
            console.error('Failed to toggle anchor active state:', err);
        }
    }
}
window.toggleRecurringAnchorActive = toggleRecurringAnchorActive;

async function deleteRecurringAnchor(anchorId) {
    if (!confirm('Remove this standing weekly activity?')) return;
    const anchors = (Array.isArray(userProfileData?.recurringAnchors) ? userProfileData.recurringAnchors : []).filter(a => a.id !== anchorId);
    if (userProfileData) userProfileData.recurringAnchors = anchors;
    renderRecurringAnchorsCard(userProfileData);

    if (db && userId) {
        try {
            await db.collection('users').doc(userId).update({ recurringAnchors: anchors });
        } catch (err) {
            console.error('Failed to delete recurring anchor:', err);
        }
    }
}
window.deleteRecurringAnchor = deleteRecurringAnchor;

function handleSkippedAnchorWorkout(workoutId) {
    const w = Array.isArray(activePhaseWorkouts) ? activePhaseWorkouts.find(x => x.id === workoutId) : null;
    if (!w) return;
    openSwapModifyModal(workoutId);
    const notesEl = document.getElementById('swap-ai-notes');
    if (notesEl) {
        notesEl.value = `I skipped my scheduled ${w.workoutTitle} this week. Please replace it with a balanced workout matching the rest of my Flow (or a light recovery session if my legs need it).`;
    }
}
window.handleSkippedAnchorWorkout = handleSkippedAnchorWorkout;

