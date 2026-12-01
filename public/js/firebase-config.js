// Your web app's Firebase configuration 
// (Copy this exact block from your Firebase Project Settings Web App page)
const firebaseConfig = {
    apiKey: "AIzaSyCedoObrQQHkJ9B_ycYsWla5q8aIIts9nE",
    authDomain: "yourflow-b8645.firebaseapp.com",
    projectId: "yourflow-b8645",
    storageBucket: "yourflow-b8645.firebasestorage.app",
    messagingSenderId: "886635521341",
    appId: "1:886635521341:web:f1162e315632e67a2cd154"
};

// Initialize Firebase
firebase.initializeApp(firebaseConfig);
window.db = firebase.firestore();

// Optional Local Emulator Suite hook (activate with ?emulator=true on localhost)
(function connectEmulatorsIfRequested() {
    try {
        const params = new URLSearchParams(window.location.search);
        const isLocal = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
        if (isLocal && params.get('emulator') === 'true') {
            window.db.useEmulator('localhost', 8080);
            if (typeof firebase.functions === 'function') {
                firebase.functions().useEmulator('localhost', 5001);
            }
            console.log('🧪 Connected to Firebase Local Emulators (Firestore:8080, Functions:5001)');
        }
    } catch (e) {
        console.warn('Emulator connection skipped:', e);
    }
})();
