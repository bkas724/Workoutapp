const { onCall, HttpsError } = require("firebase-functions/v2/https");
const admin = require("firebase-admin");

admin.initializeApp();

// Access the API key securely. We define the secret in Firebase configuration.
const { defineSecret } = require("firebase-functions/params");
const geminiApiKey = defineSecret("GEMINI_API_KEY");

// Centralized Gemini Model Configuration (Migrated to @google/genai — 3-Tier Hybrid Routing)
const MODEL_FAST = "gemini-3.5-flash-lite";
const MODEL_COACH = "gemini-helium"; // Weekly Flow architecture & course-map vision
const MODEL_PLANNER = "gemini-4-carbon"; // One-time Goal macrocycle periodization blueprint
const MODEL_COURSE_VISION = MODEL_COACH;

let GenAIModule;
function getGenAIModule() {
    if (!GenAIModule) {
        GenAIModule = require("@google/genai");
    }
    return GenAIModule;
}

function getGenAI(apiKey) {
    const { GoogleGenAI } = getGenAIModule();
    return new GoogleGenAI({ apiKey });
}

async function generateJsonContent(apiKey, { contents, model = MODEL_FAST, thinkingLevel = "LOW" }) {
    const { ThinkingLevel } = getGenAIModule();
    const ai = getGenAI(apiKey);
    const level = ThinkingLevel[thinkingLevel] || ThinkingLevel.LOW;
    const response = await ai.models.generateContent({
        model,
        contents,
        config: {
            responseMimeType: "application/json",
            thinkingConfig: { thinkingLevel: level }
        }
    });
    const responseText = response.text || "";
    try {
        return JSON.parse(responseText);
    } catch (e) {
        const match = responseText.match(/\{[\s\S]*\}|\[[\s\S]*\]/);
        if (match) {
            return JSON.parse(match[0]);
        }
        throw new Error("Could not parse JSON from response: " + responseText);
    }
}

// -----------------------------------------------------------------------------
// PHASE 3: 2-TIER COACH MEMORY HELPERS & LAZY MONTHLY ROLLUP
// -----------------------------------------------------------------------------
const RECOVERY_SCALE_DESC = {
    1: "1/5 Sharp/Can't train (FULL offload/rest this area)",
    2: "2/5 Painful/Limited (Non-impact cross-training or mobility only)",
    3: "3/5 Nagging/Noticeable (Easy volume ok; SKIP speedwork & plyometrics)",
    4: "4/5 Mostly Good/Mild (Near-normal training; ease back into intensity)"
};

function sanitizeCoachMemory(raw) {
    if (!raw || typeof raw !== "object") return null;
    const trimCap = (s, max) => (typeof s === "string" ? s.trim().slice(0, max) : "");
    const clampRating = (v, fallback = 3) => {
        const n = Math.round(Number(v));
        return (!isNaN(n) && n >= 1 && n <= 4) ? n : fallback;
    };

    const activeIssues = Array.isArray(raw.activeIssues)
        ? raw.activeIssues
            .filter(i => i && typeof i === "object" && trimCap(i.area, 60))
            .slice(0, 3)
            .map((i, idx) => {
                const rating = clampRating(i.recoveryRating, 3);
                const lowest = clampRating(i.lowestRating !== undefined ? i.lowestRating : rating, rating);
                const hist = Array.isArray(i.ratingHistory)
                    ? i.ratingHistory.slice(-5).map(h => ({ date: String(h.date || "").slice(0, 10), score: Math.min(5, Math.max(1, Math.round(Number(h.score) || rating))) }))
                    : [];
                return {
                    id: trimCap(i.id, 40) || `iss_${Date.now()}_${idx}`,
                    area: trimCap(i.area, 60),
                    recoveryRating: rating,
                    lowestRating: Math.min(rating, lowest),
                    notes: trimCap(i.notes, 140),
                    firstLogged: String(i.firstLogged || "").slice(0, 10),
                    lastCheckedIn: String(i.lastCheckedIn || i.firstLogged || "").slice(0, 10),
                    occurrences: Math.max(1, Math.round(Number(i.occurrences) || 1)),
                    ratingHistory: hist
                };
            })
        : [];

    const dp = (raw.durableProfile && typeof raw.durableProfile === "object") ? raw.durableProfile : {};
    const durableProfile = {
        bodyHistory: trimCap(dp.bodyHistory, 220),
        fuelAndRecovery: trimCap(dp.fuelAndRecovery, 220),
        trainingIdentity: trimCap(dp.trainingIdentity, 220),
        gearAndEnvironment: trimCap(dp.gearAndEnvironment, 220)
    };

    const monthlySummaries = Array.isArray(raw.monthlySummaries)
        ? raw.monthlySummaries
            .filter(m => m && m.month)
            .map(m => ({
                month: String(m.month).slice(0, 7),
                stats: trimCap(m.stats, 140),
                summary: trimCap(m.summary, 160)
            }))
        : [];

    return {
        activeIssues,
        recentFocus: trimCap(raw.recentFocus, 240),
        durableProfile,
        monthlySummaries,
        lastMonthlyRollupMonth: trimCap(raw.lastMonthlyRollupMonth, 7) || null
    };
}

function formatCoachMemoryPromptBlock(profile, options = {}) {
    const mem = sanitizeCoachMemory(profile?.coachMemory);
    if (!mem) return "";
    const includeMonthlyLedger = Boolean(options.includeMonthlyLedger);

    const lines = [];
    if (mem.activeIssues.length > 0) {
        lines.push("ACTIVE PHYSICAL TWEAKS / INJURIES (STRICTLY PROTECT ACCORDING TO 1-5 RECOVERY RATING):");
        mem.activeIssues.forEach(i => {
            const desc = RECOVERY_SCALE_DESC[i.recoveryRating] || `${i.recoveryRating}/5`;
            const traj = i.ratingHistory.length > 1
                ? ` | Trend: ${i.ratingHistory.map(h => `${h.score}/5`).join(" -> ")}`
                : "";
            lines.push(`- ${i.area}: ${desc}${traj}${i.notes ? ` | Note: "${i.notes}"` : ""} (Logged: ${i.firstLogged || "recent"})`);
        });
    }
    if (mem.recentFocus) {
        lines.push(`- Recent Coaching Focus: ${mem.recentFocus}`);
    }
    const dpLines = [];
    if (mem.durableProfile.bodyHistory) dpLines.push(`  * Body & Injury History: ${mem.durableProfile.bodyHistory}`);
    if (mem.durableProfile.fuelAndRecovery) dpLines.push(`  * Fuel & Recovery: ${mem.durableProfile.fuelAndRecovery}`);
    if (mem.durableProfile.trainingIdentity) dpLines.push(`  * Training Identity: ${mem.durableProfile.trainingIdentity}`);
    if (mem.durableProfile.gearAndEnvironment) dpLines.push(`  * Gear & Environment: ${mem.durableProfile.gearAndEnvironment}`);
    if (dpLines.length > 0) {
        lines.push("ATHLETE DURABLE NOTEBOOK:\n" + dpLines.join("\n"));
    }
    // Tier 2 Rolling 12-Month Ledger: omitted by default from workout prescription & day-to-day calls to stay goal-focused;
    // injected strictly on trend/Q&A endpoints (askCoach) via { includeMonthlyLedger: true }.
    if (includeMonthlyLedger) {
        const rolling12 = mem.monthlySummaries.slice(-12);
        if (rolling12.length > 0) {
            lines.push("ROLLING MONTHLY TRAINING LEDGER (Last " + rolling12.length + " Months):");
            rolling12.forEach(m => {
                lines.push(`- [${m.month}] ${m.stats}${m.summary ? ` — ${m.summary}` : ""}`);
            });
        }
    }
    if (lines.length === 0) return "";
    return `\nPERSISTENT COACH MEMORY (${includeMonthlyLedger ? "2-Tier Athlete Notebook" : "Active Constraints & Notebook"}):\n${lines.join("\n")}\n`;
}

async function generateLazyMonthlySummary(apiKey, pendingRollup) {
    if (!pendingRollup || !pendingRollup.month || !pendingRollup.stats) return null;
    try {
        const highlightsStr = Array.isArray(pendingRollup.highlights) && pendingRollup.highlights.length > 0
            ? pendingRollup.highlights.slice(0, 12).join("; ")
            : "Steady training sessions";
        const prompt = `Summarize this athlete's completed month (${pendingRollup.month}) in ONE crisp coaching sentence (strictly <= 155 characters) capturing key progress, resolved tweaks, or training feel. Ignore one-off schedule chatter.
Stats: ${pendingRollup.stats}
Notable Logs/Notes: ${highlightsStr}

Return ONLY valid JSON: { "summary": "One concise sentence under 155 chars" }`;
        const parsed = await generateJsonContent(apiKey, {
            contents: prompt,
            model: MODEL_FAST,
            thinkingLevel: "MINIMAL"
        });
        const summaryText = typeof parsed?.summary === "string" ? parsed.summary.trim().slice(0, 160) : "";
        if (!summaryText) return null;
        return {
            month: String(pendingRollup.month).slice(0, 7),
            stats: String(pendingRollup.stats).trim().slice(0, 140),
            summary: summaryText
        };
    } catch (e) {
        console.warn("Lazy monthly rollup skipped:", e.message);
        return null;
    }
}

exports.proposeGoalPaces = onCall({
    secrets: [geminiApiKey],
    cors: true,
}, async (request) => {
    const { age, weight, sex, fitnessLevel, targetDistance, targetDate, currentPace, daysAvailable, notes, why } = request.data;

    const prompt = `You are an elite running coach AI. 
The user provides their details:
- Age: ${age}
- Weight: ${weight} lbs
- Sex: ${sex}
- Fitness Level: ${fitnessLevel}
- Target Race/Goal Distance: ${targetDistance}
- Target Date: ${targetDate}
- Current Pace: ${currentPace} min/mi
- Days Available to Train: ${daysAvailable} days/week
- Personal Constraints/Notes: ${notes || 'None'}
- Deep Motivation (Why?): ${why || 'None'}

Based on the time remaining until the target date, calculate 4 distinct proposed Goal Paces (in MM:SS format).
Return ONLY a valid JSON object matching exactly this structure without any markdown wrappers or text:
{
  "paces": {
    "Elite": "MM:SS",
    "Aggressive": "MM:SS",
    "Progressive": "MM:SS",
    "Consistent": "MM:SS"
  }
}`;

    try {
        return await generateJsonContent(geminiApiKey.value(), {
            contents: prompt,
            model: MODEL_FAST,
            thinkingLevel: "MINIMAL"
        });
    } catch (error) {
        console.error("Error writing message:", error);
        throw new HttpsError("internal", "Error saving message.", error.message);
    }
});

exports.proposeWeightGoals = onCall({
    secrets: [geminiApiKey],
    cors: true,
    timeoutSeconds: 60
}, async (request) => {
    const { age, weight, heightInches, sex, fitnessLevel, targetDate, daysAvailable, desiredWorkoutLength, notes, why } = request.data || {};
    const curWeight = parseFloat(weight);
    const heightIn = parseFloat(heightInches);
    if (!curWeight || isNaN(curWeight) || !targetDate) {
        throw new HttpsError("invalid-argument", "Current weight and target date are required.");
    }

    const now = new Date();
    const targetD = new Date(targetDate);
    const diffDays = Math.max(14, Math.ceil((targetD - now) / (1000 * 60 * 60 * 24)));
    const weeksRemaining = Math.max(2, Math.round(diffDays / 7));

    // Deterministic medical safety guardrails
    const maxWeeklyLossLbs = curWeight >= 250 ? 3.0 : (curWeight >= 180 ? 1.8 : 1.0);
    const minHealthyWeight = (heightIn && heightIn > 0)
        ? Math.ceil((18.5 * heightIn * heightIn) / 703)
        : Math.round(curWeight * 0.85);
    const currentBmi = (heightIn && heightIn > 0)
        ? parseFloat(((curWeight / (heightIn * heightIn)) * 703).toFixed(1))
        : null;
    const maxSafeTotalLoss = Math.max(0, Math.min(curWeight - minHealthyWeight, Math.round(maxWeeklyLossLbs * weeksRemaining)));

    const prompt = `You are a certified health coach and sports nutritionist AI.
The athlete wants to set a healthy, sustainable target weight for an upcoming milestone date:
- Age: ${age || 'Unknown'}, Sex: ${sex || 'Unknown'}
- Current Weight: ${curWeight} lbs${heightIn ? `, Height: ${heightIn} in (BMI: ${currentBmi})` : ''}
- Minimum Healthy Weight Floor (BMI 18.5): ${minHealthyWeight} lbs
- Fitness Level: ${fitnessLevel || 'intermediate'}
- Training Budget: ${daysAvailable || 4} days/week, ${desiredWorkoutLength || 45} mins/day
- Target Milestone Date: ${targetDate} (~${weeksRemaining} weeks away)
- Safe Max Weekly Loss Rate for their weight class: ${maxWeeklyLossLbs} lbs/week (Max safe total loss over ${weeksRemaining} weeks: ${maxSafeTotalLoss} lbs)
- Athlete Why: ${why || 'Feel strong, healthy, and confident'}
- Personal Notes: ${notes || 'None'}

CRITICAL SAFETY RULES:
1. NEVER propose a target weight below ${minHealthyWeight} lbs.
2. NEVER exceed ${maxWeeklyLossLbs} lbs/week loss rate.
3. If maxSafeTotalLoss <= 3 lbs (already near or below lean healthy BMI), propose healthy maintenance / lean body recomposition targets near ${curWeight} lbs (focusing on strength & body composition rather than scale drop).
4. Otherwise propose 4 distinct, realistic, positive tiers ("Gentle", "Steady", "Ambitious", "Peak Focus") ordered from easiest/most gradual to highest commitment, strictly within safe limits.

Return ONLY a valid JSON object matching this exact structure without markdown wrappers:
{
  "weeksRemaining": ${weeksRemaining},
  "tiers": [
    {
      "tier": "Gentle",
      "targetWeight": 175,
      "deltaLbs": -5,
      "weeklyRate": "0.3 lb/wk",
      "rationale": "Short positive 1-sentence lifestyle cue (under 90 chars)"
    },
    {
      "tier": "Steady",
      "targetWeight": 170,
      "deltaLbs": -10,
      "weeklyRate": "0.6 lb/wk",
      "rationale": "Short positive 1-sentence lifestyle cue"
    },
    {
      "tier": "Ambitious",
      "targetWeight": 166,
      "deltaLbs": -14,
      "weeklyRate": "0.9 lb/wk",
      "rationale": "Short positive 1-sentence lifestyle cue"
    },
    {
      "tier": "Peak Focus",
      "targetWeight": 164,
      "deltaLbs": -16,
      "weeklyRate": "1.0 lb/wk",
      "rationale": "Short positive 1-sentence lifestyle cue"
    }
  ]
}`;

    try {
        const result = await generateJsonContent(geminiApiKey.value(), {
            contents: prompt,
            model: MODEL_FAST,
            thinkingLevel: "MINIMAL"
        });
        const safeFloor = Math.max(minHealthyWeight, Math.round(curWeight - maxSafeTotalLoss));
        const tiers = Array.isArray(result?.tiers) ? result.tiers.map(t => {
            const rawTw = parseFloat(t.targetWeight);
            const clampedTw = (!isNaN(rawTw) && rawTw > 0) ? Math.max(safeFloor, Math.round(rawTw)) : curWeight;
            const delta = Math.round(clampedTw - curWeight);
            const wkRate = Math.abs(delta / weeksRemaining).toFixed(1);
            return {
                tier: t.tier || 'Steady',
                targetWeight: clampedTw,
                deltaLbs: delta,
                weeklyRate: delta === 0 ? 'Maintain' : `${wkRate} lb/wk`,
                rationale: t.rationale || 'Sustainable pace paired with your weekly Flows.'
            };
        }) : [];
        return { weeksRemaining, minHealthyWeight, tiers };
    } catch (error) {
        console.error("Error proposing weight goals:", error);
        throw new HttpsError("internal", "Error proposing target weights.", error.message);
    }
});

exports.backfillAIInsights = onCall({
    secrets: [geminiApiKey],
    cors: true,
    timeoutSeconds: 60
}, async (request) => {
    const { profile, activeWorkouts } = request.data;

    const prescriptiveMealsEnabled = Boolean(profile?.prescriptiveMeals);
    const dietaryNotes = profile?.dietaryPreferences || "None specified";

    const nutInstruction = prescriptiveMealsEnabled
        ? `1. 'healthInsights' object with 'movementTip', 'hydrationRecovery', and 'nutritionHeuristics'. Because the user enabled Prescriptive Meals (Allergies/Preferences: "${dietaryNotes}"), for each tier ('restDay', 'lightActivity', 'hardActivity'), return a structured object with 'calorieTarget' (e.g. "1,800 kcal"), concise 'description', and 'meals' object with 'breakfast', 'lunch', 'dinner', 'snack' recommendations strictly respecting their dietary preferences.`
        : `1. 'healthInsights' object with 'movementTip', 'hydrationRecovery', and 'nutritionHeuristics' (restDay, lightActivity, hardActivity meals and calories as plain descriptive strings).`;

    const nutSchema = prescriptiveMealsEnabled
        ? `"nutritionHeuristics": {
      "restDay": { "calorieTarget": "String", "description": "String", "meals": { "breakfast": "String", "lunch": "String", "dinner": "String", "snack": "String" } },
      "lightActivity": { "calorieTarget": "String", "description": "String", "meals": { "breakfast": "String", "lunch": "String", "dinner": "String", "snack": "String" } },
      "hardActivity": { "calorieTarget": "String", "description": "String", "meals": { "breakfast": "String", "lunch": "String", "dinner": "String", "snack": "String" } }
    }`
        : `"nutritionHeuristics": {
      "restDay": "String",
      "lightActivity": "String",
      "hardActivity": "String"
    }`;

    const prompt = `You are an elite running coach and nutritionist.
The user is currently in a training block but their block was generated before we introduced AI health insights and JIT fueling tips.
We need to backfill this missing data.

User Profile:
- Age: ${profile?.age || 'Unknown'}, Weight: ${profile?.weight || 'Unknown'} lbs, Height: ${profile?.heightInches || 'Unknown'} inches
- Fitness Level: ${profile?.fitnessLevel || 'Unknown'}
- Prescriptive Meals Enabled: ${prescriptiveMealsEnabled ? 'Yes' : 'No'}
${prescriptiveMealsEnabled ? `- Dietary Preferences/Allergies: ${dietaryNotes}` : ''}

Here are the user's active workouts for this phase:
${activeWorkouts.map(w => `- ID: ${w.id} | Title: ${w.workoutTitle} | Type: ${w.type} | Duration: ${w.distanceDuration} | Instructions: ${w.targetInstructions}`).join('\n')}

Existing Macrocycle Plan:
${JSON.stringify(profile?.macrocyclePlan || [], null, 2)}

Generate the following:
${nutInstruction}
2. 'jitPreparationTip' for EACH workout ID listed above.
3. 'macrocyclePlan': An array updating their Existing Macrocycle Plan. Preserve the original 'phase' and 'theme' verbatim. Provide a 'simpleDescription' (1-2 sentences, laymens terms) and a 'detailedDescription' (rich paragraph detailing the physiological intent). Append an 'expectedDurationWeeks' to each phase. If the user's tier is 'recreational' (Consistent/Get Healthy), the ENTIRE journey across all phases MUST NOT exceed 12 weeks total.
4. 'overarchingTheme': A string representing the user's primary focus for the entire journey.

Return ONLY a valid JSON object matching exactly this structure without any markdown wrappers or text:
{
  "healthInsights": {
    "movementTip": "String",
    "hydrationRecovery": "String",
    ${nutSchema}
  },
  "workoutTips": [
    {
      "id": "String (must match the ID from the list above)",
      "jitPreparationTip": "String (Actionable prep/fueling tip for THIS workout)"
    }
  ],
  "macrocyclePlan": [
    {
      "phase": Number,
      "theme": "String",
      "simpleDescription": "String (1-2 sentences max about that stage, just the basics, in laymens terms)",
      "detailedDescription": "String (Full details, can be about a paragraph in length, detailing the physiological intent of the phase)",
      "expectedDurationWeeks": Number
    }
  ],
  "overarchingTheme": "String"
}`;

    try {
        return await generateJsonContent(geminiApiKey.value(), {
            contents: prompt,
            model: MODEL_FAST,
            thinkingLevel: "MINIMAL"
        });
    } catch (error) {
        console.error("Error calling Gemini API for backfill:", error);
        throw new HttpsError("internal", "Failed to backfill AI insights.", error.message);
    }
});

function resolveTargetWorkoutMinutes(profile) {
    const parsed = parseInt(profile?.desiredWorkoutLength, 10);
    if (!isNaN(parsed) && parsed >= 15 && parsed <= 180) return parsed;
    return 45;
}

function getStrengthVolumeSpec(targetMins) {
    if (targetMins <= 25) {
        return { minExercises: 4, maxExercises: 5, rounds: "2-3", sets: "2-3" };
    }
    if (targetMins <= 39) {
        return { minExercises: 5, maxExercises: 6, rounds: "3", sets: "3" };
    }
    if (targetMins <= 55) {
        return { minExercises: 6, maxExercises: 7, rounds: "3-4", sets: "3-4" };
    }
    return { minExercises: 7, maxExercises: 8, rounds: "3-4", sets: "3-4" };
}

function formatStrengthTypePreference(profile) {
    const st = String(profile?.strengthType || "").toLowerCase();
    if (st === "full_body") return "Full Body (balanced lower body, upper-body push/pull, and core)";
    if (st === "none") return "None";
    return "Runner-Specific (single-leg stability, glutes/hips, posterior chain, calf/ankle durability, and anti-rotational core)";
}

function buildWorkoutVolumeRubric(profile, options = {}) {
    const mode = options.mode || "block";
    const mins = resolveTargetWorkoutMinutes(profile);
    const minWindow = Math.max(15, Math.round(mins * 0.8));
    const spec = getStrengthVolumeSpec(mins);
    const strengthStyle = formatStrengthTypePreference(profile);

    if (mode === "strength_guides_only") {
        return `WORKOUT DURATION & VOLUME CALIBRATION (MANDATORY):
- Target Session Duration: ${mins} mins (aim to fill ${minWindow}-${mins} mins including warmup/cooldown and rest).
- Strength Style Preference: ${strengthStyle}.
- MINIMUM EXERCISE COUNT: Every guide in 'strengthGuides' MUST include ${spec.minExercises} to ${spec.maxExercises} distinct exercises (${spec.rounds} circuit rounds with sets=1 per exercise, OR ${spec.sets} linear sets per exercise). NEVER output a 2- or 3-exercise guide.`;
    }

    if (mode === "modify") {
        return `WORKOUT DURATION & FULL-SESSION CALIBRATION (MANDATORY):
- Athlete's Daily Time Budget: ${mins} mins (target ${minWindow}-${mins} mins for a full session UNLESS the athlete's request explicitly asks for a shorter/quick/recovery session or acute pain 1-2/5 warrants scaling back).
- Strength Style Preference: ${strengthStyle}.
- FULL EXERCISE SLATE FOR STRENGTH / CORE / MOBILITY: Because 'strengthGuideReference' is null, you MUST list ALL exercises inline inside 'activities'. Include a brief warmup ('prep'), ${spec.minExercises} to ${spec.maxExercises} distinct 'work' exercises (or at least 4-5 distinct 'work' exercises even if they explicitly asked for a short 15-25 min session — NEVER just 1-2 exercises!), and a brief cooldown ('cool').
- Circuit vs Linear: If circuit ('isCircuit': true), set 'circuitRounds' to ${spec.rounds.split('-')[0]} or ${spec.rounds.split('-')[1] || spec.rounds} on the workout and 'sets': 1 on each work exercise. If linear ('isCircuit': false), set 'circuitRounds': 0 and 'sets': ${spec.sets.split('-')[0]} or ${spec.sets.split('-')[1] || spec.sets} on each work exercise.`;
    }

    if (mode === "secondary") {
        return `WORKOUT DURATION & FULL-SESSION CALIBRATION (MANDATORY):
- Athlete's Daily Time Budget: ${mins} mins/day. Strength Style Preference: ${strengthStyle}.
- DURATION TARGETING: If the athlete's notes specify a duration (e.g. "20 min core" or "45 min upper body"), match it closely. Otherwise: if Day ${options.sequenceOrder || 1} already has another non-rest workout, build a substantial 25-35 min complementary session (5-6 distinct 'work' exercises for strength/core/mobility); if Day ${options.sequenceOrder || 1} is open or a rest day, build a full ${minWindow}-${mins} min session (${spec.minExercises}-${spec.maxExercises} distinct 'work' exercises + warmup 'prep' and cooldown 'cool').
- MINIMUM EXERCISE FLOOR: For ANY strength, core, yoga, or stretching workout, NEVER return only 1-2 exercises. Even a short 15-20 min request MUST include at least 4 distinct 'work' exercises with concrete sets/reps/rest and coaching cues.`;
    }

    if (mode === "ask_coach") {
        return `REPLACEMENT WORKOUT VOLUME CALIBRATION (WHEN action === "modify_today"):
- Target Duration: Match the athlete's ${mins}-minute budget (${minWindow}-${mins} mins) UNLESS they explicitly asked to shorten/lighten today or an active physical tweak (1-3/5) warrants a lighter recovery session.
- FULL EXECUTABLE CHECKLIST: NEVER leave 'activities' empty or output only 1-2 exercises for a strength, core, mobility, or structured workout! Populate 'activities' with a warmup ('prep'), ${spec.minExercises}-${spec.maxExercises} distinct 'work' exercises (or at least 4-5 distinct 'work' exercises for a shortened 15-25 min recovery/mobility routine), and a cooldown ('cool'), with concrete sets, targetValue, targetUnit, restSeconds, equipmentRequired, coachingCue, and repsDistanceTime. Set 'strengthGuideReference': null and set top-level 'isCircuit' and 'circuitRounds' accurately.`;
    }

    // Default: 'block' (generateWorkoutBlock)
    return `DURATION-TO-VOLUME CALIBRATION (MANDATORY):
   - Treat the athlete's ${mins}-minute daily budget as a TARGET SESSION WINDOW (${minWindow}-${mins} mins) on standard non-recovery/non-taper training days, NOT merely an upper ceiling. (Shorten appropriately ONLY on Race Week taper, fresh post-race Victory Lap, explicit recovery/shakeout days, light secondary stack items, or active 1-2/5 acute injury offload.)
   - Strength Style Preference: ${strengthStyle}.
   - STRENGTH GUIDE MINIMUM EXERCISE FLOOR: Every Strength Guide in 'strengthGuides' MUST contain ${spec.minExercises} to ${spec.maxExercises} distinct exercises (${spec.rounds} circuit rounds with sets=1 per exercise, OR ${spec.sets} linear sets per exercise) so that warmup ('prep') + main strength work + rest + cooldown ('cool') genuinely fills ${minWindow}-${mins} mins. NEVER output a 2- or 3-exercise strength guide for a ${mins}-minute athlete!
   - PLACEHOLDER GUARANTEE: Every main strength workout MUST include a 'prep' warmup, a 'work' placeholder referencing its Strength Guide (e.g. { "name": "Strength Circuit A", "type": "work" }), and a 'cool' cooldown in 'activities'.`;
}

function sanitizeStrengthWorkoutTitle(title) {
    if (!title) return "Full Body";
    let clean = title
        .replace(/\b(full body strength|strength workout|strength circuit|strength routine|strength guide|strength|workout|circuit|routine|guide)\b/gi, '')
        .replace(/\b[A-Za-z]\b/g, '')
        .replace(/[-–—:]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    return clean ? clean.charAt(0).toUpperCase() + clean.slice(1) : "Full Body";
}

function getStrengthRestDefaults(profile) {
    const fitness = (profile && profile.fitnessLevel) ? String(profile.fitnessLevel).toLowerCase() : 'intermediate';
    if (fitness === 'beginner' || fitness === 'brand_new') {
        return { defaultRest: 25, minRest: 20, defaultCRest: 45, minCRest: 40 };
    }
    if (fitness === 'advanced') {
        return { defaultRest: 10, minRest: 10, defaultCRest: 25, minCRest: 20 };
    }
    return { defaultRest: 15, minRest: 15, defaultCRest: 30, minCRest: 25 };
}

function sanitizeStrengthGuides(guides, profile) {
    if (!Array.isArray(guides)) return [];
    const letters = ["A", "B", "C", "D", "E"];
    const { defaultRest, minRest, defaultCRest, minCRest } = getStrengthRestDefaults(profile);

    return guides.map((g, idx) => ({
        ...g,
        id: g.id || letters[idx] || `G${idx + 1}`,
        title: g.title || "Strength Routine",
        ...(typeof g.isCircuit === "boolean" ? { isCircuit: g.isCircuit } : {}),
        ...(typeof g.circuitRounds === "number" && !isNaN(g.circuitRounds) ? { circuitRounds: Math.round(g.circuitRounds) } : {}),
        exercises: Array.isArray(g.exercises) ? g.exercises.map(ex => {
            const targetVal = typeof ex.targetValue === 'number' && !isNaN(ex.targetValue) ? ex.targetValue : (parseInt(ex.targetValue, 10) || 10);
            const minTarget = typeof ex.minimumViableTarget === 'number' && !isNaN(ex.minimumViableTarget) ? ex.minimumViableTarget : (parseInt(ex.minimumViableTarget, 10) || Math.max(1, Math.floor(targetVal / 2)));
            const setsNum = typeof ex.sets === 'number' && !isNaN(ex.sets) ? ex.sets : (parseInt(ex.sets, 10) || 1);
            const effectiveMinRest = setsNum > 1 ? Math.max(30, minRest) : minRest;
            const effectiveDefaultRest = setsNum > 1 ? 45 : defaultRest;
            const rawRest = typeof ex.restSeconds === 'number' && !isNaN(ex.restSeconds) ? ex.restSeconds : parseInt(ex.restSeconds, 10);
            const restSec = (!isNaN(rawRest) && rawRest >= effectiveMinRest)
                ? Math.round(rawRest / 5) * 5
                : effectiveDefaultRest;
            const rawCRest = typeof ex.circuitRestSeconds === 'number' && !isNaN(ex.circuitRestSeconds) ? ex.circuitRestSeconds : parseInt(ex.circuitRestSeconds, 10);
            const cRestSec = (!isNaN(rawCRest) && rawCRest >= minCRest)
                ? Math.round(rawCRest / 5) * 5
                : defaultCRest;
            const exKey = (ex.exerciseKey || ex.name || 'exercise').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
            const tType = ex.targetType || "reps";
            return {
                name: ex.name || "Exercise",
                exerciseKey: exKey,
                targetType: tType,
                targetValue: targetVal,
                minimumViableTarget: minTarget,
                isPerSide: Boolean(ex.isPerSide),
                sets: setsNum,
                restSeconds: restSec,
                circuitRestSeconds: cRestSec,
                equipmentRequired: ex.equipmentRequired || "Bodyweight",
                coachingCue: ex.coachingCue || ex.description || "Maintain proper posture and control.",
                description: ex.description || ex.coachingCue || "Target muscle exercise.",
                setsReps: ex.setsReps || `${targetVal} ${tType}${ex.isPerSide ? '/side' : ''}`
            };
        }) : []
    }));
}

function sanitizeInlineActivities(activities, profile, workoutType = "", isCircuitWorkout = false) {
    if (!Array.isArray(activities)) return [];
    const { defaultRest, minRest, defaultCRest, minCRest } = getStrengthRestDefaults(profile);
    const isCardioSession = ["run", "walk", "bike", "swim", "easy", "fast", "long", "tempo", "interval", "recovery", "base", "aerobic"].includes(String(workoutType || "").toLowerCase());

    return activities
        .filter(a => a && typeof a === "object" && (a.name || a.repsDistanceTime))
        .map(act => {
            const nameStr = String(act.name || "Movement").trim();
            const inferredType = ["prep", "work", "cool"].includes(act.type)
                ? act.type
                : (/warm|prep|dynamic/i.test(nameStr) ? "prep" : (/cool|stretch|flush/i.test(nameStr) && !/run/i.test(nameStr) ? "cool" : "work"));
            const isCardioAct = isCardioSession || /run|jog|walk|stride|sprint|interval|bike|swim|cycle|treadmill|rowing/i.test(nameStr);
            const targetType = act.targetType || (isCardioAct ? "time" : "reps");
            const rawTarget = typeof act.targetValue === "number" && !isNaN(act.targetValue) ? act.targetValue : parseFloat(act.targetValue);
            const targetValue = !isNaN(rawTarget) && rawTarget > 0 ? rawTarget : (targetType === "seconds" ? 30 : (targetType === "time" ? 5 : 10));
            const targetUnit = act.targetUnit || (targetType === "seconds" ? "seconds" : (targetType === "time" ? "mins" : (targetType === "distance" ? "mi" : "reps")));
            const setsNum = typeof act.sets === "number" && !isNaN(act.sets) && act.sets > 0
                ? Math.round(act.sets)
                : (parseInt(act.sets, 10) || (inferredType === "work" && !isCardioAct && !isCircuitWorkout ? 3 : 1));
            const rawMin = typeof act.minimumViableTarget === "number" && !isNaN(act.minimumViableTarget) ? act.minimumViableTarget : parseInt(act.minimumViableTarget, 10);
            const minTarget = (!isNaN(rawMin) && rawMin > 0) ? rawMin : Math.max(1, Math.floor(targetValue / 2));

            let restSec = null;
            const rawRest = typeof act.restSeconds === "number" && !isNaN(act.restSeconds) ? act.restSeconds : parseInt(act.restSeconds, 10);
            if (inferredType === "work") {
                if (isCardioAct) {
                    // NEVER clamp running interval rest periods down
                    restSec = (!isNaN(rawRest) && rawRest > 0) ? Math.round(rawRest) : null;
                } else {
                    const effMin = (!isCircuitWorkout && setsNum > 1) ? Math.max(30, minRest) : minRest;
                    const effDef = (!isCircuitWorkout && setsNum > 1) ? 45 : defaultRest;
                    restSec = (!isNaN(rawRest) && rawRest >= effMin) ? Math.round(rawRest / 5) * 5 : effDef;
                }
            } else if (!isNaN(rawRest) && rawRest > 0) {
                restSec = Math.round(rawRest / 5) * 5;
            }

            const rawCRest = typeof act.circuitRestSeconds === "number" && !isNaN(act.circuitRestSeconds) ? act.circuitRestSeconds : parseInt(act.circuitRestSeconds, 10);
            const cRestSec = (!isCardioAct && isCircuitWorkout)
                ? ((!isNaN(rawCRest) && rawCRest >= minCRest) ? Math.round(rawCRest / 5) * 5 : defaultCRest)
                : ((!isNaN(rawCRest) && rawCRest > 0) ? Math.round(rawCRest / 5) * 5 : null);

            const exKey = (act.exerciseKey || nameStr).toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
            const defaultRepsStr = targetType === "seconds"
                ? `${targetValue}s${act.isPerSide ? "/side" : ""}`
                : (targetType === "time"
                    ? `${targetValue} ${targetUnit}`
                    : `${targetValue} ${targetUnit}${act.isPerSide ? "/side" : ""}`);

            return {
                ...act,
                name: nameStr,
                type: inferredType,
                exerciseKey: exKey,
                sets: setsNum,
                targetType,
                targetValue,
                targetUnit,
                minimumViableTarget: minTarget,
                isPerSide: Boolean(act.isPerSide),
                restSeconds: restSec,
                ...(cRestSec !== null ? { circuitRestSeconds: cRestSec } : {}),
                equipmentRequired: act.equipmentRequired || "Bodyweight",
                coachingCue: act.coachingCue || act.description || "",
                description: act.description || act.coachingCue || "",
                targetPace: isCardioAct ? (act.targetPace || null) : null,
                repsDistanceTime: act.repsDistanceTime || defaultRepsStr
            };
        });
}

function sanitizeInlineWorkout(rawWorkout, profile, defaults = {}) {
    if (!rawWorkout || typeof rawWorkout !== "object") return null;
    const type = String(rawWorkout.type || defaults.type || "easy").toLowerCase();
    let defaultRpe = 2;
    if (type === "fast" || type === "interval" || type === "tempo" || rawWorkout.isSpeedWorkout || rawWorkout.isBenchmark) defaultRpe = 4;
    else if (type === "strength" || type === "core") defaultRpe = 3;
    else if (type === "rest") defaultRpe = 1;

    const parsedRpe = typeof rawWorkout.targetRPE === "number" && !isNaN(rawWorkout.targetRPE)
        ? Math.round(rawWorkout.targetRPE)
        : parseInt(rawWorkout.targetRPE, 10);
    const targetRPE = (!isNaN(parsedRpe) && parsedRpe >= 1 && parsedRpe <= 5) ? parsedRpe : defaultRpe;

    const rawActs = Array.isArray(rawWorkout.activities) ? rawWorkout.activities : [];
    const anyActCircuit = rawActs.some(a => a && (a.isCircuit || (typeof a.circuitRounds === "number" && a.circuitRounds > 1)));
    const firstActRounds = rawActs.find(a => a && typeof a.circuitRounds === "number" && a.circuitRounds > 1)?.circuitRounds || null;

    const isStrengthLike = ["strength", "core", "yoga", "stretching"].includes(type) || rawWorkout.workoutCategory === "strength";
    let isCircuit = typeof rawWorkout.isCircuit === "boolean"
        ? rawWorkout.isCircuit
        : (anyActCircuit || (typeof rawWorkout.circuitRounds === "number" && rawWorkout.circuitRounds > 1));
    let circuitRounds = 0;
    if (isCircuit) {
        const rawRounds = typeof rawWorkout.circuitRounds === "number" && rawWorkout.circuitRounds > 1
            ? Math.round(rawWorkout.circuitRounds)
            : (firstActRounds ? Math.round(firstActRounds) : 3);
        circuitRounds = Math.max(2, rawRounds);
    }

    const sanitizedActs = sanitizeInlineActivities(rawActs, profile, type, isCircuit);
    const targetDuration = (typeof rawWorkout.targetDuration === "number" && !isNaN(rawWorkout.targetDuration) && rawWorkout.targetDuration > 0)
        ? Math.round(rawWorkout.targetDuration)
        : (parseInt(rawWorkout.targetDuration, 10) || defaults.targetDuration || resolveTargetWorkoutMinutes(profile));
    const targetDistance = (rawWorkout.targetDistance !== null && rawWorkout.targetDistance !== undefined && !isNaN(parseFloat(rawWorkout.targetDistance)))
        ? parseFloat(rawWorkout.targetDistance)
        : null;

    const workoutTitle = type === "strength"
        ? sanitizeStrengthWorkoutTitle(rawWorkout.workoutTitle)
        : (rawWorkout.workoutTitle || defaults.workoutTitle || "Workout");

    const distanceDuration = rawWorkout.distanceDuration
        || (targetDistance ? `${targetDistance} mi${targetDuration ? ` in ${targetDuration} mins` : ""}` : `${targetDuration} mins`);

    return {
        ...rawWorkout,
        workoutTitle,
        type,
        workoutCategory: rawWorkout.workoutCategory || (isStrengthLike ? (type === "strength" || type === "core" ? "strength" : "cross_training") : (type === "rest" ? "rest" : "continuous_run")),
        targetRPE,
        isCircuit,
        circuitRounds: isCircuit ? circuitRounds : 0,
        isSpeedWorkout: Boolean(rawWorkout.isSpeedWorkout),
        isBenchmark: Boolean(rawWorkout.isBenchmark),
        targetDistance,
        targetDuration,
        distanceDuration,
        strengthGuideReference: null,
        activities: sanitizedActs
    };
}

exports.generateWorkoutBlock = onCall({
    secrets: [geminiApiKey],
    cors: true,
    timeoutSeconds: 120
}, async (request) => {
    const {
        profile,
        phaseIndex,
        history,
        simpleMode,
        trainingMetrics,
        blockLengthDays,
        isRaceWeek,
        isBridgeBlock,
        isVictoryLap,
        isOpenFlow,
        openFlowFocus,
        scheduledAnchors,
        daysUntilRace,
        daysSinceRace,
        targetDistance,
        raceWeatherContext,
        pendingMonthlyRollup
    } = request.data;

    const effectiveOpenFlow = Boolean(isOpenFlow || profile?.journeyStatus === 'open_flow' || profile?.primaryGoal === 'open_flow');
    const cleanAnchors = Array.isArray(scheduledAnchors) ? scheduledAnchors.filter(a => a && a.sequenceOrder >= 1) : [];
    const secondaryGoal = (profile?.secondaryGoal && profile.secondaryGoal.enabled && profile.secondaryGoal.label) ? profile.secondaryGoal : null;

    const targetDays = (typeof blockLengthDays === 'number' && blockLengthDays >= 1 && blockLengthDays <= 10)
        ? Math.round(blockLengthDays)
        : 7;
    const blockId = "blk-" + Date.now();
    const resolvedDistance = targetDistance || profile?.targetDistance || profile?.dynamicGoalData?.targetDistance || "5K";
    const resolvedTargetDate = profile?.targetDate || profile?.dynamicGoalData?.targetDate || null;
    const resolvedDaysUntil = typeof daysUntilRace === 'number' ? daysUntilRace : (typeof profile?.daysUntilRace === 'number' ? profile.daysUntilRace : null);

    const distanceToMiles = (distLabel) => {
        const s = String(distLabel || '').toLowerCase();
        if (s.includes('half')) return 13.11;
        if (s.includes('marathon')) return 26.22;
        if (s.includes('10k')) return 6.21;
        if (s.includes('5k')) return 3.11;
        const n = parseFloat(s);
        return !isNaN(n) && n > 0 ? n : 3.11;
    };
    const raceMiles = distanceToMiles(resolvedDistance);
    const abilityPace = profile?.currentEstimated5k || profile?.baseline5k || profile?.activeAdjustedGoal || 'goal';

    const parsedDaysSinceRace = (typeof daysSinceRace === 'number' && !isNaN(daysSinceRace)) ? daysSinceRace : null;
    const isPostBreakVictoryLap = Boolean(isVictoryLap && parsedDaysSinceRace !== null && parsedDaysSinceRace >= 14);
    const isMidRecoveryVictoryLap = Boolean(isVictoryLap && parsedDaysSinceRace !== null && parsedDaysSinceRace >= 7 && parsedDaysSinceRace < 14);

    let blockModeDirective = `1. Generate a ${targetDays}-day workout block that precisely fits their Days Available to Train (use "rest" type for the remaining days).`;
    if (isVictoryLap) {
        if (isPostBreakVictoryLap) {
            const approxWeeks = Math.max(2, Math.round(parsedDaysSinceRace / 7));
            blockModeDirective = `1. RETURN-TO-RHYTHM VICTORY LAP (COMPLETED RACE ${parsedDaysSinceRace} DAYS / ~${approxWeeks} WEEKS AGO): The athlete completed their race ${parsedDaysSinceRace} days ago, so acute post-race muscle soreness has already cleared and they are easing back into regular rhythm after time off. Generate an energizing, guilt-free ${targetDays}-day ease-back Flow (sequenceOrder 1 through ${targetDays}) honoring their Days Available (${profile?.daysAvailable || 4}/wk) and Time Budget (${profile?.desiredWorkoutLength || 45} mins). Include easy conversational aerobic runs/walks, light mobility/strength to wake up legs and tendons, and optional relaxed short strides late in the week. Keep targetRPE between 2 and 3, ZERO heavy pace pressure, ZERO max-effort benchmarks, and DO NOT treat them as if they raced yesterday.`;
        } else if (isMidRecoveryVictoryLap) {
            blockModeDirective = `1. TRANSITION VICTORY LAP (COMPLETED RACE ${parsedDaysSinceRace} DAYS AGO): The athlete raced ${parsedDaysSinceRace} days ago — initial acute soreness has subsided, so shift gently from pure rest back into light aerobic movement. Generate a ${targetDays}-day recovery & rebuild Flow (sequenceOrder 1 through ${targetDays}) with 2–3 easy conversational runs (20–30 mins), light core/mobility, and generous rest days. Keep targetRPE between 1 and 2; ZERO speedwork, ZERO intervals, and ZERO heavy lower-body lifting.`;
        } else {
            blockModeDirective = `1. VICTORY LAP (FRESH POST-RACE RECOVERY FLOW${parsedDaysSinceRace !== null ? ` — ${parsedDaysSinceRace} DAYS POST-RACE` : ''}): The athlete just completed a major goal! Generate a guilt-free, ultra-light ${targetDays}-day post-race recovery & mobility block (sequenceOrder 1 through ${targetDays}). Include easy walks, gentle mobility/stretching, rest days, and at most 1–2 short super-easy 15–20 min flush jogs near the end of the block. ZERO speedwork, ZERO intervals, ZERO benchmarks, ZERO heavy strength training. Keep targetRPE between 1 and 2.`;
        }
    } else if (isRaceWeek) {
        blockModeDirective = `1. CRITICAL RACE WEEK TAPER DIRECTIVE: The athlete is entering RACE WEEK for their ${resolvedDistance} (${raceMiles} mi) race${resolvedTargetDate ? ` on ${resolvedTargetDate}` : ''}${raceWeatherContext ? ` (Forecast: ${raceWeatherContext})` : ''}. Generate an EXACT ${targetDays}-day taper block (sequenceOrder 1 through ${targetDays}) where sequenceOrder ${targetDays} IS RACE DAY!
   - Drop running volume by 40–60% compared to prior blocks to maximize freshness and supercompensation.
   - FORBID heavy lower-body strength training within 4–5 days of Race Day (no squats/lunges/deadlifts that induce DOMS). Only optional light mobility/walking/core if >3 days out.
   - ${targetDays >= 3 ? `Place a short 15–20 min easy shakeout run + 3–4 x 15s strides at current race ability pace (~${abilityPace}/mi) 1–2 days before Race Day (sequenceOrder ${Math.max(1, targetDays - 1)} or ${Math.max(1, targetDays - 2)}), and rest/light walk on the other taper days.` : `Keep pre-race days ultra-light (10–15 min shakeout or rest/mobility).`}
   - FINAL STEP (sequenceOrder ${targetDays}) MUST BE THE RACE EVENT: set "isRaceDay": true, "isBenchmark": true, "type": "fast", "workoutCategory": "continuous_run", "targetRPE": 5, "workoutTitle": "${profile?.journeyTitle || resolvedDistance} — Race Day!", "targetDistance": ${raceMiles}, and "targetPaceZone": "${abilityPace}". Anchor Race Day pacing strictly to their current demonstrated ability (~${abilityPace}/mi), NOT an unrealistic aspirational goal. Include calm, actionable race-day execution cues in targetInstructions.
   - Tailor healthInsights and every jitPreparationTip to Race Week sleep, hydration/electrolytes, low-fiber pre-race fueling, and reassuring the athlete to trust the taper.`;
    } else if (isBridgeBlock) {
        blockModeDirective = `1. PRE-RACE BRIDGE BLOCK DIRECTIVE: The athlete is ${resolvedDaysUntil !== null ? resolvedDaysUntil : targetDays + 7} days from Race Day (${targetDays} days before Race Week begins). Generate an EXACT ${targetDays}-day bridge block (sequenceOrder 1 through ${targetDays}) so finishing this block lands them cleanly at the start of Race Week (7 days out). Include 1 sharp goal-pace touch/tune-up without creating excessive fatigue, plus steady aerobic maintenance and recovery.`;
    } else if (effectiveOpenFlow) {
        const rawOpenTitle = String(profile?.journeyTitle || '').trim();
        const customOpenTitle = (rawOpenTitle && rawOpenTitle.toLowerCase() !== 'open flow') ? rawOpenTitle : '';
        const rawOpenDesc = String(profile?.journeyDescription || '').trim();
        const customOpenDesc = (rawOpenDesc && !/^rolling weekly flows tailored/i.test(rawOpenDesc)) ? rawOpenDesc : '';
        const broadGoalSummary = [customOpenTitle, customOpenDesc].filter(Boolean).join(' — ');
        const athleteWhyText = String(profile?.whyMotivation || profile?.why || 'Stay healthy and active').trim();
        blockModeDirective = `1. OPEN FLOW MODE (FLEXIBLE ROLLING FLOW — NO RIGID DEADLINE): The athlete is training in open-ended Open Flow mode anchored directly to their personal Broad Goal${broadGoalSummary ? `: "${broadGoalSummary}"` : ' (General Fitness & Consistency)'} and Athlete Why: "${athleteWhyText}". Profile: Ability/Fitness Level: ${profile?.fitnessLevel || 'intermediate'}, Current Pace: ~${abilityPace}/mi, Days Available: ${profile?.daysAvailable || 4}/wk, Daily Time Budget: ${profile?.desiredWorkoutLength || 45} mins/day${openFlowFocus ? `, Weekly Steering Preference: "${openFlowFocus}"` : ''}. Generate a balanced, energizing ${targetDays}-day block whose workout mix, modality balance, and coaching cues actively support their stated Broad Goal${broadGoalSummary ? ` ("${broadGoalSummary}")` : ''}, progress smoothly from recent history, honor their time and equipment limits, and leave room for any enabled Ongoing Secondary Goal without race-peaking pressure.`;
    }

    const secondaryGoalDirective = secondaryGoal ? `
ONGOING ATHLETE SECONDARY GOAL (Intermediate/Advanced Concurrent Focus):
- Secondary Goal: "${secondaryGoal.label}"${secondaryGoal.notes ? ` (Details: ${secondaryGoal.notes})` : ''}
- Coaching Balance Rule: Maintain a smart weekly/block balance across primary-specific sessions (~75-80% priority when on a Race/Milestone Goal, or up to ~40-50% spotlight during Open Flow), dedicated secondary-specific strength/power sessions (e.g., plyometrics/vertical jump power, upper-body strength, or mobility durability), and occasional natural crossover sessions (e.g., short hill sprints or tendon stiffness work) rather than forcing every workout to serve both goals.
- Interference & Taper Guardrail: NEVER schedule high-CNS plyometrics or heavy lower-body power the day before Z-4 speed intervals or high-impact sport anchors.${(profile?.primaryGoal === 'race' && resolvedDaysUntil !== null && resolvedDaysUntil <= 14) ? ' TAPER OVERRIDE: Race Day is <=14 days away — dial back/pause secondary plyometric load so legs arrive fresh and springy.' : ''}
` : '';

    const anchorsDirective = cleanAnchors.length > 0 ? `
PRE-SCHEDULED RECURRING WEEKLY ANCHORS FOR THIS FLOW (MUST BE HONORED ON EXACT sequenceOrder SLOTS):
${cleanAnchors.map(a => `- Day ${a.sequenceOrder} (${a.weekday || 'Scheduled'}): "${a.title}" | Type: ${a.type || 'sport'} | Est. Duration: ${a.estimatedDurationMins || 60} mins | Expected Effort: Zone ${a.expectedEffortZone || 3}/5 | Impact: ${a.impactProfile || 'lower_moderate'}${a.defaultDistance ? ` | Distance: ${a.defaultDistance} mi` : ''}${a.notes ? ` | Notes: ${a.notes}` : ''}`).join('\n')}
ANCHOR LOAD-BALANCING RULES:
- Include each scheduled anchor above on its EXACT sequenceOrder day (keep its title and estimated duration/effort).
- Program surrounding days safely around anchor fatigue (e.g., avoid Z-4 track intervals immediately after a Z-4 lower-impact court sport or heavy run club).
- If an anchor is heavy (duration >= 45 mins OR effort Zone >= 4), treat it as the full session for that sequenceOrder (do NOT stack another hard workout on that day).
- If an anchor is light/short (duration <= 35 mins AND effort Zone <= 2) and fits the athlete's goals/time, you may optionally pair ONE complementary short session of a different type on that same sequenceOrder.
` : '';
    
    // Format Training Load & Consistency Signals
    let metricsContext = "";
    if (trainingMetrics) {
        const sections = [];
        if (trainingMetrics.weightTrend && trainingMetrics.weightTrend.currentWeight) {
            const wt = trainingMetrics.weightTrend;
            const deltaStr = wt.deltaLbs !== undefined && wt.deltaLbs !== null ? ` (Change: ${wt.deltaLbs > 0 ? '+' : ''}${wt.deltaLbs} lbs over ${wt.daysElapsed || 14} days)` : '';
            sections.push(`- Biometric Status: Weight = ${wt.currentWeight} lbs${deltaStr}`);
        }
        if (trainingMetrics.weeklyVolume && Array.isArray(trainingMetrics.weeklyVolume) && trainingMetrics.weeklyVolume.length > 0) {
            const volLines = trainingMetrics.weeklyVolume.map(v => `${v.label || 'Block'}: ${v.totalMiles || 0} mi (${v.totalMinutes || 0} mins across ${v.runCount || 0} runs, ${v.strengthCount || 0} strength)`).join(' | ');
            const deltaText = trainingMetrics.volumeDeltaPct !== undefined && trainingMetrics.volumeDeltaPct !== null ? ` | Progression Rate: ${trainingMetrics.volumeDeltaPct > 0 ? '+' : ''}${trainingMetrics.volumeDeltaPct}%` : '';
            sections.push(`- Recent Volume Load (Last 2 Blocks): ${volLines}${deltaText}`);
        }
        if (trainingMetrics.recentJITConsistency) {
            const j = trainingMetrics.recentJITConsistency;
            const daysText = j.daysElapsedForLastBlock ? ` | Completed previous ${j.workoutCount || 7} workouts across ${j.daysElapsedForLastBlock} calendar days` : '';
            const spanText = (j.totalWorkoutsEvaluated && j.totalSpanDays) ? ` (Total history span: ${j.totalWorkoutsEvaluated} workouts across ${j.totalSpanDays} calendar days)` : '';
            sections.push(`- JIT Consistency & Cadence: ${j.score || 100}% consistency (${j.rating || 'On-schedule'})${daysText}${spanText}`);
        }
        if (sections.length > 0) {
            metricsContext = `\nTraining Load & Consistency Signals (Recent Completed Blocks):\n` + sections.join('\n') + '\n';
        }
    }

    // Format Ground-Truth Workout History (Chronological, last 2 completed blocks / up to 14 activities)
    let historyContext = "No recent workout history logged yet.";
    if (history && Array.isArray(history) && history.length > 0) {
        historyContext = history.map(h => {
            const dateStr = h.dateExecuted ? new Date(h.dateExecuted).toISOString().split('T')[0] : 'Recent';
            const typeLabel = (h.type || h.actualActivityType || 'run').toUpperCase();
            const catLabel = h.workoutCategory === 'intervals' ? 'INTERVALS' : (h.workoutCategory ? h.workoutCategory.toUpperCase() : 'RUN');
            
            let outputDetails = [];
            if (h.actualLoggedDistance) {
                outputDetails.push(`${h.actualLoggedDistance} mi`);
            } else if (h.targetDistance) {
                outputDetails.push(`${h.targetDistance} mi`);
            }

            if (h.actualLoggedDuration) {
                outputDetails.push(`${h.actualLoggedDuration} mins`);
            } else if (h.targetDuration) {
                outputDetails.push(`${h.targetDuration} mins`);
            }

            if (h.intervalRepCount && h.intervalWorkValue) {
                outputDetails.unshift(`${h.intervalRepCount} x ${h.intervalWorkValue}${h.intervalWorkUnit || 'm'}`);
            }

            const outputStr = outputDetails.length > 0 ? ` (${outputDetails.join(', ')})` : '';
            const actualPace = h.actualLoggedPace ? `Actual Pace=${h.actualLoggedPace}/mi` : '';
            const splits = (h.repSplits && Array.isArray(h.repSplits) && h.repSplits.length > 0) ? ` | Splits=[${h.repSplits.join(', ')}]` : '';
            
            let hrZone = '';
            if (h.avgHeartRate || h.actualHeartRate) {
                const bpm = Math.round(h.avgHeartRate || h.actualHeartRate);
                const zone = h.effortZone ? ` (Zone ${h.effortZone})` : '';
                hrZone = ` | Avg HR=${bpm} BPM${zone}`;
            } else if (h.effortZone) {
                hrZone = ` | Zone ${h.effortZone}`;
            }

            const effort = h.rpeScore ? ` | Effort=RPE ${h.rpeScore}/5` : '';
            const notes = h.userWorkoutNotes ? ` | Notes: "${h.userWorkoutNotes}"` : '';

            const performance = [actualPace, splits, hrZone, effort, notes].filter(Boolean).join('');
            return `- [${dateStr} | ${typeLabel} / ${catLabel}] "${h.workoutTitle}"${outputStr}: ${performance || 'Completed as prescribed'}`;
        }).join("\n");
    }

    const equipmentString = simpleMode ? "None / Bodyweight (User requested Simple Mode)" : (profile?.equipmentList && profile.equipmentList.length > 0 ? profile.equipmentList.join(', ') : 'None / Bodyweight');
    const prescriptiveMealsEnabled = Boolean(profile?.prescriptiveMeals);
    const dietaryNotes = profile?.dietaryPreferences || "None specified";

    const nutInstructionBlock = prescriptiveMealsEnabled
        ? `3. Internally calculate their BMR using the Mifflin-St Jeor formula and formulate a daily calorie goal that supports steady progress. IMPORTANT: Stick to these maximum weight loss guardrails: If weight >= 250 lbs, max loss is 1.0%-1.5% (2.5-3.5 lbs/week). If weight 180-240 lbs, max loss is 0.5%-1.0% (1.0-2.0 lbs/week). If weight < 180 lbs, max loss is 0.25%-0.5% (0.5-1.0 lbs/week). Do not exceed these rates when formulating the daily calorie goal. Because the user enabled Prescriptive Meals (Allergies/Preferences: "${dietaryNotes}"), for each activity tier ('restDay', 'lightActivity', 'hardActivity') in 'nutritionHeuristics', return a structured object containing: 'calorieTarget' (formatted string like "1,800 kcal"), a general simple 'description' (concise, stripping out all unnecessary wordy language), and a 'meals' object with simple, actionable recommendations for 'breakfast', 'lunch', 'dinner', and 'snack' that meet that calorie target while strictly adhering to their dietary preferences. If the user provided custom notes ('gatewayOverrideNotes'), heavily adapt the upcoming workouts.`
        : `3. Internally calculate their BMR using the Mifflin-St Jeor formula and formulate a daily calorie goal that supports steady progress. IMPORTANT: Stick to these maximum weight loss guardrails: If weight >= 250 lbs, max loss is 1.0%-1.5% (2.5-3.5 lbs/week). If weight 180-240 lbs, max loss is 0.5%-1.0% (1.0-2.0 lbs/week). If weight < 180 lbs, max loss is 0.25%-0.5% (0.5-1.0 lbs/week). Do not exceed these rates when formulating the daily calorie goal. Generate simple meal examples categorized into 'restDay', 'lightActivity', and 'hardActivity' as basic summary strings. If the user provided custom notes ('gatewayOverrideNotes'), heavily adapt the upcoming workouts.`;

    const nutSchemaBlock = prescriptiveMealsEnabled
        ? `"nutritionHeuristics": {
      "restDay": { "calorieTarget": "String", "description": "String", "meals": { "breakfast": "String", "lunch": "String", "dinner": "String", "snack": "String" } },
      "lightActivity": { "calorieTarget": "String", "description": "String", "meals": { "breakfast": "String", "lunch": "String", "dinner": "String", "snack": "String" } },
      "hardActivity": { "calorieTarget": "String", "description": "String", "meals": { "breakfast": "String", "lunch": "String", "dinner": "String", "snack": "String" } }
    }`
        : `"nutritionHeuristics": {
      "restDay": "String",
      "lightActivity": "String",
      "hardActivity": "String"
    }`;

    const prompt = `You are a professional elite running coach AI and health nutritionist.
User Profile:
- Age: ${profile?.age || 'Unknown'}, Weight: ${profile?.weight || 'Unknown'} lbs, Height: ${profile?.heightInches || 'Unknown'} inches, Sex: ${profile?.sex || 'Unknown'}
- Fitness Level: ${profile?.fitnessLevel || 'Unknown'}
- Primary Goal: ${profile?.primaryGoal || 'Unknown'}
- Days Available to Train: ${profile?.daysAvailable || 4}
- Minutes Available per Day: ${resolveTargetWorkoutMinutes(profile)} mins
- Include Strength Training: ${profile?.includeStrength ? 'Yes' : 'No'}${profile?.includeStrength ? ` (Preference: ${formatStrengthTypePreference(profile)})` : ''}
- Training Focus (Strength vs Cardio): ${profile?.trainingFocusRatio === 'auto' ? 'Determine optimal ratio based on BMI, weight, and fitness level. (e.g., heavier beginners should focus on walking before loading joints with strength).' : profile?.trainingFocusRatio + '/100 (0=Heavy Strength, 100=Heavy Cardio)'}
- Available Equipment: ${equipmentString}
- Deep Motivation (Why?): ${profile?.why || 'N/A'}
- Personal Notes (Constraints/Lifestyle): ${profile?.userBaselineNotes || 'None'}
- Chronic Limitations (Long-term): ${profile?.chronicLimitations || 'None'}
- Acute Injuries (Short-term): ${profile?.acuteInjuries || 'None'}
- Emergency Overrides: ${profile?.emergencyOverrideNotes || 'None'}
- Next-Block / Gateway Override Notes: ${profile?.gatewayOverrideNotes || 'None'}
- Prescriptive Meals Enabled: ${prescriptiveMealsEnabled ? 'Yes' : 'No'}
${prescriptiveMealsEnabled ? `- Dietary Preferences/Allergies: ${dietaryNotes}` : ''}
${profile?.primaryGoal === 'race' ? `- Target Goal Race Pace: ${profile?.activeAdjustedGoal || 'N/A'} min/mi\n- Target Race Distance: ${resolvedDistance}\n${resolvedTargetDate ? `- Target Race Date: ${resolvedTargetDate}${resolvedDaysUntil !== null ? ` (${resolvedDaysUntil} days away)` : ''}\n` : ''}${profile?.raceWeekNotes ? `- Race Week Commitments/Notes: ${profile.raceWeekNotes}\n` : ''}` : (resolvedTargetDate ? `- Target Milestone Date: ${resolvedTargetDate}${resolvedDaysUntil !== null ? ` (${resolvedDaysUntil} days away)` : ''}${profile?.targetWeight ? `\n- Target Weight Goal: ${profile.targetWeight} lbs` : ''}\n` : (profile?.targetWeight ? `- Target Weight Goal: ${profile.targetWeight} lbs\n` : ''))}- Current Estimated Fitness Pace: ${profile?.currentEstimated5k || profile?.baseline5k || 'N/A'} min/mi
${secondaryGoalDirective}${anchorsDirective}${formatCoachMemoryPromptBlock(profile)}${metricsContext}
Recent Workout History (Last 2 Completed Blocks / Up to 14 Activities):
${historyContext}

${(!effectiveOpenFlow && profile?.macrocyclePlan && profile.macrocyclePlan.length > 0) ? `\nOverarching Macrocycle Plan:\n${JSON.stringify(profile.macrocyclePlan, null, 2)}\n(Use this to maintain narrative context for the current phase)` : ''}

${effectiveOpenFlow ? 'The athlete is in Open Flow mode (no fixed macrocycle phases).' : `The user is entering Macrocycle Phase ${phaseIndex || 1}.`}

${blockModeDirective}
${isRaceWeek || (isVictoryLap && !isPostBreakVictoryLap) ? 'Skip heavy strength guides for this block (return an empty strengthGuides array unless prescribing light bodyweight mobility).' : `If strength training is Yes, include at least 1-2 "strength" workouts.
For main strength workouts, ALWAYS link them to a Strength Guide by generating 1 to 3 specific Strength Guides for the week (assigned unique IDs like "A", "B", "C"), setting 'strengthGuideReference' to that exact ID, and setting 'activities' to a single placeholder item (e.g. [{ "name": "Strength Circuit A", "type": "work" }]). Do NOT list custom strength exercises inline inside 'activities' for main strength workouts. Inline activities in 'activities' should only be used for warmups ("prep") or cooldowns ("cool").`}
SEQUENCE ORDER RULES: For days 1 through ${targetDays}, every day must have at least one activity (which could be cardio, strength, or rest). You may assign a maximum of TWO activities per day on non-rest days if it fits the user's goals (EXCEPT on Race Day, where ONLY the single race workout is scheduled). If you assign two activities on the same day, they MUST NOT be of the same type (e.g., one cardio and one strength is allowed. Two cardio or two strength is forbidden). If a day is a 'rest' day, there must be NO other activities scheduled on that day. IMPORTANT: When stacking, you MUST create two completely separate workout objects in the JSON array (one for the cardio, one for the strength) with the same sequenceOrder. DO NOT combine them into a single workout object.

2. Attach a 'jitPreparationTip' to EVERY workout object (including rest days). This tip should instruct the user on what to do *the day before* or *the hours leading up to* this specific workout to prepare/fuel/recover.

${nutInstructionBlock}
4. SPORTS SCIENCE LOAD PROGRESSION & JIT CONSISTENCY DIRECTIVES:
   - Evaluate their recent 2-week history, actual weekly volume (miles/minutes), and JIT consistency.
   - If JIT consistency is high (>=90%) and logged RPE/effort was low/moderate, you may safely progress weekly running volume by 5-10% and scale interval work toward their target fitness.
   - If JIT consistency shows extended gaps (took >8-9 days for 7 workouts) or logged RPE was high (4-5), prioritize consolidation, hold volume steady, or insert extra active recovery/walking.
   - Never increase weekly running distance by more than 10-15% compared to their previous block.
5. CRITICAL STRENGTH WORKOUT FORMULAS & ANATOMICAL NAMING:
   - For strength workouts, set 'workoutTitle' strictly to the anatomical or functional body focus (e.g. 'Full Body', 'Core & Lower Body', 'Posterior Chain & Glutes', 'Upper Body Push/Pull', 'Hips & Ankle Stability'). NEVER include words like 'Strength', 'Workout', 'Circuit', 'Routine', or letter identifiers like 'Guide A' in 'workoutTitle'.
   - Set 'isCircuit' to true or false directly on the workout object.
   - For Circuit Workouts (isCircuit: true): Each exercise in strengthGuides represents volume PER ROUND. Set 'sets' to 1 on each exercise, specify total circuit rounds in 'circuitRounds' (e.g. 3) on the workout object, and set 'targetValue' to a single discrete integer (e.g. 10 reps or 30 seconds). NEVER output text ranges like '10-12 reps'.
   - For Linear Workouts (isCircuit: false): Set 'sets' on each exercise to total sets (e.g. 3), set 'circuitRounds' to 0 on the workout object, and specify 'targetValue' as a single discrete integer (e.g. 10).
   - 'strengthGuideReference' on the workout object MUST be the exact matching ID of an entry in 'strengthGuides' (e.g. 'A', 'B', or 'C'). If a workout is cardio or rest, set 'strengthGuideReference' to null.
6. MOVEMENT & COACHING DIRECTIVES:
   - 'exerciseKey' MUST be a standardized lowercase snake_case movement key (e.g. 'goblet_squat', 'push_up', 'plank', 'reverse_lunge', 'dumbbell_row').
   - 'equipmentRequired' MUST be strictly chosen from their Available Equipment list (e.g. 'Dumbbells', 'Bodyweight').
   - 'coachingCue' MUST be 1 short, actionable form tip focusing on bio-mechanics and taking any reported acute injuries into account.
7. ${buildWorkoutVolumeRubric(profile, { mode: "block" })}
8. CRITICAL 'type' Validation: The 'type' field of a workout MUST be exactly one of these strings: "run", "walk", "bike", "swim", "easy", "fast", "long", "tempo", "interval", "recovery", "base", "aerobic", "strength", "sport", "yoga", "stretching", "rest". Do not invent new types.
9. CRITICAL STRUCTURED INTERVAL DIRECTIVE: For any interval, track, tempo interval, or speed session (where workoutCategory is 'intervals' or type is 'interval'/'tempo'/'fast' with reps):
   - You MUST set 'intervalRepCount' to the integer rep count (e.g. 3, 5, 8).
   - You MUST set 'intervalType' to 'time' or 'distance'.
   - You MUST set 'intervalWorkValue' (e.g. 5 for 5 mins, 400 for 400m, 1000 for 1000m). If specifying minutes and seconds (e.g. 5 min 15 sec), set 'intervalWorkValue' as integer seconds (315) with 'intervalWorkUnit': 'seconds', or integer minutes (5) with 'intervalWorkUnit': 'mins'. NEVER output decimal minutes like 5.25.
   - You MUST set 'intervalWorkUnit' ('mins', 'seconds', 'm', 'km', 'mi').
   - You MUST set 'intervalRestSeconds' as an integer number of seconds (e.g. 120 for 2 min rest, 90 for 90s rest, 60 for 1 min rest).
   - You MUST set 'intervalTargetPace' to a SINGLE discrete target pace in MM:SS format (e.g. '7:08'). NEVER return a range like '7:00-7:15'. If you calculate a range, return the exact midpoint integer.
   - In 'repsDistanceTime' on the work activity, state the structure clearly formatted with clean times (e.g. '5 mins @ 7:08 (2 min rest)' or '5:15 @ 7:08 (2 min rest)'). NEVER output decimal strings like '5.25 mins' or '5.25 reps'.
10. SINGLE TARGET PACE DIRECTIVE: Whenever specifying a target pace (in 'targetPaceZone' or 'intervalTargetPace'), you MUST output a SINGLE discrete target pace in MM:SS format (e.g. '7:08', '8:15'). NEVER return a range like '7:00-7:15'. Return the exact midpoint.
11. BEGINNER & RECOVERY PACING RULE: If the user's primary goal is 'health' or 'recovery', or fitness level is beginner, DO NOT enforce rigid numerical MM:SS paces in targetPaceZone. Always prescribe clear, comfortable targetDistance (in miles) or targetDuration (in minutes), but use qualitative targetPaceZone descriptions such as "Easy Walk", "Brisk Walk", "Conversational Jog", or "Active Flush".
12. TARGET RPE DIRECTIVE: Assign a 'targetRPE' property to EVERY workout object as a single integer from 1 to 5 (1=Recovery/Restful, 2=Easy/Conversational, 3=Moderate/Steady, 4=Hard/Threshold, 5=Max Effort/Failure).

Return ONLY a valid JSON object matching this exact structure:
{
  "workouts": [
    {
      "id": "act-X",
      "phaseNumber": ${phaseIndex || 1},
      "sequenceOrder": 1,
      "workoutTitle": "String (For strength: anatomical focus only like 'Full Body' or 'Core & Legs')",
      "type": "String (MUST be exactly one of the validated types above)",
      "workoutCategory": "String (MUST be exactly one of: 'continuous_run', 'intervals', 'strength', 'rest', 'cross_training')",
      "targetRPE": "Number (Integer 1 to 5)",
      "isCircuit": "Boolean (true if circuit, false if linear or cardio/rest)",
      "circuitRounds": "Number or null (e.g. 3 for circuits, 0 or null for linear/cardio)",
      "isSpeedWorkout": Boolean,
      "isBenchmark": Boolean,
      "isRaceDay": Boolean,
      "intervalRepCount": "Number or null (e.g. 3, 5, 8 if interval session, else null)",
      "intervalType": "String or null ('time' or 'distance' if interval session, else null)",
      "intervalWorkValue": "Number or null (e.g. 5, 400, 1000, else null)",
      "intervalWorkUnit": "String or null ('mins', 'seconds', 'm', 'km', 'mi', else null)",
      "intervalRestSeconds": "Number or null (Rest duration in seconds between reps, e.g. 120, 90, 60, else null)",
      "intervalTargetPace": "String or null (Single target pace in MM:SS format, e.g. '7:08', else null)",
      "targetDistance": "Number (Target distance in miles, if applicable, e.g., 3.0 or 4.5)",
      "targetDuration": "Number (Target duration in minutes, if applicable, e.g., 45 or 60)",
      "targetInstructions": "String (Keep under 100 characters)",
      "targetPaceZone": "String (For walking: use Easy Walk, Brisk Walk, Power Walk. For running: single MM:SS pace like '7:08', or easy, goal, tempo, long, or null)",
      "jitPreparationTip": "String (Actionable prep/fueling tip for THIS workout)",
      "strengthGuideReference": "String or null (e.g. 'A', 'B', or 'C' for strength, null for cardio/rest)",
      "activities": [
        {
          "name": "String (e.g., Dynamic Warmup, Tempo Intervals, Strength Circuit A)",
          "type": "String (prep, work, cool)",
          "sets": Number,
          "targetType": "String ('time', 'distance', 'reps', 'seconds')",
          "targetValue": Number,
          "targetUnit": "String ('mins', 'm', 'km', 'mi', 'seconds', 'reps')",
          "restSeconds": Number,
          "targetPace": "String (Single MM:SS e.g. '7:08' or null)",
          "repsDistanceTime": "String (e.g. '5 mins @ 7:08 (2 min rest)')"
        }
      ]
    }
  ],
  "strengthGuides": [
    {
      "id": "String (e.g., 'A', 'B', 'C')",
      "title": "String (e.g. Hip Stability)",
      "isCircuit": "Boolean (true if circuit, false if linear straight sets)",
      "circuitRounds": "Number (e.g. 3 or 4 if circuit, 0 if linear)",
      "exercises": [
        {
          "name": "String (e.g. Goblet Squats)",
          "exerciseKey": "String (lowercase_snake_case e.g. goblet_squat)",
          "targetType": "String ('reps', 'seconds', 'failure')",
          "targetValue": Number,
          "minimumViableTarget": Number,
          "isPerSide": Boolean,
          "sets": Number,
          "restSeconds": Number,
          "circuitRestSeconds": Number,
          "equipmentRequired": "String (e.g. Dumbbells, Bodyweight)",
          "coachingCue": "String (1 short actionable form tip)",
          "description": "String (1-2 sentence overview)",
          "setsReps": "String (Standardized fallback string e.g. '10 reps')"
        }
      ]
    }
  ],
  "healthInsights": {
    "movementTip": "String",
    "hydrationRecovery": "String",
    ${nutSchemaBlock}
  }
}`;

    try {
        const parsedData = await generateJsonContent(geminiApiKey.value(), {
            contents: prompt,
            model: MODEL_COACH,
            thinkingLevel: "LOW"
        });
        
        let workouts = parsedData.workouts || parsedData;
        if (!Array.isArray(workouts)) workouts = [];
        
        // Programmatic Deduplication Check
        const seenActivities = {};
        const deduplicatedWorkouts = [];
        workouts.forEach((w) => {
            const day = w.sequenceOrder;
            if (!seenActivities[day]) {
                seenActivities[day] = new Set();
            }
            
            const broadType = w.type === 'rest'
                ? 'rest'
                : (w.type === 'strength' ? 'strength' : (['yoga', 'stretching'].includes(w.type) ? 'mobility' : 'cardio'));
            
            if (broadType === 'rest' && seenActivities[day].size > 0) {
                return; // Can't have rest if already scheduled something else
            }
            if (seenActivities[day].has('rest') && broadType !== 'rest') {
                return; // Can't schedule anything else if rest is already scheduled
            }
            if (seenActivities[day].has(broadType)) {
                return; // Duplicate type (e.g., double cardio or double strength), drop it
            }
            if (seenActivities[day].size >= 2) {
                return; // Max 2 activities per day, drop it
            }
            
            seenActivities[day].add(broadType);
            deduplicatedWorkouts.push(w);
        });
        
        const cleanGuides = sanitizeStrengthGuides(parsedData.strengthGuides || [], profile);

        workouts = deduplicatedWorkouts.map((w, index) => {
            let defaultRpe = 2;
            if (w.type === 'fast' || w.isSpeedWorkout || w.isBenchmark) defaultRpe = 4;
            else if (w.type === 'strength') defaultRpe = 3;
            else if (w.type === 'rest') defaultRpe = 1;

            const targetRPE = typeof w.targetRPE === 'number' && w.targetRPE >= 1 && w.targetRPE <= 5 ? Math.round(w.targetRPE) : defaultRpe;

            let workoutTitle = w.workoutTitle;
            const explicitIsCircuit = typeof w.isCircuit === 'boolean' ? w.isCircuit : undefined;
            let isCircuit = Boolean(w.isCircuit);
            let circuitRounds = typeof w.circuitRounds === 'number' && !isNaN(w.circuitRounds) ? Math.round(w.circuitRounds) : null;
            let strengthGuideRef = w.strengthGuideReference || null;
            let activitiesList = Array.isArray(w.activities) ? [...w.activities] : [];

            if (w.type === 'strength' || w.workoutCategory === 'strength' || strengthGuideRef) {
                workoutTitle = sanitizeStrengthWorkoutTitle(workoutTitle);
                let matchedGuide = cleanGuides.find(g => g.id && g.id.toLowerCase() === (strengthGuideRef || '').toLowerCase());
                if (!matchedGuide && cleanGuides.length > 0) {
                    matchedGuide = cleanGuides[0];
                    strengthGuideRef = matchedGuide.id;
                }
                if (matchedGuide) {
                    if (typeof matchedGuide.isCircuit === 'boolean') {
                        isCircuit = matchedGuide.isCircuit;
                    } else if (explicitIsCircuit !== undefined) {
                        isCircuit = explicitIsCircuit;
                    } else {
                        const looksLinear = Array.isArray(matchedGuide.exercises) && matchedGuide.exercises.some(ex => Number(ex.sets) > 1);
                        isCircuit = !looksLinear;
                    }
                    if (isCircuit) {
                        circuitRounds = (typeof matchedGuide.circuitRounds === 'number' && matchedGuide.circuitRounds > 0)
                            ? Math.round(matchedGuide.circuitRounds)
                            : ((typeof circuitRounds === 'number' && circuitRounds > 1) ? circuitRounds : 3);
                    } else {
                        circuitRounds = 0;
                    }

                    // Guarantee a 'work' placeholder exists so client always expands the linked Strength Guide
                    const hasWorkPlaceholder = activitiesList.some(a =>
                        a && a.type === 'work' && !/run|jog|walk|stride|sprint|interval|bike|swim|cycle|treadmill|rowing|warm-up|cool-down|cooldown|warmup/i.test(a.name || '')
                    );
                    if (!hasWorkPlaceholder) {
                        const placeholder = {
                            name: matchedGuide.title ? `${matchedGuide.title} (Guide ${matchedGuide.id})` : `Strength Circuit ${matchedGuide.id}`,
                            type: 'work',
                            strengthGuideReference: matchedGuide.id
                        };
                        const firstCoolIdx = activitiesList.findIndex(a => a && (a.type === 'cool' || /cool|stretch/i.test(a.name || '')));
                        if (firstCoolIdx !== -1) {
                            activitiesList.splice(firstCoolIdx, 0, placeholder);
                        } else {
                            activitiesList.push(placeholder);
                        }
                    }
                }
            }

            return {
                ...w,
                id: "ai-act-" + Date.now() + "-" + index,
                blockId: blockId,
                expectedBlockLength: targetDays,
                isBridgeBlock: Boolean(isBridgeBlock),
                isRaceWeekBlock: Boolean(isRaceWeek),
                isVictoryLap: Boolean(isVictoryLap),
                isOpenFlow: effectiveOpenFlow,
                isRaceDay: Boolean(w.isRaceDay || (isRaceWeek && Number(w.sequenceOrder) === targetDays && w.type !== 'rest')),
                workoutTitle: workoutTitle,
                isCircuit: isCircuit,
                circuitRounds: circuitRounds,
                strengthGuideReference: strengthGuideRef,
                activities: activitiesList,
                targetRPE: targetRPE,
                completed: false,
                dateExecuted: null,
                actualLoggedPace: null,
                rpeScore: null
            };
        });

        // Guarantee every checked Scheduled Anchor is preserved on its projected sequenceOrder slot
        if (cleanAnchors.length > 0 && !isRaceWeek) {
            cleanAnchors.forEach((anc, aIdx) => {
                const seq = Number(anc.sequenceOrder);
                const dayList = workouts.filter(w => Number(w.sequenceOrder) === seq);
                const matched = dayList.find(w =>
                    (w.workoutTitle && anc.title && w.workoutTitle.toLowerCase().includes(anc.title.toLowerCase().slice(0, 8))) ||
                    (anc.type && w.type === anc.type)
                );
                if (matched) {
                    matched.isRecurringAnchor = true;
                    matched.anchorId = anc.anchorId || anc.id || null;
                    matched.anchorWeekday = anc.weekday || null;
                    if (!matched.targetDuration && anc.estimatedDurationMins) matched.targetDuration = Number(anc.estimatedDurationMins);
                    if (!matched.targetRPE && anc.expectedEffortZone) matched.targetRPE = Number(anc.expectedEffortZone);
                } else {
                    // Remove rest on this slot before placing anchor
                    workouts = workouts.filter(w => !(Number(w.sequenceOrder) === seq && w.type === 'rest'));
                    const isHeavyAnchor = (Number(anc.estimatedDurationMins) >= 45) || (Number(anc.expectedEffortZone) >= 4);
                    if (isHeavyAnchor) {
                        workouts = workouts.filter(w => Number(w.sequenceOrder) !== seq);
                    } else {
                        const existingOnSeq = workouts.filter(w => Number(w.sequenceOrder) === seq);
                        if (existingOnSeq.length >= 2) {
                            const dropId = existingOnSeq[existingOnSeq.length - 1].id;
                            workouts = workouts.filter(w => w.id !== dropId);
                        }
                    }
                    workouts.push({
                        id: "ai-anc-" + Date.now() + "-" + aIdx,
                        phaseNumber: phaseIndex || 1,
                        sequenceOrder: seq,
                        blockId: blockId,
                        expectedBlockLength: targetDays,
                        isOpenFlow: effectiveOpenFlow,
                        isRecurringAnchor: true,
                        anchorId: anc.anchorId || anc.id || null,
                        anchorWeekday: anc.weekday || null,
                        workoutTitle: anc.title || 'Scheduled Activity',
                        type: anc.type || 'sport',
                        workoutCategory: anc.type === 'strength' ? 'strength' : (['run', 'easy', 'long', 'tempo', 'fast'].includes(anc.type) ? 'continuous_run' : 'cross_training'),
                        isSpeedWorkout: false,
                        isBenchmark: false,
                        targetDuration: Number(anc.estimatedDurationMins) || 60,
                        targetDistance: anc.defaultDistance ? parseFloat(anc.defaultDistance) : null,
                        targetRPE: Number(anc.expectedEffortZone) || 3,
                        distanceDuration: anc.defaultDistance ? `${anc.defaultDistance} mi` : `${Number(anc.estimatedDurationMins) || 60} mins`,
                        targetInstructions: anc.notes || `Scheduled ${anc.weekday || 'weekly'} session (${anc.estimatedDurationMins || 60} mins, Zone ${anc.expectedEffortZone || 3}).`,
                        jitPreparationTip: `Hydrate well and fuel lightly 60-90 mins before ${anc.title || 'your scheduled session'}.`,
                        strengthGuideReference: null,
                        activities: [],
                        completed: false,
                        dateExecuted: null,
                        actualLoggedPace: null,
                        rpeScore: null
                    });
                }
            });
            workouts.sort((a, b) => (Number(a.sequenceOrder) || 1) - (Number(b.sequenceOrder) || 1));
        }

        // Guarantee Race Day flag exists on final step when generating a Race Week block
        if (isRaceWeek && workouts.length > 0 && !workouts.some(w => w.isRaceDay)) {
            const lastWorkout = workouts[workouts.length - 1];
            lastWorkout.isRaceDay = true;
            lastWorkout.isBenchmark = true;
            if (lastWorkout.type === 'rest') lastWorkout.type = 'fast';
            if (!lastWorkout.targetDistance) lastWorkout.targetDistance = raceMiles;
        }
        
        const newMonthlySummary = pendingMonthlyRollup
            ? await generateLazyMonthlySummary(geminiApiKey.value(), pendingMonthlyRollup)
            : null;

        return { 
            workouts, 
            blockId,
            blockLengthDays: targetDays,
            strengthGuides: cleanGuides,
            healthInsights: parsedData.healthInsights || null,
            newMonthlySummary
        };
    } catch (error) {
        console.error("Error calling Gemini API:", error);
        throw new HttpsError("internal", "Failed to generate AI workouts.", error.message);
    }
});

exports.generateMacrocyclePlan = onCall({
    secrets: [geminiApiKey],
    cors: true,
    timeoutSeconds: 90,
}, async (request) => {
    const { profile } = request.data;
    
    let timelineInstruction = "timeline";
    const resolvedMacroTargetDate = profile?.dynamicGoalData?.targetDate || profile?.targetDate || null;
    if (resolvedMacroTargetDate) {
        const targetDate = new Date(resolvedMacroTargetDate);
        const now = new Date();
        const diffTime = targetDate - now;
        if (diffTime > 0) {
            const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
            const diffWeeks = Math.max(4, Math.round(diffDays / 7));
            const diffMonths = Math.max(1, Math.round(diffDays / 30.44));
            const goalNoun = profile?.primaryGoal === 'race' ? 'their race' : `their target milestone (${profile?.journeyTitle || 'goal date'})`;
            timelineInstruction = `a STRICT ${diffWeeks}-week (${diffMonths}-month) timeline until ${goalNoun}`;
        }
    } else if (profile?.primaryGoal === 'health') {
        timelineInstruction = "a STRICT 12-week foundational timeline consisting of exactly three 4-week macrocycles";
    }

    const prevCtx = profile?.previousGoalContext || null;
    const prevGoalSection = prevCtx ? `
PREVIOUS GOAL & RACE DEBRIEF CONTEXT (Carry forward into this new Goal):
- Prior Goal: ${prevCtx.journeyTitle || 'Previous Goal'}${prevCtx.raceDistanceLabel ? ` (${prevCtx.raceDistanceLabel})` : ''}
${prevCtx.baselinePace && prevCtx.endingPace ? `- Demonstrated Progression: ${prevCtx.baselinePace}/mi -> ${prevCtx.endingPace}/mi${prevCtx.raceFinishTime ? ` (Official Finish: ${prevCtx.raceFinishTime})` : ''}` : ''}
${prevCtx.weatherSummary ? `- Race-Day Conditions: ${prevCtx.weatherSummary}` : ''}
${prevCtx.debriefHeadline ? `- Coach Debrief Headline: ${prevCtx.debriefHeadline}` : ''}
${Array.isArray(prevCtx.forNextTime) && prevCtx.forNextTime.length > 0 ? `- Constructive Takeaways to Address:\n${prevCtx.forNextTime.map(t => `  * ${t}`).join('\n')}` : ''}
${prevCtx.nextGoalFocus ? `- Primary Coaching Directive for This Goal: ${prevCtx.nextGoalFocus}` : ''}
${prevCtx.raceMemory ? `- Athlete's Race Reflection: "${prevCtx.raceMemory}"` : ''}
Use this proven fitness and these specific race takeaways to shape the Stages below (for example: address pacing discipline, hill durability, or aerobic fade if noted above).
` : '';

    const prompt = `You are an elite training coach AI.
The user provides their details:
- Age: ${profile?.age || 'Unknown'}, Weight: ${profile?.weight || 'Unknown'} lbs, Sex: ${profile?.sex || 'Unknown'}
- Fitness Level: ${profile?.fitnessLevel || 'Unknown'}
- Primary Goal: ${profile?.primaryGoal || 'Unknown'}
- Days Available to Train: ${profile?.daysAvailable || 4} days/week (${profile?.desiredWorkoutLength || 45} mins/day)
- Goal Title: ${profile?.journeyTitle || 'Personal Fitness Goal'}${profile?.journeyDescription ? `\n- Goal Description: ${profile.journeyDescription}` : ''}
- Personal Constraints/Notes: ${profile?.userBaselineNotes || 'None'}
- Deep Motivation (Athlete Why): ${profile?.whyMotivation || profile?.why || 'None'}
${(profile?.secondaryGoal && profile.secondaryGoal.enabled && profile.secondaryGoal.label) ? `- Ongoing Secondary Focus: ${profile.secondaryGoal.label}${profile.secondaryGoal.notes ? ` (${profile.secondaryGoal.notes})` : ''}\n` : ''}${profile?.targetWeight ? `- Target Weight Goal: ${profile.targetWeight} lbs (Current: ${profile?.weight || 'Unknown'} lbs)\n` : ''}${profile?.primaryGoal === 'race' ? `- Target Distance: ${profile?.dynamicGoalData?.targetDistance || 'N/A'}\n- Target Race Date: ${resolvedMacroTargetDate || 'N/A'}` : (resolvedMacroTargetDate ? `- Target Milestone Date: ${resolvedMacroTargetDate}` : '')}
${profile?.primaryGoal === 'recovery' ? `- Nature of Break: ${profile?.dynamicGoalData?.natureOfBreak || 'N/A'}\n- Current Phase: ${profile?.dynamicGoalData?.currentPhase || 'N/A'}` : ''}
${formatCoachMemoryPromptBlock(profile)}${prevGoalSection}

Based on their goal, fitness level, and ${timelineInstruction}, design a high-level Macrocycle training plan.
CRITICAL MULTI-PHASE REQUIREMENT: You MUST divide the athlete's ${timelineInstruction} into 3 to 4 logical, sequential training phases (e.g. Phase 1: Base Building, Phase 2: Speed Endurance & Threshold, Phase 3: Peak Capacity, Phase 4: Race Taper). DO NOT return only 1 single phase for a multi-week/month goal. The sum of 'expectedDurationWeeks' across all generated phases MUST equal the total timeline weeks.

Additionally, generate two arrays for the user to guide their mindset and behavior:
1. "processGoals": Array of 2-3 behavioral, process-oriented daily/weekly targets tailored to their weight, available days, and equipment. For beginners getting healthy, this is their north star. (e.g. "Complete 3 intentional movement sessions every week", "Hit 7000 steps on off days", "Keep calories under 2400 to support safe weight loss").
2. "letsBeReal": Array of up to 5 blunt, no-nonsense rules for success. CRITICAL INSTRUCTION: You MUST align these with the flexible Flow mentality (no calendar guilt—complete activities one by one at your own pace, never call it "JIT") and the core philosophy: "You can suck, but you can't skip." Meaning, encourage them to modify or shorten an activity if they are busy/tired, but doing zero is unacceptable. The language should be encouraging but firm and real.

Return ONLY a valid JSON object exactly matching this structure without any markdown wrappers or text:
{
  "overarchingTheme": "String (e.g. 'From Couch to 5K - A Journey of Consistency')",
  "macrocyclePlan": [
    {
      "phase": 1,
      "theme": "String (e.g. 'Base & Aerobic Foundation')",
      "simpleDescription": "String (1-2 sentences max about that stage, just the basics, in laymens terms)",
      "detailedDescription": "String (Full details, can be about a paragraph in length, detailing the physiological intent of the phase)",
      "expectedDurationWeeks": 4
    },
    {
      "phase": 2,
      "theme": "String (e.g. 'Speed Endurance & Threshold')",
      "simpleDescription": "String",
      "detailedDescription": "String",
      "expectedDurationWeeks": 4
    },
    {
      "phase": 3,
      "theme": "String (e.g. 'Peak Capacity & Race Taper')",
      "simpleDescription": "String",
      "detailedDescription": "String",
      "expectedDurationWeeks": 4
    }
  ],
  "processGoals": ["String"],
  "letsBeReal": ["String"]
}`;

    try {
        return await generateJsonContent(geminiApiKey.value(), {
            contents: prompt,
            model: MODEL_PLANNER,
            thinkingLevel: "LOW"
        });
    } catch (error) {
        console.error("Error calling Gemini API:", error);
        throw new HttpsError("internal", "Failed to generate macrocycle plan.", error.message);
    }
});

exports.generateStrengthGuidesOnly = onCall({
    secrets: [geminiApiKey],
    cors: true,
}, async (request) => {
    const { phaseIndex, profile, simpleMode } = request.data;
    
    const equipmentString = simpleMode ? "None / Bodyweight (User requested Simple Mode)" : (profile?.equipmentList && profile.equipmentList.length > 0 ? profile.equipmentList.join(', ') : 'None / Bodyweight');
    const secGoalStr = (profile?.secondaryGoal && profile.secondaryGoal.enabled && profile.secondaryGoal.label) ? profile.secondaryGoal.label : 'None';

    const prompt = `You are a professional elite running coach AI.
User Profile:
- Age: ${profile?.age || 'Unknown'}, Weight: ${profile?.weight || 'Unknown'} lbs, Sex: ${profile?.sex || 'Unknown'}
- Fitness Level: ${profile?.fitnessLevel || 'Unknown'}
- Primary Goal: ${profile?.primaryGoal || 'Unknown'} | Ongoing Secondary Goal: ${secGoalStr}
- Minutes Available per Workout: ${resolveTargetWorkoutMinutes(profile)} mins
- Strength Style Preference: ${formatStrengthTypePreference(profile)}
- Available Equipment: ${equipmentString}
- Chronic Limitations: ${profile?.chronicLimitations || 'None'} | Acute Injuries: ${profile?.acuteInjuries || 'None'}
- Deep Motivation (Why?): ${profile?.why || 'N/A'}
${formatCoachMemoryPromptBlock(profile)}
The user is in Macrocycle Phase ${phaseIndex || 1}.

${buildWorkoutVolumeRubric(profile, { mode: "strength_guides_only" })}

Generate 1 to 3 specific Strength Guides for the week (assigned unique sequential IDs "A", "B", "C") that strictly utilize ONLY the available equipment listed above.

Return ONLY a valid JSON object exactly in this format without any markdown wrappers or additional text:
{
  "strengthGuides": [
    {
      "id": "String ('A', 'B', or 'C')",
      "title": "String (e.g. Hip Stability & Single-Leg)",
      "isCircuit": Boolean,
      "circuitRounds": "Number (e.g. 3 or 4 if circuit, 0 if linear)",
      "exercises": [
        {
          "name": "String (e.g. DB Reverse Lunges)",
          "exerciseKey": "String (lowercase_snake_case e.g. reverse_lunge)",
          "targetType": "String ('reps', 'seconds', 'failure')",
          "targetValue": Number,
          "minimumViableTarget": Number,
          "isPerSide": Boolean,
          "sets": Number,
          "restSeconds": Number,
          "circuitRestSeconds": Number,
          "equipmentRequired": "String (e.g. Dumbbells)",
          "coachingCue": "String (1 short actionable form tip)",
          "description": "String",
          "setsReps": "String (Clean summary e.g. '10 reps')"
        }
      ]
    }
  ]
}`;

    try {
        const parsedData = await generateJsonContent(geminiApiKey.value(), {
            contents: prompt,
            model: MODEL_FAST,
            thinkingLevel: "LOW"
        });
        
        const cleanGuides = sanitizeStrengthGuides(parsedData.strengthGuides || [], profile);
        return { strengthGuides: cleanGuides };
    } catch (error) {
        console.error("Error calling Gemini API:", error);
        throw new HttpsError("internal", "Failed to generate strength guides.", error.message);
    }
});

exports.upgradeMacrocycleDescriptions = onCall({
    secrets: [geminiApiKey],
    cors: true,
}, async (request) => {
    const { macrocyclePlan } = request.data;
    
    if (!macrocyclePlan || !Array.isArray(macrocyclePlan)) {
        throw new HttpsError("invalid-argument", "Invalid macrocyclePlan provided.");
    }

    const prompt = `You are an elite running coach AI.
The user has an existing Macrocycle Plan where each phase only has a single 'description'.
We need to upgrade this plan by splitting that description into two distinct fields for the UI:
1. 'simpleDescription': 1-2 sentences max about that stage, just the basics, in laymens terms.
2. 'detailedDescription': Full details, can be about a paragraph in length, detailing the physiological intent of the phase (you can expand on the original description).

Existing Plan:
${JSON.stringify(macrocyclePlan, null, 2)}

Return ONLY a valid JSON object matching exactly this structure without any markdown wrappers or text:
{
  "macrocyclePlan": [
    {
      "phase": 1,
      "theme": "String (Keep original theme verbatim)",
      "simpleDescription": "String",
      "detailedDescription": "String",
      "expectedDurationWeeks": 4 // Keep original duration verbatim
    }
  ]
}`;

    try {
        return await generateJsonContent(geminiApiKey.value(), {
            contents: prompt,
            model: MODEL_FAST,
            thinkingLevel: "MINIMAL"
        });
    } catch (error) {
        console.error("Error calling Gemini API for upgrade:", error);
        throw new HttpsError("internal", "Failed to upgrade macrocycle descriptions.", error.message);
    }
});

exports.generateSecondaryWorkout = onCall({
    secrets: [geminiApiKey],
    cors: true,
    timeoutSeconds: 60
}, async (request) => {
    const { targetType, sequenceOrder, currentPhaseIndex, profileContext, fullProfile, recentHistory, userRequestNotes } = request.data;
    const p = fullProfile || {};
    const equipStr = Array.isArray(p.equipmentList) && p.equipmentList.length > 0 ? p.equipmentList.join(', ') : 'Bodyweight / Standard';
    const secGoalStr = (p.secondaryGoal && p.secondaryGoal.enabled && p.secondaryGoal.label) ? p.secondaryGoal.label : 'None';

    const prompt = `You are a professional elite running coach AI and health nutritionist.
The user wants to add a secondary workout to Day ${sequenceOrder || 1} of their active Flow. The requested activity type is: "${targetType}".
Athlete Full Context:
- Primary Goal: ${p.primaryGoal || profileContext?.goal || "general fitness"}
- Fitness Level: ${p.fitnessLevel || 'intermediate'} | Est. Pace: ${p.currentEstimated5k || p.baseline5k || 'N/A'}/mi
- Time Budget: ${resolveTargetWorkoutMinutes(p)} mins/day
- Strength Style Preference: ${formatStrengthTypePreference(p)}
- Available Equipment: ${equipStr}
- Chronic Limitations: ${p.chronicLimitations || 'None'} | Acute Injuries: ${p.acuteInjuries || 'None'}
- Ongoing Secondary Goal: ${secGoalStr}
${formatCoachMemoryPromptBlock(p)}- User Notes / Request: ${userRequestNotes || 'None'}
- Active Flow Surrounding Sessions:
${profileContext?.currentBlock ? JSON.stringify(profileContext.currentBlock) : "N/A"}
${Array.isArray(recentHistory) && recentHistory.length > 0 ? `- Recent Completed History (last ${Math.min(5, recentHistory.length)}): ${recentHistory.slice(-5).map(h => `${h.workoutTitle} (${h.type}, RPE ${h.rpeScore || h.effortZone || '?'})`).join('; ')}` : ''}

${buildWorkoutVolumeRubric(p, { mode: "secondary", sequenceOrder, userNotes: userRequestNotes })}

Please generate a safe, complete session tailored to this athlete's equipment, injuries, time budget, and surrounding Flow load.
- For strength workouts, set 'workoutTitle' to the anatomical/functional focus (e.g., "Full Body Power", "Posterior Chain & Glutes", "Core & Hip Stability").
- CRITICAL TARGET PACE DIRECTIVE: If specifying a target pace, output a SINGLE discrete target pace in MM:SS format (e.g. '7:08'). NEVER return a range like '7:00-7:15'. Return the exact midpoint.
- CRITICAL TIMING DIRECTIVE: If specifying interval durations or timed holds, use integer seconds (e.g. 315, 45) or integer minutes (e.g. 5), and format 'repsDistanceTime' with clean MM:SS strings (e.g. '5:15 @ 7:08'). NEVER output decimal strings like '5.25 mins' or '5.25 reps'.

Return ONLY a valid JSON object exactly in this format without any markdown wrappers or additional text:
{
  "workout": {
    "workoutTitle": "String (e.g. Posterior Chain & Core, Mobility Flow, Easy Base Run)",
    "type": "${targetType}",
    "workoutCategory": "String (MUST be exactly one of: 'continuous_run', 'intervals', 'strength', 'rest', 'cross_training'. NOTE: If a run is mostly a continuous distance run but ends with short strides, categorize it as 'continuous_run')",
    "targetRPE": "Number (Integer 1 to 5)",
    "isCircuit": "Boolean (true if circuit, false if linear sets or cardio/rest)",
    "circuitRounds": "Number (e.g. 3 or 4 if circuit, 0 if linear/cardio)",
    "isSpeedWorkout": false,
    "isBenchmark": false,
    "intervalRepCount": "Number or null (e.g. 3, 5, 8 if interval session, else null)",
    "intervalType": "String or null ('time' or 'distance' if interval session, else null)",
    "intervalWorkValue": "Number or null (e.g. 5, 400, 1000, else null)",
    "intervalWorkUnit": "String or null ('mins', 'seconds', 'm', 'km', 'mi', else null)",
    "intervalRestSeconds": "Number or null (e.g. 120, 90, 60, else null)",
    "intervalTargetPace": "String or null (Single target pace in MM:SS format, e.g. '7:08', else null)",
    "distanceDuration": "String (e.g., 40 mins, or 3.5 mi in 32 mins)",
    "targetDistance": "Number or null",
    "targetDuration": "Number (Target duration in minutes)",
    "targetInstructions": "String (Keep under 100 characters)",
    "targetPaceZone": "String or null (For running: single MM:SS pace like '7:08', or easy, goal, tempo, long, or null)",
    "jitPreparationTip": "String (Actionable prep/fueling tip for THIS workout)",
    "strengthGuideReference": null,
    "activities": [
      {
        "name": "String (e.g., Dynamic Warmup, Goblet Squat, DB RDL, Cooldown Stretch)",
        "exerciseKey": "String (lowercase_snake_case e.g. goblet_squat)",
        "type": "String ('prep', 'work', 'cool')",
        "sets": "Number (1 per exercise if circuit; 3-4 if linear)",
        "targetType": "String ('time', 'distance', 'reps', 'seconds')",
        "targetValue": Number,
        "targetUnit": "String ('mins', 'm', 'km', 'mi', 'seconds', 'reps')",
        "minimumViableTarget": Number,
        "isPerSide": Boolean,
        "restSeconds": Number,
        "circuitRestSeconds": Number,
        "equipmentRequired": "String (from Available Equipment or Bodyweight)",
        "coachingCue": "String (1 short actionable form cue)",
        "targetPace": "String (Single MM:SS e.g. '7:08' or null)",
        "repsDistanceTime": "String (e.g., 12 reps, 45s, 5 mins @ 7:08)"
      }
    ]
  }
}
CRITICAL: Do not include any text outside of the JSON object. Do not wrap in markdown code blocks.`;

    try {
        const parsed = await generateJsonContent(geminiApiKey.value(), {
            contents: prompt,
            model: MODEL_FAST,
            thinkingLevel: "LOW"
        });
        const cleanWorkout = sanitizeInlineWorkout(parsed.workout || parsed, p, { type: targetType });
        return { workout: cleanWorkout };
    } catch (error) {
        console.error("Error generating secondary workout:", error);
        throw new HttpsError("internal", "Failed to generate secondary workout.", error.message);
    }
});

exports.refreshNutritionOnly = onCall({
    secrets: [geminiApiKey],
    cors: true,
    timeoutSeconds: 60
}, async (request) => {
    const { profile } = request.data;

    const prescriptiveMealsEnabled = Boolean(profile?.prescriptiveMeals);
    const dietaryNotes = profile?.dietaryPreferences || "None specified";

    const nutInstruction = prescriptiveMealsEnabled
        ? `Because the user enabled Prescriptive Meals (Allergies/Preferences: "${dietaryNotes}"), for each activity tier ('restDay', 'lightActivity', 'hardActivity'), return a structured object with 'calorieTarget' (e.g. "1,800 kcal"), concise 'description', and 'meals' object with 'breakfast', 'lunch', 'dinner', 'snack' recommendations strictly respecting their dietary preferences.`
        : `Return basic meal recommendations for 'restDay', 'lightActivity', and 'hardActivity' as plain descriptive strings (basic recommendations).`;

    const nutSchema = prescriptiveMealsEnabled
        ? `"nutritionHeuristics": {
      "restDay": { "calorieTarget": "String", "description": "String", "meals": { "breakfast": "String", "lunch": "String", "dinner": "String", "snack": "String" } },
      "lightActivity": { "calorieTarget": "String", "description": "String", "meals": { "breakfast": "String", "lunch": "String", "dinner": "String", "snack": "String" } },
      "hardActivity": { "calorieTarget": "String", "description": "String", "meals": { "breakfast": "String", "lunch": "String", "dinner": "String", "snack": "String" } }
    }`
        : `"nutritionHeuristics": {
      "restDay": "String",
      "lightActivity": "String",
      "hardActivity": "String"
    }`;

    const prompt = `You are an elite nutritionist.
User Profile:
- Age: ${profile?.age || 'Unknown'}, Weight: ${profile?.weight || 'Unknown'} lbs, Height: ${profile?.heightInches || 'Unknown'} inches, Sex: ${profile?.sex || 'Unknown'}
- Fitness Level: ${profile?.fitnessLevel || 'Unknown'}
- Primary Goal: ${profile?.primaryGoal || 'Unknown'}
${(profile?.secondaryGoal && profile.secondaryGoal.enabled && profile.secondaryGoal.label) ? `- Ongoing Secondary Goal: ${profile.secondaryGoal.label}\n` : ''}${profile?.targetWeight ? `- Target Weight: ${profile.targetWeight} lbs\n` : ''}- Prescriptive Meals Enabled: ${prescriptiveMealsEnabled ? 'Yes' : 'No'}
${prescriptiveMealsEnabled ? `- Dietary Preferences/Allergies: ${dietaryNotes}` : ''}

Generate updated nutrition heuristics for this user:
${nutInstruction}

Return ONLY a valid JSON object matching exactly this structure without any markdown wrappers or text:
{
  ${nutSchema}
}`;

    try {
        return await generateJsonContent(geminiApiKey.value(), {
            contents: prompt,
            model: MODEL_FAST,
            thinkingLevel: "MINIMAL"
        });
    } catch (error) {
        console.error("Error calling Gemini API for nutrition refresh:", error);
        throw new HttpsError("internal", "Failed to refresh nutrition recommendations.", error.message);
    }
});

exports.modifySingleWorkout = onCall({
    secrets: [geminiApiKey],
    cors: true,
    timeoutSeconds: 60
}, async (request) => {
    const { profile, currentWorkout, userNotes, surroundingWorkouts, recentHistory } = request.data;
    if (!currentWorkout || !userNotes) {
        throw new HttpsError("invalid-argument", "Missing currentWorkout or userNotes.");
    }

    const equipStr = Array.isArray(profile?.equipmentList) && profile.equipmentList.length > 0 ? profile.equipmentList.join(', ') : 'None / Bodyweight';
    const secGoalStr = (profile?.secondaryGoal && profile.secondaryGoal.enabled && profile.secondaryGoal.label) ? profile.secondaryGoal.label : 'None';
    const blockContextStr = Array.isArray(surroundingWorkouts) && surroundingWorkouts.length > 0
        ? surroundingWorkouts.map(w => `Day ${w.sequenceOrder}: ${w.workoutTitle} (${w.type}, Z-${w.targetRPE || 2}, ${w.completed ? 'Done' : 'Upcoming'})`).join('\n')
        : 'N/A';

    const prompt = `You are an elite endurance training coach AI.
The user wants to replace/modify a single workout in their current training Flow due to schedule changes, fatigue, or preferences.

User Profile:
- Goal: ${profile?.primaryGoal || 'general fitness'} | Est. Pace: ${profile?.currentEstimated5k || profile?.baseline5k || 'N/A'}/mi
- Fitness Level: ${profile?.fitnessLevel || 'intermediate'}
- Minutes Available per Day: ${resolveTargetWorkoutMinutes(profile)} mins
- Strength Style Preference: ${formatStrengthTypePreference(profile)}
- Available Equipment: ${equipStr}
- Chronic Limitations: ${profile?.chronicLimitations || 'None'} | Acute Injuries: ${profile?.acuteInjuries || 'None'}
- Ongoing Secondary Goal: ${secGoalStr}
- Personal Notes: ${profile?.userBaselineNotes || 'None'}
${formatCoachMemoryPromptBlock(profile)}- Surrounding Flow Schedule:
${blockContextStr}
${Array.isArray(recentHistory) && recentHistory.length > 0 ? `- Recent History: ${recentHistory.slice(-5).map(h => `${h.workoutTitle} (${h.type}, RPE ${h.rpeScore || h.effortZone || '?'})`).join('; ')}` : ''}

Current Workout Being Replaced:
- Title: ${currentWorkout.workoutTitle}
- Type: ${currentWorkout.type}
- Target Duration: ${currentWorkout.targetDuration || resolveTargetWorkoutMinutes(profile)} mins
- Target Instructions: ${currentWorkout.targetInstructions || 'N/A'}
- Sequence Order: ${currentWorkout.sequenceOrder}

Athlete's Adjustment Request / Context:
"${userNotes}"

${buildWorkoutVolumeRubric(profile, { mode: "modify" })}

Generate a single complete replacement workout object that directly fulfills their request (e.g., if they asked for non-impact cardio, a full strength session, shorter duration, specific leg soreness adaptation, or a structured interval/tempo session). Keep targetInstructions under 100 characters.
CRITICAL TARGET PACE DIRECTIVE: If specifying a target pace (in 'targetPaceZone' or 'intervalTargetPace'), you MUST output a SINGLE discrete target pace in MM:SS format (e.g. '7:08'). NEVER return a range like '7:00-7:15'. Return the exact midpoint.
CRITICAL STRUCTURED INTERVAL DIRECTIVE: If generating an interval or tempo workout (workoutCategory: 'intervals'):
- Set 'intervalRepCount' to the integer rep count (e.g. 3, 5, 8).
- Set 'intervalType' to 'time' or 'distance'.
- Set 'intervalWorkValue' (e.g. 5 for 5 mins, 400 for 400m). If specifying minutes and seconds (e.g. 5 min 15 sec), use integer seconds (315) or integer minutes (5). NEVER output decimal minutes like 5.25.
- Set 'intervalWorkUnit' ('mins', 'seconds', 'm', 'km', 'mi').
- Set 'intervalRestSeconds' as an integer number of seconds (e.g. 120, 90, 60).
- Set 'intervalTargetPace' (single MM:SS e.g. '7:08').
- In 'repsDistanceTime' on the work activity, format cleanly as MM:SS (e.g. '5 mins @ 7:08 (2 min rest)' or '5:15 @ 7:08 (2 min rest)'). NEVER output decimal strings like '5.25 mins' or '5.25 reps'.

Return ONLY a valid JSON object matching exactly this structure without any markdown wrappers or text:
{
  "suggestedIssueTrack": { "area": "String (e.g. Left Hamstring)", "recoveryRating": 3, "notes": "Short <=120 char note" } | null (ONLY populate if the athlete explicitly mentions physical pain, tightness, or injury in their request; otherwise MUST be null. Scale: 1=Sharp/can't train, 2=Painful/limited, 3=Nagging, 4=Mild),
  "workout": {
    "id": "${currentWorkout.id}",
    "phaseNumber": ${currentWorkout.phaseNumber || 1},
    "sequenceOrder": ${currentWorkout.sequenceOrder || 1},
    "workoutTitle": "String (For strength: anatomical focus only like 'Full Body' or 'Posterior Chain & Core')",
    "type": "String (MUST be exactly one of: run, walk, bike, swim, easy, fast, long, tempo, interval, recovery, base, aerobic, strength, yoga, stretching, rest)",
    "workoutCategory": "String (MUST be exactly one of: continuous_run, intervals, strength, rest, cross_training)",
    "targetRPE": "Number (Integer 1 to 5)",
    "isCircuit": "Boolean (true if circuit, false if linear sets or cardio/rest)",
    "circuitRounds": "Number (e.g. 3 or 4 if circuit, 0 if linear/cardio)",
    "isSpeedWorkout": Boolean,
    "isBenchmark": Boolean,
    "intervalRepCount": "Number or null (e.g. 3, 5, 8 if intervals, else null)",
    "intervalType": "String or null ('time' or 'distance' if intervals, else null)",
    "intervalWorkValue": "Number or null (e.g. 5, 400, 1000, else null)",
    "intervalWorkUnit": "String or null ('mins', 'seconds', 'm', 'km', 'mi', else null)",
    "intervalRestSeconds": "Number or null (e.g. 120, 90, 60, else null)",
    "intervalTargetPace": "String or null (Single target pace in MM:SS format, e.g. '7:08', else null)",
    "targetDistance": "Number or null",
    "targetDuration": "Number (Target duration in minutes)",
    "distanceDuration": "String (e.g. '45 mins' or '4.0 mi in 35 mins')",
    "targetInstructions": "String (under 100 chars)",
    "targetPaceZone": "String or null (Single MM:SS e.g. '7:08', or easy, goal, tempo, long, or null)",
    "jitPreparationTip": "String",
    "strengthGuideReference": null,
    "activities": [
      {
        "name": "String (e.g., Dynamic Warmup, Goblet Squat, Tempo Intervals, Cooldown)",
        "exerciseKey": "String (lowercase_snake_case e.g. goblet_squat)",
        "type": "String ('prep', 'work', 'cool')",
        "sets": "Number (1 per exercise if circuit; 3-4 if linear)",
        "targetType": "String ('time', 'distance', 'reps', 'seconds')",
        "targetValue": Number,
        "targetUnit": "String ('mins', 'm', 'km', 'mi', 'seconds', 'reps')",
        "minimumViableTarget": Number,
        "isPerSide": Boolean,
        "restSeconds": Number,
        "circuitRestSeconds": Number,
        "equipmentRequired": "String (from Available Equipment or Bodyweight)",
        "coachingCue": "String (1 short actionable form cue)",
        "targetPace": "String (Single MM:SS e.g. '7:08' or null)",
        "repsDistanceTime": "String (e.g., 12 reps, 45s, 5 mins @ 7:08 (2 min rest))"
      }
    ]
  }
}`;

    try {
        const parsedData = await generateJsonContent(geminiApiKey.value(), {
            contents: prompt,
            model: MODEL_FAST,
            thinkingLevel: "LOW"
        });

        const rawReplacement = parsedData.workout || parsedData;
        const cleanReplacement = sanitizeInlineWorkout(rawReplacement, profile, {
            type: currentWorkout.type,
            workoutTitle: currentWorkout.workoutTitle
        });
        return {
            suggestedIssueTrack: parsedData.suggestedIssueTrack && parsedData.suggestedIssueTrack.area ? parsedData.suggestedIssueTrack : null,
            workout: {
                ...cleanReplacement,
                id: currentWorkout.id,
                phaseNumber: currentWorkout.phaseNumber || 1,
                sequenceOrder: currentWorkout.sequenceOrder || 1,
                completed: false,
                dateExecuted: null,
                actualLoggedPace: null,
                rpeScore: null
            }
        };
    } catch (error) {
        console.error("Error modifying single workout:", error);
        throw new HttpsError("internal", "Failed to generate replacement workout.", error.message);
    }
});

exports.evaluateExternalActivityImpact = onCall({
    secrets: [geminiApiKey],
    cors: true,
    timeoutSeconds: 60
}, async (request) => {
    const { profile, externalActivity, todayWorkouts, remainingBlockWorkouts, history } = request.data || {};
    if (!externalActivity) {
        throw new HttpsError("invalid-argument", "Missing externalActivity details.");
    }

    const equipStr = Array.isArray(profile?.equipmentList) && profile.equipmentList.length > 0 ? profile.equipmentList.join(', ') : 'Bodyweight';
    const secGoalStr = (profile?.secondaryGoal && profile.secondaryGoal.enabled && profile.secondaryGoal.label) ? profile.secondaryGoal.label : 'None';
    const todayStr = Array.isArray(todayWorkouts) && todayWorkouts.length > 0
        ? todayWorkouts.map(w => `ID=${w.id} | Day ${w.sequenceOrder}: "${w.workoutTitle}" (type=${w.type}, dist=${w.targetDistance || 'N/A'} mi, dur=${w.targetDuration || 'N/A'} mins, Z-${w.targetRPE || 2}, completed=${!!w.completed})`).join('\n')
        : 'None scheduled today';
    const laterStr = Array.isArray(remainingBlockWorkouts) && remainingBlockWorkouts.length > 0
        ? remainingBlockWorkouts.map(w => `ID=${w.id} | Day ${w.sequenceOrder}: "${w.workoutTitle}" (type=${w.type}, dist=${w.targetDistance || 'N/A'} mi, dur=${w.targetDuration || 'N/A'} mins, Z-${w.targetRPE || 2})`).join('\n')
        : 'None remaining in this Flow';

    const prompt = `You are an elite endurance and hybrid training coach AI.
An athlete just completed an external/unplanned activity today and wants to know how to adjust today's planned session (and optionally later uncompleted days in their active Flow) so they stay fresh, injury-free, and guilt-free.

Athlete Profile:
- Goal: ${profile?.primaryGoal || 'general fitness'} | Fitness Level: ${profile?.fitnessLevel || 'intermediate'}
- Current Est. Pace: ${profile?.currentEstimated5k || profile?.baseline5k || 'N/A'}/mi
- Equipment: ${equipStr}
- Chronic Limitations: ${profile?.chronicLimitations || 'None'} | Acute Injuries: ${profile?.acuteInjuries || 'None'}
- Ongoing Secondary Goal: ${secGoalStr}
${formatCoachMemoryPromptBlock(profile)}
External Activity Completed Today:
- Title: "${externalActivity.title || externalActivity.type}"
- Type: ${externalActivity.type || 'sport'}
- Duration: ${externalActivity.duration || 'N/A'} mins${externalActivity.distance ? ` | Distance: ${externalActivity.distance} mi` : ''}
- Effort Zone: Zone ${externalActivity.effortZone || 3}/5${externalActivity.avgHeartRate ? ` | Avg HR: ${externalActivity.avgHeartRate} BPM` : ''}
- Notes: "${externalActivity.notes || 'None'}"

Today's Planned Activity (Not Yet Completed):
${todayStr}

Later Uncompleted Activities in This Flow:
${laterStr}

DECISION FRAMEWORK (choose EXACTLY ONE verdict):
1. "keep_as_is": The external activity worked a clearly different muscle group or was very light (e.g., upper-body lift or casual walk before an easy run). Athlete can safely do today's planned activity as written.
2. "reduce_today": Meaningful overlap or moderate fatigue. Dial back today's planned activity (e.g., shorten a 4 mi Tempo into a 15-20 min Z-2 flush or 15-20 min mobility/stretching flow with 4-5 concrete exercises in "activities"). Populate "todayReplacement" with the lighter workout object keeping the exact id and sequenceOrder of today's primary uncompleted workout.
3. "satisfy_today": The external activity fully met or exceeded today's training stimulus (e.g., 90 min Z-4 volleyball or long hike on an easy run / strength day). Recommend marking today's planned workout satisfied with zero guilt!
4. "rebalance_later_jit": In addition to reducing or satisfying today's workout, recommend adjusting ONE later uncompleted workout in the active Flow (e.g., moving tomorrow's Z-4 intervals back by 1 day or softening it so legs/calves recover). Populate "todayAction" ("keep" | "reduce" | "satisfy"), optional "todayReplacement", AND "laterDayAdjustment".

Return ONLY a valid JSON object matching this exact schema (no markdown wrappers):
{
  "verdict": "keep_as_is" | "reduce_today" | "satisfy_today" | "rebalance_later_jit",
  "todayAction": "keep" | "reduce" | "satisfy",
  "headline": "Short crisp headline (max 55 chars)",
  "explanation": "Clear 2-sentence sports-science explanation tailored to their muscles/fatigue.",
  "targetTodayWorkoutId": "Exact ID of today's uncompleted workout or null",
  "todayReplacement": {
    "id": "same id",
    "sequenceOrder": 1,
    "workoutTitle": "Lighter Replacement Title",
    "type": "easy | recovery | walk | rest | strength | yoga | stretching",
    "workoutCategory": "continuous_run | strength | rest | cross_training",
    "isCircuit": false,
    "circuitRounds": 0,
    "isSpeedWorkout": false,
    "isBenchmark": false,
    "targetDistance": null,
    "targetDuration": 20,
    "targetRPE": 2,
    "targetPaceZone": "easy",
    "targetInstructions": "Under 100 chars",
    "jitPreparationTip": "Short tip",
    "strengthGuideReference": null,
    "activities": [
      {
        "name": "String (If strength/yoga/stretching, include 4-5 concrete exercises!)",
        "type": "prep | work | cool",
        "sets": 1,
        "targetType": "reps | seconds | time",
        "targetValue": 30,
        "targetUnit": "seconds | reps | mins",
        "restSeconds": 15,
        "equipmentRequired": "Bodyweight",
        "coachingCue": "Short form cue",
        "repsDistanceTime": "30s"
      }
    ]
  } | null,
  "laterDayAdjustment": {
    "targetWorkoutId": "Exact ID from Later Uncompleted Activities",
    "action": "swap_with_next_easy_or_rest" | "soften",
    "summary": "1-sentence description of the later-day rebalance",
    "softenedWorkout": null
  } | null
}`;

    try {
        const parsed = await generateJsonContent(geminiApiKey.value(), {
            contents: prompt,
            model: MODEL_FAST,
            thinkingLevel: "LOW"
        });
        if (parsed && parsed.todayReplacement) {
            parsed.todayReplacement = sanitizeInlineWorkout(parsed.todayReplacement, profile, {
                targetDuration: 20
            });
        }
        return parsed;
    } catch (error) {
        console.error("Error evaluating external activity impact:", error);
        throw new HttpsError("internal", "Failed to evaluate external activity impact.", error.message);
    }
});

// -----------------------------------------------------------------------------
// RACE WEEK WEATHER FETCH (Zippopotam.us + Open-Meteo Hourly Forecast, No API Key)
// -----------------------------------------------------------------------------
function wmoCodeToCondition(code) {
    const c = Number(code);
    if (c === 0) return "Clear";
    if (c === 1) return "Mostly Clear";
    if (c === 2) return "Partly Cloudy";
    if (c === 3) return "Overcast";
    if (c === 45 || c === 48) return "Fog";
    if (c >= 51 && c <= 55) return "Drizzle";
    if (c === 56 || c === 57) return "Freezing Drizzle";
    if (c === 61) return "Light Rain";
    if (c === 63) return "Rain";
    if (c === 65) return "Heavy Rain";
    if (c === 66 || c === 67) return "Freezing Rain";
    if (c >= 71 && c <= 77) return "Snow";
    if (c === 80) return "Light Showers";
    if (c === 81) return "Rain Showers";
    if (c === 82) return "Heavy Showers";
    if (c >= 85 && c <= 86) return "Snow Showers";
    if (c >= 95) return "Thunderstorm";
    return "Mixed Conditions";
}

function windDegToCompass(deg) {
    if (typeof deg !== 'number' || isNaN(deg)) return "";
    const dirs = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
    return dirs[Math.round(((deg % 360) / 45)) % 8];
}

exports.fetchRaceWeather = onCall({
    cors: true,
    timeoutSeconds: 30
}, async (request) => {
    const { zipCode, raceDate, raceStartTime } = request.data || {};
    const rawLocation = String(zipCode || "").trim();
    if (!rawLocation) {
        throw new HttpsError("invalid-argument", "Please provide a zip code or city for race weather.");
    }
    if (!raceDate || !/^\d{4}-\d{2}-\d{2}$/.test(String(raceDate).trim())) {
        throw new HttpsError("invalid-argument", "Valid raceDate (YYYY-MM-DD) is required.");
    }

    let lat = null;
    let lon = null;
    let locationLabel = rawLocation;

    try {
        // 1. Resolve 5-digit US zip code via Zippopotam.us first
        if (/^\d{5}$/.test(rawLocation)) {
            const zipRes = await fetch(`https://api.zippopotam.us/us/${rawLocation}`);
            if (zipRes.ok) {
                const zipData = await zipRes.json();
                const place = zipData.places && zipData.places[0];
                if (place) {
                    lat = parseFloat(place.latitude);
                    lon = parseFloat(place.longitude);
                    locationLabel = `${place["place name"]}, ${place["state abbreviation"]}`;
                }
            }
        }

        // 2. Fallback to Open-Meteo Geocoding API (supports city names & international postal codes)
        if (lat === null || lon === null || isNaN(lat) || isNaN(lon)) {
            const geoRes = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(rawLocation)}&count=1&language=en&format=json`);
            if (geoRes.ok) {
                const geoData = await geoRes.json();
                const hit = geoData.results && geoData.results[0];
                if (hit) {
                    lat = hit.latitude;
                    lon = hit.longitude;
                    locationLabel = [hit.name, hit.admin1, hit.country_code].filter(Boolean).join(", ");
                }
            }
        }

        if (lat === null || lon === null || isNaN(lat) || isNaN(lon)) {
            throw new HttpsError("not-found", `Could not locate "${rawLocation}". Try a 5-digit US zip code or City, State.`);
        }

        // 3. Check 16-day forecast horizon
        const [ry, rm, rd] = String(raceDate).split('-').map(Number);
        const raceDayUtc = Date.UTC(ry, rm - 1, rd);
        const now = new Date();
        const todayUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
        const diffDays = Math.round((raceDayUtc - todayUtc) / (1000 * 60 * 60 * 24));

        if (diffDays > 15) {
            return {
                available: false,
                locationLabel,
                lat,
                lon,
                raceDate,
                raceStartTime: raceStartTime || "08:00",
                reason: `Live hourly forecast unlocks within 15 days of race day (${diffDays} days away).`
            };
        }
        if (diffDays < -1) {
            return {
                available: false,
                locationLabel,
                lat,
                lon,
                raceDate,
                raceStartTime: raceStartTime || "08:00",
                reason: "Race date is in the past."
            };
        }

        // 4. Query Open-Meteo Hourly Forecast
        const meteoUrl = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}` +
            `&hourly=temperature_2m,apparent_temperature,relative_humidity_2m,precipitation_probability,precipitation,weather_code,wind_speed_10m,wind_direction_10m` +
            `&temperature_unit=fahrenheit&wind_speed_unit=mph&precipitation_unit=inch&timezone=auto` +
            `&start_date=${raceDate}&end_date=${raceDate}`;

        const wxRes = await fetch(meteoUrl);
        if (!wxRes.ok) {
            throw new Error(`Open-Meteo HTTP ${wxRes.status}`);
        }
        const wxData = await wxRes.json();
        const h = wxData.hourly;
        if (!h || !Array.isArray(h.time) || h.time.length === 0) {
            throw new Error("Hourly weather data unavailable for this date.");
        }

        const { startHour, startMin } = (() => {
            const m = String(raceStartTime || "08:00").match(/^(\d{1,2}):(\d{2})/);
            if (!m) return { startHour: 8, startMin: 0 };
            return {
                startHour: Math.max(0, Math.min(23, parseInt(m[1], 10))),
                startMin: Math.max(0, Math.min(59, parseInt(m[2], 10)))
            };
        })();
        const startTotalMins = startHour * 60 + startMin;

        const extractAtOffset = (offsetMins) => {
            const totalMins = startTotalMins + offsetMins;
            const h0 = Math.max(0, Math.min(h.time.length - 1, Math.floor(totalMins / 60)));
            const h1 = Math.max(0, Math.min(h.time.length - 1, h0 + 1));
            const frac = (totalMins % 60) / 60;
            const lerp = (arr) => {
                const v0 = Number(arr[h0] || 0);
                const v1 = Number(arr[h1] || 0);
                return v0 + (v1 - v0) * frac;
            };
            const nearIdx = frac < 0.5 ? h0 : h1;
            const dispH = Math.floor(totalMins / 60) % 24;
            const dispM = totalMins % 60;
            const timeLabel = `${String(dispH).padStart(2, '0')}:${String(dispM).padStart(2, '0')}`;
            return {
                timeLabel,
                tempF: Math.round(lerp(h.temperature_2m)),
                feelsLikeF: Math.round(lerp(h.apparent_temperature)),
                windMph: Math.round(lerp(h.wind_speed_10m)),
                windDir: windDegToCompass(h.wind_direction_10m[nearIdx]),
                precipProb: Math.round(lerp(h.precipitation_probability)),
                precipIn: parseFloat(lerp(h.precipitation).toFixed(2)),
                humidity: Math.round(lerp(h.relative_humidity_2m)),
                condition: wmoCodeToCondition(h.weather_code[nearIdx])
            };
        };

        const atStart = extractAtOffset(0);
        const plus30m = extractAtOffset(30);
        const plus1h = extractAtOffset(60);
        const plus2h = extractAtOffset(120);
        const plus3h = (startHour + 3 < h.time.length) ? extractAtOffset(180) : null;
        const plus4h = (startHour + 4 < h.time.length) ? extractAtOffset(240) : null;
        const plus5h = (startHour + 5 < h.time.length) ? extractAtOffset(300) : null;

        const lateNote = plus4h
            ? ` Late-race (+4h @ ${plus4h.timeLabel}): ${plus4h.condition}, ${plus4h.tempF}°F (feels like ${plus4h.feelsLikeF}°F), ${plus4h.precipProb}% precip.`
            : (plus3h ? ` Late-race (+3h @ ${plus3h.timeLabel}): ${plus3h.condition}, ${plus3h.tempF}°F.` : "");
        const summaryText = `${locationLabel} at ${atStart.timeLabel}: ${atStart.condition}, ${atStart.tempF}°F (feels like ${atStart.feelsLikeF}°F), wind ${atStart.windMph} mph ${atStart.windDir}, ${atStart.precipProb}% precip (${atStart.humidity}% humidity). +30m (${plus30m.timeLabel}): ${plus30m.tempF}°F, ${plus30m.precipProb}% precip. +1h (${plus1h.timeLabel}): ${plus1h.condition}, ${plus1h.tempF}°F, ${plus1h.precipProb}% precip.${lateNote}`;

        return {
            available: true,
            locationLabel,
            zipCode: rawLocation,
            lat,
            lon,
            raceDate,
            raceStartTime: raceStartTime || "08:00",
            fetchedAt: new Date().toISOString(),
            atStart,
            plus30m,
            plus1h,
            plus2h,
            ...(plus3h ? { plus3h } : {}),
            ...(plus4h ? { plus4h } : {}),
            ...(plus5h ? { plus5h } : {}),
            summaryText
        };
    } catch (error) {
        if (error instanceof HttpsError) throw error;
        console.error("fetchRaceWeather error:", error);
        throw new HttpsError("internal", "Failed to fetch race weather forecast.", error.message);
    }
});

// -----------------------------------------------------------------------------
// RACE WEEK PLAYBOOK GENERATOR (Hybrid: Gemini Helium for Course Maps, 3.5 Flash-Lite otherwise)
// -----------------------------------------------------------------------------
function parseTargetDistanceMiles(targetDistance, courseGpxMetrics) {
    if (courseGpxMetrics && Number(courseGpxMetrics.totalDistanceMiles) > 0) {
        return Number(courseGpxMetrics.totalDistanceMiles);
    }
    const raw = String(targetDistance || "5K").toLowerCase();
    if (raw.includes("half") || raw.includes("13.1")) return 13.11;
    if (raw.includes("marathon") || raw.includes("26.2")) return 26.22;
    if (raw.includes("50k")) return 31.07;
    if (raw.includes("10k")) return 6.21;
    if (raw.includes("5k")) return 3.11;
    const m = raw.match(/(\d+(?:\.\d+)?)\s*(mi|mile|miles|k|km)?/);
    if (m) {
        const val = parseFloat(m[1]);
        if (!isNaN(val) && val > 0) {
            return (m[2] === "k" || m[2] === "km") ? val * 0.621371 : val;
        }
    }
    return 3.11;
}

function estimateRaceDurationHours(distMiles, paceStr) {
    const m = String(paceStr || "").match(/(\d{1,2}):(\d{2})/);
    const paceMins = m ? (parseInt(m[1], 10) + parseInt(m[2], 10) / 60) : 9.5;
    return (distMiles * paceMins) / 60;
}

function formatRaceWeatherContext(weather, distMiles, estDurationHrs) {
    if (!weather || !weather.available) {
        return `Live forecast unavailable (${weather?.reason || "Not provided yet"}). Give smart seasonal & general race-day recommendations.`;
    }
    const lines = [
        `Live Forecast: ${weather.summaryText}`,
        `- At Start: ${JSON.stringify(weather.atStart)}`
    ];
    if (distMiles <= 8 && weather.plus30m) {
        lines.push(`- +30 Mins: ${JSON.stringify(weather.plus30m)}`);
    }
    lines.push(`- +1 Hour: ${JSON.stringify(weather.plus1h)}`);
    const isLongRace = distMiles > 8 || estDurationHrs > 1.5;
    if (isLongRace && weather.plus2h) lines.push(`- +2 Hours: ${JSON.stringify(weather.plus2h)}`);
    if ((distMiles > 10 || estDurationHrs > 2.0) && weather.plus3h) lines.push(`- +3 Hours: ${JSON.stringify(weather.plus3h)}`);
    if ((distMiles > 15 || estDurationHrs > 3.0) && weather.plus4h) lines.push(`- +4 Hours: ${JSON.stringify(weather.plus4h)}`);
    if ((distMiles > 22 || estDurationHrs > 4.0) && weather.plus5h) lines.push(`- +5 Hours: ${JSON.stringify(weather.plus5h)}`);
    if (isLongRace && (weather.plus3h || weather.plus4h)) {
        lines.push(`NOTE FOR LONG RACE (~${estDurationHrs.toFixed(1)}h est. finish): Factor late-race temperature/sun warming and humidity into hydration, sodium/electrolyte intake, and late-race effort pacing!`);
    }
    return lines.join("\n");
}

/**
 * Formats measured GPX course telemetry for Gemini playbook generation/refinement.
 * Supports 3 modes:
 *  - terrain_segments (hilly / meaningful grade density)
 *  - execution_phases (flat long-distance > 8 mi grouped into 4-5 coach phases)
 *  - mile_splits (flat 5K - 10K integer mile splits)
 */
function formatGpxCourseTelemetryPrompt(courseGpxMetrics, goalPace, isRefine = false) {
    if (!courseGpxMetrics || !Array.isArray(courseGpxMetrics.mileBreakdowns) || !courseGpxMetrics.mileBreakdowns.length) {
        return "";
    }
    const useTerrain = courseGpxMetrics.pacingMode === "terrain_segments"
        && Array.isArray(courseGpxMetrics.terrainSegments)
        && courseGpxMetrics.terrainSegments.length >= 2;
    const useExecutionPhases = !useTerrain
        && courseGpxMetrics.pacingMode === "execution_phases"
        && Array.isArray(courseGpxMetrics.executionPhases)
        && courseGpxMetrics.executionPhases.length >= 2;

    const modeDesc = useTerrain
        ? "SIGNIFICANT (Use Terrain-Based Segments)"
        : (useExecutionPhases ? "FLAT LONG COURSE (>8 mi — Use 4-5 Execution & Fueling Phases)" : "FLAT / MINOR (Keep Integer Mile Splits)");

    const header = `${isRefine ? "ATTACHED COURSE GPX TELEMETRY" : "EXACT COURSE GPX TELEMETRY PROVIDED (Use these EXACT measured numbers—do not invent elevations!)"}:
- Total Distance: ${courseGpxMetrics.totalDistanceMiles} mi | Total Sharp Turns (>=65°): ${courseGpxMetrics.totalSharpTurns} | Terrain Mode: ${modeDesc}
- Elevation: Start ${courseGpxMetrics.startEleFt ?? "N/A"} ft -> Peak ${courseGpxMetrics.maxEleFt ?? "N/A"} ft (at Mile ${courseGpxMetrics.peakAtMile}) -> Finish ${courseGpxMetrics.finishEleFt ?? "N/A"} ft | Total Gain: +${courseGpxMetrics.totalGainFt} ft | Total Loss: -${courseGpxMetrics.totalLossFt} ft${courseGpxMetrics.verticalPerMile != null ? ` (${courseGpxMetrics.verticalPerMile} ft/mi)` : ""}`;

    if (useTerrain) {
        const segLines = courseGpxMetrics.terrainSegments.map(s =>
            `  * ${s.segmentLabel} [${s.terrainTag}] (${s.distMiles} mi): Gain +${s.gainFt} ft / Loss -${s.lossFt} ft (Net ${s.netFt >= 0 ? "+" : ""}${s.netFt} ft, Avg Grade ${s.avgGradePct >= 0 ? "+" : ""}${s.avgGradePct}%), Sharp Turns: ${s.sharpTurns}, Dominant Direction: ${s.dominantHeading}`
        ).join("\n");
        return `${header}
- Terrain-Based Pacing Segments (DO NOT revert to arbitrary integer Mile 1/2/3 splits—output EXACTLY 1 item in coursePacingPlan.mileSplits per terrain segment below, keeping the exact mileLabel range e.g. "${courseGpxMetrics.terrainSegments[0].segmentLabel}" and matching terrainTag!):
${segLines}
Give a dedicated target pace (~${goalPace || "goal"}/mi effort-adjusted average across the whole race: ease back on climbs, hold steady on plateaus, and open stride on descents/finish), call out headwind/tailwind exposure vs forecast wind direction, and include one concise tip in courseTips reminding the runner not to panic if integer 1-mile GPS watch auto-laps read slower during climbs—pace by these terrain landmarks instead.`;
    }

    if (useExecutionPhases) {
        const phaseLines = courseGpxMetrics.executionPhases.map(p =>
            `  * ${p.segmentLabel} [${p.terrainTag}] (${p.distMiles} mi): Gain +${p.gainFt} ft / Loss -${p.lossFt} ft (Net ${p.netFt >= 0 ? "+" : ""}${p.netFt} ft), Sharp Turns: ${p.sharpTurns}, Dominant Direction: ${p.dominantHeading}`
        ).join("\n");
        return `${header}
- Flat Long-Course Execution Phases (DO NOT output 13-26 repetitive individual mile cards—output EXACTLY 1 item in coursePacingPlan.mileSplits per execution phase below, keeping the exact mileLabel e.g. "${courseGpxMetrics.executionPhases[0].segmentLabel}" and terrainTag!):
${phaseLines}
Anchor average race pace to ~${goalPace || "goal"}/mi (patient conservative opening block, even aerobic cruise in the middle, controlled negative split/kick at the end), weaving in specific fueling/gel/hydration timing and wind direction exposure across each phase.`;
    }

    const mileLines = courseGpxMetrics.mileBreakdowns.map(m =>
        `  * ${m.mileLabel} (${m.distMiles} mi): Gain +${m.gainFt} ft / Loss -${m.lossFt} ft (Net ${m.netFt >= 0 ? "+" : ""}${m.netFt} ft, Avg Grade ${m.avgGradePct >= 0 ? "+" : ""}${m.avgGradePct}%), Sharp Turns: ${m.sharpTurns}, Dominant Direction: ${m.dominantHeading}`
    ).join("\n");
    return `${header}
- Flat / Minor-Grade Course — Use Integer Mile-by-Mile Breakdown:
${mileLines}
Because elevation change is minimal, keep standard integer mile splits in coursePacingPlan.mileSplits (~${goalPace || "goal"}/mi overall average, calling out headwind/tailwind from each mile's Dominant Direction and sharp turns).`;
}

exports.generateRaceWeekPlaybook = onCall({
    secrets: [geminiApiKey],
    cors: true,
    timeoutSeconds: 120
}, async (request) => {
    const {
        profile,
        weather,
        raceStartTime,
        raceDate,
        raceNotes,
        courseGpxMetrics,
        courseImageBase64,
        courseImageMimeType,
        estRacePace,
        daysUntilRace
    } = request.data || {};

    const hasGpx = Boolean(courseGpxMetrics && Array.isArray(courseGpxMetrics.mileBreakdowns) && courseGpxMetrics.mileBreakdowns.length > 0);
    const hasImage = !hasGpx && Boolean(courseImageBase64 && String(courseImageBase64).length > 100);
    // GPX gives exact structured math -> runs fast & cheap on gemini-3.5-flash-lite; only raw image screenshots need Gemini Helium vision!
    const chosenModel = hasImage ? MODEL_COURSE_VISION : MODEL_FAST;
    const thinkingLevel = hasImage ? "MEDIUM" : "LOW";

    const targetDistance = profile?.targetDistance || profile?.dynamicGoalData?.targetDistance || "5K";
    // Anchor all pacing recommendations to current demonstrated ability (PACE EST.), NOT an unreached aspirational goal
    const abilityPace = estRacePace || profile?.currentEstimated5k || profile?.baseline5k || profile?.activeAdjustedGoal || "8:30";
    const aspirationalGoal = profile?.activeAdjustedGoal || null;
    const goalPace = abilityPace;
    const startTimeStr = raceStartTime || profile?.raceStartTime || "08:00";
    const dietaryNotes = profile?.dietaryPreferences || "None specified";

    const raceDistMiles = parseTargetDistanceMiles(targetDistance, courseGpxMetrics);
    const estDurationHrs = estimateRaceDurationHours(raceDistMiles, abilityPace);

    const weatherContext = formatRaceWeatherContext(weather, raceDistMiles, estDurationHrs);

    const gpxPacingMode = hasGpx
        ? ((courseGpxMetrics.pacingMode === "terrain_segments" && Array.isArray(courseGpxMetrics.terrainSegments) && courseGpxMetrics.terrainSegments.length >= 2)
            ? "terrain_segments"
            : ((courseGpxMetrics.pacingMode === "execution_phases" && Array.isArray(courseGpxMetrics.executionPhases) && courseGpxMetrics.executionPhases.length >= 2)
                ? "execution_phases"
                : "mile_splits"))
        : (raceDistMiles > 8 ? "execution_phases" : "mile_splits");

    const courseContextBlock = hasGpx
        ? formatGpxCourseTelemetryPrompt(courseGpxMetrics, goalPace, false)
        : (hasImage
            ? `COURSE MAP IMAGE ATTACHED: Carefully analyze the uploaded race course map and elevation profile! Identify starting/peak/finish elevation, net elevation gain/loss, steep climbs vs plateaus vs downhills, sharp 90-degree turns, and how the forecast weather interacts with footing/wind on this specific course. Build an adjusted pacing strategy (use terrain-phase splits if elevation is a clear factor, 4-5 execution phases for flat >8 mi races, or mile splits for flat 5K-10K) based on their ~${goalPace}/mi average goal.`
            : (raceDistMiles > 8
                ? `No course GPX or map uploaded yet. Because this is a longer race (${targetDistance}, ~${raceDistMiles.toFixed(1)} mi), DO NOT list 13-26 repetitive mile cards—provide 4-5 clear, coach-standard Execution & Fueling Phases (e.g. Settle & Patience -> Aerobic Cruise & Fuel -> Focus & Lock In -> Closing Kick) averaging ~${goalPace}/mi with in-race gel/hydration checkpoints.`
                : `No course GPX or map uploaded yet. Provide a smart, disciplined even-to-slight-negative-split mile-by-mile pacing strategy for a ${targetDistance} averaging ~${goalPace}/mi.`));

    const prompt = `You are an elite endurance running coach and sports nutritionist creating a concise, hyper-organized Race Week Playbook so the athlete NEVER has to scroll through messy chat threads or guess what to do.

Athlete Context:
- Race: ${profile?.journeyTitle || targetDistance} (${targetDistance}) on ${raceDate || profile?.targetDate || 'Upcoming Race Day'} at ${startTimeStr}
- Days Until Race: ${typeof daysUntilRace === 'number' ? daysUntilRace : 'Race Week'}
- Current Demonstrated Ability (PACE EST.): ~${abilityPace} /mi  <-- ANCHOR ALL RECOMMENDED PACES & MILE SPLITS TO THIS CURRENT ABILITY!
${aspirationalGoal && aspirationalGoal !== abilityPace ? `- Original Aspirational Target: ${aspirationalGoal} /mi (Do NOT force splits to this faster target if current ability is ~${abilityPace}/mi; pace safely off ~${abilityPace}/mi so the athlete doesn't blow up early!)` : ''}
- Weight: ${profile?.weight || 'Unknown'} lbs | Fitness: ${profile?.fitnessLevel || 'intermediate'}
- Dietary Preferences / Allergies: ${dietaryNotes}
- Other Race-Week Commitments / Notes (e.g., volleyball, travel, work): ${raceNotes || profile?.raceWeekNotes || 'None specified'}
- Acute Injuries / Limitations: ${profile?.acuteInjuries || 'None'} | ${profile?.chronicLimitations || 'None'}
${formatCoachMemoryPromptBlock(profile)}
Weather Context:
${weatherContext}

${courseContextBlock}

CRITICAL COACHING RULES (YourFlow Pillars — Action Over Overanalysis, ZERO Duplication across tabs):
1. "dayByDaySchedule": Cover the final ${Math.min(5, Math.max(2, (typeof daysUntilRace === 'number' && daysUntilRace > 0) ? daysUntilRace + 1 : 4))} days leading into and including Race Day (ordered from highest offsetDaysFromRace down to 0 for Race Day, e.g., 4, 3, 2, 1, 0). Factor in any athlete commitments (e.g. if they have late-night volleyball, schedule recovery/stretching the day after and post-game protein+carbs). Include shakeout + 3-4 x 15s strides 1 day before race.
   - CRITICAL TIMING STRUCTURE: For each day, populate "activityItems", "fuelItems", and "recoveryItems" as arrays of 1–3 concise bullets: { "timeTag": "6:00 PM" | "Morning" | "Afternoon" | "Post-Game" | null, "text": "Short scannable action" }. Put specific clock times or time windows in "timeTag" whenever timing matters (e.g. early race-eve dinner at 6:00 PM, afternoon electrolytes, 9:30 PM bedtime, 6:15 AM breakfast, 6:45 AM fluid cutoff, 7:25 AM warmup, 8:00 AM race). Do NOT write long prose paragraphs!
   - Shift to **low-fiber carbs** on offsetDaysFromRace === 1, and respect dietary preferences ("${dietaryNotes}").
2. "fuelingGuardrails": Return ONLY the non-dated high-level guardrails (do NOT repeat full day-by-day meals already in dayByDaySchedule): daily fluid target (tailored to cold vs warm weather), day-before foods to avoid, and approved fast-digesting race-morning carbs.
3. "gearRuleHeadline" & "gearChecklist": Give a punchy 1-line clothing rule (e.g. "Dress for 50°F, not 32°F") plus 7–10 specific, interactive checklist items tailored DIRECTLY to the weather forecast (non-cotton top, half-tights to prevent wet chafing, brim cap for rain, thin gloves, wet-traction trainers, Body Glide/Vaseline, disposable corral layer if cold/wet, plus bib/pins, charged watch, 2 alarms).
4. "raceMorningTimeline": Return 5–7 exact chronological steps anchored backward from ${startTimeStr} (e.g. Wake & Eat at T-2h, Fluid Cutoff at T-1h15m, Indoor/Tent Mobility at T-35m, Warmup Jog + Strides at T-20m, Toss Corral Layer at T-10m, Race Start at ${startTimeStr}). Every item MUST include a strict 24-hour "clockTime24" ("HH:MM") AND "clockTimeDisplay" ("6:00 AM").

Return ONLY a valid JSON object matching this exact schema:
{
  "summaryBanner": "String (1-2 punchy sentences summarizing weather + course/taper game plan)",
  "gearRuleHeadline": "String (e.g. 'Dress for 50°F, not 32°F — stay dry until 10 min before the gun')",
  "dayByDaySchedule": [
    {
      "offsetDaysFromRace": Number,
      "dayLabel": "String (e.g. 'Mon', 'Tue', 'Wed', 'Thu')",
      "activityItems": [
        { "timeTag": "String or null (e.g. 'Morning', '9:00 PM', '7:25 AM')", "text": "String (concise action)" }
      ],
      "fuelItems": [
        { "timeTag": "String or null (e.g. 'All Day', 'Afternoon', '6:00 PM', '6:15 AM')", "text": "String (concise meal/fluid cue)" }
      ],
      "recoveryItems": [
        { "timeTag": "String or null (e.g. 'Evening', '9:30 PM')", "text": "String (concise sleep/mobility/prep cue)" }
      ]
    }
  ],
  "fuelingGuardrails": {
    "dailyFluidTarget": "String (e.g. '65-80 oz/day — cold weather blunts thirst, sip steadily')",
    "avoidDayBefore": "String (e.g. 'Skip raw salads, beans, heavy cruciferous veggies & fried/greasy foods')",
    "raceMorningFuel": "String (e.g. '40-60g familiar fast carbs (sourdough toast + thin PB + banana)')"
  },
  "gearChecklist": [
    {
      "id": "String (unique slug e.g. 'gear_top_layer')",
      "category": "String ('Clothing', 'Footwear & Protection', 'Race Morning', 'Logistics')",
      "item": "String (short actionable checkbox title)",
      "reason": "String (1 short sentence tying to weather or race comfort)"
    }
  ],
  "coursePacingPlan": {
    "hasCourseMap": ${hasGpx || hasImage},
    "courseSource": "${hasGpx ? 'gpx' : (hasImage ? 'image' : 'none')}",
    "pacingMode": "${gpxPacingMode}",
    "summary": "String",
    "elevationSummary": "String",
    "turnSummary": "String",
    "mileSplits": [
      {
        "mileLabel": "String (e.g. 'Mile 0.00 – 1.60' for terrain_segments, 'Mile 3 – 13' for execution_phases, or 'Mile 1' for mile_splits)",
        "terrainTag": "String (e.g. 'Climb (+45 ft net)' or 'Aerobic Cruise & Fuel')",
        "targetPace": "String (e.g. '~7:30 - 7:40')",
        "strategy": "String (concise tactical cue)"
      }
    ],
    "courseTips": ["String"]
  },
  "raceMorningTimeline": [
    {
      "id": "String (unique slug e.g. 'rm_wake_eat')",
      "clockTime24": "String (strict 24h HH:MM e.g. '06:00')",
      "clockTimeDisplay": "String (e.g. '6:00 AM')",
      "title": "String (short task title)",
      "details": "String (concise 1-sentence instruction)"
    }
  ]
}`;

    const contents = hasImage
        ? [
            { text: prompt },
            {
                inlineData: {
                    mimeType: courseImageMimeType || "image/jpeg",
                    data: String(courseImageBase64).replace(/^data:image\/\w+;base64,/, "")
                }
            }
        ]
        : prompt;

    try {
        const playbook = await generateJsonContent(geminiApiKey.value(), {
            contents,
            model: chosenModel,
            thinkingLevel
        });
        return {
            playbook,
            modelUsed: chosenModel
        };
    } catch (error) {
        console.error("generateRaceWeekPlaybook error:", error);
        throw new HttpsError("internal", "Failed to generate Race Week Playbook.", error.message);
    }
});

// -----------------------------------------------------------------------------
// LIVING PLAYBOOK INLINE REFINEMENT (Updates specific playbook tabs in-place!)
// -----------------------------------------------------------------------------
exports.refineRaceWeekPlaybook = onCall({
    secrets: [geminiApiKey],
    cors: true,
    timeoutSeconds: 120
}, async (request) => {
    const {
        profile,
        currentPlaybook,
        lastQA,
        userMessage,
        estRacePace,
        courseGpxMetrics,
        imageBase64,
        imageMimeType,
        weather,
        activeWorkouts
    } = request.data || {};
    const abilityPace = estRacePace || currentPlaybook?.anchorAbilityPace || profile?.currentEstimated5k || profile?.baseline5k || profile?.activeAdjustedGoal || '8:30';

    const hasGpx = Boolean(courseGpxMetrics && Array.isArray(courseGpxMetrics.mileBreakdowns) && courseGpxMetrics.mileBreakdowns.length > 0);
    if (!userMessage && !imageBase64 && !hasGpx) {
        throw new HttpsError("invalid-argument", "Provide a question/request or attach a GPX or image.");
    }

    const hasImage = !hasGpx && Boolean(imageBase64 && String(imageBase64).length > 100);
    const chosenModel = hasImage ? MODEL_COURSE_VISION : MODEL_FAST;
    const thinkingLevel = hasImage ? "MEDIUM" : "LOW";

    const slimWorkouts = Array.isArray(activeWorkouts)
        ? activeWorkouts.map(w => ({
            id: w.id,
            sequenceOrder: w.sequenceOrder,
            workoutTitle: w.workoutTitle,
            type: w.type,
            targetDistance: w.targetDistance || null,
            targetDuration: w.targetDuration || null,
            isRaceDay: Boolean(w.isRaceDay),
            completed: Boolean(w.completed)
        }))
        : [];

    const prompt = `You are the athlete's elite Race Week Coach managing their Living Race Week Playbook.
Instead of burying advice in a disorganized chat thread, you answer concisely AND patch ONLY the affected sections of their structured Playbook in place!

Athlete Profile Summary:
- Race: ${profile?.journeyTitle || 'Race'} (${profile?.targetDistance || profile?.dynamicGoalData?.targetDistance || '5K'}) | Current Demonstrated Ability (Anchor Pace): ~${abilityPace}/mi${profile?.activeAdjustedGoal && profile.activeAdjustedGoal !== abilityPace ? ` (Original Aspirational Goal: ${profile.activeAdjustedGoal}/mi — keep splits anchored to ~${abilityPace}/mi)` : ''}
- Dietary Preferences: ${profile?.dietaryPreferences || 'None'}
- Current Weather: ${weather?.summaryText || currentPlaybook?.weatherSnapshot?.summaryText || 'N/A'}
${formatCoachMemoryPromptBlock(profile)}
Current Living Playbook JSON:
${JSON.stringify({
    summaryBanner: currentPlaybook?.summaryBanner,
    gearRuleHeadline: currentPlaybook?.gearRuleHeadline,
    dayByDaySchedule: currentPlaybook?.dayByDaySchedule,
    fuelingGuardrails: currentPlaybook?.fuelingGuardrails,
    gearChecklist: currentPlaybook?.gearChecklist,
    coursePacingPlan: currentPlaybook?.coursePacingPlan,
    raceMorningTimeline: currentPlaybook?.raceMorningTimeline
}, null, 2)}

${lastQA ? `Previous Single Q&A Context:\nUser: "${lastQA.question}"\nCoach: "${lastQA.reply}"\n` : ''}
Active Race Week JIT Workouts:
${JSON.stringify(slimWorkouts)}

NEW ATHLETE MESSAGE:
"${userMessage || (hasGpx ? 'Analyze this attached course GPX telemetry and update my course pacing plan accordingly.' : 'Analyze this attached image and update my Race Week Playbook accordingly.')}"
${hasGpx ? formatGpxCourseTelemetryPrompt(courseGpxMetrics, currentPlaybook?.anchorAbilityPace || profile?.currentGoalPace || '', true) : (hasImage ? '(An image is attached — e.g. a race course map, elevation chart, gear photo, or meal photo. Analyze it carefully and update the relevant Playbook sections!)' : '')}

INSTRUCTIONS:
1. Write a warm, sharp, 2-4 sentence "coachReply" directly answering the user's question or confirming the adjustment.
2. Determine which sections of the Playbook need to change. Valid keys: "summaryBanner", "gearRuleHeadline", "dayByDaySchedule", "fuelingGuardrails", "gearChecklist", "coursePacingPlan", "raceMorningTimeline".
   - List changed keys in "updatedSections".
   - Inside "patchedPlaybook", include ONLY the full updated values for keys listed in "updatedSections" (matching the exact schema of Current Living Playbook JSON — use structured { "timeTag", "text" } items inside dayByDaySchedule, preserve "pacingMode": "terrain_segments" | "execution_phases" | "mile_splits" on coursePacingPlan when GPX telemetry is attached, preserve existing gearChecklist IDs for unchanged items so checkboxes stay checked, and preserve strict 24h "clockTime24" on raceMorningTimeline!).
   - If the question is purely informational (e.g. "Is Core Power + yogurt + pretzels good?" and no schedule/plan change is needed), set "updatedSections": [] and "patchedPlaybook": {}.
3. ONLY if the athlete explicitly asked to swap/change a scheduled workout in their Race Week JIT list (e.g., "make Tuesday a rest day and Wednesday a 15-min shakeout"), populate "proposedWorkoutUpdates" with the matching uncompleted workout IDs from Active Race Week JIT Workouts. Otherwise return "proposedWorkoutUpdates": [].

Return ONLY valid JSON matching this exact structure:
{
  "coachReply": "String (2-4 crisp sentences)",
  "updatedSections": ["String"],
  "patchedPlaybook": {},
  "proposedWorkoutUpdates": [
    {
      "workoutId": "String (must match an id from Active Race Week JIT Workouts)",
      "workoutTitle": "String",
      "type": "String (walk, easy, rest, fast, recovery, etc.)",
      "targetDistance": "Number or null",
      "targetDuration": "Number or null",
      "targetInstructions": "String (under 100 chars)",
      "jitPreparationTip": "String"
    }
  ]
}`;

    const contents = hasImage
        ? [
            { text: prompt },
            {
                inlineData: {
                    mimeType: imageMimeType || "image/jpeg",
                    data: String(imageBase64).replace(/^data:image\/\w+;base64,/, "")
                }
            }
        ]
        : prompt;

    try {
        const result = await generateJsonContent(geminiApiKey.value(), {
            contents,
            model: chosenModel,
            thinkingLevel
        });
        return {
            coachReply: result.coachReply || "Playbook updated!",
            updatedSections: Array.isArray(result.updatedSections) ? result.updatedSections : [],
            patchedPlaybook: result.patchedPlaybook && typeof result.patchedPlaybook === 'object' ? result.patchedPlaybook : {},
            proposedWorkoutUpdates: Array.isArray(result.proposedWorkoutUpdates) ? result.proposedWorkoutUpdates : [],
            modelUsed: chosenModel
        };
    } catch (error) {
        console.error("refineRaceWeekPlaybook error:", error);
        throw new HttpsError("internal", "Failed to refine Race Week Playbook.", error.message);
    }
});

// -----------------------------------------------------------------------------
// POST-RACE ANALYZER & COACH DEBRIEF (On-Demand Gemini Coaching Review)
// -----------------------------------------------------------------------------
exports.analyzeRacePerformance = onCall({
    secrets: [geminiApiKey],
    cors: true,
    timeoutSeconds: 60
}, async (request) => {
    const {
        profile = {},
        raceResult = {},
        splits = [],
        pacingSummary = null,
        weather = null,
        raceNotes = null,
        feelingChip = null
    } = request.data || {};

    if (!raceResult || (!raceResult.finishTimeFormatted && !raceResult.pace)) {
        throw new HttpsError("invalid-argument", "Race result time or pace is required for analysis.");
    }

    const splitsText = Array.isArray(splits) && splits.length > 0
        ? splits.map(s => {
            const elePart = typeof s.netElevationFt === 'number'
                ? `${s.netElevationFt >= 0 ? '+' : ''}${s.netElevationFt}ft net${s.elevationGainFt ? ` (+${s.elevationGainFt}ft climb)` : ''}`
                : 'flat/unknown';
            const hrPart = s.avgHeartRate ? `${s.avgHeartRate} bpm avg` : 'no HR';
            return `  - ${s.label || `Mile ${s.mile}`}: ${s.pace}/mi (${elePart}, ${hrPart})`;
        }).join('\n')
        : '  (No mile-by-mile GPX splits provided — analyze overall finish time, pace, effort, and conditions.)';

    const pacingText = pacingSummary
        ? `Strategy: ${pacingSummary.strategyLabel} (1st half ${pacingSummary.firstHalfPace}/mi vs 2nd half ${pacingSummary.secondHalfPace}/mi, diff ${pacingSummary.splitDiffSec >= 0 ? '+' : ''}${pacingSummary.splitDiffSec}s/mi${pacingSummary.hrDriftBpm !== null && pacingSummary.hrDriftBpm !== undefined ? `, HR drift ${pacingSummary.hrDriftBpm >= 0 ? '+' : ''}${pacingSummary.hrDriftBpm} bpm` : ''})`
        : 'Not available';

    const weatherText = weather && weather.summaryText
        ? `${weather.summaryText}${weather.locationLabel ? ` (${weather.locationLabel})` : ''}`
        : 'Not available';

    const abilityPace = profile.preRaceEstimated5k || profile.currentEstimated5k || profile.baseline5k || 'Unknown';

    const prompt = `You are a sharp, supportive, grounded running coach conducting a post-race debrief for an athlete who just finished their Goal.
Write like a real human coach — direct, specific, encouraging, and honest. NO AI cliches, NO generic cheerleading ("Amazing job pushing your limits!"), NO fluff.

ATHLETE & GOAL CONTEXT:
- Goal Title: ${profile.journeyTitle || 'Race Goal'}
- Age: ${profile.age || 'Unknown'} | Sex: ${profile.sex || 'Unknown'}
- Day 1 Baseline Pace: ${profile.baseline5k || 'Unknown'} /mi
- Pre-Race Demonstrated 5K Ability Estimate (PRIMARY BENCHMARK): ${abilityPace} /mi
- Official Race: ${raceResult.raceDistanceLabel || '5K'} (${raceResult.distanceMiles || 'N/A'} mi) on ${raceResult.dateExecuted || 'Race Day'}
- Official Finish Time: ${raceResult.finishTimeFormatted || 'N/A'} | Avg Race Pace: ${raceResult.pace || 'N/A'} /mi
- Avg HR: ${raceResult.avgHeartRate || 'N/A'} bpm | Max HR: ${raceResult.maxHeartRate || 'N/A'} bpm | Avg Cadence: ${raceResult.avgCadence || 'N/A'} spm
- Course Elevation: ${raceResult.elevationGain != null ? `+${Math.round(raceResult.elevationGain)} ft gain` : 'Unknown'}${raceResult.elevationLoss != null ? ` / -${Math.round(raceResult.elevationLoss)} ft loss` : ''}
- Race-Time Weather: ${weatherText}
- Athlete Feeling: ${feelingChip || 'Not specified'}
- Athlete Notes: ${raceNotes || 'None'}

MILE-BY-MILE SPLITS:
${splitsText}

PACING & DRIFT SUMMARY:
${pacingText}

CRITICAL COACHING GUARDRAILS:
1. BENCHMARK ANCHOR: Judge race execution strictly against the athlete's Pre-Race Demonstrated 5K Ability Estimate (${abilityPace}/mi) and Day 1 Baseline (${profile.baseline5k || 'Unknown'}/mi). NEVER judge splits against an unreached aspirational goal pace.
2. TERRAIN & WEATHER REALISM: Always account for grade (+elevation gain) and weather (rain, headwind, cold, humidity) before judging any split pace. A mile with a steep climb (e.g. +50 ft or more) into wind or rain SHOULD be slower than flat average pace — that is smart effort management, not a pacing mistake.
3. INTERNAL CONSISTENCY (MANDATORY): "wentWell" and "forNextTime" MUST NEVER contradict each other. If you praise controlled effort, patience, or grit on a specific mile (such as an uphill Mile 1 or fighting weather) in "wentWell", do NOT criticize that same mile for being slower in "forNextTime". Make "forNextTime" focus on distinct, realistic opportunities (e.g., targeted hill-strength or short hill strides to run climbs even more efficiently, warm-up/layering in cold rain, cadence turnover, or next-stage aerobic threshold work).

INSTRUCTIONS:
1. "headline": 1 crisp, human sentence summarizing the race execution (grounded in their actual pace vs. pre-race ability, terrain, or weather).
2. "wentWell": Array of 2 to 3 concise, concrete strengths (each <= 145 chars). Reference exact numbers from the data above (specific miles, elevation held, HR control, baseline/ability improvement, or weather grit).
3. "forNextTime": Array of 1 to 2 constructive, actionable coaching takeaways for their next Goal (each <= 150 chars) that do NOT contradict "wentWell". Stay honest, practical, guilt-free, and motivating.
4. "weatherImpact": 1 short, plain-English phrase summarizing how the weather affected performance (or null if weather was unavailable).
5. "nextGoalFocus": 1 concise coaching directive (<= 160 chars) that will be passed to the training planner when they start their next Goal.

Return ONLY valid JSON matching this exact schema:
{
  "headline": "String",
  "wentWell": ["String"],
  "forNextTime": ["String"],
  "weatherImpact": "String or null",
  "nextGoalFocus": "String"
}`;

    try {
        const result = await generateJsonContent(geminiApiKey.value(), {
            contents: prompt,
            model: MODEL_FAST,
            thinkingLevel: "LOW"
        });
        return {
            headline: result.headline || "Strong race execution — solid foundation to build on for your next Goal.",
            wentWell: Array.isArray(result.wentWell) ? result.wentWell.slice(0, 3) : [],
            forNextTime: Array.isArray(result.forNextTime) ? result.forNextTime.slice(0, 2) : [],
            weatherImpact: result.weatherImpact || null,
            nextGoalFocus: result.nextGoalFocus || null,
            analyzedAt: new Date().toISOString()
        };
    } catch (error) {
        console.error("analyzeRacePerformance error:", error);
        throw new HttpsError("internal", "Could not analyze race performance right now.", error.message);
    }
});

// -----------------------------------------------------------------------------
// PHASE 3: ALWAYS-ON ASK COACH (Q&A + 1-TAP PLAN PATCHES + 1-TAP ISSUE TRACK)
// -----------------------------------------------------------------------------
exports.askCoach = onCall({
    secrets: [geminiApiKey],
    cors: true,
    timeoutSeconds: 60
}, async (request) => {
    const { profile, question, activeWorkouts, recentHistory, trainingMetrics, pendingMonthlyRollup } = request.data || {};
    if (!question || !String(question).trim()) {
        throw new HttpsError("invalid-argument", "Please provide a question or request for Coach.");
    }

    const equipStr = Array.isArray(profile?.equipmentList) && profile.equipmentList.length > 0 ? profile.equipmentList.join(", ") : "Bodyweight";
    const secGoalStr = (profile?.secondaryGoal && profile.secondaryGoal.enabled && profile.secondaryGoal.label) ? profile.secondaryGoal.label : "None";
    const activeBlockStr = Array.isArray(activeWorkouts) && activeWorkouts.length > 0
        ? activeWorkouts.map(w => `ID=${w.id} | Day ${w.sequenceOrder}: "${w.workoutTitle}" (type=${w.type}, dur=${w.targetDuration || "?"}m, dist=${w.targetDistance || "N/A"}mi, Z-${w.targetRPE || 2}, ${w.completed ? "DONE" : "UPCOMING"})`).join("\n")
        : "No active workouts";
    const recentStr = Array.isArray(recentHistory) && recentHistory.length > 0
        ? recentHistory.slice(-10).map(h => `[${h.dateExecuted || "?"}] ${h.workoutTitle} (${h.type}${h.actualLoggedDistance ? `, ${h.actualLoggedDistance}mi` : ""}${h.actualLoggedPace ? ` @ ${h.actualLoggedPace}/mi` : ""}, Z-${h.effortZone || h.rpeScore || "?"}${h.userWorkoutNotes ? ` — "${h.userWorkoutNotes}"` : ""})`).join("\n")
        : "No recent workouts";
    const consistencyStr = trainingMetrics?.recentJITConsistency
        ? `${trainingMetrics.recentJITConsistency.score}% (${trainingMetrics.recentJITConsistency.rating})`
        : "N/A";

    const isAskOpenFlow = profile?.journeyStatus === "open_flow" || profile?.primaryGoal === "open_flow";
    const openFlowGoalLabel = (() => {
        const t = String(profile?.journeyTitle || "").trim();
        const d = String(profile?.journeyDescription || "").trim();
        const parts = [];
        if (t && t.toLowerCase() !== "open flow") parts.push(t);
        if (d && !/^rolling weekly flows tailored/i.test(d)) parts.push(d);
        return parts.length > 0 ? `Open Flow — Goal: "${parts.join(" — ")}"` : "Open Flow (Flexible, No Deadline)";
    })();

    const prompt = `You are the athlete's dedicated, guilt-free YourFlow AI Coach.
You have full persistent memory of their body, training history, and active Flow. Answer directly, warmly, and concisely (2–4 sentences max) without unnecessary fluff or asking questions already answered in their profile/memory.

ATHLETE PROFILE:
- Goal Mode: ${isAskOpenFlow ? openFlowGoalLabel : `${profile?.journeyTitle || profile?.primaryGoal || "Fitness"} (${profile?.primaryGoal || "health"})`}
- Fitness Level: ${profile?.fitnessLevel || "intermediate"} | Est. Pace: ${profile?.currentEstimated5k || profile?.baseline5k || "N/A"}/mi
- Schedule: ${profile?.daysAvailable || 4} days/wk, ${resolveTargetWorkoutMinutes(profile)} mins/day | Strength Preference: ${formatStrengthTypePreference(profile)} | Equipment: ${equipStr}
- Athlete Why: ${profile?.whyMotivation || profile?.why || "N/A"}
- Ongoing Secondary Goal: ${secGoalStr}
- Flow Consistency: ${consistencyStr}
${formatCoachMemoryPromptBlock(profile, { includeMonthlyLedger: true })}
ACTIVE FLOW WORKOUTS:
${activeBlockStr}

RECENT COMPLETED HISTORY:
${recentStr}

ATHLETE'S QUESTION / MESSAGE:
"${String(question).trim().slice(0, 600)}"

STRUCTURED ACTION RULES (User must approve every suggested action with 1 tap — NEVER assume silent writes):
1. "suggestedIssueTrack": ONLY populate if the athlete explicitly mentions a NEW or worsening physical pain, soreness, tightness, or injury that is worth tracking in My Notebook; otherwise MUST be null. Use the 1-5 Recovery Scale (1=Sharp/can't train, 2=Painful/limited, 3=Nagging/noticeable, 4=Mostly good/mild). Do NOT trigger for normal post-workout fatigue ("legs felt worked").
2. "suggestedMemoryUpdate": ONLY populate if the athlete shares a DURABLE preference, body history fact, fueling insight, or gear/environment update worth remembering across future months (strictly <= 220 chars). NEVER store one-off schedule events ("I'm busy Thursday" or "played volleyball tonight"). Otherwise MUST be null.
3. "suggestedPlanPatch": ONLY populate if the athlete asks to adjust/shorten/swap/replace an UPCOMING (not DONE) workout in their Active Flow (or if pain warrants scaling back today's upcoming workout). Choose one action:
   - "modify_today": Provide targetWorkoutId (exact ID of an UPCOMING workout) AND a complete "replacementWorkout" object preserving that workout's id and sequenceOrder.
   - "convert_today_recovery": Suggest switching today's upcoming workout to a Recovery Day.
   - "swap_days": Provide targetWorkoutId (UPCOMING) and integer swapTargetDay (an uncompleted day in Active Flow).
   Otherwise MUST be null.

${buildWorkoutVolumeRubric(profile, { mode: "ask_coach" })}

Return ONLY valid JSON matching this exact schema (no markdown wrappers):
{
  "answer": "String (concise 2-4 sentence coaching response)",
  "suggestedIssueTrack": { "area": "String", "recoveryRating": 3, "notes": "String (<=120 chars)" } | null,
  "suggestedMemoryUpdate": { "field": "bodyHistory | fuelAndRecovery | trainingIdentity | gearAndEnvironment | recentFocus", "value": "String (<=220 chars)", "reason": "Short 1-line reason" } | null,
  "suggestedPlanPatch": {
    "summary": "Short 1-line description of proposed Flow change",
    "action": "modify_today | convert_today_recovery | swap_days",
    "targetWorkoutId": "Exact ID or null",
    "swapTargetDay": Number | null,
    "replacementWorkout": {
      "id": "same id",
      "sequenceOrder": 1,
      "workoutTitle": "String (For strength: anatomical focus only like 'Full Body' or 'Posterior Chain & Core')",
      "type": "easy | recovery | walk | bike | swim | strength | yoga | stretching | rest | run | tempo | interval | fast",
      "workoutCategory": "continuous_run | intervals | strength | rest | cross_training",
      "isCircuit": "Boolean (true if circuit, false if linear sets or cardio/rest)",
      "circuitRounds": "Number (e.g. 3 or 4 if circuit, 0 if linear/cardio)",
      "isSpeedWorkout": false,
      "isBenchmark": false,
      "intervalRepCount": "Number or null",
      "intervalType": "'time' | 'distance' | null",
      "intervalWorkValue": "Number or null",
      "intervalWorkUnit": "'mins' | 'seconds' | 'm' | 'km' | 'mi' | null",
      "intervalRestSeconds": "Number or null",
      "intervalTargetPace": "String (MM:SS) or null",
      "targetDistance": "Number or null",
      "targetDuration": "Number (Target duration in minutes matching athlete budget unless shortened)",
      "distanceDuration": "String (e.g. '45 mins' or '4.0 mi in 35 mins')",
      "targetRPE": "Number (Integer 1 to 5)",
      "targetPaceZone": "String or null (Single MM:SS like '7:08', or easy, tempo, long, or null)",
      "targetInstructions": "Under 100 chars",
      "jitPreparationTip": "Short prep tip",
      "strengthGuideReference": null,
      "activities": [
        {
          "name": "String (e.g. Dynamic Warmup, Goblet Squat, DB RDL, Cooldown)",
          "exerciseKey": "String (lowercase_snake_case)",
          "type": "prep | work | cool",
          "sets": "Number (1 per exercise if circuit; 3-4 if linear)",
          "targetType": "reps | seconds | time | distance",
          "targetValue": Number,
          "targetUnit": "reps | seconds | mins | m | km | mi",
          "minimumViableTarget": Number,
          "isPerSide": Boolean,
          "restSeconds": Number,
          "circuitRestSeconds": Number,
          "equipmentRequired": "String",
          "coachingCue": "String (1 short actionable form cue)",
          "targetPace": "String (MM:SS) or null",
          "repsDistanceTime": "String (e.g. '12 reps', '45s', '5 mins @ 7:08')"
        }
      ]
    } | null
  } | null
}`;

    try {
        const parsed = await generateJsonContent(geminiApiKey.value(), {
            contents: prompt,
            model: MODEL_FAST,
            thinkingLevel: "LOW"
        });
        const newMonthlySummary = pendingMonthlyRollup
            ? await generateLazyMonthlySummary(geminiApiKey.value(), pendingMonthlyRollup)
            : null;
        let cleanPatch = parsed.suggestedPlanPatch && parsed.suggestedPlanPatch.action ? parsed.suggestedPlanPatch : null;
        if (cleanPatch && cleanPatch.action === "modify_today" && cleanPatch.replacementWorkout) {
            const matchedActive = Array.isArray(activeWorkouts)
                ? activeWorkouts.find(w => w.id === cleanPatch.targetWorkoutId) || activeWorkouts.find(w => !w.completed)
                : null;
            const sanitizedRep = sanitizeInlineWorkout(cleanPatch.replacementWorkout, profile, {
                type: matchedActive?.type,
                workoutTitle: matchedActive?.workoutTitle,
                targetDuration: resolveTargetWorkoutMinutes(profile)
            });
            cleanPatch = {
                ...cleanPatch,
                replacementWorkout: {
                    ...sanitizedRep,
                    id: matchedActive?.id || cleanPatch.targetWorkoutId || sanitizedRep.id,
                    sequenceOrder: matchedActive?.sequenceOrder || cleanPatch.replacementWorkout.sequenceOrder || 1
                }
            };
        }
        return {
            answer: parsed.answer || "I'm here whenever you need a quick adjustment or second opinion on your Flow.",
            suggestedIssueTrack: parsed.suggestedIssueTrack && parsed.suggestedIssueTrack.area ? {
                area: String(parsed.suggestedIssueTrack.area).trim().slice(0, 60),
                recoveryRating: Math.min(4, Math.max(1, Math.round(Number(parsed.suggestedIssueTrack.recoveryRating) || 3))),
                notes: String(parsed.suggestedIssueTrack.notes || "").trim().slice(0, 140)
            } : null,
            suggestedMemoryUpdate: parsed.suggestedMemoryUpdate && parsed.suggestedMemoryUpdate.field && parsed.suggestedMemoryUpdate.value ? {
                field: String(parsed.suggestedMemoryUpdate.field).trim(),
                value: String(parsed.suggestedMemoryUpdate.value).trim().slice(0, 220),
                reason: String(parsed.suggestedMemoryUpdate.reason || "").trim().slice(0, 120)
            } : null,
            suggestedPlanPatch: cleanPatch,
            newMonthlySummary
        };
    } catch (error) {
        console.error("askCoach error:", error);
        throw new HttpsError("internal", "Coach couldn't respond right now.", error.message);
    }
});

// -----------------------------------------------------------------------------
// PHASE 3: GEMINI CONTEXT BRIDGE (IMPORT NOTES / BRAIN DUMP -> NOTEBOOK PREVIEW)
// -----------------------------------------------------------------------------
exports.distillCoachNotebookImport = onCall({
    secrets: [geminiApiKey],
    cors: true,
    timeoutSeconds: 60
}, async (request) => {
    const { rawNotes, existingMemory, profile } = request.data || {};
    if (!rawNotes || !String(rawNotes).trim()) {
        throw new HttpsError("invalid-argument", "Please paste some notes or chat excerpts to import.");
    }

    const existingSanitized = sanitizeCoachMemory(existingMemory) || {
        activeIssues: [],
        recentFocus: "",
        durableProfile: { bodyHistory: "", fuelAndRecovery: "", trainingIdentity: "", gearAndEnvironment: "" }
    };

    const prompt = `You are distilling raw athlete notes (e.g., copied from an external Gemini Health Notebook chat or training journal) into a compact, structured YourFlow Coach Notebook.

EXISTING NOTEBOOK (merge and rewrite cleanly in place — preserve useful facts without duplicating):
${JSON.stringify({
    activeIssues: existingSanitized.activeIssues,
    recentFocus: existingSanitized.recentFocus,
    durableProfile: existingSanitized.durableProfile
}, null, 2)}

ATHLETE CONTEXT:
- Fitness Level: ${profile?.fitnessLevel || "intermediate"} | Goal: ${profile?.journeyTitle || profile?.primaryGoal || "Fitness"}

RAW IMPORTED NOTES / CHAT EXCERPT:
"""
${String(rawNotes).trim().slice(0, 6000)}
"""

DISTILLATION RULES:
1. Extract ONLY durable, coaching-relevant facts into the 4 durableProfile fields (each STRICTLY <= 215 characters, concise and rewritten cleanly):
   - "bodyHistory": Chronic/recurring body tendencies, injury history, what rehab works.
   - "fuelAndRecovery": Nutrition habits, stomach tolerances, sleep/hydration patterns, caffeine/gel preferences.
   - "trainingIdentity": Athletic background, pacing tendencies, mental cues, cross-training preferences.
   - "gearAndEnvironment": Shoes, hills/track access, home gym gear, weather preferences.
   Leave any unchanged field as null (do NOT overwrite existing fields with empty strings).
2. "proposedRecentFocus": Optional <= 230 char current 1-2 week coaching focus, or null if not mentioned.
3. "proposedIssues": Array (max 3) of CURRENT/ACTIVE physical tweaks or injuries mentioned as bothering the athlete right now (with 1-4 Recovery Scale: 1=Sharp/can't train, 2=Painful/limited, 3=Nagging, 4=Mild). Do NOT include fully healed historical injuries (put those in bodyHistory instead!).
4. IGNORE one-off past calendar/schedule chatter ("had a meeting Tuesday", "skipped gym last Thursday").

Return ONLY valid JSON matching this exact schema:
{
  "summary": "1-sentence summary of what was distilled",
  "proposedDurableProfile": {
    "bodyHistory": "String (<=215 chars) or null",
    "fuelAndRecovery": "String (<=215 chars) or null",
    "trainingIdentity": "String (<=215 chars) or null",
    "gearAndEnvironment": "String (<=215 chars) or null"
  },
  "proposedRecentFocus": "String (<=230 chars) or null",
  "proposedIssues": [
    { "area": "String", "recoveryRating": 3, "notes": "String (<=120 chars)" }
  ]
}`;

    try {
        const parsed = await generateJsonContent(geminiApiKey.value(), {
            contents: prompt,
            model: MODEL_FAST,
            thinkingLevel: "LOW"
        });
        const pdp = parsed.proposedDurableProfile || {};
        const cleanField = (v, max) => (typeof v === "string" && v.trim()) ? v.trim().slice(0, max) : null;
        return {
            summary: cleanField(parsed.summary, 180) || "Distilled key coaching takeaways ready for your review.",
            proposedDurableProfile: {
                bodyHistory: cleanField(pdp.bodyHistory, 220),
                fuelAndRecovery: cleanField(pdp.fuelAndRecovery, 220),
                trainingIdentity: cleanField(pdp.trainingIdentity, 220),
                gearAndEnvironment: cleanField(pdp.gearAndEnvironment, 220)
            },
            proposedRecentFocus: cleanField(parsed.proposedRecentFocus, 240),
            proposedIssues: Array.isArray(parsed.proposedIssues)
                ? parsed.proposedIssues.filter(i => i && i.area).slice(0, 3).map(i => ({
                    area: String(i.area).trim().slice(0, 60),
                    recoveryRating: Math.min(4, Math.max(1, Math.round(Number(i.recoveryRating) || 3))),
                    notes: String(i.notes || "").trim().slice(0, 140)
                }))
                : []
        };
    } catch (error) {
        console.error("distillCoachNotebookImport error:", error);
        throw new HttpsError("internal", "Could not distill imported notes right now.", error.message);
    }
});
