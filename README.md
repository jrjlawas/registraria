# Registraria — Student Document Request and Records Management System

Registraria is a centralized Student Records, Document Request, Filing Management, and Request Monitoring System built for the Registrar's Office of a private educational institution.

## Technology Stack

- **Frontend:** React 18, TypeScript, Vite, Material UI (MUI), MUI X Data Grid, React Router, Recharts, React Hook Form + Zod, Notistack, QRCode.react, PapaParse, date-fns
- **Backend & Database:** Firebase Authentication (Google Sign-In only), Cloud Firestore, Firebase Storage (modular SDK v11)

---

## Local Development Setup (Visual Studio Code)

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Configure environment variables:**
   Copy `.env.example` to `.env` and supply your Firebase project credentials:
   ```env
   VITE_FIREBASE_API_KEY=...
   VITE_FIREBASE_AUTH_DOMAIN=...
   VITE_FIREBASE_PROJECT_ID=...
   VITE_FIREBASE_STORAGE_BUCKET=...
   VITE_FIREBASE_MESSAGING_SENDER_ID=...
   VITE_FIREBASE_APP_ID=...
   ```
   > Never commit `.env` or place Firebase Admin SDK credentials in the frontend.

3. **Run the development server:**
   ```bash
   npm run dev
   ```

4. **Type-check & build for production:**
   ```bash
   npm run typecheck
   npm run build
   ```

---

## Firebase Setup & Deployment

1. **Enable Google Sign-In:**
   - In the Firebase Console, go to **Authentication → Sign-in method** and enable **Google**.
   - Ensure your local dev domain (`localhost`) and production domain are listed under **Authorized domains**.

2. **Deploy Security Rules & Indexes:**
   ```bash
   firebase deploy --only firestore:rules,firestore:indexes,storage
   ```
   Files included:
   - `firestore.rules`
   - `firestore.indexes.json`
   - `storage.rules`

3. **Bootstrap the First Administrator:**
   Because Registraria disables public self-registration and requires Administrator-provisioned accounts, create the first Admin invite directly in Cloud Firestore:
   - Collection: `userInvites`
   - Document ID: `<normalized-lowercase-google-email>` (e.g. `registrar.admin@school.edu`)
   - Fields:
     ```json
     {
       "email": "registrar.admin@school.edu",
       "normalizedEmail": "registrar.admin@school.edu",
       "firstName": "System",
       "lastName": "Administrator",
       "role": "Admin",
       "departmentId": "",
       "departmentName": "Office of the Registrar",
       "permissions": {},
       "status": "Active",
       "claimed": false,
       "claimedByUid": null,
       "createdBy": "bootstrap",
       "updatedBy": "bootstrap"
     }
     ```
   - Sign in once with that Google account. Registraria will atomically claim the invite and create `users/{uid}` as an Active Admin.
   - Afterwards, provision all other staff accounts from **User Management** in the UI.

4. **Initialize Default Configurations (One-Click in UI):**
   As an Admin, open:
   - **Configuration → Student Statuses** → click **Load Defaults**
   - **Configuration → Document Types** → click **Load Defaults**
   - **Configuration → Request Statuses** → click **Load Defaults**
   - **Administration → System Settings** → configure your school name, address, logo, and brand colors.

---

## Security & Architecture Notes

- **First-login UID association:** Pre-provisioned accounts live in `userInvites/{normalizedEmail}`. On first Google Sign-In (with verified email), a Firestore transaction creates `users/{uid}` copying the Admin-defined role, status, department, and permissions, and marks the invite as `claimed: true`. Firestore Security Rules strictly enforce that users cannot self-register, claim another user's invite, or elevate their own role/permissions/status.
- **Public QR Tracking Privacy:** Each request generates a cryptographically random `trackingToken` and writes a minimal record to `publicTracking/{trackingToken}` containing only reference number, document type, status, dates, and student-facing message. `publicTracking` allows `get` only and denies `list`, ensuring zero exposure of private student data.
- **Trusted Backend Note:** Client-side Firestore transactions and rules provide strong protection for standard deployments. For organizations requiring server-enforced immutable audit triggers or privileged Admin SDK operations, deploy Cloud Functions for Firestore triggers on `documentRequests`, `users`, and `systemSettings`.
