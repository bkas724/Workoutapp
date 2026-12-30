# Core Backend Methodology & Architecture

This document tracks the core backend calculations, data flows, and AI integration strategies for the WorkoutApp. It acts as the single source of truth for **why** our backend is structured the way it is, especially concerning complex math, AI prompt logic, and user exertion modeling.

**Maintainer Note for AI Agents:**
Whenever you modify backend calculations, mathematical models (e.g. Heart Rate, Pace, Volume), or alter the data payloads sent to the AI Coach in Cloud Functions, you **MUST update this document** to reflect those changes. This ensures the reasoning behind the architecture is never lost.

---

## 1. AI Coach Exertion & Heart Rate Methodology

### The 1–5 Zone Abstraction
Our application operates on a 5-Zone Effort (RPE) scale:
*   **Zone 1:** Recovery / Very Light
*   **Zone 2:** Easy / Conversational
*   **Zone 3:** Moderate / Steady
*   **Zone 4:** Hard / Threshold
*   **Zone 5:** Max Effort / Failure

**Core Principle: The AI Coach is mathematically isolated from exact Heart Rate (BPM) values.**

*   **What the AI Coach sees and outputs:** The AI Coach (`functions/index.js`) operates strictly using integers 1 through 5 (e.g., `targetRPE = 2`, `rpeScore = 4`). It does not receive the user's specific heart rate zones (e.g., 130 BPM), nor does it calculate them.
*   **Why this abstraction exists:** Large Language Models (LLMs) are exceptionally powerful at strategic reasoning (e.g., knowing a user needs a Zone 1 recovery day after a Zone 4 hard effort). However, LLMs are historically prone to hallucinating or miscalculating mathematical equations (e.g., `(220 - Age) * 0.65`).
*   **Frontend Translation:** By abstracting the AI to strictly output a `Zone Integer`, we let the frontend application code (`public/js/pace-math.js`) deterministically translate that integer into personalized Heart Rate targets based on the user's saved Profile (`Age`, `Max HR`). This ensures 100% mathematical accuracy on the user's screen while leveraging the AI for what it does best: strategic planning.

## 2. Pacing Logic (Beginner vs Advanced)

### The "Beginner & Recovery Pacing" Rule
In the AI Coach prompt (`functions/index.js`), there is an explicit directive to prevent the AI from assigning rigid MM:SS numerical paces to users whose primary goal is 'health' or 'recovery', or who are classified as 'beginners'.
*   **Why:** Rigid pacing targets for beginners cause anxiety and friction. We combat this by forcing the AI to output qualitative descriptions like `"Easy Walk"`, `"Conversational Jog"`, or `"Active Flush"`.
*   **Implementation:** The prompt instructs the AI to utilize the `targetPaceZone` JSON property for these qualitative strings rather than explicit times.

## 3. Just-In-Time (JIT) Workout Progression

### The `currentPhaseIndex`
Unlike calendar-based grid apps, our database tracks a user's progress through a linear sequence using `currentPhaseIndex` (tracked in the user's root document or phase document).
*   **Why:** To enforce the core pillar of "Guilt-Free Habit Building." If a user misses 3 days of workouts, they do not fail the plan. When they open the app on day 4, the application simply loads the next workout in their sequential phase.
*   **Data Structure:** The AI Coach generates an array of upcoming workouts. The UI only surfaces the *next uncompleted workout* based on the index, ensuring zero friction or decision fatigue when initiating a session.

## 4. Analytical Math Models (Frontend)

### Dynamic Race Pace Projection (The 4-Tier Physiological Model)
We calculate a projected race pace for the user off of logged running activities by evaluating volume, interval work-to-rest density, %HRmax aerobic velocity scaling, and non-linear distance fatigue models (Daniels VDOT / Peter Riegel's Power Law).

#### 1. Tier 1: Minimum Viable Volume & Duration Guardrail
To prevent ultra-short anaerobic bursts (e.g. a single 400m repeat) from distorting multi-mile race projections:
*   Workouts with total active running distance `< 0.75 miles` and total duration `< 6 mins` are capped to a maximum of 10K extrapolation and cannot skew Half Marathon / Marathon projections.

#### 2. Tier 2: Interval Work-to-Rest Ratio Density ($D_{\text{density}}$)
When interval details are present ($N$ repetitions with inter-rep recovery):
*   **$(N - 1)$ Rest Modeling:** For $N$ reps, recovery only occurs between reps ($N - 1$ rest intervals). Total rest $T_{\text{rest}} = (N - 1) \times \text{restSeconds}$.
*   **Work-to-Rest Ratio ($R = T_{\text{work}} / T_{\text{rest}}$):**
    *   **High Density ($R \ge 2.5$) — Cruise / Threshold Intervals:** (e.g., $3 \times 5\text{ mins}$ with $60-90\text{s}$ rest). Incomplete recovery keeps blood lactate and cardiovascular strain elevated throughout the session. $D_{\text{density}} = 0.97 - 0.99$ (closely mirrors continuous threshold running).
    *   **Moderate Density ($1.5 \le R < 2.5$) — VO2max Intervals:** $D_{\text{density}} = 0.93 - 0.96$.
    *   **Low Density ($R < 1.5$) — Speed Repeats with Full Rest:** $D_{\text{density}} = 0.86 - 0.92$ (applies a recovery-assisted discount before continuous race extrapolation).
*   **Continuous / Unstructured Tempo Runs:** If a tempo workout is logged continuously or without interval splits, $D_{\text{density}} = 1.0$ and Tier 3 handles the physiological effort seamlessly.

#### 3. Tier 3: %HRmax Aerobic Velocity Scaling ($f_v$)
Running velocity ($v = 1/\text{Pace}$) scales non-linearly with $\% \text{HR}_{\max}$ (where $\text{Max HR} = 220 - \text{Age}$):
*   **Zone 5+ ($>96\% \text{Max HR}$):** $f_v = 1.02 - 1.04$
*   **Zone 5 ($90 - 96\% \text{Max HR}$):** $f_v = 0.98 - 1.02$ (5K Race Effort / Hard Intervals)
*   **Zone 4 ($84 - 90\% \text{Max HR}$):** $f_v = 0.94 - 0.98$ (Threshold / Tempo effort is $\sim 5\%$ slower than 5K pace, eliminating artificial 13% pace drops)
*   **Zone 3 ($76 - 84\% \text{Max HR}$):** $f_v = 0.89 - 0.94$ (Steady Aerobic)
*   **Zone 2 ($65 - 76\% \text{Max HR}$):** $f_v = 0.84 - 0.89$ (Easy Aerobic)
*   **Zone 1 ($<65\% \text{Max HR}$):** $f_v = 0.78 - 0.84$ (Recovery / Flush)
*   **Dual-Track RPE & Fallback Offsets:** When HR is not logged, `effortZone` (1-5), legacy `rpeScore` (1-10), or workout types (`tempo` $\rightarrow 0.95$, `easy` $\rightarrow 0.85$, `long` $\rightarrow 0.88$, `fast` $\rightarrow 1.00$) supply the calibrated velocity fraction.

*   **Interval vs Continuous Integration:**
    *   *Interval Sessions with Rest:* Rest intervals assist rep velocity. For Tempo intervals ($3 \times 5\text{m}$ @ $7:23$ with rest), continuous 5K race pace is anchored right around rep pace ($\sim 7:18 - 7:23\text{ /mi}$). For short VO2max track repeats ($8 \times 400\text{m}$ @ $6:15$ with rest), continuous 5K pace accounts for the rest assistance ($\sim 6:26 - 6:35\text{ /mi}$).
    *   *Continuous Runs (No Rest):* Scales directly via the continuous $\% \text{HR}_{\max}$ aerobic velocity curve.

#### 4. Tier 4: Non-Linear Distance Scaling (Peter Riegel's Power Law)
To scale projected pace accurately between 5K and the runner's specific profile `targetDistance`:
$$\text{Pace}_{\text{target}} = \text{Pace}_{\text{5K}} \times \left(\frac{D_{\text{target}}}{3.1068}\right)^{b - 1}$$
*   **Fatigue Exponents ($b$):** $b = 1.06$ for 5K–10K, $b = 1.07$ for Half Marathon, $b = 1.08$ for Marathon, $b = 1.09$ for Ultra.
*   **Capability Index & Outlier Filtering (Best 2 of 5 / 40% Rule):** Mirroring the USGA Handicap philosophy (demonstrated capability vs raw arithmetic average), the system isolates the **fastest 2 projected race paces out of the last 5 valid running activities** ($\min(2, N)$ out of $N$ runs) to compute the top-level **Pace Est.** metric. Remaining slower/recovery runs are tagged as *Aerobic Base / Recovery* in the Pace Breakdown modal, ensuring runners are never penalized for doing slow zone 2 recovery sessions.
*   **Dual-View Time Horizon (5-Week Focus vs. Full Journey):**
    *   **5-Week Performance Window (Dashboard Default):** Slices the macrocycle timeline to the 5 most recent/active weeks.
    *   **Chart Aggregation Logic:** Weekly volume bars aggregate total miles across all logged workouts. The **Est. Pace** trend line uses the **Rolling Best-2-of-5 Capability Index** evaluated at each active week rather than an isolated weekly average. This ensures recovery/deload weeks do not look like regressions and guarantees that the latest point on the chart precisely matches the top **Pace Est.** card.

### Weight Trend Engine & Biometrics Trajectory Model
To support safe weight progression and defeat cognitive overload, weight tracking is decoupled into an active phase window and a full journey exponential decay model.
*   **Master Exponential Decay Curve:** Rather than a linear drop, human weight trajectory follows an exponential decay model:
    `W_target(t) = TargetWeight + (StartWeight - TargetWeight) * e^(-k * t)`
    where `t` is elapsed weeks from `journeyStartDate`, and `k = 2.9957 / TotalJourneyWeeks` (calibrating 95% target achievement by the final target date).
*   **Dual-View Time Horizon:**
    *   **Phase Isolation (Dashboard Default):** Anchors strictly to `currentPhaseIndex` (`phaseStart` to `phaseEnd`). Sets `x = 0` to the last known weight recorded before entering the active phase (`phaseStartWeight`), and plots only logs recorded within the phase. Slices the master exponential decay curve to display the **active phase target** and computes phase delta (`latestWeight - phaseStartWeight`).
    *   **Full Journey Modal (`full-journey-chart`):** Expands the entire timeline across all macrocycle phases (12–26 weeks), plotting the full historical dataset, total journey delta, and the ultimate target weight bullseye.
*   **7-Day Moving Average & Smoothing:** Filters daily fluid and glycogen shifts by computing a rolling average across nearby weight logs (`|dx| <= 0.5` weeks).

### JIT Consistency Score Calculation (Variable-Block Aware)
To quantify "Guilt-Free Consistency", the app calculates a rolling metric (10 to 100 score) based on the *velocity* of completing workout blocks, not specific calendar dates.
*   **Block Grouping (`blockId`):** Workouts generated together share a `blockId` and `expectedBlockLength` (7 days for standard build blocks, 3–6 days for Pre-Race Bridge blocks, or 1–9 days for Race Week Taper blocks). Legacy logs without `blockId` fall back to 7-workout slices.
*   **Fair Variable-Block Math:** For each completed block of $N$ workouts (or any partial build block truncated early via `blockTruncatedForRaceWeek: true` with $N \ge 2$), we compute `Score = min(100, round((N / Actual_Days_Taken) * 100))` using DST-safe `Math.round` local day differences.
*   **Smoothing:** We average this score across the user's 5 most recent scored blocks to create the `JIT Consistency Badge` displayed on the dashboard, and across all journey blocks for the End-of-Journey Graduation Summary (alongside counts of blocks scoring $\ge 80\%$ and "Comebacks" after $>3$-day breaks).

## 8. Gemini SDK, Hybrid Model Routing & Race Week Cloud Functions

### A. Unified `@google/genai` SDK & 3-Tier Hybrid Model Architecture
All Cloud Functions in `functions/index.js` use `@google/genai` with centralized model constants and explicit `thinkingConfig` (`thinkingLevel`) budgets to balance coaching depth against latency and thinking-token billing:
*   **`MODEL_PLANNER = "gemini-4-carbon"`**: Used for the one-time multi-month Goal blueprint (`generateMacrocyclePlan` at `ThinkingLevel.LOW`, `timeoutSeconds: 90`) so macrocycle phase math, periodization intent, `processGoals`, and `letsBeReal` rules get flagship reasoning for ~3–4¢ once per Goal.
*   **`MODEL_COACH = "gemini-helium"` (`MODEL_COURSE_VISION = MODEL_COACH`)**: Used for high-leverage weekly Flow architecture (`generateWorkoutBlock` at `ThinkingLevel.LOW`) and multimodal course-map image analysis (`generateRaceWeekPlaybook` / `refineRaceWeekPlaybook` when a screenshot image is attached instead of a `.gpx` file, at `ThinkingLevel.MEDIUM`).
*   **`MODEL_FAST = "gemini-3.5-flash-lite"`**: Used for fast single-workout coaching sends (`modifySingleWorkout`, `generateSecondaryWorkout`, `evaluateExternalActivityImpact`, `askCoach`, `generateStrengthGuidesOnly` at `ThinkingLevel.LOW`), GPX/text-only Race Week playbooks, `analyzeRacePerformance`, and lightweight utilities (`proposeGoalPaces`, `proposeWeightGoals`, `distillCoachNotebookImport`, `refreshNutritionOnly`, `backfillAIInsights`, `upgradeMacrocycleDescriptions`, `generateLazyMonthlySummary`).
*   **Deterministic GPX Course Analyzer (`parseCourseGPX` / `parseCourseGPXAsync` in `public/js/gpx-parser.js`)**: Parses `<trkpt>` or `<rtept>` GPX files client-side (with automatic Open-Meteo `/v1/elevation` DEM fallback when a route GPX omits `<ele>` tags, scaling up to 2 batched requests / 190 points on routes `> 10 mi`), applies 5-point elevation smoothing + 4.5 ft hysteresis gain/loss filtering, 25m chord bearing detection (`>= 65°` sharp turns), dominant compass heading, and a 40-point downsampled elevation profile for Chart.js rendering—eliminating vision hallucinations and avoiding `3.8-flash` image costs. Automatically selects one of three distance-aware `pacingMode` strategies:
    1. **`terrain_segments`**: Triggered via distance-normalized vertical load (`verticalLoadFt >= 40 && verticalPerMile >= 12`, `eleRangeFt >= 50 && verticalPerMile >= 6`, or any single mile `>= 45 ft` change) using Douglas-Peucker breakpoints (2–7 terrain phases).
    2. **`execution_phases`**: For flat long races (`> 8 mi`, e.g., Half/Full Marathon), groups the course into 4–5 coach-standard execution & fueling phases (`Settle & Patience` → `Aerobic Cruise & Fuel` → `Mid-Race Focus & Fuel` → `Hold Form` → `Final Push`) instead of a 13–26 card wall.
    3. **`mile_splits`**: For flat 5K–10K courses (`<= 8 mi`), preserves integer mile splits.

### B. Dynamic Pre-Race Block Sizing (`computeNextBlockConfig`)
For race plans (`primaryGoal === 'race'`) with a valid `targetDate`:
*   **`daysUntilRace > 13`**: Standard 7-activity build block.
*   **`10 <= daysUntilRace <= 13`**: Generates an exact `(daysUntilRace - 7)`-activity **Pre-Race Bridge Block** so completing it lands cleanly at 7 days out.
*   **`0 <= daysUntilRace <= 9`**: Routes directly into an exact `max(1, daysUntilRace)`-activity **Race Week Taper Block** (40–60% volume cut, no heavy lower-body strength within 4–5 days, final step forced `isRaceDay: true`, `isBenchmark: true`).

### C. Race Week Weather, Current-Ability Pacing & Living Playbook Endpoints
*   **Current Ability Pacing Anchor (`getCurrentAbilityRacePace`)**: Race Week workouts, strides, and Course & Pacing mile splits always anchor strictly to the athlete's live demonstrated capability (`PACE EST.` from `calculateEst5KRacePace`, e.g., `9:57 /mi`), treating `activeAdjustedGoal` (e.g., `9:00 /mi`) strictly as secondary aspirational context so athletes never blow up chasing an unreached goal pace.
*   **`fetchRaceWeather`**: Resolves US zip codes via Zippopotam.us (Open-Meteo Geocoding fallback) and queries Open-Meteo's free hourly forecast API for `raceStartTime`, `+30m` (interpolated between start and `+1h` for 5K/10K mid-race accuracy), `+1h`, `+2h`, plus late-race `+3h`, `+4h`, and `+5h` slots (no API key required; 15-day forecast horizon). The Playbook prompt and Hub UI automatically tailor the weather horizon by distance (`Start / +30m / +1h` for 5K–10K; expanding through `+3h` for Half and `+4h` for Marathon).
*   **`generateRaceWeekPlaybook` / `refineRaceWeekPlaybook`**: Generates and updates in-place a structured `users/{userId}.raceWeekPlaybook` document (4-tab Living Playbook + single `lastQA` context + incrementing `icsSequence` for RFC 5545 `.ics` calendar in-place updates via deterministic `UID`s).
*   **Post-Race Analyzer (`computeMileSplitsFromSamples` + `analyzeRacePerformance`)**: Client-side GPX/TCX parsing extracts interpolated mile splits (`pace`, `netElevationFt`, `elevationGainFt`, `avgHeartRate`), half-by-half pacing strategy (`Negative Split` / `Even Pacing` / `Fast Start`), HR drift, and start GPS coordinates/timestamp. Race-time weather is hydrated client-side via Open-Meteo (`/v1/archive` for dates > 5 days past, `/v1/forecast` for recent/current dates). On demand, `analyzeRacePerformance` passes splits, pacing, weather, and athlete notes to `MODEL_FAST` (`ThinkingLevel.LOW`) for a structured 3-part debrief (`headline`, `wentWell`, `forNextTime`, `nextGoalFocus`), persisted to `historicalJourneys` and forwarded via `profile.previousGoalContext` into `generateMacrocyclePlan` when starting the next Goal.

## 5. Security & Social Logic

### "Fog of War" (Competitor Masking)
To prevent sandbagging and gamification between rival competitors, the app implements a "Fog of War" mask on competitor views.
*   **Competitor View:** Active competitors cannot see each other's live, actual scores, heart rates, or uploaded GPX screenshots. Instead, they see an **Estimated Trajectory** (calculated as a flat `+2.0%` score improvement per week from a baseline seed).
*   **Spectator View (V.I.P.):** Unauthenticated users, visitors, or non-competitors bypass the Fog of War entirely and can view all raw, unfiltered scores and proof screenshots for both athletes.

---
*Last Updated: August 2026*


## 5. Strength Rest Period Modeling vs. Running Interval Recovery

Rest periods serve fundamentally different physiological purposes across Strength Circuits versus Speed/Running Intervals:

### A. Strength & Circuit Sessions (Adaptive 5-Second Increments)
For strength and neuromuscular stability routines, short rest preserves workout density and prevents the "phone distraction trap":
*   **Discrete 5-Second Increments:** All strength rest periods (`restSeconds` and `circuitRestSeconds`) are strictly modeled in 5-second integer increments (10s, 15s, 20s, 25s, 30s, 35s, 40s, 45s, 60s).
*   **Adaptive Inter-Exercise Transition (`restSeconds`):**
    *   *Advanced / High Fitness:* 10s – 15s (elevated heart rate & density).
    *   *Intermediate / Moderate Fitness:* 15s – 25s (balanced recovery and tempo).
    *   *Beginner / Deconditioned:* 25s – 35s (generous setup runway).
*   **Adaptive Inter-Round Recovery Break (`circuitRestSeconds`):**
    *   *Advanced:* 25s – 30s.
    *   *Intermediate:* 35s – 45s.
    *   *Beginner:* 45s – 60s.
*   **Straight-Set Linear Strength (`isCircuit: false`):** 30s, 45s, or 60s.

### B. Speed, Track & Running Interval Sessions (Cardiovascular & Lactate Recovery)
Running interval rest periods are **NEVER clamped** to short circuit numbers. High-velocity running intervals (VO2max track repeats, 400m/800m repeats, tempo intervals, hill sprints) require full physiological recovery to clear blood lactate and drop heart rate into sustainable zones:
*   **Track Repeats & Speed Intervals (e.g. 400m, 800m, Hill Sprints):** 60s to 180s (1:00 to 3:00 minutes) standing or walking/jogging rest.
*   **Cruise / Tempo Intervals:** 60s to 120s (1:00 to 2:00 minutes) active flush.
*   **Cockpit Rendering:** The timer engine formats rest periods >60s dynamically into clean MM:SS clock counters (e.g. `2:00`, `1:30`, `1:00`).

## 6. Structured Interval Logging & Automated Mileage Engine

### A. Discrete Schema (Elimination of Fuzzy Text Parsing)
To eliminate regex parsing fragility, workouts and intervals generated by the AI Coach (`generateWorkoutBlock`, `generateSecondaryWorkout`, `modifySingleWorkout`) output strongly-typed schema properties:
*   `intervalRepCount`: Integer number of work intervals (e.g., 3, 5, 8).
*   `intervalType`: `'time'` or `'distance'`.
*   `intervalWorkValue`: Numeric quantity (e.g., 5 for 5 mins, 400 for 400m, 1.5 for 1.5 miles).
*   `intervalWorkUnit`: `'mins'`, `'seconds'`, `'m'`, `'km'`, `'mi'`.
*   `intervalRestSeconds`: Recovery duration in seconds between repetitions (e.g., 120, 90, 60).
*   `intervalTargetPace`: Single discrete target pace string in `MM:SS` format (e.g., `"7:08"`).

### B. Single Discrete Midpoint Target Pace (Defeating Decision Fatigue)
*   **Core Pillar (Action Over Overanalysis):** Pacing ranges (e.g., `7:00-7:15 /mi`) induce decision anxiety during high-intensity training. The AI Coach calculates and outputs a single target pace integer representing the exact midpoint ($427.5\text{s} \rightarrow 7:08\text{ /mi}$).
*   **Visual Guidance:** The UI surfaces this single target with a `~` prefix and an informational tooltip indicating the standard allowable training window ($\pm 15\text{s}$).

### C. Automated Interval Mileage & Work Volume Calculations
When a user logs a workout or interval session without GPX hardware data, the application calculates total work volume and writes `actualLoggedDistance` directly to Firestore:
*  - **Time-Based Intervals ($N \times T\text{ mins} @ \text{Pace}$)**:
  $$\text{Miles Per Rep} = \frac{\text{Interval Duration (mins)}}{\text{Logged Pace Decimal (mins/mile)}}$$
  $$\text{Total Work Distance} = N \times \text{Miles Per Rep}$$
  *Example*: For $3 \times 5\text{ mins}$ at $7:15\text{ /mi}$ ($7.25\text{ mins/mile}$), total distance is $3 \times \frac{5.0}{7.25} = 2.07\text{ miles}$. The input fields directly capture the runner's pace ($7:15\text{ /mi}$) while preserving the fixed interval duration.
- **Distance-Based Intervals ($N \times D\text{ meters}$)**:
  $$\text{Total Distance} = N \times (D \times 0.000621371)$$
  $$\text{Calculated Pace} = \frac{\text{Average Rep Time (seconds)}}{\text{Rep Distance (miles)}}$$
  *Example*: For $8 \times 400\text{m}$, total distance is $8 \times 0.24855 = 1.99\text{ miles}$. At $1:30$ per $400\text{m}$, the calculated pace is $6:02\text{ /mi}$. By persisting `actualLoggedDistance`, weekly volume bar charts and macrocycle mileage summaries accurately account for all interval and tempo sessions without manual distance conversions.

### D. Elite AI Coach Context Serialization & 2-Week Data Contract
When the AI Coach evaluates previous workout history, the payload is restricted to **the most recent ~14 completed workouts (~2 weeks)** and serialized using pure **ground-truth execution outputs** (eliminating prescribed target pace redundancy):
- **Interval Session Log Format:**
  `- [2026-08-22 | RUN / INTERVALS] "Tempo Repeats" (5 x 1000m): Actual Pace=7:10/mi | Splits=[4:25, 4:28, 4:30, 4:32, 4:35] | Total Dist=4.2 mi | Avg HR=168 BPM (Zone 4) | Effort=RPE 4/5 | Notes: "Strong pacing"`
- **Aerobic / Continuous Run Format:**
  `- [2026-08-20 | RUN / EASY] "Aerobic Base Run" (3.1 mi, 27 mins): Actual Pace=8:42/mi | Avg HR=142 BPM (Zone 2) | Effort=RPE 2/5 | Notes: "Smooth"`
- **Strength / Rest Formats:**
  `- [2026-08-21 | STRENGTH / CIRCUIT] "Core & Lower Body" (3 Rounds, 30 mins): Effort=RPE 3/5 | Notes: "Controlled"`
  `- [2026-08-23 | REST] "Recovery Day": Effort=RPE 1/5`

### E. Aggregate Macro Training Signals (Last 2 Weeks)
Alongside the micro workout log, the client passes lightweight aggregate signals (`trainingMetrics`) to give the coach high-level sports science context without bloating prompt tokens:
1. **Weekly Volume & Time on Feet**: e.g., `Block 1: 14.2 mi (125 mins, 4 runs, 2 strength) | Block 2: 15.8 mi (140 mins, 4 runs, 2 strength) | Progression Rate: +11.2%`.
2. **JIT Consistency & Cadence**: e.g., `100% consistency (High on-schedule) | Completed previous 7 workouts across 8 calendar days`.
3. **Biometric Weight Trend**: e.g., `Weight = 180.0 lbs (Change: -1.2 lbs over 14 days)`.
4. **Gateway & Context Hygiene**: Checkout Gateway override requests are forwarded via `cleanProfile.gatewayOverrideNotes` to `generateWorkoutBlock`. Lifetime `bmiHistory`, `paceHistory`, GPS trackpoint coordinate arrays, and UI DOM states are excluded from callable payloads.

### F. Telemetry & Recovery State Data Integrity
* **Inferred Quick-Complete Effort Zones**: `quickCompleteWorkout` and `toggleStepCheck` infer `effortZone` from `workout.targetRPE` or physiological session type (`1` = rest, `2` = easy/recovery/long, `3` = strength, `4` = speed/tempo/interval/benchmark) rather than defaulting quick completions to Zone 5, and use local timezone `getAppNow` / `formatLocalDateYYYYMMDD` helpers.
* **Auto-Satisfied Rest Day Attribution**: `autoSatisfyMissedRestDays` automatically reconciles uncompleted Rest Days across multi-day training gaps (`gapDays >= 2`) before rendering Today's Flow, committing `completed: true`, chronological `dateExecuted`, `actualActivityType: 'rest'`, `effortZone: 1`, and `autoCompletedRest: true` in a Firestore batch write.
* **Dynamic Block Reordering Guardrails (`schedule.js`)**: `computeSwapPlan` operates over dynamic `minDay..maxDay` sequence bounds, locks completed days, prevents empty hole days when combining workouts onto multi-workout days, prevents illegal `Rest + Workout` stacks on the same day, and evaluates adjacent days with `isHardIntensityWorkout` (`Z-4+`, speed/benchmark/tempo/interval) to surface recovery warnings.
* **Structured Race Activity, GPX First-Distance Trimming & Samsung Health Calibration (`gpx-parser.js`, `journey.js`, `pace-volume.js`, `phase-generation.js`)**: Official races are persisted as first-class `type: 'race'` (`isRaceDay: true`, `isBenchmark: true`) documents in `history` and classified under `runTypes`. `parseGPX` calibrates cumulative trackpoint distance/time against watch `<exerciseinfo>` metadata when present (capturing pre-GPS-lock start seconds and watch-reported distance/elevation) and linearly interpolates exact crossing stats at standard race distances (`5000m`, `10000m`, `21097.5m`, `42195m`) when a GPX recording overshoots the finish line. `calculateJourneyAccomplishmentStats` computes `strongBlocks85Count` (`score >= 85`) and `jitTimelineItems` for the Journey Summary's JIT Rhythm visualization, and `startVictoryLapBlock` tracks selectable `1–3` week recovery laps (`victoryLapCurrentWeek` / `victoryLapTotalWeeks`) while passing `daysSinceRace` (`getDaysSinceRaceCompleted`) into `generateWorkoutBlock` so Victory Laps automatically adapt across `0–6d` (fresh post-race recovery), `7–13d` (mid-recovery transition), and `14+d` (post-break Return-to-Rhythm ease-back).
* **Goal (`journeyId`) Linking & Continuous Athlete State (`onboarding.js`, `phase-generation.js`, `activity-modal.js`, `journey.js`, `pace-volume.js`)**: Each training goal/journey is assigned a unique `currentJourneyId` (`j_YYYYMMDD_xxxxx` for Goals; `open_YYYYMMDD_xxxxx` for Open Flow) stored on `users/{uid}`, archived onto `historicalJourneys[]` (alongside its `paceHistory` snapshot — skipped when transitioning out of Open Flow to avoid Trophy Case clutter), and stamped as `journeyId` on every generated workout, secondary/external activity, and logged race in `active_phase/` and `history/`. Starting a next goal appends to (never wipes) athlete-level `bmiHistory`, preserves athlete-level `whyMotivation`, `secondaryGoal`, and `recurringAnchors[]`, updates `startingWeight`/`journeyDescription`/`currentEstimated5k`, clears stale root race-week/victory-lap state, and forwards recent `history` + `previousGoalContext` into Week 1 `generateWorkoutBlock`. Legacy pre-ID workouts remain supported via `dateExecuted >= journeyStartDate` fallback.
* **Phase 2 Adaptive Training, Athlete-Level Goals & Open Flow Endpoints (`functions/index.js`, `activity-modal.js`, `schedule.js`, `phase-generation.js`, `onboarding.js`, `workouts.js`)**:
  * **`evaluateExternalActivityImpact`**: Evaluates an athlete's completed external activity (duration, distance, effortZone 1–5, HR, notes) against full `buildEliteCoachPayload` context, today's uncompleted workouts, and later uncompleted Flow slots, returning a user-confirmed structured verdict (`keep_as_is`, `reduce_today`, `satisfy_today`, or `rebalance_later_jit` with optional later-day swap/soften). Full athlete context (`secondaryGoal`, `equipmentList`, `chronicLimitations`, `acuteInjuries`, `surroundingWorkouts`, `recentHistory`) is likewise forwarded into `modifySingleWorkout` and `generateSecondaryWorkout`.
  * **Ongoing Secondary Goal (`users/{uid}.secondaryGoal`)**: Athlete-level persistent focus gated to `intermediate` and `advanced` runners, injected into `cleanProfile.secondaryGoal` across `generateWorkoutBlock`, `generateMacrocyclePlan`, `refreshNutritionOnly`, `modifySingleWorkout`, and `generateSecondaryWorkout` with block-balancing directives (primary-specific, secondary-specific, and occasional crossover sessions) and automatic 10–14 day pre-race plyometric tapering.
  * **Recurring Weekly Anchors (`users/{uid}.recurringAnchors[]`)**: Up to 4 standing weekly commitments storing `weekday`, `title`, `type`, `estimatedDurationMins`, `expectedEffortZone`, `impactProfile`, `defaultDistance`, `notes`, and `active` season pause switch. `projectAnchorsForBlock(anchors, startDate, blockLengthDays, skippedIds)` maps checked anchors dynamically onto exact `sequenceOrder` slots relative to `blockStartDate` (respecting 1-block skip checkboxes in Checkout Gateway and Regenerate modals). `generateWorkoutBlock` schedules safely around anchor fatigue and deterministically guarantees every checked anchor is stamped with `isRecurringAnchor: true`, `anchorId`, and `anchorWeekday` (with `broadType` supporting `'mobility'` alongside `'cardio'`, `'strength'`, and `'rest'`).
  * **Date-Based Non-Race Goals & `proposeWeightGoals`**: `generateMacrocyclePlan` computes exact `totalWeeks` from `targetDate` for *any* goal with a target date (not solely `race`), while `timeline.js` and `race-week.js` gate Race Week Hub and Race Results strictly to `primaryGoal === 'race'`. `proposeWeightGoals` calculates 4 medically safe target weight tiers (`Gentle`, `Steady`, `Ambitious`, `Peak Focus`) with deterministic BMI `18.5` floor clamping (`minHealthyWeight = ceil(18.5 * h^2 / 703)`) and weight-class weekly loss ceilings (`>=250 lbs`: `3.0 lb/wk`, `180–249 lbs`: `1.8 lb/wk`, `<180 lbs`: `1.0 lb/wk`).
  * **Open Flow Mode (`journeyStatus: 'open_flow'`, `primaryGoal: 'open_flow'`)**: Available both from initial onboarding Step 1 (bypassing `generateMacrocyclePlan`) and post-goal via `enterOpenFlow()` / `generateOpenFlowBlock()`. Anchors weekly block generation (`generateWorkoutBlock`) and coaching Q&A (`askCoach`) directly to the athlete's written broad Open Flow goal (`journeyTitle` / `journeyDescription`) alongside `whyMotivation`, uses the exact `active_phase/` ➔ `history/` workflow (`isOpenFlow: true`), returns `false` from `isFinalJourneyBlockComplete()`, tracks `openFlowBlocksCompleted`, accepts optional 1-tap weekly steering (`balanced`, `secondary_goal`, `running_base`, `light_easy`), and feeds the athlete's real off-season `history/` cleanly into any future Race or Milestone Goal.
  * **Safe Post-Completion Optional Energy Stack (`workouts.js`)**: Never shown before completing today's workout. Only after checking off a single non-rest workout following a real multi-day pause (`computePreTodayPauseGapDays >= 2`, ignoring `autoCompletedRest` entries), `findSafeEnergyStackCandidate` checks for an upcoming low/moderate complementary session (e.g., Strength/Mobility after Low/Moderate Cardio, or Easy/Walk/Mobility after Strength—strictly excluding back-to-back runs and all `Z-4+` hard sessions) and surfaces a 1-tap `pullComplementaryWorkoutToToday` chip.
* **Phase 3: 2-Tier Coach Memory, Option B Hybrid Injury Tracking (`1–5` Recovery Scale) & Always-On Coach (`functions/index.js`, `public/js/coach-memory.js`)**:
  * **2-Tier Persistent Schema (`users/{uid}.coachMemory`)**: Lives on the Athlete Profile root document (persists across Goals & Open Flow; never wiped on `restartJourney()`). Programmatically capped client-side (`getNormalizedCoachMemory`) and server-side (`sanitizeCoachMemory`):
    * **Tier 1 — Active Working Memory**: `activeIssues[]` (max 3 entries storing `id`, `area`, `recoveryRating` `1–4`, `lowestRating`, `notes`, `firstLogged`, `lastCheckedIn`, `occurrences`, and last-5 `ratingHistory[]`), `recentFocus` (`<=240` chars), and `durableProfile` (`bodyHistory`, `fuelAndRecovery`, `trainingIdentity`, `gearAndEnvironment`, each `<=220` chars rewritten in place). Automatically seeds once from legacy `acuteInjuries`, `chronicLimitations`, `userBaselineNotes`, `dietaryPreferences`, and `equipmentList` without data loss.
    * **Tier 2 — Monthly Training Ledger (`monthlySummaries[]`)**: Zero-cron lazy rollup triggered when `computePendingMonthlyRollup()` detects a prior calendar month (`YYYY-MM`) with `>=2` completed non-rest workouts not yet summarized, piggybacking on `generateWorkoutBlock` or `askCoach` via `generateLazyMonthlySummary` (`MODEL_FAST`, `ThinkingLevel.MINIMAL`, `<=160` char qualitative digest). All months remain persisted forever in Firestore for athlete reflection and `Copy Athlete Brief`. To keep workout prescription purely goal-focused and free of old historical noise, `formatCoachMemoryPromptBlock(profile, { includeMonthlyLedger })` defaults to `false` (Tier 1 active constraints + last 14 days only) across `generateWorkoutBlock`, `generateMacrocyclePlan`, `modifySingleWorkout`, `generateSecondaryWorkout`, `evaluateExternalActivityImpact`, `generateRaceWeekPlaybook`, and `refineRaceWeekPlaybook`, and injects `monthlySummaries.slice(-12)` strictly inside `askCoach`.
  * **Option B Hybrid Injury Capture & `1–5` Recovery Lifecycle**: Explicit 1-tap logging in My Notebook (`openLogIssueModal`) and a collapsed optional `🩹 Feeling a tweak?` control in the Workout Log drawer require zero AI guessing on plain logs. Where AI already executes (`askCoach`, `modifySingleWorkout`, `submitEmergencyAdaptation`), Coach returns an optional `suggestedIssueTrack` rendered as a user-confirmed 1-tap pill/toast—never silently mutating `activeIssues`. Rating `5` (`Feels 100%`) auto-clears the issue, silently pruning brief mild soreness (`duration < 7d && lowestRating >= 4 && occurrences < 2`) and graduating longer/notable/recurring issues into `durableProfile.bodyHistory`. Proactive Home check-in banners (`renderHomeInjuryCheckInBanner`) fire at `>=3d` (`1–3/5`) or `>=5d` (`4/5`) under the strict 1-Banner Launch Budget (`Race Day > Injury Check-In > Race Week Entry > Weight > Mindset`).
  * **New Cloud Functions (`askCoach` & `distillCoachNotebookImport`) + Gemini Context Bridge**: `askCoach` returns `{ answer, suggestedIssueTrack, suggestedMemoryUpdate, suggestedPlanPatch, newMonthlySummary }` with 1-tap client application (`applyCoachPlanPatch` supporting `modify_today`, `swap_days`, `convert_today_recovery`). `distillCoachNotebookImport` filters pasted external Gemini chats into a user-checked preview diff (`applyImportedNotebookSelection`), complemented by deterministic 1-tap Markdown export (`buildAthleteBriefMarkdown` / `copyAthleteBriefToClipboard`).

## 7. Strength Workout Schemas, Anatomical Naming & Guide Lifecycle Contract

### A. Anatomical Naming Directive (Zero Boilerplate)
To prevent visual clutter and redundant text on workout cards:
*   **Anatomical Focus Titles:** Strength workouts generated by the AI Coach (`generateWorkoutBlock`) set `workoutTitle` strictly to the anatomical target or physiological focus (e.g., `"Full Body"`, `"Core & Lower Body"`, `"Posterior Chain & Glutes"`, `"Upper Body Push/Pull"`, `"Hips & Ankle Stability"`).
*   **Elimination of Filler Words:** The words `"Strength"`, `"Workout"`, `"Circuit"`, `"Routine"`, and isolated letter identifiers (e.g., `"Guide A"`) are forbidden in `workoutTitle`.
*   **Backend Sanitization:** If Gemini outputs a title containing legacy filler words, the backend normalizer `sanitizeStrengthWorkoutTitle` strips them automatically before writing to Firestore.

### B. Rigid Schema-Driven Linking & Sanitizer Contract
Strength workouts are linked to strength guides strictly via structured properties, eliminating fuzzy regex parsing:
*   `strengthGuideReference`: Matches the exact `id` of a guide in `users/{userId}.currentStrengthGuides` (`"A"`, `"B"`, or `"C"`).
*   `isCircuit`: Boolean property (`true` for circuit routines, `false` for linear sets/reps).
*   `circuitRounds`: Integer count of rounds (e.g., `3`) for circuit workouts.
*   **Sanitization Scope Contract & Rest Floors**: `sanitizeStrengthGuides(guides, profile)` assigns unique sequential fallback IDs (`"A"`, `"B"`, `"C"`, …), preserves optional guide-level `isCircuit`/`circuitRounds`, and enforces fitness-level minimum recovery floors (`Beginner`: min `20s`/`40s`, default `25s`/`45s`; `Intermediate`: min `15s`/`25s`, default `15s`/`30s`; `Advanced`: min `10s`/`20s`, default `10s`/`25s`; linear `sets > 1`: min `30s`, default `45s`) in 5-second increments so `0` or `5s` outputs never leak into the cockpit.
*   **Duration-to-Volume Calibration & Exercise Floors (`buildWorkoutVolumeRubric`, `sanitizeInlineWorkout`)**: Across `generateWorkoutBlock`, `modifySingleWorkout`, `generateSecondaryWorkout`, `askCoach`, and `generateStrengthGuidesOnly`, `desiredWorkoutLength` is treated as a **target session window (~80–100%)** on standard training days rather than merely a ceiling, paired with `profile.strengthType` (`runner_specific` vs `full_body`, forwarded via `buildEliteCoachPayload`) and explicit minimum strength/mobility exercise counts (`<=25m`: `4–5`, `26–39m`: `5–6`, `40–55m`: `6–7`, `56m+`: `7–8` exercises + `prep`/`cool`). Inline replacement endpoints (`modifySingleWorkout`, `generateSecondaryWorkout`, `askCoach`, `evaluateExternalActivityImpact`) run through `sanitizeInlineWorkout` / `sanitizeInlineActivities` (preserving running interval rest 60–180s unclamped while enforcing strength rest floors, top-level `isCircuit`/`circuitRounds`, `targetRPE`, and explicit `strengthGuideReference: null`).
*   **Linear vs. Circuit Integrity & Expansion Guarantee**: `generateWorkoutBlock` respects explicit `isCircuit: false` linear workouts (inferring from `sets > 1` when unset instead of forcing `true`), injects a guaranteed `type: "work"` guide placeholder if omitted, and `workouts.js` includes a defensive fallback that expands linked `strengthGuideReference` exercises between `prep` and `cool` even on legacy/incomplete docs. Client replacements (`submitSingleWorkoutModification`, `applyCoachPlanPatch`, `applyExternalActivityRecommendation`) write clean documents without stale field bleed and reset cached cockpit progress (`clearCockpitProgress`).
*   **Frontend Presentation:**
    *   **Circuit Workouts:** The card title displays the clean anatomical focus (`Full Body`), and the subtitle renders `• Circuit • 3 Rounds`.
    *   **Linear Workouts:** The card title displays the focus (`Posterior Chain`), and the subtitle renders `• Strength Guide A`.

### C. Strength Guide Storage & Replacement Lifecycle
*   **Generation & Storage:** Tailored strength guides are generated alongside workouts during onboarding, phase advancement, or plan modifications and persisted to `users/{userId}.currentStrengthGuides` in Firestore.
*   **Weekly / Phase Adaptation:** When advancing to a new training block, fresh strength guides overwrite the old routines on the user profile, ensuring exercises evolve with phase demands.
*   **Client Synchronization:** The client loads `currentStrengthGuides` into memory upon authentication, powering the Strength Tab (`tab-strength`), Up-Next card subtitle rendering, and the interactive workout logging checklist.


