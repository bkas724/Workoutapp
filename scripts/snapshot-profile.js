const fs = require('fs');
const path = require('path');

const PROJECT_ID = 'yourflow-b8645';
const BASE_URL = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents`;
const SNAPSHOT_DIR = path.join(__dirname, '..', '.emulator-snapshot');

async function fetchDoc(docPath) {
    const res = await fetch(`${BASE_URL}/${docPath}`);
    if (res.status === 404) return null;
    if (!res.ok) {
        const text = await res.text();
        throw new Error(`Failed to fetch ${docPath} (${res.status}): ${text}`);
    }
    const data = await res.json();
    return {
        id: data.name.split('/').pop(),
        fields: data.fields || {}
    };
}

async function fetchCollection(colPath) {
    const docs = [];
    let pageToken = null;

    do {
        const url = new URL(`${BASE_URL}/${colPath}`);
        url.searchParams.set('pageSize', '300');
        if (pageToken) url.searchParams.set('pageToken', pageToken);

        const res = await fetch(url.toString());
        if (res.status === 404) break;
        if (!res.ok) {
            const text = await res.text();
            throw new Error(`Failed to fetch collection ${colPath} (${res.status}): ${text}`);
        }

        const data = await res.json();
        if (Array.isArray(data.documents)) {
            for (const doc of data.documents) {
                docs.push({
                    id: doc.name.split('/').pop(),
                    fields: doc.fields || {}
                });
            }
        }
        pageToken = data.nextPageToken || null;
    } while (pageToken);

    return docs;
}

async function main() {
    const profileId = (process.argv[2] || '').trim();
    if (!profileId) {
        console.error('Usage: npm run snapshot -- <ProfileID>');
        console.error('Example: npm run snapshot -- Bkas724');
        process.exit(1);
    }

    console.log(`📸 Taking read-only snapshot of live profile "${profileId}" from ${PROJECT_ID}...`);

    const encodedId = encodeURIComponent(profileId);
    const profileDoc = await fetchDoc(`users/${encodedId}`);
    if (!profileDoc) {
        console.error(`❌ Profile "users/${profileId}" was not found in live Firestore (check exact capitalization).`);
        process.exit(1);
    }

    const [activePhase, history, legalAgreement] = await Promise.all([
        fetchCollection(`users/${encodedId}/active_phase`),
        fetchCollection(`users/${encodedId}/history`),
        fetchDoc(`legal_agreements/${encodedId}`).catch(() => null)
    ]);

    const snapshot = {
        capturedAt: new Date().toISOString(),
        projectId: PROJECT_ID,
        profileId,
        profile: profileDoc,
        active_phase: activePhase,
        history,
        legal_agreement: legalAgreement
    };

    fs.mkdirSync(SNAPSHOT_DIR, { recursive: true });
    const outFile = path.join(SNAPSHOT_DIR, `${profileId}.json`);
    fs.writeFileSync(outFile, JSON.stringify(snapshot, null, 2), 'utf8');
    fs.writeFileSync(path.join(SNAPSHOT_DIR, '.last-profile'), profileId, 'utf8');

    console.log(`✅ Snapshot saved to ${path.relative(process.cwd(), outFile)}`);
    console.log(`   • Profile: 1 doc (${profileId})`);
    console.log(`   • active_phase: ${activePhase.length} docs`);
    console.log(`   • history: ${history.length} docs`);
    if (legalAgreement) console.log(`   • legal_agreements: 1 doc`);
    console.log('\nNext step: make sure emulators are running (`npm run emulators`), then run:');
    console.log(`   npm run restore`);
}

main().catch((err) => {
    console.error('❌ Snapshot failed:', err.message);
    process.exit(1);
});
