# MS-DEV 🚀
### Enterprise-Grade Collaborative Project Management Platform

![Next.js](https://img.shields.io/badge/Next.js-14-000000?style=for-the-badge&logo=next.js&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-007ACC?style=for-the-badge&logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-38B2AC?style=for-the-badge&logo=tailwind-css&logoColor=white)
![Firebase](https://img.shields.io/badge/Firebase-FFCA28?style=for-the-badge&logo=firebase&logoColor=black)
![Flutter](https://img.shields.io/badge/Flutter-02569B?style=for-the-badge&logo=flutter&logoColor=white)

> A highly scalable, SaaS-grade productivity suite combining the best of Jira, Trello, and GitHub Projects. Engineered with modern web and mobile frameworks, MS-DEV delivers real-time collaboration with zero compromise on security or performance.

---

## ✨ Key Features

| Capability | Implementation | Status |
|---|---|:---:|
| 🔐 **Unified Authentication** | Secure Google Sign-In & Email Auth via Firebase | ✅ |
| 👥 **Advanced RBAC** | Fine-grained roles (Admin, Member, Viewer, Task Assigner) | ✅ |
| 📁 **Workspace Management** | Unlimited projects with secure email invitations | ✅ |
| 🗂️ **Agile Kanban Boards** | Highly interactive, drag-and-drop task workflows | ✅ |
| 📋 **Data-Dense Grids** | High-performance AG Grid spreadsheet trackers | ✅ |
| ⚡ **GitHub Integrations** | Webhooks for automated task status updates via commits | ✅ |
| 🔄 **Real-time Synchronization** | Powered by highly optimized Firestore listeners | ✅ |
| 📊 **Analytics & Reporting** | Interactive Recharts dashboards for productivity metrics | ✅ |
| ⏰ **Audit & Activity Logs** | Immutable timeline of project and task history | ✅ |
| 💬 **Threaded Discussions** | Real-time task comments and contextual feedback | ✅ |
| 📱 **Cross-Platform Mobile** | Native-feeling iOS & Android app built with Flutter | ✅ |
| ☁️ **Serverless Backend** | Firebase Cloud Functions for heavy background processing | ✅ |

---

## 🏗️ System Architecture

MS-DEV uses a modern, serverless monorepo architecture designed for rapid iteration and massive scale.

```text
MS-Dev/
├── web/                 # Next.js 14 Web App (TypeScript, Tailwind, React Server Components)
├── mobile/              # Flutter Mobile App (Riverpod, GoRouter, iOS/Android)
├── functions/           # Firebase Cloud Functions (Node.js, TypeScript, Triggers)
├── firestore.rules      # Strict Security Rules for Database access control
├── storage.rules        # Security Rules for Cloud Storage assets
├── firebase.json        # Firebase CLI project configuration
└── firestore.indexes    # Pre-compiled database indexes for complex queries
```

---

## 🚀 Quick Start & Deployment

### 1. Firebase Backend Initialization

1. Create a new project on the [Firebase Console](https://console.firebase.google.com).
2. Enable **Authentication** (Google & Email/Password providers).
3. Provision a **Firestore Database** in production mode.
4. Enable **Firebase Storage**.
5. Register a Web App to generate your configuration keys.

### 2. Security Rules Deployment

To ensure data integrity and fix permission issues (such as invitation/notification errors), deploy the security rules:

```bash
# Deploy Firestore rules, Storage rules, and Indexes
firebase deploy --only firestore,storage
```

### 3. Web Application Setup

```bash
cd web
cp .env.local.example .env.local

# Inject your Firebase configuration into .env.local
npm install
npm run dev
```

The web application will be available at [http://localhost:3000](http://localhost:3000).

### 4. Cloud Functions Deployment

```bash
cd functions
npm install
npm run build
firebase deploy --only functions
```

### 5. Flutter Mobile App

```bash
cd mobile

# Ensure you have placed your google-services.json (Android) and GoogleService-Info.plist (iOS)
flutter pub get
flutter run
```

---

## ⚙️ Environment Configuration

Ensure your `web/.env.local` is fully populated:

```env
NEXT_PUBLIC_FIREBASE_API_KEY=your_api_key
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=your_project.firebaseapp.com
NEXT_PUBLIC_FIREBASE_PROJECT_ID=your_project_id
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=your_project.appspot.com
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=your_sender_id
NEXT_PUBLIC_FIREBASE_APP_ID=your_app_id
GITHUB_WEBHOOK_SECRET=your_secure_webhook_secret
```

---

## 🔗 CI/CD & GitHub Integration

Automate your workflow by linking GitHub commits to MS-DEV tasks.

### Webhook Configuration
1. Navigate to your GitHub Repository → **Settings → Webhooks → Add webhook**.
2. **Payload URL**: `https://us-central1-<YOUR_PROJECT>.cloudfunctions.net/githubWebhook?projectId=<YOUR_PROJECT_ID>`
3. **Content type**: `application/json`
4. **Secret**: Must match your `GITHUB_WEBHOOK_SECRET`.
5. Subscribe to **Pushes** and **Pull requests**.

### Smart Commit Syntax
Trigger state changes directly from your terminal:
```bash
git commit -m "TASK-12 completed login module"   # → ✅ Marks as Completed
git commit -m "TASK-15 started dashboard UI"     # → 🔄 Moves to In Progress
git commit -m "TASK-7 testing auth flow"         # → 🧪 Moves to Testing
```

---

## 🔒 Security & Privacy

Our robust `firestore.rules` guarantees:
- **Tenant Isolation:** Users can only read data for projects they are explicitly invited to.
- **Strict Role Boundaries:** Only Project Admins can modify settings or manage members.
- **Immutable Audit Trails:** Activity logs and GitHub events are append-only.
- **Private Notifications:** Push notifications and alerts are strictly bound to the authenticated user.
- **Secure Onboarding:** Pending invitations can be seamlessly and safely auto-accepted via our verified ruleset.

---

## 🔮 Roadmap: The AI Future

We are actively integrating AI to transform MS-DEV from a management tool into a predictive assistant:
- [ ] **Gemini-Powered Task Breakdown:** Auto-generate subtasks from brief descriptions.
- [ ] **Predictive Delay Analysis:** Flag high-risk tasks before they slip.
- [ ] **Natural Language Querying:** "Show me all tasks blocking the v2 release."
- [ ] **Automated Weekly Insights:** Vertex AI generated sprint summaries.

---

<p align="center">
  <i>Engineered for peak developer productivity. © MS-DEV Team.</i>
</p>
