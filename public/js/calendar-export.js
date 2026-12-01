// -----------------------------------------------------------------------------
// RACE WEEK CALENDAR EXPORT (.ics RFC 5545 with Deterministic UIDs + SEQUENCE)
// & GOOGLE CALENDAR QUICK-ADD + AI CHAT BRIEF COPY HELPER
// -----------------------------------------------------------------------------

function escapeICSValue(str) {
    return String(str || '')
        .replace(/\\/g, '\\\\')
        .replace(/;/g, '\\;')
        .replace(/,/g, '\\,')
        .replace(/\r?\n/g, '\\n');
}

function formatICSLocalDateTime(dateObj) {
    const pad = n => String(n).padStart(2, '0');
    return `${dateObj.getFullYear()}${pad(dateObj.getMonth() + 1)}${pad(dateObj.getDate())}T${pad(dateObj.getHours())}${pad(dateObj.getMinutes())}00`;
}

function formatICSUtcStamp(dateObj) {
    const pad = n => String(n).padStart(2, '0');
    return `${dateObj.getUTCFullYear()}${pad(dateObj.getUTCMonth() + 1)}${pad(dateObj.getUTCDate())}T${pad(dateObj.getUTCHours())}${pad(dateObj.getUTCMinutes())}${pad(dateObj.getUTCSeconds())}Z`;
}

function formatTimedItemsPlain(items, fallbackStr) {
    if (Array.isArray(items) && items.length > 0) {
        return items.map(it => {
            const tag = it && it.timeTag ? `[${it.timeTag}] ` : '';
            const txt = it && it.text ? it.text : (typeof it === 'string' ? it : '');
            return `${tag}${txt}`;
        }).join('; ');
    }
    return fallbackStr || '';
}

function buildRaceWeekCalendarEvents(profile, playbook) {
    const events = [];
    if (!profile || !playbook) return events;

    const targetDateStr = typeof getProfileTargetDate === 'function' ? getProfileTargetDate(profile) : profile.targetDate;
    if (!targetDateStr) return events;

    const raceDate = parseLocalDate(targetDateStr);
    const raceTitle = profile.journeyTitle || profile.targetDistance || 'Race Day';
    const location = playbook.weatherSnapshot?.locationLabel || profile.raceZipCode || '';
    const wxSummary = playbook.weatherSnapshot?.summaryText || '';
    const gearLines = Array.isArray(playbook.gearChecklist)
        ? playbook.gearChecklist.map(g => `[ ] ${g.item} — ${g.reason}`).join('\n')
        : '';
    const pacingLines = Array.isArray(playbook.coursePacingPlan?.mileSplits)
        ? playbook.coursePacingPlan.mileSplits.map(m => `${m.mileLabel} (${m.terrainTag || ''}): ${m.targetPace} — ${m.strategy}`).join('\n')
        : '';

    // 1. Pre-race Day-by-Day Prep Reminders (Day -2 & Day -1)
    if (Array.isArray(playbook.dayByDaySchedule)) {
        playbook.dayByDaySchedule.forEach((day, idx) => {
            const offset = typeof day.offsetDaysFromRace === 'number' ? day.offsetDaysFromRace : (playbook.dayByDaySchedule.length - 1 - idx);
            if (offset <= 0) return; // Race Day is handled by exact Race-Morning Timeline below

            const evStart = new Date(raceDate.getFullYear(), raceDate.getMonth(), raceDate.getDate() - offset, 8, 0, 0);
            const evEnd = new Date(evStart.getTime() + 45 * 60000);
            const actStr = formatTimedItemsPlain(day.activityItems, day.activityFocus);
            const fuelStr = formatTimedItemsPlain(day.fuelItems, day.nutritionFocus);
            const recStr = formatTimedItemsPlain(day.recoveryItems, day.recoveryPrep);
            const descParts = [
                actStr ? `Activity: ${actStr}` : '',
                fuelStr ? `Fuel & Fluids: ${fuelStr}` : '',
                recStr ? `Recovery & Prep: ${recStr}` : ''
            ];
            if (offset === 1 && gearLines) {
                descParts.push('', 'Lay Out Tonight (Gear Checklist):', gearLines);
            }
            events.push({
                key: `prep-dminus-${offset}`,
                title: `🏁 ${raceTitle} Prep (${offset}d Out • ${day.dayLabel})`,
                start: evStart,
                end: evEnd,
                location,
                alarmMinutesBefore: 30,
                description: descParts.filter(Boolean).join('\n')
            });

            // Day -1 Evening Early Dinner & Kit Prep Event (6:00 PM)
            if (offset === 1) {
                const eveStart = new Date(raceDate.getFullYear(), raceDate.getMonth(), raceDate.getDate() - 1, 18, 0, 0);
                const eveEnd = new Date(eveStart.getTime() + 60 * 60000);
                const avoidNote = playbook.fuelingGuardrails?.avoidDayBefore || playbook.fuelingGuide?.avoidFoods || '';
                const eveDesc = [
                    playbook.fuelingGuide?.dinnerTiming ? `Dinner: ${playbook.fuelingGuide.dinnerTiming}` : (fuelStr ? `Fuel Focus: ${fuelStr}` : 'Eat a simple, low-fiber carb dinner early.'),
                    avoidNote ? `Avoid: ${avoidNote}` : '',
                    'Pin bib, charge GPS watch, lay out race kit & set 2 alarms.',
                    gearLines ? `\nGear Checklist:\n${gearLines}` : ''
                ].filter(Boolean).join('\n');
                events.push({
                    key: 'race-eve-dinner-kit',
                    title: `🍝 ${raceTitle}: Race-Eve Dinner & Lay Out Kit`,
                    start: eveStart,
                    end: eveEnd,
                    location,
                    alarmMinutesBefore: 30,
                    description: eveDesc
                });
            }
        });
    }

    // 2. Exact Race-Morning Timeline Events (anchored to clockTime24)
    if (Array.isArray(playbook.raceMorningTimeline) && playbook.raceMorningTimeline.length > 0) {
        playbook.raceMorningTimeline.forEach((step, idx) => {
            const match = String(step.clockTime24 || '').match(/^(\d{1,2}):(\d{2})/);
            const hh = match ? parseInt(match[1], 10) : (6 + idx);
            const mm = match ? parseInt(match[2], 10) : 0;

            const isGunTime = idx === playbook.raceMorningTimeline.length - 1 || /race\s*start|gun/i.test(step.title || '');
            const evStart = new Date(raceDate.getFullYear(), raceDate.getMonth(), raceDate.getDate(), hh, mm, 0);
            const evEnd = new Date(evStart.getTime() + (isGunTime ? 45 : 20) * 60000);

            const descParts = [step.details || ''];
            if (isGunTime) {
                if (wxSummary) descParts.push('', `Weather Forecast: ${wxSummary}`);
                if (pacingLines) descParts.push('', 'Mile-by-Mile Pacing Plan:', pacingLines);
                if (profile.whyMotivation || profile.why) descParts.push('', `Your Why: "${profile.whyMotivation || profile.why}"`);
            } else if (/breakfast|wake|eat|fuel/i.test(step.title || '') && playbook.fuelingGuide?.raceMorningBreakfast) {
                descParts.push(`Meal: ${playbook.fuelingGuide.raceMorningBreakfast}`);
            }

            events.push({
                key: step.id || `rm-step-${idx}`,
                title: isGunTime ? `🏆 ${raceTitle} — ${step.title}` : `⏰ ${step.title} (${raceTitle})`,
                start: evStart,
                end: evEnd,
                location,
                alarmMinutesBefore: isGunTime ? 15 : 10,
                description: descParts.filter(Boolean).join('\n')
            });
        });
    }

    return events;
}
window.buildRaceWeekCalendarEvents = buildRaceWeekCalendarEvents;

function generateRaceWeekICSString(profile, playbook, activeUserId) {
    const events = buildRaceWeekCalendarEvents(profile, playbook);
    if (events.length === 0) return null;

    const uidPrefix = (activeUserId || 'athlete').replace(/[^a-zA-Z0-9_-]/g, '');
    const seq = Number(playbook.icsSequence || 0);
    const dtStamp = formatICSUtcStamp(new Date());

    const lines = [
        'BEGIN:VCALENDAR',
        'VERSION:2.0',
        'PRODID:-//YourFlow//Race Week Playbook//EN',
        'CALSCALE:GREGORIAN',
        'METHOD:PUBLISH',
        `X-WR-CALNAME:${escapeICSValue((profile.journeyTitle || 'Race Week') + ' Playbook')}`
    ];

    events.forEach(ev => {
        const uid = `yourflow-${uidPrefix}-rw-${ev.key}@yourflow.app`;
        lines.push('BEGIN:VEVENT');
        lines.push(`UID:${uid}`);
        lines.push(`SEQUENCE:${seq}`);
        lines.push(`DTSTAMP:${dtStamp}`);
        lines.push(`DTSTART:${formatICSLocalDateTime(ev.start)}`);
        lines.push(`DTEND:${formatICSLocalDateTime(ev.end)}`);
        lines.push(`SUMMARY:${escapeICSValue(ev.title)}`);
        if (ev.location) lines.push(`LOCATION:${escapeICSValue(ev.location)}`);
        lines.push(`DESCRIPTION:${escapeICSValue(ev.description)}`);
        if (ev.alarmMinutesBefore) {
            lines.push('BEGIN:VALARM');
            lines.push(`TRIGGER:-PT${ev.alarmMinutesBefore}M`);
            lines.push('ACTION:DISPLAY');
            lines.push(`DESCRIPTION:${escapeICSValue(ev.title)}`);
            lines.push('END:VALARM');
        }
        lines.push('END:VEVENT');
    });

    lines.push('END:VCALENDAR');
    return lines.join('\r\n');
}
window.generateRaceWeekICSString = generateRaceWeekICSString;

function downloadRaceWeekICS() {
    const profile = typeof userProfileData !== 'undefined' ? userProfileData : null;
    const playbook = profile && profile.raceWeekPlaybook;
    if (!playbook) {
        alert('Generate your Race Week Playbook first so we can build your calendar appointments.');
        return;
    }

    const icsContent = generateRaceWeekICSString(profile, playbook, typeof userId !== 'undefined' ? userId : 'athlete');
    if (!icsContent) {
        alert('No dated Race Week events found to export.');
        return;
    }

    const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const safeName = (profile.journeyTitle || 'race-week').toLowerCase().replace(/[^a-z0-9]+/g, '-');
    a.href = url;
    a.download = `${safeName}-race-week-v${(playbook.icsSequence || 0) + 1}.ics`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}
window.downloadRaceWeekICS = downloadRaceWeekICS;

function buildGoogleCalendarEventUrl(ev) {
    if (!ev || !ev.start || !ev.end) return '#';
    const dates = `${formatICSLocalDateTime(ev.start)}/${formatICSLocalDateTime(ev.end)}`;
    const params = new URLSearchParams({
        action: 'TEMPLATE',
        text: ev.title || 'Race Day Event',
        dates: dates,
        details: ev.description || '',
        location: ev.location || ''
    });
    return `https://calendar.google.com/calendar/render?${params.toString()}`;
}
window.buildGoogleCalendarEventUrl = buildGoogleCalendarEventUrl;

async function copyRaceWeekBriefForChat() {
    const profile = typeof userProfileData !== 'undefined' ? userProfileData : null;
    const playbook = profile && profile.raceWeekPlaybook;
    if (!playbook) {
        alert('Generate your Race Week Playbook first.');
        return;
    }

    const targetDate = typeof getProfileTargetDate === 'function' ? getProfileTargetDate(profile) : profile.targetDate;
    const lines = [
        `# Race Week Brief: ${profile.journeyTitle || 'My Race'} (${targetDate || 'Upcoming'} @ ${profile.raceStartTime || '08:00'})`,
        `Prompt: Please create or update my Google Calendar appointments with the timestamps, gear, fueling, and pacing details below.`,
        '',
        `## Summary`,
        playbook.summaryBanner || '',
        ''
    ];

    if (playbook.weatherSnapshot?.summaryText) {
        lines.push(`## Weather Forecast`, playbook.weatherSnapshot.summaryText, '');
    }

    if (Array.isArray(playbook.dayByDaySchedule)) {
        lines.push(`## Day-by-Day Game Plan`);
        playbook.dayByDaySchedule.forEach(d => {
            const actStr = formatTimedItemsPlain(d.activityItems, d.activityFocus);
            const fuelStr = formatTimedItemsPlain(d.fuelItems, d.nutritionFocus);
            const recStr = formatTimedItemsPlain(d.recoveryItems, d.recoveryPrep);
            const dayTag = d.offsetDaysFromRace === 0 ? 'Race Day' : `${d.offsetDaysFromRace}d Out`;
            lines.push(`- **${dayTag} (${d.dayLabel || ''})**: Activity: ${actStr} | Fuel & Fluids: ${fuelStr} | Prep: ${recStr}`);
        });
        lines.push('');
    }

    if (Array.isArray(playbook.raceMorningTimeline)) {
        lines.push(`## Race-Morning Timeline`);
        playbook.raceMorningTimeline.forEach(s => {
            lines.push(`- **${s.clockTimeDisplay}** — ${s.title}: ${s.details}`);
        });
        lines.push('');
    }

    if (Array.isArray(playbook.gearChecklist)) {
        lines.push(`## Weather Gear Checklist`);
        playbook.gearChecklist.forEach(g => lines.push(`- [ ] ${g.item} (${g.reason})`));
        lines.push('');
    }

    if (playbook.coursePacingPlan?.mileSplits?.length) {
        lines.push(`## Mile-by-Mile Pacing Strategy`);
        playbook.coursePacingPlan.mileSplits.forEach(m => {
            lines.push(`- **${m.mileLabel}** (${m.terrainTag || ''}) @ ${m.targetPace}: ${m.strategy}`);
        });
    }

    const text = lines.join('\n');
    try {
        await navigator.clipboard.writeText(text);
        const btn = document.getElementById('rw-copy-brief-btn');
        if (btn) {
            const orig = btn.innerHTML;
            btn.innerHTML = '<i class="fa-solid fa-check text-emerald-400"></i> Copied Brief!';
            setTimeout(() => { btn.innerHTML = orig; }, 2200);
        }
    } catch (e) {
        prompt('Copy this Race Week Brief:', text);
    }
}
window.copyRaceWeekBriefForChat = copyRaceWeekBriefForChat;
