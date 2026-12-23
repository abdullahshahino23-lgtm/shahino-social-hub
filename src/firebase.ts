import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";

// Public Firebase web config for project shahino-social-hub.
// Web API keys identify the project; access is enforced by
// Authentication + firestore.rules, never by hiding this config.
const config = {
  apiKey: "AIzaSyCov-CQ1rn3fb9cbeoLm07k2q6pisawLH4",
  authDomain: "shahino-social-hub.firebaseapp.com",
  projectId: "shahino-social-hub",
  storageBucket: "shahino-social-hub.firebasestorage.app",
  messagingSenderId: "250169280900",
  appId: "1:250169280900:web:860cc3b2139efd64d035d1",
};

const app = initializeApp(config);
export const auth = getAuth(app);
export const db = getFirestore(app);

/** The platform owner's account is the platform admin. */
export const ADMIN_EMAIL = "abdullah.shahino23@gmail.com";
