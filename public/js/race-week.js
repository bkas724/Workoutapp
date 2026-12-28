// -----------------------------------------------------------------------------
// RACE WEEK HUB TAB, LIVING PLAYBOOK REFINEMENT & RACE-DAY LIVE CHECKLIST
// -----------------------------------------------------------------------------

window.activeRaceWeekSubTab = 'gameplan';
window.showPastRaceWeekDays = false;
window.pendingCourseGpxMetrics = null;
window.pendingCourseFileName = null;
window.pendingCourseImageBase64 = null;
window.pendingCourseImageMime = 'image/jpeg';
window.pendingRefineGpxMetrics = null;
window.pendingRefineImageBase64 = null;
window.pendingRefineImageMime = 'image/jpeg';
window.courseEleChartInstance = null;
window.lastProposedWorkoutUpdates = [];
window.__yfWeatherShiftDelta = null;
window.__yfWeatherCheckedThisSession = false;

function isInRaceWeekWindow(profile) {
    const p = profile || (typeof userProfileData !== 'undefined' ? userProfileData : null);
    if (!p || p.primaryGoal !== 'race') return false;
    if (p.journeyStatus === 'completed' || p.journeyStatus === 'recovery_lap') return false;
    const days = typeof getDaysUntilRace === 'function' ? getDaysUntilRace(p) : null;
    if (p.journeyStatus === 'race_week') return true;
    return days !== null && days >= 0 && days <= 10;
}
window.isInRaceWeekWindow = isInRaceWeekWindow;

function syncRaceWeekNavAndBanners() {
    const profile = typeof userProfileData !== 'undefined' ? userProfileData : null;
    const activeWorkouts = typeof activePhaseWorkouts !== 'undefined' && Array.isArray(activePhaseWorkouts) ? activePhaseWorkouts : [];
    const days = profile && typeof getDaysUntilRace === 'function' ? getDaysUntilRace(profile) : null;
    const inWindow = isInRaceWeekWindow(profile);

    // 1. Dynamically morph Nav Slot #4 (Strength Library <-> Race Week Hub) during Race Week
    const slotBtn = document.getElementById('nav-btn-strength');
    if (slotBtn) {
        if (inWindow) {
            slotBtn.setAttribute('onclick', "switchTab('race-week')");
            slotBtn.title = 'Race Week Hub';
            slotBtn.innerHTML = `
                <div class="relative flex flex-col items-center">
                    <i class="fa-solid fa-flag-checkered text-xl md:text-2xl text-amber-400"></i>
                    <span class="absolute -top-1 -right-2 w-2 h-2 rounded-full bg-amber-400 animate-pulse"></span>
                </div>`;
        } else {
            slotBtn.setAttribute('onclick', "switchTab('strength')");
            slotBtn.title = 'Strength Library';
            slotBtn.innerHTML = `<i class="fa-solid fa-dumbbell text-xl md:text-2xl"></i>`;
        }
    }

    // 2. Home Tab: Guilt-Free Taper Override Banner (0-7 days out when still on a normal build block)
    const entryBanner = document.getElementById('race-week-entry-banner');
    if (entryBanner) {
        const alreadyOnRaceWeekBlock = activeWorkouts.some(w => w.isRaceWeekBlock || w.isRaceDay);
        const injuryBanner = document.getElementById('home-injury-checkin-banner');
        const injuryBannerVisible = injuryBanner && !injuryBanner.classList.contains('hidden');
        const showEntry = profile && profile.primaryGoal === 'race' && profile.journeyStatus !== 'completed' &&
            days !== null && days >= 0 && days <= 7 && !alreadyOnRaceWeekBlock && !injuryBannerVisible;
        if (showEntry) {
            const labelEl = document.getElementById('rw-entry-days-label');
            if (labelEl) {
                labelEl.innerText = days === 0
                    ? 'Race Day is here!'
                    : `Race Day is ${days} ${days === 1 ? 'day' : 'days'} away.`;
            }
            entryBanner.classList.remove('hidden');
            entryBanner.classList.add('flex');

            // 1-Banner Launch Budget: hide secondary Home banners while Race Week entry is active
            const weightBanner = document.getElementById('home-weight-reminder-banner');
            if (weightBanner) {
                weightBanner.classList.add('hidden');
                weightBanner.classList.remove('flex', 'block');
            }
            const motivContainer = document.getElementById('motivation-block-container');
            if (motivContainer) motivContainer.style.display = 'none';
        } else {
            entryBanner.classList.add('hidden');
            entryBanner.classList.remove('flex');
        }
    }

    // 3. Home Tab: Race Week Slim Bar (0-10 days out)
    const slimBar = document.getElementById('race-week-slim-bar');
    if (slimBar) {
        if (inWindow) {
            slimBar.classList.remove('hidden');
            const cdEl = document.getElementById('rw-slim-countdown');
            const wxEl = document.getElementById('rw-slim-weather');
            const shiftPill = document.getElementById('rw-slim-shift-pill');

            if (cdEl) {
                cdEl.innerText = days === 0 ? '🏁 Race Day!' : `${days} ${days === 1 ? 'Day' : 'Days'} Out`;
            }

            const wx = profile.raceWeekPlaybook && profile.raceWeekPlaybook.weatherSnapshot;
            const hasMockShift = Boolean(window.__yfDevOverrides && window.__yfDevOverrides.mockWeatherShift);
            const hasRealShift = Boolean(window.__yfWeatherShiftDelta);

            if (wxEl) {
                if (hasMockShift) {
                    wxEl.innerText = '38°F Heavy Rain • 15 mph NE (Forecast Shifted!)';
                } else if (wx && wx.available && wx.atStart) {
                    wxEl.innerText = `${wx.atStart.tempF}°F ${wx.atStart.condition} • Feels ${wx.atStart.feelsLikeF}°F`;
                } else {
                    wxEl.innerText = 'Set zip & time for weather, gear, fueling & pacing';
                }
            }

            if (shiftPill) {
                shiftPill.classList.toggle('hidden', !(hasMockShift || hasRealShift));
            }
        } else {
            slimBar.classList.add('hidden');
        }
    }

    // 4. Journey Tab: Race Week shortcut & Past Journeys Trophy Case button
    const journeyRwBtn = document.getElementById('journey-open-rw-btn');
    if (journeyRwBtn) journeyRwBtn.classList.toggle('hidden', !inWindow);

    const trophyBtn = document.getElementById('journey-trophy-case-btn');
    if (trophyBtn) {
        const hasPast = profile && Array.isArray(profile.historicalJourneys) && profile.historicalJourneys.length > 0;
        trophyBtn.classList.toggle('hidden', !hasPast);
    }

    // 5. Background 72h Weather Shift Check
    if (inWindow && days !== null && days >= 0 && days <= 3 && !window.__yfWeatherCheckedThisSession) {
        checkRaceWeatherShiftInBackground(profile);
    }

    // 6. Render Race-Day Live Checklist on Home Tab
    renderRaceDayLiveChecklist();
}
window.syncRaceWeekNavAndBanners = syncRaceWeekNavAndBanners;

async function checkRaceWeatherShiftInBackground(profile) {
    if (!profile || !profile.raceZipCode || !profile.raceWeekPlaybook?.weatherSnapshot?.available) return;
    window.__yfWeatherCheckedThisSession = true;
    try {
        const targetDate = getProfileTargetDate(profile);
        if (!targetDate) return;
        const fetchWeatherFn = firebase.functions().httpsCallable('fetchRaceWeather');
        const res = await fetchWeatherFn({
            zipCode: profile.raceZipCode,
            raceDate: targetDate,
            raceStartTime: profile.raceStartTime || '08:00'
        });
        const fresh = res.data;
        const cached = profile.raceWeekPlaybook.weatherSnapshot;
        if (fresh && fresh.available && cached && cached.atStart && fresh.atStart) {
            const tempDiff = Math.abs(fresh.atStart.tempF - cached.atStart.tempF);
            const precipCrossed = (cached.atStart.precipProb < 40 && fresh.atStart.precipProb >= 40) ||
                (cached.atStart.precipProb >= 40 && fresh.atStart.precipProb < 20);
            if (tempDiff >= 8 || precipCrossed) {
                window.__yfWeatherShiftDelta = { fresh, cached, tempDiff, precipCrossed };
                syncRaceWeekNavAndBanners();
                renderRaceWeekHub();
            }
        }
    } catch (e) {
        console.warn('Background weather shift check skipped:', e.message);
    }
}

// -----------------------------------------------------------------------------
// COURSE MAP / IMAGE COMPRESSION HELPER
// -----------------------------------------------------------------------------
function compressImageFileToBase64(file, maxDim = 1200, quality = 0.85) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error('Could not read image file.'));
        reader.onload = (e) => {
            const img = new Image();
            img.onerror = () => reject(new Error('Invalid image format.'));
            img.onload = () => {
                let { width, height } = img;
                if (width > maxDim || height > maxDim) {
                    const scale = maxDim / Math.max(width, height);
                    width = Math.round(width * scale);
                    height = Math.round(height * scale);
                }
                const canvas = document.createElement('canvas');
                canvas.width = width;
                canvas.height = height;
                const ctx = canvas.getContext('2d');
                ctx.drawImage(img, 0, 0, width, height);
                const dataUrl = canvas.toDataURL('image/jpeg', quality);
                resolve({ base64: dataUrl.split(',')[1], dataUrl, mimeType: 'image/jpeg' });
            };
            img.src = e.target.result;
        };
        reader.readAsDataURL(file);
    });
}

window.handleCourseMapFileChange = async function (inputEl) {
    const file = inputEl && inputEl.files && inputEl.files[0];
    if (!file) return;
    const isGpx = file.name.toLowerCase().endsWith('.gpx') || file.type.includes('gpx') || file.type.includes('xml');
    const preview = document.getElementById('rw-course-preview');
    const label = document.getElementById('rw-course-filename');

    try {
        if (isGpx) {
            if (typeof parseCourseGPXAsync !== 'function' && typeof parseCourseGPX !== 'function') {
                throw new Error('GPX course parser not loaded.');
            }
            if (label) {
                label.innerText = 'Parsing GPX & looking up elevation profile...';
                label.classList.remove('text-emerald-400');
                label.classList.add('text-amber-300');
            }
            const xmlText = await file.text();
            const metrics = typeof parseCourseGPXAsync === 'function'
                ? await parseCourseGPXAsync(xmlText)
                : parseCourseGPX(xmlText);
            window.pendingCourseGpxMetrics = metrics;
            window.pendingCourseFileName = file.name;
            window.pendingCourseImageBase64 = null;
            if (preview) preview.classList.add('hidden');
            if (label) {
                const eleText = metrics.hasElevation ? `+${metrics.totalGainFt} ft gain` : 'No elevation data';
                label.innerText = `GPX Ready: ${metrics.totalDistanceMiles} mi • ${eleText} • ${metrics.totalSharpTurns} sharp turns`;
                label.classList.remove('text-slate-400', 'text-amber-300');
                label.classList.add('text-emerald-400');
            }
        } else {
            const compressed = await compressImageFileToBase64(file);
            window.pendingCourseImageBase64 = compressed.base64;
            window.pendingCourseImageMime = compressed.mimeType;
            window.pendingCourseGpxMetrics = null;
            window.pendingCourseFileName = file.name;
            if (preview) {
                preview.src = compressed.dataUrl;
                preview.classList.remove('hidden');
            }
            if (label) {
                label.innerText = `Map image attached: ${file.name} (Gemini 3.8 Flash vision)`;
                label.classList.remove('text-slate-400');
                label.classList.add('text-emerald-400');
            }
        }
    } catch (err) {
        alert('Course file error: ' + err.message);
    }
};

window.handleRefineImageFileChange = async function (inputEl) {
    const file = inputEl && inputEl.files && inputEl.files[0];
    if (!file) return;
    const isGpx = file.name.toLowerCase().endsWith('.gpx') || file.type.includes('gpx') || file.type.includes('xml');
    const pill = document.getElementById('rw-refine-img-pill');
    try {
        if (isGpx) {
            if (typeof parseCourseGPXAsync !== 'function' && typeof parseCourseGPX !== 'function') {
                throw new Error('GPX course parser not loaded.');
            }
            if (pill) {
                pill.innerHTML = `<i class="fa-solid fa-circle-notch animate-spin text-amber-300"></i> Fetching elevation...`;
                pill.classList.remove('hidden');
                pill.classList.add('inline-flex');
            }
            const xmlText = await file.text();
            const metrics = typeof parseCourseGPXAsync === 'function'
                ? await parseCourseGPXAsync(xmlText)
                : parseCourseGPX(xmlText);
            window.pendingRefineGpxMetrics = metrics;
            window.pendingRefineImageBase64 = null;
            if (pill) {
                pill.innerHTML = `<i class="fa-solid fa-route text-emerald-400"></i> GPX: ${metrics.totalDistanceMiles}mi (+${metrics.totalGainFt}ft) <button type="button" onclick="clearPendingRefineImage()" class="ml-1 text-rose-400 hover:text-rose-300 cursor-pointer">&times;</button>`;
                pill.classList.remove('hidden');
                pill.classList.add('inline-flex');
            }
        } else {
            const compressed = await compressImageFileToBase64(file);
            window.pendingRefineImageBase64 = compressed.base64;
            window.pendingRefineImageMime = compressed.mimeType;
            window.pendingRefineGpxMetrics = null;
            if (pill) {
                pill.innerHTML = `<i class="fa-solid fa-image text-emerald-400"></i> ${file.name.slice(0, 18)} <button type="button" onclick="clearPendingRefineImage()" class="ml-1 text-rose-400 hover:text-rose-300 cursor-pointer">&times;</button>`;
                pill.classList.remove('hidden');
                pill.classList.add('inline-flex');
            }
        }
    } catch (err) {
        alert('Attachment error: ' + err.message);
    }
};

window.clearPendingRefineImage = function () {
    window.pendingRefineImageBase64 = null;
    window.pendingRefineGpxMetrics = null;
    const pill = document.getElementById('rw-refine-img-pill');
    if (pill) {
        pill.classList.add('hidden');
        pill.classList.remove('inline-flex');
    }
    const input = document.getElementById('rw-refine-image-input');
    if (input) input.value = '';
};

// -----------------------------------------------------------------------------
// PLAYBOOK GENERATION & LIVING REFINEMENT
// -----------------------------------------------------------------------------
window.runRaceWeekPlaybookGeneration = async function (useSimulatedShift = false) {
    if (!userProfileData || !userId || !db) return;
    const zipInput = (document.getElementById('rw-input-zip')?.value || userProfileData.raceZipCode || '').trim();
    const timeInput = (document.getElementById('rw-input-time')?.value || userProfileData.raceStartTime || '08:00').trim();
    const notesInput = (document.getElementById('rw-input-notes')?.value || userProfileData.raceWeekNotes || '').trim();
    const targetDate = getProfileTargetDate(userProfileData);

    const genBtn = document.getElementById('rw-generate-btn');
    const origBtnHtml = genBtn ? genBtn.innerHTML : '';
    if (genBtn) {
        genBtn.disabled = true;
        genBtn.innerHTML = '<i class="fa-solid fa-circle-notch animate-spin"></i> Building Playbook...';
    }

    try {
        // 1. Save race logistics immediately
        await db.collection('users').doc(userId).update({
            raceZipCode: zipInput || null,
            raceStartTime: timeInput || '08:00',
            raceWeekNotes: notesInput || null
        });
        userProfileData.raceZipCode = zipInput || null;
        userProfileData.raceStartTime = timeInput || '08:00';
        userProfileData.raceWeekNotes = notesInput || null;

        // 2. Fetch live hourly weather if zip & targetDate exist
        let weatherData = null;
        if (useSimulatedShift || (window.__yfDevOverrides && window.__yfDevOverrides.mockWeatherShift)) {
            weatherData = {
                available: true,
                locationLabel: zipInput === '17070' ? 'New Cumberland, PA' : (zipInput || 'Race Location'),
                zipCode: zipInput || '17070',
                raceDate: targetDate,
                raceStartTime: timeInput,
                fetchedAt: new Date().toISOString(),
                atStart: { timeLabel: timeInput, tempF: 38, feelsLikeF: 30, windMph: 15, windDir: 'NE', precipProb: 85, precipIn: 0.12, humidity: 88, condition: 'Rain' },
                plus30m: { timeLabel: '08:30', tempF: 38, feelsLikeF: 31, windMph: 16, windDir: 'NE', precipProb: 90, precipIn: 0.18, humidity: 90, condition: 'Rain' },
                plus1h: { timeLabel: '09:00', tempF: 39, feelsLikeF: 31, windMph: 16, windDir: 'NE', precipProb: 95, precipIn: 0.25, humidity: 92, condition: 'Heavy Rain' },
                plus2h: { timeLabel: '10:00', tempF: 40, feelsLikeF: 33, windMph: 14, windDir: 'NE', precipProb: 80, precipIn: 0.15, humidity: 90, condition: 'Rain' },
                plus3h: { timeLabel: '11:00', tempF: 42, feelsLikeF: 36, windMph: 12, windDir: 'NE', precipProb: 60, precipIn: 0.08, humidity: 85, condition: 'Light Rain' },
                plus4h: { timeLabel: '12:00', tempF: 45, feelsLikeF: 40, windMph: 10, windDir: 'E', precipProb: 40, precipIn: 0.03, humidity: 78, condition: 'Overcast' },
                summaryText: `Simulated Shift (${zipInput || '17070'} @ ${timeInput}): Rain, 38°F (feels like 30°F), wind 15 mph NE, 85% precip, followed by Heavy Rain 1 hour after start.`
            };
        } else if (zipInput && targetDate) {
            try {
                const fetchWeatherFn = firebase.functions().httpsCallable('fetchRaceWeather', { timeout: 30000 });
                const wxRes = await fetchWeatherFn({
                    zipCode: zipInput,
                    raceDate: targetDate,
                    raceStartTime: timeInput
                });
                weatherData = wxRes.data;
            } catch (wxErr) {
                console.warn('Weather fetch non-fatal warning:', wxErr);
                weatherData = { available: false, reason: wxErr.message };
            }
        }

        // 3. Call generateRaceWeekPlaybook (routes to Gemini 3.8 Flash if course map attached, else 3.5 Flash-Lite)
        const estRacePace = typeof getCurrentAbilityRacePace === 'function'
            ? getCurrentAbilityRacePace(userProfileData)
            : (userProfileData.currentEstimated5k || userProfileData.baseline5k || userProfileData.activeAdjustedGoal || '8:30');
        const activeGpxMetrics = window.pendingCourseGpxMetrics || userProfileData.raceWeekPlaybook?.coursePacingPlan?.gpxMetrics || null;

        const genPlaybookFn = firebase.functions().httpsCallable('generateRaceWeekPlaybook', { timeout: 120000 });
        const pbRes = await genPlaybookFn({
            profile: {
                journeyTitle: userProfileData.journeyTitle,
                targetDistance: userProfileData.dynamicGoalData?.targetDistance || userProfileData.targetDistance || '5K',
                targetDate: targetDate,
                activeAdjustedGoal: userProfileData.activeAdjustedGoal,
                currentEstimated5k: userProfileData.currentEstimated5k,
                weight: userProfileData.weight,
                fitnessLevel: userProfileData.fitnessLevel,
                dietaryPreferences: userProfileData.dietaryPreferences,
                acuteInjuries: userProfileData.acuteInjuries,
                chronicLimitations: userProfileData.chronicLimitations,
                raceWeekNotes: notesInput
            },
            weather: weatherData,
            raceStartTime: timeInput,
            raceDate: targetDate,
            raceNotes: notesInput,
            courseGpxMetrics: activeGpxMetrics,
            courseImageBase64: activeGpxMetrics ? null : (window.pendingCourseImageBase64 || null),
            courseImageMimeType: window.pendingCourseImageMime || 'image/jpeg',
            estRacePace: estRacePace,
            daysUntilRace: getDaysUntilRace(userProfileData)
        });

        const prevSeq = (userProfileData.raceWeekPlaybook && typeof userProfileData.raceWeekPlaybook.icsSequence === 'number')
            ? userProfileData.raceWeekPlaybook.icsSequence + 1
            : 0;

        const returnedPlaybook = pbRes.data.playbook || {};
        if (activeGpxMetrics) {
            returnedPlaybook.coursePacingPlan = {
                ...(returnedPlaybook.coursePacingPlan || {}),
                hasCourseMap: true,
                courseSource: 'gpx',
                gpxMetrics: activeGpxMetrics
            };
        }

        const savedPlaybook = {
            ...returnedPlaybook,
            anchorAbilityPace: estRacePace,
            weatherSnapshot: weatherData,
            modelUsed: pbRes.data.modelUsed || 'gemini-3.5-flash-lite',
            lastQA: null,
            lastUpdatedSections: [],
            icsSequence: prevSeq,
            generatedAt: new Date().toISOString()
        };

        await db.collection('users').doc(userId).update({
            raceWeekPlaybook: savedPlaybook
        });

        userProfileData.raceWeekPlaybook = savedPlaybook;
        window.pendingCourseImageBase64 = null;
        window.pendingCourseGpxMetrics = null;
        window.pendingCourseFileName = null;
        window.__yfWeatherShiftDelta = null;
        if (window.__yfDevOverrides) window.__yfDevOverrides.mockWeatherShift = false;

        renderRaceWeekHub();
        syncRaceWeekNavAndBanners();
    } catch (err) {
        console.error('Playbook generation error:', err);
        alert('Failed to build Race Week Playbook: ' + err.message);
    } finally {
        if (genBtn) {
            genBtn.disabled = false;
            genBtn.innerHTML = origBtnHtml || '<i class="fa-solid fa-wand-magic-sparkles"></i> Build Playbook';
        }
    }
};

window.setRaceWeekRefinePrompt = function (text) {
    const input = document.getElementById('rw-refine-input');
    if (input) {
        input.value = text;
        input.focus();
    }
};

window.submitRaceWeekRefine = async function (event) {
    if (event) event.preventDefault();
    if (!userProfileData || !userProfileData.raceWeekPlaybook || !userId || !db) {
        alert('Build your initial Race Week Playbook first, then ask Coach to refine any detail!');
        return;
    }

    const input = document.getElementById('rw-refine-input');
    const msg = input ? input.value.trim() : '';
    if (!msg && !window.pendingRefineImageBase64 && !window.pendingRefineGpxMetrics) return;

    const sendBtn = document.getElementById('rw-refine-send-btn');
    const origHtml = sendBtn ? sendBtn.innerHTML : '';
    if (sendBtn) {
        sendBtn.disabled = true;
        sendBtn.innerHTML = '<i class="fa-solid fa-circle-notch animate-spin"></i>';
    }

    try {
        const attachedGpx = window.pendingRefineGpxMetrics || null;
        const estRacePace = typeof getCurrentAbilityRacePace === 'function'
            ? getCurrentAbilityRacePace(userProfileData)
            : (userProfileData.currentEstimated5k || userProfileData.baseline5k || userProfileData.activeAdjustedGoal || '8:30');
        const refineFn = firebase.functions().httpsCallable('refineRaceWeekPlaybook', { timeout: 120000 });
        const res = await refineFn({
            profile: {
                journeyTitle: userProfileData.journeyTitle,
                targetDistance: userProfileData.dynamicGoalData?.targetDistance || userProfileData.targetDistance || '5K',
                activeAdjustedGoal: userProfileData.activeAdjustedGoal,
                currentEstimated5k: estRacePace,
                baseline5k: userProfileData.baseline5k,
                dietaryPreferences: userProfileData.dietaryPreferences
            },
            estRacePace: estRacePace,
            currentPlaybook: userProfileData.raceWeekPlaybook,
            lastQA: userProfileData.raceWeekPlaybook.lastQA || null,
            userMessage: msg,
            courseGpxMetrics: attachedGpx,
            imageBase64: attachedGpx ? null : (window.pendingRefineImageBase64 || null),
            imageMimeType: window.pendingRefineImageMime || 'image/jpeg',
            weather: userProfileData.raceWeekPlaybook.weatherSnapshot || null,
            activeWorkouts: typeof activePhaseWorkouts !== 'undefined' ? activePhaseWorkouts : []
        });

        const data = res.data || {};
        const updatedSections = Array.isArray(data.updatedSections) ? data.updatedSections : [];
        const patched = data.patchedPlaybook || {};

        // Preserve GPX elevation telemetry if newly attached or already present
        const preservedGpx = attachedGpx || userProfileData.raceWeekPlaybook?.coursePacingPlan?.gpxMetrics || null;
        if (patched.coursePacingPlan && preservedGpx) {
            patched.coursePacingPlan = {
                ...patched.coursePacingPlan,
                hasCourseMap: true,
                courseSource: 'gpx',
                gpxMetrics: preservedGpx
            };
        }

        const mergedPlaybook = {
            ...userProfileData.raceWeekPlaybook,
            ...patched,
            lastUpdatedSections: updatedSections,
            icsSequence: updatedSections.length > 0
                ? ((userProfileData.raceWeekPlaybook.icsSequence || 0) + 1)
                : (userProfileData.raceWeekPlaybook.icsSequence || 0),
            lastQA: {
                question: msg || (attachedGpx ? 'Attached course GPX analysis' : 'Attached image analysis'),
                reply: data.coachReply || 'Playbook updated!',
                updatedSections: updatedSections,
                modelUsed: data.modelUsed || 'gemini-3.5-flash-lite',
                timestamp: new Date().toISOString()
            }
        };

        await db.collection('users').doc(userId).update({
            raceWeekPlaybook: mergedPlaybook
        });

        userProfileData.raceWeekPlaybook = mergedPlaybook;
        window.lastProposedWorkoutUpdates = Array.isArray(data.proposedWorkoutUpdates) ? data.proposedWorkoutUpdates : [];

        if (input) input.value = '';
        clearPendingRefineImage();

        // Jump smoothly to the first updated sub-tab among our 3 zero-duplication tabs
        if (updatedSections.includes('coursePacingPlan')) {
            window.activeRaceWeekSubTab = 'course';
        } else if (updatedSections.includes('gearChecklist') || updatedSections.includes('gearRuleHeadline')) {
            window.activeRaceWeekSubTab = 'gear';
        } else if (updatedSections.includes('dayByDaySchedule') || updatedSections.includes('fuelingGuardrails') || updatedSections.includes('raceMorningTimeline')) {
            window.activeRaceWeekSubTab = 'gameplan';
        }

        renderRaceWeekHub();
        renderRaceDayLiveChecklist();
    } catch (err) {
        console.error('Refine playbook error:', err);
        alert('Coach update failed: ' + err.message);
    } finally {
        if (sendBtn) {
            sendBtn.disabled = false;
            sendBtn.innerHTML = origHtml;
        }
    }
};

window.applyProposedRaceWeekWorkoutUpdates = async function () {
    if (!Array.isArray(window.lastProposedWorkoutUpdates) || window.lastProposedWorkoutUpdates.length === 0 || !userId || !db) return;
    try {
        const batch = db.batch();
        let count = 0;
        window.lastProposedWorkoutUpdates.forEach(upd => {
            if (!upd.workoutId) return;
            const ref = db.collection('users').doc(userId).collection('active_phase').doc(upd.workoutId);
            const payload = {};
            if (upd.workoutTitle) payload.workoutTitle = upd.workoutTitle;
            if (upd.type) payload.type = upd.type;
            if (upd.targetDistance !== undefined) payload.targetDistance = upd.targetDistance;
            if (upd.targetDuration !== undefined) payload.targetDuration = upd.targetDuration;
            if (upd.targetInstructions) payload.targetInstructions = upd.targetInstructions;
            if (upd.jitPreparationTip) payload.jitPreparationTip = upd.jitPreparationTip;
            batch.update(ref, payload);
            count++;
        });
        if (count > 0) await batch.commit();
        window.lastProposedWorkoutUpdates = [];
        renderRaceWeekHub();
        alert(`Updated ${count} Race Week ${count === 1 ? 'activity' : 'activities'} in your Active Flow!`);
    } catch (err) {
        console.error('Workout sync error:', err);
        alert('Could not apply workout updates: ' + err.message);
    }
};

window.switchRaceWeekSubTab = function (tabName) {
    window.activeRaceWeekSubTab = tabName;
    renderRaceWeekHub();
};

window.toggleRaceWeekGearItem = async function (itemId) {
    if (!userProfileData || !userId || !db) return;
    const state = { ...(userProfileData.raceWeekChecklistState || {}) };
    state[itemId] = !state[itemId];
    userProfileData.raceWeekChecklistState = state;
    renderRaceWeekHub();
    renderRaceDayLiveChecklist();
    try {
        await db.collection('users').doc(userId).update({
            [`raceWeekChecklistState.${itemId}`]: state[itemId]
        });
    } catch (err) {
        console.warn('Gear toggle save error:', err);
    }
};

window.toggleShowPastRaceWeekDays = function () {
    window.showPastRaceWeekDays = !window.showPastRaceWeekDays;
    renderRaceWeekHub();
};

function renderTimedCellItems(items, fallbackStr, pillClasses) {
    const pillCls = pillClasses || 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30';
    if (Array.isArray(items) && items.length > 0) {
        return `<ul class="space-y-1.5">${items.map(it => {
            const tag = it && it.timeTag ? String(it.timeTag).trim() : '';
            const txt = it && it.text ? String(it.text).trim() : (typeof it === 'string' ? it : '');
            return `<li class="text-[11px] text-slate-200 leading-snug flex items-start gap-1.5">
                ${tag ? `<span class="inline-block px-1.5 py-0.5 rounded border text-[9px] font-mono font-black uppercase tracking-tight shrink-0 mt-0.5 ${pillCls}">${tag}</span>` : `<span class="text-slate-600 mt-0.5 shrink-0">•</span>`}
                <span>${txt}</span>
            </li>`;
        }).join('')}</ul>`;
    }
    if (fallbackStr) {
        // Highlight inline clock times cleanly for legacy saved playbooks
        const formatted = String(fallbackStr).replace(/\b(\d{1,2}:\d{2}(?:[–-]\d{1,2}:\d{2})?\s*(?:AM|PM))\b/gi, `<span class="inline-block px-1.5 py-0.2 rounded border text-[9px] font-mono font-black ${pillCls}">$1</span>`);
        return `<p class="text-[11px] text-slate-300 leading-relaxed">${formatted}</p>`;
    }
    return `<span class="text-[11px] text-slate-500 italic">—</span>`;
}

// -----------------------------------------------------------------------------
// RENDER FULL RACE WEEK HUB TAB (#tab-race-week)
// -----------------------------------------------------------------------------
function renderRaceWeekHub() {
    const container = document.getElementById('race-week-hub-content');
    if (!container) return;

    const profile = typeof userProfileData !== 'undefined' ? userProfileData : null;
    if (!profile) {
        container.innerHTML = `<div class="p-6 text-center text-xs text-slate-400">Load a race profile to access your Race Week Hub.</div>`;
        return;
    }

    const days = typeof getDaysUntilRace === 'function' ? getDaysUntilRace(profile) : null;
    const targetDate = typeof getProfileTargetDate === 'function' ? getProfileTargetDate(profile) : null;
    const pb = profile.raceWeekPlaybook || null;
    const gearState = profile.raceWeekChecklistState || {};
    const updatedSet = new Set((pb && Array.isArray(pb.lastUpdatedSections)) ? pb.lastUpdatedSections : []);

    const hasMockShift = Boolean(window.__yfDevOverrides && window.__yfDevOverrides.mockWeatherShift);
    const hasRealShift = Boolean(window.__yfWeatherShiftDelta);

    // Header logistics form
    let html = `
        <div class="bg-slate-950/70 border border-slate-800 rounded-2xl p-4 mb-5 space-y-3">
            <div class="flex flex-wrap items-center justify-between gap-2">
                <div class="flex items-center gap-2">
                    <span class="text-xs font-extrabold uppercase tracking-wider text-amber-400">
                        <i class="fa-solid fa-cloud-sun-rain mr-1"></i> Race Logistics, Weather & Course Map
                    </span>
                    ${days !== null ? `<span class="text-[10px] font-black px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30">${days === 0 ? 'Race Day!' : (days > 0 ? `${days}d Out` : 'Completed')}</span>` : ''}
                </div>
                ${targetDate ? `<span class="text-[11px] font-mono text-slate-400">${targetDate}</span>` : ''}
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                <div>
                    <label class="block text-[10px] font-bold text-slate-400 uppercase mb-1">Race Zip Code / City</label>
                    <input type="text" id="rw-input-zip" value="${profile.raceZipCode || ''}" placeholder="e.g. 17070"
                        class="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white font-semibold focus:outline-none focus:border-amber-500">
                </div>
                <div>
                    <label class="block text-[10px] font-bold text-slate-400 uppercase mb-1">Race Start Time</label>
                    <input type="time" id="rw-input-time" value="${profile.raceStartTime || '08:00'}"
                        class="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white font-semibold focus:outline-none focus:border-amber-500">
                </div>
                <div>
                    <label class="block text-[10px] font-bold text-slate-400 uppercase mb-1">Other Week Commitments</label>
                    <input type="text" id="rw-input-notes" value="${(profile.raceWeekNotes || '').replace(/"/g, '&quot;')}" placeholder="e.g. Volleyball Mon 9 PM"
                        class="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white font-semibold focus:outline-none focus:border-amber-500">
                </div>
            </div>

            <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                <label class="flex items-center gap-2.5 px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-dashed border-slate-700 cursor-pointer transition-colors text-xs flex-1">
                    <i class="fa-solid fa-route text-emerald-400"></i>
                    <span id="rw-course-filename" class="${(window.pendingCourseGpxMetrics || window.pendingCourseImageBase64) ? 'text-emerald-400' : 'text-slate-400'} truncate">${window.pendingCourseGpxMetrics ? `GPX Ready: ${window.pendingCourseGpxMetrics.totalDistanceMiles} mi • +${window.pendingCourseGpxMetrics.totalGainFt} ft • ${window.pendingCourseGpxMetrics.totalSharpTurns} turns` : (window.pendingCourseImageBase64 ? 'Course map image ready (Gemini 3.8 Flash)' : 'Upload Course .GPX (Best) or Map Screenshot')}</span>
                    <input type="file" accept=".gpx,application/gpx+xml,image/*" class="hidden" onchange="handleCourseMapFileChange(this)">
                    <img id="rw-course-preview" class="${window.pendingCourseImageBase64 ? '' : 'hidden'} w-8 h-8 rounded object-cover border border-slate-700 shrink-0" />
                </label>

                <button id="rw-generate-btn" onclick="runRaceWeekPlaybookGeneration()"
                    class="px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 font-black text-xs shadow-lg transition-all flex items-center justify-center gap-2 cursor-pointer shrink-0">
                    <i class="fa-solid fa-wand-magic-sparkles"></i> ${pb ? 'Refresh Playbook & Weather' : 'Build Race Week Playbook'}
                </button>
            </div>
        </div>
    `;

    // Weather Shift Alert Banner
    if (hasMockShift || hasRealShift) {
        const shiftText = hasMockShift
            ? 'Forecast shifted to 38°F Heavy Rain + 15 mph NE wind (feels like 30°F).'
            : `Forecast changed to ${window.__yfWeatherShiftDelta.fresh.atStart.tempF}°F ${window.__yfWeatherShiftDelta.fresh.atStart.condition} (${window.__yfWeatherShiftDelta.fresh.atStart.precipProb}% precip).`;
        html += `
            <div class="mb-4 p-3.5 rounded-2xl bg-sky-950/60 border border-sky-500/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div class="flex items-center gap-2.5 text-xs text-sky-200">
                    <i class="fa-solid fa-cloud-showers-heavy text-sky-400 text-base shrink-0"></i>
                    <div>
                        <strong class="text-white block">Weather Forecast Shifted!</strong>
                        <span>${shiftText}</span>
                    </div>
                </div>
                <button onclick="runRaceWeekPlaybookGeneration(true)" class="px-3.5 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-black text-[11px] cursor-pointer shrink-0">
                    Update Gear & Calendar (v${(pb?.icsSequence || 0) + 2})
                </button>
            </div>
        `;
    }

    if (!pb) {
        html += `
            <div class="p-8 rounded-2xl bg-slate-950/40 border border-dashed border-slate-800 text-center space-y-3">
                <div class="w-14 h-14 mx-auto rounded-2xl bg-amber-500/10 border border-amber-500/25 text-amber-400 flex items-center justify-center text-2xl">
                    <i class="fa-solid fa-flag-checkered"></i>
                </div>
                <h3 class="text-base font-extrabold text-white">Your Organized Race Week Playbook</h3>
                <p class="text-xs text-slate-400 max-w-md mx-auto leading-relaxed">
                    Enter your race zip code, start time, and optionally attach a screenshot of your course elevation map. YourFlow will generate your weather-matched gear checklist, low-fiber fueling schedule, mile-by-mile pacing plan, and exportable calendar appointments.
                </p>
            </div>
        `;
        container.innerHTML = html;
        return;
    }

    // Weather Summary Strip + Calendar Actions
    const wx = pb.weatherSnapshot;
    const gearItems = Array.isArray(pb.gearChecklist) ? pb.gearChecklist : [];
    const gearDone = gearItems.filter(g => gearState[g.id]).length;

    html += `
        <div class="mb-4 p-4 rounded-2xl bg-gradient-to-br from-slate-900 via-slate-900 to-amber-950/30 border border-amber-500/25 space-y-3">
            <div class="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <p class="text-xs md:text-sm font-semibold text-slate-200 leading-relaxed flex-1">
                    <i class="fa-solid fa-bullseye text-amber-400 mr-1.5"></i>${pb.summaryBanner || 'Race Week Playbook ready.'}
                </p>
                <div class="flex flex-wrap items-center gap-2 shrink-0">
                    <button onclick="downloadRaceWeekICS()" class="px-3 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/35 text-[11px] font-extrabold flex items-center gap-1.5 cursor-pointer">
                        <i class="fa-solid fa-calendar-plus"></i> Calendar (.ics v${(pb.icsSequence || 0) + 1})
                    </button>
                    <button id="rw-copy-brief-btn" onclick="copyRaceWeekBriefForChat()" class="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-[11px] font-bold flex items-center gap-1.5 cursor-pointer">
                        <i class="fa-regular fa-copy"></i> Copy Brief
                    </button>
                </div>
            </div>
            ${(() => {
                if (!wx || !wx.available || !wx.atStart) {
                    return wx && wx.reason ? `<p class="text-[11px] text-slate-400 italic"><i class="fa-solid fa-circle-info mr-1 text-slate-500"></i>${wx.reason}</p>` : '';
                }
                const distHint = String(userProfileData.targetDistance || userProfileData.dynamicGoalData?.targetDistance || '5K').toLowerCase();
                const gpxMi = Number(pb.coursePacingPlan?.gpxMetrics?.totalDistanceMiles || 0);
                const approxMi = gpxMi > 0 ? gpxMi : (distHint.includes('half') || distHint.includes('13.1') ? 13.1 : (distHint.includes('marathon') || distHint.includes('26.2') ? 26.2 : (distHint.includes('10k') ? 6.2 : 3.1)));
                const wxSlots = approxMi <= 8
                    ? [
                        { lbl: `Start (${wx.atStart.timeLabel})`, d: wx.atStart },
                        ...(wx.plus30m ? [{ lbl: `+30 Min (${wx.plus30m.timeLabel})`, d: wx.plus30m }] : []),
                        { lbl: `+1 Hr (${wx.plus1h?.timeLabel || ''})`, d: wx.plus1h }
                    ].filter(x => x.d)
                    : [
                        { lbl: `Start (${wx.atStart.timeLabel})`, d: wx.atStart },
                        { lbl: `+1 Hr (${wx.plus1h?.timeLabel || ''})`, d: wx.plus1h },
                        { lbl: `+2 Hr (${wx.plus2h?.timeLabel || ''})`, d: wx.plus2h },
                        ...(wx.plus3h ? [{ lbl: `+3 Hr (${wx.plus3h.timeLabel})`, d: wx.plus3h }] : []),
                        ...(approxMi > 15 && wx.plus4h ? [{ lbl: `+4 Hr (${wx.plus4h.timeLabel})`, d: wx.plus4h }] : [])
                    ].filter(x => x.d);
                const gridCols = wxSlots.length >= 5
                    ? 'grid-cols-2 sm:grid-cols-5'
                    : (wxSlots.length === 4 ? 'grid-cols-2 sm:grid-cols-4' : (wxSlots.length === 2 ? 'grid-cols-2' : 'grid-cols-3'));
                return `
            <div class="grid ${gridCols} gap-2 pt-2 border-t border-slate-800/80 text-[11px]">
                ${wxSlots.map(slot => `
                    <div class="bg-slate-950/70 border border-slate-800 rounded-xl p-2 text-center">
                        <span class="block text-[9px] font-bold uppercase text-slate-500">${slot.lbl}</span>
                        <span class="font-black text-slate-100 text-xs">${slot.d.tempF}°F <span class="text-slate-400 font-normal">(FL ${slot.d.feelsLikeF}°)</span></span>
                        <span class="block text-[10px] text-sky-300 truncate">${slot.d.condition} • ${slot.d.precipProb}%</span>
                        <span class="block text-[9px] text-slate-500">${slot.d.windMph} mph ${slot.d.windDir}</span>
                    </div>
                `).join('')}
            </div>`;
            })()}
        </div>
    `;

    // 3 Zero-Duplication Sub-Tab Navigation Pills
    if (!['gameplan', 'gear', 'course'].includes(window.activeRaceWeekSubTab)) {
        window.activeRaceWeekSubTab = 'gameplan';
    }
    const subTabs = [
        { id: 'gameplan', label: 'Game Plan', icon: 'fa-calendar-week', updated: updatedSet.has('dayByDaySchedule') || updatedSet.has('fuelingGuardrails') || updatedSet.has('raceMorningTimeline') },
        { id: 'gear', label: `Gear & Pack (${gearDone}/${gearItems.length})`, icon: 'fa-shirt', updated: updatedSet.has('gearChecklist') || updatedSet.has('gearRuleHeadline') },
        { id: 'course', label: 'Course & Pacing', icon: 'fa-route', updated: updatedSet.has('coursePacingPlan') }
    ];

    html += `<div class="grid grid-cols-3 gap-1.5 bg-slate-950 p-1.5 rounded-2xl border border-slate-800 mb-4">`;
    subTabs.forEach(t => {
        const isActive = window.activeRaceWeekSubTab === t.id;
        html += `
            <button onclick="switchRaceWeekSubTab('${t.id}')" class="relative px-2.5 sm:px-3 py-2 rounded-xl text-[11px] font-extrabold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${isActive ? 'bg-indigo-600 text-white shadow-md' : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'}">
                <i class="fa-solid ${t.icon} text-[10px]"></i>
                <span class="truncate">${t.label}</span>
                ${t.updated ? `<span class="px-1.5 py-0.2 rounded-full bg-emerald-400 text-slate-950 text-[8px] font-black uppercase">New</span>` : ''}
            </button>
        `;
    });
    html += `</div>`;

    // Active Sub-Tab Body
    html += `<div class="mb-5">`;
    if (window.activeRaceWeekSubTab === 'gameplan') {
        const rawSched = Array.isArray(pb.dayByDaySchedule) ? pb.dayByDaySchedule : [];
        const normalizedSched = rawSched.map((day, idx) => {
            const offset = typeof day.offsetDaysFromRace === 'number'
                ? day.offsetDaysFromRace
                : Math.max(0, rawSched.length - 1 - idx);
            return { ...day, offset };
        }).sort((a, b) => b.offset - a.offset);

        const hasCurrentDays = typeof days === 'number' && !isNaN(days);
        const pastRows = hasCurrentDays ? normalizedSched.filter(d => d.offset > days) : [];
        const visibleRows = (!window.showPastRaceWeekDays && pastRows.length > 0)
            ? normalizedSched.filter(d => d.offset <= days)
            : normalizedSched;

        const formatDaysOutCell = (row) => {
            const isToday = hasCurrentDays && row.offset === days;
            const isPast = hasCurrentDays && row.offset > days;
            const numBadge = row.offset === 0
                ? `<span class="inline-flex items-center gap-1 text-xs font-black text-amber-300"><i class="fa-solid fa-flag-checkered text-[10px]"></i> Race Day</span>`
                : `<span class="text-lg font-black font-mono ${isToday ? 'text-amber-300' : 'text-white'} leading-none">${row.offset}</span>`;
            const subLabel = row.dayLabel ? `<span class="block text-[10px] font-bold text-slate-400 mt-0.5">${row.dayLabel}</span>` : '';
            const statePill = isToday
                ? `<span class="inline-block mt-1 px-1.5 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[8px] font-black uppercase tracking-wider">Today</span>`
                : (isPast ? `<span class="inline-block mt-1 px-1.5 py-0.5 rounded-full bg-slate-800 text-slate-400 text-[8px] font-bold uppercase">Done</span>` : '');
            return `${numBadge}${subLabel}${statePill}`;
        };

        html += `<div class="space-y-4">`;

        // Past-days toggle bar (when past days are auto-hidden)
        if (pastRows.length > 0) {
            html += `
                <div class="flex items-center justify-between px-1 text-[11px]">
                    <span class="text-slate-400 font-semibold">${window.showPastRaceWeekDays ? 'Showing full Race Week countdown' : `Showing today through Race Day (${pastRows.length} past ${pastRows.length === 1 ? 'day' : 'days'} hidden)`}</span>
                    <button onclick="toggleShowPastRaceWeekDays()" class="px-2.5 py-1 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-700 text-slate-300 font-bold text-[10px] cursor-pointer">
                        ${window.showPastRaceWeekDays ? 'Hide Past Days' : `Show ${pastRows.length} Past ${pastRows.length === 1 ? 'Day' : 'Days'}`}
                    </button>
                </div>`;
        }

        // DESKTOP / TABLET: Clean 4-Column Countdown Table (sm+)
        html += `
            <div class="hidden sm:block overflow-hidden rounded-2xl border border-slate-800 bg-slate-950/70 shadow-lg">
                <table class="w-full text-left border-collapse">
                    <thead>
                        <tr class="bg-slate-950 border-b border-slate-800 text-[10px] font-black uppercase tracking-wider text-slate-400">
                            <th class="py-3 px-3 w-24 text-center border-r border-slate-800/80 text-amber-400">Days Out</th>
                            <th class="py-3 px-3.5 w-[30%] border-r border-slate-800/80 text-indigo-400"><i class="fa-solid fa-person-running mr-1"></i>Activity</th>
                            <th class="py-3 px-3.5 w-[35%] border-r border-slate-800/80 text-emerald-400"><i class="fa-solid fa-utensils mr-1"></i>Fuel & Fluids</th>
                            <th class="py-3 px-3.5 text-sky-400"><i class="fa-solid fa-bed mr-1"></i>Recovery & Prep</th>
                        </tr>
                    </thead>
                    <tbody class="divide-y divide-slate-800/80">
                        ${visibleRows.map(row => {
                            const isToday = hasCurrentDays && row.offset === days;
                            const isPast = hasCurrentDays && row.offset > days;
                            const rowBg = isToday
                                ? 'bg-indigo-950/35'
                                : (row.offset === 0 ? 'bg-amber-950/15' : (isPast ? 'opacity-50' : ''));
                            return `
                                <tr class="${rowBg} align-top transition-colors hover:bg-slate-900/40">
                                    <td class="py-3.5 px-2.5 text-center border-r border-slate-800/80 ${isToday ? 'border-l-2 border-l-amber-400' : ''}">
                                        ${formatDaysOutCell(row)}
                                    </td>
                                    <td class="py-3 px-3.5 border-r border-slate-800/80">
                                        ${renderTimedCellItems(row.activityItems, row.activityFocus, 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30')}
                                    </td>
                                    <td class="py-3 px-3.5 border-r border-slate-800/80">
                                        ${renderTimedCellItems(row.fuelItems, row.nutritionFocus, 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30')}
                                    </td>
                                    <td class="py-3 px-3.5">
                                        ${renderTimedCellItems(row.recoveryItems, row.recoveryPrep, 'bg-sky-500/15 text-sky-300 border-sky-500/30')}
                                    </td>
                                </tr>
                            `;
                        }).join('')}
                    </tbody>
                </table>
            </div>`;

        // MOBILE (<640px): Compact Stacked Rows with Days Out Left Pill
        html += `
            <div class="sm:hidden space-y-2.5">
                ${visibleRows.map(row => {
                    const isToday = hasCurrentDays && row.offset === days;
                    const isPast = hasCurrentDays && row.offset > days;
                    const cardCls = isToday
                        ? 'bg-indigo-950/40 border-amber-400/70 ring-1 ring-amber-400/30'
                        : (row.offset === 0 ? 'bg-amber-950/20 border-amber-500/40' : (isPast ? 'bg-slate-950/40 border-slate-800 opacity-55' : 'bg-slate-950/70 border-slate-800'));
                    return `
                        <div class="rounded-2xl border p-3 space-y-2.5 ${cardCls}">
                            <div class="flex items-center justify-between border-b border-slate-800/80 pb-2">
                                <div class="flex items-center gap-2">
                                    <span class="px-2 py-0.5 rounded-lg bg-slate-900 border border-slate-700 font-mono text-xs font-black ${row.offset === 0 || isToday ? 'text-amber-300' : 'text-white'}">
                                        ${row.offset === 0 ? '🏁 Race Day' : `${row.offset}d Out`}
                                    </span>
                                    <span class="text-xs font-bold text-slate-300">${row.dayLabel || ''}</span>
                                </div>
                                ${isToday ? `<span class="px-2 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[9px] font-black uppercase">Today</span>` : (isPast ? `<span class="text-[9px] font-bold uppercase text-slate-500">Done</span>` : '')}
                            </div>
                            <div class="space-y-2">
                                <div>
                                    <span class="text-[9px] font-extrabold uppercase tracking-wider text-indigo-400 block mb-0.5"><i class="fa-solid fa-person-running mr-1"></i>Activity</span>
                                    ${renderTimedCellItems(row.activityItems, row.activityFocus, 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30')}
                                </div>
                                <div class="pt-1.5 border-t border-slate-800/60">
                                    <span class="text-[9px] font-extrabold uppercase tracking-wider text-emerald-400 block mb-0.5"><i class="fa-solid fa-utensils mr-1"></i>Fuel & Fluids</span>
                                    ${renderTimedCellItems(row.fuelItems, row.nutritionFocus, 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30')}
                                </div>
                                <div class="pt-1.5 border-t border-slate-800/60">
                                    <span class="text-[9px] font-extrabold uppercase tracking-wider text-sky-400 block mb-0.5"><i class="fa-solid fa-bed mr-1"></i>Recovery & Prep</span>
                                    ${renderTimedCellItems(row.recoveryItems, row.recoveryPrep, 'bg-sky-500/15 text-sky-300 border-sky-500/30')}
                                </div>
                            </div>
                        </div>
                    `;
                }).join('')}
            </div>`;

        // Compact Fueling Guardrails Strip (Non-dated rules — replaces redundant Fuel & Hydrate tab)
        const gr = pb.fuelingGuardrails || {};
        const fluidRule = gr.dailyFluidTarget || pb.hydrationStrategy?.dailyFluidTargetOz || null;
        const avoidRule = gr.avoidDayBefore || pb.fuelingGuide?.avoidFoods || null;
        const morningFuelRule = gr.raceMorningFuel || pb.fuelingGuide?.raceMorningBreakfast || null;

        if (fluidRule || avoidRule || morningFuelRule) {
            html += `
                <div class="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-[11px]">
                    ${fluidRule ? `
                    <div class="p-3 rounded-xl bg-sky-950/25 border border-sky-500/25">
                        <span class="text-[9px] font-black uppercase tracking-wider text-sky-400 block mb-1"><i class="fa-solid fa-droplet mr-1"></i>Daily Fluid Rule</span>
                        <span class="text-slate-200 leading-snug block">${fluidRule}</span>
                    </div>` : ''}
                    ${avoidRule ? `
                    <div class="p-3 rounded-xl bg-rose-950/20 border border-rose-500/25">
                        <span class="text-[9px] font-black uppercase tracking-wider text-rose-400 block mb-1"><i class="fa-solid fa-ban mr-1"></i>Day-Before Avoid</span>
                        <span class="text-slate-200 leading-snug block">${avoidRule}</span>
                    </div>` : ''}
                    ${morningFuelRule ? `
                    <div class="p-3 rounded-xl bg-emerald-950/20 border border-emerald-500/25">
                        <span class="text-[9px] font-black uppercase tracking-wider text-emerald-400 block mb-1"><i class="fa-solid fa-bolt mr-1"></i>Race-Morning Fuel</span>
                        <span class="text-slate-200 leading-snug block">${morningFuelRule}</span>
                    </div>` : ''}
                </div>`;
        }

        // Race-Morning Hour-by-Hour Timeline (Directly below the Countdown Table!)
        const timeline = Array.isArray(pb.raceMorningTimeline) ? pb.raceMorningTimeline : [];
        const calEvents = typeof buildRaceWeekCalendarEvents === 'function' ? buildRaceWeekCalendarEvents(profile, pb) : [];
        if (timeline.length > 0) {
            html += `
                <div class="bg-slate-950/70 border border-amber-500/25 rounded-2xl p-4 space-y-2.5 text-xs">
                    <div class="flex items-center justify-between gap-2">
                        <h4 class="text-xs font-black uppercase tracking-wider text-amber-400"><i class="fa-solid fa-stopwatch mr-1"></i> Race-Morning Hour-by-Hour</h4>
                        <span class="text-[10px] text-slate-400">Appears as Live Checklist on Home on Race Day</span>
                    </div>
                    <div class="space-y-2">
                        ${timeline.map(step => {
                            const matchEv = calEvents.find(e => e.key === step.id);
                            const gcalUrl = matchEv && typeof buildGoogleCalendarEventUrl === 'function' ? buildGoogleCalendarEventUrl(matchEv) : null;
                            return `
                                <div class="flex items-start justify-between gap-3 p-2.5 rounded-xl bg-slate-900/70 border border-slate-800">
                                    <div class="flex items-start gap-3">
                                        <span class="font-mono font-black text-amber-300 text-xs bg-amber-500/10 border border-amber-500/25 px-2 py-1 rounded-lg shrink-0">${step.clockTimeDisplay}</span>
                                        <div>
                                            <span class="font-bold text-slate-100 block">${step.title}</span>
                                            <p class="text-[11px] text-slate-400 mt-0.5">${step.details}</p>
                                        </div>
                                    </div>
                                    ${gcalUrl ? `<a href="${gcalUrl}" target="_blank" rel="noopener" title="Add to Google Calendar" class="text-[10px] font-bold text-slate-400 hover:text-emerald-300 px-2 py-1 rounded-lg bg-slate-950 border border-slate-800 shrink-0"><i class="fa-regular fa-calendar-plus"></i></a>` : ''}
                                </div>
                            `;
                        }).join('')}
                    </div>
                </div>`;
        }

        html += `</div>`;
    } else if (window.activeRaceWeekSubTab === 'gear') {
        html += `<div class="space-y-2.5">`;
        if (pb.gearRuleHeadline) {
            html += `
                <div class="p-3 rounded-xl bg-amber-950/30 border border-amber-500/35 text-xs font-bold text-amber-200 flex items-center gap-2">
                    <i class="fa-solid fa-temperature-half text-amber-400"></i>
                    <span>${pb.gearRuleHeadline}</span>
                </div>`;
        }
        gearItems.forEach(g => {
            const checked = Boolean(gearState[g.id]);
            html += `
                <label onclick="toggleRaceWeekGearItem('${g.id}')" class="flex items-start gap-3 p-3.5 rounded-xl border transition-all cursor-pointer ${checked ? 'bg-emerald-950/20 border-emerald-500/30 opacity-70' : 'bg-slate-950/70 border-slate-800 hover:border-amber-500/40'}">
                    <div class="mt-0.5 w-5 h-5 rounded-md flex items-center justify-center shrink-0 border ${checked ? 'bg-emerald-500 border-emerald-400 text-slate-950' : 'bg-slate-900 border-slate-600 text-transparent'}">
                        <i class="fa-solid fa-check text-[10px] font-black"></i>
                    </div>
                    <div class="flex-1 min-w-0">
                        <div class="flex items-center gap-2 flex-wrap">
                            <span class="text-xs font-extrabold ${checked ? 'line-through text-slate-400' : 'text-slate-100'}">${g.item}</span>
                            <span class="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded bg-slate-800 text-slate-400">${g.category || 'Gear'}</span>
                        </div>
                        <p class="text-[11px] text-slate-400 mt-0.5 leading-relaxed">${g.reason || ''}</p>
                    </div>
                </label>
            `;
        });
        html += `</div>`;
    } else if (window.activeRaceWeekSubTab === 'course') {
        const cp = pb.coursePacingPlan || {};
        const splits = Array.isArray(cp.mileSplits) ? cp.mileSplits : [];
        const gpx = cp.gpxMetrics || null;
        const hasChart = Boolean(gpx && Array.isArray(gpx.elevationProfile) && gpx.elevationProfile.length >= 2);
        const resolvedPacingMode = cp.pacingMode
            || (splits.some(s => /\d+\.\d+\s*[–-]\s*\d+\.\d+/.test(s.mileLabel || '')) ? 'terrain_segments'
                : (splits.some(s => /\d+\s*[–-]\s*\d+/.test(s.mileLabel || '')) ? 'execution_phases' : 'mile_splits'));
        const pacingHeaderTitle = resolvedPacingMode === 'terrain_segments'
            ? 'Course & Terrain Pacing'
            : (resolvedPacingMode === 'execution_phases' ? 'Course & Race Phase Pacing' : 'Course & Mile-by-Mile Pacing');
        const pacingPillClass = resolvedPacingMode === 'terrain_segments'
            ? 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/30'
            : (resolvedPacingMode === 'execution_phases'
                ? 'bg-violet-500/15 text-violet-300 border border-violet-500/30'
                : 'bg-slate-800 text-slate-300 border border-slate-700');
        const pacingPillLabel = resolvedPacingMode === 'terrain_segments'
            ? 'Terrain-Based Pacing'
            : (resolvedPacingMode === 'execution_phases' ? 'Execution Phase Pacing' : 'Mile-by-Mile Splits');

        html += `
            <div class="bg-slate-950/70 border border-indigo-500/25 rounded-2xl p-4 space-y-3 text-xs">
                <div class="flex items-center justify-between gap-2 flex-wrap">
                    <h4 class="text-xs font-black uppercase tracking-wider text-indigo-400"><i class="fa-solid fa-chart-area mr-1"></i> ${pacingHeaderTitle}</h4>
                    <div class="flex items-center gap-1.5 flex-wrap">
                        <span class="text-[9px] font-bold uppercase px-2 py-0.5 rounded-full ${pacingPillClass}">${pacingPillLabel}</span>
                        ${pb.anchorAbilityPace ? `<span class="text-[9px] font-bold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30">Ability Anchor: ~${pb.anchorAbilityPace}/mi</span>` : ''}
                        ${cp.courseSource === 'gpx' || gpx
                            ? `<span class="text-[9px] font-black uppercase px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/35"><i class="fa-solid fa-route mr-1"></i>Exact GPX Telemetry</span>`
                            : (cp.hasCourseMap ? `<span class="text-[9px] font-black uppercase px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">Course Map Analyzed</span>` : '')}
                    </div>
                </div>
                ${hasChart ? `
                <div class="bg-slate-900/80 border border-slate-800 rounded-xl p-3 space-y-2">
                    <div class="flex flex-wrap items-center justify-between gap-2 text-[10px]">
                        <span class="font-bold text-slate-300">${gpx.totalDistanceMiles} mi • Start ${gpx.startEleFt} ft → Peak ${gpx.maxEleFt} ft (Mi ${gpx.peakAtMile}) → Finish ${gpx.finishEleFt} ft</span>
                        <span class="font-mono font-bold text-emerald-400">+${gpx.totalGainFt} ft / -${gpx.totalLossFt} ft • ${gpx.totalSharpTurns} sharp turns</span>
                    </div>
                    <div class="h-36 w-full relative">
                        <canvas id="rw-course-ele-chart"></canvas>
                    </div>
                </div>` : ''}
                <p class="text-slate-300 leading-relaxed">${cp.summary || ''}</p>
                ${(cp.elevationSummary || cp.turnSummary) ? `
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    ${cp.elevationSummary ? `<div class="p-2.5 rounded-xl bg-slate-900/80 border border-slate-800"><span class="text-[9px] font-bold uppercase text-slate-500 block">Elevation</span><span class="text-slate-200">${cp.elevationSummary}</span></div>` : ''}
                    ${cp.turnSummary ? `<div class="p-2.5 rounded-xl bg-slate-900/80 border border-slate-800"><span class="text-[9px] font-bold uppercase text-slate-500 block">Turns & Footing</span><span class="text-slate-200">${cp.turnSummary}</span></div>` : ''}
                </div>` : ''}
                <div class="space-y-2">
                    ${splits.map(m => `
                        <div class="p-3 rounded-xl bg-slate-900/70 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <div>
                                <div class="flex items-center gap-2">
                                    <span class="font-black text-white">${m.mileLabel}</span>
                                    ${m.terrainTag ? `<span class="text-[10px] font-bold px-2 py-0.5 rounded bg-indigo-500/15 text-indigo-300">${m.terrainTag}</span>` : ''}
                                </div>
                                <p class="text-[11px] text-slate-400 mt-1">${m.strategy || ''}</p>
                            </div>
                            <span class="font-mono font-black text-emerald-400 text-sm shrink-0 bg-emerald-500/10 border border-emerald-500/25 px-3 py-1 rounded-lg">${m.targetPace}</span>
                        </div>
                    `).join('')}
                </div>
                ${Array.isArray(cp.courseTips) && cp.courseTips.length > 0 ? `
                <ul class="list-disc list-inside text-[11px] text-slate-400 space-y-1 pt-1">
                    ${cp.courseTips.map(tip => `<li>${tip}</li>`).join('')}
                </ul>` : ''}
            </div>
        `;
    }
    html += `</div>`;

    // Docked "Ask Coach / Update Playbook" Bar (Single lastQA only — no messy chat log!)
    const lastQA = pb.lastQA;
    html += `
        <div class="bg-slate-950 border border-indigo-500/30 rounded-2xl p-4 space-y-3 shadow-xl">
            <div class="flex items-center justify-between">
                <span class="text-[11px] font-black uppercase tracking-wider text-indigo-300 flex items-center gap-1.5">
                    <i class="fa-solid fa-comments text-indigo-400"></i> Ask Coach & Update Playbook In Place
                </span>
            </div>

            ${lastQA ? `
            <div class="p-3 rounded-xl bg-indigo-950/40 border border-indigo-500/25 text-xs space-y-1.5">
                <div class="text-[10px] text-slate-400"><strong class="text-slate-300">Last Question:</strong> "${lastQA.question}"</div>
                <p class="text-slate-100 leading-relaxed">${lastQA.reply}</p>
                ${Array.isArray(lastQA.updatedSections) && lastQA.updatedSections.length > 0 ? `
                <div class="flex flex-wrap gap-1 pt-1">
                    ${lastQA.updatedSections.map(s => `<span class="text-[9px] font-black uppercase px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">Updated: ${s}</span>`).join('')}
                </div>` : ''}
            </div>` : ''}

            ${Array.isArray(window.lastProposedWorkoutUpdates) && window.lastProposedWorkoutUpdates.length > 0 ? `
            <div class="p-3 rounded-xl bg-emerald-950/40 border border-emerald-500/40 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <span class="text-emerald-200 font-semibold"><i class="fa-solid fa-arrows-rotate mr-1.5 text-emerald-400"></i>Coach suggested ${window.lastProposedWorkoutUpdates.length} schedule tweak(s) for your Active Flow.</span>
                <button onclick="applyProposedRaceWeekWorkoutUpdates()" class="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-[11px] cursor-pointer shrink-0">
                    Apply to Active Flow
                </button>
            </div>` : ''}

            <div class="flex flex-wrap gap-1.5">
                <button type="button" onclick="setRaceWeekRefinePrompt('Check my snack/meal: ')" class="text-[10px] font-bold px-2.5 py-1 rounded-full bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-700 cursor-pointer">🍌 Check my meal</button>
                <button type="button" onclick="setRaceWeekRefinePrompt('Swap my Tuesday/Wednesday schedule to: ')" class="text-[10px] font-bold px-2.5 py-1 rounded-full bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-700 cursor-pointer">📅 Adjust schedule</button>
                <button type="button" onclick="setRaceWeekRefinePrompt('My legs/calves feel tight — how should I adjust taper?')" class="text-[10px] font-bold px-2.5 py-1 rounded-full bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-700 cursor-pointer">🦵 Tight legs</button>
                <button type="button" onclick="setRaceWeekRefinePrompt('Analyze this course map and update my mile splits.')" class="text-[10px] font-bold px-2.5 py-1 rounded-full bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-700 cursor-pointer">🗺️ Course map</button>
            </div>

            <div class="flex items-center gap-2">
                <span id="rw-refine-img-pill" class="hidden items-center gap-1 px-2 py-1 rounded-lg bg-slate-900 border border-emerald-500/40 text-[10px] text-emerald-300"></span>
            </div>

            <form onsubmit="submitRaceWeekRefine(event)" class="flex items-center gap-2">
                <label class="w-10 h-10 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-400 hover:text-emerald-300 flex items-center justify-center cursor-pointer shrink-0" title="Attach course .GPX file or photo">
                    <i class="fa-solid fa-paperclip text-sm"></i>
                    <input type="file" id="rw-refine-image-input" accept=".gpx,application/gpx+xml,image/*" class="hidden" onchange="handleRefineImageFileChange(this)">
                </label>
                <input type="text" id="rw-refine-input" placeholder="Ask Coach or tweak your playbook (e.g. 'Swap breakfast to oatmeal')..."
                    class="flex-1 bg-slate-900 border border-slate-700 rounded-xl px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-indigo-500">
                <button type="submit" id="rw-refine-send-btn" class="px-4 h-10 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-black text-xs flex items-center justify-center gap-1.5 cursor-pointer shrink-0">
                    <i class="fa-solid fa-paper-plane text-[11px]"></i> <span class="hidden sm:inline">Update</span>
                </button>
            </form>
        </div>
    `;

    container.innerHTML = html;

    // Render GPX Elevation Area Chart if on Course & Pacing tab
    if (window.activeRaceWeekSubTab === 'course' && pb.coursePacingPlan?.gpxMetrics?.elevationProfile?.length >= 2) {
        renderCourseElevationChart(pb.coursePacingPlan.gpxMetrics.elevationProfile);
    }
}
window.renderRaceWeekHub = renderRaceWeekHub;

function renderCourseElevationChart(profilePoints) {
    const canvas = document.getElementById('rw-course-ele-chart');
    if (!canvas || typeof Chart === 'undefined' || !Array.isArray(profilePoints) || profilePoints.length < 2) return;

    if (window.courseEleChartInstance) {
        window.courseEleChartInstance.destroy();
        window.courseEleChartInstance = null;
    }

    const labels = profilePoints.map(p => `${p.mi} mi`);
    const values = profilePoints.map(p => p.eleFt);
    const minVal = Math.min(...values);
    const maxVal = Math.max(...values);
    const pad = Math.max(10, Math.round((maxVal - minVal) * 0.15));

    const ctx = canvas.getContext('2d');
    window.courseEleChartInstance = new Chart(ctx, {
        type: 'line',
        data: {
            labels,
            datasets: [{
                label: 'Elevation (ft)',
                data: values,
                borderColor: '#34d399',
                backgroundColor: 'rgba(52, 211, 153, 0.16)',
                borderWidth: 2,
                pointRadius: 0,
                pointHoverRadius: 4,
                fill: true,
                tension: 0.3
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            animation: { duration: 250 },
            interaction: { mode: 'index', intersect: false },
            plugins: {
                legend: { display: false },
                tooltip: {
                    backgroundColor: '#0f172a',
                    borderColor: '#334155',
                    borderWidth: 1,
                    callbacks: {
                        label: (c) => `${c.raw} ft`
                    }
                }
            },
            scales: {
                x: {
                    grid: { display: false },
                    ticks: { color: '#64748b', font: { size: 9 }, maxTicksLimit: 6 }
                },
                y: {
                    min: Math.floor((minVal - pad) / 5) * 5,
                    max: Math.ceil((maxVal + pad) / 5) * 5,
                    grid: { color: 'rgba(51, 65, 85, 0.25)' },
                    ticks: {
                        color: '#64748b',
                        font: { size: 9 },
                        callback: (v) => `${v} ft`
                    }
                }
            }
        }
    });
}

// -----------------------------------------------------------------------------
// RACE-DAY LIVE CHECKLIST ON HOME TAB (Time-Highlighted Active Task + Unchecked Persistence)
// -----------------------------------------------------------------------------
function getDefaultRaceMorningTimeline(startTimeStr) {
    const match = String(startTimeStr || '08:00').match(/^(\d{1,2}):(\d{2})/);
    const startMins = match ? (parseInt(match[1], 10) * 60 + parseInt(match[2], 10)) : 480;
    const fmt = (totalM) => {
        const clamped = ((totalM % 1440) + 1440) % 1440;
        const h24 = Math.floor(clamped / 60);
        const m = clamped % 60;
        const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
        const ampm = h24 >= 12 ? 'PM' : 'AM';
        return {
            t24: `${String(h24).padStart(2, '0')}:${String(m).padStart(2, '0')}`,
            disp: `${h12}:${String(m).padStart(2, '0')} ${ampm}`
        };
    };
    const steps = [
        { id: 'rm_wake', offset: -120, title: 'Wake Up & Pre-Race Fuel', details: 'Eat 40–60g familiar fast carbs + 12–16 oz water.' },
        { id: 'rm_fluids', offset: -75, title: 'Finish Main Fluids & Gear Check', details: 'Double-check bib, pins, shoes, anti-chafe, and weather layers.' },
        { id: 'rm_warmup', offset: -35, title: 'Dynamic Warmup & Mobility', details: 'Leg swings, high knees, 6–8 min easy jog + 2–3 quick strides.' },
        { id: 'rm_corral', offset: -10, title: 'Line Up & Toss Warm Layer', details: 'Final small sip of water, deep breath, lock in Mile 1 control.' },
        { id: 'rm_start', offset: 0, title: 'Race Start — Go Time!', details: 'Trust your training, stick to your pacing plan, and enjoy it!' }
    ];
    return steps.map(s => {
        const t = fmt(startMins + s.offset);
        return { id: s.id, clockTime24: t.t24, clockTimeDisplay: t.disp, title: s.title, details: s.details };
    });
}

window.toggleRaceDayTask = async function (taskId) {
    if (!userProfileData || !userId || !db) return;
    const state = { ...(userProfileData.raceDayChecklistState || {}) };
    state[taskId] = !state[taskId];
    userProfileData.raceDayChecklistState = state;
    renderRaceDayLiveChecklist();
    try {
        await db.collection('users').doc(userId).update({
            [`raceDayChecklistState.${taskId}`]: state[taskId]
        });
    } catch (err) {
        console.warn('Race day checklist save error:', err);
    }
};

function renderRaceDayLiveChecklist() {
    const host = document.getElementById('race-day-live-checklist-container');
    if (!host) return;

    const profile = typeof userProfileData !== 'undefined' ? userProfileData : null;
    const activeWorkouts = typeof activePhaseWorkouts !== 'undefined' && Array.isArray(activePhaseWorkouts) ? activePhaseWorkouts : [];
    const days = profile && typeof getDaysUntilRace === 'function' ? getDaysUntilRace(profile) : null;

    const hasCompletedRaceDay = activeWorkouts.some(w => w.isRaceDay && w.completed);
    const shouldShow = profile && profile.primaryGoal === 'race' &&
        profile.journeyStatus !== 'completed' &&
        !hasCompletedRaceDay &&
        days === 0;

    if (!shouldShow) {
        host.classList.add('hidden');
        host.classList.remove('block');
        host.innerHTML = '';
        return;
    }

    const pb = profile.raceWeekPlaybook || {};
    const timeline = (Array.isArray(pb.raceMorningTimeline) && pb.raceMorningTimeline.length > 0)
        ? pb.raceMorningTimeline
        : getDefaultRaceMorningTimeline(profile.raceStartTime || '08:00');
    const taskState = profile.raceDayChecklistState || {};
    const gearItems = Array.isArray(pb.gearChecklist) ? pb.gearChecklist : [];
    const gearState = profile.raceWeekChecklistState || {};
    const gearDone = gearItems.filter(g => gearState[g.id]).length;

    const now = typeof getAppNow === 'function' ? getAppNow() : new Date();
    const nowMins = now.getHours() * 60 + now.getMinutes();

    const parsedSteps = timeline.map((step, idx) => {
        const m = String(step.clockTime24 || '').match(/^(\d{1,2}):(\d{2})/);
        const mins = m ? (parseInt(m[1], 10) * 60 + parseInt(m[2], 10)) : (360 + idx * 30);
        return { ...step, id: step.id || `rm_${idx}`, mins };
    });

    // Determine the active time-window task based on current clock
    let activeIdx = 0;
    for (let i = 0; i < parsedSteps.length; i++) {
        if (nowMins >= parsedSteps[i].mins) activeIdx = i;
    }

    const splits = pb.coursePacingPlan && Array.isArray(pb.coursePacingPlan.mileSplits) ? pb.coursePacingPlan.mileSplits : [];
    const doneCount = parsedSteps.filter(s => taskState[s.id]).length;

    host.classList.remove('hidden');
    const injuryBanner = document.getElementById('home-injury-checkin-banner');
    if (injuryBanner) injuryBanner.classList.add('hidden');
    host.innerHTML = `
        <div class="bg-gradient-to-br from-slate-900 via-slate-900 to-indigo-950/60 border border-amber-500/40 rounded-2xl p-4 shadow-xl space-y-3">
            <div class="flex flex-wrap items-center justify-between gap-2">
                <div class="flex items-center gap-2">
                    <span class="w-7 h-7 rounded-xl bg-amber-500/20 border border-amber-500/40 text-amber-400 flex items-center justify-center text-xs"><i class="fa-solid fa-stopwatch"></i></span>
                    <div>
                        <h3 class="text-xs sm:text-sm font-black text-white tracking-tight">Race-Day Live Checklist</h3>
                        <span class="text-[10px] text-slate-400">${doneCount}/${parsedSteps.length} Complete • Live Clock Highlight</span>
                    </div>
                </div>
                <div class="flex items-center gap-1.5">
                    ${gearItems.length > 0 ? `
                    <button onclick="window.activeRaceWeekSubTab='gear'; switchTab('race-week'); renderRaceWeekHub();" class="px-2.5 py-1 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-700 text-[10px] font-bold ${gearDone === gearItems.length ? 'text-emerald-400' : 'text-amber-300'} cursor-pointer">
                        <i class="fa-solid fa-shirt mr-1"></i>Gear ${gearDone}/${gearItems.length}
                    </button>` : ''}
                    <button onclick="switchTab('race-week')" class="px-2.5 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/35 text-amber-300 text-[10px] font-extrabold cursor-pointer">
                        Hub <i class="fa-solid fa-arrow-right ml-0.5 text-[9px]"></i>
                    </button>
                </div>
            </div>

            ${splits.length > 0 ? `
            <div class="flex items-center gap-1.5 overflow-x-auto pb-0.5 text-[10px]">
                <span class="text-slate-500 font-bold uppercase shrink-0">Splits:</span>
                ${splits.map(m => `<span class="px-2 py-0.5 rounded-md bg-slate-950 border border-indigo-500/30 text-indigo-200 font-mono font-bold shrink-0">${m.mileLabel}: ${m.targetPace}</span>`).join('')}
            </div>` : ''}

            <div class="space-y-2">
                ${parsedSteps.map((step, idx) => {
                    const checked = Boolean(taskState[step.id]);
                    const isActive = idx === activeIdx && !checked;
                    const isOverdueUnchecked = idx < activeIdx && !checked;

                    let rowCls = 'bg-slate-950/60 border-slate-800 hover:border-slate-700';
                    let badgeHtml = '';
                    if (checked) {
                        rowCls = 'bg-emerald-950/15 border-emerald-500/25 opacity-60';
                    } else if (isActive) {
                        rowCls = 'bg-indigo-950/70 border-amber-400 ring-2 ring-amber-400/30 shadow-lg';
                        badgeHtml = `<span class="px-2 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[9px] font-black uppercase animate-pulse">NOW</span>`;
                    } else if (isOverdueUnchecked) {
                        rowCls = 'bg-amber-950/25 border-amber-500/40';
                        badgeHtml = `<span class="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/35 text-[9px] font-bold uppercase">Still To Do</span>`;
                    }

                    return `
                        <div onclick="toggleRaceDayTask('${step.id}')" class="flex items-start gap-3 p-3 rounded-xl border transition-all cursor-pointer ${rowCls}">
                            <div class="mt-0.5 w-5 h-5 rounded-md flex items-center justify-center shrink-0 border ${checked ? 'bg-emerald-500 border-emerald-400 text-slate-950' : (isActive ? 'bg-slate-900 border-amber-400 text-transparent' : 'bg-slate-900 border-slate-600 text-transparent')}">
                                <i class="fa-solid fa-check text-[10px] font-black"></i>
                            </div>
                            <div class="flex-1 min-w-0">
                                <div class="flex items-center gap-2 flex-wrap">
                                    <span class="font-mono text-[11px] font-black ${isActive ? 'text-amber-300' : (checked ? 'text-slate-500' : 'text-indigo-300')}">${step.clockTimeDisplay}</span>
                                    <span class="text-xs font-extrabold ${checked ? 'line-through text-slate-500' : 'text-white'}">${step.title}</span>
                                    ${badgeHtml}
                                </div>
                                ${!checked ? `<p class="text-[11px] text-slate-300 mt-0.5 leading-relaxed">${step.details}</p>` : ''}
                            </div>
                        </div>
                    `;
                }).join('')}
            </div>
        </div>
    `;
}
window.renderRaceDayLiveChecklist = renderRaceDayLiveChecklist;

// Auto-refresh live clock highlight every 60 seconds
setInterval(() => {
    if (typeof renderRaceDayLiveChecklist === 'function') {
        const host = document.getElementById('race-day-live-checklist-container');
        if (host && !host.classList.contains('hidden')) {
            renderRaceDayLiveChecklist();
        }
    }
}, 60000);
