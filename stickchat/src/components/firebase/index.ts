// db.ts

import { initializeApp } from "firebase/app"
import { getFirestore } from "firebase/firestore"

const firebaseConfig = {
    apiKey: "AIzaSyBPXNTzV8DY81zW9YufL2cj8annlIqFEvY",
    authDomain: "paybulous.firebaseapp.com",
    projectId: "paybulous",
    storageBucket: "paybulous.firebasestorage.app",
    messagingSenderId: "629887426598",
    appId: "1:629887426598:web:6ab43fd245238b79db46e7",
    measurementId: "G-306TRERQ7B"
}

// Initialize Firebase App
const app = initializeApp(firebaseConfig)

// Initialize Firestore and Storage
const db = getFirestore(app)

export { db }