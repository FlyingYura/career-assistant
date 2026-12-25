import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";

// Copy to firebase.ts and use your Firebase web app's public configuration.
const app = initializeApp({
  apiKey: "replace-with-web-api-key",
  authDomain: "example-project.firebaseapp.com",
  projectId: "example-project",
  appId: "replace-with-web-app-id",
});

export const auth = getAuth(app);
