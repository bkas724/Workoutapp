const fs = require('fs');
const path = require('path');

const PROJECT_ID = 'yourflow-b8645';
const EMULATOR_HOST = 'http://127.0.0.1:8080';
const DOCS_BASE = `${EMULATOR_HOST}/v1/projects/${PROJECT_ID}/databases/(default)/documents`;
const CLEAR_URL = `${EMULATOR_HOST}/emulator/v1/projects/${PROJECT_ID}/databases/(default)/documents`;
const SNAPSHOT_DIR = path.join(__dirname, '..', '.emulator-snapshot');

function resolveProfileId() {
    const argId = (process.argv[2] || '').trim();
    if (argId) return argId;

    const lastFile = path.join(SNAPSHOT_DIR, '.last-profile');
    if (fs.existsSync(lastFile)) {
        const saved = fs.readFileSync(lastFile, 'utf8').trim();
        if (saved) return saved;
    }

    if (fs.existsSync(SNAPSHOT_DIR)) {
        const jsonFiles = fs.readdirSync(SNAPSHOT_DIR).filter(f => f.endsWith('.json'));
        if (jsonFiles.length === 1) {
            return jsonFiles[0].replace(/\.json$/, '');
        }
    }

    return null;
}

async function writeDoc(docPath, fields) {
    const res = await fetch(`${DOCS_BASE}/${docPath}`, {
        method: 'PATCH',
        headers: {
            'Content-Type': 'application/json',
            'Authorization': 'Bearer owner'
        },
        body: JSON.stringify({ fields: fields || {} })
    });
    if (!res.ok) {
        const text = await res.text();
        throw new Error(`Failed to write ${docPath} (${res.status}): ${text}`);
    }
}

async function main() {
    const profileId = resolveProfileId();
    if (!profileId) {
        console.error('❌ No snapshot found. Take one first with:');
        console.error('   npm run snapshot -- <ProfileID>');
        process.exit(1);
    }

    const snapshotPath = path.join(SNAPSHOT_DIR, `${profileId}.json`);
    if (!fs.existsSync(snapshotPath)) {
        console.error(`❌ Snapshot file not found: ${snapshotPath}`);
        console.error(`   Run: npm run snapshot -- ${profileId}`);
        process.exit(1);
    }

    const snapshot = JSON.parse(fs.readFileSync(snapshotPath, 'utf8'));

    // Verify local Firestore emulator is running & clear it cleanly
    try {
        const clearRes = await fetch(CLEAR_URL, { method: 'DELETE' });
        if (!clearRes.ok) {
            throw new Error(`Emulator clear returned HTTP ${clearRes.status}`);
        }
    } catch (err) {
        console.error('❌ Could not reach the local Firestore emulator at http://127.0.0.1:8080.');
        console.error('   Make sure `npm run emulators` is running in another terminal first.');
        process.exit(1);
    }

    console.log(`🔄 Restoring snapshot "${profileId}" (captured ${snapshot.capturedAt}) into local emulator...`);

    const encodedId = encodeURIComponent(profileId);
    await writeDoc(`users/${encodedId}`, snapshot.profile.fields);

    const activeDocs = snapshot.active_phase || [];
    for (const doc of activeDocs) {
        await writeDoc(`users/${encodedId}/active_phase/${encodeURIComponent(doc.id)}`, doc.fields);
    }

    const historyDocs = snapshot.history || [];
    for (const doc of historyDocs) {
        await writeDoc(`users/${encodedId}/history/${encodeURIComponent(doc.id)}`, doc.fields);
    }

    if (snapshot.legal_agreement) {
        await writeDoc(`legal_agreements/${encodedId}`, snapshot.legal_agreement.fields);
    }

    console.log(`✅ Local emulator reset to "${profileId}" base snapshot!`);
    console.log(`   • Profile: 1 doc (${profileId})`);
    console.log(`   • active_phase: ${activeDocs.length} docs`);
    console.log(`   • history: ${historyDocs.length} docs`);
    console.log('\n👉 Refresh http://localhost:5000/?emulator=true and sign in with Profile ID:', profileId);
}

main().catch((err) => {
    console.error('❌ Restore failed:', err.message);
    process.exit(1);
});
