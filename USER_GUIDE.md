# YourFlow: Dynamic & Adaptive Training Engine
## User Guide & Core Feature Reference

Welcome to **YourFlow** (v3.7), an elite, cloud-synchronized, autonomous coaching application built specifically for athletes and busy individuals who want to build sustainable, healthy habits and achieve ambitious fitness targets—without the friction, overanalysis, or calendar guilt of traditional training apps.

---

## 1. Core Philosophy & Product Pillars

YourFlow is built around four human-centered product pillars designed to support executive function, reduce cognitive load, and make physical consistency natural and rewarding:

### 🎯 Pillar 1: Action Over Overanalysis (Cognitive Relief)
* **The Challenge**: Decision fatigue and information overload often cause people to overanalyze, freeze, or get stuck before even starting.
* **The Solution**: YourFlow eliminates choice paralysis. The **Up-Next Action Card** presents a single, distilled daily cockpit with exactly what you need to act right now—session focus, exact duration, movement preparation, hydration guidance, and an effort-matched meal suggestion. No scrolling through menus or questioning what to do today.

### ⚡ Pillar 2: Frictionless Initiation (ADHD-Friendly Design)
* **The Challenge**: Individuals with ADHD or busy, fragmented schedules frequently experience task initiation paralysis, struggle with time perception ("How long will this actually take?"), or feel overwhelmed by complex setups.
* **The Solution**: Time expectations and required equipment are stated explicitly upfront. Initiation barriers are reduced to zero-friction entry points—including a **Big Checkmark Box** for single-click session logging—providing absolute clarity so you can jump in without hesitation or dread.

### 🛡️ Pillar 3: Guilt-Free Habit Continuity (Sequential Flow Progression)
* **The Challenge**: Traditional calendar-grid apps penalize missed days with red marks, broken streaks, and schedule guilt, triggering all-or-nothing thinking where a missed session leads to quitting altogether.
* **The Solution**: YourFlow organizes training into a clean four-level hierarchy—**Goal → Phase → Flow → Activity**—treating your **Flow** (7 activities at a time) as a continuous line rather than a rigid calendar. If life, work, or fatigue forces a pause, your training picks up cleanly at your next **Activity**—with zero penalties, zero guilt, and zero broken streak shaming.

### 🌿 Pillar 4: Holistic & Empathetic Daily Support
* **The Challenge**: Standard training plans treat workout execution in isolation, ignoring an athlete's daily recovery state, fueling needs, or physical fatigue signals.
* **The Solution**: YourFlow supports the whole human. Every session is paired with real-time Rate of Perceived Exertion (RPE) empathy feedback, pre-workout readiness checks, movement mobility tips, and daily nutrition strategies (Rest, Light, or Hard day fueling) tailored specifically to the effort level of your active session.

---

## Table of Contents
1. [Core Philosophy & Product Pillars](#1-core-philosophy--product-pillars)
2. [Onboarding & Medical Shield](#2-onboarding--medical-shield)
3. [App Views & Page Breakdown](#3-app-views--page-breakdown)
   - [Dashboard View (`tab-home`)](#31-dashboard-view-tab-home)
   - [Training Journey & Timeline (`tab-journey`)](#32-training-journey--timeline-tab-journey)
   - [Analytics & Dynamic Pace Blueprint (`tab-analytics`)](#33-analytics--dynamic-pace-blueprint-tab-analytics)
   - [Strength & Equipment Matrix (`tab-strength`)](#34-strength--equipment-matrix-tab-strength)
   - [Active Flow (`tab-checklist`)](#35-active-flow-tab-checklist)
   - [Always-On Coach & My Notebook (`tab-coach`)](#36-always-on-coach--my-notebook-tab-coach)
   - [Challenge Hub & Fog of War (`tab-turkey-trot`)](#37-challenge-hub--fog-of-war-tab-turkey-trot)
4. [Core Workflows & Operating Instructions](#4-core-workflows--operating-instructions)
   - [Logging a Workout (Quick Checkmark vs. Gatekeeper Modal)](#logging-a-workout-quick-checkmark-vs-gatekeeper-modal)
   - [Active Workout Timer Modal](#active-workout-timer-modal)
   - [Recording Advanced Rep Splits](#recording-advanced-rep-splits)
   - [Benchmark Runs & 70/30 EMA Pace Recalibration](#benchmark-runs--7030-ema-pace-recalibration)
   - [Importing GPX Activity Files](#importing-gpx-activity-files)
   - [Swapping, Reordering, and Rest Days](#swapping-reordering-and-rest-days)
   - [Weight Tracking & Trend Analysis](#weight-tracking--trend-analysis)
5. [Glossary & Technical Definitions](#5-glossary--technical-definitions)

---

## 2. Onboarding & Medical Shield

When launching YourFlow for the first time (or initializing a new profile), you pass through a multi-step intake pipeline:

### 2.1 Medical Disclaimer Enforcement
Because cardiovascular and run training involve significant physical impact and exertion, the application strictly requires explicit acknowledgment of the **Medical Shield Notice**:
> *You are strictly, personally responsible for your own training decisions and physical exertion limits. YourFlow is an automated reference tool, not a medical professional. Consult your physician before beginning any athletic program.*

### 2.2 Multi-Step Intake Parameters
The intake collects enduring Athlete Profile metrics alongside your chosen training mode:
* **Profile ID**: Unique handle (e.g., `Bkas724`) used for multi-device Firestore sync.
* **Athlete Why**: Your enduring personal motivation that stays on your Athlete Profile across every Goal and Open Flow.
* **Three Goal Modes**:
  1. **Health / General Fitness**: Build healthy habits, lose weight, or prep for an **optional Target Milestone Date** (e.g., Wedding, Vacation, Season Start). Includes a **4-Tier AI Target Weight Calculator (`Propose`)** that evaluates your body metrics, fitness level, schedule, and target date to suggest 4 medically safe tiers (`Gentle`, `Steady`, `Ambitious`, `Peak Focus`) respecting BMI `18.5` floors and weight-class weekly caps.
  2. **Distance / Race Goal**: Structured multi-phase preparation toward a specific race distance, date, and target pace (with 4-tier AI Pace Proposals and automatic Race Week Hub).
  3. **Open Flow (No Deadline)**: Flexible rolling 7-day blocks right from Day 1 (or seamlessly after any Goal / Victory Lap) with no multi-phase roadmap or countdown deadline—anchored directly to a user-written broad goal (e.g., *"Get healthy, lose weight, move 5 days a week"*), Athlete Why, fitness level, weekly schedule, equipment, Ongoing Secondary Goal, and Scheduled Activities.
* **Desired Workout Duration & Weekly Cadence**: Preferred days/week and minutes/session (e.g., 4 days/week, 45 minutes).
* **Hardware & Equipment Inventory**: Available cross-training tools (Treadmill, Dumbbells, Pull-up Bar, Bicycle).

### 2.3 Progressive Goal Review & Background Week 1 Pre-Buffering
The moment you tap **Build My Plan** (or **Launch Open Flow**), YourFlow opens a compact, zero-scroll mobile-first **Progressive Review Screen** immediately with zero blocking loader wall:
* **Instant Compact Fact Bar**: Displays your goal title & horizon pill, inline target chips (starting ➔ target pace and/or weight), and a single-line weekly cadence summary (`days/wk · mins · strength focus`) at `t = 0s` while Coach runs in the background.
* **Horizontal Snap-Carousel Phases & Focus Habits**: For **Distance / Race** and **Health / Milestone** goals, pulsing horizontal phase skeletons swap in-place into a touch-friendly horizontal scroll-snap carousel (peeking the next/previous card at the edges and snapping flush on the first and last cards, with clickable indicator dots) alongside your **Focus Habits**—all fitting comfortably on a mobile screen without vertical scrolling while Week 1 workouts, strength guides, and fueling insights pre-buffer automatically in the background. Tapping **Start Your Flow** enters Home immediately once ready—or smoothly finishes buffering if you tap early.
* **Open Flow (No Deadline)**: Displays your compact fact bar and three Open Flow highlights while crafting your first rolling Flow and transitions straight into Home as soon as it lands.

---

## 3. App Views & Page Breakdown

The application navigation uses a minimalist **4-icon bar** (**Home** `fa-house`, **Plan** `fa-list-check`, **Coach** `fa-hexagon-nodes-bolt`, **Progress** `fa-chart-line`) with subtle active indicator pills—dynamically expanding to **5 icons** with a centered glowing amber **Race Week Hub** circle (`fa-flag-checkered`) during the final `0–10` days before Race Day. **Plan** opens directly on your **Active Flow** with a tappable **Phase / Roadmap** header card above it (opening your macrocycle, Why, Secondary Goal, and Weekly Anchors) and a compact **`Guides`** button for Strength routines:

### 3.1 Dashboard View (`tab-home`)
**Goal**: Serve as your primary daily cockpit—giving you immediate clarity on today's single focus without overanalysis.

* **Mindset Kick (Motivational Popup)**: A floating mindset banner delivering punchy, funny, anti-excuse sayings (e.g., *"You can suck, but you can't skip."*, *"I wonder what would happen if you worked out today."*). Automatically surfaces once per week using a non-repeating shuffle rotation, equipped with a 🎲 roll button to cycle sayings on demand and a 1-tap dismiss.
* **Today's Activity Card**: Displays the immediate activity queued by your active **Flow**, highlighting a pulsing **`🔥 Prep`** cue pill, target pace, exact duration, Zone badge, a subtle tap chevron (`›`) next to the workout title to launch the guided workout modal, a dynamic **Prescription Subtitle** (e.g. `5x 800m • Target ~7:15/mi`, `4.5 Miles • Target ~8:15/mi`, or `Circuit • 3 Rounds`), and a compact 2-action footer bar (**`Modify`**—opening the unified sheet for *Take Recovery Day* / *Pull Next Workout*, *Skip This Week*, *Ask Coach*, and *Swap Day*—and **`+ Other`** for logging an unplanned activity).
* **Smart Recovery Day Continuity & Optional Energy Stack**: Explicit Recovery Days clearly indicate a rest/recovery day. If 2+ calendar days elapse since your last logged activity and your next scheduled slot is an uncompleted Recovery Day, the engine silently marks that Recovery Day complete and opens Home directly on your next active workout. Even if you mark a Recovery Day today and later feel good to train, a 1-tap **`Feeling fresh? Start Next Workout Today`** button unlocks the next session without penalties. After returning from a 2+ day pause and **checking off your first workout**, if a safely complementary uncompleted session exists later in the Flow (e.g., Strength or Mobility after a low/moderate Run—never a second run or Z-4+ effort), a zero-pressure **Optional Energy Stack** chip offers a 1-tap **`Pull to Today`** option.
* **Big Checkmark Box (Quick Complete)**: A single-click completion button located right on the action card. Because the card header provides full prescriptive context upfront, clicking this box logs the workout using the coach's target default metrics and appropriate inferred Effort Zone (`targetRPE` / workout-type zone) instantly with **zero typing** and zero friction.
* **Ephemeral Weight Check-in, Proactive Injury Check-In & 1-Banner Launch Budget**: Launch banners follow a strict 1-Banner Launch Budget priority (**Race Day Live Checklist > Injury Check-In > Race Week Entry > Weight Check-in > Weekly Mindset Kick**) so alerts never stack. When an active tweak in **Coach ➔ My Notebook** reaches 3 days (`1–3/5`) or 5 days (`4/5`) since last update, Home surfaces a calm 1-tap `1–5` check-in banner (with an instant **"Ask Coach to Adapt Today"** shortcut if rated `1–2/5`). When enabled and >2 days since your last weight log, the weight check-in dissolves gently after 9 seconds without guilt.
* **Daily Fuel & Health Insights Card**: Located solely on Home (removed duplicate from Analytics) to provide seamless movement preparation cues, hydration targets, and nutrition strategies (`Rest`, `Light`, `Hard`) that **automatically match today's active session intensity** with a clear `Matched` badge—plus a compact gear icon (`⚙️`) opening the dedicated **Fueling & Meal Preferences** mini-modal (*Prescriptive Meals* toggle, allergies/preferences, and 1-tap **`Save & Refresh Meals`**).
* **Inline Gatekeeper Form & Morphing Station**: An interactive inline logging drawer for entering precise custom paces, split times, RPE scores, heart rate, or notes. When expanded, the top action station cleanly morphs into **Submit** and **Cancel** buttons, eliminating clutter and preserving screen space. An ergonomic full-width **Submit Workout Metrics** action bar is also anchored at the bottom of the drawer for easy one-handed mobile logging.
* **Header Profile Menu, State-Aware Title & Quiet Sync Indicator**: Athlete ID, Edit Profile, App Tour, and Sign Out live inside a single top-right Profile Menu (`fa-user-gear`) stacked cleanly above the compact Flow Consistency badge, while the Sync Badge stays hidden when healthy and only surfaces for `Syncing...`, `Offline`, `Timeout`, `Error`, or `Onboarding`. The Home header dynamically reflects your active mode (`[Goal Title]` during active goals, **`Victory Lap`** during recovery laps, **`Open Flow`** in goal-free mode, or **`Goal Complete`** upon graduation) with a tap-to-expand 1-line **Athlete Why** directly beneath—and displays a full-width **`Start New Goal`** CTA directly below the header during Victory Lap and Goal Complete (disappearing cleanly once in an Active Goal or Open Flow).

### 3.2 Training Journey & Timeline (`tab-journey`)
**Goal**: Provide clear, distraction-free visibility into your overall macrocycle progress and active stage focus without cognitive overload.

* **Header Controls**: Quick controls including an inline **Simple View Toggle Pill** (`[☐ Simple]`), **`Refresh Phases`** button (hidden in Open Flow / Victory Lap), and remaining horizon countdown.
* **Inline Goal Target Date & Collapsible Training Setup**: Edit your Goal **Target Date** directly inside the Active Goal card, and expand the compact **Training Setup** card anytime to adjust *Days/Week*, *Minutes/Workout*, *Strength Focus*, and *Available Equipment* right where your plan lives.
* **Proportional Phase Progression Pills Track**: Full-width visual track across the top with pill widths scaled proportionally to each phase's duration in weeks, optimized for mobile screens using phase numbers:
  * **Completed Stages**: Solid green pills with a leading checkmark (`✓ 1`).
  * **Active Stage**: Indigo-outlined pill with an internal green progress fill measuring active phase activities completed out of total expected phase activities ($W \times 7$), labeled with the active stage number (`2`).
  * **Upcoming Stages**: Clean slate outline pills labeled with stage numbers (`3`).
  * **End-of-Track Milestone Icon**: Displays a **Checkered Race Flag (`🏁`)** strictly for Race Goals and a clean **Target Icon (`🎯`)** for dated Non-Race Health/Milestone Goals (never hijacking Race Week Hub or prompting for Race Results).
* **Stage Spotlight Card / Victory Lap / Open Flow Home Base**: For time-bound Goals, displays the active/selected stage and strategic focus description (plus a **`Start a New Goal`** quick action on the Plan tab so you never have to dig into Settings). During a **Victory Lap**, replaces the finished goal's phase track with a clean **Victory Lap** card featuring 1-tap **`🎯 Start Next Goal`**, **`♾️ Switch to Open Flow`**, and **`View Goal Summary`** actions. In **Open Flow Mode**, replaces the multi-phase track with a calm **Open Flow Home Base** card summarizing your rolling Flow count, weekly cadence (`days/wk` & `mins/day`), active Secondary Goal, Weekly Anchors, and a 1-tap **`🎯 Start a New Goal`** CTA.
* **Athlete Why & Active Goal Card**: Inline-editable **Athlete Why** (persists across goals) and **Goal Title** directly on the Plan tab so athletes can refine their motivation on the fly without opening settings modals.
* **Ongoing Secondary Goal Card *(Intermediate & Advanced Only)***: Persists on your Athlete Profile across goals with a 1-tap ON/OFF toggle and presets (e.g., *Vertical Jump / Explosive Power*, *Upper-Body Strength*, *Mobility & Injury Resilience*, *Lean Body Composition*, or *Custom*). Coach balances primary-focused, secondary-focused, and occasional crossover workouts across each Flow while automatically tapering plyometric load 10–14 days before Race Day.
* **Scheduled Activities (Recurring Weekly Anchors)**: Add up to 4 standing weekly commitments (e.g., *Wednesday Volleyball*, *Saturday Run Club*) with Weekday, Activity Type, Estimated Duration, Expected Effort Zone (`Z-1`–`Z-5`), Impact Profile, and a 1-tap **Season Pause** switch. Before generating or regenerating any Flow, active anchors appear with checked boxes so you can **uncheck any anchor for just that single week** in 1 click without changing your standing profile.

### 3.3 Analytics & Dynamic Pace Blueprint (`tab-analytics`)
**Goal**: Track physiological adaptation, baseline pacing zones, and body metrics.

* **Pace & Volume Performance Card**:
  * **5-Week Focus Window**: Main dashboard chart defaults to a clean 5-week view of weekly mileage bars and estimated race pace trend lines.
  * **Full Journey Modal**: Click the `<i class="fa-solid fa-expand"></i> Full Journey` button to expand a full-screen macrocycle view spanning Week 1 to Race Day.
  * **Interactive Pace Attribution**: Tap the **Pace Est.** pill to open the *Pace Calculation Breakdown* modal, displaying the exact HR/velocity inputs, interval work-to-rest density, workout names, and the **Best 2 of 5 Capability Index** (40% rule) isolating key benchmark sessions while preserving guilt-free aerobic recovery logs.
  * **Key Shorthand Metrics**: Displays *Starting Baseline*, *Target Pace*, *Total Miles*, and *Pace Est.*
* **Dynamic Pace Blueprint Card**: Displays your active VDOT score and calculated target training zones:
  * **Easy / Recovery Pace** (e.g., 9:15 - 9:45 min/mi)
  * **Threshold / Tempo Pace** (e.g., 7:40 min/mi)
  * **Interval Pace** (e.g., 6:50 min/mi)
  * **Repetition Pace** (e.g., 6:15 min/mi)
* **Weight & Biometrics Dashboard**: Interactive logger, 1-tap **`History`** button, inline **`Edit Target`** weight control (with BMI `18.5` safety floor), and 7-day moving average chart tracking weight trends over time. The main chart isolates data to the **active phase** with phase-specific targets and entry baselines, with an expandable **Full Journey** modal to visualize the complete multi-phase trajectory.

### 3.4 Strength & Equipment Matrix (`tab-strength`) & Race Week Hub (`tab-race-week`)
**Goal**: Supplement running with targeted, equipment-aware strength routines during build phases, and morph seamlessly into an organized **Race Week Hub** during the final 10 days before a target race.

* **Hardware Filter Toggles**: Quickly toggle your active equipment availability (Dumbbells, Pull-up Bar, Treadmill, Bike).
* **Dynamic Strength Guides**: Exercise cards filtered to display only routines executable with your available gear.
* **Race Week Hub (`tab-race-week`, active `0–10` days before Race Day)**: Automatically expands the 4-icon navigation bar to **5 icons** (`+ fa-flag-checkered`) during Race Week Taper, with a quick link to Strength Guides inside Plan anytime. Includes:
  * **Live Weather & Gear Checklist**: Enter your race Zip Code/City and Start Time to fetch hourly race-morning weather and generate weather-matched clothing, hydration, and shoe traction checklists. Includes automatic **Weather Shift Alerts** if the forecast changes sharply within 72 hours.
  * **3 Zero-Duplication Playbook Tabs**:
    1. **Game Plan**: A responsive 4-column countdown table (`Days Out` | `Activity` | `Fuel & Fluids` | `Recovery & Prep`) with inline `[Time]` pills, auto-hiding past days (with an optional toggle), a compact 3-chip Fueling Guardrails strip, and the **Race-Morning Hour-by-Hour** timeline directly beneath.
    2. **Gear & Pack**: Weather-matched dressing rule headline plus interactive persistent checkboxes.
    3. **Course & Pacing**: Upload a course **`.gpx`** file (recommended — computes exact elevation gain/loss via GPX or DEM lookup, grade, sharp turns, compass wind-exposure headings, and renders an interactive elevation chart) or a map screenshot fallback. Pacing automatically adapts to **Terrain-Based Pacing** on hilly/rolling courses, **Execution Phase Pacing** (4–5 fueling & rhythm blocks) on flat Half/Full Marathons (`> 8 mi`), or **Mile-by-Mile Splits** on flat 5K–10K races. Race-morning weather cards adapt to your distance (`Start / +30m / +1h` for 5K–10K, expanding through `+3h` / `+4h` for Half/Full Marathons).
  * **Living Playbook Refinement**: Ask Coach questions or upload an image at the bottom of the Hub to update individual playbook sections in place (with `"New"` tab pills and optional 1-tap activity syncing to your Active Flow)—no messy scrolling chat logs.
  * **Calendar Sync (`.ics` & Google Calendar)**: Export all Race Week milestones and Race-Morning clock steps into Apple/Google/Outlook Calendar; re-exporting after a weather update updates existing calendar appointments in place via stable `UID`s and incrementing `SEQUENCE` numbers.
* **Race-Day Live Checklist (`tab-home`)**: On Race Day, an interactive clock-timed checklist appears directly on the Home tab—highlighting your active time-window task (`NOW`), keeping earlier unchecked tasks visible (`Still To Do`), and displaying a 1-line mile pacing cheat-sheet.
* **Race Results, Goal Summary & Coach Race Debrief**: When Race Day arrives or passes without a logged race, Home surfaces a guilt-free **Race Results** prompt (`Log Race Results`, `Skip Race`, or `Reschedule`). The streamlined **Race Results** modal pre-fills your race distance and date (all editable for slightly long/short courses), computes live pace from your finish time (`HH:MM:SS`), and supports 1-tap **GPX/TCX Auto-Fill**—including Samsung Health `<exerciseinfo>` calibration, mile-by-mile split/elevation/HR extraction, and automatic **First-Distance Trimming** (e.g., trimming a `3.14 mi` watch recording down to your exact first `5K / 3.11 mi` with a 1-click toggle back to full GPX). Submitting stores a first-class `race` activity in history and launches the redesigned **Goal Complete Summary**:
  * **Official Finish & 75% Guilt-Free Pace Progression Visual**: Highlights your finish time and connects your Day 1 Baseline to your Race Pace on a clean horizontal track—displaying your Goal pin only when you hit it (in gold) or finish within 75%–99% of your goal, and hiding the Goal pin cleanly below 75% so progress is celebrated without guilt.
  * **Work Strip & Flow Consistency**: Clean 3-number work summary (`Sessions`, `Miles`, `Active Hrs`) paired with the **Flow Consistency** visual tracking 85%+ Strong Flows, steady Flows, pauses, and Race Day.
  * **Race Breakdown & On-Demand Coach Debrief**: Displays visual mile split bars (pace, net elevation, avg HR), pacing strategy (`Negative Split`, `Even Pacing`, `Fast Start`), and automatic race-time weather from Open-Meteo (using GPX start coordinates/time or your race zip code). Click **`Analyze My Race`** on demand for positive, data-backed strengths and constructive coaching takeaways—saved permanently to your Trophy Case and passed to the AI Coach when you click **`Start Next Goal`**.
  * **3 Guilt-Free Next Paths**: Choose a dynamic **Victory Lap (`1w` | `2w` | `3w`)** recovery Flow, **`Start Next Goal`** (pre-filled with your updated fitness and Coach Debrief), or **`Open Flow`** (rolling weekly Flows with no deadline, plus 1-tap weekly steering chips like *Balanced Maintenance*, *Spotlight Secondary Goal*, *Keep Running Base*, or *Light & Easy Week*).

### 3.5 Active Flow (`tab-checklist`)
**Goal**: View and customize every activity in your current 7-activity Flow without rigid calendar lock-in.

* **Sequential Flow List**: Check off completed activities at your own pace, log or add activities on **any day (including Recovery Days)** via the unified **Log or Add Activity** sheet (`Log Activity I Did` or `Ask Coach to Build`), pull an upcoming activity to Today's Activity, swap days, regenerate your Flow (with 1-click checkboxes to skip any Scheduled Activity for just that week), or trigger an emergency adaptation.
* **Update Plan Based on Other Activity Today**: Whenever you log an unplanned activity (like pickup volleyball, a long hike, or an extra lift) via `Did Another Activity?` or `+ activity`, Coach evaluates your effort and muscle overlap against Today's planned workout and later days in the Flow—proposing one of 4 user-confirmed options (`Keep Today As-Is`, `Lighter Alternative`, `Today's Goal Satisfied`, or `Rebalance Later in Flow`) with 1-tap **`Apply Coach Recommendation`** or **`Keep Original Plan`**.

### 3.6 Always-On Coach & My Notebook (`tab-coach`)
**Goal**: Give you an always-available Coach who actually remembers your body, fueling, gear, and training arc across Goals and Open Flow—without bloated chat logs or silent AI guesswork.

* **Ask Coach Sub-Tab**:
  * **Quick Starter Chips & Prompt Box**: Tap a starter chip (*Sore / tight today*, *Short on time (15–20m)*, *Travel / no gym*, *How's my training trending?*) or ask anything about pacing, recovery, fueling, or your Flow.
  * **Single-Card Coaching Reply + 1-Tap Action Pills**: Delivers a crisp, actionable answer paired with user-confirmed 1-tap pills whenever relevant—**`Apply Plan Patch`** (modifies today's workout, converts to a Recovery Day, or swaps days in 1 tap), **`+ Track "[Area]" (X/5) in My Notebook`**, or **`+ Save Note to My Notebook`**. Coach never mutates your profile or active Flow without your explicit tap.
* **My Notebook Sub-Tab (2-Tier Persistent Coach Memory)**:
  * **Active Tweaks & `1–5` Recovery Scale**: Log up to 3 active tweaks explicitly via **`+ Log Soreness / Tweak`** (or via the collapsed optional **`🩹 Feeling a tweak?`** chip inside the Workout Log drawer, or via 1-tap confirmation chips after Ask Coach / AI Swap / Emergency Adapt). Rate how each area feels from **`1` (Can't Train)** to **`4` (Mild)**, or tap **`5 ✓` (Feels 100%)** to clear it automatically (brief mild tweaks `<7d` prune silently; longer or notable tweaks graduate a concise dated line into *Body & Injury History*).
  * **Durable Coach Context**: Four inline-editable, character-capped cards (*Body & Injury History*, *Fuel & Recovery*, *Training Identity*, *Gear & Environment*) plus *Recent Coaching Focus* that auto-save and persist across every Goal and Open Flow (replacing the old buried injury/notes textareas in Profile Settings).
  * **Monthly Training Ledger**: Collapsible reverse-chronological monthly digests created automatically at the turn of each new month (all months remain saved forever; the rolling last 12 months guide Coach).
  * **Gemini Context Bridge**:
    * **`Import Notes`**: Paste takeaways from an external Gemini Health Notebook or brain dump, preview the exact proposed updates with checkboxes, and apply only what you approve.
    * **`Copy Athlete Brief`**: 1-tap Markdown export of your Goal, pace/weight context, active tweaks, Coach Notebook, last 14 workouts, and recent monthly summaries—ready to paste into any external Gemini chat.

### 3.7 Challenge Hub & Fog of War (`tab-turkey-trot`)
**Goal**: Engage in head-to-head milestone quests and friendly athletic rivalries.

* **Quest Objectives**: Milestone targets such as the *Sub-20 5K Challenge* or *Turkey Trot Quest*.
* **Fog of War Competitor Mode**:
  * **Competitor View**: Active rivals cannot see each other's live exact times or screenshots, preventing sandbagging or pacing off opponents. Competitors view estimated progress trajectories (+2.0%/week).
  * **VIP Spectator View**: Non-competing family, friends, or coaches enjoy an unfiltered view of both athletes' live scores, projected race paces, and logged proofs.

---

## 4. Core Workflows & Operating Instructions

### Logging a Workout (Quick Checkmark vs. Gatekeeper Modal)

You can log your active workout on the **Dashboard View (`tab-home`)** using one of two convenient methods:

#### Method A: Big Checkmark Box (Quick Complete — Recommended)
If you followed the coach's recommendation pretty closely:
1. Locate the **Up-Next Action Card**.
2. Click the **Big Checkmark Box (`✓`)** directly on the card.
3. The activity is logged instantly using the coach's target default distance and duration with **zero typing** required, advancing your active Flow smoothly.

#### Method B: Detailed Gatekeeper Modal
If you ran a custom pace, want to record precise interval split times, adjust RPE, or add notes:
1. Click **Log Workout** to open the Gatekeeper modal.
2. Enter your metrics:
   * ⚡ **Speed / Benchmark Workouts**: Pacing fields are required to keep baseline VDOT formulas accurate.
   * 🪶 / 🐢 **Easy / Recovery Workouts**: Pacing input fields are automatically simplified to encourage stress-free recovery.
3. Select your **Rate of Perceived Exertion (RPE)** (e.g., *Smooth*, *Moderate*, *Hard*, *Exhausting*).
4. (Optional) Add conversational notes (e.g., *"Felt strong on the final hill"*).
5. Click **Complete Session** to save your log and advance the sequential queue.

### Adjusting & Editing Previous Run Details & 5-Week Review
If a metric was logged incorrectly, a value was missed, or you want to audit and backfill past data:
* **5-Week Activity Review Modal**: Click the `<i class="fa-solid fa-list-check text-emerald-400"></i> Review 5-Wk Logs` button on the Pace & Volume card (or the footer of the Pace Breakdown modal). This opens a scrollable, chronological audit list of all workouts logged in the 5-week window, complete with data health badges (`⚠️ Missing Dist`, `⚠️ Missing Time`, `⚠️ Missing Pace`, `✓ Complete`) and individual `[ ✎ Edit ]` buttons.
* **From the Active Phase Workout Card**: Completed cards on the main dashboard feature an `<i class="fa-solid fa-pen-to-square"></i> Edit Log` button that opens the **Adjust Workout Details** modal.
* **From the Pace Breakdown Modal**: Tap the **Pace Est.** pill to open the calculation breakdown, then click `<i class="fa-solid fa-pen-to-square"></i> Edit` on any contributing run.
* **Editable Fields**: Completion date, activity type, distance, duration (with live calculated pace), average heart rate (BPM), effort zone (1–5), notes, and interval rep splits.
* **Uncomplete / Reset**: A 1-tap `Uncomplete` button allows you to revert an accidentally checked workout back to an uncompleted state.


### Workout List & 50/50 Workout Modal
When tapping the Up-Next Card for any scheduled session containing movements or strength circuits, the app opens a streamlined, two-phase training environment:

1. **Phase 1: Workout List (Briefing Mode)**:
   - A clean, passive reference sheet displaying all planned exercises, sets/reps, equipment, and coaching cues without interactive clutter.
   - Includes a permanently sticky top header with **`[ ▶ Start Workout ]`** and the ability to tap *any* exercise in the list to begin the interactive runner starting directly at that movement.
   - Includes a secondary **`[ Log Session Directly ]`** action at the bottom for autonomous athletes who prefer to check off the routine without timers.

2. **Phase 2: Workout Modal (Full-Screen Focus Cockpit)**:
   - **Top Progress Header**: Preserves the 2px emerald volume line and round/dot progress capsule alongside quick `Overview` and close (`×`) controls.
   - **Full-Screen Focus Stage**: Distraction-free viewport dedicated to the active movement—large exercise title, target metric/equipment, subtle tap-to-expand form cue, large interactive set bubbles (`[ 1 ] [ 2 ] [ 3 ]`), a clean **60-tick clock-bezel radial countdown dial** (draining clockwise from 12 o'clock at exact fractional intervals of the total duration, with total duration label and tap-to-pause), and rounded thumb controls (`[ +15s ]`, `[ ↺ Reset ]`, `[ ✓ Done ]`).
   - **Rest Runway Preview**: Automatically triggers a rest countdown between exercises and sets, displaying the upcoming movement/set and equipment directly above the dial (`Up Next: ...` / `Rest • Next: Set 2`).
   - **Patient Transitions**: When an exercise finishes, the app smoothly transitions through rest and waits in a "Ready" state without auto-starting holds or rushing the athlete.
   - **Expandable `Up Next` Queue Drawer**: A quiet 1-line bottom strip (`Up Next: Reverse Lunge • 3/5 ⌃`) previews the upcoming movement and slides up a clean, jumpable workout queue on tap so you can switch to any exercise at any time (e.g., if equipment is occupied).
   - **Zero-Drift Background Timing, WakeLock & Auto-Saved Progress**: Timers persist accurately across tab switches via epoch timestamps (`Date.now()`), synthesize 3-2-1 audio beeps and completion chimes, and maintain screen wake-lock throughout execution. In-progress sets, completed movements, active side, and circuit rounds auto-save to `localStorage` so closing the modal or refreshing the app lets you pick right back up via **`Resume`** (with a 1-tap `↺` restart option and automatic cleanup once the workout is logged).

### Recording Advanced Rep Splits & Structured Intervals
For workouts designated with interval repetitions (e.g., *3 x 5 mins* tempo or *8 x 400m* track repeats):
1. **Single Midpoint Target Pace**: To defeat pacing indecision, intervals display a single midpoint target pace (e.g., `~7:08 /mi`) alongside a helpful tooltip indicating the allowable `±15s` training window.
2. **Simplified Interval Entry Deck**: The Up-Next card and Gatekeeper modal pre-populate prescribed intervals directly (e.g., `3 Reps × 5 min` at `~7:08 /mi`), showing total work mileage (e.g., `2.10 mi`) and average pace automatically.
3. **Advanced Rep Splits Accordion**:
   - Expand the **Advanced Rep Splits** drawer to record precise split times for individual reps (`R1`, `R2`, `R3`...).
   - Use **Auto-Fill Target** to instantly populate all reps with prescribed splits, then tweak individual outliers.
   - Adding or removing reps (`+` / `-`) updates total work mileage and overall session pacing in real time.
4. **Automated Mileage Engine**: When submitted, your interval mileage (e.g. `2.10 mi`) is calculated mathematically and committed to your profile, ensuring dashboard volume bars and macrocycle totals reflect your exact interval mileage without manual math.

### Benchmark Runs & 70/30 EMA Pace Recalibration
1. Workouts marked with `isBenchmark: true` act as physiological test events.
2. Log your actual time/pace upon completion.
3. The system executes the **70/30 Exponential Moving Average** formula:
   $$\text{New Baseline Pace} = (0.70 \times \text{Previous Baseline}) + (0.30 \times \text{Logged Benchmark Pace})$$
4. The **Dynamic Pace Blueprint** immediately updates all calculated training zones (Easy, Tempo, Interval) across the application.

### Importing GPX Activity Files
1. Open the Gatekeeper logging drawer (`Log`) on any non-rest running or cardio workout card (easy, tempo, intervals, or long runs).
2. Click **Upload Run Data (GPX/TCX)** to import your `.gpx`, `.tcx`, `.json`, or `.txt` file.
3. The parser extracts total distance, elapsed duration, average pace, and average heart rate, automatically populating the workout's form inputs for one-click submission.

### Swapping, Reordering, and Rest Days
1. Open **Active Flow (`tab-checklist`)** or use the **Quick Adjust Footer Bar** on Home's Today's Activity card:
   * **`Do Today`**: Pull any upcoming workout from later in the block straight into Today's Up-Next slot.
   * **`Take Recovery Day`**: Swap Today's workout with the next Recovery Day (or shift uncompleted workouts +1 and insert a Recovery Day if none remains in the block).
   * **`Swap / Modify`**: Open the unified schedule modal to reorder across dynamic block bounds (`minDay..maxDay`). Completed days are locked (`✓ Done`), empty hole days and illegal `Rest + Workout` stacks are automatically prevented, and placing two Z-4+ hard efforts back-to-back triggers an inline **Recovery heads-up** warning.
   * **AI Modify**: Request an instant single-session replacement (`modifySingleWorkout`) tailored to soreness, time limits, or weather.

### Weight Tracking & Trend Analysis
1. Navigate to **Analytics (`tab-analytics`)**.
2. Under **Biometrics & Weight Tracking**, enter your current weight and click **Log Weight**.
3. View the **Phase Weight Progression** chart: strictly isolated to your active training block with entry baseline, 7-day moving average, and phase-specific target weight.
4. Click **Full Journey** to open the trajectory expansion modal and inspect your multi-phase progress from Day 1 to your ultimate target.

---

## 5. Glossary & Technical Definitions

* **Goal → Phase → Flow → Activity**: YourFlow's four-tier hierarchy. A **Goal** is your overarching target; a **Phase** is a multi-week training stage; a **Flow** is your rolling 7-activity queue served sequentially without calendar dates (powered by the underlying Just-in-Time engine); and an **Activity** is one individual run, strength session, or recovery day.
* **Big Checkmark Box (Quick Complete)**: Zero-friction single-click button on the Up-Next Card that auto-fills target defaults when you follow the coach's recommendation pretty closely.
* **Up-Next Cockpit**: Distilled daily dashboard giving athletes immediate clarity on workout focus, duration, prep tips, hydration, and meal suggestions without choice overload.
* **Gatekeeper Mechanics**: Interactive form validation enforcing complete pace data entry on speed sessions while keeping recovery runs simple.
* **EMA (Exponential Moving Average)**: A 70/30 weighted statistical formula updating baseline paces post-benchmark runs.
* **VDOT**: A single-number measure of running capability derived from performance times, used to establish precise training intensity zones.
* **RPE (Rate of Perceived Exertion)**: Subjective effort scale (1–10) recorded per session to feed empathy adjustments into future AI workout generation.
* **Fog of War**: Privacy and competitive balancing mode that obfuscates live rival scores while displaying estimated trajectories until final race day.
