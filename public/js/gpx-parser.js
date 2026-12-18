        function haversineDistance(lat1, lon1, lat2, lon2) {
            const R = 6371e3; // Earth radius in meters
            const phi1 = lat1 * Math.PI / 180;
            const phi2 = lat2 * Math.PI / 180;
            const deltaPhi = (lat2 - lat1) * Math.PI / 180;
            const deltaLambda = (lon2 - lon1) * Math.PI / 180;

            const a = Math.sin(deltaPhi / 2) * Math.sin(deltaPhi / 2) +
                Math.cos(phi1) * Math.cos(phi2) *
                Math.sin(deltaLambda / 2) * Math.sin(deltaLambda / 2);
            const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
            return R * c; // in meters
        }

        function formatPaceFromDecimal(paceDecimal) {
            if (!paceDecimal || !isFinite(paceDecimal) || paceDecimal <= 0) return "0:00";
            let paceMins = Math.floor(paceDecimal);
            let paceSecs = Math.round((paceDecimal - paceMins) * 60);
            if (paceSecs >= 60) {
                paceMins += 1;
                paceSecs = 0;
            }
            return `${paceMins}:${paceSecs < 10 ? '0' + paceSecs : paceSecs}`;
        }

        function formatFinishTimeSeconds(totalSecs) {
            const s = Math.max(0, Math.round(totalSecs || 0));
            const hrs = Math.floor(s / 3600);
            const mins = Math.floor((s % 3600) / 60);
            const secs = s % 60;
            const pad = (n) => (n < 10 ? '0' + n : String(n));
            return hrs > 0 ? `${hrs}:${pad(mins)}:${pad(secs)}` : `${mins}:${pad(secs)}`;
        }
        window.formatFinishTimeSeconds = formatFinishTimeSeconds;

        function getStandardRaceDistanceInfo(profile) {
            const raw = String(profile?.dynamicGoalData?.targetDistance || profile?.targetDistance || '5K').trim();
            const lower = raw.toLowerCase();
            if (lower.includes('ultra') || lower.includes('50k')) {
                return { label: raw || 'Ultra', miles: 31.07, meters: 50000, showHours: true, defaultVictoryWeeks: 2 };
            }
            if (lower.includes('half') || lower.includes('13.1') || lower.includes('21.1')) {
                return { label: 'Half Marathon', miles: 13.11, meters: 21097.5, showHours: true, defaultVictoryWeeks: 1 };
            }
            if (lower.includes('marathon') || lower.includes('26.2') || lower.includes('42.2')) {
                return { label: 'Marathon', miles: 26.22, meters: 42195, showHours: true, defaultVictoryWeeks: 2 };
            }
            if (lower.includes('10k') || lower.includes('10 k') || lower.includes('6.2')) {
                return { label: '10K', miles: 6.21, meters: 10000, showHours: false, defaultVictoryWeeks: 1 };
            }
            if (lower.includes('15k')) {
                return { label: '15K', miles: 9.32, meters: 15000, showHours: true, defaultVictoryWeeks: 1 };
            }
            if (lower.includes('10 mi') || lower.includes('10-mi')) {
                return { label: '10 Mile', miles: 10.0, meters: 16093.44, showHours: true, defaultVictoryWeeks: 1 };
            }
            if (lower.includes('5k') || lower.includes('5 k') || lower.includes('3.1')) {
                return { label: '5K', miles: 3.11, meters: 5000, showHours: false, defaultVictoryWeeks: 1 };
            }
            const numMatch = raw.match(/(\d+(\.\d+)?)/);
            if (numMatch) {
                const n = parseFloat(numMatch[1]);
                if (lower.includes('k')) {
                    const m = n * 1000;
                    const mi = parseFloat((m / 1609.344).toFixed(2));
                    return { label: raw, miles: mi, meters: m, showHours: mi >= 8, defaultVictoryWeeks: mi >= 20 ? 2 : 1 };
                }
                const m = n * 1609.344;
                return { label: raw, miles: parseFloat(n.toFixed(2)), meters: m, showHours: n >= 8, defaultVictoryWeeks: n >= 20 ? 2 : 1 };
            }
            return { label: '5K', miles: 3.11, meters: 5000, showHours: false, defaultVictoryWeeks: 1 };
        }
        window.getStandardRaceDistanceInfo = getStandardRaceDistanceInfo;

        function computeMileSplitsFromSamples(samples, maxMeters = null) {
            if (!Array.isArray(samples) || samples.length < 2) {
                return { splits: [], pacingSummary: null };
            }

            const MILE_METERS = 1609.344;
            // Build capped sample list up to maxMeters (interpolating final endpoint if needed)
            const pts = [];
            for (let i = 0; i < samples.length; i++) {
                const pt = samples[i];
                if (maxMeters && maxMeters > 0 && pt.cumMeters >= maxMeters && i > 0) {
                    const prev = samples[i - 1];
                    const segDist = pt.cumMeters - prev.cumMeters;
                    const segTime = pt.cumSeconds - prev.cumSeconds;
                    const ratio = segDist > 0 ? Math.max(0, Math.min(1, (maxMeters - prev.cumMeters) / segDist)) : 0;
                    pts.push({
                        cumMeters: maxMeters,
                        cumSeconds: prev.cumSeconds + segTime * ratio,
                        hr: pt.hr || prev.hr || null,
                        cad: pt.cad || prev.cad || null,
                        ele: (pt.ele !== null && prev.ele !== null) ? (prev.ele + (pt.ele - prev.ele) * ratio) : (prev.ele ?? pt.ele ?? null)
                    });
                    break;
                }
                pts.push(pt);
            }

            if (pts.length < 2) return { splits: [], pacingSummary: null };
            const totalMeters = pts[pts.length - 1].cumMeters;
            const totalSeconds = pts[pts.length - 1].cumSeconds;
            if (totalMeters < 200 || totalSeconds <= 0) return { splits: [], pacingSummary: null };

            const interpolateAtMeters = (targetM) => {
                if (targetM <= 0) return pts[0];
                if (targetM >= totalMeters) return pts[pts.length - 1];
                for (let i = 1; i < pts.length; i++) {
                    if (pts[i].cumMeters >= targetM) {
                        const prev = pts[i - 1];
                        const cur = pts[i];
                        const segD = cur.cumMeters - prev.cumMeters;
                        const r = segD > 0 ? Math.max(0, Math.min(1, (targetM - prev.cumMeters) / segD)) : 0;
                        return {
                            cumMeters: targetM,
                            cumSeconds: prev.cumSeconds + (cur.cumSeconds - prev.cumSeconds) * r,
                            ele: (cur.ele !== null && prev.ele !== null) ? (prev.ele + (cur.ele - prev.ele) * r) : (prev.ele ?? cur.ele ?? null)
                        };
                    }
                }
                return pts[pts.length - 1];
            };

            const fullMiles = Math.floor(totalMeters / MILE_METERS);
            const remainderMeters = totalMeters - (fullMiles * MILE_METERS);
            const boundaries = [];
            for (let m = 1; m <= fullMiles; m++) {
                boundaries.push({ mile: m, startM: (m - 1) * MILE_METERS, endM: m * MILE_METERS, isPartial: false });
            }
            if (remainderMeters >= 120) {
                boundaries.push({
                    mile: fullMiles + 1,
                    startM: fullMiles * MILE_METERS,
                    endM: totalMeters,
                    isPartial: true
                });
            }

            const splits = boundaries.map(b => {
                const startPt = interpolateAtMeters(b.startM);
                const endPt = interpolateAtMeters(b.endM);
                const distM = Math.max(1, b.endM - b.startM);
                const distMi = distM / MILE_METERS;
                const durSec = Math.max(1, endPt.cumSeconds - startPt.cumSeconds);
                const paceSec = durSec / distMi;

                const hrVals = [];
                let gainM = 0;
                let lossM = 0;
                let prevEle = startPt.ele;
                for (let i = 0; i < pts.length; i++) {
                    const p = pts[i];
                    if (p.cumMeters >= b.startM && p.cumMeters <= b.endM) {
                        if (p.hr) hrVals.push(p.hr);
                        if (p.ele !== null && prevEle !== null) {
                            const dEle = p.ele - prevEle;
                            if (dEle > 0) gainM += dEle;
                            else if (dEle < 0) lossM += Math.abs(dEle);
                        }
                        if (p.ele !== null) prevEle = p.ele;
                    }
                }
                if (endPt.ele !== null && prevEle !== null) {
                    const dEle = endPt.ele - prevEle;
                    if (dEle > 0) gainM += dEle;
                    else if (dEle < 0) lossM += Math.abs(dEle);
                }

                const netEleFt = (startPt.ele !== null && endPt.ele !== null)
                    ? Math.round((endPt.ele - startPt.ele) * 3.28084)
                    : 0;

                return {
                    mile: b.mile,
                    label: b.isPartial ? `+${distMi.toFixed(2)} mi` : `Mile ${b.mile}`,
                    shortLabel: b.isPartial ? `+${distMi.toFixed(2)}` : `M${b.mile}`,
                    isPartial: b.isPartial,
                    distanceMiles: parseFloat(distMi.toFixed(2)),
                    durationSeconds: Math.round(durSec),
                    paceSeconds: Math.round(paceSec),
                    pace: formatPaceFromDecimal(paceSec / 60),
                    avgHeartRate: hrVals.length > 0 ? Math.round(hrVals.reduce((a, c) => a + c, 0) / hrVals.length) : null,
                    maxHeartRate: hrVals.length > 0 ? Math.max(...hrVals) : null,
                    elevationGainFt: Math.round(gainM * 3.28084),
                    elevationLossFt: Math.round(lossM * 3.28084),
                    netElevationFt: netEleFt
                };
            });

            // Compute exact half-by-half split strategy & HR drift
            const halfM = totalMeters / 2;
            const midPt = interpolateAtMeters(halfM);
            const firstHalfSec = midPt.cumSeconds;
            const secondHalfSec = Math.max(1, totalSeconds - firstHalfSec);
            const halfMiles = halfM / MILE_METERS;
            const firstHalfPaceSec = halfMiles > 0 ? (firstHalfSec / halfMiles) : 0;
            const secondHalfPaceSec = halfMiles > 0 ? (secondHalfSec / halfMiles) : 0;
            const splitDiffSec = Math.round(secondHalfPaceSec - firstHalfPaceSec);

            let strategyLabel = 'Even Pacing';
            if (splitDiffSec <= -5) strategyLabel = 'Negative Split';
            else if (splitDiffSec >= 8) strategyLabel = 'Fast Start';

            const firstHalfHrs = pts.filter(p => p.cumMeters <= halfM && p.hr).map(p => p.hr);
            const secondHalfHrs = pts.filter(p => p.cumMeters > halfM && p.hr).map(p => p.hr);
            const firstHalfAvgHr = firstHalfHrs.length > 0 ? Math.round(firstHalfHrs.reduce((a, c) => a + c, 0) / firstHalfHrs.length) : null;
            const secondHalfAvgHr = secondHalfHrs.length > 0 ? Math.round(secondHalfHrs.reduce((a, c) => a + c, 0) / secondHalfHrs.length) : null;
            const hrDriftBpm = (firstHalfAvgHr !== null && secondHalfAvgHr !== null) ? (secondHalfAvgHr - firstHalfAvgHr) : null;

            const fullOnly = splits.filter(s => !s.isPartial);
            const fastestSplit = fullOnly.length > 0 ? fullOnly.reduce((a, b) => (b.paceSeconds < a.paceSeconds ? b : a)) : null;
            const slowestSplit = fullOnly.length > 0 ? fullOnly.reduce((a, b) => (b.paceSeconds > a.paceSeconds ? b : a)) : null;

            return {
                splits,
                pacingSummary: {
                    strategyLabel,
                    splitDiffSec,
                    firstHalfPace: formatPaceFromDecimal(firstHalfPaceSec / 60),
                    secondHalfPace: formatPaceFromDecimal(secondHalfPaceSec / 60),
                    firstHalfAvgHr,
                    secondHalfAvgHr,
                    hrDriftBpm,
                    fastestMile: fastestSplit ? fastestSplit.mile : null,
                    fastestMilePace: fastestSplit ? fastestSplit.pace : null,
                    slowestMile: slowestSplit ? slowestSplit.mile : null,
                    slowestMilePace: slowestSplit ? slowestSplit.pace : null
                }
            };
        }
        window.computeMileSplitsFromSamples = computeMileSplitsFromSamples;

        function computeTrackSummaryFromSamples(samples, maxMeters = null) {
            if (!Array.isArray(samples) || samples.length === 0) return null;

            let totalDistanceMeters = 0;
            let totalDurationSeconds = 0;
            const heartRates = [];
            const cadences = [];
            const elevations = [];

            let hitCap = false;
            for (let i = 0; i < samples.length; i++) {
                const pt = samples[i];
                if (maxMeters && maxMeters > 0 && pt.cumMeters >= maxMeters && i > 0) {
                    const prev = samples[i - 1];
                    const segDist = pt.cumMeters - prev.cumMeters;
                    const segTime = pt.cumSeconds - prev.cumSeconds;
                    const ratio = segDist > 0 ? Math.max(0, Math.min(1, (maxMeters - prev.cumMeters) / segDist)) : 0;
                    totalDistanceMeters = maxMeters;
                    totalDurationSeconds = prev.cumSeconds + segTime * ratio;
                    if (pt.hr) heartRates.push(pt.hr);
                    if (pt.cad) cadences.push(pt.cad);
                    if (pt.ele !== null && prev.ele !== null) {
                        elevations.push(prev.ele + (pt.ele - prev.ele) * ratio);
                    }
                    hitCap = true;
                    break;
                }
                totalDistanceMeters = pt.cumMeters;
                totalDurationSeconds = pt.cumSeconds;
                if (pt.hr) heartRates.push(pt.hr);
                if (pt.cad) cadences.push(pt.cad);
                if (pt.ele !== null) elevations.push(pt.ele);
            }

            if (maxMeters && !hitCap && totalDistanceMeters < maxMeters) {
                return null; // File did not exceed target distance
            }

            const distanceMiles = totalDistanceMeters / 1609.344;
            const paceDecimal = (distanceMiles > 0 && totalDurationSeconds > 0)
                ? (totalDurationSeconds / 60) / distanceMiles
                : 0;
            const paceStr = formatPaceFromDecimal(paceDecimal);

            const avgCadence = cadences.length > 0 ? Math.round(cadences.reduce((a, b) => a + b, 0) / cadences.length) : null;
            const avgHeartRate = heartRates.length > 0 ? Math.round(heartRates.reduce((a, b) => a + b, 0) / heartRates.length) : null;
            const maxHeartRate = heartRates.length > 0 ? Math.max(...heartRates) : null;

            let elevationGainMeters = 0;
            let elevationLossMeters = 0;
            for (let i = 1; i < elevations.length; i++) {
                const diff = elevations[i] - elevations[i - 1];
                if (diff > 0) elevationGainMeters += diff;
                else if (diff < 0) elevationLossMeters += Math.abs(diff);
            }
            const elevationGainFeet = elevationGainMeters * 3.28084;
            const elevationLossFeet = elevationLossMeters * 3.28084;
            const avgGradient = (totalDistanceMeters > 0 && elevationGainMeters > 0)
                ? (elevationGainMeters / totalDistanceMeters) * 100
                : 0;

            const splitAnalysis = computeMileSplitsFromSamples(samples, maxMeters);

            return {
                distance: parseFloat(distanceMiles.toFixed(2)),
                exactDistanceMiles: parseFloat(distanceMiles.toFixed(4)),
                totalDistanceMeters: Math.round(totalDistanceMeters),
                duration: Math.round(totalDurationSeconds),
                durationFormatted: formatFinishTimeSeconds(totalDurationSeconds),
                pace: paceStr,
                paceDecimal: paceDecimal,
                avgCadence: avgCadence,
                avgHeartRate: avgHeartRate,
                maxHeartRate: maxHeartRate,
                elevationGain: parseFloat(elevationGainFeet.toFixed(1)),
                elevationLoss: parseFloat(elevationLossFeet.toFixed(1)),
                avgGradient: parseFloat(avgGradient.toFixed(2)),
                splits: splitAnalysis.splits,
                pacingSummary: splitAnalysis.pacingSummary
            };
        }

        window.computeTrimmedWorkoutStats = function (parsedResult, targetMeters) {
            if (!parsedResult || !Array.isArray(parsedResult.trackSamples) || !targetMeters) return null;
            return computeTrackSummaryFromSamples(parsedResult.trackSamples, targetMeters);
        };

        function extractLocalDateFromTimestamp(tsStr) {
            if (!tsStr) return null;
            const d = new Date(tsStr);
            if (isNaN(d.getTime())) return null;
            const y = d.getFullYear();
            const m = String(d.getMonth() + 1).padStart(2, '0');
            const day = String(d.getDate()).padStart(2, '0');
            return `${y}-${m}-${day}`;
        }

        function extractLocalTimeHHMMFromTimestamp(tsStr) {
            if (!tsStr) return null;
            const d = new Date(tsStr);
            if (isNaN(d.getTime())) return null;
            const hh = String(d.getHours()).padStart(2, '0');
            const mm = String(d.getMinutes()).padStart(2, '0');
            return `${hh}:${mm}`;
        }

        function parseGPX(xmlText, options = {}) {
            const parser = new DOMParser();
            const xmlDoc = parser.parseFromString(xmlText, "text/xml");
            const trkpts = xmlDoc.getElementsByTagName("trkpt");

            if (trkpts.length === 0) {
                throw new Error("No trackpoints found in GPX file.");
            }

            let totalDistanceMeters = 0;
            let totalDurationSeconds = 0;
            let heartRates = [];
            let cadences = [];
            let elevations = [];
            let trackSamples = [];
            let activityDate = null;
            let startTimestamp = null;
            let startLocalTime = null;
            let startLat = null;
            let startLon = null;

            let prevLat = null;
            let prevLon = null;
            let prevTime = null;

            for (let i = 0; i < trkpts.length; i++) {
                const trkpt = trkpts[i];
                const lat = parseFloat(trkpt.getAttribute("lat"));
                const lon = parseFloat(trkpt.getAttribute("lon"));

                if (!isNaN(lat) && !isNaN(lon)) {
                    if (startLat === null) {
                        startLat = lat;
                        startLon = lon;
                    }
                    if (prevLat !== null && prevLon !== null) {
                        totalDistanceMeters += haversineDistance(prevLat, prevLon, lat, lon);
                    }
                    prevLat = lat;
                    prevLon = lon;
                }

                const timeEl = trkpt.getElementsByTagName("time")[0];
                if (timeEl) {
                    if (!activityDate) activityDate = extractLocalDateFromTimestamp(timeEl.textContent);
                    if (!startTimestamp) {
                        startTimestamp = timeEl.textContent.trim();
                        startLocalTime = extractLocalTimeHHMMFromTimestamp(timeEl.textContent);
                    }
                    const currentTime = new Date(timeEl.textContent);
                    if (prevTime !== null) {
                        const diff = (currentTime - prevTime) / 1000;
                        if (diff > 0 && diff < 300) {
                            totalDurationSeconds += diff;
                        }
                    }
                    prevTime = currentTime;
                }

                let eleVal = null;
                const eleEl = trkpt.getElementsByTagName("ele")[0];
                if (eleEl) {
                    const parsedEle = parseFloat(eleEl.textContent);
                    if (!isNaN(parsedEle)) {
                        eleVal = parsedEle;
                        elevations.push(parsedEle);
                    }
                }

                let hr = null;
                let cad = null;

                const hrEl = trkpt.getElementsByTagName("hr")[0] || trkpt.getElementsByTagName("gpxtpx:hr")[0];
                if (hrEl) hr = parseFloat(hrEl.textContent);

                const cadEl = trkpt.getElementsByTagName("cad")[0] || trkpt.getElementsByTagName("gpxtpx:cad")[0];
                if (cadEl) cad = parseFloat(cadEl.textContent);

                if (isNaN(hr) || hr === null || isNaN(cad) || cad === null) {
                    const extensions = trkpt.getElementsByTagName("extensions")[0];
                    if (extensions) {
                        const allChildren = extensions.getElementsByTagName("*");
                        for (let j = 0; j < allChildren.length; j++) {
                            const child = allChildren[j];
                            if (child.localName === 'hr' && (isNaN(hr) || hr === null)) {
                                hr = parseFloat(child.textContent);
                            }
                            if (child.localName === 'cad' && (isNaN(cad) || cad === null)) {
                                cad = parseFloat(child.textContent);
                            }
                        }
                    }
                }

                const validHr = (hr && !isNaN(hr)) ? hr : null;
                const validCad = (cad && !isNaN(cad)) ? cad : null;
                if (validHr) heartRates.push(validHr);
                if (validCad) cadences.push(validCad);

                trackSamples.push({
                    cumMeters: totalDistanceMeters,
                    cumSeconds: totalDurationSeconds,
                    hr: validHr,
                    cad: validCad,
                    ele: eleVal
                });
            }

            if (totalDurationSeconds === 0 && trkpts.length > 1) {
                const startTimeEl = trkpts[0].getElementsByTagName("time")[0];
                const endTimeEl = trkpts[trkpts.length - 1].getElementsByTagName("time")[0];
                if (startTimeEl && endTimeEl) {
                    const start = new Date(startTimeEl.textContent);
                    const end = new Date(endTimeEl.textContent);
                    totalDurationSeconds = (end - start) / 1000;
                }
            }

            // Samsung Health & watch-export <exerciseinfo> summary calibration (captures pre-GPS-lock start seconds & watch distance)
            let calibratedElevationGainMeters = null;
            const exInfoEl = xmlDoc.getElementsByTagName("exerciseinfo")[0];
            if (exInfoEl) {
                const infoDistEl = exInfoEl.getElementsByTagName("distance")[0];
                const infoDurEl = exInfoEl.getElementsByTagName("duration")[0];
                const infoEleEl = exInfoEl.getElementsByTagName("elevationgain")[0];
                const infoSpeedEl = exInfoEl.getElementsByTagName("avgspeed")[0];

                const infoDistMeters = infoDistEl ? parseFloat(infoDistEl.textContent) : NaN;
                // Samsung Health stores duration in milliseconds (e.g., 1449421 = 1449.4s)
                const rawInfoDur = infoDurEl ? parseFloat(infoDurEl.textContent) : NaN;
                const infoDurSec = !isNaN(rawInfoDur) ? (rawInfoDur > 86400 ? rawInfoDur / 1000 : rawInfoDur) : NaN;
                const infoSpeed = infoSpeedEl ? parseFloat(infoSpeedEl.textContent) : NaN;
                const infoEleGain = infoEleEl ? parseFloat(infoEleEl.textContent) : NaN;

                if (!isNaN(infoEleGain) && infoEleGain >= 0) {
                    calibratedElevationGainMeters = infoEleGain;
                }

                if (!isNaN(infoDistMeters) && infoDistMeters > 0 && trackSamples.length > 1) {
                    const rawTrackDist = totalDistanceMeters;
                    const rawTrackDur = totalDurationSeconds;
                    const preLockSec = (!isNaN(infoDurSec) && infoDurSec > rawTrackDur && (infoDurSec - rawTrackDur) <= 60)
                        ? (infoDurSec - rawTrackDur)
                        : 0;
                    const avgSpd = (!isNaN(infoSpeed) && infoSpeed > 0)
                        ? infoSpeed
                        : (infoDurSec > 0 ? infoDistMeters / infoDurSec : 0);
                    const preLockDist = Math.min(infoDistMeters * 0.15, preLockSec * avgSpd);
                    const remainingTargetDist = Math.max(0, infoDistMeters - preLockDist);
                    const distScale = rawTrackDist > 0 ? (remainingTargetDist / rawTrackDist) : 1;

                    // Calibrate trackSamples so cumulative distance & time match watch totals cleanly
                    if (preLockSec > 0 || Math.abs(distScale - 1) > 0.002) {
                        const calibrated = [];
                        if (preLockSec > 0) {
                            calibrated.push({
                                cumMeters: 0,
                                cumSeconds: 0,
                                hr: trackSamples[0].hr,
                                cad: trackSamples[0].cad,
                                ele: trackSamples[0].ele
                            });
                        }
                        for (let i = 0; i < trackSamples.length; i++) {
                            const s = trackSamples[i];
                            calibrated.push({
                                cumMeters: preLockDist + (s.cumMeters * distScale),
                                cumSeconds: preLockSec + s.cumSeconds,
                                hr: s.hr,
                                cad: s.cad,
                                ele: s.ele
                            });
                        }
                        trackSamples = calibrated;
                        totalDistanceMeters = infoDistMeters;
                        if (!isNaN(infoDurSec) && infoDurSec > 0) {
                            totalDurationSeconds = infoDurSec;
                        }
                    }
                }
            }

            const distanceMiles = totalDistanceMeters / 1609.344;
            let paceDecimal = 0;
            let paceStr = "0:00";
            if (distanceMiles > 0 && totalDurationSeconds > 0) {
                paceDecimal = (totalDurationSeconds / 60) / distanceMiles;
                paceStr = formatPaceFromDecimal(paceDecimal);
            }

            let avgCadence = 0;
            if (cadences.length > 0) {
                avgCadence = Math.round(cadences.reduce((a, b) => a + b, 0) / cadences.length);
            }

            let avgHeartRate = 0;
            let maxHeartRate = 0;
            if (heartRates.length > 0) {
                avgHeartRate = Math.round(heartRates.reduce((a, b) => a + b, 0) / heartRates.length);
                maxHeartRate = Math.max(...heartRates);
            }

            let elevationGainMeters = 0;
            let elevationLossMeters = 0;
            if (calibratedElevationGainMeters !== null) {
                elevationGainMeters = calibratedElevationGainMeters;
            } else if (elevations.length > 1) {
                for (let i = 1; i < elevations.length; i++) {
                    const diff = elevations[i] - elevations[i - 1];
                    if (diff > 0) elevationGainMeters += diff;
                }
            }
            if (elevations.length > 1) {
                for (let i = 1; i < elevations.length; i++) {
                    const diff = elevations[i] - elevations[i - 1];
                    if (diff < 0) elevationLossMeters += Math.abs(diff);
                }
            }
            const elevationGainFeet = elevationGainMeters * 3.28084;
            const elevationLossFeet = elevationLossMeters * 3.28084;

            let avgGradient = 0;
            if (totalDistanceMeters > 0 && elevationGainMeters > 0) {
                avgGradient = (elevationGainMeters / totalDistanceMeters) * 100;
            }

            const fullSplits = computeMileSplitsFromSamples(trackSamples, null);
            const trimmed = (options && options.trimToMeters && totalDistanceMeters > options.trimToMeters + 10)
                ? computeTrackSummaryFromSamples(trackSamples, options.trimToMeters)
                : null;

            return {
                distance: parseFloat(distanceMiles.toFixed(2)),
                exactDistanceMiles: parseFloat(distanceMiles.toFixed(4)),
                totalDistanceMeters: Math.round(totalDistanceMeters),
                duration: Math.round(totalDurationSeconds),
                durationFormatted: formatFinishTimeSeconds(totalDurationSeconds),
                pace: paceStr,
                paceDecimal: paceDecimal,
                avgCadence: avgCadence || null,
                avgHeartRate: avgHeartRate || null,
                maxHeartRate: maxHeartRate || null,
                elevationGain: parseFloat(elevationGainFeet.toFixed(1)),
                elevationLoss: parseFloat(elevationLossFeet.toFixed(1)),
                avgGradient: parseFloat(avgGradient.toFixed(2)),
                activityDate: activityDate,
                startTimestamp: startTimestamp,
                startLocalTime: startLocalTime,
                startLat: startLat,
                startLon: startLon,
                splits: fullSplits.splits,
                pacingSummary: fullSplits.pacingSummary,
                trimmed: trimmed,
                trackSamples: trackSamples
            };
        }

        function parseTCX(xmlText, options = {}) {
            const parser = new DOMParser();
            const xmlDoc = parser.parseFromString(xmlText, "text/xml");
            const trackpoints = xmlDoc.getElementsByTagName("Trackpoint");

            if (trackpoints.length === 0) {
                throw new Error("No trackpoints found in TCX file.");
            }

            let totalDistanceMeters = 0;
            let totalDurationSeconds = 0;
            let heartRates = [];
            let cadences = [];
            let elevations = [];
            let trackSamples = [];
            let activityDate = null;
            let startTimestamp = null;
            let startLocalTime = null;
            let startLat = null;
            let startLon = null;

            let prevTime = null;
            let startDistance = null;
            let endDistance = null;

            for (let i = 0; i < trackpoints.length; i++) {
                const tp = trackpoints[i];

                if (startLat === null) {
                    const latEl = tp.getElementsByTagName("LatitudeDegrees")[0];
                    const lonEl = tp.getElementsByTagName("LongitudeDegrees")[0];
                    if (latEl && lonEl) {
                        const la = parseFloat(latEl.textContent);
                        const lo = parseFloat(lonEl.textContent);
                        if (!isNaN(la) && !isNaN(lo)) {
                            startLat = la;
                            startLon = lo;
                        }
                    }
                }

                const distEl = tp.getElementsByTagName("DistanceMeters")[0];
                if (distEl) {
                    const dist = parseFloat(distEl.textContent);
                    if (!isNaN(dist)) {
                        if (startDistance === null) startDistance = dist;
                        endDistance = dist;
                        totalDistanceMeters = Math.max(0, endDistance - startDistance);
                    }
                }

                const timeEl = tp.getElementsByTagName("Time")[0];
                if (timeEl) {
                    if (!activityDate) activityDate = extractLocalDateFromTimestamp(timeEl.textContent);
                    if (!startTimestamp) {
                        startTimestamp = timeEl.textContent.trim();
                        startLocalTime = extractLocalTimeHHMMFromTimestamp(timeEl.textContent);
                    }
                    const currentTime = new Date(timeEl.textContent);
                    if (prevTime !== null) {
                        const diff = (currentTime - prevTime) / 1000;
                        if (diff > 0 && diff < 300) {
                            totalDurationSeconds += diff;
                        }
                    }
                    prevTime = currentTime;
                }

                let eleVal = null;
                const altEl = tp.getElementsByTagName("AltitudeMeters")[0];
                if (altEl) {
                    const altVal = parseFloat(altEl.textContent);
                    if (!isNaN(altVal)) {
                        eleVal = altVal;
                        elevations.push(altVal);
                    }
                }

                let validHr = null;
                const hrEl = tp.getElementsByTagName("HeartRateBpm")[0];
                if (hrEl) {
                    const valEl = hrEl.getElementsByTagName("Value")[0];
                    if (valEl) {
                        const hr = parseFloat(valEl.textContent);
                        if (!isNaN(hr)) {
                            validHr = hr;
                            heartRates.push(hr);
                        }
                    }
                }

                let validCad = null;
                const cadEl = tp.getElementsByTagName("Cadence")[0];
                if (cadEl) {
                    const cad = parseFloat(cadEl.textContent);
                    if (!isNaN(cad)) {
                        validCad = cad;
                        cadences.push(cad);
                    }
                }

                trackSamples.push({
                    cumMeters: totalDistanceMeters,
                    cumSeconds: totalDurationSeconds,
                    hr: validHr,
                    cad: validCad,
                    ele: eleVal
                });
            }

            if (startDistance !== null && endDistance !== null) {
                totalDistanceMeters = endDistance - startDistance;
            }

            if (totalDurationSeconds === 0 && trackpoints.length > 1) {
                const startTimeEl = trackpoints[0].getElementsByTagName("Time")[0];
                const endTimeEl = trackpoints[trackpoints.length - 1].getElementsByTagName("Time")[0];
                if (startTimeEl && endTimeEl) {
                    const start = new Date(startTimeEl.textContent);
                    const end = new Date(endTimeEl.textContent);
                    totalDurationSeconds = (end - start) / 1000;
                }
            }

            const distanceMiles = totalDistanceMeters / 1609.344;
            let paceDecimal = 0;
            let paceStr = "0:00";
            if (distanceMiles > 0 && totalDurationSeconds > 0) {
                paceDecimal = (totalDurationSeconds / 60) / distanceMiles;
                paceStr = formatPaceFromDecimal(paceDecimal);
            }

            let avgCadence = 0;
            if (cadences.length > 0) {
                avgCadence = Math.round(cadences.reduce((a, b) => a + b, 0) / cadences.length);
            }

            let avgHeartRate = 0;
            let maxHeartRate = 0;
            if (heartRates.length > 0) {
                avgHeartRate = Math.round(heartRates.reduce((a, b) => a + b, 0) / heartRates.length);
                maxHeartRate = Math.max(...heartRates);
            }

            let elevationGainMeters = 0;
            let elevationLossMeters = 0;
            if (elevations.length > 1) {
                for (let i = 1; i < elevations.length; i++) {
                    const diff = elevations[i] - elevations[i - 1];
                    if (diff > 0) elevationGainMeters += diff;
                    else if (diff < 0) elevationLossMeters += Math.abs(diff);
                }
            }
            const elevationGainFeet = elevationGainMeters * 3.28084;
            const elevationLossFeet = elevationLossMeters * 3.28084;

            let avgGradient = 0;
            if (totalDistanceMeters > 0 && elevationGainMeters > 0) {
                avgGradient = (elevationGainMeters / totalDistanceMeters) * 100;
            }

            const fullSplits = computeMileSplitsFromSamples(trackSamples, null);
            const trimmed = (options && options.trimToMeters && totalDistanceMeters > options.trimToMeters + 10)
                ? computeTrackSummaryFromSamples(trackSamples, options.trimToMeters)
                : null;

            return {
                distance: parseFloat(distanceMiles.toFixed(2)),
                exactDistanceMiles: parseFloat(distanceMiles.toFixed(4)),
                totalDistanceMeters: Math.round(totalDistanceMeters),
                duration: Math.round(totalDurationSeconds),
                durationFormatted: formatFinishTimeSeconds(totalDurationSeconds),
                pace: paceStr,
                paceDecimal: paceDecimal,
                avgCadence: avgCadence || null,
                avgHeartRate: avgHeartRate || null,
                maxHeartRate: maxHeartRate || null,
                elevationGain: parseFloat(elevationGainFeet.toFixed(1)),
                elevationLoss: parseFloat(elevationLossFeet.toFixed(1)),
                avgGradient: parseFloat(avgGradient.toFixed(2)),
                activityDate: activityDate,
                startTimestamp: startTimestamp,
                startLocalTime: startLocalTime,
                startLat: startLat,
                startLon: startLon,
                splits: fullSplits.splits,
                pacingSummary: fullSplits.pacingSummary,
                trimmed: trimmed,
                trackSamples: trackSamples
            };
        }

        function parseGenericWorkout(text) {
            const lines = text.split('\n');
            let distance = null;
            let duration = null;
            let pace = null;
            let avgCadence = null;
            let avgHeartRate = null;

            for (let line of lines) {
                const parts = line.split(':');
                if (parts.length >= 2) {
                    const key = parts[0].trim().toLowerCase();
                    const val = parts.slice(1).join(':').trim();
                    if (key.includes('distance') || key.includes('dist')) {
                        distance = parseFloat(val);
                    } else if (key.includes('duration') || key.includes('time')) {
                        if (val.includes(':')) {
                            const tParts = val.split(':');
                            if (tParts.length === 2) duration = parseInt(tParts[0]) * 60 + parseInt(tParts[1]);
                            else if (tParts.length === 3) duration = parseInt(tParts[0]) * 3600 + parseInt(tParts[1]) * 60 + parseInt(tParts[2]);
                        } else {
                            duration = parseFloat(val);
                        }
                    } else if (key.includes('pace') || key.includes('speed')) {
                        pace = val;
                    } else if (key.includes('cadence') || key.includes('cad')) {
                        avgCadence = parseInt(val);
                    } else if (key.includes('heart') || key.includes('hr')) {
                        avgHeartRate = parseInt(val);
                    }
                }
            }

            if (distance === null || isNaN(distance)) {
                throw new Error("Could not parse generic file: missing distance.");
            }

            return {
                distance: distance,
                duration: duration || 0,
                pace: pace || "8:10",
                avgCadence: avgCadence,
                avgHeartRate: avgHeartRate,
                elevationGain: 0,
                avgGradient: 0
            };
        }

        function parseWorkoutFile(file, options = {}) {
            return new Promise((resolve, reject) => {
                const reader = new FileReader();
                reader.onload = function (e) {
                    const content = e.target.result;
                    const fileName = file.name;
                    const fileExtension = fileName.split('.').pop().toLowerCase();

                    try {
                        if (fileExtension === 'gpx') {
                            const parsedData = parseGPX(content, options);
                            resolve({ fileName, format: 'GPX', ...parsedData });
                        } else if (fileExtension === 'tcx') {
                            const parsedData = parseTCX(content, options);
                            resolve({ fileName, format: 'TCX', ...parsedData });
                        } else if (fileExtension === 'json') {
                            const parsedData = JSON.parse(content);
                            resolve({ fileName, format: 'JSON', ...parsedData });
                        } else {
                            const parsedData = parseGenericWorkout(content);
                            resolve({ fileName, format: 'TXT', ...parsedData });
                        }
                    } catch (err) {
                        reject(err);
                    }
                };
                reader.onerror = () => reject(new Error("File reading error"));
                reader.readAsText(file);
            });
        }

        // Firebase Sync Infrastructure Setup
        let auth = typeof firebase !== 'undefined' && firebase.auth ? firebase.auth() : null;
        let db = typeof window.db !== 'undefined' ? window.db : null;
        let userId = ""; // Athlete ID tracker
        let userProfileData = null;
        let activePhaseWorkouts = [];
        let cachedHistoryWorkouts = [];
        let historyFetchedForUser = null;
        let activeUserListener = null;
        let activeWorkoutsListener = null;
        let syncTimeoutHandle = null;
        let paceChartInstance = null;
        let volumeChartInstance = null;

        // Initialize Firebase
        if (typeof __firebase_config !== 'undefined') {
            try {
                const configBlock = JSON.parse(__firebase_config);
                const firebaseInstanceApp = firebase.initializeApp(configBlock);
                db = firebase.firestore(firebaseInstanceApp);
                auth = firebase.auth(firebaseInstanceApp);
                console.log("Firebase linked securely.");
            } catch (err) {
                console.error("Firebase initialization mismatch error: ", err);
            }
        }

        // 1. Profile Switcher & Real-Time Sync Handshake

        // -----------------------------------------------------------------------------
        // RACE COURSE GPX ANALYZER (Deterministic Elevation, Grade, Turns & Wind Bearing)
        // Supports both <trkpt> (tracks) and <rtept> (routes)
        // -----------------------------------------------------------------------------
        function calculateBearingDeg(lat1, lon1, lat2, lon2) {
            const toRad = d => (d * Math.PI) / 180;
            const phi1 = toRad(lat1);
            const phi2 = toRad(lat2);
            const dLon = toRad(lon2 - lon1);
            const y = Math.sin(dLon) * Math.cos(phi2);
            const x = Math.cos(phi1) * Math.sin(phi2) - Math.sin(phi1) * Math.cos(phi2) * Math.cos(dLon);
            const brng = (Math.atan2(y, x) * 180) / Math.PI;
            return (brng + 360) % 360;
        }

        function bearingDegToCompass(deg) {
            const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
            return dirs[Math.round(((deg % 360) / 45)) % 8];
        }

        function buildCourseMetricsFromRaw(raw, elevationSource) {
            const hasElevation = raw.some(p => p.eleFt !== null);
            // Smooth elevation to remove GPS/DEM stair-step jitter
            if (hasElevation) {
                let lastEle = raw.find(p => p.eleFt !== null).eleFt;
                raw.forEach(p => {
                    if (p.eleFt === null) p.eleFt = lastEle;
                    else lastEle = p.eleFt;
                });
                const windowRadius = elevationSource === 'open-meteo-dem' ? 2 : 1;
                const smoothed = raw.map((p, idx) => {
                    let sum = 0;
                    let cnt = 0;
                    for (let j = idx - windowRadius; j <= idx + windowRadius; j++) {
                        const safeIdx = Math.max(0, Math.min(raw.length - 1, j));
                        sum += raw[safeIdx].eleFt;
                        cnt++;
                    }
                    return sum / cnt;
                });
                raw.forEach((p, idx) => { p.eleFt = smoothed[idx]; });
            }

            // Detect real sharp turns (>= 65 deg heading change across ~25m chords)
            const chordPts = [raw[0]];
            for (let i = 1; i < raw.length; i++) {
                if (raw[i].distM - chordPts[chordPts.length - 1].distM >= 25) {
                    chordPts.push(raw[i]);
                }
            }
            if (chordPts[chordPts.length - 1] !== raw[raw.length - 1]) {
                chordPts.push(raw[raw.length - 1]);
            }

            const turnMiles = [];
            for (let i = 1; i < chordPts.length - 1; i++) {
                const b1 = calculateBearingDeg(chordPts[i - 1].lat, chordPts[i - 1].lon, chordPts[i].lat, chordPts[i].lon);
                const b2 = calculateBearingDeg(chordPts[i].lat, chordPts[i].lon, chordPts[i + 1].lat, chordPts[i + 1].lon);
                let delta = Math.abs(b2 - b1);
                if (delta > 180) delta = 360 - delta;
                if (delta >= 65) {
                    turnMiles.push(chordPts[i].distMi);
                }
            }

            const totalDistanceMiles = parseFloat((raw[raw.length - 1].distM / 1609.344).toFixed(2));
            const hysteresisFt = elevationSource === 'open-meteo-dem' ? 4.5 : 2.0;
            let totalGainFt = 0;
            let totalLossFt = 0;
            let minEleFt = hasElevation ? raw[0].eleFt : null;
            let maxEleFt = hasElevation ? raw[0].eleFt : null;
            let peakAtMile = 0;

            if (hasElevation) {
                let anchorEle = raw[0].eleFt;
                for (let i = 1; i < raw.length; i++) {
                    const e = raw[i].eleFt;
                    if (e < minEleFt) minEleFt = e;
                    if (e > maxEleFt) {
                        maxEleFt = e;
                        peakAtMile = raw[i].distMi;
                    }
                    const diff = e - anchorEle;
                    if (Math.abs(diff) >= hysteresisFt) {
                        if (diff > 0) totalGainFt += diff;
                        else totalLossFt += Math.abs(diff);
                        anchorEle = e;
                    }
                }
            }

            // Shared aggregator for both fixed mile buckets and dynamic terrain segments
            const summarizeCourseSlice = (startMi, endMi, isLast) => {
                const segPts = raw.filter(p => p.distMi >= startMi && p.distMi <= endMi);
                const firstPt = segPts[0] || raw[0];
                const lastPt = segPts[segPts.length - 1] || raw[raw.length - 1];

                let segGain = 0;
                let segLoss = 0;
                if (hasElevation && segPts.length > 1) {
                    let aEle = segPts[0].eleFt;
                    for (let k = 1; k < segPts.length; k++) {
                        const d = segPts[k].eleFt - aEle;
                        if (Math.abs(d) >= hysteresisFt) {
                            if (d > 0) segGain += d;
                            else segLoss += Math.abs(d);
                            aEle = segPts[k].eleFt;
                        }
                    }
                }

                const netFt = hasElevation ? Math.round(lastPt.eleFt - firstPt.eleFt) : 0;
                const segDistMi = Math.max(0.05, endMi - startMi);
                const avgGradePct = hasElevation ? parseFloat(((netFt / (segDistMi * 5280)) * 100).toFixed(1)) : 0;
                const segTurns = turnMiles.filter(tm => tm >= startMi && (isLast ? tm <= endMi : tm < endMi)).length;

                let sumSin = 0;
                let sumCos = 0;
                for (let k = 1; k < segPts.length; k++) {
                    const brng = calculateBearingDeg(segPts[k - 1].lat, segPts[k - 1].lon, segPts[k].lat, segPts[k].lon);
                    const w = segPts[k].distM - segPts[k - 1].distM;
                    sumSin += Math.sin((brng * Math.PI) / 180) * w;
                    sumCos += Math.cos((brng * Math.PI) / 180) * w;
                }
                const domDeg = ((Math.atan2(sumSin, sumCos) * 180) / Math.PI + 360) % 360;
                const dominantHeading = bearingDegToCompass(domDeg);

                return {
                    distMiles: parseFloat(segDistMi.toFixed(2)),
                    startEleFt: hasElevation ? Math.round(firstPt.eleFt) : null,
                    endEleFt: hasElevation ? Math.round(lastPt.eleFt) : null,
                    gainFt: Math.round(segGain),
                    lossFt: Math.round(segLoss),
                    netFt,
                    avgGradePct,
                    sharpTurns: segTurns,
                    dominantHeading
                };
            };

            // Build mile-by-mile breakdowns (roll tiny <0.25 mi final stub like 5K's 0.11 mi into last full mile)
            const fullMiles = Math.floor(totalDistanceMiles);
            const remainder = totalDistanceMiles - fullMiles;
            const bucketCount = fullMiles === 0 ? 1 : (remainder >= 0.25 ? fullMiles + 1 : fullMiles);

            const mileBreakdowns = [];
            for (let m = 0; m < bucketCount; m++) {
                const startMi = m;
                const isLast = m === bucketCount - 1;
                const endMi = isLast ? totalDistanceMiles : (m + 1);
                let mileLabel = `Mile ${m + 1}`;
                if (isLast && remainder > 0.04 && remainder < 0.25 && fullMiles > 0) {
                    mileLabel = `Mile ${m + 1} + Kick`;
                } else if (isLast && fullMiles > 0 && remainder >= 0.25) {
                    mileLabel = `Final ${remainder.toFixed(2)} mi`;
                }

                mileBreakdowns.push({
                    mileLabel,
                    ...summarizeCourseSlice(startMi, endMi, isLast)
                });
            }

            // Downsample ~40 points for compact Firestore storage + Chart.js area elevation graph
            const elevationProfile = [];
            if (hasElevation) {
                const sampleTarget = Math.min(40, raw.length);
                for (let s = 0; s < sampleTarget; s++) {
                    const idx = Math.min(raw.length - 1, Math.round((s / Math.max(1, sampleTarget - 1)) * (raw.length - 1)));
                    elevationProfile.push({
                        mi: parseFloat(raw[idx].distMi.toFixed(2)),
                        eleFt: Math.round(raw[idx].eleFt)
                    });
                }
            }

            // Detect whether elevation meaningfully affects pacing (distance-normalized so flat marathons
            // with 1-2 minor overpasses stay in even-split/execution-phase mode rather than noisy terrain splits).
            const eleRangeFt = hasElevation ? Math.round(maxEleFt - minEleFt) : 0;
            const verticalLoadFt = Math.max(Math.round(totalGainFt), Math.round(totalLossFt));
            const verticalPerMile = totalDistanceMiles > 0 ? (verticalLoadFt / totalDistanceMiles) : 0;
            const maxSingleMileEleChange = mileBreakdowns.reduce(
                (acc, m) => Math.max(acc, m.gainFt || 0, m.lossFt || 0, Math.abs(m.netFt || 0)),
                0
            );
            const isTerrainSignificant = hasElevation && raw.length >= 4 && (
                (verticalLoadFt >= 40 && verticalPerMile >= 12) ||
                (eleRangeFt >= 50 && verticalPerMile >= 6) ||
                maxSingleMileEleChange >= 45
            );
            const terrainSegments = [];

            if (isTerrainSignificant) {
                const minSegMi = Math.max(0.35, totalDistanceMiles * 0.14);
                const maxSegs = Math.min(7, Math.max(5, Math.ceil(totalDistanceMiles / 2)));
                const devThresholdFt = Math.max(15, Math.round(eleRangeFt * 0.16));

                let cuts = [0, raw.length - 1];
                for (let iter = 0; iter < maxSegs - 1; iter++) {
                    let bestIdx = -1;
                    let bestDev = 0;
                    for (let c = 0; c < cuts.length - 1; c++) {
                        const i0 = cuts[c];
                        const i1 = cuts[c + 1];
                        const p0 = raw[i0];
                        const p1 = raw[i1];
                        const spanMi = p1.distMi - p0.distMi;
                        if (spanMi < minSegMi * 1.8) continue;

                        for (let i = i0 + 1; i < i1; i++) {
                            const pi = raw[i];
                            if ((pi.distMi - p0.distMi) < minSegMi || (p1.distMi - pi.distMi) < minSegMi) continue;
                            const t = (pi.distMi - p0.distMi) / spanMi;
                            const interpEle = p0.eleFt + t * (p1.eleFt - p0.eleFt);
                            const dev = Math.abs(pi.eleFt - interpEle);
                            if (dev > bestDev) {
                                bestDev = dev;
                                bestIdx = i;
                            }
                        }
                    }
                    if (bestIdx !== -1 && bestDev >= devThresholdFt) {
                        cuts.push(bestIdx);
                        cuts.sort((a, b) => a - b);
                    } else {
                        break;
                    }
                }

                if (cuts.length >= 3) {
                    for (let s = 0; s < cuts.length - 1; s++) {
                        const isLast = s === cuts.length - 2;
                        const startMi = parseFloat(raw[cuts[s]].distMi.toFixed(2));
                        const endMi = isLast ? totalDistanceMiles : parseFloat(raw[cuts[s + 1]].distMi.toFixed(2));
                        const slice = summarizeCourseSlice(startMi, endMi, isLast);

                        let baseTerrain = 'Flat / Cruise';
                        if (slice.avgGradePct >= 3.5 || (slice.netFt >= 35 && slice.avgGradePct >= 1.5)) {
                            baseTerrain = 'Climb';
                        } else if (slice.avgGradePct >= 0.8 || slice.netFt >= 15) {
                            baseTerrain = 'Steady Climb';
                        } else if (slice.avgGradePct <= -3.5 || (slice.netFt <= -35 && slice.avgGradePct <= -1.5)) {
                            baseTerrain = 'Steep Descent';
                        } else if (slice.avgGradePct <= -0.8 || slice.netFt <= -15) {
                            baseTerrain = isLast ? 'Fast Finish' : 'Downhill';
                        } else if (slice.gainFt >= 20 && slice.lossFt >= 20) {
                            baseTerrain = 'Rolling / Crest';
                        } else if (s > 0 && terrainSegments[s - 1] && terrainSegments[s - 1].netFt >= 15) {
                            baseTerrain = 'Plateau / Crest';
                        }

                        const netStr = `${slice.netFt >= 0 ? '+' : ''}${slice.netFt} ft net`;
                        terrainSegments.push({
                            segmentLabel: `Mile ${startMi.toFixed(2)} – ${endMi.toFixed(2)}`,
                            terrainTag: `${baseTerrain} (${netStr})`,
                            startMi,
                            endMi,
                            ...slice
                        });
                    }
                }
            }

            // For flat long-distance races (> 8 mi, e.g., 10-Miler, Half Marathon, Marathon), group into
            // 4-5 coach-standard execution & fueling blocks instead of a 13-26 card mile wall.
            const executionPhases = [];
            if ((!isTerrainSignificant || terrainSegments.length < 2) && totalDistanceMiles > 8) {
                const formatMark = (v) => (Math.abs(v - Math.round(v)) < 0.05 ? String(Math.round(v)) : parseFloat(v.toFixed(2)).toString());
                let boundaries;
                let phaseNames;
                if (totalDistanceMiles > 16) {
                    const c1 = Math.min(4, Math.max(2, Math.round(totalDistanceMiles * 0.11)));
                    const c2 = Math.max(c1 + 3, Math.round(totalDistanceMiles * 0.50));
                    const c3 = Math.max(c2 + 3, Math.round(totalDistanceMiles * 0.76));
                    const c4 = Math.max(c3 + 2, Math.round(totalDistanceMiles * 0.91));
                    boundaries = [0, c1, c2, c3, c4, totalDistanceMiles];
                    phaseNames = ['Settle & Patience', 'Aerobic Cruise & Fuel', 'Mid-Race Focus & Fuel', 'Hold Form & Rhythm', 'Final Push'];
                } else {
                    const c1 = Math.min(2, Math.max(1, Math.round(totalDistanceMiles * 0.15)));
                    const c2 = Math.max(c1 + 2, Math.round(totalDistanceMiles * 0.60));
                    const c3 = Math.max(c2 + 1, Math.round(totalDistanceMiles * 0.84));
                    boundaries = [0, c1, c2, c3, totalDistanceMiles];
                    phaseNames = ['Settle & Patience', 'Rhythm & Cruise', 'Focus & Lock In', 'Closing Kick'];
                }

                for (let p = 0; p < boundaries.length - 1; p++) {
                    const isLast = p === boundaries.length - 2;
                    const startMi = boundaries[p];
                    const endMi = boundaries[p + 1];
                    if (endMi - startMi < 0.2) continue;
                    const slice = summarizeCourseSlice(startMi, endMi, isLast);
                    executionPhases.push({
                        segmentLabel: `Mile ${formatMark(startMi)} – ${formatMark(endMi)}`,
                        terrainTag: phaseNames[p] || 'Race Phase',
                        startMi,
                        endMi,
                        ...slice
                    });
                }
            }

            const pacingMode = (isTerrainSignificant && terrainSegments.length >= 2)
                ? 'terrain_segments'
                : (executionPhases.length >= 2 ? 'execution_phases' : 'mile_splits');

            return {
                totalDistanceMiles,
                hasElevation,
                elevationSource: hasElevation ? (elevationSource || 'gpx-native') : 'none',
                startEleFt: hasElevation ? Math.round(raw[0].eleFt) : null,
                finishEleFt: hasElevation ? Math.round(raw[raw.length - 1].eleFt) : null,
                minEleFt: hasElevation ? Math.round(minEleFt) : null,
                maxEleFt: hasElevation ? Math.round(maxEleFt) : null,
                totalGainFt: Math.round(totalGainFt),
                totalLossFt: Math.round(totalLossFt),
                netEleFt: hasElevation ? Math.round(raw[raw.length - 1].eleFt - raw[0].eleFt) : 0,
                verticalPerMile: parseFloat(verticalPerMile.toFixed(1)),
                peakAtMile: parseFloat(peakAtMile.toFixed(2)),
                totalSharpTurns: turnMiles.length,
                isTerrainSignificant,
                pacingMode,
                terrainSegments,
                executionPhases,
                mileBreakdowns,
                elevationProfile
            };
        }

        function extractRawCoursePoints(xmlText) {
            const parser = new DOMParser();
            const xmlDoc = parser.parseFromString(xmlText, 'text/xml');
            let pts = Array.from(xmlDoc.getElementsByTagName('trkpt'));
            if (pts.length === 0) {
                pts = Array.from(xmlDoc.getElementsByTagName('rtept'));
            }
            if (pts.length < 2) {
                throw new Error('GPX file must contain at least 2 trackpoints (<trkpt>) or route points (<rtept>).');
            }

            const raw = [];
            let cumMeters = 0;
            for (let i = 0; i < pts.length; i++) {
                const lat = parseFloat(pts[i].getAttribute('lat'));
                const lon = parseFloat(pts[i].getAttribute('lon'));
                if (isNaN(lat) || isNaN(lon)) continue;

                const eleEl = pts[i].getElementsByTagName('ele')[0];
                const eleM = eleEl ? parseFloat(eleEl.textContent) : null;
                const eleFt = (eleM !== null && !isNaN(eleM)) ? (eleM * 3.28084) : null;

                if (raw.length > 0) {
                    const prev = raw[raw.length - 1];
                    const stepM = haversineDistance(prev.lat, prev.lon, lat, lon);
                    if (stepM < 0.5) continue;
                    cumMeters += stepM;
                }
                raw.push({ lat, lon, eleFt, distMi: cumMeters / 1609.344, distM: cumMeters });
            }

            if (raw.length < 2 || cumMeters < 100) {
                throw new Error('Course GPX is too short or missing valid coordinates.');
            }
            return raw;
        }

        function parseCourseGPX(xmlText) {
            const raw = extractRawCoursePoints(xmlText);
            return buildCourseMetricsFromRaw(raw, 'gpx-native');
        }
        window.parseCourseGPX = parseCourseGPX;

        async function parseCourseGPXAsync(xmlText) {
            let raw = extractRawCoursePoints(xmlText);
            const eleValues = raw.map(p => p.eleFt).filter(v => v !== null);
            const hasNativeVariation = eleValues.length >= 2 && (Math.max(...eleValues) - Math.min(...eleValues)) >= 1;

            if (hasNativeVariation) {
                return buildCourseMetricsFromRaw(raw, 'gpx-native');
            }

            // GPX route export has no <ele> tags (e.g. MapMyRun) -> subdivide sparse road segments & enrich via Open-Meteo Elevation DEM
            const dense = [raw[0]];
            for (let i = 1; i < raw.length; i++) {
                const prev = raw[i - 1];
                const cur = raw[i];
                const seg = cur.distM - prev.distM;
                const steps = Math.max(1, Math.ceil(seg / 80));
                for (let s = 1; s <= steps; s++) {
                    const f = s / steps;
                    dense.push({
                        lat: prev.lat + (cur.lat - prev.lat) * f,
                        lon: prev.lon + (cur.lon - prev.lon) * f,
                        eleFt: null,
                        distM: prev.distM + seg * f,
                        distMi: (prev.distM + seg * f) / 1609.344
                    });
                }
            }

            try {
                const totalEstMi = dense[dense.length - 1].distMi || 0;
                const chunkSize = 95;
                const maxQueryPts = totalEstMi > 10 ? 190 : 95;
                const qCount = Math.min(maxQueryPts, dense.length);
                const qIndices = Array.from({ length: qCount }, (_, k) =>
                    Math.min(dense.length - 1, Math.round((k * (dense.length - 1)) / Math.max(1, qCount - 1)))
                );

                // Query Open-Meteo Elevation in chunks of <= 95 points (1 call for <=10 mi, 2 calls for Half/Marathon)
                const elesM = [];
                for (let offset = 0; offset < qIndices.length; offset += chunkSize) {
                    const chunk = qIndices.slice(offset, offset + chunkSize);
                    const lats = chunk.map(i => dense[i].lat.toFixed(5)).join(',');
                    const lons = chunk.map(i => dense[i].lon.toFixed(5)).join(',');
                    const resp = await fetch(`https://api.open-meteo.com/v1/elevation?latitude=${lats}&longitude=${lons}`);
                    if (!resp.ok) throw new Error(`Elevation API HTTP ${resp.status}`);
                    const data = await resp.json();
                    const chunkEles = Array.isArray(data.elevation) ? data.elevation : [];
                    if (chunkEles.length !== chunk.length) {
                        throw new Error('Incomplete elevation batch returned');
                    }
                    elesM.push(...chunkEles);
                }

                if (elesM.length === qIndices.length) {
                    const anchors = qIndices.map((denseIdx, k) => ({
                        distM: dense[denseIdx].distM,
                        eleFt: Number(elesM[k]) * 3.28084
                    }));

                    // Interpolate elevation smoothly across all dense points by cumulative distance
                    let aIdx = 0;
                    dense.forEach(pt => {
                        while (aIdx < anchors.length - 2 && pt.distM > anchors[aIdx + 1].distM) {
                            aIdx++;
                        }
                        const a0 = anchors[aIdx];
                        const a1 = anchors[Math.min(anchors.length - 1, aIdx + 1)];
                        const span = a1.distM - a0.distM;
                        const t = span > 0 ? Math.max(0, Math.min(1, (pt.distM - a0.distM) / span)) : 0;
                        pt.eleFt = a0.eleFt + (a1.eleFt - a0.eleFt) * t;
                    });
                    return buildCourseMetricsFromRaw(dense, 'open-meteo-dem');
                }
            } catch (err) {
                console.warn('Open-Meteo elevation enrichment unavailable, continuing with turn/distance GPX metrics:', err);
            }

            return buildCourseMetricsFromRaw(raw, 'none');
        }
        window.parseCourseGPXAsync = parseCourseGPXAsync;